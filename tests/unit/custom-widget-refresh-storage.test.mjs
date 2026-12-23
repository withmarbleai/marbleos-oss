import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import Database from 'better-sqlite3'
import { CustomFeedWidgetInstanceSchema } from '../../electron/custom-feed-widget.mjs'
import { createTalkModeStateStore, TALK_MODE_STATE_DB_FILE } from '../../electron/talk-mode-state-store.mjs'
import { createCustomWidgetRefreshState } from '../../shared/custom-widget-refresh.js'

function widget() {
  return {
    boardId: 'board-default',
    minimized: false,
    config: { id: 'test', templateId: null, name: 'Test', instructions: 'Read test data.', connectionIds: ['test'], display: 'numbers', layout: 'numbers-highlight' },
    position: { x: 10, y: 100 },
    result: { display: 'numbers', updatedAt: '2026-09-07T12:00:00.000Z', groups: [{ title: null, values: [{ label: 'Count', value: '42', actions: [] }] }] },
  }
}

for (const version of [27, 29, 30, 31]) {
test(`schema ${version} migration derives deadlines from saved results and preserves data`, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'widget-refresh-migration-'))
  let store = createTalkModeStateStore(directory)
  try {
    store.saveCustomWidgets('/workspace', [widget(), { ...widget(), config: { ...widget().config, id: 'empty' }, result: null }])
    store.close()
    const database = new Database(path.join(directory, TALK_MODE_STATE_DB_FILE))
    database.exec(`ALTER TABLE talk_mode_custom_widgets DROP COLUMN refresh_interval_minutes; ALTER TABLE talk_mode_custom_widgets DROP COLUMN next_refresh_at; ALTER TABLE talk_mode_custom_widgets DROP COLUMN refresh_pause_reason; PRAGMA user_version = ${version};`)
    database.close()
    store = createTalkModeStateStore(directory)
    const loaded = store.loadCustomWidgets('/workspace').widgets
    assert.deepEqual(loaded[0], { ...widget(), refreshState: { intervalMinutes: 60, nextRefreshAt: '2026-09-07T13:00:00.000Z', pauseReason: null } })
    assert.deepEqual(loaded[1].refreshState, { intervalMinutes: 60, nextRefreshAt: null, pauseReason: null })
  } finally {
    store.close()
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

}

test('pause and explanation survive reopen, ordinary saves, and another widget refreshing', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'widget-refresh-pause-'))
  let store = createTalkModeStateStore(directory)
  try {
    const paused = {
      ...widget(),
      refreshState: { intervalMinutes: 15, nextRefreshAt: '2026-09-07T13:00:00.000Z', pauseReason: 'Reconnect the account.' },
    }
    store.saveCustomWidgets('/workspace', [paused])
    store.close()
    store = createTalkModeStateStore(directory)
    assert.deepEqual(store.loadCustomWidgets('/workspace').widgets, [paused])
    assert.deepEqual(store.loadCustomWidgets('/other-workspace'), { initialized: false, widgets: [] })
    const moved = { ...paused, position: { x: 300, y: 200 }, minimized: true }
    const other = CustomFeedWidgetInstanceSchema.parse({ ...widget(), config: { ...widget().config, id: 'other' } })
    store.saveCustomWidgets('/workspace', [moved, other])
    assert.deepEqual(store.loadCustomWidgets('/workspace').widgets[0], moved)
    const refreshed = { ...moved, result: { ...moved.result, updatedAt: '2026-09-07T20:00:00.000Z' }, refreshState: createCustomWidgetRefreshState('2026-09-07T20:00:00.000Z', moved.refreshState.intervalMinutes) }
    store.saveCustomWidgets('/workspace', [refreshed, other])
    store.close()
    store = createTalkModeStateStore(directory)
    assert.deepEqual(store.loadCustomWidgets('/workspace').widgets[0], refreshed)
  } finally {
    store.close()
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('old auto-refresh data keeps its deadline and pause when schema 32 adds the interval', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'widget-refresh-restore-'))
  let store = createTalkModeStateStore(directory)
  const saved = { ...widget(), refreshState: {
    intervalMinutes: 60,
    nextRefreshAt: '2026-09-09T13:00:00.000Z',
    pauseReason: 'Reconnect the account.',
  } }
  try {
    store.saveCustomWidgets('/workspace', [saved])
    store.close()
    const database = new Database(path.join(directory, TALK_MODE_STATE_DB_FILE))
    database.exec('ALTER TABLE talk_mode_custom_widgets DROP COLUMN refresh_interval_minutes; PRAGMA user_version = 31;')
    database.close()
    store = createTalkModeStateStore(directory)
    assert.deepEqual(store.loadCustomWidgets('/workspace').widgets, [saved])
  } finally {
    store.close()
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('IPC imports default older refresh state to hourly and reject invalid intervals', () => {
  const oldState = { nextRefreshAt: null, pauseReason: null }
  assert.equal(CustomFeedWidgetInstanceSchema.parse({ ...widget(), refreshState: oldState }).refreshState.intervalMinutes, 60)
  for (const intervalMinutes of [0, -1, 0.5, 2, 1441, '60']) {
    assert.equal(CustomFeedWidgetInstanceSchema.safeParse({
      ...widget(), refreshState: { ...oldState, intervalMinutes },
    }).success, false)
  }
})
