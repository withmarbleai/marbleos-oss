export const DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES = 60
export const CUSTOM_WIDGET_REFRESH_INTERVAL_OPTIONS = [
  { minutes: 1, label: 'Every minute' },
  { minutes: 5, label: 'Every 5 minutes' },
  { minutes: 15, label: 'Every 15 minutes' },
  { minutes: 30, label: 'Every 30 minutes' },
  { minutes: 60, label: 'Every hour' },
  { minutes: 180, label: 'Every 3 hours' },
  { minutes: 360, label: 'Every 6 hours' },
  { minutes: 720, label: 'Every 12 hours' },
  { minutes: 1440, label: 'Every day' },
]

export function isCustomWidgetRefreshInterval(intervalMinutes) {
  return CUSTOM_WIDGET_REFRESH_INTERVAL_OPTIONS.some((option) => option.minutes === intervalMinutes)
}

// A non-null pause reason is the pause flag and its user-visible explanation.
export function createCustomWidgetRefreshState(
  completedAt = null,
  intervalMinutes = DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES,
) {
  if (!isCustomWidgetRefreshInterval(intervalMinutes)) {
    throw new Error('Choose a supported widget refresh interval.')
  }
  return {
    intervalMinutes,
    nextRefreshAt: completedAt === null
      ? null
      : new Date(Date.parse(completedAt) + intervalMinutes * 60_000).toISOString(),
    pauseReason: null,
  }
}

export function changeCustomWidgetRefreshInterval(state, intervalMinutes, changedAt) {
  return {
    ...createCustomWidgetRefreshState(changedAt, intervalMinutes),
    pauseReason: state.pauseReason,
  }
}
