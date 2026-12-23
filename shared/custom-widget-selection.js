import { getCustomWidgetMetricGroups, isMetricWidgetDisplay } from './custom-widget-metrics.js'
export function getCustomWidgetSelectionKey(selection) {
  if (selection.kind === 'feed-item') return `${selection.kind}:${selection.itemIndex}`
  if (selection.kind === 'numbers-value') return `${selection.kind}:${selection.groupIndex}:${selection.valueIndex}`
  if (selection.kind === 'calendar-event') return `${selection.kind}:${selection.eventIndex}`
  const metricKey = `${selection.kind}:${selection.groupIndex}:${selection.metricIndex}`
  return selection.kind === 'metric-point' ? `${metricKey}:${selection.pointIndex}` : metricKey
}

export function isCustomWidgetSelectionPresent(result, selection) {
  if (selection.kind === 'feed-item') return result.display === 'feed' && Boolean(result.items[selection.itemIndex])
  if (selection.kind === 'numbers-value') return result.display === 'numbers' && Boolean(result.groups[selection.groupIndex]?.values[selection.valueIndex])
  if (selection.kind === 'calendar-event') return result.display === 'calendar' && Boolean(result.events[selection.eventIndex])
  if (!isMetricWidgetDisplay(result.display)) return false
  const metric = getCustomWidgetMetricGroups(result)[selection.groupIndex]?.metrics[selection.metricIndex]
  if (selection.kind === 'metric-value') return Boolean(metric)
  return selection.kind === 'metric-point' && Boolean(metric && 'history' in metric && metric.history.points[selection.pointIndex])
}
