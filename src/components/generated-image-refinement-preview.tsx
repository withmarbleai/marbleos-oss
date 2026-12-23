import { ArrowUp, LoaderCircle } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'

import {
  type ArtifactImageRefinementRequest,
  type ArtifactImageSelection,
} from '../lib/artifact-image-refinement-prompt'

type NormalizedPoint = {
  x: number
  y: number
}

type NormalizedRect = {
  x: number
  y: number
  width: number
  height: number
}

type PixelSize = {
  width: number
  height: number
}

type DragState = {
  start: NormalizedPoint
  current: NormalizedPoint
}

const SUPPORTED_REFINEMENT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

type GeneratedImageRefinementPreviewProps = {
  imageSrc: string
  fileName: string
  artifactPath: string
  artifactTitle: string
  revisionState?: ArtifactRevisionState | null
  active: boolean
  onActiveChange: (active: boolean) => void
  onSubmit?: (
    request: ArtifactImageRefinementRequest,
  ) => Promise<boolean> | boolean
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function imageElementIsLoaded(image: HTMLImageElement | null) {
  return Boolean(
    image?.complete && image.naturalWidth > 0 && image.naturalHeight > 0,
  )
}

function getLoadedImageSize(image: HTMLImageElement | null): PixelSize | null {
  if (!imageElementIsLoaded(image)) {
    return null
  }

  return {
    width: image?.naturalWidth ?? 1,
    height: image?.naturalHeight ?? 1,
  }
}

function pixelSizeEquals(a: PixelSize | null, b: PixelSize | null) {
  return a?.width === b?.width && a?.height === b?.height
}

function buildContainedPixelSize(
  containerSize: PixelSize | null,
  imageSize: PixelSize | null,
): PixelSize | null {
  if (
    !containerSize ||
    !imageSize ||
    containerSize.width <= 0 ||
    containerSize.height <= 0 ||
    imageSize.width <= 0 ||
    imageSize.height <= 0
  ) {
    return null
  }

  const scale = Math.min(
    1,
    containerSize.width / imageSize.width,
    containerSize.height / imageSize.height,
  )

  return {
    width: Math.max(1, Math.floor(imageSize.width * scale)),
    height: Math.max(1, Math.floor(imageSize.height * scale)),
  }
}

function getPointFromEvent(
  event: ReactPointerEvent<HTMLElement>,
  element: HTMLElement,
): NormalizedPoint {
  const rect = element.getBoundingClientRect()
  return {
    x: clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
    y: clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1),
  }
}

function buildNormalizedRect(start: NormalizedPoint, current: NormalizedPoint) {
  const x = Math.min(start.x, current.x)
  const y = Math.min(start.y, current.y)
  return {
    x,
    y,
    width: Math.abs(current.x - start.x),
    height: Math.abs(current.y - start.y),
  }
}

function getRectStyle(rect: NormalizedRect): CSSProperties {
  return {
    left: `${rect.x * 100}%`,
    top: `${rect.y * 100}%`,
    width: `${rect.width * 100}%`,
    height: `${rect.height * 100}%`,
  }
}

function getInputStyle(rect: NormalizedRect): CSSProperties {
  return {
    left: `${clamp(rect.x + rect.width / 2, 0.16, 0.84) * 100}%`,
    top: `${clamp(rect.y + rect.height + 0.025, 0.08, 0.86) * 100}%`,
    transform: 'translateX(-50%)',
  }
}

function buildSelectionFromRect(
  rect: NormalizedRect,
  image: HTMLImageElement,
): ArtifactImageSelection {
  const imageWidth = Math.max(1, image.naturalWidth)
  const imageHeight = Math.max(1, image.naturalHeight)
  const x = clamp(Math.round(rect.x * imageWidth), 0, imageWidth - 1)
  const y = clamp(Math.round(rect.y * imageHeight), 0, imageHeight - 1)
  const width = clamp(Math.round(rect.width * imageWidth), 1, imageWidth - x)
  const height = clamp(Math.round(rect.height * imageHeight), 1, imageHeight - y)

  return {
    x,
    y,
    width,
    height,
    imageWidth,
    imageHeight,
    normalizedX: x / imageWidth,
    normalizedY: y / imageHeight,
    normalizedWidth: width / imageWidth,
    normalizedHeight: height / imageHeight,
  }
}

function getDataUrlImageMetadata(dataUrl: string) {
  const match = dataUrl.match(/^data:(image\/[^;,]+);base64,([A-Za-z0-9+/=]+)$/)
  if (!match) {
    throw new Error('Image refinement requires a base64 image data URL.')
  }

  const rawMimeType = match[1].toLowerCase()
  const mimeType = rawMimeType === 'image/jpg' ? 'image/jpeg' : rawMimeType
  if (!SUPPORTED_REFINEMENT_MIME_TYPES.has(mimeType)) {
    throw new Error('Image refinement requires a PNG, JPG, JPEG, or WEBP image.')
  }

  const base64 = match[2]
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0
  return {
    mimeType,
    byteSize: Math.max(0, Math.floor((base64.length * 3) / 4) - padding),
  }
}

