import {
  ArrowLeft,
  Check,
  GripHorizontal,
  Image,
  RotateCcw,
  X,
} from 'lucide-react'
import {
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  DEFAULT_TALK_PROTOTYPE_PALETTE,
  TALK_BACKGROUND_OPTIONS,
  TALK_PALETTE_PRESETS,
  TALK_PROTOTYPE_PALETTE_CSS_VARIABLES,
  type TalkPrototypePalette,
} from './palette-model'

const TALK_PALETTE_PANEL_VIEWPORT_MARGIN_PX = 12

function cssColorToHex(color: string): string {
  if (/^#[0-9a-f]{6}$/i.test(color)) {
    return color
  }
  const rgbaMatch = color.match(
    /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/,
  )
  if (rgbaMatch) {
    const [, r, g, b] = rgbaMatch
    return `#${Number(r).toString(16).padStart(2, '0')}${Number(g).toString(16).padStart(2, '0')}${Number(b).toString(16).padStart(2, '0')}`
  }
  return '#000000'
}

type TalkPalettePanelDragState = {
  pointerId: number
  startClientX: number
  startClientY: number
  originX: number
  originY: number
  minX: number
  maxX: number
  minY: number
  maxY: number
}

const TALK_PROTOTYPE_PALETTE_FIELDS: Array<{
  id: keyof TalkPrototypePalette
  label: string
}> = [
  { id: 'sideCards', label: 'Side cards' },
  { id: 'activeCards', label: 'Active cards' },
  { id: 'widgets', label: 'Widgets' },
  { id: 'inputBar', label: 'Input bar' },
  { id: 'taskComposer', label: 'Task input' },
  { id: 'taskComposerTextMuted', label: 'Task input muted text' },
  {
    id: 'composerSendDisabledBackground',
    label: 'Send disabled',
  },
  {
    id: 'composerSendDisabledText',
    label: 'Send disabled arrow',
  },
  { id: 'composerSendBackground', label: 'Send active' },
  { id: 'composerSendText', label: 'Send active arrow' },
  { id: 'taskPanels', label: 'Task panels' },
  { id: 'toolIconWells', label: 'Tool icon wells' },
  { id: 'toolIconWellsHover', label: 'Tool icon hover' },
  { id: 'widgetText', label: 'Widget text' },
  { id: 'widgetBorder', label: 'Widget border' },
  { id: 'toolInventoryBorder', label: 'Tool inventory border' },
  { id: 'sideCardBorder', label: 'Side border' },
  { id: 'activeCardBorder', label: 'Active border' },
  { id: 'inputBarBorder', label: 'Input border' },
  { id: 'modeDiscussText', label: 'Discuss mode' },
  { id: 'modeGoText', label: 'Go mode' },
  { id: 'cardText', label: 'Card text' },
  { id: 'cardTextMuted', label: 'Card text muted' },
  { id: 'cardLinkText', label: 'Card links' },
]

const ALL_PALETTE_KEYS = Object.keys(
  TALK_PROTOTYPE_PALETTE_CSS_VARIABLES,
) as Array<keyof TalkPrototypePalette>

function palettesMatch(
  first: TalkPrototypePalette,
  second: TalkPrototypePalette,
) {
  return ALL_PALETTE_KEYS.every(
    (key) => first[key] === second[key],
  )
}

