import { createHash, randomUUID } from 'node:crypto'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { performance } from 'node:perf_hooks'

import { PDFDocument } from 'pdf-lib'
import XLSX from 'xlsx'

import {
  ensureInsideWorkspace,
  formatByteSize,
  getExtension,
  inferMimeType,
  isIgnoredName,
  isIgnoredWorkspacePath,
} from './workspace-file-utils.mjs'
import { LIBREOFFICE_VERSION, renderOfficePdf } from './libreoffice.mjs'
import { readPdfTextWithMetadata } from './read-pdf-text.mjs'

export const WORKSPACE_CONTEXT_FOLDER_ITEM_LIMIT = 200
export const WORKSPACE_CONTEXT_ATTACHMENT_LIMIT_BYTES = 20 * 1024 * 1024
export const WORKSPACE_CONTEXT_LARGE_FILE_REDUCTION_THRESHOLD_BYTES = 1024 * 1024
export const WORKSPACE_CONTEXT_INLINE_FILE_LIMIT = 3000
const WORKSPACE_CONTEXT_ATTACHMENT_CONCURRENCY = 4
const IMAGE_CONTEXT_COMPRESSION_MAX_DIMENSION = 1600
const IMAGE_CONTEXT_COMPRESSION_QUALITY_STEPS = [82, 72, 62, 52, 42, 32]
const IMAGE_CONTEXT_COMPRESSION_SCALE_STEPS = [1, 0.85, 0.7, 0.55, 0.4, 0.3]
const WORKSPACE_CONTEXT_IGNORED_PATH_SEGMENTS = new Set(['marble-output'])

function roundTimingMs(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0
  }

  return Math.round(Math.max(0, value) * 100) / 100
}

function getElapsedMs(startedAt) {
  return roundTimingMs(performance.now() - startedAt)
}

function addTimingMs(target, key, value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return
  }

  target[key] = roundTimingMs((target[key] ?? 0) + value)
}

function createContextTiming() {
  return {
    totalMs: 0,
    rootResolveMs: 0,
    directoryWalkMs: 0,
    attachmentBuildMs: 0,
    attachmentWorkMs: 0,
    attachmentConcurrency: WORKSPACE_CONTEXT_ATTACHMENT_CONCURRENCY,
    fileReadMs: 0,
    localOfficeMs: 0,
    officePdfCacheLookupMs: 0,
    officePdfCacheReadMs: 0,
    officePdfCacheWriteMs: 0,
    officePdfCacheHitCount: 0,
    pdfPageCapMs: 0,
    pdfTextExtractionMs: 0,
    imageCompressionMs: 0,
    spreadsheetPreviewMs: 0,
    attachedFileCount: 0,
    skippedFileCount: 0,
    filenameOnlyFolderCount: 0,
    aggregateSourceBytes: 0,
    aggregateSizeLimitBytes: WORKSPACE_CONTEXT_ATTACHMENT_LIMIT_BYTES,
    aggregateReductionApplied: false,
    aggregateBudgetDroppedFileCount: 0,
    inlineFileLimit: WORKSPACE_CONTEXT_INLINE_FILE_LIMIT,
    inlineFileLimitDroppedFileCount: 0,
    contextFileCountBeforeInlineBudget: 0,
    contextFileCountAfterInlineBudget: 0,
    contextFileBytesBeforeAggregateBudget: 0,
    contextFileBytesAfterAggregateBudget: 0,
    files: [],
    folders: [],
  }
}

function finalizeContextTiming(timing, startedAt, { contextFiles, skipped }) {
  timing.totalMs = getElapsedMs(startedAt)
  timing.attachedFileCount = Array.isArray(contextFiles) ? contextFiles.length : 0
  timing.skippedFileCount = Array.isArray(skipped) ? skipped.length : 0
  return timing
}

function recordAttachmentTiming(timing, fileTiming) {
  if (!fileTiming || typeof fileTiming !== 'object') {
    return
  }

  timing.files.push(fileTiming)
  addTimingMs(timing, 'attachmentWorkMs', fileTiming.totalMs)
  addTimingMs(timing, 'fileReadMs', fileTiming.fileReadMs)
  addTimingMs(timing, 'fileReadMs', fileTiming.sourceReadMs)
  addTimingMs(timing, 'localOfficeMs', fileTiming.localOfficeMs)
  addTimingMs(timing, 'officePdfCacheLookupMs', fileTiming.officePdfCacheLookupMs)
  addTimingMs(timing, 'officePdfCacheReadMs', fileTiming.officePdfCacheReadMs)
  addTimingMs(timing, 'officePdfCacheWriteMs', fileTiming.officePdfCacheWriteMs)
  if (fileTiming.officePdfCacheHit) {
    timing.officePdfCacheHitCount += 1
  }
  addTimingMs(timing, 'pdfPageCapMs', fileTiming.pdfPageCapMs)
  addTimingMs(timing, 'pdfTextExtractionMs', fileTiming.pdfTextExtractionMs)
  addTimingMs(timing, 'imageCompressionMs', fileTiming.imageCompressionMs)
  addTimingMs(timing, 'spreadsheetPreviewMs', fileTiming.spreadsheetPreviewMs)
}

function attachContextTimingToError(error, contextTiming) {
  if (error && typeof error === 'object') {
    error.contextTiming = contextTiming
  }
  return error
}

async function mapWithConcurrency(items, concurrency, mapper) {
  if (!Array.isArray(items) || items.length === 0) {
    return []
  }

  const workerCount = Math.max(1, Math.min(concurrency, items.length))
  const results = new Array(items.length)
  let nextIndex = 0

  async function worker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex
      nextIndex += 1
      results[currentIndex] = await mapper(items[currentIndex], currentIndex)
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()))
  return results
}

async function readFilePrefixBuffer(filePath, byteLimit) {
  const fileHandle = await fsp.open(filePath, 'r')
  try {
    const buffer = Buffer.alloc(byteLimit)
    const { bytesRead } = await fileHandle.read(buffer, 0, byteLimit, 0)
    return buffer.subarray(0, bytesRead)
  } finally {
    await fileHandle.close()
  }
}

const SUPPORTED_TEXT_EXTENSIONS = new Set([
  'c',
  'cc',
  'cpp',
  'css',
  'csv',
  'diff',
  'go',
  'html',
  'js',
  'json',
  'jsx',
  'markdown',
  'md',
  'mkd',
  'mjs',
  'patch',
  'py',
  'rb',
  'rs',
  'sh',
  'sql',
  'svg',
  'toml',
  'ts',
  'tsv',
  'tsx',
  'txt',
  'xml',
  'yaml',
  'yml',
])
const SUPPORTED_IMAGE_EXTENSIONS = new Set(['gif', 'jpeg', 'jpg', 'png', 'webp'])
const SUPPORTED_PDF_EXTENSIONS = new Set(['pdf'])
const SUPPORTED_OFFICE_EXTENSIONS = new Set([
  '123',
  '602',
  'abw',
  'bib',
  'cdr',
  'cgm',
  'cmx',
  'cwk',
  'dbf',
  'dif',
  'doc',
  'docm',
  'docx',
  'dot',
  'dotm',
  'dotx',
  'dxf',
  'emf',
  'eps',
  'epub',
  'fodg',
  'fodp',
  'fods',
  'fodt',
  'fopd',
  'hwp',
  'htm',
  'key',
  'ltx',
  'lwp',
  'mcw',
  'met',
  'mml',
  'mw',
  'numbers',
  'odg',
  'odm',
  'odp',
  'ods',
  'odt',
  'odd',
  'oth',
  'otg',
  'otp',
  'ots',
  'ott',
  'pages',
  'pdb',
  'pot',
  'potm',
  'potx',
  'pps',
  'ppsm',
  'ppsx',
  'psw',
  'ppt',
  'pptm',
  'pptx',
  'pub',
  'pxl',
  'rtf',
  'sda',
  'sdc',
  'sdd',
  'sdp',
  'sgl',
  'slk',
  'smf',
  'std',
  'sti',
  'stw',
  'svm',
  'swf',
  'sxc',
  'sxd',
  'sxg',
  'sxi',
  'sxm',
  'sxw',
  'uof',
  'uop',
  'uos',
  'vdx',
  'vor',
  'vsd',
  'vsdm',
  'vsdx',
  'wb2',
  'wk1',
  'wks',
  'wmf',
  'wpd',
  'wpg',
  'wps',
  'xls',
  'xlsb',
  'xlsm',
  'xlw',
  'xlsx',
  'xlt',
  'xltm',
  'xltx',
  'xhtml',
  'zabw',
])

