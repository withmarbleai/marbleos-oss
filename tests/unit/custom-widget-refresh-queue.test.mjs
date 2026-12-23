import assert from 'node:assert/strict'
import test from 'node:test'
import { createCustomWidgetRefreshQueue } from '../../src/components/talk-mode/widgets/custom-widget-refresh-queue.ts'
import {
  DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES,
  CUSTOM_WIDGET_REFRESH_INTERVAL_OPTIONS,
  changeCustomWidgetRefreshInterval,
  createCustomWidgetRefreshState,
} from '../../shared/custom-widget-refresh.js'

const CUSTOM_WIDGET_REFRESH_INTERVAL_MS = DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES * 60_000

const flush = () => new Promise((resolve) => setImmediate(resolve))

test('overdue widgets run once, oldest first, without overlapping or catching up missed hours', async () => {
  let now = 10 * CUSTOM_WIDGET_REFRESH_INTERVAL_MS
  const widgets = [{ id: 'newer', dueAt: 200 }, { id: 'oldest', dueAt: 100 }]
  const starts = []
  const completions = []
  const timers = new Map()
  const queue = createCustomWidgetRefreshQueue({
    now: () => now,
    setTimer: (callback, delay) => {
      const timer = { callback, delay }
      timers.set(timer, timer)
      return timer
    },
    clearTimer: (timer) => timers.delete(timer),
  })
  const options = {
    getCandidates: () => widgets,
    run: async (id) => {
      starts.push(id)
      const widget = widgets.find((item) => item.id === id)
      widget.dueAt = now + CUSTOM_WIDGET_REFRESH_INTERVAL_MS
      await new Promise((resolve) => completions.push(resolve))
      widget.dueAt = now + CUSTOM_WIDGET_REFRESH_INTERVAL_MS
    },
  }
  queue.update(options)
  queue.update(options)
  queue.wake()
  assert.deepEqual(starts, ['oldest'])
  now += 30_000
  completions.shift()()
  await flush()
  assert.deepEqual(starts, ['oldest', 'newer'])
  completions.shift()()
  await flush()
  assert.deepEqual(starts, ['oldest', 'newer'])
  assert.equal(timers.size, 1)
  assert.equal([...timers.values()][0].delay, CUSTOM_WIDGET_REFRESH_INTERVAL_MS)
  // Waking after laptop sleep runs just one overdue attempt.
  now += 5 * CUSTOM_WIDGET_REFRESH_INTERVAL_MS
  queue.wake()
  assert.equal(starts.length, 3)
  queue.dispose()
  completions.shift()()
  await flush()
  assert.equal(starts.length, 3)
  assert.equal(timers.size, 0)
})

test('readiness, manual runs, removed widgets, and pauses are rechecked before each start', async () => {
  let ready = false
  const widgets = new Map([
    ['a', { dueAt: 0, paused: false, running: false }],
    ['b', { dueAt: 0, paused: false, running: false }],
    ['c', { dueAt: 0, paused: true, running: false }],
    ['manual', { dueAt: 0, paused: false, running: true }],
  ])
  const starts = []
  let rejectRun
  const queue = createCustomWidgetRefreshQueue()
  queue.update({
    getCandidates: () => ready
      ? [...widgets].filter(([, w]) => !w.paused && !w.running).map(([id, w]) => ({ id, dueAt: w.dueAt }))
      : [],
    run: async (id) => {
      starts.push(id)
      try {
        await new Promise((_, reject) => { rejectRun = reject })
      } catch (error) {
        widgets.get(id).paused = true
        throw error
      }
    },
  })
  assert.deepEqual(starts, [])
  ready = true
  queue.wake()
  assert.deepEqual(starts, ['a'])
  widgets.delete('b')
  rejectRun(new Error('Reconnect the account.'))
  await flush()
  assert.deepEqual(starts, ['a'])
  queue.wake()
  assert.deepEqual(starts, ['a'])
  queue.dispose()
})

test('a successful refresh clears the pause and schedules from completion time', () => {
  const completedAt = '2026-09-07T20:00:00.000Z'
  assert.deepEqual(createCustomWidgetRefreshState(completedAt), {
    intervalMinutes: 60,
    nextRefreshAt: '2026-09-07T21:00:00.000Z',
    pauseReason: null,
  })
  assert.deepEqual(createCustomWidgetRefreshState(), { intervalMinutes: 60, nextRefreshAt: null, pauseReason: null })
})

for (const { minutes } of CUSTOM_WIDGET_REFRESH_INTERVAL_OPTIONS) {
  test(`a ${minutes}-minute interval schedules from the completed run`, () => {
    const completedAt = '2026-09-09T12:00:00.000Z'
    const state = createCustomWidgetRefreshState(completedAt, minutes)
    assert.equal(Date.parse(state.nextRefreshAt) - Date.parse(completedAt), minutes * 60_000)
    assert.equal(state.intervalMinutes, minutes)
    assert.equal(state.pauseReason, null)
  })
}

test('changing an interval replaces the timer without clearing a failure pause', async () => {
  const changedAt = '2026-09-09T12:00:00.000Z'
  let state = createCustomWidgetRefreshState(changedAt)
  let now = Date.parse(changedAt)
  let timer
  const starts = []
  const queue = createCustomWidgetRefreshQueue({
    now: () => now,
    setTimer: (callback, delay) => { timer = { callback, delay }; return timer },
    clearTimer: () => { timer = null },
  })
  const options = {
    getCandidates: () => state.pauseReason ? [] : [{ id: 'test', dueAt: Date.parse(state.nextRefreshAt) }],
    run: async (id) => {
      starts.push(id)
      state = createCustomWidgetRefreshState(new Date(now).toISOString(), state.intervalMinutes)
    },
  }
  queue.update(options)
  assert.equal(timer.delay, 3_600_000)
  state = changeCustomWidgetRefreshInterval(state, 1, changedAt)
  queue.update(options)
  assert.equal(timer.delay, 60_000)
  now += 59_999
  queue.wake()
  assert.deepEqual(starts, [])
  now += 1
  queue.wake()
  await flush()
  assert.deepEqual(starts, ['test'])
  assert.equal(timer.delay, 60_000)
  state = { ...state, pauseReason: 'Reconnect the account.' }
  state = changeCustomWidgetRefreshInterval(state, 1440, new Date(now).toISOString())
  queue.update(options)
  assert.equal(timer, null)
  assert.equal(state.pauseReason, 'Reconnect the account.')
  now += 2 * 86_400_000
  queue.wake()
  assert.deepEqual(starts, ['test'])
  // A successful manual refresh uses the latest interval and resumes the queue.
  state = createCustomWidgetRefreshState(new Date(now).toISOString(), state.intervalMinutes)
  queue.update(options)
  assert.equal(timer.delay, 86_400_000)
  queue.dispose()
})

test('invalid intervals are rejected instead of starting a tight retry loop', () => {
  for (const value of [0, -1, 0.5, 2, 1441, NaN, Infinity, '60', null]) {
    assert.throws(() => createCustomWidgetRefreshState(null, value), /supported widget refresh interval/)
  }
})
