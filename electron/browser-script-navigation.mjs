const ELECTRON_ABORTED_ERROR_CODE = -3
const NEVER_SETTLES = new Promise(() => {})

function isElectronNavigationAbortError(error) {
  if (!error) {
    return false
  }

  const code = error.code
  const message = error instanceof Error ? error.message : String(error)

  return (
    code === ELECTRON_ABORTED_ERROR_CODE ||
    code === 'ERR_ABORTED' ||
    message.includes('ERR_ABORTED') ||
    message.includes('(-3)')
  )
}

function isElectronNavigationAbortFailure({ errorCode, errorDescription }) {
  const description =
    typeof errorDescription === 'string' ? errorDescription : String(errorDescription || '')

  return errorCode === ELECTRON_ABORTED_ERROR_CODE || description.includes('ERR_ABORTED')
}

function waitForWebContentsEvent(
  webContents,
  eventName,
  timeoutMs,
  { ignoreLoadFailure } = {},
) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup()
      reject(new Error(`Timed out waiting for ${eventName}.`))
    }, timeoutMs)

    const cleanup = () => {
      clearTimeout(timeout)
      webContents.off(eventName, onEvent)
      webContents.off('did-fail-load', onFailure)
    }
    const onEvent = () => {
      cleanup()
      resolve()
    }
    const onFailure = (
      _event,
      errorCode,
      errorDescription,
      validatedURL,
      isMainFrame,
    ) => {
      if (
        typeof ignoreLoadFailure === 'function' &&
        ignoreLoadFailure({
          errorCode,
          errorDescription,
          validatedURL,
          isMainFrame,
        })
      ) {
        return
      }

      cleanup()
      reject(new Error(errorDescription || `Failed while waiting for ${eventName}.`))
    }

    webContents.once(eventName, onEvent)
    webContents.once('did-fail-load', onFailure)
  })
}

async function waitForDomContentLoadedNavigation(window, url, timeoutMs) {
  const loadFailurePromise = Promise.resolve()
    .then(() => window.loadURL(url))
    .then(
      () => NEVER_SETTLES,
      (error) => {
        if (isElectronNavigationAbortError(error)) {
          return NEVER_SETTLES
        }
        throw error
      },
    )

  await Promise.race([
    waitForWebContentsEvent(window.webContents, 'dom-ready', timeoutMs, {
      ignoreLoadFailure: isElectronNavigationAbortFailure,
    }),
    loadFailurePromise,
  ])
}

export async function navigateBrowserWindow(window, url, waitUntil, timeoutMs) {
  if (waitUntil === 'domcontentloaded' || waitUntil === 'networkidle') {
    await waitForDomContentLoadedNavigation(window, url, timeoutMs)
    return
  }

  let timeout = null
  try {
    await Promise.race([
      window.loadURL(url),
      new Promise((_, reject) => {
        timeout = setTimeout(() => {
          reject(new Error('Timed out loading browser URL.'))
        }, timeoutMs)
      }),
    ])
  } finally {
    if (timeout) {
      clearTimeout(timeout)
    }
  }
}
