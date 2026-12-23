import assert from 'node:assert/strict'
import test from 'node:test'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { PDFDocument, StandardFonts } from 'pdf-lib'
import XLSX from 'xlsx'

import {
  WORKSPACE_CONTEXT_INLINE_FILE_LIMIT,
  buildWorkspaceContext,
} from '../../electron/workspace-context.mjs'

async function withTempWorkspace(fn) {
  const workspaceRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'marbleos-context-'))
  try {
    await fn(workspaceRoot)
  } finally {
    await fsp.rm(workspaceRoot, { recursive: true, force: true })
  }
}

async function createTestPdf(pageCount) {
  const pdf = await PDFDocument.create()
  for (let index = 0; index < pageCount; index += 1) {
    pdf.addPage([200, 200])
  }
  return Buffer.from(await pdf.save())
}

async function createTestTextPdf(text, pageCount = 1) {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (let index = 0; index < pageCount; index += 1) {
    const page = pdf.addPage([400, 400])
    page.drawText(`${text} page ${index + 1}`, {
      x: 40,
      y: 330,
      size: 12,
      font,
    })
  }
  return Buffer.from(await pdf.save())
}

async function createNoisyPng(width = 96, height = 96) {
  const { createCanvas } = await import('@napi-rs/canvas')
  const canvas = createCanvas(width, height)
  const context = canvas.getContext('2d')
  const imageData = context.createImageData(width, height)
  let seed = 0x12345678

  for (let index = 0; index < imageData.data.length; index += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    imageData.data[index] = seed & 0xff
    imageData.data[index + 1] = (seed >>> 8) & 0xff
    imageData.data[index + 2] = (seed >>> 16) & 0xff
    imageData.data[index + 3] = 255
  }

  context.putImageData(imageData, 0, 0)
  return canvas.toBuffer('image/png')
}

function createWorkbookBuffer({ sheetName = 'Sheet1', rows = [['Name'], ['A']] } = {}) {
  const workbook = XLSX.utils.book_new()
  const sheet = XLSX.utils.aoa_to_sheet(rows)
  XLSX.utils.book_append_sheet(workbook, sheet, sheetName)
  return XLSX.write(workbook, {
    type: 'buffer',
    bookType: 'xlsx',
  })
}

test('ambient context expands folders over the per-file cap before aggregate budgeting', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.mkdir(path.join(workspaceRoot, 'small'), { recursive: true })
    await fsp.mkdir(path.join(workspaceRoot, 'large'), { recursive: true })
    await fsp.writeFile(path.join(workspaceRoot, 'small', 'notes.txt'), 'small context')
    await fsp.writeFile(path.join(workspaceRoot, 'large', 'big.txt'), 'x'.repeat(128))

    const context = await buildWorkspaceContext({
      workspaceRoot,
      sizeLimitBytes: 64,
      aggregateSizeLimitBytes: 1024,
    })

    assert.deepEqual(
      context.fileContexts.map((file) => file.relativePath),
      ['large', 'small'],
    )
    assert.equal(context.fileContexts[0].attachmentMode, 'full')
    assert.match(context.fileContexts[0].contentPreview, /large\//)
    assert.deepEqual(
      context.contextFiles.map((file) => file.relativePath),
      ['large/big.txt', 'small/notes.txt'],
    )
    assert.equal(context.contextFiles[0].size, 64)
    assert.deepEqual(context.skipped, [])
    assert.equal(context.summary.filenameOnlyRootCount, 0)
  })
})

test('folder item limit makes folder filename-only and truncates structure', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.mkdir(path.join(workspaceRoot, 'folder', 'a'), { recursive: true })
    await fsp.mkdir(path.join(workspaceRoot, 'folder', 'b'), { recursive: true })
    await fsp.writeFile(path.join(workspaceRoot, 'folder', 'a', 'one.txt'), 'one')
    await fsp.writeFile(path.join(workspaceRoot, 'folder', 'b', 'two.txt'), 'two')

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['folder'],
      folderItemLimit: 1,
      sizeLimitBytes: 1024,
    })

    assert.equal(context.fileContexts.length, 1)
    assert.equal(context.fileContexts[0].attachmentMode, 'filename-only')
    assert.match(context.fileContexts[0].contentPreview, /folder\//)
    assert.doesNotMatch(context.fileContexts[0].contentPreview, /one\.txt/)
    assert.match(context.fileContexts[0].contentPreview, /omitted after 1 items/)
    assert.deepEqual(context.contextFiles, [])
    assert.equal(context.skipped[0].relativePath, 'folder')
    assert.equal(context.skipped[0].reason, 'filename_only_recursive_item_limit')
    assert.equal(context.skipped[0].itemCount, 4)
  })
})

