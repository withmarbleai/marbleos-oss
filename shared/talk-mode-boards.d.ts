export const DEFAULT_TALK_MODE_BOARD_ID: 'board-default'

export type TalkModeBoard = {
  boardId: string
  sortIndex: number
  createdAtMs: number
  updatedAtMs: number
}

export function createDefaultTalkModeBoard(timestampMs?: number): TalkModeBoard
