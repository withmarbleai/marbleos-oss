import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

import { codexRunEventForDisk } from '../../electron/codex-event-log-policy.mjs'

const source = readFileSync(new URL('../../electron/main.mjs', import.meta.url), 'utf8')
function functionSource(name, nextName) {
  return source.slice(source.indexOf(`function ${name}(`), source.indexOf(`function ${nextName}(`))
}

function createHarness() {
  const records = []
  const protectedPaths = new Set()
  const context = vm.createContext({
    codexRunEventForDisk,
    protectedRunLogPaths: protectedPaths,
    getCodexRunLogPath: (runId) => `${runId}.jsonl`,
    appendStructuredLog: (path, entry) => records.push({ path, entry }),
    serializeLogValue: (event) => event,
    rememberRunStderrEvent: () => {},
    cleanupTempFiles: async () => {},
    logWriteQueue: Promise.resolve(),
  })
  vm.runInContext([
    functionSource('recordRunEvent', 'rememberRunStderrEvent'),
    functionSource('finalizeRunLifecycle', 'attachRunCompletionPromise'),
  ].join('\n'), context)
  return { context, records, protectedPaths }
}

test('failed runs keep the local transcript through the terminal record and release log protection', async () => {
  const { context, records, protectedPaths } = createHarness()
  const run = { runId: 'failed-run', workspaceRoot: '/workspace' }
  context.emitRunEvent(run, { type: 'session.started', prompt: 'fixture prompt' })
  context.recordRunEvent(run, {
    type: 'agent.output',
    parsed: { method: 'item/agentMessage/delta', params: { delta: 'unfinished answer' } },
  })
  context.recordRunEvent(run, {
    type: 'agent.output',
    parsed: { method: 'turn/completed', params: { turn: { status: 'failed', error: { message: 'provider detail' } } } },
  })
  context.emitRunEvent(run, { type: 'session.error', message: 'failed' })
  context.finalizeRunLifecycle(run, { success: false, exitCode: 1 })
  context.finalizeRunLifecycle(run, { success: false, exitCode: 1 })
  context.emitRunEvent(run, { type: 'session.complete', exitCode: 1 })

  assert.equal(records.length, 5)
  assert.equal(records[0].entry.event.prompt, 'fixture prompt')
  assert.equal(records[2].entry.event.parsed.params.turn.error.message, 'provider detail')
  assert.equal(records.at(-1).entry.event.type, 'session.finished')
  assert.equal(protectedPaths.has('failed-run.jsonl'), true)
  await Promise.resolve()
  assert.equal(protectedPaths.size, 0)
})

test('stopped and successful runs release log protection after writes', async () => {
  for (const stopRequested of [false, true]) {
    const { context, protectedPaths } = createHarness()
    const run = { runId: 'run', stopRequested }
    context.emitRunEvent(run, { type: 'session.started' })
    context.finalizeRunLifecycle(run, { success: !stopRequested, exitCode: stopRequested ? 1 : 0 })
    await Promise.resolve()
    assert.equal(protectedPaths.size, 0)
  }
})

test('completion callbacks distinguish cancellation from failure, including silent stops', () => {
  for (const success of [false, true]) {
    for (const stopRequested of [false, true]) {
      const { context } = createHarness()
      const completions = []
      const run = {
        runId: 'widget-refresh',
        stopRequested,
        onFinish: (result) => completions.push(result),
      }
      const result = { success, exitCode: success ? 0 : 1 }
      context.finalizeRunLifecycle(run, result)
      context.finalizeRunLifecycle(run, result)
      assert.equal(completions.length, 1)
      assert.equal(completions[0].cancelled, stopRequested)
      assert.equal(completions[0].success, success)
    }
  }
})