function normalizeRelativePath(value) {
  return String(value || '')
    .replaceAll('\\', '/')
    .split('/')
    .filter(Boolean)
    .join('/')
}

function hasWorkspaceContextIgnoredPathSegment(relativePath) {
  return normalizeRelativePath(relativePath)
    .split('/')
    .some((segment) => WORKSPACE_CONTEXT_IGNORED_PATH_SEGMENTS.has(segment))
}

function getParentRelativePath(relativePath) {
  const normalized = normalizeRelativePath(relativePath)
  const slashIndex = normalized.lastIndexOf('/')
  return slashIndex === -1 ? '' : normalized.slice(0, slashIndex)
}

function sortContextEntries(left, right) {
  if (left.type === 'directory' && right.type !== 'directory') return -1
  if (left.type !== 'directory' && right.type === 'directory') return 1
  return left.relativePath.localeCompare(right.relativePath)
}

async function statWorkspaceEntry(workspaceRoot, relativePath) {
  const normalizedRelativePath = normalizeRelativePath(relativePath)
  const absolutePath = ensureInsideWorkspace(workspaceRoot, normalizedRelativePath)
  const stats = await fsp.stat(absolutePath)

  if (!stats.isFile() && !stats.isDirectory()) {
    return null
  }

  return {
    name: path.basename(normalizedRelativePath || workspaceRoot),
    relativePath: normalizedRelativePath,
    absolutePath,
    type: stats.isDirectory() ? 'directory' : 'file',
    size: stats.isFile() ? stats.size : 0,
    modifiedAt: stats.mtime.toISOString(),
  }
}

async function listTopLevelWorkspaceEntries(workspaceRoot) {
  const entries = await fsp.readdir(workspaceRoot, { withFileTypes: true })
  const result = []

  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    if (
      isIgnoredName(entry.name, entry.isDirectory()) ||
      hasWorkspaceContextIgnoredPathSegment(entry.name) ||
      (!entry.isFile() && !entry.isDirectory())
    ) {
      continue
    }

    const statEntry = await statWorkspaceEntry(workspaceRoot, entry.name)
    if (statEntry) {
      result.push(statEntry)
    }
  }

  return result.sort(sortContextEntries)
}

async function listDirectoryEntriesRecursive(
  workspaceRoot,
  rootRelativePath,
  skipped = [],
  options = {},
) {
  const rootPath = normalizeRelativePath(rootRelativePath)
  const ignoreWorkspaceIgnoredPathSegments =
    options.ignoreWorkspaceIgnoredPathSegments !== false
  const result = []

  async function walk(currentRelativePath) {
    const currentAbsolutePath = ensureInsideWorkspace(workspaceRoot, currentRelativePath)
    let children = []
    try {
      children = await fsp.readdir(currentAbsolutePath, { withFileTypes: true })
    } catch {
      skipped.push({
        relativePath: currentRelativePath,
        reason: 'unreadable_directory',
      })
      return
    }

    for (const child of children.sort((left, right) => left.name.localeCompare(right.name))) {
      if (
        isIgnoredName(child.name, child.isDirectory()) ||
        (ignoreWorkspaceIgnoredPathSegments &&
          hasWorkspaceContextIgnoredPathSegment(child.name)) ||
        (!child.isFile() && !child.isDirectory())
      ) {
        continue
      }

      const childRelativePath = currentRelativePath
        ? `${currentRelativePath}/${child.name}`
        : child.name
      let statEntry = null
      try {
        statEntry = await statWorkspaceEntry(workspaceRoot, childRelativePath)
      } catch {
        skipped.push({
          relativePath: childRelativePath,
          reason: 'unreadable_entry',
        })
        continue
      }
      if (!statEntry) {
        continue
      }

      result.push(statEntry)
      if (statEntry.type === 'directory') {
        await walk(statEntry.relativePath)
      }
    }
  }

  await walk(rootPath)
  return result.sort(sortContextEntries)
}

function getRecursiveFileSize(entries) {
  return entries
    .filter((entry) => entry.type === 'file')
    .reduce((total, entry) => total + entry.size, 0)
}

function getRecursiveItemCount(entries) {
  return entries.length
}

function getSupportedContextKind(relativePath) {
  const extension = getExtension(relativePath)
  if (SUPPORTED_PDF_EXTENSIONS.has(extension)) return 'pdf'
  if (SUPPORTED_OFFICE_EXTENSIONS.has(extension)) return 'office'
  if (SUPPORTED_IMAGE_EXTENSIONS.has(extension)) return 'image'
  if (SUPPORTED_TEXT_EXTENSIONS.has(extension)) return 'text'
  return null
}

function isLocalSpreadsheetContextPath(relativePath) {
  const extension = getExtension(relativePath)
  return extension === 'xlsx' || extension === 'xls'
}

function normalizeCommandOutput(value) {
  return typeof value === 'string' ? value : String(value || '')
}

function capUtf8StringToByteLimit(text, byteLimit) {
  const normalizedText = normalizeCommandOutput(text)
  if (Buffer.byteLength(normalizedText, 'utf8') <= byteLimit) {
    return {
      text: normalizedText,
      truncated: false,
      originalBytes: Buffer.byteLength(normalizedText, 'utf8'),
      outputBytes: Buffer.byteLength(normalizedText, 'utf8'),
    }
  }

  let low = 0
  let high = normalizedText.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (Buffer.byteLength(normalizedText.slice(0, mid), 'utf8') <= byteLimit) {
      low = mid
    } else {
      high = mid - 1
    }
  }

  const cappedText = normalizedText.slice(0, low)
  return {
    text: cappedText,
    truncated: true,
    originalBytes: Buffer.byteLength(normalizedText, 'utf8'),
    outputBytes: Buffer.byteLength(cappedText, 'utf8'),
  }
}

function capBufferTextToByteLimit(buffer, byteLimit) {
  const sourceBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer)
  const sourceText = sourceBuffer.toString('utf8')
  const normalizedBuffer = Buffer.from(sourceText, 'utf8')
  if (normalizedBuffer.byteLength <= byteLimit) {
    return {
      buffer: normalizedBuffer,
      applied: false,
      sizeCapApplied: false,
      encodingNormalized: normalizedBuffer.byteLength !== sourceBuffer.byteLength,
      originalBytes: sourceBuffer.byteLength,
      outputBytes: normalizedBuffer.byteLength,
    }
  }

  const capped = capUtf8StringToByteLimit(
    sourceText,
    byteLimit,
  )
  const outputBuffer = Buffer.from(capped.text, 'utf8')
  return {
    buffer: outputBuffer,
    applied: true,
    sizeCapApplied: true,
    encodingNormalized: normalizedBuffer.byteLength !== sourceBuffer.byteLength,
    originalBytes: sourceBuffer.byteLength,
    outputBytes: outputBuffer.byteLength,
  }
}

function formatSheetCell(value) {
  if (value === null || value === undefined) {
    return ''
  }

  return String(value).replace(/\r?\n/g, ' ').trim()
}

function getSheetRange(sheet) {
  if (!sheet?.['!ref']) {
    return null
  }

  try {
    return XLSX.utils.decode_range(sheet['!ref'])
  } catch {
    return null
  }
}

function getSheetDimensions(sheet) {
  const range = getSheetRange(sheet)
  if (!range) {
    return { rowCount: 0, columnCount: 0 }
  }

  return {
    rowCount: Math.max(0, range.e.r - range.s.r + 1),
    columnCount: Math.max(0, range.e.c - range.s.c + 1),
  }
}

function getNormalizedByteLimit(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.max(1, Math.floor(value))
    : WORKSPACE_CONTEXT_ATTACHMENT_LIMIT_BYTES
}

function getNormalizedAggregateSizeLimit(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.max(1, Math.floor(value))
    : WORKSPACE_CONTEXT_ATTACHMENT_LIMIT_BYTES
}

function getNormalizedLargeFileReductionThreshold(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.max(1, Math.floor(value))
    : WORKSPACE_CONTEXT_LARGE_FILE_REDUCTION_THRESHOLD_BYTES
}

function getLargeFileReductionTargetBytes(options = {}) {
  return Math.min(
    getNormalizedByteLimit(options.sizeLimitBytes),
    getNormalizedAggregateSizeLimit(options.aggregateSizeLimitBytes),
    getNormalizedLargeFileReductionThreshold(options.largeFileReductionThresholdBytes),
  )
}

function getSheetHeaderRow(sheet) {
  const range = getSheetRange(sheet)
  if (!range) {
    return []
  }

  return readSheetRow(sheet, range.s.r, range) ?? []
}

