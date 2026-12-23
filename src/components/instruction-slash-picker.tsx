import { ScrollText, X } from 'lucide-react'

export type InstructionSlashMenuStatus = 'idle' | 'loading' | 'ready' | 'error'

export type InstructionSlashMenuProps = {
  open: boolean
  status: InstructionSlashMenuStatus
  error: string
  candidates: CodexSkillSummary[]
  matches: CodexSkillSummary[]
  query: string
  highlightedIndex: number
  testId: string
  onHighlight: (index: number) => void
  onSelect: (skill: CodexSkillSummary) => void
}

const INSTRUCTION_SKELETON_ROWS = [
  { width: '62%', delay: '0ms' },
  { width: '78%', delay: '140ms' },
  { width: '45%', delay: '280ms' },
] as const

function splitInstructionDisplayName(displayName: string, query: string) {
  const needle = query.trim()
  if (!needle) {
    return { before: displayName, match: '', after: '' }
  }

  const index = displayName.toLowerCase().indexOf(needle.toLowerCase())
  if (index < 0) {
    return { before: displayName, match: '', after: '' }
  }

  return {
    before: displayName.slice(0, index),
    match: displayName.slice(index, index + needle.length),
    after: displayName.slice(index + needle.length),
  }
}

export function InstructionSlashMenu({
  open,
  status,
  error,
  candidates,
  matches,
  query,
  highlightedIndex,
  testId,
  onHighlight,
  onSelect,
}: InstructionSlashMenuProps) {
  if (!open) {
    return null
  }

  return (
    <div
      role="listbox"
      aria-label="Instructions"
      className="pointer-events-auto absolute bottom-full left-0 right-0 z-[90] mb-2.5 rounded-[18px] border border-white/15 bg-[#1c1f22] p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
      data-testid={testId}
    >
      <div className="flex items-center px-2.5 pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7a8a98]">
        <span>Instructions</span>
      </div>
      {status === 'loading' ? (
        <div aria-hidden="true">
          {INSTRUCTION_SKELETON_ROWS.map((row) => (
            <div key={row.width} className="flex h-10 w-full items-center px-2.5">
              <span
                className="h-2.5 rounded-full bg-white/10 animate-pulse motion-reduce:animate-none motion-reduce:opacity-70"
                style={{
                  width: row.width,
                  animationDuration: '1.6s',
                  animationDelay: row.delay,
                }}
              />
            </div>
          ))}
        </div>
      ) : status === 'error' ? (
        <div className="px-2.5 pb-3.5 pt-3 text-[12px] leading-[18px] text-[#c6d0da]">
          <div>Marble could not list instructions.</div>
          <div className="mt-[3px] text-[11px] text-[#8a95a2]">{error}</div>
        </div>
      ) : matches.length === 0 ? (
        <div className="px-2.5 pb-3.5 pt-3 text-[12px] leading-[18px] text-[#c6d0da]">
          <div>
            {candidates.length === 0
              ? 'Every instruction is already on this message'
              : `No instructions match "${query}"`}
          </div>
          <div className="mt-[3px] text-[11px] text-[#8a95a2]">
            {candidates.length === 0
              ? 'Take one off the message to pick it again.'
              : 'Keep typing to send it as a normal message.'}
          </div>
        </div>
      ) : (
        matches.map((skill, index) => {
          const active = index === highlightedIndex
          const nameParts = splitInstructionDisplayName(skill.displayName, query)
          return (
            <button
              key={`${skill.name}:${index}`}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => onSelect(skill)}
              onMouseEnter={() => onHighlight(index)}
              className={`flex h-10 w-full items-center gap-2.5 rounded-[10px] border-0 px-2.5 text-left transition-colors duration-100 ${
                active ? 'bg-white/10' : 'bg-transparent'
              }`}
            >
              <span className="grid size-[19px] shrink-0 place-items-center text-[#7aacca]">
                <ScrollText
                  className="size-[15px]"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
              </span>
              <span className="shrink-0 whitespace-nowrap text-[13px] font-medium leading-5 text-[#f0f4f8]">
                {nameParts.before}
                <span
                  className={
                    nameParts.match
                      ? 'rounded-[3px] bg-[rgba(122,172,202,0.16)] text-[#9bd0ea] shadow-[0_0_0_2px_rgba(122,172,202,0.16)]'
                      : undefined
                  }
                >
                  {nameParts.match}
                </span>
                {nameParts.after}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px] leading-[18px] text-[#7a8a98]">
                {skill.description}
              </span>
              <span
                aria-hidden="true"
                className={`shrink-0 text-[11px] leading-4 text-[#8a95a2] ${
                  active ? 'opacity-100' : 'opacity-0'
                }`}
              >
                return
              </span>
            </button>
          )
        })
      )}
    </div>
  )
}

export function SelectedInstructionTags({
  instructions,
  onRemove,
  testId,
}: {
  instructions: CodexSkillSummary[]
  onRemove: (skillName: string) => void
  testId: string
}) {
  return instructions.map((skill) => (
    <span
      key={skill.name}
      title={skill.displayName}
      className="inline-flex h-10 max-w-[260px] shrink-0 items-center gap-2 rounded-xl border border-[rgba(122,172,202,0.45)] bg-[rgba(122,172,202,0.10)] pl-3 pr-2.5"
      data-testid={testId}
    >
      <ScrollText
        className="size-[15px] shrink-0 text-[#7aacca]"
        strokeWidth={1.7}
        aria-hidden="true"
      />
      <span className="min-w-0 truncate text-[12px] font-medium text-[#f0f4f8]">
        {skill.displayName}
      </span>
      <button
        type="button"
        aria-label={`Remove ${skill.displayName}`}
        title={`Remove ${skill.displayName}`}
        onClick={() => onRemove(skill.name)}
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-transparent text-[#7a8a98] transition hover:bg-white/10 hover:text-[#f0f4f8]"
      >
        <X className="size-3" strokeWidth={2.2} aria-hidden="true" />
      </button>
    </span>
  ))
}
