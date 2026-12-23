export type TalkBoardSwipeDirection = -1 | 1

export type TalkBoardSwipeState = {
  accumulatedX: number
  committedDirection: TalkBoardSwipeDirection | null
  reverseAccumulatedX: number
}

export function createTalkBoardSwipeState(): TalkBoardSwipeState {
  return {
    accumulatedX: 0,
    committedDirection: null,
    reverseAccumulatedX: 0,
  }
}

export function advanceTalkBoardSwipe(
  state: TalkBoardSwipeState,
  horizontalDelta: number,
  commitDistance: number,
): {
  state: TalkBoardSwipeState
  direction: TalkBoardSwipeDirection | null
} {
  const deltaDirection = Math.sign(horizontalDelta) as
    | TalkBoardSwipeDirection
    | 0
  if (deltaDirection === 0) {
    return { state, direction: null }
  }

  if (state.committedDirection !== null) {
    if (deltaDirection === state.committedDirection) {
      return {
        state: { ...state, reverseAccumulatedX: 0 },
        direction: null,
      }
    }

    const reverseAccumulatedX =
      state.reverseAccumulatedX + horizontalDelta
    if (Math.abs(reverseAccumulatedX) < commitDistance) {
      return {
        state: { ...state, reverseAccumulatedX },
        direction: null,
      }
    }

    return {
      state: {
        accumulatedX: 0,
        committedDirection: deltaDirection,
        reverseAccumulatedX: 0,
      },
      direction: deltaDirection,
    }
  }

  const accumulatedX = state.accumulatedX + horizontalDelta
  if (Math.abs(accumulatedX) < commitDistance) {
    return {
      state: { ...state, accumulatedX },
      direction: null,
    }
  }

  const direction = Math.sign(accumulatedX) as TalkBoardSwipeDirection
  return {
    state: {
      accumulatedX: 0,
      committedDirection: direction,
      reverseAccumulatedX: 0,
    },
    direction,
  }
}
