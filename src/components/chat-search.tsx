import { Search } from 'lucide-react'
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

export type ChatSearchSurface = 'canvas' | 'talk'

export type ChatSearchMatchTarget = {
  threadId: string
  turnId?: string | null
  eventCallId?: string | null
}

export type ChatSearchPart = {
  text: string
  target?: ChatSearchMatchTarget | null
}

export type ChatSearchEntryInput = {
  id: string
  surface: ChatSearchSurface
  title: string
  subtitle: string
  status: 'running' | 'completed' | 'failed'
  activityMs: number
  textParts: ChatSearchPart[]
  threadId: string
  talkCardId?: string
}

export type ChatSearchEntry = ChatSearchEntryInput & {
  searchText: string
}

export type ChatSearchResult = ChatSearchEntry & {
  snippet: string
  snippetMatched: boolean
  score: number
  matchTarget: ChatSearchMatchTarget | null
}

const CHAT_SEARCH_RESULT_LIMIT = 18
const CHAT_SEARCH_SNIPPET_RADIUS = 58

function normalizeChatSearchText(value: string) {
  return value.toLowerCase().replace(/\s+/g, ' ').trim()
}

function getChatSearchTerms(query: string) {
  return normalizeChatSearchText(query).split(' ').filter(Boolean)
}

function compactChatSearchSnippet(value: string, matchIndex: number | null, matchLength: number) {
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (!normalized) {
    return ''
  }

  if (matchIndex === null || matchIndex < 0) {
    return normalized.length > CHAT_SEARCH_SNIPPET_RADIUS * 2
      ? `${normalized.slice(0, CHAT_SEARCH_SNIPPET_RADIUS * 2).trim()}...`
      : normalized
  }

  const start = Math.max(0, matchIndex - CHAT_SEARCH_SNIPPET_RADIUS)
  const end = Math.min(normalized.length, matchIndex + matchLength + CHAT_SEARCH_SNIPPET_RADIUS)
  const prefix = start > 0 ? '...' : ''
  const suffix = end < normalized.length ? '...' : ''
  return `${prefix}${normalized.slice(start, end).trim()}${suffix}`
}

function findEarliestChatSearchTermMatch(
  normalized: string,
  terms: string[],
  fromIndex = 0,
) {
  let matchIndex = -1
  let matchLength = 0

  for (const term of terms) {
    const index = normalized.indexOf(term, fromIndex)
    if (index < 0) {
      continue
    }

    if (
      matchIndex === -1 ||
      index < matchIndex ||
      (index === matchIndex && term.length > matchLength)
    ) {
      matchIndex = index
      matchLength = term.length
    }
  }

  return { matchIndex, matchLength }
}

function getChatSearchSnippet(parts: ChatSearchPart[], terms: string[]) {
  const cleanParts = parts
    .map((part) => ({
      ...part,
      text: part.text.replace(/\s+/g, ' ').trim(),
    }))
    .filter((part) => part.text)

  if (cleanParts.length === 0) {
    return { snippet: '', matched: false, target: null }
  }

  if (terms.length === 0) {
    return {
      snippet: compactChatSearchSnippet(cleanParts[0].text, null, 0),
      matched: false,
      target: cleanParts[0].target ?? null,
    }
  }

  // Prefer the part containing the full query as a contiguous phrase, then a
  // part containing every term, then a part containing any single term. This
  // keeps multi-word queries snapping to the text the user actually typed
  // instead of the first part that happens to contain one of the words.
  const phrase = terms.join(' ')
  for (const part of cleanParts) {
    const phraseIndex = part.text.toLowerCase().indexOf(phrase)
    if (phraseIndex >= 0) {
      return {
        snippet: compactChatSearchSnippet(part.text, phraseIndex, phrase.length),
        matched: true,
        target: part.target ?? null,
      }
    }
  }

  if (terms.length > 1) {
    for (const part of cleanParts) {
      const normalized = part.text.toLowerCase()
      if (terms.every((term) => normalized.includes(term))) {
        const { matchIndex, matchLength } = findEarliestChatSearchTermMatch(
          normalized,
          terms,
        )
        return {
          snippet: compactChatSearchSnippet(part.text, matchIndex, matchLength),
          matched: true,
          target: part.target ?? null,
        }
      }
    }
  }

  for (const part of cleanParts) {
    const { matchIndex, matchLength } = findEarliestChatSearchTermMatch(
      part.text.toLowerCase(),
      terms,
    )
    if (matchIndex >= 0) {
      return {
        snippet: compactChatSearchSnippet(part.text, matchIndex, matchLength),
        matched: true,
        target: part.target ?? null,
      }
    }
  }

  return {
    snippet: compactChatSearchSnippet(cleanParts[0].text, null, 0),
    matched: false,
    target: cleanParts[0].target ?? null,
  }
}

