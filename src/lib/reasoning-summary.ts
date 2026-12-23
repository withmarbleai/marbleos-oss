export function readReasoningSummary(value: unknown) {
  return Array.isArray(value)
    ? value.filter((part): part is string => typeof part === 'string')
    : []
}

export function appendReasoningSummaryDelta(
  summary: string[],
  summaryIndex: number,
  delta: string,
) {
  const nextSummary = [...summary]
  nextSummary[summaryIndex] = (nextSummary[summaryIndex] ?? '') + delta
  return nextSummary
}
