import { Check, ChevronDown, LoaderCircle } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { CODEX_REASONING_EFFORTS } from '../../shared/codex-reasoning-effort.js'

const REASONING_EFFORT_LABELS: Record<CodexReasoningEffort, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
}

const REASONING_EFFORT_DESCRIPTIONS: Record<CodexReasoningEffort, string> = {
  low: 'Low is fastest and uses lighter reasoning.',
  medium: 'Medium balances speed and reasoning quality.',
  high: 'High uses more reasoning for harder tasks.',
  xhigh: 'Extra high uses the most reasoning and may take longer.',
}

type CodexReasoningEffortSelectProps = {
  value: CodexReasoningEffort
  disabled?: boolean
  onOpen?: () => void
  onChange: (effort: CodexReasoningEffort) => Promise<void>
}

export function CodexReasoningEffortSelect({
  value,
  disabled = false,
  onOpen,
  onChange,
}: CodexReasoningEffortSelectProps) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const listboxId = useId()

  useEffect(() => {
    if (!open) {
      return
    }

    optionRefs.current[activeIndex]?.focus()
  }, [activeIndex, open])

  useEffect(() => {
    if (!open) {
      return
    }

    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  function openPicker() {
    onOpen?.()
    const selectedIndex = CODEX_REASONING_EFFORTS.indexOf(value)
    setActiveIndex(selectedIndex)
    setOpen(true)
  }

  function closePicker() {
    setOpen(false)
    triggerRef.current?.focus()
  }

  function moveFocus(nextIndex: number) {
    const optionCount = CODEX_REASONING_EFFORTS.length
    setActiveIndex((nextIndex + optionCount) % optionCount)
  }

  async function handleChange(effort: CodexReasoningEffort) {
    closePicker()
    setSaveError('')
    if (effort === value) {
      return
    }

    setSaving(true)
    try {
      await onChange(effort)
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Unable to update the reasoning effort.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="mb-2">
        <p className="text-sm font-medium text-[#e4e8ed]">GPT reasoning</p>
        <p className="mt-0.5 text-xs leading-5 text-[#8796a3]">
          Choose how much reasoning GPT uses for each task
        </p>
      </div>
      <div
        ref={containerRef}
        data-modal-escape-owner={open ? 'true' : undefined}
        className="relative"
      >
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled || saving}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              openPicker()
            } else if (event.key === 'Escape' && open) {
              event.preventDefault()
              event.stopPropagation()
              closePicker()
            }
          }}
          onClick={() => {
            if (open) {
              setOpen(false)
            } else {
              openPicker()
            }
          }}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-label="Default GPT reasoning effort"
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/20 px-3 py-2.5 text-left text-sm font-medium text-[#e4e8ed] transition hover:bg-white/[0.055] focus:outline-none focus:ring-1 focus:ring-[#7aacca]/40 disabled:opacity-55"
        >
          <span>{REASONING_EFFORT_LABELS[value]}</span>
          <span className="grid size-5 shrink-0 place-items-center">
            {saving ? (
              <LoaderCircle className="size-4 animate-spin text-[#7aacca]" />
            ) : (
              <ChevronDown
                className={`size-4 text-[#7e909f] transition ${
                  open ? 'rotate-180' : ''
                }`}
              />
            )}
          </span>
        </button>
        {open ? (
          <div
            id={listboxId}
            role="listbox"
            aria-label="GPT reasoning options"
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                moveFocus(activeIndex + 1)
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                moveFocus(activeIndex - 1)
              } else if (event.key === 'Home') {
                event.preventDefault()
                moveFocus(0)
              } else if (event.key === 'End') {
                event.preventDefault()
                moveFocus(CODEX_REASONING_EFFORTS.length - 1)
              } else if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                closePicker()
              } else if (event.key === 'Tab') {
                setOpen(false)
              }
            }}
            className="absolute left-0 right-0 top-[calc(100%+8px)] z-20 overflow-hidden rounded-xl border border-white/10 bg-[rgba(18,22,28,0.98)] p-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.42)] backdrop-blur-xl"
          >
            {CODEX_REASONING_EFFORTS.map((effort, index) => {
              const selected = effort === value

              return (
                <button
                  key={effort}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  ref={(element) => {
                    optionRefs.current[index] = element
                  }}
                  tabIndex={activeIndex === index ? 0 : -1}
                  onFocus={() => setActiveIndex(index)}
                  onClick={() => void handleChange(effort)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${
                    selected
                      ? 'bg-[rgba(59,107,138,0.2)] text-[#eef6fb]'
                      : 'text-[#dce5ed] hover:bg-white/8'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {REASONING_EFFORT_LABELS[effort]}
                  </span>
                  {selected ? (
                    <Check className="size-4 shrink-0 text-[#7aacca]" />
                  ) : null}
                </button>
              )
            })}
          </div>
        ) : null}
      </div>
      {saveError ? (
        <p role="alert" className="mt-2 text-xs leading-5 text-red-300">
          {saveError}
        </p>
      ) : (
        <p className="mt-2 text-xs leading-5 text-[#8796a3]">
          {REASONING_EFFORT_DESCRIPTIONS[value]}
        </p>
      )}
    </div>
  )
}
