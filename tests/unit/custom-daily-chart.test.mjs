import { createCustomWidgetRefreshState } from '../../shared/custom-widget-refresh.js'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { createTestViteServer } from './vite-server.mjs'
import { CustomChartResultSchema, migrateLegacyCustomChartResult } from '../../shared/custom-widget-chart.js'
import { getMetricDisplayValue } from '../../shared/custom-widget-metrics.js'
import { CustomFeedWidgetInstanceSchema, CustomWidgetQuestionInputSchema } from '../../electron/custom-feed-widget.mjs'
import { buildCustomWidgetQuestionPrompt } from '../../electron/prompts/custom-feed-widget-prompts.mjs'
import { createTalkModeStateStore } from '../../electron/talk-mode-state-store.mjs'

const server = await createTestViteServer()
const { loadTalkCustomFeedWidgets } = await server.ssrLoadModule('/src/components/talk-mode/widgets/custom-feed-widget-model.ts')
const { buildVideoEmbedUrl, EMBED_TEST_VIDEOS } = await server.ssrLoadModule('/src/components/talk-mode/widgets/experiments/video-embed-model.ts')

// The os branch wrote this standalone chart shape to v7 localStorage.
const legacy = {
  display: 'chart', updatedAt: '2026-09-05T12:00:00.000Z',
  label: 'Spend before credits', periodLabel: 'Aug 29 - Sep 4, 2026 (UTC)', currency: 'USD',
  points: [18.21, 21.34, 17.80, 54.12, 22.05, 19.48, 24.30].map((value, index) => ({
    date: new Date(Date.UTC(2026, 7, 29 + index)).toISOString().slice(0, 10), value,
    actions: ['Break down services', 'Explain daily spend'],
  })),
}
const instance = {
  boardId: 'board-default', minimized: true, position: { x: 30, y: 120 }, result: legacy,
  config: { id: 'daily-chart', templateId: null, name: 'My spend', instructions: 'Read daily spend', connectionIds: ['test-mcp'], display: 'chart', layout: 'chart-daily-bars' },
}
const workspace = '/tmp/chart-test'
const key = `marbleos:talk:custom-feed-widgets:v7:${workspace}`
function storageFor(widgets) {
  const values = new Map([[key, JSON.stringify(widgets)]])
  const writes = []
  return {
    values, writes,
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => { values.set(name, value); writes.push(name) },
  }
}

test('saved os charts become Metrics without losing data or widget settings', () => {
  const original = structuredClone(instance)
  const existingMetric = { ...instance, refreshState: createCustomWidgetRefreshState(legacy.updatedAt), config: { ...instance.config, id: 'existing-metric', display: 'metrics', layout: 'metrics-grid' }, result: migrateLegacyCustomChartResult(legacy) }
  const storage = storageFor([instance, existingMetric])
  const [imported, unchanged] = loadTalkCustomFeedWidgets(storage, workspace)
  assert.deepEqual(instance, original)
  assert.deepEqual(unchanged, existingMetric)
  assert.deepEqual(imported.config, { ...instance.config, display: 'metrics', layout: 'metrics-grid' })
  for (const field of ['boardId', 'minimized', 'position']) assert.deepEqual(imported[field], instance[field])
  const metric = imported.result.groups[0].metrics[0]
  assert.equal(imported.result.updatedAt, legacy.updatedAt)
  assert.equal(metric.label, legacy.label)
  assert.equal(metric.history.periodLabel, legacy.periodLabel)
  assert.equal(metric.history.currency, legacy.currency)
  assert.deepEqual(metric.history.points, legacy.points)
  assert.deepEqual(metric.presentation, { chart: 'bar', highlight: 'highest' })
  assert.equal(getMetricDisplayValue(metric), '$177.30')
  assert.deepEqual(CustomFeedWidgetInstanceSchema.parse(imported), imported)
  assert.deepEqual(loadTalkCustomFeedWidgets(storage, workspace), [imported, existingMetric])
  assert.deepEqual(storage.writes, [key])
})

