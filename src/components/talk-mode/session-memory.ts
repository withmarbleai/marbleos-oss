export type TalkSessionMemoryContextState = {
  getReplyContext: () => MarbleMemoryContext
  recordPersistedContext: (context: MarbleMemoryContext) => void
  startNewThread: () => void
}

export function createTalkSessionMemoryContextState(
  initialContext: MarbleMemoryContext,
): TalkSessionMemoryContextState {
  let replyContext = initialContext
  let latestPersistedContext = initialContext

  return {
    getReplyContext() {
      return replyContext
    },
    recordPersistedContext(context) {
      latestPersistedContext = context
    },
    startNewThread() {
      replyContext = latestPersistedContext
    },
  }
}
