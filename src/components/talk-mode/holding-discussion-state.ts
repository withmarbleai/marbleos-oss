import { useCallback, useEffect, useRef, useState } from 'react'

export type HoldingDiscussionPhase = 'preparing' | 'ready' | 'submitting'

export type HoldingDiscussionContext = {
  intentionId: string
  discussionId: string | null
  discussionTurnCount: number
  taskContext: TalkTaskContext
  action: HallwayReplyAction | null
  reply: string | null
}

export type ActiveHoldingDiscussion = HoldingDiscussionContext & {
  phase: HoldingDiscussionPhase
  requestId: number
  draftRevealed: boolean
}

type BeginHoldingDiscussionInput = Pick<
  HoldingDiscussionContext,
  'intentionId' | 'taskContext'
>

type ApplyHoldingDiscussionResultInput = Omit<
  HoldingDiscussionContext,
  'intentionId'
>

function getPendingQuestion(
  discussion: ActiveHoldingDiscussion | null,
) {
  if (discussion?.action !== 'ask_question') {
    return null
  }

  return discussion.reply?.trim() || null
}

export function useHoldingDiscussionState() {
  const requestIdRef = useRef(0)
  const currentRef = useRef<ActiveHoldingDiscussion | null>(null)
  const [current, setCurrent] = useState<ActiveHoldingDiscussion | null>(null)

  useEffect(() => {
    return () => {
      requestIdRef.current += 1
      currentRef.current = null
    }
  }, [])

  const replaceCurrent = useCallback(
    (next: ActiveHoldingDiscussion | null) => {
      currentRef.current = next
      setCurrent(next)
    },
    [],
  )

  const begin = useCallback(
    ({ intentionId, taskContext }: BeginHoldingDiscussionInput) => {
      const requestId = requestIdRef.current + 1
      requestIdRef.current = requestId
      replaceCurrent({
        intentionId,
        discussionId: null,
        discussionTurnCount: 0,
        taskContext,
        action: null,
        reply: null,
        phase: 'preparing',
        requestId,
        draftRevealed: false,
      })
      return requestId
    },
    [replaceCurrent],
  )

  const beginSubmit = useCallback(
    (intentionId: string) => {
      const active = currentRef.current
      if (!active || active.intentionId !== intentionId) {
        return null
      }

      const requestId = requestIdRef.current + 1
      requestIdRef.current = requestId
      const next = {
        ...active,
        phase: 'submitting' as const,
        requestId,
      }
      replaceCurrent(next)
      return next
    },
    [replaceCurrent],
  )

  const applyResult = useCallback(
    (
      requestId: number,
      intentionId: string,
      result: ApplyHoldingDiscussionResultInput,
    ) => {
      const active = currentRef.current
      if (
        !active ||
        active.requestId !== requestId ||
        active.intentionId !== intentionId
      ) {
        return false
      }

      replaceCurrent({
        ...active,
        ...result,
        phase: 'ready',
        draftRevealed:
          active.draftRevealed || result.action === 'show_draft',
      })
      return true
    },
    [replaceCurrent],
  )

  const finishRequest = useCallback(
    (requestId: number, intentionId: string) => {
      const active = currentRef.current
      if (
        !active ||
        active.requestId !== requestId ||
        active.intentionId !== intentionId
      ) {
        return false
      }

      replaceCurrent({ ...active, phase: 'ready' })
      return true
    },
    [replaceCurrent],
  )

  const isCurrentRequest = useCallback(
    (requestId: number, intentionId: string) => {
      const active = currentRef.current
      return Boolean(
        active &&
          active.requestId === requestId &&
          active.intentionId === intentionId,
      )
    },
    [],
  )

  const revealDraft = useCallback(
    (intentionId: string) => {
      const active = currentRef.current
      if (!active || active.intentionId !== intentionId) {
        return false
      }

      replaceCurrent({ ...active, draftRevealed: true })
      return true
    },
    [replaceCurrent],
  )

  const stop = useCallback(() => {
    const stopped = currentRef.current
    requestIdRef.current += 1
    replaceCurrent(null)
    return stopped
  }, [replaceCurrent])

  const getCurrent = useCallback(() => currentRef.current, [])

  const pendingQuestion = getPendingQuestion(current)
  const draftVisible = Boolean(
    current &&
      (current.action === 'show_draft' || current.draftRevealed),
  )

  return {
    current,
    pendingQuestion,
    draftVisible,
    active: Boolean(current),
    busy:
      current?.phase === 'preparing' || current?.phase === 'submitting',
    begin,
    beginSubmit,
    applyResult,
    finishRequest,
    isCurrentRequest,
    revealDraft,
    stop,
    getCurrent,
  }
}
