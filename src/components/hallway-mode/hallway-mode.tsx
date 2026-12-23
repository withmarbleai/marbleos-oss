import { LoaderCircle, Play, X } from 'lucide-react'

import { HallwayIntentions } from './intentions'
import type {
  HallwayActionPanelState,
  HallwayIntentionItem,
} from './model'

type HallwayModeProps = {
  intentions: HallwayIntentionItem[]
  bottomOffsetPx: number
  interactive: boolean
  actionPanel: HallwayActionPanelState | null
  onDismissActionPanel: () => void
  onRunMove: (intention: HallwayIntentionItem) => void
  onRunActionPanel: (
    actionPanel: Extract<HallwayActionPanelState, { status: 'ready' }>,
  ) => void
}

export function HallwayMode({
  intentions,
  bottomOffsetPx,
  interactive,
  actionPanel,
  onDismissActionPanel,
  onRunMove,
  onRunActionPanel,
}: HallwayModeProps) {
  return (
    <>
      {actionPanel ? (
        <HallwayActionPanel
          actionPanel={actionPanel}
          onDismiss={onDismissActionPanel}
          onRun={() => {
            if (actionPanel.status === 'ready') {
              onRunActionPanel(actionPanel)
            }
          }}
        />
      ) : null}

      <HallwayIntentions
        intentions={intentions}
        bottomOffsetPx={bottomOffsetPx}
        interactive={interactive}
        highlightedIntentionId={actionPanel?.intention.id}
        onRunMove={onRunMove}
      />
    </>
  )
}

type HallwayActionPanelProps = {
  actionPanel: HallwayActionPanelState
  onDismiss: () => void
  onRun: () => void
}

function HallwayActionPanel({
  actionPanel,
  onDismiss,
  onRun,
}: HallwayActionPanelProps) {
  const { intention } = actionPanel
  const panel = actionPanel.status === 'ready' || actionPanel.status === 'running'
    ? actionPanel.panel
    : null
  const running = actionPanel.status === 'running'
  const loading = actionPanel.status === 'loading'
  const errorMessage =
    actionPanel.status === 'error' ? actionPanel.message : null

  return (
    <aside
      data-talk-settings-region="true"
      className="pointer-events-auto absolute left-[clamp(18px,2.2vw,30px)] top-[clamp(168px,22vh,218px)] z-40 w-[min(334px,calc(100vw-40px))] rounded-2xl border border-[#88bde8]/20 bg-[rgba(26,31,38,0.9)] px-5 pb-5 pt-4 text-left shadow-[0_22px_70px_rgba(0,0,0,0.34)] backdrop-blur-2xl"
    >
      <div className="mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <p className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9faeb7]">
            Marble idea
          </p>
          <span
            className="size-[5px] rounded-full bg-[#88bde8]"
            aria-hidden="true"
          />
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="-mr-1 grid size-7 place-items-center rounded-md text-[#818b96] transition hover:bg-white/[0.06] hover:text-[#c8d2dc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7aaccc]/60"
          aria-label="Dismiss Marble idea"
          title="Dismiss Marble idea"
        >
          <X className="size-4" strokeWidth={1.8} />
        </button>
      </div>

      <p className="m-0 font-serif text-[24px] leading-[1.2] text-[#eee8df]">
        {panel?.panelTitle ?? intention.title}
      </p>

      <p className="m-0 mt-3 font-serif text-[13.5px] italic leading-5 text-[#8b9698]">
        {panel?.timingLine ??
          (intention.dueText ? `due ${intention.dueText}` : 'held for later')}
      </p>

      <div className="mt-5 border-l border-[#88bde8]/25 pl-4">
        <p className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7f91a1]">
          Marble is holding
        </p>
        <p className="m-0 mt-2 font-serif text-[14px] leading-[1.6] text-[#aeb8b7]">
          {panel?.holdingLine || intention.holdingNote}
        </p>
      </div>

      <div className="mt-5">
        <p className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7f91a1]">
          First step
        </p>
        <p className="m-0 mt-2 font-serif text-[14px] leading-[1.6] text-[#d6d1c8]">
          {loading
            ? 'Thinking through the cleanest first move...'
            : errorMessage ?? panel?.firstStep ?? 'Ready when you want to run it.'}
        </p>
      </div>

      {loading ? (
        <div className="mt-5 flex items-center gap-2 font-sans text-[12px] text-[#91a6b3]">
          <LoaderCircle className="size-3.5 animate-spin" />
          Preparing action...
        </div>
      ) : null}

      <div className="mt-6 flex flex-col gap-2">
        <button
          type="button"
          disabled={!panel || running}
          onClick={onRun}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#88bde8]/20 bg-[#88bde8]/12 px-4 font-sans text-[14px] font-semibold text-[#edf7fb] transition hover:border-[#88bde8]/35 hover:bg-[#88bde8]/18 disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7aaccc]/60"
        >
          {running ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Play className="size-4" />
          )}
          {running ? 'Starting...' : 'Run now'}
        </button>

        <button
          type="button"
          disabled={running}
          onClick={onDismiss}
          className="self-start rounded-md px-1 py-1 font-sans text-[13.5px] font-semibold text-[#d4d7da] transition hover:bg-white/[0.05] hover:text-white disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7aaccc]/60"
        >
          not now
        </button>
      </div>
    </aside>
  )
}

export { HallwayIntentionsRailBadge } from './intentions'
