export const WORKFLOW_INPUT_TEXTAREA_MIN_HEIGHT_PX = 28
export const WORKFLOW_INPUT_TEXTAREA_MAX_HEIGHT_PX = 140

export function getWorkflowInputTextareaHeight({
  value,
  scrollHeight,
}: {
  value: string
  scrollHeight: number
}) {
  if (!value.trim()) {
    return WORKFLOW_INPUT_TEXTAREA_MIN_HEIGHT_PX
  }

  const measuredHeight = Number.isFinite(scrollHeight)
    ? scrollHeight
    : WORKFLOW_INPUT_TEXTAREA_MIN_HEIGHT_PX

  return Math.min(
    Math.max(measuredHeight, WORKFLOW_INPUT_TEXTAREA_MIN_HEIGHT_PX),
    WORKFLOW_INPUT_TEXTAREA_MAX_HEIGHT_PX,
  )
}
