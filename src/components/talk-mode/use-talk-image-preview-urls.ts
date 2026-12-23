import { useEffect, useMemo, useState } from 'react'

const EMPTY_PREVIEW_URLS = new Map<string, string>()

type TalkImagePreviewState = {
  attachmentKey: string
  previewUrls: Map<string, string>
}

export function useTalkImagePreviewUrls(attachments: TalkModeAttachment[]) {
  const attachmentKey = useMemo(
    () => attachments.map((attachment) => attachment.id).join('\n'),
    [attachments],
  )
  const [previewState, setPreviewState] = useState<TalkImagePreviewState>({
    attachmentKey: '',
    previewUrls: EMPTY_PREVIEW_URLS,
  })

  useEffect(() => {
    let canceled = false

    if (attachments.length === 0) {
      return () => {
        canceled = true
      }
    }

    void window.marble
      .readTalkAttachmentImages({ attachments })
      .then((images) => {
        if (canceled) {
          return
        }

        setPreviewState({
          attachmentKey,
          previewUrls: new Map(
            images.flatMap((image, index) => {
              const attachment = attachments[index]
              return attachment && image.dataUrl
                ? [[attachment.id, image.dataUrl] as const]
                : []
            }),
          ),
        })
      })
      .catch((error) => {
        console.warn('Unable to read Talk image previews.', {
          message: error instanceof Error ? error.message : String(error),
        })
      })

    return () => {
      canceled = true
    }
  }, [attachmentKey, attachments])

  return previewState.attachmentKey === attachmentKey
    ? previewState.previewUrls
    : EMPTY_PREVIEW_URLS
}
