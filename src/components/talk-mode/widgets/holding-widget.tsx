import { ChevronDown, GripHorizontal } from 'lucide-react'
import type { PointerEvent as ReactPointerEvent } from 'react'

import type { HallwayIntentionItem } from '../../hallway-mode/model'
import { TALK_HOLDING_WIDGET_COLLAPSED_COUNT } from './holding-widget-layout'

type TalkHoldingWidgetProps = {
  intentions: HallwayIntentionItem[]
  expanded: boolean
  disabled: boolean
  dragging: boolean
  freshIntentionId: string | null
  focusedIntentionId: string | null
  onToggleExpanded: () => void
  onIntentionClick: (intention: HallwayIntentionItem) => void
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
}

function getHoldingMeta(intention: HallwayIntentionItem) {
  if (!intention.dueText) {
    return 'For later'
  }

  return `Due ${intention.dueText.replace(/\s+-\s+[A-Z][a-z]{2}\s+\d{1,2}$/, '')}`
}

export function TalkHoldingWidget({
  intentions,
  expanded,
  disabled,
  dragging,
  freshIntentionId,
  focusedIntentionId,
  onToggleExpanded,
  onIntentionClick,
  onPointerDown,
}: TalkHoldingWidgetProps) {
  const visibleIntentions = expanded
    ? intentions
    : intentions.slice(0, TALK_HOLDING_WIDGET_COLLAPSED_COUNT)
  const hasOverflow = intentions.length > TALK_HOLDING_WIDGET_COLLAPSED_COUNT

  return (
    <section
      className={`w-full overflow-hidden rounded-[26px] border border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)] shadow-[0_18px_48px_var(--talk-foreground-shadow)] backdrop-blur-2xl transition ${
        dragging ? 'brightness-[1.06]' : ''
      }`}
      data-testid="talk-holding-widget"
    >
      <div
        className={`flex h-11 touch-none items-center justify-between gap-2 border-b border-[color:var(--talk-widget-border)] px-3.5 ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        onPointerDown={onPointerDown}
      >
        <div className="flex min-w-0 items-center gap-2">
          <GripHorizontal className="size-3.5 shrink-0 text-[color:var(--talk-widget-control-text)]" />
          <p className="truncate text-[11px] font-semibold uppercase tracking-[0.2em] text-[color:var(--talk-widget-heading-text)]">
            Holding
          </p>
          {intentions.length > 0 ? (
            <span className="grid h-5 min-w-5 place-items-center rounded-full border border-[color:var(--talk-widget-border)] bg-[color:var(--talk-foreground-inner-background)] px-1 text-[10px] font-semibold text-[color:var(--talk-widget-heading-text)]">
              {intentions.length}
            </span>
          ) : null}
        </div>
        {hasOverflow ? (
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onToggleExpanded}
            className="grid size-7 shrink-0 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-widget-header-control-hover)] hover:text-[color:var(--talk-widget-heading-text)]"
            aria-label={expanded ? 'Show fewer held items' : 'Show all held items'}
            title={expanded ? 'Show fewer held items' : 'Show all held items'}
          >
            <ChevronDown
              className={`size-4 transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        ) : null}
      </div>

      <div className="flex flex-col gap-1 px-3.5 py-3">
        {visibleIntentions.length > 0 ? (
          visibleIntentions.map((intention) => {
            const fresh = freshIntentionId === intention.id
            const focused = focusedIntentionId === intention.id
            return (
              <button
                key={intention.id}
                type="button"
                disabled={disabled}
                onClick={() => onIntentionClick(intention)}
                aria-current={focused ? 'true' : undefined}
                data-focused={focused ? 'true' : undefined}
                className={`group/holding-row flex min-h-[54px] min-w-0 items-start rounded-[14px] border px-2.5 py-2.5 text-left transition disabled:opacity-45 ${
                  focused
                    ? 'border-[#88bde8]/40 bg-[#88bde8]/10 shadow-[0_0_18px_rgba(83,157,210,0.12)]'
                    : fresh
                    ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)] shadow-[0_0_18px_var(--talk-accent-shadow)]'
                    : 'border-transparent hover:border-[color:var(--talk-foreground-inner-border)] hover:bg-[color:var(--talk-foreground-inner-background-hover)]'
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span
                    className="line-clamp-2 break-words text-[12.5px] font-semibold leading-4 text-[color:var(--talk-widget-body-text)]"
                    title={intention.title}
                  >
                    {intention.title}
                  </span>
                  <span className="mt-1 block truncate text-[11px] leading-4 text-[color:var(--talk-widget-secondary-text)]">
                    {focused ? 'Talking with Marble' : getHoldingMeta(intention)}
                  </span>
                </span>
              </button>
            )
          })
        ) : (
          <div className="flex min-h-[54px] items-center rounded-[14px] px-2.5 text-[12px] leading-5 text-[color:var(--talk-widget-secondary-text)]">
            Nothing held yet
          </div>
        )}
      </div>
    </section>
  )
}
