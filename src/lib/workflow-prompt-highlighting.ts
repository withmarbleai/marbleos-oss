export type PromptKeywordContextGroup = {
  name: string
  tools: Array<{
    name?: string
    displayName?: string
    description?: string | null
  }>
}

const PROMPT_KEYWORD_STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'app',
  'find',
  'for',
  'from',
  'help',
  'in',
  'into',
  'my',
  'of',
  'on',
  'run',
  'show',
  'that',
  'the',
  'then',
  'this',
  'to',
  'use',
  'using',
  'with',
  'workflow',
])

export function normalizePromptKeywordKey(value: string) {
  return value.trim().toLowerCase()
}

function collectNormalizedToolLabels(groups: PromptKeywordContextGroup[]) {
  const labels = new Set<string>()

  for (const group of groups) {
    for (const tool of group.tools) {
      const rawValues = [tool.name, tool.displayName]
      for (const rawValue of rawValues) {
        if (typeof rawValue !== 'string') {
          continue
        }

        const normalized = normalizePromptKeywordKey(rawValue)
        if (normalized) {
          labels.add(normalized)
        }
      }
    }
  }

  return labels
}

function isLikelyToolIdentifier(value: string) {
  const normalized = normalizePromptKeywordKey(value)
  return /^(get|list|find|search|fetch|retrieve|read|create|update|delete|remove|add|send|post|run|scrape|analyze)_[a-z0-9]+(?:_[a-z0-9]+)+$/.test(
    normalized,
  )
}

export function filterPromptKeywordsForContext(
  keywords: string[],
  groups: PromptKeywordContextGroup[],
) {
  const toolNames = collectNormalizedToolLabels(groups)

  return keywords.filter((keyword) => {
    const normalized = normalizePromptKeywordKey(keyword)
    return !toolNames.has(normalized) && !isLikelyToolIdentifier(keyword)
  })
}

export function sanitizePromptKeywords(text: string, keywords: string[]) {
  if (!text || keywords.length === 0) {
    return []
  }

  const lowerText = text.toLowerCase()
  const seen = new Set<string>()
  const normalized: Array<{ value: string; index: number }> = []

  for (const keyword of keywords) {
    const rawValue = keyword.trim()
    if (rawValue.length < 2) {
      continue
    }

    let value = rawValue
    let index = text.indexOf(value)

    if (index === -1) {
      index = lowerText.indexOf(rawValue.toLowerCase())
      if (index === -1) {
        continue
      }
      value = text.slice(index, index + rawValue.length)
    }

    const signature = value.toLowerCase()
    if (
      PROMPT_KEYWORD_STOPWORDS.has(signature) ||
      seen.has(signature) ||
      isLikelyToolIdentifier(value)
    ) {
      continue
    }

    seen.add(signature)
    normalized.push({ value, index })
  }

  return normalized
    .sort((a, b) => a.index - b.index || b.value.length - a.value.length)
    .map((entry) => entry.value)
    .slice(0, 10)
}

export function detectPromptKeywordsFallback(
  text: string,
  groups: PromptKeywordContextGroup[],
) {
  if (!text.trim()) {
    return []
  }

  const candidates: string[] = []
  const toolNames = collectNormalizedToolLabels(groups)
  const addCandidate = (value?: string | null) => {
    if (!value) return
    if (toolNames.has(normalizePromptKeywordKey(value))) return
    if (isLikelyToolIdentifier(value)) return
    candidates.push(value)
  }

  for (const group of groups) {
    addCandidate(group.name)
  }

  for (const match of text.matchAll(/\b(?:https?:\/\/|www\.)\S+\b/gi)) {
    addCandidate(match[0])
  }

  for (const match of text.matchAll(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi)) {
    addCandidate(match[0])
  }

  for (const match of text.matchAll(/(^|[\s(])([#@][a-z0-9_.-]{2,})\b/gi)) {
    addCandidate(match[2])
  }

  for (const match of text.matchAll(/\b[a-z0-9]+(?:_[a-z0-9]+){1,}\b/gi)) {
    addCandidate(match[0])
  }

  for (const match of text.matchAll(/\b([a-z0-9][a-z0-9._-]{2,})\s+(subreddit|channel|calendar|workspace|repo|repository|board|base|server|document|doc|file)\b/gi)) {
    addCandidate(match[1])
  }

  for (const match of text.matchAll(/\b(today|tomorrow|tonight|this week|next week|\d{4}-\d{2}-\d{2}|\d{1,2}(?::\d{2})?\s?(?:am|pm))\b/gi)) {
    addCandidate(match[0])
  }

  return sanitizePromptKeywords(text, candidates)
}
