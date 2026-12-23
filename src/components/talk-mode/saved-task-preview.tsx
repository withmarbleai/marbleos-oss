import { useMemo, useState } from 'react'
import {
  applyWorkflowSimpleViewSlotValues,
  resolveWorkflowSimpleViewSlots,
  type ResolvedWorkflowSimpleViewSlot,
} from '../../lib/workflow-simple-view'

export type SavedTaskPreviewTask = {
  title: string
  description?: string
  prompt: string
  simpleView?: ScheduledTaskSimpleView
}

export type SavedTaskPreviewChange = {
  prompt: string
  simpleView?: ScheduledTaskSimpleView
}

function buildSimpleViewFromSlots(
  summary: string,
  slots: ResolvedWorkflowSimpleViewSlot[],
): ScheduledTaskSimpleView | undefined {
  if (!summary.trim() && slots.length === 0) {
    return undefined
  }

  return {
    summary,
    slots: slots.map((slot) => ({
      id: slot.id,
      label: slot.label,
      text: slot.value,
    })),
  }
}

export function SavedTaskPreviewEditor({
  task,
  hideSummary = false,
  onChange,
}: {
  task: SavedTaskPreviewTask
  hideSummary?: boolean
  onChange?: (change: SavedTaskPreviewChange) => void
}) {
  const [rawVisible, setRawVisible] = useState(false)
  const [simpleSlots, setSimpleSlots] = useState<ResolvedWorkflowSimpleViewSlot[]>(
    () => resolveWorkflowSimpleViewSlots(task.prompt, task.simpleView?.slots ?? []),
  )
  const simpleSummary =
    task.simpleView?.summary.trim() ||
    task.description?.trim() ||
    'This shortcut runs the prompt with its current values.'

  const simplePrompt = useMemo(() => {
    if (simpleSlots.length === 0) {
      return task.prompt
    }

    return applyWorkflowSimpleViewSlotValues(task.prompt, simpleSlots)
  }, [simpleSlots, task.prompt])

  function updateSlotValue(slotId: string, value: string) {
    const nextSlots = simpleSlots.map((slot) =>
      slot.id === slotId ? { ...slot, value } : slot,
    )
    const nextPrompt =
      nextSlots.length > 0
        ? applyWorkflowSimpleViewSlotValues(task.prompt, nextSlots)
        : task.prompt

    setSimpleSlots(nextSlots)
    onChange?.({
      prompt: nextPrompt,
      simpleView: buildSimpleViewFromSlots(simpleSummary, nextSlots),
    })
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#748492]">
          Shortcut values
        </p>
        <button
          type="button"
          onClick={() => setRawVisible((current) => !current)}
          aria-expanded={rawVisible}
          className="text-[12px] font-medium text-[#667582] underline-offset-4 transition hover:text-[#9fb0bd] hover:underline"
        >
          {rawVisible ? 'Hide prompt' : 'Show prompt'}
        </button>
      </div>

      <div className="mt-3">
        <div className="space-y-3">
          {!hideSummary ? (
            <div className="rounded-xl border border-white/8 bg-[rgba(18,22,28,0.6)] px-3.5 py-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#748492]">
                Summary
              </p>
              <p className="mt-2 whitespace-pre-wrap text-[13px] leading-6 text-[#c4ccd4]">
                {simpleSummary}
              </p>
            </div>
          ) : null}

          <div className="rounded-xl border border-white/8 bg-[rgba(18,22,28,0.6)] px-3.5 py-3">
            {simpleSlots.length > 0 ? (
              <div className="grid gap-3">
                {simpleSlots.map((slot) => (
                  <label key={slot.id} className="grid gap-1.5">
                    <span className="text-[11px] font-medium text-[#8fa1b0]">
                      {slot.label}
                    </span>
                    <input
                      value={slot.value}
                      onChange={(event) => updateSlotValue(slot.id, event.target.value)}
                      className="w-full rounded-xl border border-white/8 bg-[rgba(12,16,20,0.45)] px-3.5 py-3 text-[14px] text-[#d0d6dd] outline-none transition focus:border-[#7aacca]/40"
                    />
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-[12px] leading-5 text-[#7b8794]">
                No editable values were detected for this shortcut yet.
              </p>
            )}
          </div>

          {rawVisible ? (
            <div className="rounded-xl border border-white/8 bg-[rgba(18,22,28,0.6)] px-3.5 py-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#748492]">
                Raw prompt
              </p>
              {task.description ? (
                <p className="mt-2 text-[12px] leading-5 text-[#9fb0bd]">
                  {task.description}
                </p>
              ) : null}
              <p className="mt-3 whitespace-pre-wrap text-[13px] leading-6 text-[#c2ccd6]">
                {simplePrompt}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </>
  )
}
