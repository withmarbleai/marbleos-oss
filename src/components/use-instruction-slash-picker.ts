import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react'

import type {
  InstructionSlashMenuProps,
  InstructionSlashMenuStatus,
} from './instruction-slash-picker'

type InstructionSlashToken = {
  start: number
  query: string
}

function readInstructionSlashToken(text: string): InstructionSlashToken | null {
  const match = /(^|\s)\/([^/]*)$/.exec(text)
  if (!match) {
    return null
  }

  return {
    start: text.length - match[2].length - 1,
    query: match[2],
  }
}

function filterInstructionSkills(skills: CodexSkillSummary[], query: string) {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return skills
  }

  const nameMatches: CodexSkillSummary[] = []
  const descriptionMatches: CodexSkillSummary[] = []
  for (const skill of skills) {
    if (
      skill.displayName.toLowerCase().includes(needle) ||
      skill.name.toLowerCase().includes(needle)
    ) {
      nameMatches.push(skill)
      continue
    }
    if (skill.description.toLowerCase().includes(needle)) {
      descriptionMatches.push(skill)
    }
  }

  return [...nameMatches, ...descriptionMatches]
}

export function useInstructionSlashPicker({
  enabled,
  value,
  selectedInstructions,
  textareaRef,
  onValueChange,
  onAttach,
  onTextChange,
  testId,
}: {
  enabled: boolean
  value: string
  selectedInstructions: CodexSkillSummary[]
  textareaRef: RefObject<HTMLTextAreaElement | null>
  onValueChange: (value: string) => void
  onAttach: (skill: CodexSkillSummary) => void
  onTextChange: () => void
  testId: string
}) {
  const [skills, setSkills] = useState<CodexSkillSummary[]>([])
  const [status, setStatus] = useState<InstructionSlashMenuStatus>('idle')
  const [error, setError] = useState('')
  const [dismissed, setDismissed] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  const tokenStartRef = useRef<number | null>(null)
  const requestSeqRef = useRef(0)

  const token = enabled ? readInstructionSlashToken(value) : null
  const selectedNames = useMemo(
    () => new Set(selectedInstructions.map((skill) => skill.name)),
    [selectedInstructions],
  )
  const candidates = useMemo(
    () => skills.filter((skill) => !selectedNames.has(skill.name)),
    [selectedNames, skills],
  )
  const matches = useMemo(
    () => (token ? filterInstructionSkills(candidates, token.query) : []),
    [candidates, token],
  )
  const hasUnmatchedWords = Boolean(
    token && status === 'ready' && matches.length === 0 && /\s/.test(token.query),
  )
  const open = Boolean(token && !dismissed && !hasUnmatchedWords)
  const clampedHighlightedIndex =
    matches.length > 0
      ? Math.min(Math.max(highlightedIndex, 0), matches.length - 1)
      : 0

  const clear = useCallback(() => {
    tokenStartRef.current = null
    requestSeqRef.current += 1
    setDismissed(false)
    setHighlightedIndex(0)
  }, [])

  const loadSkills = useCallback((tokenStart: number) => {
    tokenStartRef.current = tokenStart
    const requestSeq = ++requestSeqRef.current
    setStatus('loading')
    setError('')
    void window.marble
      .listCodexSkills()
      .then((nextSkills) => {
        if (requestSeq !== requestSeqRef.current) {
          return
        }
        setSkills(nextSkills)
        setStatus('ready')
      })
      .catch((nextError) => {
        if (requestSeq !== requestSeqRef.current) {
          return
        }
        setSkills([])
        setStatus('error')
        setError(
          nextError instanceof Error
            ? nextError.message
            : 'Marble could not list instructions.',
        )
      })
  }, [])

  const attach = useCallback(
    (skill: CodexSkillSummary) => {
      const currentToken = readInstructionSlashToken(value)
      clear()
      onValueChange(currentToken ? value.slice(0, currentToken.start) : value)
      onAttach(skill)
      onTextChange()
      window.requestAnimationFrame(() => textareaRef.current?.focus())
    },
    [clear, onAttach, onTextChange, onValueChange, textareaRef, value],
  )

  const handleValueChange = useCallback(
    (nextValue: string) => {
      const nextToken = enabled ? readInstructionSlashToken(nextValue) : null
      if (!nextToken || nextToken.start !== token?.start) {
        setDismissed(false)
      }
      if (!nextToken) {
        tokenStartRef.current = null
        requestSeqRef.current += 1
      } else if (tokenStartRef.current !== nextToken.start) {
        loadSkills(nextToken.start)
      }
      setHighlightedIndex(0)
      onValueChange(nextValue)
      onTextChange()
    },
    [enabled, loadSkills, onTextChange, onValueChange, token?.start],
  )

  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
      if (open && event.key === 'Escape') {
        event.preventDefault()
        setDismissed(true)
        return true
      }

      if (open && matches.length > 0) {
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          setHighlightedIndex(
            (clampedHighlightedIndex + 1) % matches.length,
          )
          return true
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          setHighlightedIndex(
            (clampedHighlightedIndex - 1 + matches.length) % matches.length,
          )
          return true
        }
        if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
          event.preventDefault()
          attach(matches[clampedHighlightedIndex])
          return true
        }
      }

      return false
    },
    [attach, clampedHighlightedIndex, matches, open],
  )

  return {
    clear,
    handleKeyDown,
    handleValueChange,
    menuProps: {
      open,
      status,
      error,
      candidates,
      matches,
      query: token?.query ?? '',
      highlightedIndex: clampedHighlightedIndex,
      testId,
      onHighlight: setHighlightedIndex,
      onSelect: attach,
    } satisfies InstructionSlashMenuProps,
  }
}
