import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { createTalkModeStateStore, TALK_MODE_STATE_DB_FILE, TALK_MODE_STATE_SCHEMA_VERSION } from '../../electron/talk-mode-state-store.mjs'
import { loadHallwayIntentionsDocument } from '../../electron/hallway/store.mjs'
import { test } from 'node:test'
import { createCustomWidgetRefreshState } from '../../shared/custom-widget-refresh.js'
import { createTestViteServer } from './vite-server.mjs'
import { CustomMetricValueSchema, getCustomWidgetMetricGroups, getMetricDisplayValue, getMetricHistorySummary } from '../../shared/custom-widget-metrics.js'
import { CustomFeedWidgetInstanceSchema, CustomWidgetQuestionInputSchema, getCustomWidgetSelectionKey, isCustomWidgetSelectionPresent, parseCustomFeedWidgetSubmittedResult } from '../../electron/custom-feed-widget.mjs'
import { buildCustomFeedWidgetRefreshPrompt, buildCustomWidgetExecutionDynamicTools, buildCustomWidgetQuestionPrompt } from '../../electron/prompts/custom-feed-widget-prompts.mjs'
import { TalkTaskContextSchema } from '../../electron/task-context-contract.mjs'
import { buildCustomWidgetTaskPromotion } from '../../src/components/talk-mode/widgets/custom-widget-task-promotion.ts'

const server = await createTestViteServer()
const { loadTalkCustomFeedWidgets } = await server.ssrLoadModule('/src/components/talk-mode/widgets/custom-feed-widget-model.ts')
const { getTalkCustomFeedWidgetWidth, clampTalkCustomFeedWidgetPosition } = await server.ssrLoadModule('/src/components/talk-mode/widgets/custom-feed-widget-layout.ts')
const { CLOUD_SPEND, WEBSITE_ACTIVITY } = await server.ssrLoadModule('/src/components/talk-mode/widgets/launch-demo/fixtures.ts')
const SPEND_METRIC = getCustomWidgetMetricGroups(CLOUD_SPEND)[0].metrics[0]
const scalar = { label: 'Signups', value: '27', detail: null, actions: ['Explain signup sources', 'Compare previous period'] }
const result = { display: 'metrics', updatedAt: CLOUD_SPEND.updatedAt, groups: [{ title: 'Launch', columns: 3, metrics: [scalar, getCustomWidgetMetricGroups(WEBSITE_ACTIVITY)[0].metrics[0], SPEND_METRIC] }] }
const connection = { id: 'source', name: 'Source', mcpServerName: 'source' }
const config = { id: 'launch', templateId: null, name: 'Launch', instructions: 'Show daily launch measurements.', connectionIds: ['source'], display: 'metrics', layout: 'metrics-grid' }
const selection = { kind: 'metric-point', groupIndex: 0, metricIndex: 2, pointIndex: 4 }

test('legacy saved Metrics widgets can still refresh mixed results', () => {
  const parsed = parseCustomFeedWidgetSubmittedResult({ groups: result.groups }, result.updatedAt, 'metrics')
  assert.deepEqual(parsed, result)
  assert.equal(getMetricDisplayValue(parsed.groups[0].metrics[0]), '27')
  assert.equal(getMetricDisplayValue(parsed.groups[0].metrics[1]), '1,040')
  assert.equal(getMetricDisplayValue(parsed.groups[0].metrics[2]), '$48.28')
  assert.equal(CustomMetricValueSchema.safeParse({ ...SPEND_METRIC, value: '$99' }).success, false)
  assert.equal(CustomMetricValueSchema.safeParse({ ...scalar, presentation: { chart: 'line' } }).success, false)
})

