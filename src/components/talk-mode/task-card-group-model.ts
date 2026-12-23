import type { ToolGroup } from '../apps-panel-model'

export const TALK_TASK_GROUP_WIDTH_PX = 248
export const TALK_TASK_GROUP_HEIGHT_PX = 234
export const TALK_TASK_GROUP_DROP_INSET_PX = 18

export type TalkTaskCardGroup = {
  groupId: string
  boardId: string
  label: string
  x: number
  y: number
  cardIds: string[]
  createdAtMs: number
  updatedAtMs: number
}

export type TalkTaskCardGroupItem = {
  cardId: string
  label: string
  tools: ToolGroup[]
  latestAttachmentPath: string | null
}

export type TalkTaskCardGroupDragState = {
  groupId: string
  pointerId: number
  originX: number
  originY: number
  startClientX: number
  startClientY: number
}

export type TalkTaskCardGroupDragPreview = {
  groupId: string
  x: number
  y: number
}

export function getTalkTaskCardGroup(
  groups: TalkTaskCardGroup[],
  cardId: string,
) {
  return groups.find((group) => group.cardIds.includes(cardId)) ?? null
}

export function pointIsInsideRect(
  point: { x: number; y: number },
  rect: { x: number; y: number; width: number; height: number },
) {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  )
}
