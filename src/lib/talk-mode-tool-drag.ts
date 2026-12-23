export const MARBLE_TALK_TOOL_DRAG_MIME = 'application/x-marble-talk-tool'

export function dataTransferHasTalkTool(dataTransfer: DataTransfer) {
  const normalizedMime = MARBLE_TALK_TOOL_DRAG_MIME.toLowerCase()
  return Array.from(dataTransfer.types).some(
    (type) => type.toLowerCase() === normalizedMime,
  )
}

export function parseDroppedTalkToolId(dataTransfer: DataTransfer) {
  const toolData = dataTransfer.getData(MARBLE_TALK_TOOL_DRAG_MIME)
  if (!toolData) {
    return ''
  }

  try {
    const parsed = JSON.parse(toolData) as { toolId?: unknown }
    return typeof parsed.toolId === 'string' ? parsed.toolId.trim() : ''
  } catch {
    return ''
  }
}