test('explicit file context attaches only requested files', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.writeFile(path.join(workspaceRoot, 'selected.txt'), 'selected')
    await fsp.writeFile(path.join(workspaceRoot, 'ambient.txt'), 'ambient')

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['selected.txt'],
      sizeLimitBytes: 1024,
    })

    assert.deepEqual(
      context.fileContexts.map((file) => file.relativePath),
      ['selected.txt'],
    )
    assert.deepEqual(
      context.contextFiles.map((file) => file.relativePath),
      ['selected.txt'],
    )
  })
})

test('explicit workspace context excludes dependency directories', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.mkdir(path.join(workspaceRoot, 'node_modules'), { recursive: true })
    await fsp.writeFile(
      path.join(workspaceRoot, 'node_modules', 'generated.txt'),
      'generated',
    )

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['node_modules'],
      sizeLimitBytes: 1024,
    })

    assert.deepEqual(context.fileContexts, [])
    assert.deepEqual(context.contextFiles, [])
    assert.equal(context.workspaceContext.tree, '')
  })
})

test('ambient workspace context excludes marble-output artifacts', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.mkdir(path.join(workspaceRoot, 'marble-output'), { recursive: true })
    await fsp.writeFile(path.join(workspaceRoot, 'source.txt'), 'source')
    await fsp.writeFile(
      path.join(workspaceRoot, 'marble-output', 'generated.txt'),
      'generated',
    )

    const context = await buildWorkspaceContext({
      workspaceRoot,
      sizeLimitBytes: 1024,
    })

    assert.deepEqual(
      context.fileContexts.map((file) => file.relativePath),
      ['source.txt'],
    )
    assert.deepEqual(
      context.contextFiles.map((file) => file.relativePath),
      ['source.txt'],
    )
    assert.doesNotMatch(context.workspaceContext.tree, /marble-output/)
  })
})

test('explicit workspace context includes selected marble-output files', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.mkdir(path.join(workspaceRoot, 'marble-output'), { recursive: true })
    await fsp.writeFile(
      path.join(workspaceRoot, 'marble-output', 'generated.csv'),
      'name,score\nAcme,92',
    )

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['marble-output/generated.csv'],
      sizeLimitBytes: 1024,
    })

    assert.deepEqual(
      context.fileContexts.map((file) => file.relativePath),
      ['marble-output/generated.csv'],
    )
    assert.deepEqual(
      context.contextFiles.map((file) => file.relativePath),
      ['marble-output/generated.csv'],
    )
    assert.match(context.workspaceContext.tree, /marble-output\/generated\.csv/)
    assert.deepEqual(context.skipped, [])
  })
})

test('explicit workspace context includes selected marble-output folders', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.mkdir(path.join(workspaceRoot, 'marble-output', 'reports'), {
      recursive: true,
    })
    await fsp.writeFile(
      path.join(workspaceRoot, 'marble-output', 'reports', 'generated.csv'),
      'name,score\nAcme,92',
    )

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['marble-output'],
      sizeLimitBytes: 1024,
    })

    assert.deepEqual(
      context.fileContexts.map((file) => file.relativePath),
      ['marble-output'],
    )
    assert.deepEqual(
      context.contextFiles.map((file) => file.relativePath),
      ['marble-output/reports/generated.csv'],
    )
    assert.match(
      context.workspaceContext.files[0].contentPreview,
      /generated\.csv/,
    )
    assert.deepEqual(context.skipped, [])
  })
})

