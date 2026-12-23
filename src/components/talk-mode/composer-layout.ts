export const TALK_COMPOSER_TEXTAREA_MIN_HEIGHT_PX = 28
export const TALK_COMPOSER_TEXTAREA_MAX_HEIGHT_PX = 132
export const TALK_COMPOSER_MULTILINE_HEIGHT_THRESHOLD_PX = 36

export function getTalkComposerTextareaHeight({
  value,
  scrollHeight,
}: {
  value: string
  scrollHeight: number
}) {
  if (!value.trim()) {
    return TALK_COMPOSER_TEXTAREA_MIN_HEIGHT_PX
  }

  const measuredHeight = Number.isFinite(scrollHeight)
    ? scrollHeight
    : TALK_COMPOSER_TEXTAREA_MIN_HEIGHT_PX

  return Math.min(
    Math.max(measuredHeight, TALK_COMPOSER_TEXTAREA_MIN_HEIGHT_PX),
    TALK_COMPOSER_TEXTAREA_MAX_HEIGHT_PX,
  )
}

export function hasTalkComposerMultipleVisualRows(heightPx: number) {
  return heightPx > TALK_COMPOSER_MULTILINE_HEIGHT_THRESHOLD_PX
}