export function TalkPalettePanel({
  initialBackground,
  initialPalette,
  onBackgroundChange,
  onColorChange,
  onClose,
}: {
  initialBackground: string
  initialPalette: TalkPrototypePalette
  onBackgroundChange: (background: string) => void
  onColorChange: (id: keyof TalkPrototypePalette, color: string) => void
  onClose: () => void
}) {
  const [background, setBackground] = useState(initialBackground)
  const [palette, setPalette] = useState(initialPalette)
  const [view, setView] = useState<'colors' | 'backgrounds'>('colors')
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const dragStateRef = useRef<TalkPalettePanelDragState | null>(null)
  const panelRef = useRef<HTMLElement | null>(null)

  function handleDragStart(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) {
      return
    }

    const panel = panelRef.current
    if (!panel) {
      return
    }

    const rect = panel.getBoundingClientRect()
    dragStateRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      originX: position.x,
      originY: position.y,
      minX:
        position.x + TALK_PALETTE_PANEL_VIEWPORT_MARGIN_PX - rect.left,
      maxX:
        position.x +
        window.innerWidth -
        TALK_PALETTE_PANEL_VIEWPORT_MARGIN_PX -
        rect.right,
      minY:
        position.y + TALK_PALETTE_PANEL_VIEWPORT_MARGIN_PX - rect.top,
      maxY:
        position.y +
        window.innerHeight -
        TALK_PALETTE_PANEL_VIEWPORT_MARGIN_PX -
        rect.bottom,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handleDragMove(event: ReactPointerEvent<HTMLDivElement>) {
    const dragState = dragStateRef.current
    if (!dragState || dragState.pointerId !== event.pointerId) {
      return
    }

    setPosition({
      x: Math.min(
        dragState.maxX,
        Math.max(
          dragState.minX,
          dragState.originX + event.clientX - dragState.startClientX,
        ),
      ),
      y: Math.min(
        dragState.maxY,
        Math.max(
          dragState.minY,
          dragState.originY + event.clientY - dragState.startClientY,
        ),
      ),
    })
  }

  function handleDragEnd(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragStateRef.current?.pointerId !== event.pointerId) {
      return
    }

    dragStateRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function handleReset() {
    applyPalette(DEFAULT_TALK_PROTOTYPE_PALETTE)
  }

  function applyPalette(nextPalette: TalkPrototypePalette) {
    const paletteCopy = { ...nextPalette }
    setPalette(paletteCopy)
    ALL_PALETTE_KEYS.forEach((key) => {
      onColorChange(key, paletteCopy[key])
    })
  }

  function handleFieldChange(id: keyof TalkPrototypePalette, value: string) {
    setPalette((current) => ({ ...current, [id]: value }))
    onColorChange(id, value)
  }

  function handleBackgroundChange(value: string) {
    setBackground(value)
    onBackgroundChange(value)
  }

  const activePresetId = TALK_PALETTE_PRESETS.find((preset) =>
    palettesMatch(palette, preset.colors),
  )?.id

  return (
    <section
      ref={panelRef}
      aria-label="Talk color palette"
      className="absolute right-16 top-1/2 z-[70] flex max-h-[calc(100vh-24px)] w-64 flex-col overflow-hidden rounded-[22px] border border-white/12 bg-[rgba(25,31,38,0.92)] p-4 text-[#e7edf2] shadow-[0_24px_64px_rgba(0,0,0,0.32)] backdrop-blur-2xl"
      style={{
        transform: `translate3d(${position.x}px, calc(-50% + ${position.y}px), 0)`,
      }}
    >
      <div
        className="mb-3 flex touch-none cursor-grab items-start gap-2 rounded-xl px-1 active:cursor-grabbing"
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
      >
        <GripHorizontal className="mt-0.5 size-4 shrink-0 text-[#7f91a1]" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#b8c5d0]">
            {view === 'colors' ? 'Prototype colors' : 'Background colors'}
          </p>
          <p className="mt-1 text-[11px] leading-4 text-[#7f91a1]">
            {view === 'colors' ? 'Live HEX colors.' : 'Static CSS only.'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Close Talk color palette"
          title="Close"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onClose}
          className="grid size-7 shrink-0 place-items-center rounded-full text-[#9eacb8] transition hover:bg-white/[0.08] hover:text-white"
        >
          <X className="size-4" />
        </button>
      </div>
      {view === 'colors' ? (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2">
            {TALK_PALETTE_PRESETS.map((preset) => {
              const active = activePresetId === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applyPalette(preset.colors)}
                  className={`h-9 rounded-xl border text-[11px] font-semibold transition ${
                    active
                      ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-strong)] text-[color:var(--talk-accent-text)]'
                      : 'border-white/10 text-[#b8c5d0] hover:border-white/20 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
            <div className="flex flex-col gap-1">
              {TALK_PROTOTYPE_PALETTE_FIELDS.map((field) => {
                const value = palette[field.id]
                return (
                  <label
                    key={field.id}
                    className="flex h-11 items-center justify-between gap-2 rounded-xl px-2 transition hover:bg-white/[0.055]"
                  >
                    <span className="shrink-0 text-[12px] font-medium text-[#d7e1ea]">
                      {field.label}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={value}
                        aria-label={`${field.label} value`}
                        onChange={(event) =>
                          handleFieldChange(field.id, event.currentTarget.value)
                        }
                        className="w-[90px] rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-1 text-right font-mono text-[10px] uppercase text-[#9eacb8] outline-none focus:border-[color:var(--talk-accent-border)]"
                      />
                      <input
                        type="color"
                        value={cssColorToHex(value)}
                        aria-label={`${field.label} color picker`}
                        onInput={(event) =>
                          handleFieldChange(
                            field.id,
                            event.currentTarget.value.toUpperCase(),
                          )
                        }
                        className="h-7 w-8 cursor-pointer rounded-md border border-white/12 bg-transparent p-0.5"
                      />
                    </span>
                  </label>
                )
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-white/10 text-[11px] font-semibold text-[#b8c5d0] transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
          >
            <RotateCcw className="size-3.5" />
            Reset colors
          </button>
          <button
            type="button"
            onClick={() => setView('backgrounds')}
            className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-white/10 text-[11px] font-semibold text-[#b8c5d0] transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
          >
            <Image className="size-3.5" />
            BG colors
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setView('colors')}
            className="mb-3 flex h-8 w-fit items-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold text-[#9eacb8] transition hover:bg-white/[0.07] hover:text-white"
          >
            <ArrowLeft className="size-3.5" />
            All colors
          </button>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
            {(['solid', 'gradient'] as const).map((kind) => (
              <div key={kind} className="mb-4 last:mb-0">
                <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7f91a1]">
                  {kind === 'solid' ? 'Solid' : 'Static gradients'}
                </p>
                <div className="flex flex-col gap-2">
                  {TALK_BACKGROUND_OPTIONS.filter(
                    (option) => option.kind === kind,
                  ).map((option) => {
                    const active = background === option.value
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleBackgroundChange(option.value)}
                        className={`flex min-h-12 items-center gap-3 rounded-xl border p-2 text-left transition ${
                          active
                            ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-strong)]'
                            : 'border-white/10 hover:border-white/20 hover:bg-white/[0.07]'
                        }`}
                      >
                        <span
                          className="h-8 w-12 shrink-0 rounded-lg border border-white/15 shadow-inner"
                          style={{ background: option.value }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-semibold text-[#d7e1ea]">
                            {option.label}
                          </span>
                          {option.kind === 'solid' ? (
                            <span className="mt-0.5 block font-mono text-[9px] uppercase text-[#7f91a1]">
                              {option.value}
                            </span>
                          ) : null}
                        </span>
                        {active ? (
                          <Check className="size-4 shrink-0 text-[color:var(--talk-accent-text)]" />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
