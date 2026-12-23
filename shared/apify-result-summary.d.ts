export function formatApifyResultCount(
  count: number,
  singular: string,
  plural?: string,
): string

export function joinApifyResultCounts(
  counts: Array<string | null | undefined | false>,
): string

export function countDistinctApifyResultValues<T>(
  results: T[],
  readValue: (result: T) => unknown,
): number

export function readApifyResultSummary(result: unknown): string | null
