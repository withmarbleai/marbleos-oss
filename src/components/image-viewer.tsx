import { useMemo, useState } from 'react'

import { VisualZoomImage } from './visual-zoom-image'

type ImageViewerProps = {
  content: string
  encoding?: 'utf-8' | 'base64'
  fileName: string
  mimeType?: string
  zoomed?: boolean
  onToggleZoom?: () => void
}

export function ImageViewer({
  content,
  encoding,
  fileName,
  mimeType,
  zoomed = false,
  onToggleZoom,
}: ImageViewerProps) {
  const [loadFailed, setLoadFailed] = useState(false)
  const imageSrc = useMemo(() => {
    if (encoding !== 'base64' || !content.trim() || !mimeType?.startsWith('image/')) {
      return ''
    }

    return `data:${mimeType};base64,${content}`
  }, [content, encoding, mimeType])

  if (!imageSrc || loadFailed) {
    return (
      <div className="flex h-full min-h-[220px] items-center justify-center px-4 py-6 text-center text-xs text-[#788390]">
        Image preview is unavailable for this file.
      </div>
    )
  }

  return (
    <VisualZoomImage
      src={imageSrc}
      alt={fileName}
      zoomed={zoomed}
      onToggleZoom={onToggleZoom}
      onError={() => setLoadFailed(true)}
    />
  )
}
