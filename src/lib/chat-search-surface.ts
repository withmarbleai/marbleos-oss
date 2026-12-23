import type { ChatSearchEntry, ChatSearchSurface } from '../components/chat-search'

type ChatSearchSurfaceInput = {
  chatSearchExperienceOverride: MarbleExperienceMode | null
  experienceMode: MarbleExperienceMode | null | undefined
  talkModeOpen: boolean
  workspaceAvailable: boolean
}

export function getChatSearchSurface({
  chatSearchExperienceOverride,
  experienceMode,
  talkModeOpen,
  workspaceAvailable,
}: ChatSearchSurfaceInput): ChatSearchSurface {
  const savedTalkBetaMode = experienceMode === 'talk-beta'
  const talkVisible = Boolean(
    workspaceAvailable &&
    (talkModeOpen ||
      chatSearchExperienceOverride === 'talk-beta' ||
      (savedTalkBetaMode && chatSearchExperienceOverride !== 'classic')),
  )

  return talkVisible ? 'talk' : 'canvas'
}

export function buildChatSearchEntriesForSurface({
  buildCanvasEntries,
  buildTalkEntries,
  open,
  surface,
}: {
  buildCanvasEntries: () => ChatSearchEntry[]
  buildTalkEntries: () => ChatSearchEntry[]
  open: boolean
  surface: ChatSearchSurface
}): ChatSearchEntry[] {
  if (!open) {
    return []
  }

  return surface === 'talk' ? buildTalkEntries() : buildCanvasEntries()
}
