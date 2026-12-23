import { BrowserWindow } from 'electron'
import { randomUUID } from 'node:crypto'
import { createBrowserScriptDiagnosticLimiter } from './browser-script-diagnostics.mjs'
import { navigateBrowserWindow } from './browser-script-navigation.mjs'

const DEFAULT_BROWSER_SCRIPT_TIMEOUT_MS = 30000
const DEFAULT_NETWORK_IDLE_QUIET_MS = 750

function normalizeBrowserScriptUrl(value) {
  const rawUrl = typeof value === 'string' ? value.trim() : ''
  if (!rawUrl) {
    throw new Error('url is required.')
  }

  const parsed = new URL(rawUrl)
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('url must use http or https.')
  }
  return parsed.toString()
}

function normalizePositiveInteger(value, fallback) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback
}

function normalizeViewport(value) {
  const width = normalizePositiveInteger(value?.width, 1440)
  const height = normalizePositiveInteger(value?.height, 1000)
  return { width, height }
}

function normalizeWaitUntil(value) {
  return value === 'domcontentloaded' || value === 'networkidle' ? value : 'load'
}

function createHiddenBrowserWindow(viewport) {
  const window = new BrowserWindow({
    show: false,
    width: viewport.width,
    height: viewport.height,
    useContentSize: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      partition: `browser-script-${randomUUID()}`,
    },
  })

  window.webContents.setAudioMuted(true)
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })
  window.webContents.on('will-navigate', (event, url) => {
    try {
      const parsed = new URL(url)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return
      }
    } catch {
      // Prevent non-URL navigations below.
    }
    event.preventDefault()
  })
  window.webContents.session.setPermissionRequestHandler(
    (_webContents, _permission, callback) => {
      callback(false)
    },
  )

  return window
}

function createNetworkRecorder(session, diagnosticLimiter) {
  const recordsById = new Map()
  const pendingRequestIds = new Set()
  let lastActivityAt = Date.now()

  const touch = () => {
    lastActivityAt = Date.now()
  }

  session.webRequest.onBeforeRequest((details, callback) => {
    pendingRequestIds.add(details.id)
    touch()
    if (diagnosticLimiter.tryReserveEvent()) {
      recordsById.set(details.id, {
        id: details.id,
        url: details.url,
        method: details.method,
        resourceType: details.resourceType,
        statusCode: null,
        mimeType: null,
        fromCache: false,
        error: null,
      })
    }
    callback({})
  })

  session.webRequest.onCompleted((details) => {
    const record = recordsById.get(details.id)
    if (!record) {
      pendingRequestIds.delete(details.id)
      touch()
      return
    }
    record.statusCode = details.statusCode
    record.mimeType =
      typeof details.responseHeaders?.['content-type']?.[0] === 'string'
        ? details.responseHeaders['content-type'][0]
        : typeof details.responseHeaders?.['Content-Type']?.[0] === 'string'
          ? details.responseHeaders['Content-Type'][0]
          : null
    record.fromCache = details.fromCache === true
    recordsById.set(details.id, record)
    pendingRequestIds.delete(details.id)
    touch()
  })

  session.webRequest.onErrorOccurred((details) => {
    const record = recordsById.get(details.id)
    if (!record) {
      pendingRequestIds.delete(details.id)
      touch()
      return
    }
    record.error = details.error
    recordsById.set(details.id, record)
    pendingRequestIds.delete(details.id)
    touch()
  })

  return {
    getRecords() {
      return Array.from(recordsById.values())
    },
    async waitForIdle({ quietMs, timeoutMs }) {
      const startedAt = Date.now()
      while (true) {
        const now = Date.now()
        if (pendingRequestIds.size === 0 && now - lastActivityAt >= quietMs) {
          return
        }
        if (now - startedAt > timeoutMs) {
          throw new Error('Timed out waiting for browser network idle.')
        }
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
    },
  }
}

function buildBrowserScript(script) {
  const source = typeof script === 'string' ? script.trim() : ''
  if (!source) {
    return `JSON.parse(JSON.stringify({
      url: window.location.href,
      title: document.title
    }))`
  }

  return `(async () => {
    const __marbleScript = async () => {
      ${source}
    };
    const __marbleValue = await __marbleScript();
    if (__marbleValue === undefined) {
      return null;
    }
    try {
      return JSON.parse(JSON.stringify(__marbleValue));
    } catch (error) {
      return { value: String(__marbleValue) };
    }
  })()`
}

async function executeBrowserScript(window, script, timeoutMs) {
  let timeout = null
  try {
    return await Promise.race([
      window.webContents.executeJavaScript(buildBrowserScript(script), true),
      new Promise((_, reject) => {
        timeout = setTimeout(() => {
          reject(new Error('Timed out running browser script.'))
        }, timeoutMs)
      }),
    ])
  } finally {
    if (timeout) {
      clearTimeout(timeout)
    }
  }
}

export async function runBrowserScript(input = {}) {
  const startedAt = Date.now()
  const url = normalizeBrowserScriptUrl(input.url)
  const viewport = normalizeViewport(input.viewport)
  const waitUntil = normalizeWaitUntil(input.waitUntil)
  const timeoutMs = normalizePositiveInteger(
    input.timeoutMs,
    DEFAULT_BROWSER_SCRIPT_TIMEOUT_MS,
  )
  const waitMs = normalizePositiveInteger(input.waitMs, 0)
  const networkIdleQuietMs = normalizePositiveInteger(
    input.networkIdleQuietMs,
    DEFAULT_NETWORK_IDLE_QUIET_MS,
  )
  const window = createHiddenBrowserWindow(viewport)
  const consoleMessages = []
  const diagnosticLimiter = createBrowserScriptDiagnosticLimiter()
  const networkRecorder = createNetworkRecorder(
    window.webContents.session,
    diagnosticLimiter,
  )

  window.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (diagnosticLimiter.tryReserveEvent()) {
      consoleMessages.push({
        level,
        message,
        line,
        sourceId,
      })
    }
  })

  try {
    await window.webContents.session.clearStorageData()
    await navigateBrowserWindow(window, url, waitUntil, timeoutMs)
    if (waitUntil === 'networkidle') {
      await networkRecorder.waitForIdle({
        quietMs: networkIdleQuietMs,
        timeoutMs,
      })
    }
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs))
    }

    const result = await executeBrowserScript(window, input.script, timeoutMs)
    const finalUrl = window.webContents.getURL()
    return {
      url,
      finalUrl,
      title: window.getTitle(),
      result,
      network: networkRecorder.getRecords(),
      console: consoleMessages,
      diagnosticsTruncated: diagnosticLimiter.isTruncated(),
      durationMs: Date.now() - startedAt,
    }
  } finally {
    await window.webContents.session.clearStorageData().catch(() => {})
    if (!window.isDestroyed()) {
      window.destroy()
    }
  }
}
