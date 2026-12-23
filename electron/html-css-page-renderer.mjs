import { BrowserWindow, nativeImage } from 'electron'
import { randomUUID } from 'node:crypto'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PDFDocument } from 'pdf-lib'

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url))
const RENDERER_HTML_PATH = path.join(
  MODULE_DIR,
  'html-css-page-renderer',
  'renderer.html',
)
const RENDERER_URL = pathToFileURL(RENDERER_HTML_PATH).toString()
const MIN_PAGE_DIMENSION = 1
const MAX_PAGE_DIMENSION = 8192
const MAX_PAGE_PIXELS = 20_000_000
const MAX_SCALED_PAGE_PIXELS = 80_000_000
const MAX_SCALE = 4
const RENDER_MODES = new Set(['paged', 'deck', 'viewport'])

let rendererWindow = null
let rendererQueue = Promise.resolve()

export async function renderHtmlCssPages(input) {
  const renderId =
    typeof input?.renderId === 'string' && input.renderId.trim()
      ? input.renderId.trim()
      : randomUUID()
  const queuedAt = Date.now()
  logHtmlCssRenderStage(renderId, 'queued', {
    hasActiveWindow: Boolean(rendererWindow && !rendererWindow.isDestroyed()),
  })
  const run = rendererQueue.then(async () => {
    logHtmlCssRenderStage(renderId, 'dequeued', {
      queueWaitMs: Date.now() - queuedAt,
    })
    return renderHtmlCssPagesNow({ ...input, renderId })
  })
  rendererQueue = run.catch(() => {})
  return run
}

export function destroyHtmlCssPageRenderer() {
  if (rendererWindow && !rendererWindow.isDestroyed()) {
    console.log('[html-css-pages] renderer-window-destroy', {
      webContentsId: rendererWindow.webContents.id,
    })
    rendererWindow.destroy()
  }
  rendererWindow = null
}

