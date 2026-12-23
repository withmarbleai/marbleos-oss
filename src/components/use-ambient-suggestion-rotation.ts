import { useCallback, useEffect, useState } from 'react'

export const AMBIENT_SUGGESTION_FADE_MS = 180

export function useAmbientSuggestionRotation({
  suggestionCount,
  visibleCount,
  rotationMs,
}: {
  suggestionCount: number
  visibleCount: number
  rotationMs: number
}) {
  const [page, setPage] = useState(0)
  const [paused, setPaused] = useState(false)
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    if (paused || suggestionCount <= visibleCount) {
      return
    }

    const fadeOutTimer = window.setTimeout(() => {
      setExiting(true)
    }, Math.max(0, rotationMs - AMBIENT_SUGGESTION_FADE_MS))
    const rotationTimer = window.setTimeout(() => {
      setPage((currentPage) => currentPage + 1)
      setExiting(false)
    }, rotationMs)

    return () => {
      window.clearTimeout(fadeOutTimer)
      window.clearTimeout(rotationTimer)
    }
  }, [page, paused, rotationMs, suggestionCount, visibleCount])

  const pauseRotation = useCallback(() => {
    setPaused(true)
    setExiting(false)
  }, [])
  const resumeRotation = useCallback(() => {
    setPaused(false)
  }, [])

  return {
    page,
    pillMotionClassName: exiting
      ? 'ambient-suggestion-pill ambient-suggestion-pill-exiting'
      : 'ambient-suggestion-pill',
    pauseRotation,
    resumeRotation,
  }
}
