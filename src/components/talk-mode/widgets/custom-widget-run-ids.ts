export function beginCustomWidgetRun(
  activeRunIds: Map<string, string>,
  widgetId: string,
  runId: string,
) {
  const previousRunId = activeRunIds.get(widgetId) ?? null
  activeRunIds.set(widgetId, runId)
  return previousRunId
}

export function isCurrentCustomWidgetRun(
  activeRunIds: Map<string, string>,
  widgetId: string,
  runId: string,
) {
  return activeRunIds.get(widgetId) === runId
}

export function finishCustomWidgetRun(
  activeRunIds: Map<string, string>,
  widgetId: string,
  runId: string,
) {
  if (!isCurrentCustomWidgetRun(activeRunIds, widgetId, runId)) {
    return false
  }
  activeRunIds.delete(widgetId)
  return true
}

export function cancelCustomWidgetRun(
  activeRunIds: Map<string, string>,
  widgetId: string,
) {
  const runId = activeRunIds.get(widgetId) ?? null
  activeRunIds.delete(widgetId)
  return runId
}