test('selected parent folders still exclude nested marble-output artifacts', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.mkdir(path.join(workspaceRoot, 'source', 'marble-output'), {
      recursive: true,
    })
    await fsp.writeFile(path.join(workspaceRoot, 'source', 'input.txt'), 'source')
    await fsp.writeFile(
      path.join(workspaceRoot, 'source', 'marble-output', 'generated.txt'),
      'generated',
    )

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['source'],
      sizeLimitBytes: 1024,
    })

    assert.deepEqual(
      context.contextFiles.map((file) => file.relativePath),
      ['source/input.txt'],
    )
    assert.doesNotMatch(context.workspaceContext.tree, /generated\.txt/)
  })
})

test('folder context reports unsupported nested files as skipped', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.mkdir(path.join(workspaceRoot, 'folder'), { recursive: true })
    await fsp.writeFile(path.join(workspaceRoot, 'folder', 'notes.txt'), 'notes')
    await fsp.writeFile(path.join(workspaceRoot, 'folder', 'archive.bin'), 'binary')

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['folder'],
      sizeLimitBytes: 1024,
    })

    assert.deepEqual(
      context.contextFiles.map((file) => file.relativePath),
      ['folder/notes.txt'],
    )
    assert.deepEqual(context.skipped, [
      {
        relativePath: 'folder/archive.bin',
        reason: 'unsupported_format',
      },
    ])
    assert.equal(context.summary.skippedCount, 1)
  })
})

test('PDF context keeps a valid page sample under the shared size limit', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    const sourcePdf = await createTestTextPdf('Linux programming interface context', 6)
    await fsp.writeFile(path.join(workspaceRoot, 'book.pdf'), sourcePdf)

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['book.pdf'],
      sizeLimitBytes: Math.floor(sourcePdf.byteLength * 0.65),
    })

    assert.equal(context.contextFiles.length, 1)
    assert.equal(context.contextFiles[0].relativePath, 'book.pdf')
    assert.equal(context.contextFiles[0].mimeType, 'application/pdf')
    assert.equal(context.contextFiles[0].size <= Math.floor(sourcePdf.byteLength * 0.65), true)
    assert.equal(context.contextFiles[0].pdfByteLimitApplied, true)
    assert.equal(context.contextFiles[0].pdfOriginalPageCount, 6)
    assert.equal(context.contextFiles[0].pdfAttachedPageCount < 6, true)

    const attachedPdf = await PDFDocument.load(
      Buffer.from(context.contextFiles[0].data, 'base64'),
    )
    assert.equal(attachedPdf.getPageCount(), context.contextFiles[0].pdfAttachedPageCount)
    const fileTiming = context.timing.files.find(
      (file) => file.relativePath === 'book.pdf',
    )
    assert.equal(fileTiming.pdfPageCapByteLimitApplied, true)
  })
})

test('large text context attaches only the first shared-limit bytes', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.writeFile(path.join(workspaceRoot, 'large.txt'), 'a'.repeat(4096))

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['large.txt'],
      sizeLimitBytes: 1024,
    })

    assert.equal(context.contextFiles.length, 1)
    assert.equal(context.contextFiles[0].size, 1024)
    assert.equal(
      Buffer.from(context.contextFiles[0].data, 'base64').toString('utf8'),
      'a'.repeat(1024),
    )
    const fileTiming = context.timing.files.find(
      (file) => file.relativePath === 'large.txt',
    )
    assert.equal(fileTiming.contextSizeCapApplied, true)
    assert.equal(fileTiming.outputBytesBeforeContextSizeCap, 4096)
    assert.equal(fileTiming.outputBytesAfterContextSizeCap, 1024)
  })
})

