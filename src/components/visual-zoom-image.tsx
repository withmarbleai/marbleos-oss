import { useRef, useState, type MouseEvent, type PointerEvent } from 'react'

const VISUAL_PREVIEW_ZOOM_SCALE = 2.4

type VisualZoomImageProps = {
  src: string
  alt: string
  zoomed?: boolean
  onToggleZoom?: () => void
  onError?: () => void
}

type ZoomOrigin = {
  x: number
  y: number
}

function clampPercent(value: number) {
  return Math.min(100, Math.max(0, value))
}

export function VisualZoomImage({
  src,
  alt,
  zoomed = false,
  onToggleZoom,
  onError,
}: VisualZoomImageProps) {
  const imageRef = useRef<HTMLImageElement | null>(null)
  const [zoomOrigin, setZoomOrigin] = useState<ZoomOrigin>({ x: 50, y: 50 })

  function setZoomOriginFromPoint(clientX: number, clientY: number) {
    const image = imageRef.current
    if (!image) {
      return
    }

    const rect = image.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) {
      return
    }

    setZoomOrigin({
      x: clampPercent(((clientX - rect.left) / rect.width) * 100),
      y: clampPercent(((clientY - rect.top) / rect.height) * 100),
    })
  }

  function updateZoomOrigin(event: PointerEvent<HTMLDivElement>) {
    if (!zoomed) {
      return
    }

    setZoomOriginFromPoint(event.clientX, event.clientY)
  }

  function handlePreviewClick(event: MouseEvent<HTMLDivElement>) {
    setZoomOriginFromPoint(event.clientX, event.clientY)
    onToggleZoom?.()
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[linear-gradient(45deg,rgba(255,255,255,0.04)_25%,transparent_25%,transparent_75%,rgba(255,255,255,0.04)_75%,rgba(255,255,255,0.04)),linear-gradient(45deg,rgba(255,255,255,0.04)_25%,transparent_25%,transparent_75%,rgba(255,255,255,0.04)_75%,rgba(255,255,255,0.04))] bg-[length:24px_24px] bg-[position:0_0,12px_12px]">
      <div
        className={`flex min-h-0 flex-1 items-center justify-center overflow-hidden px-5 py-5 ${
          zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
        }`}
        onClick={handlePreviewClick}
        onPointerEnter={updateZoomOrigin}
        onPointerMove={updateZoomOrigin}
      >
        <img
          ref={imageRef}
          src={src}
          alt={alt}
          className="max-h-full max-w-full object-contain transition-transform duration-75 ease-out will-change-transform"
          style={
            zoomed
              ? {
                  transform: `scale(${VISUAL_PREVIEW_ZOOM_SCALE})`,
                  transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                }
              : undefined
          }
          draggable={false}
          onError={onError}
        />
      </div>
    </div>
  )
}
