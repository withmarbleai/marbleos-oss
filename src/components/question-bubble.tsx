import type { CSSProperties } from 'react'
import type { TasteBoardBubble } from './taste-board-bubbles'

export const PROBING_BUBBLE_KEYFRAMES_CSS = `
  @keyframes probing-bubble-float {
    0% {
      bottom: -160px;
      opacity: 0;
      transform: translateX(var(--probing-bubble-drift)) scale(0.94);
    }
    8% {
      opacity: 0.9;
    }
    80% {
      opacity: 0.72;
    }
    100% {
      bottom: 110vh;
      opacity: 0;
      transform: translateX(var(--probing-bubble-drift)) scale(1);
    }
  }
  @keyframes probing-bubble-wobble {
    0%, 100% {
      transform: translateX(var(--probing-bubble-drift)) scale(1);
    }
    25% {
      transform: translateX(calc(var(--probing-bubble-drift) + var(--probing-bubble-wobble))) scale(1.01);
    }
    75% {
      transform: translateX(calc(var(--probing-bubble-drift) - var(--probing-bubble-wobble))) scale(0.99);
    }
  }
`

const TASTE_BUBBLE_FLOAT_MIN_SECONDS = 20
const TASTE_BUBBLE_FLOAT_RANGE_SECONDS = 8

function tasteBubbleSeed(text: string, id: number) {
  let hash = id * 2654435761
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  }
  return hash >>> 0
}

function tasteBubbleUnit(seed: number) {
  const next = Math.imul(seed ^ 0x45d9f3b, 0x45d9f3b)
  return ((next >>> 0) % 1000) / 1000
}

function getTasteBubbleVariant(bubble: TasteBoardBubble) {
  const seed = tasteBubbleSeed(bubble.text, bubble.id)
  const drift = (tasteBubbleUnit(seed + 3) - 0.5) * 60
  const duration =
    TASTE_BUBBLE_FLOAT_MIN_SECONDS +
    tasteBubbleUnit(seed + 4) * TASTE_BUBBLE_FLOAT_RANGE_SECONDS
  const wobbleDuration = 3 + tasteBubbleUnit(seed + 5) * 2
  const wobbleDelay = tasteBubbleUnit(seed + 6) * 2
  const laneOffset = 9 + tasteBubbleUnit(seed + 1) * 4
  return { drift, duration, laneOffset, wobbleDelay, wobbleDuration }
}

export function TasteBoardQuestionBubble({
  bubble,
  guided,
  onClick,
  onFloatEnd,
}: {
  bubble: TasteBoardBubble
  guided?: boolean
  onClick: () => void
  onFloatEnd: () => void
}) {
  const v = getTasteBubbleVariant(bubble)
  const floatDuration = guided ? v.duration * 1.4 : v.duration
  const style: CSSProperties & Record<string, string> = {
    '--probing-bubble-drift': `${v.drift}px`,
    '--probing-bubble-wobble': `${Math.max(8, Math.abs(v.drift) * 0.28)}px`,
    animation: `probing-bubble-float ${floatDuration}s linear forwards, probing-bubble-wobble ${v.wobbleDuration}s ease-in-out infinite`,
    animationDelay: `${bubble.startDelayMs}ms, ${v.wobbleDelay}s`,
    animationFillMode: 'both, both',
    bottom: '-160px',
    ...(bubble.side === 'left'
      ? { left: `${v.laneOffset}%` }
      : { right: `${v.laneOffset}%` }),
  }

  return (
    <button
      type="button"
      data-taste-bubble
      data-testid="talk-question-bubble"
      data-bubble-kind={bubble.kind}
      aria-label={bubble.text}
      onClick={onClick}
      onAnimationEnd={(event) => {
        if (event.animationName === 'probing-bubble-float') onFloatEnd()
      }}
      className={`absolute z-10 cursor-pointer rounded-full bg-[rgba(14,16,20,0.55)] px-5 py-3 font-serif text-[clamp(1.25rem,2.5vw,1.75rem)] font-normal leading-[1.3] tracking-[-0.03em] text-[#f1efe6]/90 backdrop-blur-md transition-colors hover:text-[#f1efe6] ${guided ? 'shadow-[0_0_20px_rgba(122,172,202,0.25)]' : ''}`}
      style={style}
    >
      {bubble.text}
      {guided ? (
        <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-sans font-medium tracking-normal text-[#7aacca]/80 animate-pulse">
          tap to answer
        </span>
      ) : null}
    </button>
  )
}