test('text-like files use text transport MIME types', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.writeFile(path.join(workspaceRoot, 'data.json'), '{"vendor":"pool"}')
    await fsp.writeFile(path.join(workspaceRoot, 'config.yaml'), 'vendor: pool')
    await fsp.writeFile(path.join(workspaceRoot, 'settings.toml'), 'vendor = "pool"')
    await fsp.writeFile(path.join(workspaceRoot, 'feed.xml'), '<vendor>pool</vendor>')
    await fsp.writeFile(
      path.join(workspaceRoot, 'diagram.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg"><text>pool</text></svg>',
    )

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: [
        'data.json',
        'config.yaml',
        'settings.toml',
        'feed.xml',
        'diagram.svg',
      ],
      sizeLimitBytes: 1024,
    })

    assert.deepEqual(
      context.contextFiles
        .map((file) => ({
          relativePath: file.relativePath,
          mimeType: file.mimeType,
          sourceMimeType: file.sourceMimeType,
        }))
        .sort((left, right) => left.relativePath.localeCompare(right.relativePath)),
      [
        {
          relativePath: 'config.yaml',
          mimeType: 'text/plain',
          sourceMimeType: 'application/yaml',
        },
        {
          relativePath: 'data.json',
          mimeType: 'text/plain',
          sourceMimeType: 'application/json',
        },
        {
          relativePath: 'diagram.svg',
          mimeType: 'text/plain',
          sourceMimeType: 'image/svg+xml',
        },
        {
          relativePath: 'feed.xml',
          mimeType: 'text/plain',
          sourceMimeType: 'application/xml',
        },
        {
          relativePath: 'settings.toml',
          mimeType: 'text/plain',
          sourceMimeType: 'application/toml',
        },
      ],
    )
    const jsonFile = context.contextFiles.find((file) => file.relativePath === 'data.json')
    assert.ok(jsonFile)
    assert.equal(
      Buffer.from(jsonFile.data, 'base64').toString('utf8'),
      '{"vendor":"pool"}',
    )
  })
})

test('small text files are re-encoded as valid UTF-8 before upload', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.writeFile(
      path.join(workspaceRoot, 'windows.md'),
      Buffer.from([
        0x56,
        0x65,
        0x6e,
        0x64,
        0x6f,
        0x72,
        0x20,
        0x97,
        0x20,
        0x72,
        0x65,
        0x73,
        0x65,
        0x61,
        0x72,
        0x63,
        0x68,
      ]),
    )

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['windows.md'],
      sizeLimitBytes: 1024,
    })

    assert.equal(context.contextFiles.length, 1)
    assert.equal(context.contextFiles[0].mimeType, 'text/markdown')
    assert.equal(
      Buffer.from(context.contextFiles[0].data, 'base64').toString('utf8'),
      'Vendor \ufffd research',
    )
    const timing = context.timing.files.find(
      (file) => file.relativePath === 'windows.md',
    )
    assert.equal(timing.contextSizeCapApplied, false)
    assert.equal(timing.textEncodingNormalized, true)
    assert.equal(timing.outputBytesBeforeContextSizeCap, 17)
    assert.equal(timing.outputBytesAfterContextSizeCap, 19)
  })
})

test('inline file limit makes excess files filename-only', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    const fileCount = WORKSPACE_CONTEXT_INLINE_FILE_LIMIT + 6
    for (let index = 0; index < fileCount; index += 1) {
      const name = `note-${String(index).padStart(2, '0')}.txt`
      await fsp.writeFile(path.join(workspaceRoot, name), `note ${index}`)
    }

    const context = await buildWorkspaceContext({
      workspaceRoot,
      sizeLimitBytes: 1024,
      aggregateSizeLimitBytes: 1024 * 1024,
    })

    assert.equal(context.contextFiles.length, WORKSPACE_CONTEXT_INLINE_FILE_LIMIT)
    assert.equal(context.summary.inlineFileLimit, WORKSPACE_CONTEXT_INLINE_FILE_LIMIT)
    assert.equal(context.summary.inlineFileLimitDroppedFileCount, 6)
    assert.equal(
      context.skipped.filter((file) => file.reason === 'inline_file_limit').length,
      6,
    )
    assert.equal(
      context.fileContexts.filter(
        (file) => file.attachmentSkipReasons?.includes('inline_file_limit'),
      ).length,
      6,
    )
    assert.equal(context.timing.inlineFileLimitDroppedFileCount, 6)
  })
})

test('oversized images become filename-only because raw truncation would corrupt them', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.writeFile(path.join(workspaceRoot, 'photo.png'), Buffer.alloc(2048))

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['photo.png'],
      sizeLimitBytes: 1024,
    })

    assert.deepEqual(context.contextFiles, [])
    assert.equal(context.fileContexts.length, 1)
    assert.equal(context.fileContexts[0].attachmentMode, 'filename-only')
    assert.deepEqual(context.fileContexts[0].attachmentSkipReasons, [
      'context_size_limit',
    ])
    assert.deepEqual(context.skipped, [
      {
        relativePath: 'photo.png',
        reason: 'context_size_limit',
      },
    ])
  })
})

