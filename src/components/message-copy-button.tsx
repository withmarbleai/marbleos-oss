import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

const COPY_FEEDBACK_DURATION_MS = 2_000

type CopyResult = {
  status: 'copied' | 'error'
  text: string
}

export function MessageCopyButton({
  text,
  className = '',
}: {
  text: string
  className?: string
}) {
  const [copyResult, setCopyResult] = useState<CopyResult | null>(null)
  const feedbackTimeoutRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (feedbackTimeoutRef.current !== null) {
        window.clearTimeout(feedbackTimeoutRef.current)
      }
    },
    [],
  )

  function showCopyResult(status: CopyResult['status'], copiedText: string) {
    if (feedbackTimeoutRef.current !== null) {
      window.clearTimeout(feedbackTimeoutRef.current)
    }

    setCopyResult({ status, text: copiedText })
    feedbackTimeoutRef.current = window.setTimeout(() => {
      setCopyResult((currentResult) =>
        currentResult?.text === copiedText ? null : currentResult,
      )
      feedbackTimeoutRef.current = null
    }, COPY_FEEDBACK_DURATION_MS)
  }

  async function copyMessage() {
    const copiedText = text

    try {
      await window.marble.writeClipboardText(copiedText)
      showCopyResult('copied', copiedText)
    } catch {
      showCopyResult('error', copiedText)
    }
  }

  const copyStatus = copyResult?.text === text ? copyResult.status : 'idle'

  const label =
    copyStatus === 'copied'
      ? 'Copied'
      : copyStatus === 'error'
        ? 'Copy failed'
        : 'Copy message'

  return (
    <button
      type="button"
      onClick={() => void copyMessage()}
      className={`inline-flex size-6 shrink-0 items-center justify-center rounded-md text-[color:var(--talk-foreground-text-subtle,#6f7a85)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover,rgba(255,255,255,0.06))] hover:text-[color:var(--talk-foreground-text,#d0d6dd)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring,#7aacca)] ${className}`}
      aria-label={label}
      aria-live="polite"
      title={label}
    >
      {copyStatus === 'copied' ? (
        <Check className="size-3.5" aria-hidden="true" />
      ) : (
        <Copy className="size-3.5" aria-hidden="true" />
      )}
    </button>
  )
}