function formatChatSearchTime(activityMs: number) {
  if (!Number.isFinite(activityMs) || activityMs <= 0) {
    return ''
  }

  const elapsedMinutes = Math.floor((Date.now() - activityMs) / 60_000)
  if (elapsedMinutes < 1) {
    return 'now'
  }
  if (elapsedMinutes < 60) {
    return `${elapsedMinutes}m`
  }

  const elapsedHours = Math.floor(elapsedMinutes / 60)
  if (elapsedHours < 24) {
    return `${elapsedHours}h`
  }

  const elapsedDays = Math.floor(elapsedHours / 24)
  if (elapsedDays < 7) {
    return `${elapsedDays}d`
  }

  return `${Math.floor(elapsedDays / 7)}w`
}

function scoreChatSearchEntry(entry: ChatSearchEntry, terms: string[]) {
  if (terms.length === 0) {
    return 0
  }

  const title = normalizeChatSearchText(entry.title)
  const subtitle = normalizeChatSearchText(entry.subtitle)
  let score = 0

  for (const term of terms) {
    if (title.startsWith(term)) {
      score += 20
    } else if (title.includes(term)) {
      score += 12
    } else if (subtitle.includes(term)) {
      score += 4
    } else if (entry.searchText.includes(term)) {
      score += 1
    }
  }

  return score
}

function getChatSearchResults(entries: ChatSearchEntry[], query: string): ChatSearchResult[] {
  const terms = getChatSearchTerms(query)
  const matches =
    terms.length === 0
      ? entries
      : entries.filter((entry) => terms.every((term) => entry.searchText.includes(term)))

  return matches
    .map((entry) => {
      const match = getChatSearchSnippet(entry.textParts, terms)
      return {
        ...entry,
        snippet: match.snippet,
        snippetMatched: match.matched,
        matchTarget: match.target,
        score: scoreChatSearchEntry(entry, terms),
      }
    })
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score
      }

      if (right.activityMs !== left.activityMs) {
        return right.activityMs - left.activityMs
      }

      return left.title.localeCompare(right.title)
    })
    .slice(0, CHAT_SEARCH_RESULT_LIMIT)
}

function HighlightedChatSearchText({
  text,
  query,
  className,
}: {
  text: string
  query: string
  className?: string
}) {
  const terms = getChatSearchTerms(query)
  if (terms.length === 0) {
    return <span className={className}>{text}</span>
  }

  // Highlight every term occurrence. The joined phrase is also a candidate so
  // adjacent terms render as one contiguous mark instead of two.
  const candidates = terms.length > 1 ? [terms.join(' '), ...terms] : terms
  const lower = text.toLowerCase()
  const nodes: ReactNode[] = []
  let cursor = 0

  while (cursor < text.length) {
    const { matchIndex, matchLength } = findEarliestChatSearchTermMatch(
      lower,
      candidates,
      cursor,
    )
    if (matchIndex < 0) {
      nodes.push(text.slice(cursor))
      break
    }

    if (matchIndex > cursor) {
      nodes.push(text.slice(cursor, matchIndex))
    }
    nodes.push(
      <mark key={matchIndex} className="rounded bg-[#7aacca]/25 px-0.5 text-[#eaf6ff]">
        {text.slice(matchIndex, matchIndex + matchLength)}
      </mark>,
    )
    cursor = matchIndex + matchLength
  }

  return <span className={className}>{nodes}</span>
}

