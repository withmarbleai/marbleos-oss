export type IndexedCalendarEvent = {
  event: CustomCalendarEvent
  eventIndex: number
}

export function getCalendarEventDate(event: CustomCalendarEvent) {
  if (event.allDay && /^\d{4}-\d{2}-\d{2}$/.test(event.startsAt)) {
    const [year, month, day] = event.startsAt.split('-').map(Number)
    return new Date(year, month - 1, day)
  }
  return new Date(event.startsAt)
}

export function formatCalendarEventTime(event: CustomCalendarEvent) {
  if (event.allDay) {
    return 'All day'
  }

  const startsAt = getCalendarEventDate(event)
  if (!Number.isFinite(startsAt.getTime())) {
    return ''
  }
  const timeFormatter = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
  const startLabel = timeFormatter.format(startsAt)
  if (!event.endsAt) {
    return startLabel
  }
  const endsAt = new Date(event.endsAt)
  return Number.isFinite(endsAt.getTime())
    ? `${startLabel} - ${timeFormatter.format(endsAt)}`
    : startLabel
}

export function getCalendarEventDayKey(event: CustomCalendarEvent) {
  const date = getCalendarEventDate(event)
  if (!Number.isFinite(date.getTime())) {
    return event.startsAt
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function getCalendarEventDayDifference(
  event: CustomCalendarEvent,
  now: Date,
) {
  const date = getCalendarEventDate(event)
  if (!Number.isFinite(date.getTime())) {
    return null
  }
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const eventDay = new Date(date)
  eventDay.setHours(0, 0, 0, 0)
  return Math.round(
    (eventDay.getTime() - today.getTime()) / 86_400_000,
  )
}

export function formatCalendarDayHeading(
  event: CustomCalendarEvent,
  now = new Date(),
) {
  const date = getCalendarEventDate(event)
  const dayDifference = getCalendarEventDayDifference(event, now)
  if (dayDifference === null) {
    return ''
  }
  if (dayDifference === 0) {
    return 'Today'
  }
  if (dayDifference === 1) {
    return 'Tomorrow'
  }
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

export function formatCalendarDayRailLabel(
  event: CustomCalendarEvent,
  now = new Date(),
) {
  const date = getCalendarEventDate(event)
  const dayDifference = getCalendarEventDayDifference(event, now)
  if (dayDifference === null) {
    return ''
  }
  if (dayDifference === 0) {
    return 'Today'
  }
  if (dayDifference === 1) {
    return 'Tomorrow'
  }
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
  }).format(date)
}

export function shouldShowCalendarDayHeadings(
  events: CustomCalendarEvent[],
  now = new Date(),
) {
  if (events.length === 0) {
    return false
  }

  const dayKeys = new Set(events.map(getCalendarEventDayKey))
  return (
    dayKeys.size > 1 || getCalendarEventDayDifference(events[0], now) !== 0
  )
}

export function groupCalendarEventsByDay(events: IndexedCalendarEvent[]) {
  const groups: Array<{
    dayKey: string
    events: IndexedCalendarEvent[]
  }> = []

  for (const indexedEvent of events) {
    const dayKey = getCalendarEventDayKey(indexedEvent.event)
    const currentGroup = groups.at(-1)
    if (currentGroup?.dayKey === dayKey) {
      currentGroup.events.push(indexedEvent)
    } else {
      groups.push({ dayKey, events: [indexedEvent] })
    }
  }

  return groups
}