test('invalid image bytes become filename-only instead of attachments', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.writeFile(path.join(workspaceRoot, 'photo.png'), 'not really a png')

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['photo.png'],
      sizeLimitBytes: 1024,
    })

    assert.deepEqual(context.contextFiles, [])
    assert.equal(context.fileContexts.length, 1)
    assert.equal(context.fileContexts[0].attachmentMode, 'filename-only')
    assert.deepEqual(context.fileContexts[0].attachmentSkipReasons, [
      'invalid_image_data',
    ])
    assert.deepEqual(context.skipped, [
      {
        relativePath: 'photo.png',
        reason: 'invalid_image_data',
      },
    ])
  })
})

test('aggregate over-budget PDF context is extracted to text', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    const pdfText = 'Linux programming interface context '.repeat(30)
    const sourcePdf = await createTestTextPdf(pdfText, 2)
    await fsp.writeFile(path.join(workspaceRoot, 'book.pdf'), sourcePdf)

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['book.pdf'],
      sizeLimitBytes: 4096,
      aggregateSizeLimitBytes: 1024,
      largeFileReductionThresholdBytes: 512,
    })

    assert.equal(context.summary.aggregateReductionApplied, true)
    assert.equal(context.contextFiles.length, 1)
    assert.equal(context.contextFiles[0].fileName, 'book.pdf.txt')
    assert.equal(context.contextFiles[0].mimeType, 'text/plain')
    assert.equal(context.contextFiles[0].sourceMimeType, 'application/pdf')
    assert.equal(context.contextFiles[0].contextReduction, 'pdf-text')
    assert.equal(context.contextFiles[0].size <= 512, true)
    assert.match(
      Buffer.from(context.contextFiles[0].data, 'base64').toString('utf8'),
      /Linux programming interface context/,
    )
    assert.deepEqual(context.skipped, [])
    assert.equal(context.timing.contextFileBytesAfterAggregateBudget <= 1024, true)
  })
})

test('aggregate budget downgrades reduced files to filename-only when still over limit', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    const longText = 'Customer research notes and repeated context '.repeat(80)
    await fsp.writeFile(
      path.join(workspaceRoot, 'a.pdf'),
      await createTestTextPdf(longText, 2),
    )
    await fsp.writeFile(
      path.join(workspaceRoot, 'b.pdf'),
      await createTestTextPdf(longText, 2),
    )

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['a.pdf', 'b.pdf'],
      sizeLimitBytes: 4096,
      aggregateSizeLimitBytes: 200,
      largeFileReductionThresholdBytes: 150,
    })

    assert.equal(context.summary.aggregateReductionApplied, true)
    assert.equal(context.contextFiles.length, 1)
    assert.equal(context.contextFiles[0].relativePath, 'b.pdf')
    assert.equal(context.skipped.length, 1)
    assert.equal(context.skipped[0].relativePath, 'a.pdf')
    assert.equal(context.skipped[0].reason, 'aggregate_size_limit')
    assert.equal(context.skipped[0].size <= 150, true)
    assert.equal(context.skipped[0].limit, 200)
    assert.equal(context.fileContexts[0].relativePath, 'a.pdf')
    assert.equal(context.fileContexts[0].attachmentMode, 'filename-only')
    assert.deepEqual(context.fileContexts[0].attachmentSkipReasons, [
      'aggregate_size_limit',
    ])
    assert.equal(context.timing.contextFileBytesAfterAggregateBudget <= 200, true)
    assert.equal(context.timing.aggregateBudgetDroppedFileCount, 1)
  })
})

