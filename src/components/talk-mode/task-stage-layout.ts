export const TALK_TASK_STAGE_MIN_BOTTOM_OFFSET_PX = 164
export const TALK_TASK_STAGE_TOP_OFFSET_PX = 56
export const TALK_TASK_STAGE_DOCKED_BOTTOM_OFFSET_PX = 24
export const TALK_TASK_STAGE_DOCKED_COMPOSER_GAP_PX = 16
export const TALK_TASK_COMPOSER_MAX_WIDTH_PX = 640
export const TALK_TASK_COMPOSER_PANEL_INSET_PX = 20

export function getTalkTaskComposerMaxWidth(stagePanelWidthPx: number) {
  return Math.min(
    TALK_TASK_COMPOSER_MAX_WIDTH_PX,
    Math.max(
      0,
      stagePanelWidthPx - TALK_TASK_COMPOSER_PANEL_INSET_PX * 2,
    ),
  )
}

export function getTalkTaskStageBottomOffset({
  composerBottomOffsetPx,
  composerStackHeightPx,
  composerGapPx,
}: {
  composerBottomOffsetPx: number
  composerStackHeightPx: number
  composerGapPx: number
}) {
  return Math.max(
    TALK_TASK_STAGE_MIN_BOTTOM_OFFSET_PX,
    composerBottomOffsetPx + composerStackHeightPx + composerGapPx,
  )
}

export function getTalkTaskStageDockedComposerHeight({
  composerBottomOffsetPx,
  composerStackHeightPx,
}: {
  composerBottomOffsetPx: number
  composerStackHeightPx: number
}) {
  return (
    composerStackHeightPx +
    composerBottomOffsetPx -
    TALK_TASK_STAGE_DOCKED_BOTTOM_OFFSET_PX +
    TALK_TASK_STAGE_DOCKED_COMPOSER_GAP_PX
  )
}
