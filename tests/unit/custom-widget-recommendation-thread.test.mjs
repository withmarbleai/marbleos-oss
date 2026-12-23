import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import {
  parseCustomWidgetRecommendationAppendSubmission,
  parseCustomWidgetRecommendationSubmission,
  resolveCustomWidgetRecommendationIntegration,
  resolveCustomWidgetRecommendationIntegrations,
} from '../../electron/custom-feed-widget.mjs'
import {
  buildCustomWidgetRecommendationContext,
  buildCustomWidgetRecommendationDeveloperInstructions,
  buildCustomWidgetRecommendationDynamicTools,
} from '../../electron/prompts/custom-feed-widget-prompts.mjs'
import { buildDynamicToolErrorResponse } from '../../electron/codex-app-server-dynamic-tools.mjs'

const source = readFileSync(new URL('../../electron/main.mjs', import.meta.url), 'utf8')
const start = source.indexOf('async function recommendTalkCustomWidgets(')
const end = source.indexOf('\n}\n', start)
const input = {
  runId: 'run-1', threadId: null, message: 'Show revenue',
  connectedConnections: [], catalogTemplates: [], recommendations: [],
}

function createCustomRecommendation(id, toolkitSlug = 'shopify') {
  return {
    kind: 'custom', id, name: `Card ${id}`, description: `Monitor ${id}.`,
    instructions: `Show ${id}.`, display: 'feed',
    sources: [{ kind: 'composio', toolkitSlug }],
    sampleResult: { display: 'feed', items: [] },
  }
}

function harness(run, options = {}) {
  const calls = []
  const context = vm.createContext({
    hasComposioKey: () => true,
    buildCustomWidgetRecommendationContext,
    buildCustomWidgetRecommendationDeveloperInstructions,
    buildCustomWidgetRecommendationDynamicTools,
    parseCustomWidgetRecommendationAppendSubmission,
    parseCustomWidgetRecommendationSubmission,
    resolveCustomWidgetRecommendationIntegration,
    resolveCustomWidgetRecommendationIntegrations,
    readComposioIntegration: options.readIntegration ?? (async (toolkitSlug) => ({
      toolkitSlug, name: toolkitSlug, description: "Discovered app",
      logoUrl: "https://example.com/logo.png", auth: { type: "managed" },
    })),
    buildDynamicToolErrorResponse,
    buildCodexDeveloperInstructions: () => 'Base instructions.',
    runTalkCustomWidgetCodex: run,
    requestTalkCustomWidgetRendererToolCall: async (sender, runId, params) => {
      calls.push({ sender, runId, params })
      if (options.respond) return options.respond({ sender, runId, params }, calls.length)
      return { success: true, contentItems: [{ type: 'inputText', text: 'Updated.' }] }
    },
  })
  vm.runInContext(source.slice(start, end + 2), context)
  return { request: (value) => context.recommendTalkCustomWidgets(value, 'renderer'), calls }
}

test('recommendation follow-ups resume the thread beyond six exchanges and retain normal replies', async () => {
  const runs = []
  const { request, calls } = harness(async (options) => {
    runs.push(options)
    return { runId: options.requestedRunId, threadId: 'same-thread', assistantText: 'A normal chat reply.' }
  })
  let threadId = null
  for (let i = 0; i < 8; i++) {
    const result = await request({ ...input, runId: `run-${i}`, threadId, message: `Follow-up ${i}` })
    threadId = result.threadId
    assert.equal(result.assistantMessage, 'A normal chat reply.')
    assert.equal(runs[i].explicitThreadId, i ? 'same-thread' : null)
    assert.equal(runs[i].prompt, `Follow-up ${i}`)
    assert.doesNotMatch(runs[i].hiddenContext, /recommendation_history|Follow-up/)
  }
  assert.equal(calls.length, 0, 'ordinary replies do not update cards')
})