test('aggregate over-budget image context is compressed before attaching', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    const sourceImage = await createNoisyPng()
    assert.equal(sourceImage.byteLength > 1024, true)
    await fsp.writeFile(path.join(workspaceRoot, 'photo.png'), sourceImage)

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['photo.png'],
      sizeLimitBytes: 128 * 1024,
      aggregateSizeLimitBytes: Math.max(2048, Math.floor(sourceImage.byteLength * 0.75)),
      largeFileReductionThresholdBytes: 1024,
    })

    assert.equal(context.summary.aggregateReductionApplied, true)
    assert.equal(context.contextFiles.length, 1)
    assert.equal(context.contextFiles[0].fileName, 'photo.png.jpg')
    assert.equal(context.contextFiles[0].mimeType, 'image/jpeg')
    assert.equal(context.contextFiles[0].sourceMimeType, 'image/png')
    assert.equal(context.contextFiles[0].contextReduction, 'image-compression')
    assert.equal(context.contextFiles[0].size < sourceImage.byteLength, true)
    assert.deepEqual(context.skipped, [])
  })
})

test('Office attachments use independent temporary files and profiles', async () => {
  const pdf = await createTestPdf(1)
  const inputFiles = new Map([
    ['deck with spaces.pptx', 'slides'],
    ['prototype.key', 'keynote'],
  ])
  await withTempWorkspace(async (workspaceRoot) => {
    for (const [name, contents] of inputFiles) {
      await fsp.writeFile(path.join(workspaceRoot, name), contents)
    }

    const directories = new Set()
    const profiles = new Set()
    const inputs = new Set()
    const context = await buildWorkspaceContext({
      workspaceRoot,
      async runLibreOffice(args, directory) {
        const profile = args.find((arg) => arg.startsWith('-env:UserInstallation='))
        const profilePath = fileURLToPath(profile.slice('-env:UserInstallation='.length))
        profiles.add(profilePath)
        directories.add(directory)
        assert.equal(path.dirname(profilePath), directory)
        assert.ok(args.includes('--headless'))
        assert.equal(args[args.indexOf('--convert-to') + 1], 'pdf')
        assert.equal(args[args.indexOf('--outdir') + 1], directory)
        const input = args.at(-1)
        assert.equal(path.dirname(input), directory)
        inputs.add(await fsp.readFile(input, 'utf8'))
        await fsp.writeFile(path.join(directory, 'document.pdf'), pdf)
      },
    })

    assert.deepEqual(context.skipped, [])
    assert.equal(directories.size, 2)
    assert.equal(profiles.size, 2)
    assert.deepEqual(inputs, new Set(inputFiles.values()))
    for (const directory of directories) {
      await assert.rejects(fsp.access(directory), { code: 'ENOENT' })
    }
    assert.equal(context.contextFiles.length, 2)
    for (const file of context.contextFiles) {
      assert.equal(file.fileName, `${file.relativePath}.pdf`)
      assert.equal(file.mimeType, 'application/pdf')
      assert.deepEqual(Buffer.from(file.data, 'base64'), pdf)
    }
  })
})

test('Office PDF cache skips the converter until the source changes', async () => {
  const firstPdf = await createTestPdf(1)
  const secondPdf = await createTestPdf(2)
  await withTempWorkspace(async (workspaceRoot) => {
    const deckPath = path.join(workspaceRoot, 'deck.pptx')
    await fsp.writeFile(deckPath, 'version1')
    const inputs = []
    const buildContext = () => buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['deck.pptx'],
      officePdfCacheDirectory: path.join(workspaceRoot, '.office-pdf-cache'),
      async runLibreOffice(args, directory) {
        const contents = await fsp.readFile(args.at(-1), 'utf8')
        inputs.push(contents)
        await fsp.writeFile(
          path.join(directory, 'document.pdf'),
          contents === 'version1' ? firstPdf : secondPdf,
        )
      },
    })

    const first = await buildContext()
    assert.deepEqual(Buffer.from(first.contextFiles[0].data, 'base64'), firstPdf)
    const cached = await buildContext()
    assert.deepEqual(cached.contextFiles, first.contextFiles)
    assert.equal(cached.timing.officePdfCacheHitCount, 1)
    assert.deepEqual(inputs, ['version1'])

    await fsp.writeFile(deckPath, 'version2')
    const nextMtime = new Date(Date.now() + 10_000)
    await fsp.utimes(deckPath, nextMtime, nextMtime)
    const changed = await buildContext()
    assert.deepEqual(inputs, ['version1', 'version2'])
    assert.deepEqual(Buffer.from(changed.contextFiles[0].data, 'base64'), secondPdf)
  })
})

