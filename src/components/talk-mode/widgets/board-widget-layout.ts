export type TalkBoardWidgetPosition = {
  x: number
  y: number
}

export type TalkBoardWidgetSize = {
  width: number
  height: number
}

export const TALK_BOARD_WIDGET_VERTICAL_GAP_PX = 16

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

function rangesOverlap(
  firstStart: number,
  firstSize: number,
  secondStart: number,
  secondSize: number,
) {
  return (
    firstStart < secondStart + secondSize &&
    secondStart < firstStart + firstSize
  )
}

function getVerticalOverlapPixels(
  firstTop: number,
  firstHeight: number,
  secondTop: number,
  secondHeight: number,
) {
  return Math.max(
    0,
    Math.min(firstTop + firstHeight, secondTop + secondHeight) -
      Math.max(firstTop, secondTop),
  )
}

export function getTalkBoardWidgetPositionAvoidingOverlap({
  boardHeight,
  inset,
  anchorPosition,
  anchorSize,
  movingPosition,
  movingSize,
  gap = TALK_BOARD_WIDGET_VERTICAL_GAP_PX,
}: {
  boardHeight: number
  inset: number
  anchorPosition: TalkBoardWidgetPosition
  anchorSize: TalkBoardWidgetSize
  movingPosition: TalkBoardWidgetPosition
  movingSize: TalkBoardWidgetSize
  gap?: number
}) {
  const maxY = Math.max(inset, boardHeight - movingSize.height - inset)
  const clampedPosition = {
    x: movingPosition.x,
    y: clamp(movingPosition.y, inset, maxY),
  }

  if (
    !rangesOverlap(
      anchorPosition.x,
      anchorSize.width,
      movingPosition.x,
      movingSize.width,
    )
  ) {
    return clampedPosition
  }

  const anchorBottom = anchorPosition.y + anchorSize.height
  const movingBottom = clampedPosition.y + movingSize.height
  const alreadyBelowAnchor = clampedPosition.y >= anchorBottom + gap
  const alreadyAboveAnchor = movingBottom + gap <= anchorPosition.y
  if (alreadyBelowAnchor || alreadyAboveAnchor) {
    return clampedPosition
  }

  const belowAnchorY = anchorBottom + gap
  const aboveAnchorY = anchorPosition.y - gap - movingSize.height
  const movingCenter = clampedPosition.y + movingSize.height / 2
  const anchorCenter = anchorPosition.y + anchorSize.height / 2
  const preferredY = movingCenter >= anchorCenter ? belowAnchorY : aboveAnchorY
  const alternateY = movingCenter >= anchorCenter ? aboveAnchorY : belowAnchorY

  if (preferredY >= inset && preferredY <= maxY) {
    return { ...clampedPosition, y: preferredY }
  }

  if (alternateY >= inset && alternateY <= maxY) {
    return { ...clampedPosition, y: alternateY }
  }

  const bottomClampedY = maxY
  const topClampedY = inset
  const bottomOverlap = getVerticalOverlapPixels(
    anchorPosition.y,
    anchorSize.height,
    bottomClampedY,
    movingSize.height,
  )
  const topOverlap = getVerticalOverlapPixels(
    anchorPosition.y,
    anchorSize.height,
    topClampedY,
    movingSize.height,
  )

  return {
    ...clampedPosition,
    y: topOverlap < bottomOverlap ? topClampedY : bottomClampedY,
  }
}
