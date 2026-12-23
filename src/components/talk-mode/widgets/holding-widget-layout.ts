export const TALK_HOLDING_WIDGET_WIDTH_PX = 240
export const TALK_HOLDING_WIDGET_INSET_PX = 28
export const TALK_HOLDING_WIDGET_INITIAL_TOP_PX = 118

const TALK_HOLDING_WIDGET_HEADER_HEIGHT_PX = 44
const TALK_HOLDING_WIDGET_ROW_HEIGHT_PX = 78
const TALK_HOLDING_WIDGET_ROW_GAP_PX = 4
const TALK_HOLDING_WIDGET_LIST_VERTICAL_PADDING_PX = 24
export const TALK_HOLDING_WIDGET_COLLAPSED_COUNT = 3

export function getTalkHoldingWidgetHeight(
  intentionCount: number,
  expanded: boolean,
) {
  const rowCount = Math.max(
    1,
    expanded
      ? intentionCount
      : Math.min(intentionCount, TALK_HOLDING_WIDGET_COLLAPSED_COUNT),
  )

  return (
    TALK_HOLDING_WIDGET_HEADER_HEIGHT_PX +
    TALK_HOLDING_WIDGET_LIST_VERTICAL_PADDING_PX +
    rowCount * TALK_HOLDING_WIDGET_ROW_HEIGHT_PX +
    Math.max(0, rowCount - 1) * TALK_HOLDING_WIDGET_ROW_GAP_PX
  )
}
