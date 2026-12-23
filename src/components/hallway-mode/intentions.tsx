import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'

import type { HallwayIntentionItem } from './model'

type HallwayIntentionsRailBadgeProps = {
  count: number
}

type HallwayIntentionsProps = {
  intentions: HallwayIntentionItem[]
  bottomOffsetPx: number
  interactive: boolean
  highlightedIntentionId?: string
  onRunMove: (intention: HallwayIntentionItem) => void
}

const HALLWAY_INTENTIONS_BOTTOM_FADE_PX = 80

function getHallwayIntentionMeta(intention: HallwayIntentionItem) {
  return intention.dueText ? `by ${intention.dueText}` : 'held for later'
}

export function HallwayIntentionsRailBadge({
  count,
}: HallwayIntentionsRailBadgeProps) {
  return (
    <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-[color:var(--talk-accent-strong)] text-[9px] font-semibold text-[color:var(--talk-accent-text)]">
      {count}
    </span>
  )
}

export function HallwayIntentions({
  intentions,
  bottomOffsetPx,
  interactive,
  highlightedIntentionId,
  onRunMove,
}: HallwayIntentionsProps) {
  const scrollAreaRef = useRef<HTMLElement | null>(null)
  const [expandedIntentionId, setExpandedIntentionId] = useState<string | null>(null)
  const [hasHiddenBottomContent, setHasHiddenBottomContent] = useState(false)

  useEffect(() => {
    const element = scrollAreaRef.current
    if (!element) {
      return
    }
    const scrollElement = element

    function updateHiddenBottomContent() {
      const hiddenBottomPx =
        scrollElement.scrollHeight -
        scrollElement.scrollTop -
        scrollElement.clientHeight
      setHasHiddenBottomContent(hiddenBottomPx > 2)
    }

    updateHiddenBottomContent()

    const resizeObserver = new ResizeObserver(updateHiddenBottomContent)
    resizeObserver.observe(scrollElement)
    const contentElement = scrollElement.firstElementChild
    if (contentElement) {
      resizeObserver.observe(contentElement)
    }

    scrollElement.addEventListener('scroll', updateHiddenBottomContent, {
      passive: true,
    })

    return () => {
      resizeObserver.disconnect()
      scrollElement.removeEventListener('scroll', updateHiddenBottomContent)
    }
  }, [bottomOffsetPx, expandedIntentionId, intentions])

  const scrollMaskStyle = hasHiddenBottomContent
    ? {
        WebkitMaskImage: `linear-gradient(to bottom, #000 calc(100% - ${HALLWAY_INTENTIONS_BOTTOM_FADE_PX}px), transparent 100%)`,
        maskImage: `linear-gradient(to bottom, #000 calc(100% - ${HALLWAY_INTENTIONS_BOTTOM_FADE_PX}px), transparent 100%)`,
      }
    : undefined

  return (
    <div
      data-talk-settings-dead-space="true"
      className={`absolute inset-x-0 top-[clamp(96px,14vh,152px)] z-30 flex justify-center px-6 ${
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      style={{ bottom: bottomOffsetPx }}
    >
      <section
        data-talk-settings-region="true"
        ref={scrollAreaRef}
        className="h-full w-full max-w-[540px] overflow-y-auto overscroll-contain pb-6 font-serif text-[#e7e1d7]"
        style={scrollMaskStyle}
      >
        <div className="min-h-full">
          <div className="mb-7 flex items-center justify-between">
            <h2 className="m-0 text-[13px] font-normal uppercase tracking-[0.16em] text-[#9da9a8]">
              Intentions
            </h2>
            <p className="m-0 font-sans text-[10px] font-medium uppercase tracking-[0.16em] text-[#78858c]">
              {intentions.length} held
            </p>
          </div>

          <div>
            {intentions.map((intention, index) => {
              const expanded = expandedIntentionId === intention.id
              const highlighted = highlightedIntentionId === intention.id
              return (
                <div key={intention.id}>
                  {index > 0 ? (
                    <div
                      className={`mx-2 h-px ${
                        highlighted ? 'bg-[#88bde8]/20' : 'bg-white/[0.06]'
                      }`}
                    />
                  ) : null}
                  <article
                    className={`relative cursor-pointer px-2 py-5 transition duration-300 ${
                      highlighted
                        ? 'rounded-2xl bg-[#88bde8]/[0.055] pl-5 pr-4 shadow-[inset_0_0_0_1px_rgba(136,189,232,0.12)]'
                        : ''
                    }`}
                    onClick={() => {
                      if (expanded) {
                        setExpandedIntentionId(null)
                      } else {
                        setExpandedIntentionId(intention.id)
                      }
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p
                        className={`m-0 text-[17px] leading-[1.6] transition-colors duration-200 ${
                          highlighted ? 'text-[#fbf4e8]' : 'text-[#f0ebe3]'
                        }`}
                      >
                        {intention.title}
                      </p>
                      <ChevronDown
                        className={`mt-1.5 size-3.5 flex-none text-[#5a636d] transition-transform duration-200 ${
                          expanded ? 'rotate-180' : ''
                        }`}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </div>
                    <p className="m-0 mt-[5px] text-[12.5px] italic leading-5 tracking-[0.01em] text-[#7a8580]">
                      {getHallwayIntentionMeta(intention)}
                    </p>

                    {expanded ? (
                      <div className="mt-5 flex flex-col gap-4 border-l border-[rgba(122,172,202,0.25)] pl-4">
                        {intention.holdingNote ? (
                          <div>
                            <p className="m-0 text-[12px] italic tracking-[0.02em] text-[#7a8a86]">
                              marble is holding
                            </p>
                            <p className="m-0 mt-1 font-sans text-[14px] italic leading-[1.6] text-[#96afa8]">
                              {intention.holdingNote}
                            </p>
                          </div>
                        ) : null}

                        {intention.details.length > 0 ? (
                          <div className="space-y-1.5">
                            {intention.details.map((detail) => (
                              <p
                                key={detail}
                                className="m-0 font-sans text-[13px] italic leading-[1.55] text-[#7a827d]"
                              >
                                - {detail}
                              </p>
                            ))}
                          </div>
                        ) : null}

                        <div className="flex gap-3 pt-1">
                          <button
                            type="button"
                            className="rounded-lg border border-[#88bde8]/18 bg-[#88bde8]/12 px-3 py-2 font-sans text-[12px] font-semibold text-[#d8ebf3] transition hover:border-[#88bde8]/32 hover:bg-[#88bde8]/18 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7aaccc]/60"
                            onClick={(event) => {
                              event.stopPropagation()
                              onRunMove(intention)
                            }}
                          >
                            Run first move
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </article>
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}
