/* eslint-disable react-refresh/only-export-components */
import { ArrowUp } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import type { KeyboardEvent, ReactNode, RefObject } from 'react'
import { getWorkflowInputTextareaHeight } from './components/workflow-input-composer-layout'

const PLACEHOLDER_PATTERN = /{{\s*([a-zA-Z0-9_]+)\s*}}/g

const INPUT_LABELS: Record<string, string> = {
  calendar_name: 'Calendar name',
  channel: 'Channel',
  duration: 'Duration',
  invitee_email: 'Invitee email',
  recipient_email: 'Recipient email',
  start_time: 'Start time',
  title: 'Title',
  username: 'Username',
}

const INPUT_EXAMPLES: Record<string, string> = {
  calendar_name: 'Work',
  channel: '#general',
  duration: '30 minutes',
  invitee_email: 'name@email.com',
  recipient_email: 'name@email.com',
  start_time: 'tomorrow at 3pm',
  title: 'Meeting',
  username: '@username',
}

function uniqueInputs(inputs: ScheduledTaskInput[]) {
  const seen = new Set<string>()

  return inputs.filter((input) => {
    if (!input.key || seen.has(input.key)) {
      return false
    }

    seen.add(input.key)
    return true
  })
}

function createInput(
  key: string,
  label = INPUT_LABELS[key] ?? key.replace(/_/g, ' '),
  example = INPUT_EXAMPLES[key] ?? '',
) {
  return {
    key,
    label,
    required: true,
    defaultValue: '',
    example,
  } satisfies ScheduledTaskInput
}

function promptMentions(prompt: string, pattern: RegExp) {
  return pattern.test(prompt)
}

