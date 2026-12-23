import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { createWidgetDemoMode, WIDGET_DEMO_SURFACES } from '../../electron/widget-demo-mode.mjs'
import { buildWidgetDemoDeveloperInstructions } from '../../electron/prompts/widget-demo-prompts.mjs'
import { normalizeBuiltinPromptGroupIds } from '../../electron/workflow-builtins.mjs'

test('demo instructions require enabled development mode and are erased on disable', () => {
  const demo = createWidgetDemoMode({ isPackaged: () => false })
  const instructions = { builder: 'Use fictional totals.', investigation: 'Explain the fictional spike.' }
  assert.throws(() => demo.setInstructions(instructions), /Enable/)
  demo.enable()
  demo.setInstructions(instructions)
  assert.equal(demo.snapshot('talk_custom_feed_widget').instructions, instructions.builder)
  assert.equal(demo.snapshot('talk_custom_widget_question').instructions, instructions.investigation)
  assert.equal(demo.snapshot('talk_custom_widget_recommendations'), null)
  const revision = demo.status().revision
  demo.rememberThread('demo-thread', revision)
  demo.disable()
  assert.equal(demo.snapshot('talk_custom_widget_builder'), null)
  assert.deepEqual(demo.status(), { enabled: false, revision: revision + 1, builder: '', investigation: '' })
  assert.throws(() => demo.assertCurrent(revision), /changed/)
  assert.equal(demo.threadId('demo-thread'), null)
  demo.enable()
  assert.equal(demo.snapshot('talk_custom_widget_builder').instructions, '')
  const packaged = createWidgetDemoMode({ isPackaged: () => true })
  assert.throws(() => packaged.enable(), /development and staging apps/)
  assert.throws(() => packaged.setInstructions(instructions), /development and staging apps/)
})

const source = readFileSync(new URL('../../electron/main.mjs', import.meta.url), 'utf8')
const start = source.indexOf('async function runTalkCustomWidgetCodex(')
const end = source.indexOf('\n}\n', start)
const runSource = source.slice(start, end + 2)

function harness() {
  const demo = createWidgetDemoMode({ isPackaged: () => false })
  const requests = []
  const context = vm.createContext({
    widgetDemoMode: demo, WIDGET_DEMO_SURFACES,
    normalizeBuiltinPromptGroupIds,
    releaseCustomWidgetThread: async () => {},
    buildWidgetDemoDeveloperInstructions,
    buildCodexDeveloperInstructions: () => 'baseline',
    settings: { currentWorkspaceRoot: '/test', aiConnection: { providerId: 'marble' } },
    readManagedComposioStartupSyncEvent: async () => ({ error: null }),
    randomUUID: () => 'run', DEFAULT_SANDBOX_MODE: 'read-only',
    didCustomFeedWidgetUseSelectedConnection: () => false,
    getCustomFeedWidgetAssistantText: () => '',
    startCodexAppServerRun: async options => {
      requests.push(options)
      await options.prepareRun()
      options.onFinish({ success: true })
      return { runId: 'run', threadId: `thread-${requests.length}` }
    },
  })
  vm.runInContext(runSource, context)
  return { demo, requests, run: input => context.runTalkCustomWidgetCodex({ connections: [], ...input }) }
}

test('actual widget run assembly sends scoped overrides only while enabled', async () => {
  const { demo, requests, run } = harness()
  demo.enable()
  demo.setInstructions({ builder: 'demo builder fixture', investigation: 'demo investigation fixture' })
  for (const surface of WIDGET_DEMO_SURFACES) {
    await run({ surface })
    assert.equal(requests.at(-1).developerInstructions,
      buildWidgetDemoDeveloperInstructions('baseline', demo.snapshot(surface)))
    assert.equal(requests.at(-1).includeWorkspaceMemory, false)
  }
  demo.disable()
  await run({ surface: 'talk_custom_widget_builder', explicitThreadId: 'thread-1', developerInstructions: 'ordinary builder' })
  assert.equal(requests.at(-1).developerInstructions, 'ordinary builder')
  assert.equal(requests.at(-1).explicitThreadId, null)
  await run({ surface: 'talk_custom_widget_question' })
  assert.equal(requests.at(-1).developerInstructions, undefined)
})

test('changed demo settings revoke tool callbacks from an earlier run', async () => {
  const { demo, requests, run } = harness()
  demo.enable()
  let calls = 0
  await run({ surface: 'talk_custom_feed_widget', onDynamicToolCall: () => { calls += 1 } })
  const toolCall = requests.at(-1).onDynamicToolCall
  demo.disable()
  assert.throws(() => toolCall({ tool: 'submit_widget_result' }), /changed/)
  assert.equal(calls, 0)
})

test('changing demo mode cancels widget runs without stopping ordinary tasks', async () => {
  const demo = createWidgetDemoMode({ isPackaged: () => false })
  demo.enable()
  demo.setInstructions({ builder: 'synthetic data', investigation: 'staged answer' })
  const stopped = []
  const changeStart = source.indexOf('async function changeWidgetDemoMode(')
  const changeEnd = source.indexOf('\n}\n', changeStart)
  const context = vm.createContext({
    widgetDemoMode: demo, WIDGET_DEMO_SURFACES,
    activeAppServerRunsByRunId: new Map([
      ['preview', { runId: 'preview', widgetSurface: 'talk_custom_feed_widget' }],
      ['question', { runId: 'question', widgetSurface: 'talk_custom_widget_question' }],
      ['task', { runId: 'task', widgetSurface: 'talk' }],
    ]),
    stopCodexRun: async id => { stopped.push(id) },
  })
  vm.runInContext(source.slice(changeStart, changeEnd + 2), context)
  const status = await context.changeWidgetDemoMode('disable')
  assert.equal(status.enabled, false)
  assert.equal(status.builder, '')
  assert.deepEqual(stopped, ['preview', 'question'])
})
