import { useEffect, type RefObject } from 'react'

const TYPE_TO_FOCUS_COMPOSER_SELECTOR =
  '[data-focus-composer-on-type="true"]'

function isPrintableTypingKey(event: KeyboardEvent) {
  return (
    event.key.length === 1 &&
    event.key.trim().length > 0 &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.isComposing
  )
}

function shouldFocusComposer(activeElement: Element | null) {
  return (
    activeElement === null ||
    activeElement === document.body ||
    activeElement === document.documentElement ||
    activeElement.matches(TYPE_TO_FOCUS_COMPOSER_SELECTOR)
  )
}

export function useTypeToFocusComposer(
  inputRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
) {
  useEffect(() => {
    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        !isPrintableTypingKey(event) ||
        !shouldFocusComposer(document.activeElement)
      ) {
        return
      }

      const input = inputRef.current
      if (!input || input.disabled || input.readOnly) {
        return
      }

      input.focus()
    }

    document.addEventListener('keydown', handleDocumentKeyDown)
    return () => {
      document.removeEventListener('keydown', handleDocumentKeyDown)
    }
  }, [inputRef])
}