test('failed Office conversions leave neither PDFs nor temporary profiles', async () => {
  await withTempWorkspace(async (workspaceRoot) => {
    await fsp.writeFile(path.join(workspaceRoot, 'brief.docx'), 'broken')
    for (const failure of ['exit', 'missing', 'invalid']) {
      let directory
      const context = await buildWorkspaceContext({
        workspaceRoot,
        async runLibreOffice(_args, cwd) {
          directory = cwd
          if (failure === 'exit') throw new Error('failed')
          if (failure === 'invalid') await fsp.writeFile(path.join(cwd, 'document.pdf'), 'broken')
        },
      })
      assert.deepEqual(context.contextFiles, [])
      assert.deepEqual(context.skipped, [
        { relativePath: 'brief.docx', reason: 'office_conversion_failed' },
      ])
      await assert.rejects(fsp.access(directory), { code: 'ENOENT' })
    }
  })
})

test('spreadsheet PDF context uses the full rendered PDF within budget', async () => {
  const renderedPdf = await createTestPdf(8)
  await withTempWorkspace(async (workspaceRoot) => {
    const rows = [
      ['Protein', 'Status'],
      ...Array.from({ length: 80 }, (_, rowIndex) => [
        `row_${rowIndex + 1}_protein`,
        `status_${rowIndex + 1}`,
      ]),
    ]
    await fsp.writeFile(
      path.join(workspaceRoot, 'data.xlsx'),
      createWorkbookBuffer({
        sheetName: 'Targets',
        rows,
      }),
    )

    const context = await buildWorkspaceContext({
      workspaceRoot,
      rootRelativePaths: ['data.xlsx'],
      sizeLimitBytes: 128 * 1024,
      async runLibreOffice(_args, directory) {
        await fsp.writeFile(path.join(directory, 'document.pdf'), renderedPdf)
      },
    })

    assert.equal(context.contextFiles.length, 1)
    const contextFile = context.contextFiles[0]
    assert.equal(contextFile.fileName, 'data.xlsx.pdf')
    assert.equal(contextFile.relativePath, 'data.xlsx')
    assert.equal(contextFile.mimeType, 'application/pdf')
    assert.equal(
      contextFile.sourceMimeType,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    assert.equal(contextFile.pdfPageCapApplied, false)
    assert.equal(contextFile.pdfOriginalPageCount, 8)
    assert.equal(contextFile.pdfAttachedPageCount, 8)
    assert.equal(contextFile.pdfPageLimit, null)
    assert.equal(contextFile.pdfByteLimit, 128 * 1024)
    assert.equal(contextFile.pdfByteLimitApplied, false)

    const attachedPdf = await PDFDocument.load(
      Buffer.from(contextFile.data, 'base64'),
    )
    assert.equal(attachedPdf.getPageCount(), 8)

    assert.equal(context.fileContexts.length, 1)
    const preview = context.fileContexts[0].contentPreview
    assert.match(preview, /Spreadsheet visual context/)
    assert.match(preview, /first 8 of 8 rendered PDF page\(s\)/)
    assert.match(preview, /page sample limit is none; byte budget still applies/)
    assert.match(preview, /# Spreadsheet preview/)
    assert.match(preview, /Sheet limit: none; shared byte budget still applies/)
    assert.match(preview, /# Sheet: Targets/)
    assert.match(preview, /Rows: 81/)
    assert.match(preview, /Columns: 2/)
    assert.match(preview, /row_1_protein/)
    assert.match(preview, /row_40_protein/)
    assert.match(preview, /row_80_protein/)

    const fileTiming = context.timing.files.find(
      (file) => file.relativePath === 'data.xlsx',
    )
    assert.equal(fileTiming.pdfPageCapApplied, false)
    assert.equal(fileTiming.pdfPageCapOriginalPages, 8)
    assert.equal(fileTiming.pdfPageCapAttachedPages, 8)
    assert.equal(fileTiming.pdfPageCapLimit, null)
    assert.equal(fileTiming.pdfPageCapByteLimit, 128 * 1024)
    assert.equal(fileTiming.pdfPageCapByteLimitApplied, false)
    assert.equal(context.timing.pdfPageCapMs >= 0, true)
    assert.equal(context.timing.spreadsheetPreviewMs >= 0, true)
  })
})
