export type TalkTaskChatFocusState = {
  cardId: string
  mainWindowFocused: boolean
  openCardId: string | null
  openFilePath: string | null
  settingsPanelOpen: boolean
}

export function isTalkTaskChatActivelyFocused({
  cardId,
  mainWindowFocused,
  openCardId,
  openFilePath,
  settingsPanelOpen,
}: TalkTaskChatFocusState): boolean {
  return (
    mainWindowFocused &&
    openCardId === cardId &&
    !settingsPanelOpen &&
    openFilePath === null
  )
}

export function doesTalkTaskCompletionNeedAttention(
  state: TalkTaskChatFocusState,
): boolean {
  return !isTalkTaskChatActivelyFocused(state)
}
