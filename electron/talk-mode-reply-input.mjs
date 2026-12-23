export function getGenerateTalkModeReplyCurrentTask(payload) {
  return payload?.currentTask && typeof payload.currentTask === 'object'
    ? payload.currentTask
    : null
}

function readArray(value) {
  return Array.isArray(value) ? value : []
}

export function buildGenerateTalkModeReplyInput({
  payload,
  currentTask,
  attachmentContextFiles,
  workspaceRoot,
  officePdfCacheDirectory,
  memoryContext,
}) {
  return {
    message: typeof payload?.message === 'string' ? payload.message : '',
    history: readArray(payload?.history),
    currentTask,
    activeCards: readArray(payload?.activeCards),
    holdingEnabled: payload?.holdingEnabled === true,
    composerMode: payload?.composerMode,
    holdingDocument: payload?.holdingDocument,
    activeHoldingContext:
      payload?.activeHoldingContext && typeof payload.activeHoldingContext === 'object'
        ? payload.activeHoldingContext
        : null,
    selectedChats: readArray(payload?.selectedChats),
    selectedTools: readArray(payload?.selectedTools),
    availableTools: readArray(payload?.availableTools),
    executionTools: readArray(payload?.executionTools),
    suggestedTools: readArray(payload?.suggestedTools),
    attachedFiles: readArray(payload?.attachedFiles),
    ...(payload?.workspaceContext && typeof payload.workspaceContext === 'object'
      ? { workspaceContext: payload.workspaceContext }
      : {}),
    ...(payload?.taskContext ? { taskContext: payload.taskContext } : {}),
    attachmentContextFiles: readArray(attachmentContextFiles),
    workspaceRoot: typeof workspaceRoot === 'string' ? workspaceRoot : '',
    ...(typeof officePdfCacheDirectory === 'string' && officePdfCacheDirectory
      ? { officePdfCacheDirectory }
      : {}),
    memoryContext,
  }
}
