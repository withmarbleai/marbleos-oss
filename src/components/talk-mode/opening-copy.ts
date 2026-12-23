export function getTalkOpeningReply({
  hasFiles,
  hasMemory,
}: {
  hasFiles: boolean
  hasMemory: boolean
}) {
  if (hasMemory && hasFiles) {
    return "I've got your files and tools here. I have a few ideas for what we could make happen. Want to see them, or tell me what's on your mind?"
  }

  if (hasMemory) {
    return "I've got your tools here. I have a few ideas for what we could make happen. Want to see them, or tell me what's on your mind?"
  }

  return "What's on your mind? Talk about anything, and I'll help turn it into a task. Ready when you are."
}
