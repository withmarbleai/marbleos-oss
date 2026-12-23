import path from 'node:path'

const MIME_TYPES = {
  avif: 'image/avif',
  bmp: 'image/bmp',
  c: 'text/x-c',
  cc: 'text/x-c++src',
  cpp: 'text/x-c++src',
  css: 'text/css',
  csv: 'text/csv',
  dbf: 'application/dbf',
  diff: 'text/x-diff',
  doc: 'application/msword',
  docm: 'application/vnd.ms-word.document.macroEnabled.12',
  dot: 'application/msword',
  dotm: 'application/vnd.ms-word.template.macroEnabled.12',
  dotx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  epub: 'application/epub+zip',
  fodg: 'application/vnd.oasis.opendocument.graphics-flat-xml',
  fodp: 'application/vnd.oasis.opendocument.presentation-flat-xml',
  fods: 'application/vnd.oasis.opendocument.spreadsheet-flat-xml',
  fodt: 'application/vnd.oasis.opendocument.text-flat-xml',
  gif: 'image/gif',
  go: 'text/x-go',
  htm: 'text/html',
  html: 'text/html',
  ico: 'image/x-icon',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  js: 'text/javascript',
  json: 'application/json',
  jsx: 'text/jsx',
  key: 'application/vnd.apple.keynote',
  md: 'text/markdown',
  markdown: 'text/markdown',
  mkd: 'text/markdown',
  mjs: 'text/javascript',
  numbers: 'application/vnd.apple.numbers',
  patch: 'text/x-diff',
  pdf: 'application/pdf',
  png: 'image/png',
  pages: 'application/vnd.apple.pages',
  pot: 'application/vnd.ms-powerpoint',
  potm: 'application/vnd.ms-powerpoint.template.macroEnabled.12',
  potx: 'application/vnd.openxmlformats-officedocument.presentationml.template',
  pps: 'application/vnd.ms-powerpoint',
  ppsm: 'application/vnd.ms-powerpoint.slideshow.macroEnabled.12',
  ppsx: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
  ppt: 'application/vnd.ms-powerpoint',
  pptm: 'application/vnd.ms-powerpoint.presentation.macroEnabled.12',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pub: 'application/x-mspublisher',
  py: 'text/x-python',
  rb: 'text/x-ruby',
  rs: 'text/rust',
  rtf: 'application/rtf',
  sh: 'text/x-shellscript',
  sql: 'text/sql',
  svg: 'image/svg+xml',
  toml: 'application/toml',
  ts: 'text/typescript',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  tsv: 'text/tab-separated-values',
  tsx: 'text/tsx',
  txt: 'text/plain',
  odg: 'application/vnd.oasis.opendocument.graphics',
  odm: 'application/vnd.oasis.opendocument.text-master',
  odp: 'application/vnd.oasis.opendocument.presentation',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odt: 'application/vnd.oasis.opendocument.text',
  otg: 'application/vnd.oasis.opendocument.graphics-template',
  otp: 'application/vnd.oasis.opendocument.presentation-template',
  ots: 'application/vnd.oasis.opendocument.spreadsheet-template',
  ott: 'application/vnd.oasis.opendocument.text-template',
  webp: 'image/webp',
  vsd: 'application/vnd.visio',
  vsdm: 'application/vnd.ms-visio.drawing.macroEnabled.12',
  vsdx: 'application/vnd.ms-visio.drawing',
  xls: 'application/vnd.ms-excel',
  xlsb: 'application/vnd.ms-excel.sheet.binary.macroEnabled.12',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  xlt: 'application/vnd.ms-excel',
  xltm: 'application/vnd.ms-excel.template.macroEnabled.12',
  xltx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.template',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xhtml: 'application/xhtml+xml',
  xml: 'application/xml',
  yaml: 'application/yaml',
  yml: 'application/yaml',
}

export const WORKSPACE_IMPORT_DIRECTORY_SIZE_LIMIT_BYTES = 3 * 1024 * 1024

export function getExtension(filePath) {
  const dotIndex = filePath.lastIndexOf('.')
  return dotIndex === -1 ? '' : filePath.slice(dotIndex + 1).toLowerCase()
}

export function inferMimeType(filePath) {
  return MIME_TYPES[getExtension(filePath)] ?? undefined
}

const IGNORED_WORKSPACE_DIRECTORY_NAMES = new Set([
  'node_modules',
  '__pycache__',
])

export function isIgnoredName(name, isDirectory = false) {
  return (
    name.startsWith('.') ||
    (isDirectory &&
      (IGNORED_WORKSPACE_DIRECTORY_NAMES.has(name) || name.endsWith('.egg-info')))
  )
}

function usesWindowsPathSeparators(filePath) {
  return /^[A-Za-z]:[\\/]/.test(filePath) || filePath.startsWith('\\\\')
}

function splitPathSegments(filePath, useWindowsSeparators) {
  return filePath
    .split(useWindowsSeparators ? /[\\/]+/ : /\/+/)
    .filter(Boolean)
}

export function isIgnoredWorkspacePath(workspaceRoot, entryPath, isDirectory = false) {
  const useWindowsSeparators = usesWindowsPathSeparators(workspaceRoot)
  const workspaceSegments = splitPathSegments(workspaceRoot, useWindowsSeparators)
  const entrySegments = splitPathSegments(entryPath, useWindowsSeparators)
  const isInsideWorkspace =
    entrySegments.length >= workspaceSegments.length &&
    workspaceSegments.every((segment, index) => segment === entrySegments[index])

  if (!isInsideWorkspace) {
    return false
  }

  const relativeSegments = entrySegments.slice(workspaceSegments.length)
  return relativeSegments.some((segment, index) =>
    isIgnoredName(segment, index < relativeSegments.length - 1 || isDirectory),
  )
}

export function ensureInsideWorkspace(workspaceRoot, relativePath = '') {
  const resolved = path.resolve(workspaceRoot, relativePath)
  if (resolved !== workspaceRoot && !resolved.startsWith(`${workspaceRoot}${path.sep}`)) {
    throw new Error('Path must stay within the selected workspace.')
  }
  return resolved
}

export function isMissingFileErrorForPath(error, filePath) {
  return error?.code === 'ENOENT' && error?.path === filePath
}

export function formatByteSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 MB'
  }

  const megabytes = bytes / (1024 * 1024)
  if (megabytes < 1024) {
    return `${Math.max(1, Math.ceil(megabytes))} MB`
  }

  return `${(megabytes / 1024).toFixed(1)} GB`
}