async function renderHtmlCssPagesNow(input) {
  const renderInput = normalizeRenderHtmlCssPagesInput(input)
  const startedAt = Date.now()
  logHtmlCssRenderStage(renderInput.renderId, 'start', {
    width: renderInput.width,
    height: renderInput.height,
    mode: renderInput.mode,
    format: renderInput.format,
    scale: renderInput.scale,
    htmlChars: renderInput.html.length,
    cssChars: renderInput.css.length,
    hasBaseHref: Boolean(renderInput.baseHref),
    hasCssHref: Boolean(renderInput.cssHref),
    outDir: renderInput.outDir,
  })
  const window = getRendererWindow()

  try {
    logHtmlCssRenderStage(renderInput.renderId, 'window-ready', {
      webContentsId: window.webContents.id,
      reusedWindow: window.webContents.getURL() !== '',
      currentUrl: window.webContents.getURL(),
    })
    window.setContentSize(renderInput.width, renderInput.height)
    logHtmlCssRenderStage(renderInput.renderId, 'content-size-set', {
      width: renderInput.width,
      height: renderInput.height,
    })
    await withHtmlCssRenderStage(renderInput.renderId, 'clear-storage', () =>
      window.webContents.session.clearStorageData(),
    )
    await withHtmlCssRenderStage(renderInput.renderId, 'load-renderer-url', () =>
      window.loadURL(RENDERER_URL),
    )
    await withHtmlCssRenderStage(renderInput.renderId, 'wait-for-agent', () =>
      waitForPixelStudioAgent(window),
    )

    const renderResult = await withHtmlCssRenderStage(renderInput.renderId, 'agent-load', () =>
      executePixelStudioAgent(window, 'load', {
        html: renderInput.html,
        css: renderInput.css,
        cssHref: renderInput.cssHref,
        width: renderInput.width,
        height: renderInput.height,
        mode: renderInput.mode,
        baseHref: renderInput.baseHref,
        zoom: 100,
      }),
    )

    if (!renderResult || !Number.isInteger(renderResult.pages) || renderResult.pages < 1) {
      throw new Error('HTML/CSS renderer did not return any pages.')
    }

    logHtmlCssRenderStage(renderInput.renderId, 'agent-load-result', {
      pages: renderResult.pages,
    })
    const exportResult = await withHtmlCssRenderStage(
      renderInput.renderId,
      'wait-for-export-ready',
      () => executePixelStudioAgent(window, 'waitForExportReady'),
    )
    await withHtmlCssRenderStage(renderInput.renderId, 'mkdir-out-dir', () =>
      fsp.mkdir(renderInput.outDir, { recursive: true }),
    )

    const renderedPagePngs =
      renderInput.format === 'png' || renderInput.format === 'both' || renderInput.format === 'pdf'
        ? await captureRenderedPagePngs({
            window,
            pages: renderResult.pages,
            scale: renderInput.scale,
            renderId: renderInput.renderId,
          })
        : []
    const files = []
    const sourceFiles = []

    if (renderInput.format === 'png' || renderInput.format === 'both') {
      for (let index = 0; index < renderedPagePngs.length; index += 1) {
        const outputPath = path.join(renderInput.outDir, `page-${index + 1}.png`)
        await withHtmlCssRenderStage(
          renderInput.renderId,
          `write-png-page-${index + 1}`,
          () => fsp.writeFile(outputPath, renderedPagePngs[index].buffer),
          { outputPath, bytes: renderedPagePngs[index].buffer.byteLength },
        )
        files.push(outputPath)
      }
    }

    if (renderInput.format === 'pdf' || renderInput.format === 'both') {
      const outputPath = path.join(renderInput.outDir, 'rendered.pdf')
      await writeImageBasedPdf({
        outputPath,
        pagePngs: renderedPagePngs,
        renderId: renderInput.renderId,
      })
      files.push(outputPath)
    }

    if (renderInput.writeSource) {
      const htmlPath = path.join(renderInput.outDir, 'source.html')
      await withHtmlCssRenderStage(
        renderInput.renderId,
        'write-source-html',
        () => fsp.writeFile(htmlPath, renderInput.html, 'utf8'),
        { outputPath: htmlPath, chars: renderInput.html.length },
      )
      sourceFiles.push(htmlPath)

      if (renderInput.css.trim()) {
        const cssPath = path.join(renderInput.outDir, 'source.css')
        await withHtmlCssRenderStage(
          renderInput.renderId,
          'write-source-css',
          () => fsp.writeFile(cssPath, renderInput.css, 'utf8'),
          { outputPath: cssPath, chars: renderInput.css.length },
        )
        sourceFiles.push(cssPath)
      }
    }

    const result = {
      pages: renderResult.pages,
      files,
      sourceFiles: sourceFiles.length > 0 ? sourceFiles : undefined,
      width: renderInput.width,
      height: renderInput.height,
      pageSizes: Array.isArray(exportResult?.pageSizes)
        ? exportResult.pageSizes
        : renderedPagePngs.map((page) => ({
            width: page.width,
            height: page.height,
          })),
      mode: renderInput.mode,
      format: renderInput.format,
      scale: renderInput.scale,
    }
    logHtmlCssRenderStage(renderInput.renderId, 'complete', {
      durationMs: Date.now() - startedAt,
      pages: result.pages,
      fileCount: result.files.length,
      sourceFileCount: result.sourceFiles?.length ?? 0,
    })
    return result
  } catch (error) {
    logHtmlCssRenderStage(renderInput.renderId, 'failed', {
      durationMs: Date.now() - startedAt,
      message: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}

function getRendererWindow() {
  if (rendererWindow && !rendererWindow.isDestroyed()) {
    return rendererWindow
  }

  rendererWindow = new BrowserWindow({
    show: false,
    width: 1600,
    height: 900,
    useContentSize: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      partition: `html-css-page-renderer-${randomUUID()}`,
    },
  })
  rendererWindow.webContents.setAudioMuted(true)
  rendererWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  rendererWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== RENDERER_URL) {
      event.preventDefault()
    }
  })
  rendererWindow.webContents.on('will-frame-navigate', (event, ...args) => {
    const targetUrl =
      typeof args[0] === 'string' ? args[0] : typeof args[0]?.url === 'string' ? args[0].url : ''
    if (targetUrl && targetUrl !== RENDERER_URL) {
      event.preventDefault()
    }
  })
  rendererWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })
  rendererWindow.webContents.session.setPermissionRequestHandler(
    (_webContents, _permission, callback) => {
      callback(false)
    },
  )
  rendererWindow.on('closed', () => {
    rendererWindow = null
  })

  return rendererWindow
}

async function waitForPixelStudioAgent(window) {
  await window.webContents.executeJavaScript(
    `new Promise((resolve, reject) => {
      const startedAt = Date.now();
      const check = () => {
        if (window.PixelStudioAgent) {
          resolve(true);
          return;
        }
        if (Date.now() - startedAt > 15000) {
          reject(new Error('Timed out waiting for PixelStudioAgent.'));
          return;
        }
        requestAnimationFrame(check);
      };
      check();
    })`,
    true,
  )
}