test('history validation rejects malformed dates, values, policies, and oversized results', () => {
  const invalidPoints = [
    [{ ...SPEND_METRIC.history.points[0], date: '2026-02-30' }],
    [SPEND_METRIC.history.points[0], SPEND_METRIC.history.points[0]],
    [...SPEND_METRIC.history.points].reverse(),
    ...[-1, NaN, Infinity, '12'].map((value) => [{ ...SPEND_METRIC.history.points[0], value }]),
    [{ ...SPEND_METRIC.history.points[0], value: Number.MAX_VALUE }, { ...SPEND_METRIC.history.points[1], value: Number.MAX_VALUE }],
    Array.from({ length: 32 }, (_, index) => ({ ...SPEND_METRIC.history.points[0], date: new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10) })),
  ]
  for (const points of invalidPoints) assert.equal(CustomMetricValueSchema.safeParse({ ...SPEND_METRIC, history: { ...SPEND_METRIC.history, points } }).success, false)
  for (const presentation of [{ chart: 'bar' }, { chart: 'bar', highlight: 'random' }, { chart: 'line', highlight: 'highest' }, { chart: 'line', clickedIndex: 1 }]) {
    assert.equal(CustomMetricValueSchema.safeParse({ ...SPEND_METRIC, presentation }).success, false)
  }
  for (const patch of [{ currency: 'dollars' }, { aggregation: 'average' }, { comparison: { value: -1, periodLabel: 'previous period' } }]) {
    assert.equal(CustomMetricValueSchema.safeParse({ ...SPEND_METRIC, history: { ...SPEND_METRIC.history, ...patch } }).success, false)
  }
})

test('empty, single, zero, tied, and missing-date history stays truthful', () => {
  for (const points of [[], [SPEND_METRIC.history.points[0]], SPEND_METRIC.history.points.map((point) => ({ ...point, value: 0 })), SPEND_METRIC.history.points.map((point) => ({ ...point, value: 10 })), [SPEND_METRIC.history.points[0], SPEND_METRIC.history.points[6]]]) {
    const metric = CustomMetricValueSchema.parse({ ...SPEND_METRIC, history: { ...SPEND_METRIC.history, points, comparison: { value: 0, periodLabel: 'previous period' } } })
    assert.deepEqual(metric.history.points, points)
  }
  assert.deepEqual(getMetricHistorySummary([]), { total: 0, maximum: 0 })
  assert.equal(getMetricDisplayValue({ ...SPEND_METRIC, history: { ...SPEND_METRIC.history, points: [] } }), 'No data')
  assert.equal(getMetricHistorySummary(SPEND_METRIC.history.points.map((point) => ({ ...point, value: 10 }))).maximum, 10)
})

test('live history requires generated actions on each metric and point', () => {
  for (const metric of [
    { ...SPEND_METRIC, actions: [] },
    { ...SPEND_METRIC, history: { ...SPEND_METRIC.history, points: [{ ...SPEND_METRIC.history.points[0], actions: [] }] } },
  ]) {
    assert.throws(() => parseCustomFeedWidgetSubmittedResult({ groups: [{ title: 'Spend', columns: 1, metrics: [metric] }] }, result.updatedAt, 'metrics'), /exactly two suggested actions/)
  }
})

test('agent submission schema exposes both metric forms and bar policies', () => {
  const tool = buildCustomWidgetExecutionDynamicTools('metrics')[0]
  const metricSchema = tool.inputSchema.properties.result.properties.groups.items.properties.metrics.items
  assert.equal(metricSchema.anyOf.length, 2)
  assert.ok(metricSchema.anyOf.some((item) => item.required.includes('value')))
  const history = metricSchema.anyOf.find((item) => item.required.includes('history'))
  assert.equal(history.properties.history.properties.points.maxItems, 31)
  assert.match(JSON.stringify(history.properties.presentation), /highest/)
  assert.match(JSON.stringify(history.properties.presentation), /clicked/)
  const prompt = buildCustomFeedWidgetRefreshPrompt(config.instructions, 'metrics', [connection])
  assert.match(prompt, /Never fill missing dates with zero/)
  assert.match(prompt, /without the scalar value or detail/)
})

test('SQLite validation and local storage preserve old and new metrics', () => {
  for (const savedResult of [result, { ...result, groups: [{ title: 'Old numbers', columns: 2, metrics: [scalar] }] }, CLOUD_SPEND, WEBSITE_ACTIVITY, { display: 'numbers-grid', updatedAt: result.updatedAt, values: Array(6).fill(scalar) }]) {
    const instance = { boardId: 'board-default', minimized: false, position: { x: 28, y: 118 }, config: { ...config, display: savedResult.display, layout: savedResult.display === 'metrics' ? 'metrics-grid' : savedResult.display }, result: savedResult, refreshState: createCustomWidgetRefreshState(savedResult.updatedAt) }
    assert.deepEqual(CustomFeedWidgetInstanceSchema.parse(instance), instance)
    const storage = { getItem: (key) => key.includes(':v7:') ? JSON.stringify([instance]) : null, setItem: () => assert.fail('Current widget should not be rewritten') }
    assert.deepEqual(loadTalkCustomFeedWidgets(storage, '/tmp/metrics-history'), [instance])
  }
})

