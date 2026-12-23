import assert from 'node:assert/strict'
import { test } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { CUSTOM_METRIC_FORMAT_SCHEMAS, getCustomWidgetMetricGroups } from '../../shared/custom-widget-metrics.js'
import { CustomFeedWidgetInstanceSchema, CustomWidgetQuestionInputSchema, parseCustomFeedWidgetSubmittedResult, parseCustomWidgetRecommendationSubmission } from '../../electron/custom-feed-widget.mjs'
import { buildCustomWidgetExecutionDynamicTools, buildCustomWidgetBuilderDynamicTools, buildCustomWidgetQuestionPrompt } from '../../electron/prompts/custom-feed-widget-prompts.mjs'
import { createTalkModeStateStore, TALK_MODE_STATE_DB_FILE } from '../../electron/talk-mode-state-store.mjs'

const updatedAt = '2026-09-09T00:00:00.000Z'
const actions = ['Explain this value', 'Compare previous period']
const value = { label: 'Signups', value: '42', detail: null, actions }
const series = { label: 'Pageviews', periodLabel: 'Sep 7 - 8, 2026', currency: null, actions, points: [{ date: '2026-09-07', value: 10, actions }, { date: '2026-09-08', value: 20, actions }] }
const payloads = { 'numbers-grid': { values: Array.from({ length: 8 }, (_, i) => ({ ...value, label: `Measure ${i}` })) }, 'bar-chart': { series }, 'line-charts': { series: [series, { ...series, label: 'Downloads' }] } }
const connection = { id: 'source', name: 'Source', mcpServerName: 'source' }
const context = { catalogTemplates: [], connectedConnections: [connection] }

function instance(display, payload = payloads[display]) {
  return { boardId: 'board-default', minimized: false, position: { x: 28, y: 118 }, config: { id: display, templateId: null, name: display, instructions: 'Show requested measurements.', connectionIds: ['source'], display, layout: display }, result: { display, updatedAt, ...payload } }
}

for (const [display, payload] of Object.entries(payloads)) {
  test(`${display} submits, recommends, and selects its own data shape`, () => {
    const expected = { display, updatedAt, ...payload }
    assert.deepEqual(parseCustomFeedWidgetSubmittedResult(payload, updatedAt, display), expected)
    assert.deepEqual(CustomFeedWidgetInstanceSchema.parse(instance(display)).result, expected)
    const sample = JSON.parse(JSON.stringify(payload), (key, value) => key === 'actions' ? [] : value)
    const response = { recommendations: [{ kind: 'custom', id: display, name: display, description: 'Requested measurements.', instructions: 'Show requested measurements.', display, sources: [{ kind: 'connection', connectionId: 'source' }], sampleResult: { display, ...sample } }] }
    assert.deepEqual(parseCustomWidgetRecommendationSubmission(response, context, updatedAt).recommendations[0].sampleResult, { display, updatedAt, ...sample })
    const selection = display === 'numbers-grid' ? { kind: 'metric-value', groupIndex: 0, metricIndex: 7 } : { kind: 'metric-point', groupIndex: 0, metricIndex: display === 'line-charts' ? 1 : 0, pointIndex: 1 }
    const input = { widgetName: display, instructions: 'Show measurements.', connections: [connection], result: expected, selections: [selection], history: [], question: 'Explain this value' }
    assert.equal(CustomWidgetQuestionInputSchema.safeParse(input).success, true)
    assert.match(buildCustomWidgetQuestionPrompt({ ...input, name: display }), display === 'numbers-grid' ? /Measure 7/ : /2026-09-08/)
    for (const other of Object.values(payloads).filter(candidate => candidate !== payload)) {
      assert.equal(CUSTOM_METRIC_FORMAT_SCHEMAS[display].safeParse(other).success, false)
    }
    const schema = buildCustomWidgetExecutionDynamicTools(display)[0].inputSchema.properties.result
    assert.doesNotMatch(JSON.stringify(schema), /"(columns|presentation|chart|groups|comparison|aggregation)"/)
    assert.equal(schema.additionalProperties, false)
    const actionSchema = display === 'numbers-grid' ? schema.properties.values.items.properties.actions : display === 'bar-chart' ? schema.properties.series.properties.actions : schema.properties.series.items.properties.actions
    assert.equal(actionSchema.minItems, 2)
    assert.equal(actionSchema.maxItems, 2)
  })
}