async function executePixelStudioAgent(window, methodName, payload) {
  const serializedPayload = payload === undefined ? '' : JSON.stringify(payload)
  const argumentList = payload === undefined ? '' : serializedPayload
  return window.webContents.executeJavaScript(
    `window.PixelStudioAgent.${methodName}(${argumentList})`,
    true,
  )
}

async function captureRenderedPagePngs({ window, pages, scale, renderId }) {
  const renderedPages = []

  for (let index = 0; index < pages; index += 1) {
    const pageNumber = index + 1
    const captureRect = await withHtmlCssRenderStage(
      renderId,
      `page-${pageNumber}-capture-rect`,
      () => getPageCaptureRect(window, index),
    )
    logHtmlCssRenderStage(renderId, `page-${pageNumber}-capture-rect-result`, {
      x: captureRect.x,
      y: captureRect.y,
      viewportX: captureRect.viewportX,
      viewportY: captureRect.viewportY,
      width: captureRect.width,
      height: captureRect.height,
    })
    assertPagePixelBudget({
      width: captureRect.width,
      height: captureRect.height,
      scale,
    })
    const image = await withHtmlCssRenderStage(
      renderId,
      `page-${pageNumber}-capture-image`,
      () => captureRenderedPageImage(window, captureRect),
    )
    const capturedSize = image.getSize()
    if (
      capturedSize.width < captureRect.width ||
      capturedSize.height < captureRect.height
    ) {
      throw new Error(
        `Rendered page ${index + 1} capture was clipped to ${capturedSize.width}x${capturedSize.height}; expected at least ${captureRect.width}x${captureRect.height}.`,
      )
    }
    const outputWidth = Math.max(1, Math.round(captureRect.width * scale))
    const outputHeight = Math.max(1, Math.round(captureRect.height * scale))
    const outputImage = image.resize({
      width: outputWidth,
      height: outputHeight,
      quality: 'best',
    })
    const buffer = outputImage.toPNG()
    logHtmlCssRenderStage(renderId, `page-${pageNumber}-png-ready`, {
      capturedWidth: capturedSize.width,
      capturedHeight: capturedSize.height,
      outputWidth,
      outputHeight,
      bytes: buffer.byteLength,
    })
    renderedPages.push({
      buffer,
      width: captureRect.width,
      height: captureRect.height,
      outputWidth,
      outputHeight,
    })
  }

  return renderedPages
}

async function captureRenderedPageImage(window, captureRect) {
  if (process.platform === 'win32') {
    return window.webContents.capturePage({
      x: captureRect.viewportX,
      y: captureRect.viewportY,
      width: captureRect.width,
      height: captureRect.height,
    })
  }

  const debuggerClient = window.webContents.debugger
  const wasAttached = debuggerClient.isAttached()
  if (!wasAttached) {
    debuggerClient.attach('1.3')
  }

  try {
    const screenshot = await debuggerClient.sendCommand('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: {
        x: captureRect.x,
        y: captureRect.y,
        width: captureRect.width,
        height: captureRect.height,
        scale: 1,
      },
    })
    return nativeImage.createFromBuffer(Buffer.from(screenshot.data, 'base64'))
  } finally {
    if (!wasAttached && debuggerClient.isAttached()) {
      debuggerClient.detach()
    }
  }
}

async function getPageCaptureRect(window, pageIndex) {
  const serializedIndex = JSON.stringify(pageIndex)
  return window.webContents.executeJavaScript(
    `new Promise((resolve, reject) => {
      const pages = Array.from(document.querySelectorAll('.pagedjs_page'));
      const page = pages[${serializedIndex}];
      if (!page) {
        reject(new Error('Rendered page ${pageIndex + 1} is not available.'));
        return;
      }
      page.scrollIntoView({ block: 'start', inline: 'start' });
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const rect = page.getBoundingClientRect();
          resolve({
            x: Math.max(0, Math.round(window.scrollX + rect.left)),
            y: Math.max(0, Math.round(window.scrollY + rect.top)),
            viewportX: Math.max(0, Math.round(rect.left)),
            viewportY: Math.max(0, Math.round(rect.top)),
            width: Math.max(1, Math.round(rect.width)),
            height: Math.max(1, Math.round(rect.height))
          });
        });
      });
    })`,
    true,
  )
}

