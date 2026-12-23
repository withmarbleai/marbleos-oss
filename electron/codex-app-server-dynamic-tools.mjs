function readTrimmedString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function resolveAppServerThreadId({
  explicitThreadId,
  persistSession,
  storedSessionId,
}) {
  const explicit = readTrimmedString(explicitThreadId)
  if (explicit) {
    return explicit
  }

  return persistSession ? readTrimmedString(storedSessionId) || null : null
}

export function shouldRequestAppServerThreadResume({
  threadId,
  explicitThreadId,
  persistSession,
}) {
  if (!readTrimmedString(threadId)) {
    return false
  }

  return !(persistSession === false && readTrimmedString(explicitThreadId))
}

export function buildAppServerThreadRuntimeParams({
  dynamicTools,
  persistSession,
}) {
  const tools = Array.isArray(dynamicTools) ? dynamicTools : []

  return {
    ...(persistSession === false ? { ephemeral: true } : {}),
    ...(tools.length > 0 ? { dynamicTools: tools } : {}),
  }
}

export function findDynamicToolCallOwner(message, runsByThreadId) {
  if (message?.method !== 'item/tool/call') {
    return null
  }

  const threadId = readTrimmedString(message.params?.threadId)
  const tool = readTrimmedString(message.params?.tool)
  if (!threadId || !tool) {
    return null
  }

  const runContext = runsByThreadId.get(threadId) || null
  if (
    !runContext ||
    !(runContext.dynamicToolNames instanceof Set) ||
    !runContext.dynamicToolNames.has(tool) ||
    typeof runContext.onDynamicToolCall !== 'function'
  ) {
    return null
  }

  return runContext
}

function normalizeDynamicToolContentItem(item) {
  if (item?.type === 'inputText' && typeof item.text === 'string') {
    return { type: 'inputText', text: item.text }
  }

  if (item?.type === 'inputImage' && typeof item.imageUrl === 'string') {
    return { type: 'inputImage', imageUrl: item.imageUrl }
  }

  if (item?.type === 'inputAudio' && typeof item.audioUrl === 'string') {
    return { type: 'inputAudio', audioUrl: item.audioUrl }
  }

  throw new Error('Dynamic tool responses contain an unsupported content item.')
}

export function normalizeDynamicToolCallResponse(response) {
  if (!response || typeof response !== 'object') {
    throw new Error('Dynamic tool handlers must return a response object.')
  }

  if (typeof response.success !== 'boolean') {
    throw new Error('Dynamic tool responses require a success value.')
  }

  if (!Array.isArray(response.contentItems)) {
    throw new Error('Dynamic tool responses require contentItems.')
  }

  return {
    success: response.success,
    contentItems: response.contentItems.map(normalizeDynamicToolContentItem),
  }
}

export function buildDynamicToolErrorResponse(error) {
  return {
    success: false,
    contentItems: [
      {
        type: 'inputText',
        text:
          error instanceof Error && error.message.trim()
            ? error.message.trim()
            : 'The dynamic tool call failed.',
      },
    ],
  }
}