export function ChatSearchPanel({
  open,
  query,
  entries,
  inputRef,
  onQueryChange,
  onClose,
  onSelect,
}: {
  open: boolean
  query: string
  entries: ChatSearchEntry[]
  inputRef: RefObject<HTMLInputElement | null>
  onQueryChange: (query: string) => void
  onClose: () => void
  onSelect: (result: ChatSearchResult) => void
}) {
  const results = useMemo(() => getChatSearchResults(entries, query), [entries, query])
  const hasQuery = getChatSearchTerms(query).length > 0
  const [selectedIndex, setSelectedIndex] = useState(0)
  const resultsRef = useRef<HTMLDivElement | null>(null)
  const activeIndex = Math.min(selectedIndex, Math.max(0, results.length - 1))

  const selectionKey = `${open}:${query}`
  const [prevSelectionKey, setPrevSelectionKey] = useState(selectionKey)
  if (prevSelectionKey !== selectionKey) {
    setPrevSelectionKey(selectionKey)
    setSelectedIndex(0)
  }

  useEffect(() => {
    resultsRef.current
      ?.querySelector('[data-selected="true"]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, results])

  if (!open) {
    return null
  }

  return (
    <div className="no-drag-region fixed inset-0 z-[120] bg-black/40" onMouseDown={onClose}>
      <div
        className="absolute left-1/2 top-[18vh] w-[min(540px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl border border-white/10 bg-[rgba(28,33,40,0.96)] shadow-2xl shadow-black/50 backdrop-blur-xl"
        role="dialog"
        aria-modal="true"
        aria-label="Search chats"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-[18px] py-4">
          <Search className="size-4 shrink-0 text-[#77838f]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                onClose()
                return
              }

              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setSelectedIndex(Math.min(results.length - 1, activeIndex + 1))
                return
              }

              if (event.key === 'ArrowUp') {
                event.preventDefault()
                setSelectedIndex(Math.max(0, activeIndex - 1))
                return
              }

              if (event.key === 'Enter' && results[activeIndex]) {
                event.preventDefault()
                onSelect(results[activeIndex])
              }
            }}
            placeholder="Search chats"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-[#e8eef4] outline-none placeholder:text-[#77838f]"
          />
        </div>

        <div
          ref={resultsRef}
          className="max-h-[min(440px,60vh)] overflow-y-auto border-t border-white/6 p-1.5"
        >
          {results.length > 0 ? (
            results.map((result, index) => (
              <button
                key={result.id}
                type="button"
                data-selected={index === activeIndex}
                onClick={() => onSelect(result)}
                onMouseMove={() => setSelectedIndex(index)}
                className={`block w-full rounded-[10px] px-3 py-[11px] text-left focus:outline-none ${
                  index === activeIndex ? 'bg-white/5' : ''
                }`}
              >
                <span className="flex items-baseline gap-3">
                  <HighlightedChatSearchText
                    text={result.title}
                    query={query}
                    className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-[#e8eef4]"
                  />
                  <span className="shrink-0 text-[11.5px] tabular-nums text-[#77838f]">
                    {formatChatSearchTime(result.activityMs)}
                  </span>
                </span>
                {hasQuery && result.snippetMatched && result.snippet ? (
                  <HighlightedChatSearchText
                    text={result.snippet}
                    query={query}
                    className="mt-0.5 block overflow-hidden text-ellipsis whitespace-nowrap text-[12.5px] leading-5 text-[#98a5b0]"
                  />
                ) : null}
              </button>
            ))
          ) : (
            <div className="px-3 py-9 text-center text-[13px] text-[#77838f]">
              {hasQuery ? 'No matches' : 'No chats yet'}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
