export type CustomWidgetLayoutOption = {
  id: CustomWidgetLayout
  label: string
}

const CUSTOM_WIDGET_LAYOUTS_BY_DISPLAY: Record<
  CustomWidgetDisplay,
  CustomWidgetLayoutOption[]
> = {
  feed: [{ id: 'feed-list', label: 'Feed' }],
  numbers: [{ id: 'numbers-highlight', label: 'Numbers' }],
  metrics: [{ id: 'metrics-grid', label: 'Metrics (legacy)' }],
  'numbers-grid': [{ id: 'numbers-grid', label: 'Numbers grid' }],
  'bar-chart': [{ id: 'bar-chart', label: 'Bar chart' }],
  'line-charts': [{ id: 'line-charts', label: 'Line charts' }],
  calendar: [
    { id: 'calendar-agenda', label: 'Agenda' },
    { id: 'calendar-itinerary', label: 'Itinerary' },
    { id: 'calendar-days', label: 'Day sections' },
  ],
}

const DEFAULT_CUSTOM_WIDGET_LAYOUT_BY_DISPLAY: Record<
  CustomWidgetDisplay,
  CustomWidgetLayout
> = {
  feed: 'feed-list',
  numbers: 'numbers-highlight',
  metrics: 'metrics-grid',
  'numbers-grid': 'numbers-grid',
  'bar-chart': 'bar-chart',
  'line-charts': 'line-charts',
  calendar: 'calendar-agenda',
}

export function getCustomWidgetLayoutOptions(display: CustomWidgetDisplay) {
  return CUSTOM_WIDGET_LAYOUTS_BY_DISPLAY[display]
}

export function getDefaultCustomWidgetLayout(display: CustomWidgetDisplay) {
  return DEFAULT_CUSTOM_WIDGET_LAYOUT_BY_DISPLAY[display]
}

export function isCustomWidgetLayoutForDisplay(
  display: CustomWidgetDisplay,
  layout: unknown,
): layout is CustomWidgetLayout {
  return getCustomWidgetLayoutOptions(display).some(
    (option) => option.id === layout,
  )
}
