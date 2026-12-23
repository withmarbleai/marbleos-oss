import { X } from 'lucide-react'
import { useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'

import { ModalLayer } from '../modal-layer'
import { getTalkPrototypePalette } from './palette-model'

type ImagePreviewButtonProps = {
  src: string
  name: string
  buttonClassName: string
  imageClassName: string
  appearanceMode: AppearanceMode
}

export function ImagePreviewButton({
  src,
  name,
  buttonClassName,
  imageClassName,
  appearanceMode,
}: ImagePreviewButtonProps) {
  const [open, setOpen] = useState(false)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const palette = getTalkPrototypePalette(appearanceMode)
  const previewStyle = {
    '--talk-image-preview-background': palette.taskPanels,
    '--talk-image-preview-border': palette.cardInnerBorder,
    '--talk-image-preview-control-background': palette.inputBar,
    '--talk-image-preview-control-hover': palette.cardInnerBgHover,
    '--talk-image-preview-control-text': palette.cardTextMuted,
    '--talk-image-preview-control-text-hover': palette.cardText,
  } as CSSProperties

  return (
    <>
      <button
        type="button"
        aria-label={`View ${name}`}
        title={`View ${name}`}
        className={buttonClassName}
        onClick={() => setOpen(true)}
      >
        <img
          src={src}
          alt={name}
          className={imageClassName}
          draggable={false}
        />
      </button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <div style={previewStyle}>
              <ModalLayer
                ariaLabel="Image preview"
                initialFocusRef={closeButtonRef}
                onDismiss={() => setOpen(false)}
                positionClassName="fixed"
                zIndexClassName="z-[200]"
                paddingClassName="p-6"
                className="no-drag-region"
                panelClassName="relative flex h-[min(820px,calc(100vh-48px))] w-[min(1080px,calc(100vw-48px))] overflow-hidden rounded-xl border border-[color:var(--talk-image-preview-border)] bg-[color:var(--talk-image-preview-background)] shadow-[0_2px_8px_rgba(0,0,0,0.4)]"
              >
                <button
                  ref={closeButtonRef}
                  type="button"
                  aria-label="Close image preview"
                  title="Close"
                  className="absolute right-3 top-3 z-10 grid size-8 place-items-center rounded-lg bg-[color:var(--talk-image-preview-control-background)] text-[color:var(--talk-image-preview-control-text)] shadow-sm transition hover:bg-[color:var(--talk-image-preview-control-hover)] hover:text-[color:var(--talk-image-preview-control-text-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-image-preview-control-text)]"
                  onClick={() => setOpen(false)}
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
                <div className="flex min-h-0 flex-1 items-center justify-center p-4">
                  <img
                    src={src}
                    alt={name}
                    className="max-h-full max-w-full object-contain"
                    draggable={false}
                  />
                </div>
              </ModalLayer>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
