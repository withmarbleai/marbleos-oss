export type CustomWidgetRefreshState = {
  intervalMinutes: number
  nextRefreshAt: string | null
  pauseReason: string | null
}

export const DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES: number
export const CUSTOM_WIDGET_REFRESH_INTERVAL_OPTIONS: ReadonlyArray<{ minutes: number; label: string }>
export function isCustomWidgetRefreshInterval(intervalMinutes: unknown): boolean
export function createCustomWidgetRefreshState(
  completedAt?: string | null,
  intervalMinutes?: number,
): CustomWidgetRefreshState
export function changeCustomWidgetRefreshInterval(
  state: CustomWidgetRefreshState,
  intervalMinutes: number,
  changedAt: string,
): CustomWidgetRefreshState