function buildImageContext(
  dataUrl: string,
  width: number,
  height: number,
): CodexRunImageContext {
  const imageMetadata = getDataUrlImageMetadata(dataUrl)
  return {
    dataUrl,
    mimeType: imageMetadata.mimeType,
    width,
    height,
    byteSize: imageMetadata.byteSize,
    capturedAt: new Date().toISOString(),
  }
}

function cropSelectionToDataUrl(
  image: HTMLImageElement,
  selection: ArtifactImageSelection,
) {
  const canvas = document.createElement('canvas')
  canvas.width = selection.width
  canvas.height = selection.height
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Unable to prepare the selected image region.')
  }

  context.drawImage(
    image,
    selection.x,
    selection.y,
    selection.width,
    selection.height,
    0,
    0,
    selection.width,
    selection.height,
  )
  return canvas.toDataURL('image/png')
}

export function GeneratedImageRefinementPreview({
  imageSrc,
  fileName,
  artifactPath,
  artifactTitle,
  revisionState,
  active,
  onActiveChange,
  onSubmit,
}: GeneratedImageRefinementPreviewProps) {
  const imageRef = useRef<HTMLImageElement | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [viewportSize, setViewportSize] = useState<PixelSize | null>(null)
  const [imageNaturalSize, setImageNaturalSize] = useState<PixelSize | null>(null)
  const [imageLoaded, setImageLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [dragState, setDragState] = useState<DragState | null>(null)
  const [selectionRect, setSelectionRect] = useState<NormalizedRect | null>(null)
  const [draft, setDraft] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const refinementEnabled = typeof onSubmit === 'function'
  const stageSize = useMemo(
    () => buildContainedPixelSize(viewportSize, imageNaturalSize),
    [viewportSize, imageNaturalSize],
  )

  const activeRect = useMemo(() => {
    if (dragState) {
      return buildNormalizedRect(dragState.start, dragState.current)
    }

    return selectionRect
  }, [dragState, selectionRect])

  const updateImageLoadState = useCallback((image: HTMLImageElement | null) => {
    const nextSize = getLoadedImageSize(image)
    setImageLoaded(Boolean(nextSize))
    setImageNaturalSize((currentSize) =>
      pixelSizeEquals(currentSize, nextSize) ? currentSize : nextSize,
    )
  }, [])

  useLayoutEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) {
      return
    }

    const updateViewportSize = () => {
      const rect = viewport.getBoundingClientRect()
      const nextSize = {
        width: Math.max(1, Math.floor(rect.width)),
        height: Math.max(1, Math.floor(rect.height)),
      }
      setViewportSize((currentSize) =>
        pixelSizeEquals(currentSize, nextSize) ? currentSize : nextSize,
      )
    }

    updateViewportSize()
    const resizeObserver = new ResizeObserver(updateViewportSize)
    resizeObserver.observe(viewport)

    return () => resizeObserver.disconnect()
  }, [])

  useLayoutEffect(() => {
    updateImageLoadState(imageRef.current)
    setLoadFailed(false)
    setDragState(null)
    setSelectionRect(null)
    setDraft('')
    setError('')
  }, [imageSrc, updateImageLoadState])

  useEffect(() => {
    if (active) {
      return
    }

    setDragState(null)
    setSelectionRect(null)
    setDraft('')
    setError('')
  }, [active])

  useEffect(() => {
    if (!selectionRect || !active) {
      return
    }

    const frameId = window.requestAnimationFrame(() => {
      inputRef.current?.focus()
    })

    return () => window.cancelAnimationFrame(frameId)
  }, [active, selectionRect])

  useEffect(() => {
    if ((!active && !selectionRect) || submitting) {
      return
    }

    const cancelRefinement = () => {
      setDragState(null)
      setSelectionRect(null)
      setDraft('')
      setError('')
      onActiveChange(false)
    }

    const handleDocumentPointerDown = (event: PointerEvent) => {
      if (stageRef.current?.contains(event.target as Node)) {
        return
      }

      cancelRefinement()
    }

    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        cancelRefinement()
      }
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown)
    document.addEventListener('keydown', handleDocumentKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown)
      document.removeEventListener('keydown', handleDocumentKeyDown)
    }
  }, [active, selectionRect, submitting, onActiveChange])

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const domImageLoaded = imageElementIsLoaded(imageRef.current)
    if (
      !refinementEnabled ||
      (!imageLoaded && !domImageLoaded) ||
      !stageSize ||
      submitting ||
      !stageRef.current
    ) {
      return
    }

    if (event.button !== 0) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    if (domImageLoaded && !imageLoaded) {
      setImageLoaded(true)
    }
    const point = getPointFromEvent(event, stageRef.current)
    setError('')
    setDraft('')
    setSelectionRect(null)
    setDragState({ start: point, current: point })
    onActiveChange(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragState || !stageRef.current) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    setDragState({
      ...dragState,
      current: getPointFromEvent(event, stageRef.current),
    })
  }

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragState || !stageRef.current) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    const rect = buildNormalizedRect(
      dragState.start,
      getPointFromEvent(event, stageRef.current),
    )
    const bounds = stageRef.current.getBoundingClientRect()
    const selectedWidth = rect.width * bounds.width
    const selectedHeight = rect.height * bounds.height
    setDragState(null)

    if (selectedWidth < 8 || selectedHeight < 8) {
      setSelectionRect(null)
      onActiveChange(false)
      return
    }

    setSelectionRect(rect)
  }

  const submitRefinement = async () => {
    const prompt = draft.trim()
    const image = imageRef.current

    if (!onSubmit || !prompt || !image || !selectionRect || submitting) {
      return
    }

    setSubmitting(true)
    setError('')

    try {
      const selectedRegion = buildSelectionFromRect(selectionRect, image)
      const selectedImageDataUrl = cropSelectionToDataUrl(image, selectedRegion)
      const submitted = await onSubmit({
        artifactPath,
        artifactTitle,
        prompt,
        selection: selectedRegion,
        fullImage: buildImageContext(
          imageSrc,
          image.naturalWidth,
          image.naturalHeight,
        ),
        selectedImage: buildImageContext(
          selectedImageDataUrl,
          selectedRegion.width,
          selectedRegion.height,
        ),
        revisionState,
      })

      if (submitted === false) {
        setError('Unable to start the image refinement.')
        return
      }

      setDraft('')
      setSelectionRect(null)
      onActiveChange(false)
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to start the image refinement.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (!imageSrc || loadFailed) {
    return (
      <div className="flex h-full min-h-[220px] items-center justify-center px-4 py-6 text-center text-xs text-[#788390]">
        Image preview is unavailable for this file.
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[linear-gradient(45deg,rgba(255,255,255,0.04)_25%,transparent_25%,transparent_75%,rgba(255,255,255,0.04)_75%,rgba(255,255,255,0.04)),linear-gradient(45deg,rgba(255,255,255,0.04)_25%,transparent_25%,transparent_75%,rgba(255,255,255,0.04)_75%,rgba(255,255,255,0.04))] bg-[length:24px_24px] bg-[position:0_0,12px_12px]">
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-5 py-5">
        <div
          ref={viewportRef}
          className="flex h-full min-h-0 w-full items-center justify-center"
        >
          <div
            ref={stageRef}
            className={`relative select-none ${
              refinementEnabled && stageSize ? 'cursor-crosshair touch-none' : ''
            }`}
            style={
              stageSize
                ? {
                    width: `${stageSize.width}px`,
                    height: `${stageSize.height}px`,
                  }
                : {
                    width: '100%',
                    height: '100%',
                  }
            }
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
          >
            <img
              ref={imageRef}
              src={imageSrc}
              alt={fileName}
              draggable={false}
              className="block h-full w-full object-contain"
              onLoad={(event) => updateImageLoadState(event.currentTarget)}
              onError={() => setLoadFailed(true)}
            />

            {active ? (
              <div className="pointer-events-none absolute inset-0 z-10 rounded-sm ring-2 ring-[#7aacca]/70 ring-offset-2 ring-offset-[#10151b]" />
            ) : null}

            {activeRect ? (
              <div
                className="pointer-events-none absolute z-30 rounded-sm border border-[#dce9f2] shadow-[0_0_0_9999px_rgba(0,0,0,0.56)]"
                style={getRectStyle(activeRect)}
              >
                <div className="absolute inset-0 rounded-sm ring-1 ring-[#7aacca]" />
              </div>
            ) : null}

            {active && selectionRect ? (
              <form
                className="absolute z-40 flex w-[min(22rem,calc(100%-24px))] items-center gap-2 rounded-xl border border-white/12 bg-[#11171d]/95 px-2.5 py-2 shadow-[0_14px_44px_rgba(0,0,0,0.42)] backdrop-blur"
                style={getInputStyle(selectionRect)}
                onSubmit={(event) => {
                  event.preventDefault()
                  void submitRefinement()
                }}
                onPointerDown={(event) => event.stopPropagation()}
                onPointerMove={(event) => event.stopPropagation()}
                onPointerUp={(event) => event.stopPropagation()}
              >
                <input
                  ref={inputRef}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="What should change?"
                  className="min-w-0 flex-1 bg-transparent text-[13px] text-[#edf3f7] outline-none placeholder:text-[#788390]"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || submitting}
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#2f4554] text-[#dce9f2] transition hover:bg-[#3a5568] disabled:cursor-default disabled:opacity-40"
                  aria-label="Submit image refinement"
                >
                  {submitting ? (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  ) : (
                    <ArrowUp className="size-3.5" />
                  )}
                </button>
              </form>
            ) : null}

            {error ? (
              <div className="absolute bottom-3 left-1/2 z-40 -translate-x-1/2 rounded-lg border border-red-400/20 bg-red-950/85 px-3 py-1.5 text-[11px] text-red-200 shadow-[0_12px_34px_rgba(0,0,0,0.35)]">
                {error}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