test('selected metric points retain group, measurement, and date through questions and tasks', () => {
  assert.equal(isCustomWidgetSelectionPresent(result, selection), true)
  for (const invalid of [{ ...selection, metricIndex: 0 }, { ...selection, groupIndex: 4 }, { ...selection, pointIndex: 31 }]) {
    assert.equal(isCustomWidgetSelectionPresent(result, invalid), false)
  }
  const other = { ...selection, metricIndex: 1 }
  assert.notEqual(getCustomWidgetSelectionKey(other), getCustomWidgetSelectionKey(selection))
  const input = { widgetName: config.name, instructions: config.instructions, connections: [connection], result, selections: [selection, other], history: [], question: 'Compare these dates' }
  assert.equal(CustomWidgetQuestionInputSchema.safeParse(input).success, true)
  assert.equal(CustomWidgetQuestionInputSchema.safeParse({ ...input, selections: [selection, selection] }).success, false)
  assert.equal(CustomWidgetQuestionInputSchema.safeParse({ ...input, selections: [{ ...selection, pointIndex: -1 }] }).success, false)
  const prompt = buildCustomWidgetQuestionPrompt({ ...input, name: config.name })
  assert.match(prompt, /"metricLabel":"Spend before credits"/)
  assert.match(prompt, /"date":"2026-09-03","value":11.34/)
  const promotion = buildCustomWidgetTaskPromotion({ promotion: { widgetId: config.id, widgetName: config.name, instructions: config.instructions, connections: [connection], result, selections: [selection], history: [{ question: 'Explain this day', answer: 'Higher service usage.' }] }, appId: null, x: 0, y: 0, createdAtMs: Date.now(), createId: () => crypto.randomUUID() })
  assert.equal(TalkTaskContextSchema.safeParse(promotion.runs[0].taskContext).success, true)
  assert.deepEqual(promotion.runs[0].taskContext.customWidget.selections, [selection])
})

test('paired charts have room on the board and dragging accounts for width', () => {
  assert.equal(getTalkCustomFeedWidgetWidth(WEBSITE_ACTIVITY), 680)
  assert.equal(getTalkCustomFeedWidgetWidth(CLOUD_SPEND), 340)
  assert.deepEqual(clampTalkCustomFeedWidgetPosition({ x: 900, y: 700 }, 1000, 800, 500, 680), { x: 292, y: 272 })
})


for (const savedVersion of [28, 30, 31]) {
  test(`history and point actions survive schema ${savedVersion} upgrade, refresh, and restart`, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'metric-history-store-'))
    let store = createTalkModeStateStore(dir)
    const workspace = '/tmp/metric-history-workspace'
    const instance = { boardId: 'board-default', minimized: false, position: { x: 28, y: 118 }, config, result, refreshState: createCustomWidgetRefreshState(result.updatedAt) }
    try {
      store.saveCustomWidgets(workspace, [instance])
      store.close()
      const previous = new Database(path.join(dir, TALK_MODE_STATE_DB_FILE))
      previous.pragma(`user_version = ${savedVersion}`)
      previous.close()
      store = createTalkModeStateStore(dir)
      assert.deepEqual(store.loadCustomWidgets(workspace), { initialized: true, widgets: [instance] })
      const database = new Database(path.join(dir, TALK_MODE_STATE_DB_FILE), { readonly: true })
      assert.equal(database.prepare('SELECT COUNT(*) AS count FROM talk_mode_custom_widget_metric_points').get().count, 14)
      assert.deepEqual(database.pragma('foreign_key_check'), [])
      database.close()
      const oneColumn = { ...instance, config: { ...config, display: 'bar-chart', layout: 'bar-chart' }, result: CLOUD_SPEND }
      store.saveCustomWidgets(workspace, [oneColumn])
      assert.deepEqual(store.loadCustomWidgets(workspace).widgets, [oneColumn])
      store.saveCustomWidgets(workspace, [])
      assert.deepEqual(store.loadCustomWidgets(workspace).widgets, [])
    } finally {
      store.close()
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
}

