import { useEffect, useRef, type ReactNode, type RefObject } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

const openModalIds: symbol[] = []

type ModalLayerProps = {
  children: ReactNode
  panelClassName: string
  onDismiss: () => void
  ariaLabel?: string
  labelledBy?: string
  describedBy?: string
  dismissDisabled?: boolean
  dismissOnBackdrop?: boolean
  positionClassName?: string
  zIndexClassName?: string
  paddingClassName?: string
  className?: string
  initialFocusRef?: RefObject<HTMLElement | null>
}

export function ModalLayer({
  children,
  panelClassName,
  onDismiss,
  ariaLabel,
  labelledBy,
  describedBy,
  dismissDisabled = false,
  dismissOnBackdrop = true,
  positionClassName = 'absolute',
  zIndexClassName = 'z-50',
  paddingClassName = 'px-6 py-8',
  className = '',
  initialFocusRef,
}: ModalLayerProps) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const onDismissRef = useRef(onDismiss)
  const dismissDisabledRef = useRef(dismissDisabled)

  useEffect(() => {
    onDismissRef.current = onDismiss
    dismissDisabledRef.current = dismissDisabled
  }, [dismissDisabled, onDismiss])

  useEffect(() => {
    const overlay = overlayRef.current
    const panel = panelRef.current
    if (!overlay || !panel) {
      return
    }
    const dialogPanel = panel
    const modalId = Symbol('modal')
    openModalIds.push(modalId)

    const previousActiveElement =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const backgroundElements: HTMLElement[] = []
    let currentElement: HTMLElement = overlay
    while (currentElement !== document.body && currentElement.parentElement) {
      const parent = currentElement.parentElement
      for (const sibling of parent.children) {
        if (
          sibling !== currentElement &&
          sibling instanceof HTMLElement &&
          !sibling.inert
        ) {
          sibling.inert = true
          backgroundElements.push(sibling)
        }
      }
      currentElement = parent
    }

    const getFocusableElements = () =>
      Array.from(dialogPanel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => element.getClientRects().length > 0,
      )
    const requestedInitialFocus = initialFocusRef?.current
    const initialFocus =
      requestedInitialFocus && dialogPanel.contains(requestedInitialFocus)
        ? requestedInitialFocus
        : getFocusableElements()[0] ?? dialogPanel
    initialFocus.focus()

    function handleKeyDown(event: KeyboardEvent) {
      if (openModalIds[openModalIds.length - 1] !== modalId) {
        return
      }
      if (event.key === 'Escape') {
        const eventTarget =
          event.target instanceof Element ? event.target : null
        const openPopupOwnsEscape = eventTarget?.closest(
          '[data-modal-escape-owner="true"]',
        )
        if (openPopupOwnsEscape) {
          return
        }

        event.preventDefault()
        event.stopPropagation()
        if (!dismissDisabledRef.current) {
          onDismissRef.current()
        }
        return
      }
      if (event.key !== 'Tab') {
        return
      }

      const focusableElements = getFocusableElements()
      if (focusableElements.length === 0) {
        event.preventDefault()
        dialogPanel.focus()
        return
      }
      const first = focusableElements[0]
      const last = focusableElements[focusableElements.length - 1]
      if (
        event.shiftKey &&
        (document.activeElement === first || !dialogPanel.contains(document.activeElement))
      ) {
        event.preventDefault()
        last.focus()
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !dialogPanel.contains(document.activeElement))
      ) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      const modalIndex = openModalIds.lastIndexOf(modalId)
      if (modalIndex >= 0) {
        openModalIds.splice(modalIndex, 1)
      }
      for (const element of backgroundElements) {
        element.inert = false
      }
      if (previousActiveElement?.isConnected) {
        previousActiveElement.focus()
      }
    }
  }, [initialFocusRef])

  return (
    <div
      ref={overlayRef}
      className={`${positionClassName} inset-0 ${zIndexClassName} flex items-center justify-center bg-[rgba(10,14,18,0.72)] ${paddingClassName} backdrop-blur-sm ${className}`.trim()}
      onClick={(event) => {
        if (
          event.target !== event.currentTarget ||
          dismissDisabled ||
          !dismissOnBackdrop
        ) {
          return
        }

        onDismiss()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={panelClassName}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}
