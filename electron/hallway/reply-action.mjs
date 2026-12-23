export const HALLWAY_REPLY_ACTIONS = ['ask_question', 'show_draft']

export function normalizeHallwayReplyAction(value) {
  if (!HALLWAY_REPLY_ACTIONS.includes(value)) {
    throw new Error('Hallway response returned an invalid reply action.')
  }
  return value
}
