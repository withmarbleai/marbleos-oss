export const TALK_TOOL_WIDGET_WIDTH_PX = 192
export const TALK_TOOL_WIDGET_INSET_PX = 28
export const TALK_TOOL_WIDGET_INITIAL_TOP_PX = 118

const TALK_TOOL_WIDGET_COLUMN_COUNT = 3
const TALK_TOOL_WIDGET_HEADER_HEIGHT_PX = 44
const TALK_TOOL_WIDGET_TOOL_SIZE_PX = 48
const TALK_TOOL_WIDGET_GRID_GAP_PX = 10
const TALK_TOOL_WIDGET_GRID_VERTICAL_PADDING_PX = 28
export const TALK_TOOL_WIDGET_COLLAPSED_COUNT = 6

export function getTalkToolWidgetHeight(toolCount: number, expanded: boolean) {
  const visibleToolCount = expanded
    ? toolCount
    : Math.min(toolCount, TALK_TOOL_WIDGET_COLLAPSED_COUNT)
  const rowCount = Math.max(
    1,
    Math.ceil(visibleToolCount / TALK_TOOL_WIDGET_COLUMN_COUNT),
  )

  return (
    TALK_TOOL_WIDGET_HEADER_HEIGHT_PX +
    TALK_TOOL_WIDGET_GRID_VERTICAL_PADDING_PX +
    rowCount * TALK_TOOL_WIDGET_TOOL_SIZE_PX +
    Math.max(0, rowCount - 1) * TALK_TOOL_WIDGET_GRID_GAP_PX
  )
}
