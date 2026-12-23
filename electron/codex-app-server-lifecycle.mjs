export const CODEX_APP_SERVER_GRACEFUL_CLOSE_TIMEOUT_MS = 2_000
export const CODEX_APP_SERVER_FORCE_CLOSE_TIMEOUT_MS = 2_000
export const CODEX_RUNTIME_READINESS_AUTH = 'auth'
export const CODEX_RUNTIME_READINESS_COMMANDS = 'commands'

export function createCodexAppServerEnsureCoordinator() {
  let activeEnsure = null

  async function run(readinessMode, startEnsure) {
    while (activeEnsure) {
      const currentEnsure = activeEnsure
      if (
        currentEnsure.mode === CODEX_RUNTIME_READINESS_COMMANDS ||
        readinessMode === CODEX_RUNTIME_READINESS_AUTH
      ) {
        return await currentEnsure.promise
      }

      await currentEnsure.promise
    }

    const ensurePromise = startEnsure()
    const ensureRecord = {
      mode: readinessMode,
      promise: ensurePromise,
    }
    activeEnsure = ensureRecord

    try {
      return await ensurePromise
    } finally {
      if (activeEnsure === ensureRecord) {
        activeEnsure = null
      }
    }
  }

  return { run }
}

function buildCloseResult(exitCode, signal) {
  return {
    exitCode: exitCode ?? null,
    signal: signal ?? null,
  }
}

export function createCodexAppServerTerminationController(child, options = {}) {
  const scheduleTimeout = options.scheduleTimeout || setTimeout
  const cancelTimeout = options.cancelTimeout || clearTimeout
  const logDiagnostic =
    typeof options.logDiagnostic === 'function' ? options.logDiagnostic : () => {}

  let closeResult = null
  let gracefulStopRequested = false
  let forceStopRequested = false

  const closePromise = new Promise((resolve) => {
    child.once('close', (exitCode, signal) => {
      closeResult = buildCloseResult(exitCode, signal)
      resolve(closeResult)
    })
  })

  function requestStop(signal) {
    if (
      closeResult ||
      child.exitCode !== null ||
      child.signalCode !== null
    ) {
      return false
    }

    if (signal === 'SIGTERM') {
      if (gracefulStopRequested) {
        return false
      }
      gracefulStopRequested = true
    } else if (signal === 'SIGKILL') {
      if (forceStopRequested) {
        return false
      }
      forceStopRequested = true
    }

    return child.kill(signal)
  }

  async function waitForClose(timeoutMs) {
    if (closeResult) {
      return closeResult
    }

    return await new Promise((resolve) => {
      let settled = false
      const timeout = scheduleTimeout(() => {
        if (settled) {
          return
        }
        settled = true
        resolve(null)
      }, timeoutMs)

      void closePromise.then((result) => {
        if (settled) {
          return
        }
        settled = true
        cancelTimeout(timeout)
        resolve(result)
      })
    })
  }

  async function terminateAndWait(terminationOptions = {}) {
    const gracefulCloseTimeoutMs =
      terminationOptions.gracefulCloseTimeoutMs ??
      CODEX_APP_SERVER_GRACEFUL_CLOSE_TIMEOUT_MS
    const forceCloseTimeoutMs =
      terminationOptions.forceCloseTimeoutMs ??
      CODEX_APP_SERVER_FORCE_CLOSE_TIMEOUT_MS

    logDiagnostic({
      event: 'replacement-stop-requested',
      gracefulCloseTimeoutMs,
      forceCloseTimeoutMs,
    })
    requestStop('SIGTERM')

    const gracefulResult = await waitForClose(gracefulCloseTimeoutMs)
    if (gracefulResult) {
      logDiagnostic({
        event: 'replacement-stop-complete',
        stopMethod: 'SIGTERM',
        ...gracefulResult,
      })
      return gracefulResult
    }

    logDiagnostic({
      event: 'replacement-stop-escalated',
      signal: 'SIGKILL',
    })
    requestStop('SIGKILL')

    const forcedResult = await waitForClose(forceCloseTimeoutMs)
    if (forcedResult) {
      logDiagnostic({
        event: 'replacement-stop-complete',
        stopMethod: 'SIGKILL',
        ...forcedResult,
      })
      return forcedResult
    }

    logDiagnostic({
      event: 'replacement-stop-timeout',
      gracefulCloseTimeoutMs,
      forceCloseTimeoutMs,
    })
    throw new Error(
      'Codex app-server did not close after SIGTERM and SIGKILL; replacement was not started.',
    )
  }

  return {
    requestStop,
    terminateAndWait,
  }
}