for (const legacyVersion of [27, 28]) {
  test(`schema ${legacyVersion} migration preserves scalar metrics and supports history afterward`, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'metric-history-migration-'))
    let store = createTalkModeStateStore(dir)
    const workspace = '/tmp/metric-history-migration'
    const instance = { boardId: 'board-default', minimized: false, position: { x: 28, y: 118 }, config,
      refreshState: legacyVersion === 28
        ? { intervalMinutes: 60, nextRefreshAt: '2026-09-08T15:00:00.000Z', pauseReason: 'Keep the previous refresh status' }
        : createCustomWidgetRefreshState(result.updatedAt),
      result: { ...result, groups: [{ title: 'Existing metrics', columns: 2, metrics: [scalar] }] } }
    try {
      store.saveCustomWidgets(workspace, [instance])
      store.close()
      const database = new Database(path.join(dir, TALK_MODE_STATE_DB_FILE))
      const tables = ['talk_mode_custom_widget_metric_values', 'talk_mode_custom_widget_metric_groups', 'talk_mode_custom_widget_actions']
      const savedRows = new Map(tables.map((table) => [table, database.prepare(`SELECT * FROM ${table}`).all()]))
      database.pragma('foreign_keys = OFF')
      database.exec('DROP TABLE talk_mode_custom_widget_metric_points')
      for (const table of tables) database.exec(`DROP TABLE ${table}`)
      database.exec(fs.readFileSync(new URL('./fixtures/custom-metric-schema-v27.sql', import.meta.url), 'utf8'))
      for (const table of tables) {
        const columns = database.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name)
        const insert = database.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
        for (const row of savedRows.get(table)) insert.run(...columns.map((column) => row[column]))
      }
      database.exec('ALTER TABLE talk_mode_custom_widgets DROP COLUMN refresh_interval_minutes; ALTER TABLE talk_mode_custom_widgets DROP COLUMN next_refresh_at; ALTER TABLE talk_mode_custom_widgets DROP COLUMN refresh_pause_reason;')
      if (legacyVersion === 28) {
        // The auto-refresh branch used version 28 before chart history existed.
        database.exec(`
          ALTER TABLE talk_mode_custom_widgets ADD COLUMN next_refresh_at TEXT;
          ALTER TABLE talk_mode_custom_widgets ADD COLUMN refresh_pause_reason TEXT;
          UPDATE talk_mode_custom_widgets SET
            next_refresh_at = '2026-09-08T15:00:00.000Z',
            refresh_pause_reason = 'Keep the previous refresh status';
        `)
      }
      database.pragma(`user_version = ${legacyVersion}`)
      database.close()
      assert.deepEqual(await loadHallwayIntentionsDocument({ userDataPath: dir, workspaceRoot: workspace }), { document: null })
      store = createTalkModeStateStore(dir)
      assert.deepEqual(store.loadCustomWidgets(workspace).widgets, [instance])
      if (legacyVersion === 28) {
        const migrated = new Database(path.join(dir, TALK_MODE_STATE_DB_FILE), { readonly: true })
        assert.deepEqual(migrated.prepare('SELECT next_refresh_at, refresh_pause_reason FROM talk_mode_custom_widgets').get(), {
          next_refresh_at: '2026-09-08T15:00:00.000Z',
          refresh_pause_reason: 'Keep the previous refresh status',
        })
        migrated.close()
      }
      const historyInstance = { ...instance, result }
      store.saveCustomWidgets(workspace, [historyInstance])
      assert.deepEqual(store.loadCustomWidgets(workspace).widgets, [historyInstance])
      const migrated = new Database(path.join(dir, TALK_MODE_STATE_DB_FILE), { readonly: true })
      assert.equal(migrated.pragma('user_version', { simple: true }), TALK_MODE_STATE_SCHEMA_VERSION)
      assert.deepEqual(migrated.pragma('foreign_key_check'), [])
      migrated.close()
    } finally {
      store.close()
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
}