test('format schemas cannot express mixed content or model-controlled arrangement', () => {
  assert.equal(CUSTOM_METRIC_FORMAT_SCHEMAS['numbers-grid'].safeParse({ values: [value, series] }).success, false)
  assert.equal(CUSTOM_METRIC_FORMAT_SCHEMAS['bar-chart'].safeParse({ series: [series, series] }).success, false)
  assert.equal(CUSTOM_METRIC_FORMAT_SCHEMAS['line-charts'].safeParse({ series: [series, value] }).success, false)
  for (const patch of [{ chart: 'bar' }, { columns: 3 }, { presentation: { chart: 'bar' } }]) {
    assert.equal(CUSTOM_METRIC_FORMAT_SCHEMAS['line-charts'].safeParse({ series: [{ ...series, ...patch }] }).success, false)
  }
  for (const count of [4, 6]) {
    assert.equal(getCustomWidgetMetricGroups({ display: 'numbers-grid', updatedAt, values: Array(count).fill(value) })[0].columns, 2)
  }
  const tools = buildCustomWidgetBuilderDynamicTools()
  const replacement = tools.find(tool => tool.name === 'replace_active_widget').inputSchema.properties.widget.properties
  assert.ok(!replacement.display.enum.includes('metrics'))
  const plan = tools.find(tool => tool.name === 'run_active_widget_preview').inputSchema.properties.fields.items
  assert.deepEqual(Object.keys(plan.properties), ['label'])
})

test('live results still validate dates and require actions', () => {
  for (const points of [[series.points[0], series.points[0]], [...series.points].reverse(), [{ ...series.points[0], date: '2026-02-30' }], [{ ...series.points[0], value: -1 }]]) {
    assert.throws(() => parseCustomFeedWidgetSubmittedResult({ series: { ...series, points } }, updatedAt, 'bar-chart'))
  }
  assert.throws(() => parseCustomFeedWidgetSubmittedResult({ values: [{ ...value, actions: [] }] }, updatedAt, 'numbers-grid'), /exactly two suggested actions/)
  assert.throws(() => parseCustomFeedWidgetSubmittedResult({ series: { ...series, points: [{ ...series.points[0], actions: [] }] } }, updatedAt, 'bar-chart'), /exactly two suggested actions/)
})

test('schema 30 migration preserves legacy rows and new formats survive restart', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'widget-formats-'))
  const workspace = '/tmp/widget-formats'
  let store = createTalkModeStateStore(dir)
  const legacy = instance('numbers-grid')
  legacy.config = { ...legacy.config, id: 'legacy', display: 'metrics', layout: 'metrics-grid' }
  legacy.result = { display: 'metrics', updatedAt, groups: [{ columns: 2, metrics: [value, ...getCustomWidgetMetricGroups({ display: 'bar-chart', updatedAt, series })[0].metrics] }] }
  try {
    store.saveCustomWidgets(workspace, [legacy])
    store.close()
    const db = new Database(path.join(dir, TALK_MODE_STATE_DB_FILE))
    // Recreate the old parent table constraints while retaining every dependent row.
    db.pragma('foreign_keys = OFF')
    const sql = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'talk_mode_custom_widgets'").get().sql
    const oldSql = sql.replace("'numbers-grid', 'bar-chart', 'line-charts', ", '').replace("'numbers-grid', 'bar-chart', 'line-charts', ", '').replace('CREATE TABLE talk_mode_custom_widgets', 'CREATE TABLE old_widgets')
    db.exec(oldSql)
    db.exec('INSERT INTO old_widgets SELECT * FROM talk_mode_custom_widgets; DROP TABLE talk_mode_custom_widgets; ALTER TABLE old_widgets RENAME TO talk_mode_custom_widgets;')
    db.pragma('user_version = 30')
    db.close()
    store = createTalkModeStateStore(dir)
    const refreshState = { intervalMinutes: 60, nextRefreshAt: '2026-09-09T01:00:00.000Z', pauseReason: null }
    assert.deepEqual(store.loadCustomWidgets(workspace).widgets, [{ ...legacy, refreshState }])
    const widgets = [legacy, ...Object.keys(payloads).map(display => instance(display))]
    store.saveCustomWidgets(workspace, widgets)
    store.close()
    store = createTalkModeStateStore(dir)
    assert.deepEqual(store.loadCustomWidgets(workspace).widgets, widgets.map(widget => ({ ...widget, refreshState })))
    const read = new Database(path.join(dir, TALK_MODE_STATE_DB_FILE), { readonly: true })
    assert.deepEqual(read.pragma('foreign_key_check'), [])
    read.close()
  } finally {
    store.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('new recommendations cannot choose the legacy Metrics contract', () => {
  const sampleResult = { display: 'metrics', groups: [{ columns: 2, metrics: [{ ...value, actions: [] }] }] }
  const response = { recommendations: [{ kind: 'custom', id: 'legacy', name: 'Legacy', description: 'Measurements.', instructions: 'Show values.', display: 'metrics', sources: [{ kind: 'connection', connectionId: 'source' }], sampleResult }] }
  assert.throws(() => parseCustomWidgetRecommendationSubmission(response, context, updatedAt))
})