function readSheetRow(sheet, rowIndex, range) {
  const row = []
  let hasContent = false
  for (let columnIndex = range.s.c; columnIndex <= range.e.c; columnIndex += 1) {
    const cellAddress = XLSX.utils.encode_cell({
      r: rowIndex,
      c: columnIndex,
    })
    const cell = sheet[cellAddress]
    const cellValue = formatSheetCell(cell?.w ?? cell?.v)
    if (cellValue) {
      hasContent = true
    }
    row.push(cellValue)
  }

  return hasContent ? row : null
}

function workbookBufferToTabularText(buffer, options = {}) {
  const byteLimit = getNormalizedByteLimit(options.byteLimit)
  const workbook = XLSX.read(buffer, {
    type: 'buffer',
    cellDates: true,
    cellNF: false,
    cellStyles: false,
  })
  const lines = []
  let byteCount = 0
  let hitByteLimit = false

  function appendLine(line = '') {
    const normalizedLine = normalizeCommandOutput(line)
    const separatorBytes = lines.length > 0 ? 1 : 0
    const lineBytes = Buffer.byteLength(normalizedLine, 'utf8')
    if (byteCount + separatorBytes + lineBytes <= byteLimit) {
      lines.push(normalizedLine)
      byteCount += separatorBytes + lineBytes
      return true
    }

    const remainingBytes = byteLimit - byteCount - separatorBytes
    if (remainingBytes > 0) {
      const cappedLine = capUtf8StringToByteLimit(
        normalizedLine,
        remainingBytes,
      ).text
      lines.push(cappedLine)
      byteCount += separatorBytes + Buffer.byteLength(cappedLine, 'utf8')
    }
    hitByteLimit = true
    return false
  }

  appendLine('# Spreadsheet preview')
  appendLine(`Content byte limit: ${formatByteSize(byteLimit)}.`)
  appendLine('Sheet limit: none; shared byte budget still applies.')
  appendLine(`Workbook sheets: ${workbook.SheetNames.length}.`)
  appendLine('')

  for (const sheetName of workbook.SheetNames) {
    if (hitByteLimit) {
      break
    }
    const sheet = workbook.Sheets[sheetName]
    if (!sheet) {
      continue
    }

    const dimensions = getSheetDimensions(sheet)
    const range = getSheetRange(sheet)
    appendLine(`# Sheet: ${sheetName}`)
    appendLine(`Rows: ${dimensions.rowCount}`)
    appendLine(`Columns: ${dimensions.columnCount}`)

    if (!range) {
      appendLine('(empty sheet)')
      appendLine('')
      continue
    }

    const columns = getSheetHeaderRow(sheet)
      .map(formatSheetCell)
      .filter(Boolean)
    if (columns.length > 0) {
      appendLine(`Column preview: ${columns.join(' | ')}`)
    }

    appendLine('Rows:')
    let emittedRows = 0
    for (let rowIndex = range.s.r; rowIndex <= range.e.r; rowIndex += 1) {
      const row = readSheetRow(sheet, rowIndex, range)
      if (!row) {
        continue
      }
      emittedRows += 1
      if (!appendLine(row.map(formatSheetCell).join('\t'))) {
        break
      }
    }
    if (emittedRows === 0) {
      appendLine('(empty sheet)')
    }
    appendLine('')
  }

  return lines.join('\n').trim()
}

function buildSpreadsheetContentPreview(sourceBuffer, pdfSample, options = {}) {
  const renderedPageCount =
    typeof pdfSample?.originalPageCount === 'number'
      ? pdfSample.originalPageCount
      : 0
  const attachedPageCount =
    typeof pdfSample?.attachedPageCount === 'number'
      ? pdfSample.attachedPageCount
      : 0
  const pageLimit =
    typeof pdfSample?.pageLimit === 'number'
      ? pdfSample.pageLimit
      : null
  const pageLimitText =
    pageLimit === null ? 'none; byte budget still applies' : String(pageLimit)

  return [
    'Spreadsheet visual context:',
    '- Attached PDF was rendered from the full workbook before page limiting.',
    `- Attached the first ${attachedPageCount} of ${renderedPageCount} rendered PDF page(s); page sample limit is ${pageLimitText}.`,
    '',
    workbookBufferToTabularText(sourceBuffer, {
      byteLimit: options.byteLimit,
    }),
  ].join('\n')
}

function buildFolderStructurePreview(rootEntry, recursiveEntries, itemLimit) {
  const childrenByParent = new Map()
  for (const entry of recursiveEntries) {
    const parentPath = getParentRelativePath(entry.relativePath)
    const children = childrenByParent.get(parentPath) ?? []
    children.push(entry)
    childrenByParent.set(parentPath, children)
  }

  for (const children of childrenByParent.values()) {
    children.sort(sortContextEntries)
  }

  const lines = [`${rootEntry.relativePath}/`]
  let emittedItemCount = 0
  let currentParentPaths = [rootEntry.relativePath]
  let truncated = false

  while (currentParentPaths.length > 0) {
    const levelEntries = currentParentPaths.flatMap(
      (parentPath) => childrenByParent.get(parentPath) ?? [],
    )
    if (levelEntries.length === 0) {
      break
    }

    if (emittedItemCount + levelEntries.length > itemLimit) {
      truncated = true
      break
    }

    for (const entry of levelEntries) {
      const depth = Math.max(1, entry.relativePath.split('/').length - rootEntry.relativePath.split('/').length)
      const indent = '  '.repeat(depth)
      const suffix = entry.type === 'directory' ? '/' : ''
      lines.push(`${indent}- ${path.basename(entry.relativePath)}${suffix}`)
    }

    emittedItemCount += levelEntries.length
    currentParentPaths = levelEntries
      .filter((entry) => entry.type === 'directory')
      .map((entry) => entry.relativePath)
  }

  if (truncated) {
    lines.push(`  - ... deeper file structure omitted after ${itemLimit} items`)
  }

  return {
    text: lines.join('\n'),
    truncated,
    emittedItemCount,
  }
}

function createContextFileBuildError(reason, message) {
  const error = new Error(message)
  error.reason = reason
  return error
}

function getContextFileBuildErrorReason(error) {
  return typeof error?.reason === 'string'
    ? error.reason
    : 'unreadable_or_conversion_failed'
}

function normalizeTextContextMimeType(mimeType) {
  return typeof mimeType === 'string' && mimeType.startsWith('text/')
    ? mimeType
    : 'text/plain'
}

function getConvertedPdfFileName(fileName) {
  return `${fileName}.pdf`
}

function getPdfTextFileName(fileName) {
  return `${fileName}.txt`
}

function getCompressedImageFileName(fileName) {
  return `${fileName}.jpg`
}

function getOfficePdfCacheDirectory(value) {
  return typeof value === 'string' && value.trim()
    ? path.resolve(value)
    : ''
}

function buildOfficePdfCacheDescriptor({
  absolutePath,
  entry,
  sourceMimeType,
  cacheDirectory,
}) {
  const normalizedCacheDirectory = getOfficePdfCacheDirectory(cacheDirectory)
  if (!normalizedCacheDirectory) {
    return null
  }

  const sourceModifiedAt =
    typeof entry.modifiedAt === 'string' && entry.modifiedAt
      ? entry.modifiedAt
      : ''
  const sourceSize = typeof entry.size === 'number' ? entry.size : 0
  const sourcePath = path.resolve(absolutePath)
  const cacheKey = createHash('sha256')
    .update(sourcePath)
    .update('\0')
    .update(entry.relativePath)
    .update('\0')
    .update(String(sourceSize))
    .update('\0')
    .update(sourceModifiedAt)
    .update('\0')
    .update(sourceMimeType)
    .update('\0')
    .update(LIBREOFFICE_VERSION)
    .digest('hex')
  const shard = cacheKey.slice(0, 2)
  const directory = path.join(normalizedCacheDirectory, shard)

  return {
    cacheKey,
    directory,
    pdfPath: path.join(directory, `${cacheKey}.pdf`),
    metaPath: path.join(directory, `${cacheKey}.json`),
    metadata: {
      version: 1,
      cacheKey,
      sourcePath,
      relativePath: entry.relativePath,
      sourceSize,
      sourceModifiedAt,
      sourceMimeType,
      libreOfficeVersion: LIBREOFFICE_VERSION,
    },
  }
}