async function writeImageBasedPdf({ outputPath, pagePngs, renderId }) {
  if (pagePngs.length === 0) {
    throw new Error('No rendered PNG pages are available for PDF export.')
  }

  const pdf = await withHtmlCssRenderStage(renderId, 'pdf-create', () =>
    PDFDocument.create(),
  )
  for (let index = 0; index < pagePngs.length; index += 1) {
    const pngBuffer = pagePngs[index]
    const page = pdf.addPage([pngBuffer.width, pngBuffer.height])
    const image = await withHtmlCssRenderStage(
      renderId,
      `pdf-embed-page-${index + 1}`,
      () => pdf.embedPng(pngBuffer.buffer),
    )
    page.drawImage(image, {
      x: 0,
      y: 0,
      width: pngBuffer.width,
      height: pngBuffer.height,
    })
  }

  const bytes = await withHtmlCssRenderStage(renderId, 'pdf-save', () => pdf.save())
  await withHtmlCssRenderStage(
    renderId,
    'write-pdf',
    () => fsp.writeFile(outputPath, Buffer.from(bytes)),
    { outputPath, bytes: bytes.byteLength },
  )
}

function normalizeRenderHtmlCssPagesInput(input) {
  const html = typeof input?.html === 'string' ? input.html : ''
  const css = typeof input?.css === 'string' ? input.css : ''
  const width = normalizePositiveInteger(input?.width, 'width')
  const height = normalizePositiveInteger(input?.height, 'height')
  const mode = normalizeRenderMode(input?.mode)
  const format =
    input?.format === 'png' || input?.format === 'pdf' || input?.format === 'both'
      ? input.format
      : 'both'
  const outDir = typeof input?.outDir === 'string' ? path.resolve(input.outDir) : ''
  const scale = normalizeScale(input?.scale)
  const baseHref = typeof input?.baseHref === 'string' ? input.baseHref : ''
  const cssHref = typeof input?.cssHref === 'string' ? input.cssHref : ''

  if (!html.trim()) {
    throw new Error('html must not be empty.')
  }
  if (!outDir) {
    throw new Error('outDir is required.')
  }
  assertPagePixelBudget({ width, height, scale })

  return {
    renderId:
      typeof input?.renderId === 'string' && input.renderId.trim()
        ? input.renderId.trim()
        : randomUUID(),
    html,
    css,
    width,
    height,
    mode,
    format,
    outDir,
    baseHref,
    cssHref,
    writeSource: input?.writeSource === true,
    scale,
  }
}

function normalizeRenderMode(value) {
  return typeof value === 'string' && RENDER_MODES.has(value)
    ? value
    : 'paged'
}

function assertPagePixelBudget({ width, height, scale }) {
  const pagePixels = width * height
  if (pagePixels > MAX_PAGE_PIXELS) {
    throw new Error(`Page size must be no more than ${MAX_PAGE_PIXELS} pixels.`)
  }

  const scaledWidth = Math.max(1, Math.round(width * scale))
  const scaledHeight = Math.max(1, Math.round(height * scale))
  const scaledPixels = scaledWidth * scaledHeight
  if (scaledPixels > MAX_SCALED_PAGE_PIXELS) {
    throw new Error(
      `Scaled PNG size must be no more than ${MAX_SCALED_PAGE_PIXELS} pixels.`,
    )
  }
}

function normalizePositiveInteger(value, fieldName) {
  const number = Number(value)
  if (!Number.isFinite(number)) {
    throw new Error(`${fieldName} must be a finite number.`)
  }
  const integer = Math.round(number)
  if (integer < MIN_PAGE_DIMENSION || integer > MAX_PAGE_DIMENSION) {
    throw new Error(
      `${fieldName} must be between ${MIN_PAGE_DIMENSION} and ${MAX_PAGE_DIMENSION}.`,
    )
  }
  return integer
}

function normalizeScale(value) {
  if (value === undefined || value === null) {
    return 1
  }

  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0 || number > MAX_SCALE) {
    throw new Error(`scale must be greater than 0 and no more than ${MAX_SCALE}.`)
  }
  return number
}

function logHtmlCssRenderStage(renderId, stage, details = {}) {
  console.log('[html-css-pages]', {
    renderId,
    stage,
    ...details,
  })
}

async function withHtmlCssRenderStage(renderId, stage, action, details = {}) {
  const startedAt = Date.now()
  logHtmlCssRenderStage(renderId, `${stage}-start`, details)
  try {
    const result = await action()
    logHtmlCssRenderStage(renderId, `${stage}-complete`, {
      ...details,
      durationMs: Date.now() - startedAt,
    })
    return result
  } catch (error) {
    logHtmlCssRenderStage(renderId, `${stage}-failed`, {
      ...details,
      durationMs: Date.now() - startedAt,
      message: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}
