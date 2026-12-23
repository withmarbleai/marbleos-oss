export const TALK_FILES_WIDGET_WIDTH_PX = 208
export const TALK_FILES_WIDGET_INSET_PX = 28
export const TALK_FILES_WIDGET_INITIAL_TOP_PX = 338

const TALK_FILES_WIDGET_HEADER_HEIGHT_PX = 44
const TALK_FILES_WIDGET_ROW_HEIGHT_PX = 38
const TALK_FILES_WIDGET_ROW_GAP_PX = 4
const TALK_FILES_WIDGET_LIST_VERTICAL_PADDING_PX = 24
export const TALK_FILES_WIDGET_COLLAPSED_COUNT = 3
export const TALK_FILES_WIDGET_EXPANDED_MAX_HEIGHT_PX = 380

export function getTalkFilesWidgetHeight(
  fileCount: number,
  expanded: boolean,
  canAddFiles: boolean,
) {
  const addFilesRowCount = canAddFiles ? 1 : 0
  const rowCount = expanded
    ? Math.max(1, fileCount + addFilesRowCount)
    : Math.max(
        1,
        Math.min(fileCount + addFilesRowCount, TALK_FILES_WIDGET_COLLAPSED_COUNT),
      )
  const contentHeight =
    TALK_FILES_WIDGET_LIST_VERTICAL_PADDING_PX +
    rowCount * TALK_FILES_WIDGET_ROW_HEIGHT_PX +
    Math.max(0, rowCount - 1) * TALK_FILES_WIDGET_ROW_GAP_PX

  return (
    TALK_FILES_WIDGET_HEADER_HEIGHT_PX +
    Math.min(contentHeight, TALK_FILES_WIDGET_EXPANDED_MAX_HEIGHT_PX)
  )
}