function isOfficePdfCacheMetadataValid(metadata, expectedMetadata) {
  return (
    metadata &&
    typeof metadata === 'object' &&
    metadata.version === expectedMetadata.version &&
    metadata.cacheKey === expectedMetadata.cacheKey &&
    metadata.sourcePath === expectedMetadata.sourcePath &&
    metadata.relativePath === expectedMetadata.relativePath &&
    metadata.sourceSize === expectedMetadata.sourceSize &&
    metadata.sourceModifiedAt === expectedMetadata.sourceModifiedAt &&
    metadata.sourceMimeType === expectedMetadata.sourceMimeType &&
    metadata.libreOfficeVersion === expectedMetadata.libreOfficeVersion
  )
}

async function readOfficePdfCache(cacheDescriptor) {
  if (!cacheDescriptor) {
    return null
  }

  try {
    const [rawMetadata, buffer] = await Promise.all([
      fsp.readFile(cacheDescriptor.metaPath, 'utf8'),
      fsp.readFile(cacheDescriptor.pdfPath),
    ])
    const metadata = JSON.parse(rawMetadata)
    if (
      !isOfficePdfCacheMetadataValid(
        metadata,
        cacheDescriptor.metadata,
      ) ||
      buffer.byteLength === 0
    ) {
      return null
    }

    return { buffer, metadata }
  } catch {
    return null
  }
}

async function writeOfficePdfCache(cacheDescriptor, buffer) {
  if (!cacheDescriptor || !Buffer.isBuffer(buffer) || buffer.byteLength === 0) {
    return false
  }

  await fsp.mkdir(cacheDescriptor.directory, { recursive: true })
  const createdAt = new Date().toISOString()
  const metadata = {
    ...cacheDescriptor.metadata,
    createdAt,
    pdfBytes: buffer.byteLength,
  }
  const nonce = `${process.pid}-${randomUUID()}`
  const tmpPdfPath = `${cacheDescriptor.pdfPath}.${nonce}.tmp`
  const tmpMetaPath = `${cacheDescriptor.metaPath}.${nonce}.tmp`

  await Promise.all([
    fsp.writeFile(tmpPdfPath, buffer),
    fsp.writeFile(tmpMetaPath, `${JSON.stringify(metadata, null, 2)}\n`),
  ])

  try {
    await Promise.all([
      fsp.rename(tmpPdfPath, cacheDescriptor.pdfPath),
      fsp.rename(tmpMetaPath, cacheDescriptor.metaPath),
    ])
    return true
  } catch (error) {
    await Promise.all([
      fsp.rm(tmpPdfPath, { force: true }).catch(() => {}),
      fsp.rm(tmpMetaPath, { force: true }).catch(() => {}),
    ])
    throw error
  }
}

export async function convertOfficeDocumentToPdfBuffer(
  absolutePath,
  entry,
  { runLibreOffice, officePdfCacheDirectory } = {},
) {
  const totalStartedAt = performance.now()
  const timing = {
    officePdfCacheHit: false,
    officePdfCacheLookupMs: 0,
    officePdfCacheReadMs: 0,
    officePdfCacheWriteMs: 0,
    sourceReadMs: 0,
    localOfficeMs: 0,
    totalMs: 0,
  }
  const sourceMimeType = inferMimeType(entry.relativePath) ?? 'application/octet-stream'
  const cacheDescriptor = buildOfficePdfCacheDescriptor({
    absolutePath,
    entry,
    sourceMimeType,
    cacheDirectory: officePdfCacheDirectory,
  })
  if (cacheDescriptor) {
    const cacheLookupStartedAt = performance.now()
    const cached = await readOfficePdfCache(cacheDescriptor)
    timing.officePdfCacheLookupMs = getElapsedMs(cacheLookupStartedAt)
    if (cached) {
      timing.officePdfCacheHit = true
      timing.officePdfCacheReadMs = timing.officePdfCacheLookupMs
      let sourceBuffer = null
      if (isLocalSpreadsheetContextPath(entry.relativePath)) {
        const readStartedAt = performance.now()
        sourceBuffer = await fsp.readFile(absolutePath)
        timing.sourceReadMs = getElapsedMs(readStartedAt)
      }
      timing.totalMs = getElapsedMs(totalStartedAt)
      return {
        buffer: cached.buffer,
        sourceBuffer,
        timing,
      }
    }
  }

  const readStartedAt = performance.now()
  const sourceBuffer = await fsp.readFile(absolutePath)
  timing.sourceReadMs = getElapsedMs(readStartedAt)
  const conversionStartedAt = performance.now()
  let pdfBuffer
  try {
    pdfBuffer = await renderOfficePdf(sourceBuffer, entry.name, runLibreOffice)
  } catch (cause) {
    timing.localOfficeMs = getElapsedMs(conversionStartedAt)
    timing.totalMs = getElapsedMs(totalStartedAt)
    const error = createContextFileBuildError(
      'office_conversion_failed',
      `Could not convert ${entry.relativePath} with LibreOffice: ${cause.message}`,
    )
    error.cause = cause
    throw attachContextTimingToError(error, timing)
  }
  timing.localOfficeMs = getElapsedMs(conversionStartedAt)

  if (cacheDescriptor) {
    const cacheWriteStartedAt = performance.now()
    try {
      await writeOfficePdfCache(cacheDescriptor, pdfBuffer)
    } catch {
      // Cache writes are an optimization; failed writes should not block context.
    }
    timing.officePdfCacheWriteMs = getElapsedMs(cacheWriteStartedAt)
  }

  timing.totalMs = getElapsedMs(totalStartedAt)
  return {
    buffer: pdfBuffer,
    sourceBuffer,
    timing,
  }
}

async function buildPdfPrefixBuffer(sourcePdf, pageCount) {
  const outputPdf = await PDFDocument.create()
  const pageIndexes = Array.from({ length: pageCount }, (_, index) => index)
  const pages = await outputPdf.copyPages(sourcePdf, pageIndexes)
  for (const page of pages) {
    outputPdf.addPage(page)
  }

  return Buffer.from(await outputPdf.save())
}

async function capPdfBufferForContext(buffer, { byteLimit } = {}) {
  const normalizedByteLimit =
    typeof byteLimit === 'number' && Number.isFinite(byteLimit) && byteLimit > 0
      ? Math.floor(byteLimit)
      : WORKSPACE_CONTEXT_ATTACHMENT_LIMIT_BYTES
  let sourcePdf
  try {
    sourcePdf = await PDFDocument.load(buffer)
  } catch (error) {
    throw createContextFileBuildError(
      'pdf_page_cap_failed',
      `Could not inspect converted PDF page count: ${error instanceof Error ? error.message : String(error)}`,
    )
  }

  const originalPageCount = sourcePdf.getPageCount()
  const requestedPageCount = originalPageCount
  const originalBytes = Buffer.byteLength(buffer)
  if (originalBytes <= normalizedByteLimit) {
    return {
      buffer,
      originalPageCount,
      attachedPageCount: originalPageCount,
      pageLimit: null,
      byteLimit: normalizedByteLimit,
      applied: false,
      byteLimitApplied: false,
      pageLimitApplied: false,
      originalBytes,
      outputBytes: originalBytes,
    }
  }

  let firstPageBuffer = null
  if (requestedPageCount > 0) {
    firstPageBuffer = await buildPdfPrefixBuffer(sourcePdf, 1)
  }
  if (!firstPageBuffer || firstPageBuffer.byteLength > normalizedByteLimit) {
    throw createContextFileBuildError(
      'context_size_limit',
      `Could not fit the first PDF page within ${formatByteSize(normalizedByteLimit)}.`,
    )
  }

  let low = 1
  let high = requestedPageCount
  let bestPageCount = 1
  let bestBuffer = firstPageBuffer

  while (low <= high) {
    const mid = Math.floor((low + high) / 2)
    const candidateBuffer =
      mid === 1 ? firstPageBuffer : await buildPdfPrefixBuffer(sourcePdf, mid)
    if (candidateBuffer.byteLength <= normalizedByteLimit) {
      bestPageCount = mid
      bestBuffer = candidateBuffer
      low = mid + 1
    } else {
      high = mid - 1
    }
  }

  return {
    buffer: bestBuffer,
    originalPageCount,
    attachedPageCount: bestPageCount,
    pageLimit: null,
    byteLimit: normalizedByteLimit,
    applied: true,
    byteLimitApplied: originalBytes > normalizedByteLimit || bestBuffer.byteLength < originalBytes,
    pageLimitApplied: false,
    originalBytes,
    outputBytes: bestBuffer.byteLength,
  }
}

