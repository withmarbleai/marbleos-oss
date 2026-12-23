import { useCallback, useEffect, useRef, useState } from 'react'

export function useAnimationFramePreview<T>() {
  const [preview, setPreview] = useState<T | null>(null)
  const frameRef = useRef<number | null>(null)
  const pendingPreviewRef = useRef<T | null>(null)

  const schedulePreview = useCallback((nextPreview: T) => {
    pendingPreviewRef.current = nextPreview
    if (frameRef.current !== null) {
      return
    }

    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null
      const pendingPreview = pendingPreviewRef.current
      pendingPreviewRef.current = null
      if (pendingPreview) {
        setPreview(pendingPreview)
      }
    })
  }, [])

  const clearPendingPreview = useCallback(() => {
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
    pendingPreviewRef.current = null
  }, [])

  useEffect(() => clearPendingPreview, [clearPendingPreview])

  return {
    preview,
    setPreview,
    schedulePreview,
    clearPendingPreview,
  }
}
