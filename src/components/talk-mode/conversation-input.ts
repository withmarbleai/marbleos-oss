import type { ClipboardEvent as ReactClipboardEvent } from 'react'

const TALK_PASTED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
])

export const TALK_PASTED_IMAGE_LIMIT = 8

export function extractPastedTalkImageFiles(
  event: ReactClipboardEvent<HTMLTextAreaElement>,
) {
  const files = Array.from(event.clipboardData.items)
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file))

  return files.filter((file) =>
    TALK_PASTED_IMAGE_MIME_TYPES.has(file.type.toLowerCase()),
  )
}

export function toTalkModeAttachment(
  attachment: TalkModeAttachment & { previewUrl?: string },
): TalkModeAttachment {
  return {
    id: attachment.id,
    displayName: attachment.displayName,
    mimeType: attachment.mimeType,
    byteSize: attachment.byteSize,
    createdAt: attachment.createdAt,
    source: attachment.source,
  }
}
