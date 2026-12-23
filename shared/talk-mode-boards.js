export const DEFAULT_TALK_MODE_BOARD_ID = 'board-default'

export function createDefaultTalkModeBoard(timestampMs = Date.now()) {
  return {
    boardId: DEFAULT_TALK_MODE_BOARD_ID,
    sortIndex: 0,
    createdAtMs: timestampMs,
    updatedAtMs: timestampMs,
  }
}
