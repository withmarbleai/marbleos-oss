import fsp from 'node:fs/promises'
import path from 'node:path'

const DEFAULT_PDF_PAGE_RENDER_SCALE = 2
const PDF_CONTACT_SHEET_COLUMNS = 4
const PDF_CONTACT_SHEET_GAP = 18
const PDF_CONTACT_SHEET_PADDING = 24
const PDF_CONTACT_SHEET_THUMB_WIDTH = 360
const PDF_CONTACT_SHEET_LABEL_HEIGHT = 30
const PDF_CONTACT_SHEET_JPEG_QUALITY = 82

function normalizePdfPageRenderScale(value) {
  const scale = Number(value)
  return Number.isFinite(scale) && scale > 0 ? scale : DEFAULT_PDF_PAGE_RENDER_SCALE
}

async function loadPdfPageRenderModules() {
  try {
    const [canvasModule, pdfjsModule] = await Promise.all([
      import('@napi-rs/canvas'),
      import('pdfjs-dist/legacy/build/pdf.mjs'),
    ])
    return {
      createCanvas: canvasModule.createCanvas,
      loadImage: canvasModule.loadImage,
      getDocument: pdfjsModule.getDocument,
    }
  } catch (error) {
    throw new Error(
      `PDF page renderer is unavailable: ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
  }
}

async function writePdfPageContactSheet({
  pageImages,
  outDir,
  createCanvas,
  loadImage,
}) {
  if (!Array.isArray(pageImages) || pageImages.length === 0) {
    return null
  }

  const firstPage = pageImages[0]
  const aspectRatio =
    firstPage.width > 0 && firstPage.height > 0
      ? firstPage.width / firstPage.height
      : 16 / 9
  const thumbWidth = PDF_CONTACT_SHEET_THUMB_WIDTH
  const thumbHeight = Math.max(1, Math.round(thumbWidth / aspectRatio))
  const columns = Math.min(PDF_CONTACT_SHEET_COLUMNS, pageImages.length)
  const rows = Math.ceil(pageImages.length / columns)
  const tileHeight = thumbHeight + PDF_CONTACT_SHEET_LABEL_HEIGHT
  const width =
    PDF_CONTACT_SHEET_PADDING * 2 +
    columns * thumbWidth +
    (columns - 1) * PDF_CONTACT_SHEET_GAP
  const height =
    PDF_CONTACT_SHEET_PADDING * 2 +
    rows * tileHeight +
    (rows - 1) * PDF_CONTACT_SHEET_GAP
  const canvas = createCanvas(width, height)
  const context = canvas.getContext('2d')

  context.fillStyle = '#f3f1ed'
  context.fillRect(0, 0, width, height)
  context.textBaseline = 'middle'
  context.font = 'bold 18px sans-serif'

  for (let index = 0; index < pageImages.length; index += 1) {
    const pageImage = pageImages[index]
    const row = Math.floor(index / columns)
    const column = index % columns
    const x =
      PDF_CONTACT_SHEET_PADDING +
      column * (thumbWidth + PDF_CONTACT_SHEET_GAP)
    const y =
      PDF_CONTACT_SHEET_PADDING +
      row * (tileHeight + PDF_CONTACT_SHEET_GAP)
    const image = await loadImage(pageImage.path)
    const scale = Math.min(thumbWidth / image.width, thumbHeight / image.height)
    const drawWidth = Math.max(1, Math.round(image.width * scale))
    const drawHeight = Math.max(1, Math.round(image.height * scale))
    const drawX = x + Math.round((thumbWidth - drawWidth) / 2)
    const drawY = y + Math.round((thumbHeight - drawHeight) / 2)

    context.fillStyle = '#ffffff'
    context.fillRect(x, y, thumbWidth, tileHeight)
    context.drawImage(image, drawX, drawY, drawWidth, drawHeight)
    context.strokeStyle = '#d5d0c7'
    context.lineWidth = 1
    context.strokeRect(x + 0.5, y + 0.5, thumbWidth - 1, tileHeight - 1)
    context.fillStyle = '#111111'
    context.fillText(
      `Page ${pageImage.pageNumber}`,
      x + 10,
      y + thumbHeight + PDF_CONTACT_SHEET_LABEL_HEIGHT / 2,
    )
  }

  const buffer = canvas.toBuffer(
    'image/jpeg',
    PDF_CONTACT_SHEET_JPEG_QUALITY,
  )
  const filePath = path.join(outDir, 'contact-sheet.jpg')
  await fsp.writeFile(filePath, buffer)

  return {
    pageNumber: null,
    path: filePath,
    mimeType: 'image/jpeg',
    byteSize: buffer.byteLength,
    width,
    height,
  }
}

export async function renderPdfPages(input = {}) {
  const pdfPath = typeof input.pdfPath === 'string' ? input.pdfPath : ''
  const outDir = typeof input.outDir === 'string' ? input.outDir : ''
  if (!pdfPath) {
    throw new Error('pdfPath is required.')
  }
  if (!outDir) {
    throw new Error('outDir is required.')
  }

  const scale = normalizePdfPageRenderScale(input.scale)
  await fsp.mkdir(outDir, { recursive: true })

  const { createCanvas, loadImage, getDocument } = await loadPdfPageRenderModules()
  const pdfBuffer = await fsp.readFile(pdfPath)
  const loadingTask = getDocument({
    data: new Uint8Array(pdfBuffer),
    useSystemFonts: true,
    disableWorker: true,
  })
  const pdf = await loadingTask.promise
  const pageCount = pdf.numPages
  const pageImages = []

  try {
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber)
      const viewport = page.getViewport({ scale })
      const width = Math.max(1, Math.ceil(viewport.width))
      const height = Math.max(1, Math.ceil(viewport.height))
      const canvas = createCanvas(width, height)
      const canvasContext = canvas.getContext('2d')

      await page.render({ canvasContext, viewport }).promise
      const buffer = canvas.toBuffer('image/png')
      const filePath = path.join(outDir, `page-${pageNumber}.png`)
      await fsp.writeFile(filePath, buffer)
      pageImages.push({
        pageNumber,
        path: filePath,
        mimeType: 'image/png',
        byteSize: buffer.byteLength,
        width,
        height,
      })
      page.cleanup()
    }
  } finally {
    await pdf.destroy()
  }

  const overviewImage = await writePdfPageContactSheet({
    pageImages,
    outDir,
    createCanvas,
    loadImage,
  })

  return {
    pages: pageCount,
    files: pageImages.map((pageImage) => pageImage.path),
    pageImages,
    overviewImage,
    scale,
  }
}
