export type ResolvedWorkflowSimpleViewSlot = WorkflowSimpleViewSlot & {
  start: number
  end: number
  value: string
}

function findSlotOccurrences(prompt: string, text: string) {
  const occurrences: Array<{ start: number; end: number }> = []
  if (!prompt || !text) {
    return occurrences
  }

  let index = 0
  while (index < prompt.length) {
    const start = prompt.indexOf(text, index)
    if (start === -1) {
      break
    }

    occurrences.push({ start, end: start + text.length })
    index = start + text.length
  }

  return occurrences
}

export function resolveWorkflowSimpleViewSlots(
  prompt: string,
  slots: WorkflowSimpleViewSlot[],
) {
  const usedRanges: Array<{ start: number; end: number }> = []

  return slots.reduce<ResolvedWorkflowSimpleViewSlot[]>((resolved, slot) => {
    const occurrences = findSlotOccurrences(prompt, slot.text)
    const nextOccurrence = occurrences.find(
      (occurrence) =>
        !usedRanges.some(
          (usedRange) =>
            occurrence.start < usedRange.end && occurrence.end > usedRange.start,
        ),
    )

    if (!nextOccurrence) {
      return resolved
    }

    usedRanges.push(nextOccurrence)
    resolved.push({
      ...slot,
      ...nextOccurrence,
      value: slot.text,
    })
    return resolved
  }, [])
}

export function applyWorkflowSimpleViewSlotValues(
  prompt: string,
  slots: ResolvedWorkflowSimpleViewSlot[],
) {
  return slots
    .slice()
    .sort((a, b) => b.start - a.start)
    .reduce((currentPrompt, slot) => {
      return `${currentPrompt.slice(0, slot.start)}${slot.value}${currentPrompt.slice(slot.end)}`
    }, prompt)
}
