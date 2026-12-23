import { readMcpStructuredContent } from './mcp-tool-result.js'

const NUMBER_FORMATTER = new Intl.NumberFormat('en-US')

function normalizeCount(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : null
}

export function formatApifyResultCount(count, singular, plural = `${singular}s`) {
  const normalizedCount = normalizeCount(count)
  if (normalizedCount === null) {
    throw new Error('Apify result summary counts must be non-negative integers.')
  }

  return `${NUMBER_FORMATTER.format(normalizedCount)} ${
    normalizedCount === 1 ? singular : plural
  }`
}

export function joinApifyResultCounts(counts) {
  return counts.filter(Boolean).join(', ')
}

export function countDistinctApifyResultValues(results, readValue) {
  const values = new Set()

  for (const result of results) {
    const value = readValue(result)
    if (typeof value === 'string' && value.trim()) {
      values.add(value.trim().toLowerCase())
    }
  }

  return values.size
}

export function readApifyResultSummary(result) {
  const structuredContent = readMcpStructuredContent(result)
  const summary = structuredContent?.resultSummary

  return typeof summary === 'string' && summary.trim() ? summary.trim() : null
}
