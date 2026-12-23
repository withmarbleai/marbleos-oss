import { useEffect, useMemo } from 'react'

import { VisualZoomImage } from './visual-zoom-image'

type SvgViewerProps = {
  content: string
  fileName: string
  zoomed?: boolean
  onToggleZoom?: () => void
}

export function SvgViewer({
  content,
  fileName,
  zoomed = false,
  onToggleZoom,
}: SvgViewerProps) {
  const objectUrl = useMemo(() => {
    if (!content.trim()) {
      return ''
    }

    const blob = new Blob([content], { type: 'image/svg+xml;charset=utf-8' })
    return URL.createObjectURL(blob)
  }, [content])

  useEffect(() => {
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [objectUrl])

  if (!objectUrl) {
    return (
      <div className="flex h-full min-h-[220px] items-center justify-center px-4 py-6 text-center text-xs text-[#788390]">
        SVG preview is unavailable for this file.
      </div>
    )
  }

  return (
    <VisualZoomImage
      src={objectUrl}
      alt={fileName}
      zoomed={zoomed}
      onToggleZoom={onToggleZoom}
    />
  )
}
