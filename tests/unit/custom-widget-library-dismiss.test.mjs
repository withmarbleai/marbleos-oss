import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../../src/components/talk-mode/widgets/custom-feed-widgets-layer.tsx', import.meta.url), 'utf8')
const functions = ['releaseRecommendationConversation', 'resetRecommendations', 'handleDismissLibrary', 'handleRecommendationSubmit'].map(name => {
  const start = source.search(new RegExp(`^  (?:async )?function ${name}\\(`, 'm'))
  const end = source.indexOf('\n  }\n', start)
  assert.ok(start >= 0 && end > start)
  return source.slice(start, end + 4)
}).join('\n')
const executable = ts.transpileModule(functions, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText

function harness() {
  const calls = []
  const pending = []
  const state = { open: true, turns: [], cards: [], busy: false, stopBusy: false }
  let nextId = 0
  const context = vm.createContext({
    console, crypto: { randomUUID: () => `id-${++nextId}` },
    recommendationBusy: false, recommendationStopBusy: false,
    recommendationConnections: [], popularRecommendationIntegrations: [],
    recommendationCatalogTemplates: [], recommendations: [],
    activeBoardId: 'board-1', recommendationTurns: [],
    activeRecommendationRunIdRef: { current: null },
    activeRecommendationTurnIdRef: { current: null },
    recommendationThreadIdRef: { current: null },
    setLibraryOpen: value => { state.open = value },
    setRecommendationTurns: value => { state.turns = typeof value === 'function' ? value(state.turns) : value },
    dispatchRecommendation: action => {
      if (action.type === 'reset') state.cards = []
    },
    setRecommendationBusy: value => { state.busy = value },
    setRecommendationStopBusy: value => { state.stopBusy = value },
    window: { marble: {
      recommendTalkCustomWidgets: input => new Promise(resolve => { pending.push({ input, resolve }) }),
      stopCodexRun: async runId => { calls.push(['stop', runId]) },
      releaseTalkCustomWidgetBuilderThread: async ({ threadId }) => { calls.push(['release', threadId]) },
    } },
  })
  vm.runInContext(executable, context)
  return { context, state, calls, pending }
}

test('dismiss clears cards and messages and stops before releasing the old thread', async () => {
  const { context, state, calls } = harness()
  context.recommendationThreadIdRef.current = 'old-thread'
  context.activeRecommendationRunIdRef.current = 'old-run'
  state.turns = ['old message']; state.cards = ['old card']; state.busy = true
  context.handleDismissLibrary()
  assert.equal(state.open, false)
  assert.equal(state.turns.length, 0)
  assert.equal(state.cards.length, 0)
  assert.equal(state.busy, false)
  assert.equal(context.recommendationThreadIdRef.current, null)
  assert.deepEqual(calls, [['stop', 'old-run']])
  await new Promise(setImmediate)
  assert.deepEqual(calls, [['stop', 'old-run'], ['release', 'old-thread']])
})

test('a late reply after dismissal cannot replace a newly opened conversation', async () => {
  const { context, state, pending, calls } = harness()
  const oldRun = context.handleRecommendationSubmit('Old request')
  context.handleDismissLibrary()
  const newRun = context.handleRecommendationSubmit('New request')
  assert.equal(pending[1].input.threadId, null)
  pending[0].resolve({ threadId: 'late-thread' })
  await oldRun
  assert.equal(state.turns.length, 1)
  assert.equal(state.turns[0].prompt, 'New request')
  assert.equal(state.busy, true)
  assert.ok(calls.some(call => call[0] === 'release' && call[1] === 'late-thread'))
  pending[1].resolve({ threadId: 'new-thread' })
  await newRun
  assert.equal(context.recommendationThreadIdRef.current, 'new-thread')
  assert.equal(state.busy, false)
})
