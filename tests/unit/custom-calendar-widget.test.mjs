import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createTestViteServer } from './vite-server.mjs'

const server = await createTestViteServer()
const {
  formatCalendarDayHeading,
  formatCalendarDayRailLabel,
  groupCalendarEventsByDay,
  shouldShowCalendarDayHeadings,
} = await server.ssrLoadModule(
  '/src/components/talk-mode/widgets/custom-calendar-widget-model.ts',
)

const NOW = new Date(2026, 8, 1, 12)

function createEvent(startsAt, title = startsAt) {
  return {
    title,
    startsAt,
    endsAt: null,
    allDay: true,
    location: null,
    description: null,
    url: null,
    actions: [],
  }
}

test('Calendar day headings stay hidden for a today-only result', () => {
  const events = [createEvent('2026-09-01', 'First'), createEvent('2026-09-01', 'Second')]

  assert.equal(shouldShowCalendarDayHeadings(events, NOW), false)
})

test('Calendar day headings appear for future and multi-day results', () => {
  const tomorrow = createEvent('2026-09-02')

  assert.equal(shouldShowCalendarDayHeadings([tomorrow], NOW), true)
  assert.equal(
    shouldShowCalendarDayHeadings(
      [createEvent('2026-09-01'), tomorrow],
      NOW,
    ),
    true,
  )
  assert.equal(formatCalendarDayHeading(tomorrow, NOW), 'Tomorrow')
})

test('Calendar day rails keep the date number separate from their label', () => {
  const laterEvent = createEvent('2026-09-03')

  assert.match(formatCalendarDayHeading(laterEvent, NOW), /3/)
  assert.doesNotMatch(formatCalendarDayRailLabel(laterEvent, NOW), /3/)
})

test('Calendar events form ordered day groups without losing result indices', () => {
  const groups = groupCalendarEventsByDay([
    { event: createEvent('2026-09-01', 'First'), eventIndex: 0 },
    { event: createEvent('2026-09-01', 'Second'), eventIndex: 1 },
    { event: createEvent('2026-09-02', 'Third'), eventIndex: 2 },
  ])

  assert.equal(groups.length, 2)
  assert.deepEqual(
    groups.map((group) => group.events.map((event) => event.eventIndex)),
    [[0, 1], [2]],
  )
})
