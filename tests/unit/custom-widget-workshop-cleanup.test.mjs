import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import { buildTalkAvailableToolsForGroups } from '../../shared/talk-tool-capabilities.js'
import { getCuratedApifyMcpToolDescription } from '../../electron/apify-curated-app-mcp.mjs'

const source = readFileSync(new URL(
  '../../src/components/talk-mode/widgets/custom-feed-widget-workshop.tsx', import.meta.url,
), 'utf8')
const functions = ['stopRun', 'stopActiveRuns', 'submitBuilderMessage'].map((name) => {
  const start = source.search(new RegExp(`^  (?:async )?function ${name}\\(`, 'm'))
  const end = source.indexOf('\n  }\n', start)
  assert.ok(start >= 0 && end > start, `Missing workshop function ${name}`)
  return source.slice(start, end + 4)
}).join('\n')
const executable = ts.transpileModule(functions, {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText

function deferred() {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}

function harness() {
  const reply = deferred()
  const stopped = deferred()
  const calls = []
  const turns = []
  const requests = []
  let nextId = 0
  const context = vm.createContext({
    console,
    busy: false,
    crypto: { randomUUID: () => `id-${++nextId}` },
    activeBuilderRunIdRef: { current: null },
    activePreviewRunIdRef: { current: null },
    activeTurnIdRef: { current: null },
    builderThreadIdRef: { current: null },
    draftRef: { current: { id: 'widget-1', templateId: null } },
    recommendationHandoff: undefined,
    composerControlRef: { current: { clear() {} } },
    attachedImages: [], attachedFiles: [],
    toTalkModeAttachment: (value) => value,
    buildTalkAttachedFileHiddenContext: () => '',
    setTurns(update) { turns.splice(0, turns.length, ...update(turns)) }, setAttachedImages() {}, setAttachedFiles() {},
    setComposerError() {}, setBuilderBusy() {}, updateTurn() {},
    window: { marble: {
      runTalkCustomWidgetBuilderTurn: (input) => { requests.push(input); return reply.promise },
      stopCodexRun: (runId) => { calls.push(['stop', runId]); return stopped.promise },
      releaseTalkCustomWidgetBuilderThread: async ({ threadId }) => {
        calls.push(['release', threadId])
        return { released: true }
      },
    } },
  })
  vm.runInContext(executable, context)
  return { context, reply, stopped, calls, turns, requests }
}

test('closing and unmounting release a known builder only after its active turn stops', async () => {
  const { context, stopped, calls } = harness()
  context.builderThreadIdRef.current = 'builder-thread'
  context.activeBuilderRunIdRef.current = 'builder-run'
  context.stopActiveRuns()
  context.stopActiveRuns()
  assert.equal(context.builderThreadIdRef.current, null)
  assert.equal(context.activeBuilderRunIdRef.current, null)
  assert.deepEqual(calls, [['stop', 'builder-run']])

  stopped.resolve()
  await new Promise(setImmediate)
  assert.deepEqual(calls, [['stop', 'builder-run'], ['release', 'builder-thread']])
})

test('the first builder result arriving after the workshop closes is released', async () => {
  const { context, reply, stopped, calls } = harness()
  const result = context.submitBuilderMessage('Show my inbox')
  context.stopActiveRuns()
  stopped.resolve()
  reply.resolve({ threadId: 'late-thread' })
  await result
  assert.equal(context.builderThreadIdRef.current, null)
  assert.deepEqual(calls, [['stop', 'id-2'], ['release', 'late-thread']])
})

test('a replacement builder thread releases the previous thread and retains the new one', async () => {
  const { context, reply, calls } = harness()
  context.builderThreadIdRef.current = 'old-thread'
  const result = context.submitBuilderMessage('Use the new demo instructions')
  reply.resolve({ threadId: 'new-thread' })
  await result
  assert.equal(context.builderThreadIdRef.current, 'new-thread')
  assert.deepEqual(calls, [['release', 'old-thread']])
})


test('the opening request carries context without inventing a visible user message', async () => {
  const { context, reply, requests, turns } = harness()
  const pending = context.submitBuilderMessage('Ask one question before previewing', {
    context: 'Selected chart and prior recommendation conversation',
  })
  assert.equal(requests.length, 1)
  assert.equal(requests[0].fileContext, 'Selected chart and prior recommendation conversation')
  assert.equal(turns[0].prompt, '')
  reply.resolve({ threadId: 'recommendation-builder' })
  await pending

  await context.submitBuilderMessage('Yes, show the preview')
  assert.equal(requests[1].threadId, 'recommendation-builder')
  assert.equal(turns[1].prompt, 'Yes, show the preview')
})


test('builder connections expose full built-in and connected app capabilities', () => {
  const start = source.indexOf('function getBuilderConnections(')
  const end = source.indexOf('\n}\n', start)
  const context = vm.createContext({ buildTalkAvailableToolsForGroups })
  vm.runInContext(ts.transpileModule(source.slice(start, end + 2), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText, context)
  const instagramDescription = getCuratedApifyMcpToolDescription('instagram-scraper')
  const appDescription = 'Read customer orders and products. '.repeat(50) + 'Final capability.'
  const result = context.getBuilderConnections([
    { id: 'curated_app_instagram_scraper', name: 'Instagram', tools: [
      { displayName: 'Instagram', description: instagramDescription },
    ] },
    { id: 'composio_toolkit_shopify', name: 'Shopify', mcpServerName: 'marble_managed_composio', tools: [
      { name: 'orders', displayName: 'Orders', description: appDescription },
    ] },
  ])
  assert.equal(result[0].id, 'curated_app_instagram_scraper')
  assert.equal(result[0].description, instagramDescription)
  assert.match(result[0].description, /hashtag_posts/)
  assert.match(result[0].description, /reels/)
  assert.equal(result[1].description, appDescription)
  assert.equal(result[1].mcpServerName, 'marble_managed_composio')
  assert.equal(context.getBuilderConnections([]).length, 0)
})
