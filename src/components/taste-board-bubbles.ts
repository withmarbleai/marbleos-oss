export type TasteBoardBubble = {
  id: number
  text: string
  side: 'left' | 'right'
  startDelayMs: number
  kind: 'empty' | 'generated'
}

let tasteBubbleIdCounter = 0

export function createTasteBoardBubble(
  bubble: Omit<TasteBoardBubble, 'id'>,
): TasteBoardBubble {
  return { ...bubble, id: ++tasteBubbleIdCounter }
}