export function workflowInputKey(label: string) {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function summarizeWorkflowInputs(inputs: ScheduledTaskInput[]) {
  if (inputs.length === 0) {
    return 'No prompt additions suggested.'
  }

  return `Suggested prompt additions: ${inputs.map((input) => input.key).join(', ')}`
}

function parsePromptInputDeclarations(prompt: string) {
  const declarations: Array<{ key: string; label: string; unresolved: boolean }> = []
  const lines = prompt.split(/\r?\n/)
  let inInputsSection = false

  for (const line of lines) {
    const trimmed = line.trim()

    if (!inInputsSection) {
      if (/^Inputs:\s*$/i.test(trimmed)) {
        inInputsSection = true
      }
      continue
    }

    if (!trimmed) {
      continue
    }

    const match = trimmed.match(/^[-*]\s*([^:\n]+):\s*(.*)$/)
    if (!match) {
      break
    }

    const label = match[1]?.trim()
    const rawValue = match[2]?.trim() ?? ''
    if (!label) {
      continue
    }

    const placeholderMatch = rawValue.match(/^{{\s*([a-zA-Z0-9_]+)\s*}}$/)
    const key = placeholderMatch?.[1]?.trim() || workflowInputKey(label)
    if (!key) {
      continue
    }

    declarations.push({
      key,
      label,
      unresolved: Boolean(placeholderMatch),
    })
  }

  return declarations
}

export function extractPromptDeclaredInputs(prompt: string) {
  const inputs = parsePromptInputDeclarations(prompt).map((declaration) =>
    createInput(declaration.key, declaration.label),
  )

  return uniqueInputs(inputs)
}

export function extractPromptTemplateInputs(prompt: string) {
  const inputs: ScheduledTaskInput[] = []
  const declarations = parsePromptInputDeclarations(prompt)
  const capturedKeys = new Set<string>()

  for (const declaration of declarations) {
    if (!declaration.unresolved) {
      continue
    }

    capturedKeys.add(declaration.key)
    inputs.push(createInput(declaration.key, declaration.label))
  }

  for (const match of prompt.matchAll(PLACEHOLDER_PATTERN)) {
    const key = match[1]?.trim()
    if (!key || capturedKeys.has(key)) {
      continue
    }

    inputs.push(createInput(key, INPUT_LABELS[key]))
  }

  return uniqueInputs(inputs)
}

export function hasUnresolvedWorkflowPlaceholders(prompt: string) {
  return extractPromptTemplateInputs(prompt).length > 0
}

export function appendPromptInputPlaceholders(
  prompt: string,
  inputs: ScheduledTaskInput[],
) {
  const trimmedPrompt = prompt.trimEnd()
  const existingKeys = new Set(
    extractPromptDeclaredInputs(prompt).map((input) => input.key),
  )
  const nextLines = inputs
    .filter((input) => !existingKeys.has(input.key))
    .map(
      (input) =>
        `- ${input.label}: ${input.example || INPUT_EXAMPLES[input.key] || ''}`,
    )

  if (nextLines.length === 0) {
    return prompt
  }

  if (!trimmedPrompt) {
    return `Inputs:\n${nextLines.join('\n')}`
  }

  if (/^\s*Inputs:\s*$/m.test(trimmedPrompt)) {
    return `${trimmedPrompt}\n${nextLines.join('\n')}`
  }

  return `${trimmedPrompt}\n\nInputs:\n${nextLines.join('\n')}`
}

export function detectWorkflowInputsFallback(prompt: string) {
  const trimmedPrompt = prompt.trim()
  if (!trimmedPrompt) {
    return [] as ScheduledTaskInput[]
  }

  const existingInputs = extractPromptDeclaredInputs(trimmedPrompt)
  if (existingInputs.length > 0) {
    return []
  }

  const lowerPrompt = trimmedPrompt.toLowerCase()
  const detected: ScheduledTaskInput[] = []

  if (
    promptMentions(lowerPrompt, /\b(channel|discord channel|slack channel)\b/) &&
    promptMentions(
      lowerPrompt,
      /\b(chosen|specific|selected|specified|post|send|share|retrieve)\b/,
    )
  ) {
    detected.push(createInput('channel'))
  }

  if (
    promptMentions(lowerPrompt, /\b(coworker|co-worker|client|recipient|attendee|invitee)\b/) &&
    promptMentions(lowerPrompt, /\b(email|draft|send|address|invite|attendee)\b/)
  ) {
    detected.push(
      createInput(
        promptMentions(lowerPrompt, /\b(attendee|invite|invitee)\b/)
          ? 'invitee_email'
          : 'recipient_email',
      ),
    )
  }

  if (
    promptMentions(lowerPrompt, /\b(dm|direct message|discord user|username|someone)\b/) &&
    !promptMentions(lowerPrompt, /\bemail\b/)
  ) {
    detected.push(createInput('username'))
  }

  if (
    promptMentions(
      lowerPrompt,
      /\b(specific time|what time|start time|tonight|this evening|this afternoon|tomorrow morning)\b/,
    ) ||
    (promptMentions(lowerPrompt, /\b(create|schedule|book)\b/) &&
      promptMentions(lowerPrompt, /\b(event|meeting|call|invite)\b/) &&
      promptMentions(lowerPrompt, /\b(tonight|tomorrow|later)\b/))
  ) {
    detected.push(createInput('start_time'))
  }

  if (
    promptMentions(lowerPrompt, /\b(duration|how long)\b/) ||
    (promptMentions(lowerPrompt, /\b(create|schedule|book)\b/) &&
      promptMentions(lowerPrompt, /\b(event|meeting|call)\b/) &&
      !promptMentions(
        lowerPrompt,
        /\b(15 minutes|30 minutes|45 minutes|60 minutes|1 hour|2 hours)\b/,
      ))
  ) {
    detected.push(createInput('duration'))
  }

  if (
    promptMentions(lowerPrompt, /\b(calendar)\b/) &&
    promptMentions(lowerPrompt, /\b(named|specific|selected|chosen)\b/)
  ) {
    detected.push(createInput('calendar_name'))
  }

  return uniqueInputs(detected)
}

export function ExpandableWorkflowInputPill({
  formRef,
  inputRef,
  expanded,
  expandedFormClassName = 'w-full max-w-[880px]',
  draft,
  placeholder,
  disabled,
  processing,
  statusText,
  errorText,
  processingLabel = 'Updating...',
  attachmentSlot,
  formTestId,
  inputTestId,
  submitTestId,
  expandButtonTestId,
  onExpandedChange,
  onDraftChange,
  onSubmit,
  onInputKeyDown,
}: {
  formRef?: RefObject<HTMLFormElement | null>
  inputRef?: RefObject<HTMLTextAreaElement | null>
  expanded: boolean
  expandedFormClassName?: string
  draft: string
  placeholder: string
  disabled?: boolean
  processing?: boolean
  statusText?: string | null
  errorText?: string | null
  processingLabel?: string
  attachmentSlot?: ReactNode
  formTestId?: string
  inputTestId?: string
  submitTestId?: string
  expandButtonTestId?: string
  onExpandedChange: (expanded: boolean) => void
  onDraftChange: (value: string) => void
  onSubmit: () => void | Promise<void>
  onInputKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void
}) {
  const internalInputRef = useRef<HTMLTextAreaElement | null>(null)
  const resolvedInputRef = inputRef ?? internalInputRef
  const showExpanded = expanded && !processing
  useLayoutEffect(() => {
    const element = resolvedInputRef.current
    if (!element || !showExpanded) {
      return
    }

    element.style.height = 'auto'
    const nextHeight = getWorkflowInputTextareaHeight({
      value: draft,
      scrollHeight: element.scrollHeight,
    })
    element.style.height = `${nextHeight}px`
  }, [draft, resolvedInputRef, showExpanded])

  return (
    <>
      {statusText && !processing ? (
        <p className="mx-auto mb-1.5 line-clamp-2 max-w-[520px] text-center text-[10px] leading-relaxed text-[#8fa1b0]">
          {statusText}
        </p>
      ) : null}
      {errorText && !processing ? (
        <p className="mx-auto mb-1.5 line-clamp-2 max-w-[520px] text-center text-[10px] leading-relaxed text-[#d39b9b]">
          {errorText}
        </p>
      ) : null}
      <form
        ref={formRef}
        data-testid={formTestId}
        className={`mx-auto flex items-center transition-all duration-200 ${
          showExpanded
            ? `${expandedFormClassName} rounded-[24px] border border-white/10 bg-[rgba(18,22,28,0.65)] px-4 py-3`
            : 'w-fit rounded-full border border-white/6 bg-[rgba(18,22,28,0.45)] px-0 py-0 hover:border-white/12 hover:bg-[rgba(18,22,28,0.65)]'
        }`}
        onSubmit={(event) => {
          event.preventDefault()
          void onSubmit()
        }}
        onMouseEnter={() => {
          if (!processing && !disabled) {
            onExpandedChange(true)
          }
        }}
      >
        {showExpanded ? (
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="flex min-w-0 items-end gap-3">
              <textarea
                ref={resolvedInputRef}
                data-testid={inputTestId}
                value={draft}
                onChange={(event) => onDraftChange(event.target.value)}
                placeholder={placeholder}
                rows={1}
                spellCheck
                className="max-h-[140px] min-h-7 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-0 font-sans text-[16px] leading-7 text-[#d0d6dd] placeholder:text-[#788390] outline-none"
                disabled={disabled || processing}
                onKeyDown={(event) => {
                  onInputKeyDown?.(event)
                  if (event.defaultPrevented) {
                    return
                  }
                  if (event.key !== 'Enter' || event.shiftKey) {
                    return
                  }

                  event.preventDefault()
                  if (!draft.trim() || disabled || processing) {
                    return
                  }
                  void onSubmit()
                }}
              />
              <button
                type="submit"
                data-testid={submitTestId}
                disabled={!draft.trim() || disabled || processing}
                className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#2f4554] text-[#dce9f2] transition hover:bg-[#3a5568] disabled:opacity-40 ${
                  draft.trim() ? 'visible' : 'invisible'
                }`}
                aria-label="Submit guidance"
              >
                <ArrowUp className="size-4" strokeWidth={2} />
              </button>
            </div>
            {attachmentSlot}
          </div>
        ) : processing ? (
          <div className="flex h-8 items-center gap-2 px-4 py-1.5">
            <span className="inline-flex size-3 animate-spin rounded-full border border-[#788390] border-t-transparent" />
            <span className="text-[10px] text-[#788390]">{processingLabel}</span>
          </div>
        ) : (
          <button
            type="button"
            data-testid={expandButtonTestId}
            className="flex h-8 items-center justify-center gap-[5px] rounded-full px-4 py-1.5"
            disabled={disabled}
            onClick={() => onExpandedChange(true)}
          >
            {Array.from({ length: 3 }, (_, i) => (
              <div
                key={i}
                className="size-[3px] rounded-full bg-[#788390] transition"
              />
            ))}
          </button>
        )}
      </form>
    </>
  )
}