test('invalid recommendation tools do not touch cards and append can be corrected in the same run', async () => {
  let options
  const { request, calls } = harness(async (value) => {
    options = value
    return { runId: input.runId, threadId: 'same-thread', assistantText: 'Done.' }
  })
  await request(input)
  const rejected = await options.onDynamicToolCall({
    tool: 'append_widget_recommendation',
    arguments: { recommendation: [createCustomRecommendation('revenue')] },
  }, { runId: input.runId })
  assert.equal(rejected.success, false)
  assert.equal(calls.length, 0)
  const accepted = await options.onDynamicToolCall({
    tool: 'append_widget_recommendation',
    arguments: { recommendation: createCustomRecommendation('revenue') },
  }, { runId: input.runId })
  assert.equal(accepted.success, true)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].runId, input.runId)
  assert.equal(calls[0].params.tool, 'append_widget_recommendation')
  assert.equal(calls[0].params.arguments.recommendation.id, 'revenue')
  assert.equal(calls[0].params.arguments.recommendation.integrations[0].toolkitSlug, 'shopify')

  const replaced = await options.onDynamicToolCall({
    tool: 'update_widget_recommendations',
    arguments: { recommendations: [createCustomRecommendation('orders')] },
  }, { runId: input.runId })
  assert.equal(replaced.success, true)
  assert.equal(calls[1].params.tool, 'update_widget_recommendations')
  assert.equal(calls[1].params.arguments.recommendations[0].id, 'orders')

  const cleared = await options.onDynamicToolCall({
    tool: 'update_widget_recommendations', arguments: { recommendations: [] },
  }, { runId: input.runId })
  assert.equal(cleared.success, true)
  assert.deepEqual(calls[2].params.arguments, { recommendations: [] })
})

test('recommendation operations preserve call order and continue after a rejection', async () => {
  let capturedOptions
  let releaseSlowLookup
  let markSlowLookupStarted
  const slowLookupStarted = new Promise((resolve) => {
    markSlowLookupStarted = resolve
  })
  const slowLookup = new Promise((resolve) => {
    releaseSlowLookup = resolve
  })
  const lookups = []
  const { request, calls } = harness(async (value) => {
    capturedOptions = value
    return { runId: input.runId, threadId: 'same-thread', assistantText: 'Done.' }
  }, {
    readIntegration: async (toolkitSlug) => {
      lookups.push(toolkitSlug)
      if (toolkitSlug === 'slow_app') {
        markSlowLookupStarted()
        await slowLookup
      }
      return {
        toolkitSlug, name: toolkitSlug, description: 'Discovered app',
        logoUrl: 'https://example.com/logo.png', auth: { type: 'managed' },
      }
    },
    respond: async (_call, callNumber) => {
      if (callNumber === 1) throw new Error('Renderer rejected the first call.')
      return { success: true, contentItems: [{ type: 'inputText', text: 'Updated.' }] }
    },
  })
  await request(input)

  const first = capturedOptions.onDynamicToolCall({
    tool: 'append_widget_recommendation',
    arguments: { recommendation: createCustomRecommendation('slow', 'slow_app') },
  }, { runId: input.runId })
  const second = capturedOptions.onDynamicToolCall({
    tool: 'append_widget_recommendation',
    arguments: { recommendation: createCustomRecommendation('fast', 'fast_app') },
  }, { runId: input.runId })

  await slowLookupStarted
  assert.deepEqual(lookups, ['slow_app'])
  releaseSlowLookup()
  const [firstResult, secondResult] = await Promise.all([first, second])

  assert.equal(firstResult.success, false)
  assert.equal(secondResult.success, true)
  assert.deepEqual(lookups, ['slow_app', 'fast_app'])
  assert.deepEqual(calls.map((call) => call.params.arguments.recommendation.id), ['slow', 'fast'])
})

const chartSeries = {
  label: 'Daily revenue', periodLabel: 'Sep 9, 2026', currency: 'USD',
  points: [{ date: '2026-09-09', value: 100, actions: [] }], actions: [],
}
for (const sampleResult of [
  { display: 'numbers-grid', values: [{ label: 'Revenue', value: '$100', detail: null, actions: [] }] },
  { display: 'bar-chart', series: chartSeries },
  { display: 'line-charts', series: [chartSeries] },
]) {
  test(`recommendation tool accepts the ${sampleResult.display} sample format`, () => {
    const updatedAt = '2026-09-09T12:00:00.000Z'
    const { recommendations } = parseCustomWidgetRecommendationSubmission({ recommendations: [{
      kind: 'custom', id: sampleResult.display, name: 'Revenue', description: 'Daily revenue.',
      instructions: 'Show daily revenue.', display: sampleResult.display,
      sources: [{ kind: 'composio', toolkitSlug: 'shopify' }], sampleResult,
    }] }, input, updatedAt)
    assert.deepEqual(recommendations[0].sampleResult, { ...sampleResult, updatedAt })
  })
}