test('imported charts survive normalized SQLite save and reopen', () => {
  const profile = mkdtempSync(path.join(os.tmpdir(), 'os-chart-import-'))
  let store = createTalkModeStateStore(profile)
  try {
    const widgets = loadTalkCustomFeedWidgets(storageFor([instance]), workspace)
    store.saveCustomWidgets(workspace, widgets)
    store.close()
    store = createTalkModeStateStore(profile)
    assert.deepEqual(store.loadCustomWidgets(workspace), { initialized: true, widgets })
  } finally {
    store.close()
    rmSync(profile, { recursive: true, force: true })
  }
})

test('unpopulated, empty, and zero os charts are preserved', () => {
  for (const result of [null, { ...legacy, points: [] }, { ...legacy, points: legacy.points.map((point) => ({ ...point, value: 0 })) }]) {
    const [imported] = loadTalkCustomFeedWidgets(storageFor([{ ...instance, result }]), workspace)
    assert.equal(imported.config.display, 'metrics')
    if (result === null) assert.equal(imported.result, null)
    else assert.deepEqual(imported.result.groups[0].metrics[0].history.points, result.points)
  }
})

test('invalid legacy charts fail before overwriting the original collection', () => {
  const point = legacy.points[0]
  for (const points of [[point, point], [...legacy.points].reverse(), [{ ...point, value: '12' }], [{ ...point, value: -1 }], [{ ...point, date: '2026-02-30' }]]) {
    const result = { ...legacy, points }
    assert.equal(CustomChartResultSchema.safeParse(result).success, false)
    const storage = storageFor([{ ...instance, result }])
    const original = storage.getItem(key)
    assert.throws(() => loadTalkCustomFeedWidgets(storage, workspace))
    assert.equal(storage.getItem(key), original)
    assert.deepEqual(storage.writes, [])
  }
  for (const widgets of [[instance, instance], [{ ...instance, config: { ...instance.config, layout: 'unknown' } }]]) {
    const storage = storageFor(widgets)
    assert.throws(() => loadTalkCustomFeedWidgets(storage, workspace))
    assert.deepEqual(storage.writes, [])
  }
})

test('imported day selections supply their exact dates and values to questions', () => {
  const result = migrateLegacyCustomChartResult(legacy)
  const input = {
    widgetName: instance.config.name, instructions: instance.config.instructions,
    connections: [{ id: 'test-mcp', name: 'Test MCP', mcpServerName: 'test-mcp' }],
    result, selections: [{ kind: 'metric-point', groupIndex: 0, metricIndex: 0, pointIndex: 3 }],
    history: [], question: 'Explain daily spend',
  }
  assert.equal(CustomWidgetQuestionInputSchema.safeParse(input).success, true)
  const prompt = buildCustomWidgetQuestionPrompt(input)
  assert.match(prompt, /2026-09-01/)
  assert.match(prompt, /54\.12/)
  assert.equal(CustomWidgetQuestionInputSchema.safeParse({ ...input, selections: [{ ...input.selections[0], pointIndex: 7 }] }).success, false)
})

test('embed URLs allow only fixed provider hosts and validated IDs', () => {
  for (const video of EMBED_TEST_VIDEOS) {
    const url = new URL(buildVideoEmbedUrl(video, 'http://localhost:6006'))
    assert.ok(['www.youtube.com', 'www.tiktok.com'].includes(url.hostname))
    assert.equal(url.searchParams.get('autoplay'), '0')
  }
  assert.throws(() => buildVideoEmbedUrl({ provider: 'youtube', id: '../other?x=1' }, 'null'))
  assert.throws(() => buildVideoEmbedUrl({ provider: 'tiktok', id: '123/x' }, 'null'))
  assert.throws(() => buildVideoEmbedUrl({ provider: 'other', id: '6718335390845095173' }, 'null'))
  assert.equal(new URL(buildVideoEmbedUrl(EMBED_TEST_VIDEOS[0], 'null')).searchParams.has('origin'), false)
})