function shouldReduceLargeFileContext(entry, kind, options = {}) {
  return (
    options.reduceLargeFileContext === true &&
    (kind === 'pdf' || kind === 'image') &&
    typeof entry?.size === 'number' &&
    entry.size > getNormalizedLargeFileReductionThreshold(
      options.largeFileReductionThresholdBytes,
    )
  )
}

async function loadImageContextCanvasModule() {
  try {
    return await import('@napi-rs/canvas')
  } catch (error) {
    throw createContextFileBuildError(
      'image_decoder_unavailable',
      `Image decoder is unavailable: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

async function decodeImageBufferForContext(sourceBuffer, canvasModule) {
  try {
    const image = await canvasModule.loadImage(sourceBuffer)
    const width = Math.round(image.width || 0)
    const height = Math.round(image.height || 0)
    if (width < 1 || height < 1) {
      throw new Error('decoded image has no positive dimensions')
    }
    return image
  } catch (error) {
    throw createContextFileBuildError(
      'invalid_image_data',
      `Image context could not be decoded: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

async function assertImageBufferDecodableForContext(sourceBuffer) {
  const canvasModule = await loadImageContextCanvasModule()
  await decodeImageBufferForContext(sourceBuffer, canvasModule)
}

async function extractPdfTextToContextBuffer(absolutePath, entry, options = {}) {
  const startedAt = performance.now()
  const targetByteLimit = getLargeFileReductionTargetBytes(options)

  try {
    const result = await readPdfTextWithMetadata(absolutePath, {
      maxChars: targetByteLimit,
      appendTruncationNotice: false,
      asciiOnly: true,
    })
    const cappedText = capUtf8StringToByteLimit(
      normalizeCommandOutput(result.text).trim(),
      targetByteLimit,
    )
    const text = cappedText.text.trim()
    if (!text) {
      const error = createContextFileBuildError(
        'pdf_text_extraction_empty',
        `PDF text extractor returned no text for ${entry.relativePath}.`,
      )
      throw error
    }

    return {
      buffer: Buffer.from(text, 'utf8'),
      fileName: getPdfTextFileName(entry.name),
      mimeType: 'text/plain',
      timing: {
        pdfTextExtractionMs: getElapsedMs(startedAt),
        pdfTextPageCount: result.pageCount,
        pdfTextExtractedCharCount: result.extractedCharCount,
        pdfTextReturnedCharCount: text.length,
        pdfTextTruncated: Boolean(result.truncated || cappedText.truncated),
        contextReduction: 'pdf-text',
        outputBytesBeforeContextSizeCap: cappedText.originalBytes,
        outputBytesAfterContextSizeCap: Buffer.byteLength(text, 'utf8'),
      },
      metadata: {
        contextReduction: 'pdf-text',
        sourceSize: entry.size,
      },
    }
  } catch (error) {
    const timing = {
      pdfTextExtractionMs: getElapsedMs(startedAt),
      contextReduction: 'pdf-text',
      totalMs: getElapsedMs(startedAt),
    }
    throw attachContextTimingToError(error, timing)
  }
}

async function compressImageBufferToJpeg(sourceBuffer, options = {}) {
  const startedAt = performance.now()
  const targetByteLimit = getLargeFileReductionTargetBytes(options)
  const canvasModule = await loadImageContextCanvasModule()

  try {
    const { createCanvas } = canvasModule
    const image = await decodeImageBufferForContext(sourceBuffer, canvasModule)
    const originalWidth = Math.max(1, image.width || 1)
    const originalHeight = Math.max(1, image.height || 1)
    const largestDimension = Math.max(originalWidth, originalHeight)
    const initialScale =
      largestDimension > IMAGE_CONTEXT_COMPRESSION_MAX_DIMENSION
        ? IMAGE_CONTEXT_COMPRESSION_MAX_DIMENSION / largestDimension
        : 1
    let best = null

    for (const scaleStep of IMAGE_CONTEXT_COMPRESSION_SCALE_STEPS) {
      const scale = Math.min(1, initialScale * scaleStep)
      const width = Math.max(1, Math.round(originalWidth * scale))
      const height = Math.max(1, Math.round(originalHeight * scale))
      const canvas = createCanvas(width, height)
      const context = canvas.getContext('2d')
      context.drawImage(image, 0, 0, width, height)

      for (const quality of IMAGE_CONTEXT_COMPRESSION_QUALITY_STEPS) {
        const candidate = canvas.toBuffer('image/jpeg', quality)
        if (!best || candidate.byteLength < best.buffer.byteLength) {
          best = {
            buffer: candidate,
            width,
            height,
            quality,
          }
        }
        if (candidate.byteLength <= targetByteLimit) {
          return {
            ...best,
            targetByteLimit,
            targetMet: true,
            imageCompressionMs: getElapsedMs(startedAt),
          }
        }
      }
    }

    if (best && best.buffer.byteLength < sourceBuffer.byteLength) {
      return {
        ...best,
        targetByteLimit,
        targetMet: false,
        imageCompressionMs: getElapsedMs(startedAt),
      }
    }

    throw createContextFileBuildError(
      'image_compression_failed',
      'Image compression did not reduce the attachment size.',
    )
  } catch (error) {
    if (error?.reason) {
      throw error
    }
    throw createContextFileBuildError(
      'image_compression_failed',
      `Image compression failed: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

async function buildContextFile(workspaceRoot, entry, conversionOptions = {}) {
  const startedAt = performance.now()
  const kind = getSupportedContextKind(entry.relativePath)
  if (!kind) {
    return null
  }

  const absolutePath = ensureInsideWorkspace(workspaceRoot, entry.relativePath)
  let buffer = null
  let mimeType = inferMimeType(entry.relativePath) ?? 'application/octet-stream'
  let fileName = entry.name
  let sourceMimeType
  let spreadsheetSource
  let contentPreview
  let reductionMetadata = {}
  const timing = {
    relativePath: entry.relativePath,
    kind,
    sourceBytes: entry.size,
    status: 'attached',
    totalMs: 0,
  }

  try {
    if (kind === 'office') {
      sourceMimeType = mimeType
      const conversion = await convertOfficeDocumentToPdfBuffer(
        absolutePath,
        entry,
        conversionOptions,
      )
      buffer = conversion.buffer
      Object.assign(timing, conversion.timing)
      mimeType = 'application/pdf'
      fileName = getConvertedPdfFileName(entry.name)
      spreadsheetSource = conversion.sourceBuffer
    } else {
      const readStartedAt = performance.now()
      let directFileReadMeasured = false
      if (kind === 'pdf' && shouldReduceLargeFileContext(entry, kind, conversionOptions)) {
        sourceMimeType = mimeType
        const extraction = await extractPdfTextToContextBuffer(
          absolutePath,
          entry,
          conversionOptions,
        )
        buffer = extraction.buffer
        Object.assign(timing, extraction.timing)
        Object.assign(reductionMetadata, extraction.metadata)
        mimeType = extraction.mimeType
        fileName = extraction.fileName
      } else if (kind === 'text') {
        if (!mimeType.startsWith('text/')) {
          sourceMimeType = mimeType
          mimeType = normalizeTextContextMimeType(mimeType)
        }
        buffer = await readFilePrefixBuffer(
          absolutePath,
          conversionOptions.sizeLimitBytes,
        )
        directFileReadMeasured = true
      } else if (
        kind === 'image' &&
        shouldReduceLargeFileContext(entry, kind, conversionOptions)
      ) {
        sourceMimeType = mimeType
        const sourceBuffer = await fsp.readFile(absolutePath)
        timing.fileReadMs = getElapsedMs(readStartedAt)
        directFileReadMeasured = true
        const compressed = await compressImageBufferToJpeg(
          sourceBuffer,
          conversionOptions,
        )
        buffer = compressed.buffer
        mimeType = 'image/jpeg'
        fileName = getCompressedImageFileName(entry.name)
        timing.imageCompressionMs = compressed.imageCompressionMs
        timing.imageCompressionWidth = compressed.width
        timing.imageCompressionHeight = compressed.height
        timing.imageCompressionQuality = compressed.quality
        timing.imageCompressionTargetBytes = compressed.targetByteLimit
        timing.imageCompressionTargetMet = compressed.targetMet
        timing.outputBytesBeforeImageCompression = sourceBuffer.byteLength
        timing.outputBytesAfterImageCompression = compressed.buffer.byteLength
        reductionMetadata = {
          contextReduction: 'image-compression',
          sourceSize: entry.size,
        }
      } else if (kind === 'image') {
        buffer = await fsp.readFile(absolutePath)
        directFileReadMeasured = true
        if (entry.size > conversionOptions.sizeLimitBytes) {
          throw createContextFileBuildError(
            'context_size_limit',
            `Image context exceeds ${formatByteSize(conversionOptions.sizeLimitBytes)} and cannot be truncated without corrupting the image.`,
          )
        }
        await assertImageBufferDecodableForContext(buffer)
      } else {
        buffer = await fsp.readFile(absolutePath)
        directFileReadMeasured = true
      }
      if (
        directFileReadMeasured &&
        (typeof timing.fileReadMs !== 'number' || timing.fileReadMs === 0)
      ) {
        timing.fileReadMs = getElapsedMs(readStartedAt)
      }
      if (kind === 'text' && entry.size > conversionOptions.sizeLimitBytes) {
        timing.contextSizeCapApplied = true
        timing.outputBytesBeforeContextSizeCap = entry.size
        timing.outputBytesAfterContextSizeCap = buffer.byteLength
      }
    }
    if (mimeType === 'application/pdf') {
      const pageCapStartedAt = performance.now()
      const pdfSample = await capPdfBufferForContext(buffer, {
        byteLimit: conversionOptions.sizeLimitBytes,
      })
      timing.pdfPageCapMs = getElapsedMs(pageCapStartedAt)
      timing.pdfPageCapOriginalPages = pdfSample.originalPageCount
      timing.pdfPageCapAttachedPages = pdfSample.attachedPageCount
      timing.pdfPageCapLimit = pdfSample.pageLimit
      timing.pdfPageCapByteLimit = pdfSample.byteLimit
      timing.pdfPageCapApplied = pdfSample.applied
      timing.pdfPageCapByteLimitApplied = pdfSample.byteLimitApplied
      timing.outputBytesBeforePdfPageCap = pdfSample.originalBytes
      buffer = pdfSample.buffer
      if (kind === 'office' && isLocalSpreadsheetContextPath(entry.relativePath)) {
        const previewStartedAt = performance.now()
        contentPreview = buildSpreadsheetContentPreview(
          spreadsheetSource,
          pdfSample,
          { byteLimit: conversionOptions.sizeLimitBytes },
        )
        timing.spreadsheetPreviewMs = getElapsedMs(previewStartedAt)
      }
    }
  } catch (error) {
    const contextTiming = {
      ...timing,
      ...(error && typeof error === 'object' && error.contextTiming
        ? error.contextTiming
        : {}),
      status: 'skipped',
      reason: getContextFileBuildErrorReason(error),
      totalMs: getElapsedMs(startedAt),
    }
    throw attachContextTimingToError(error, contextTiming)
  }

  if (mimeType.startsWith('text/') || mimeType === 'application/json') {
    const cappedText = capBufferTextToByteLimit(
      buffer,
      conversionOptions.sizeLimitBytes,
    )
    buffer = cappedText.buffer
    timing.contextSizeCapApplied = Boolean(
      timing.contextSizeCapApplied || cappedText.sizeCapApplied,
    )
    if (cappedText.encodingNormalized) {
      timing.textEncodingNormalized = true
    }
    timing.outputBytesBeforeContextSizeCap =
      timing.outputBytesBeforeContextSizeCap ?? cappedText.originalBytes
    timing.outputBytesAfterContextSizeCap = cappedText.outputBytes
  } else if (buffer.byteLength > conversionOptions.sizeLimitBytes) {
    const error = createContextFileBuildError(
      'context_size_limit',
      `File context exceeded ${formatByteSize(conversionOptions.sizeLimitBytes)} after format-specific processing.`,
    )
    const contextTiming = {
      ...timing,
      status: 'skipped',
      reason: 'context_size_limit',
      mimeType,
      outputBytes: buffer.byteLength,
      totalMs: getElapsedMs(startedAt),
    }
    throw attachContextTimingToError(error, contextTiming)
  }

  timing.mimeType = mimeType
  timing.outputBytes = buffer.byteLength
  timing.totalMs = getElapsedMs(startedAt)
  const pdfPageCapMetadata =
    typeof timing.pdfPageCapOriginalPages === 'number'
      ? {
          pdfPageCapApplied: Boolean(timing.pdfPageCapApplied),
          pdfOriginalPageCount: timing.pdfPageCapOriginalPages,
          pdfAttachedPageCount: timing.pdfPageCapAttachedPages,
          pdfPageLimit: timing.pdfPageCapLimit,
          pdfByteLimit: timing.pdfPageCapByteLimit,
          pdfByteLimitApplied: Boolean(timing.pdfPageCapByteLimitApplied),
        }
      : {}

  return {
    contextFile: {
      fileName,
      relativePath: entry.relativePath,
      mimeType,
      size: buffer.byteLength,
      data: buffer.toString('base64'),
      ...(sourceMimeType ? { sourceMimeType } : {}),
      ...reductionMetadata,
      ...pdfPageCapMetadata,
    },
    contentPreview,
    timing,
  }
}

function getContextFileDecodedSize(contextFile) {
  if (typeof contextFile?.size === 'number' && Number.isFinite(contextFile.size)) {
    return Math.max(0, Math.floor(contextFile.size))
  }
  if (typeof contextFile?.data === 'string') {
    return Math.floor((contextFile.data.length * 3) / 4)
  }
  return 0
}

function getNormalizedInlineFileLimit(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return WORKSPACE_CONTEXT_INLINE_FILE_LIMIT
  }

  return Math.max(1, Math.floor(value))
}

function compareInlineFileDropPriority(left, right) {
  const leftIsNested = left.folderRootRelativePath ? 1 : 0
  const rightIsNested = right.folderRootRelativePath ? 1 : 0
  if (leftIsNested !== rightIsNested) {
    return rightIsNested - leftIsNested
  }

  const sizeDifference =
    getContextFileDecodedSize(left.contextFile) -
    getContextFileDecodedSize(right.contextFile)
  return sizeDifference || left.entry.relativePath.localeCompare(right.entry.relativePath)
}

function enforceAggregateContextFileBudget(
  results,
  aggregateSizeLimitBytes,
  inlineFileLimit = WORKSPACE_CONTEXT_INLINE_FILE_LIMIT,
) {
  const attachments = results.filter((result) => result.contextFile)
  const normalizedInlineFileLimit = getNormalizedInlineFileLimit(inlineFileLimit)
  const totalBytesBeforeBudget = attachments.reduce(
    (total, result) => total + getContextFileDecodedSize(result.contextFile),
    0,
  )

  let totalBytesAfterBudget = totalBytesBeforeBudget
  const droppedPathSet = new Set()
  const droppedReasonByPath = new Map()
  const aggregateDroppedPathSet = new Set()
  const inlineDroppedPathSet = new Set()
  const sortedAttachments = attachments.slice().sort((left, right) => {
    const sizeDifference =
      getContextFileDecodedSize(right.contextFile) -
      getContextFileDecodedSize(left.contextFile)
    return sizeDifference || left.entry.relativePath.localeCompare(right.entry.relativePath)
  })

  for (const result of sortedAttachments) {
    if (totalBytesAfterBudget <= aggregateSizeLimitBytes) {
      break
    }
    droppedPathSet.add(result.entry.relativePath)
    droppedReasonByPath.set(result.entry.relativePath, 'aggregate_size_limit')
    aggregateDroppedPathSet.add(result.entry.relativePath)
    totalBytesAfterBudget -= getContextFileDecodedSize(result.contextFile)
  }

  const attachmentsAfterAggregateBudget = attachments.filter(
    (result) => !droppedPathSet.has(result.entry.relativePath),
  )
  const contextFileCountBeforeInlineBudget = attachmentsAfterAggregateBudget.length
  if (attachmentsAfterAggregateBudget.length > normalizedInlineFileLimit) {
    const filesToDropCount =
      attachmentsAfterAggregateBudget.length - normalizedInlineFileLimit
    const inlineDropCandidates = attachmentsAfterAggregateBudget
      .slice()
      .sort(compareInlineFileDropPriority)
      .slice(0, filesToDropCount)
    for (const result of inlineDropCandidates) {
      droppedPathSet.add(result.entry.relativePath)
      droppedReasonByPath.set(result.entry.relativePath, 'inline_file_limit')
      inlineDroppedPathSet.add(result.entry.relativePath)
      totalBytesAfterBudget -= getContextFileDecodedSize(result.contextFile)
    }
  }

  return {
    totalBytesBeforeBudget,
    totalBytesAfterBudget,
    contextFileCountBeforeInlineBudget,
    contextFileCountAfterInlineBudget: attachments.length - droppedPathSet.size,
    droppedPathSet,
    droppedReasonByPath,
    aggregateDroppedPathSet,
    inlineDroppedPathSet,
    inlineFileLimit: normalizedInlineFileLimit,
  }
}

function buildRootFileContext(
  entry,
  { attachmentMode = 'full', attachmentSkipReasons = [], contentPreview } = {},
) {
  const context = {
    fileName: entry.name,
    relativePath: entry.relativePath,
    type: 'file',
    mimeType: inferMimeType(entry.relativePath),
    size: entry.size,
  }

  if (attachmentMode !== 'full') {
    context.attachmentMode = attachmentMode
  }
  if (attachmentSkipReasons.length > 0) {
    context.attachmentSkipReasons = attachmentSkipReasons
  }
  if (typeof contentPreview === 'string' && contentPreview.trim()) {
    context.contentPreview = contentPreview.trim()
  }

  return context
}

function buildRootFileSkippedContext(entry, reason) {
  return buildRootFileContext(entry, {
    attachmentMode: 'filename-only',
    attachmentSkipReasons: [reason],
    contentPreview: `File content omitted because attachment failed: ${reason}.`,
  })
}

function buildRootFolderContext(
  entry,
  recursiveEntries,
  folderItemLimit,
  { attachmentMode = 'full', attachmentSkipReasons = [] } = {},
) {
  const structurePreview = buildFolderStructurePreview(
    entry,
    recursiveEntries,
    folderItemLimit,
  )
  const isFilenameOnly = attachmentMode === 'filename-only'

  return {
    fileName: entry.name,
    relativePath: entry.relativePath,
    type: 'directory',
    mimeType: 'inode/directory',
    size: getRecursiveFileSize(recursiveEntries),
    recursiveItemCount: getRecursiveItemCount(recursiveEntries),
    attachmentMode,
    ...(attachmentSkipReasons.length > 0 ? { attachmentSkipReasons } : {}),
    contentPreview: `${isFilenameOnly ? 'Folder structure (file contents omitted because folder exceeded context limits):' : 'Folder structure:'}\n${structurePreview.text}`,
  }
}

function appendFolderPromptContentPreview({
  folderContext,
  entry,
  contentPreview,
}) {
  const normalizedPreview =
    typeof contentPreview === 'string' ? contentPreview.trim() : ''
  if (!folderContext || !normalizedPreview) {
    return
  }

  const section = [
    `Extracted local text for ${entry.relativePath}:`,
    normalizedPreview,
  ].join('\n')

  folderContext.contentPreview = [
    folderContext.contentPreview,
    section,
  ].join('\n\n')
}

function buildContextTree(rootContexts) {
  if (rootContexts.length === 0) {
    return ''
  }

  const lines = ['CONTEXT FILE STRUCTURE:']
  for (const context of rootContexts) {
    if (context.type === 'directory' && context.contentPreview) {
      lines.push(context.contentPreview.replace(/^Folder structure:\n/, ''))
      continue
    }

    lines.push(`${context.relativePath}`)
  }

  return lines.join('\n')
}

function normalizeRootRelativePaths(rootRelativePaths) {
  if (!Array.isArray(rootRelativePaths)) {
    return []
  }

  const seen = new Set()
  const normalized = []
  for (const rawPath of rootRelativePaths) {
    const relativePath = normalizeRelativePath(rawPath)
    if (!relativePath || seen.has(relativePath)) {
      continue
    }

    seen.add(relativePath)
    normalized.push(relativePath)
  }

  return normalized
}

export async function buildWorkspaceContext({
  workspaceRoot,
  rootRelativePaths,
  sizeLimitBytes = WORKSPACE_CONTEXT_ATTACHMENT_LIMIT_BYTES,
  folderItemLimit = WORKSPACE_CONTEXT_FOLDER_ITEM_LIMIT,
  runLibreOffice,
  officePdfCacheDirectory,
  aggregateSizeLimitBytes = WORKSPACE_CONTEXT_ATTACHMENT_LIMIT_BYTES,
  largeFileReductionThresholdBytes = WORKSPACE_CONTEXT_LARGE_FILE_REDUCTION_THRESHOLD_BYTES,
} = {}) {
  const startedAt = performance.now()
  const timing = createContextTiming()
  const normalizedAggregateSizeLimitBytes =
    getNormalizedAggregateSizeLimit(aggregateSizeLimitBytes)
  const normalizedLargeFileReductionThresholdBytes =
    getNormalizedLargeFileReductionThreshold(largeFileReductionThresholdBytes)
  timing.aggregateSizeLimitBytes = normalizedAggregateSizeLimitBytes
  if (typeof workspaceRoot !== 'string' || !workspaceRoot.trim()) {
    return {
      fileContexts: [],
      workspaceContext: { tree: '', files: [] },
      contextFiles: [],
      skipped: [],
      timing: finalizeContextTiming(timing, startedAt, {
        contextFiles: [],
        skipped: [],
      }),
    }
  }

  const normalizedWorkspaceRoot = path.resolve(workspaceRoot)
  const normalizedRootRelativePaths = normalizeRootRelativePaths(rootRelativePaths)
  const fileContexts = []
  const contextFiles = []
  const skipped = []
  const pendingAttachments = []
  const queuedAttachmentPathSet = new Set()
  const folderContextByRelativePath = new Map()
  let aggregateSourceBytes = 0
  const conversionOptions = {
    runLibreOffice,
    officePdfCacheDirectory,
    sizeLimitBytes,
    aggregateSizeLimitBytes: normalizedAggregateSizeLimitBytes,
    largeFileReductionThresholdBytes: normalizedLargeFileReductionThresholdBytes,
    reduceLargeFileContext: false,
  }
  function queueAttachment(entry, { rootContext = null, folderRootRelativePath = '' } = {}) {
    if (queuedAttachmentPathSet.has(entry.relativePath)) {
      return false
    }

    queuedAttachmentPathSet.add(entry.relativePath)
    pendingAttachments.push({ entry, rootContext, folderRootRelativePath })
    return true
  }

  const rootResolveStartedAt = performance.now()
  const rootEntries =
    normalizedRootRelativePaths.length > 0
      ? (
          await Promise.all(
            normalizedRootRelativePaths.map(async (relativePath) => {
              try {
                const entry = await statWorkspaceEntry(
                  normalizedWorkspaceRoot,
                  relativePath,
                )
                return isIgnoredWorkspacePath(
                  normalizedWorkspaceRoot,
                  entry.absolutePath,
                  entry.type === 'directory',
                )
                  ? null
                  : entry
              } catch {
                skipped.push({
                  relativePath,
                  reason: 'unreadable_entry',
                })
                return null
              }
            }),
          )
        ).filter(Boolean)
      : await listTopLevelWorkspaceEntries(normalizedWorkspaceRoot)
  timing.rootResolveMs = getElapsedMs(rootResolveStartedAt)

  for (const rootEntry of rootEntries.sort(sortContextEntries)) {
    if (rootEntry.type === 'file') {
      aggregateSourceBytes += rootEntry.size
      const rootKind = getSupportedContextKind(rootEntry.relativePath)
      const rootContext = buildRootFileContext(rootEntry)
      if (!rootKind) {
        skipped.push({
          relativePath: rootEntry.relativePath,
          reason: 'unsupported_format',
        })
        recordAttachmentTiming(timing, {
          relativePath: rootEntry.relativePath,
          kind: 'unsupported',
          sourceBytes: rootEntry.size,
          status: 'skipped',
          reason: 'unsupported_format',
          totalMs: 0,
        })
        continue
      }

      queueAttachment(rootEntry, { rootContext })
      continue
    }

    const directoryWalkStartedAt = performance.now()
    const recursiveEntries = await listDirectoryEntriesRecursive(
      normalizedWorkspaceRoot,
      rootEntry.relativePath,
      skipped,
      {
        ignoreWorkspaceIgnoredPathSegments:
          !hasWorkspaceContextIgnoredPathSegment(rootEntry.relativePath),
      },
    )
    const directoryWalkMs = getElapsedMs(directoryWalkStartedAt)
    addTimingMs(timing, 'directoryWalkMs', directoryWalkMs)
    const recursiveSize = getRecursiveFileSize(recursiveEntries)
    const recursiveItemCount = getRecursiveItemCount(recursiveEntries)
    aggregateSourceBytes += recursiveSize
    const attachmentSkipReasons = []

    if (recursiveItemCount > folderItemLimit) {
      attachmentSkipReasons.push('recursive_item_limit')
      skipped.push({
        relativePath: rootEntry.relativePath,
        reason: 'filename_only_recursive_item_limit',
        itemCount: recursiveItemCount,
        limit: folderItemLimit,
      })
    }

    const useFilenameOnlyContext = attachmentSkipReasons.length > 0
    if (useFilenameOnlyContext) {
      timing.filenameOnlyFolderCount += 1
    }
    timing.folders.push({
      relativePath: rootEntry.relativePath,
      recursiveSize,
      recursiveItemCount,
      attachmentMode: useFilenameOnlyContext ? 'filename-only' : 'full',
      attachmentSkipReasons,
      directoryWalkMs,
    })
    const folderContext = buildRootFolderContext(
      rootEntry,
      recursiveEntries,
      folderItemLimit,
      {
        attachmentMode: useFilenameOnlyContext ? 'filename-only' : 'full',
        attachmentSkipReasons,
      },
    )
    fileContexts.push(folderContext)
    folderContextByRelativePath.set(rootEntry.relativePath, folderContext)

    if (useFilenameOnlyContext) {
      continue
    }

    for (const entry of recursiveEntries.filter((candidate) => candidate.type === 'file')) {
      if (queuedAttachmentPathSet.has(entry.relativePath)) {
        continue
      }

      const entryKind = getSupportedContextKind(entry.relativePath)
      if (!entryKind) {
        skipped.push({
          relativePath: entry.relativePath,
          reason: 'unsupported_format',
        })
        recordAttachmentTiming(timing, {
          relativePath: entry.relativePath,
          kind: 'unsupported',
          sourceBytes: entry.size,
          status: 'skipped',
          reason: 'unsupported_format',
          totalMs: 0,
        })
        continue
      }

      queueAttachment(entry, { folderRootRelativePath: rootEntry.relativePath })
    }
  }

  timing.aggregateSourceBytes = aggregateSourceBytes
  conversionOptions.reduceLargeFileContext =
    aggregateSourceBytes > normalizedAggregateSizeLimitBytes
  timing.aggregateReductionApplied = conversionOptions.reduceLargeFileContext

  const attachmentBuildStartedAt = performance.now()
  const attachmentResults = await mapWithConcurrency(
    pendingAttachments,
    WORKSPACE_CONTEXT_ATTACHMENT_CONCURRENCY,
    async ({ entry, rootContext, folderRootRelativePath }) => {
      try {
        const contextFileResult = await buildContextFile(
          normalizedWorkspaceRoot,
          entry,
          conversionOptions,
        )
        return {
          entry,
          rootContext,
          folderRootRelativePath,
          contextFile: contextFileResult?.contextFile ?? null,
          contentPreview: contextFileResult?.contentPreview ?? null,
          timing: contextFileResult?.timing ?? null,
        }
      } catch (error) {
        return {
          entry,
          rootContext,
          folderRootRelativePath,
          error,
          timing: error?.contextTiming ?? null,
        }
      }
    },
  )
  timing.attachmentBuildMs = getElapsedMs(attachmentBuildStartedAt)

  const aggregateBudget = enforceAggregateContextFileBudget(
    attachmentResults.filter((result) => !result.error),
    normalizedAggregateSizeLimitBytes,
    WORKSPACE_CONTEXT_INLINE_FILE_LIMIT,
  )
  timing.contextFileBytesBeforeAggregateBudget =
    aggregateBudget.totalBytesBeforeBudget
  timing.contextFileBytesAfterAggregateBudget =
    aggregateBudget.totalBytesAfterBudget
  timing.aggregateBudgetDroppedFileCount =
    aggregateBudget.aggregateDroppedPathSet.size
  timing.inlineFileLimit = aggregateBudget.inlineFileLimit
  timing.inlineFileLimitDroppedFileCount = aggregateBudget.inlineDroppedPathSet.size
  timing.contextFileCountBeforeInlineBudget =
    aggregateBudget.contextFileCountBeforeInlineBudget
  timing.contextFileCountAfterInlineBudget =
    aggregateBudget.contextFileCountAfterInlineBudget

  for (const result of attachmentResults) {
    const aggregateBudgetDropped =
      aggregateBudget.droppedPathSet.has(result.entry.relativePath)
    const budgetDropReason =
      aggregateBudget.droppedReasonByPath.get(result.entry.relativePath) ?? ''
    if (aggregateBudgetDropped && result.timing) {
      result.timing.status = 'skipped'
      result.timing.reason = budgetDropReason
      result.timing.aggregateSizeLimitBytes = normalizedAggregateSizeLimitBytes
      result.timing.aggregateBytesBeforeBudget =
        aggregateBudget.totalBytesBeforeBudget
      result.timing.aggregateBytesAfterBudget =
        aggregateBudget.totalBytesAfterBudget
      result.timing.inlineFileLimit = aggregateBudget.inlineFileLimit
      result.timing.contextFileCountBeforeInlineBudget =
        aggregateBudget.contextFileCountBeforeInlineBudget
      result.timing.contextFileCountAfterInlineBudget =
        aggregateBudget.contextFileCountAfterInlineBudget
    }
    recordAttachmentTiming(timing, result.timing)

    if (result.error) {
      const reason = getContextFileBuildErrorReason(result.error)
      skipped.push({
        relativePath: result.entry.relativePath,
        reason,
      })
      if (result.rootContext) {
        fileContexts.push(buildRootFileSkippedContext(result.entry, reason))
      }
      continue
    }

    if (aggregateBudgetDropped) {
      skipped.push({
        relativePath: result.entry.relativePath,
        reason: budgetDropReason,
        size: getContextFileDecodedSize(result.contextFile),
        limit:
          budgetDropReason === 'inline_file_limit'
            ? aggregateBudget.inlineFileLimit
            : normalizedAggregateSizeLimitBytes,
      })
      if (result.rootContext) {
        const skipReason =
          budgetDropReason === 'inline_file_limit'
            ? 'inline_file_limit'
            : 'aggregate_size_limit'
        const contentPreview =
          budgetDropReason === 'inline_file_limit'
            ? 'File content omitted because the inline file count limit would be exceeded.'
            : 'File content omitted because the aggregate context payload would exceed the workspace attachment budget.'
        fileContexts.push(
          buildRootFileContext(result.entry, {
            attachmentMode: 'filename-only',
            attachmentSkipReasons: [skipReason],
            contentPreview,
          }),
        )
      }
      continue
    }

    if (result.folderRootRelativePath && result.contentPreview) {
      const folderContext = folderContextByRelativePath.get(
        result.folderRootRelativePath,
      )
      appendFolderPromptContentPreview({
        folderContext,
        entry: result.entry,
        contentPreview: result.contentPreview,
      })
    }

    if (!result.contextFile) {
      if (result.rootContext && result.contentPreview) {
        fileContexts.push(
          buildRootFileContext(result.entry, {
            contentPreview: result.contentPreview,
          }),
        )
      }
      continue
    }

    if (result.rootContext) {
      fileContexts.push(
        typeof result.contentPreview === 'string' && result.contentPreview.trim()
          ? buildRootFileContext(result.entry, {
              contentPreview: result.contentPreview,
            })
          : result.rootContext,
      )
    }
    contextFiles.push(result.contextFile)
  }

  return {
    fileContexts,
    workspaceContext: {
      tree: buildContextTree(fileContexts),
      files: fileContexts,
    },
    contextFiles,
    skipped,
    summary: {
      rootCount: rootEntries.length,
      acceptedRootCount: fileContexts.length,
      attachedFileCount: contextFiles.length,
      attachedFileBytes: timing.contextFileBytesAfterAggregateBudget,
      aggregateSourceBytes,
      aggregateSizeLimitBytes: normalizedAggregateSizeLimitBytes,
      aggregateReductionApplied: conversionOptions.reduceLargeFileContext,
      aggregateBudgetDroppedFileCount:
        aggregateBudget.aggregateDroppedPathSet.size,
      inlineFileLimit: aggregateBudget.inlineFileLimit,
      inlineFileLimitDroppedFileCount: aggregateBudget.inlineDroppedPathSet.size,
      contextFileCountBeforeInlineBudget:
        aggregateBudget.contextFileCountBeforeInlineBudget,
      contextFileCountAfterInlineBudget:
        aggregateBudget.contextFileCountAfterInlineBudget,
      largeFileReductionThresholdBytes: normalizedLargeFileReductionThresholdBytes,
      skippedCount: skipped.length,
      filenameOnlyRootCount: fileContexts.filter(
        (fileContext) => fileContext.attachmentMode === 'filename-only',
      ).length,
      sizeLimit: formatByteSize(sizeLimitBytes),
      folderItemLimit,
    },
    timing: finalizeContextTiming(timing, startedAt, { contextFiles, skipped }),
  }
}
