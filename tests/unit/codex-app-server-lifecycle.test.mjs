import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import {
  CODEX_RUNTIME_READINESS_AUTH,
  CODEX_RUNTIME_READINESS_COMMANDS,
  createCodexAppServerEnsureCoordinator,
  createCodexAppServerTerminationController,
} from '../../electron/codex-app-server-lifecycle.mjs'

class FakeChildProcess extends EventEmitter {
  constructor() {
    super()
    this.exitCode = null
    this.signalCode = null
    this.signals = []
  }

  kill(signal) {
    this.signals.push(signal)
    return true
  }

  close(exitCode = 0, signal = null) {
    this.exitCode = exitCode
    this.signalCode = signal
    this.emit('close', exitCode, signal)
  }
}

function createManualTimeouts() {
  const pending = []

  return {
    scheduleTimeout(callback) {
      const timeout = { callback, cancelled: false }
      pending.push(timeout)
      return timeout
    },
    cancelTimeout(timeout) {
      timeout.cancelled = true
    },
    runNext() {
      const timeout = pending.find((candidate) => !candidate.cancelled)
      assert.ok(timeout, 'Expected a pending timeout.')
      timeout.cancelled = true
      timeout.callback()
    },
  }
}

async function flushPromises() {
  await Promise.resolve()
  await Promise.resolve()
}

function createDeferredPromise() {
  let resolve
  const promise = new Promise((promiseResolve) => {
    resolve = promiseResolve
  })
  return { promise, resolve }
}

test('concurrent command callers share one upgrade after auth readiness', async () => {
  const coordinator = createCodexAppServerEnsureCoordinator()
  const authEnsure = createDeferredPromise()
  const commandEnsure = createDeferredPromise()
  const starts = []

  const authPromise = coordinator.run(CODEX_RUNTIME_READINESS_AUTH, () => {
    starts.push(CODEX_RUNTIME_READINESS_AUTH)
    return authEnsure.promise
  })
  const firstCommandPromise = coordinator.run(CODEX_RUNTIME_READINESS_COMMANDS, () => {
    starts.push(CODEX_RUNTIME_READINESS_COMMANDS)
    return commandEnsure.promise
  })
  const secondCommandPromise = coordinator.run(CODEX_RUNTIME_READINESS_COMMANDS, () => {
    starts.push(CODEX_RUNTIME_READINESS_COMMANDS)
    return commandEnsure.promise
  })

  assert.deepEqual(starts, [CODEX_RUNTIME_READINESS_AUTH])

  authEnsure.resolve('auth-ready')
  assert.equal(await authPromise, 'auth-ready')
  await flushPromises()
  assert.deepEqual(starts, [
    CODEX_RUNTIME_READINESS_AUTH,
    CODEX_RUNTIME_READINESS_COMMANDS,
  ])

  commandEnsure.resolve('commands-ready')
  assert.deepEqual(
    await Promise.all([firstCommandPromise, secondCommandPromise]),
    ['commands-ready', 'commands-ready'],
  )
})

test('replacement waits for the exact previous child close event', async () => {
  const child = new FakeChildProcess()
  const timeouts = createManualTimeouts()
  const events = []
  const controller = createCodexAppServerTerminationController(child, {
    ...timeouts,
  })

  const replace = async () => {
    await controller.terminateAndWait()
    events.push('replacement-spawned')
  }

  const replacementPromise = replace()
  await flushPromises()

  assert.deepEqual(child.signals, ['SIGTERM'])
  assert.deepEqual(events, [])

  child.close(0, null)
  await replacementPromise

  assert.deepEqual(events, ['replacement-spawned'])
  assert.deepEqual(child.signals, ['SIGTERM'])
})

test('replacement waits after an earlier fire-and-forget stop request', async () => {
  const child = new FakeChildProcess()
  const timeouts = createManualTimeouts()
  const controller = createCodexAppServerTerminationController(child, {
    ...timeouts,
  })

  controller.requestStop('SIGTERM')
  const replacementPromise = controller.terminateAndWait()
  await flushPromises()

  assert.deepEqual(child.signals, ['SIGTERM'])

  child.close(0, null)
  await replacementPromise
  assert.deepEqual(child.signals, ['SIGTERM'])
})

test('replacement recognizes a close observed before the wait begins', async () => {
  const child = new FakeChildProcess()
  const timeouts = createManualTimeouts()
  const controller = createCodexAppServerTerminationController(child, {
    ...timeouts,
  })

  child.close(0, null)
  await controller.terminateAndWait()

  assert.deepEqual(child.signals, [])
})

test('replacement stop escalates and fails without a close event', async () => {
  const child = new FakeChildProcess()
  const timeouts = createManualTimeouts()
  const diagnostics = []
  const controller = createCodexAppServerTerminationController(child, {
    ...timeouts,
    logDiagnostic: (entry) => diagnostics.push(entry),
  })

  const replacementPromise = controller.terminateAndWait()
  await flushPromises()
  assert.deepEqual(child.signals, ['SIGTERM'])

  timeouts.runNext()
  await flushPromises()
  assert.deepEqual(child.signals, ['SIGTERM', 'SIGKILL'])

  timeouts.runNext()
  await assert.rejects(
    replacementPromise,
    /replacement was not started/,
  )
  assert.deepEqual(
    diagnostics.map((entry) => entry.event),
    [
      'replacement-stop-requested',
      'replacement-stop-escalated',
      'replacement-stop-timeout',
    ],
  )

  child.close(0, null)
  await controller.terminateAndWait()
  assert.deepEqual(child.signals, ['SIGTERM', 'SIGKILL'])
})
