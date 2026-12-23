import { getCustomWidgetMetricGroups, isMetricWidgetDisplay, isMetricWidgetResult } from '../../../../shared/custom-widget-metrics.js'
export const TALK_CUSTOM_FEED_WIDGET_WIDTH_PX = 340
export const TALK_CUSTOM_FEED_WIDGET_INSET_PX = 28
export const TALK_CUSTOM_FEED_WIDGET_INITIAL_TOP_PX = 118

const TALK_CUSTOM_FEED_WIDGET_HEADER_HEIGHT_PX = 44
const TALK_CUSTOM_FEED_WIDGET_STATUS_HEIGHT_PX = 34
const TALK_CUSTOM_FEED_WIDGET_ROW_HEIGHT_PX = 100
const TALK_CUSTOM_FEED_WIDGET_FEED_ROW_HEIGHT_PX = 118
const TALK_CUSTOM_FEED_WIDGET_CALENDAR_ROW_HEIGHT_PX = 88
const TALK_CUSTOM_FEED_WIDGET_EMPTY_HEIGHT_PX = 156
const TALK_CUSTOM_METRICS_WIDGET_GROUP_HEIGHT_PX = 150
const TALK_CUSTOM_FEED_WIDGET_VISIBLE_COUNT = 3
const TALK_CUSTOM_FEED_WIDGET_GAP_PX = 20
const TALK_CUSTOM_FEED_WIDGET_ROW_STEP_PX = 220

export function getTalkCustomFeedWidgetWidth(
  result: CustomWidgetResult | null,
  proposedFields: ReadonlyArray<{ chart: 'line' | 'bar' | null }> = [],
) {
  const hasPairedHistory = (proposedFields.length > 1 && proposedFields.some(field => field.chart !== null)) || (isMetricWidgetResult(result) && getCustomWidgetMetricGroups(result).some((group) =>
    group.columns > 1 && group.metrics.length > 1 && group.metrics.some((metric) => 'history' in metric),
  ))
  return hasPairedHistory ? 680 : TALK_CUSTOM_FEED_WIDGET_WIDTH_PX
}

export function getTalkCustomFeedWidgetHeight(
  itemCount: number,
  minimized: boolean,
  expanded = false,
  display: CustomWidgetDisplay = 'feed',
) {
  if (minimized) {
    return TALK_CUSTOM_FEED_WIDGET_HEADER_HEIGHT_PX
  }

  if (itemCount === 0) {
    return TALK_CUSTOM_FEED_WIDGET_HEADER_HEIGHT_PX + TALK_CUSTOM_FEED_WIDGET_EMPTY_HEIGHT_PX
  }

  if (isMetricWidgetDisplay(display)) {
    return (
      TALK_CUSTOM_FEED_WIDGET_HEADER_HEIGHT_PX +
      TALK_CUSTOM_FEED_WIDGET_STATUS_HEIGHT_PX +
      (expanded
        ? TALK_CUSTOM_FEED_WIDGET_VISIBLE_COUNT *
          TALK_CUSTOM_FEED_WIDGET_ROW_HEIGHT_PX
        : TALK_CUSTOM_METRICS_WIDGET_GROUP_HEIGHT_PX)
    )
  }

  const visibleCount = expanded
    ? Math.min(itemCount, TALK_CUSTOM_FEED_WIDGET_VISIBLE_COUNT)
    : 1
  const rowHeight =
    display === 'feed'
      ? TALK_CUSTOM_FEED_WIDGET_FEED_ROW_HEIGHT_PX
      : display === 'calendar'
        ? TALK_CUSTOM_FEED_WIDGET_CALENDAR_ROW_HEIGHT_PX
      : TALK_CUSTOM_FEED_WIDGET_ROW_HEIGHT_PX

  return (
    TALK_CUSTOM_FEED_WIDGET_HEADER_HEIGHT_PX +
    TALK_CUSTOM_FEED_WIDGET_STATUS_HEIGHT_PX +
    visibleCount * rowHeight
  )
}

export function clampTalkCustomFeedWidgetPosition(
  position: CustomFeedWidgetPosition,
  boardWidth: number,
  boardHeight: number,
  widgetHeight: number,
  widgetWidth = TALK_CUSTOM_FEED_WIDGET_WIDTH_PX,
) {
  const maxX = Math.max(
    TALK_CUSTOM_FEED_WIDGET_INSET_PX,
    boardWidth -
      widgetWidth -
      TALK_CUSTOM_FEED_WIDGET_INSET_PX,
  )
  const maxY = Math.max(
    TALK_CUSTOM_FEED_WIDGET_INSET_PX,
    boardHeight - widgetHeight - TALK_CUSTOM_FEED_WIDGET_INSET_PX,
  )

  return {
    x: Math.min(Math.max(position.x, TALK_CUSTOM_FEED_WIDGET_INSET_PX), maxX),
    y: Math.min(Math.max(position.y, TALK_CUSTOM_FEED_WIDGET_INSET_PX), maxY),
  }
}

export function getNewTalkCustomFeedWidgetPosition(
  widgetCount: number,
  boardWidth: number,
  boardHeight: number,
) {
  const horizontalStep =
    TALK_CUSTOM_FEED_WIDGET_WIDTH_PX + TALK_CUSTOM_FEED_WIDGET_GAP_PX
  const availableWidth = Math.max(
    TALK_CUSTOM_FEED_WIDGET_WIDTH_PX,
    boardWidth - TALK_CUSTOM_FEED_WIDGET_INSET_PX * 2,
  )
  const columnCount = Math.max(1, Math.floor(availableWidth / horizontalStep))
  const column = widgetCount % columnCount
  const row = Math.floor(widgetCount / columnCount)

  return clampTalkCustomFeedWidgetPosition(
    {
      x: TALK_CUSTOM_FEED_WIDGET_INSET_PX + column * horizontalStep,
      y:
        TALK_CUSTOM_FEED_WIDGET_INITIAL_TOP_PX +
        row * TALK_CUSTOM_FEED_WIDGET_ROW_STEP_PX,
    },
    boardWidth,
    boardHeight,
    getTalkCustomFeedWidgetHeight(0, false, false),
  )
}
