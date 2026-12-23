import { ArrowUp, LoaderCircle, Square } from 'lucide-react'
import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { InstructionSlashMenu } from '../instruction-slash-picker'
import { useInstructionSlashPicker } from '../use-instruction-slash-picker'
import { RunEventStream, type ProcessedItem } from '../chat-event-stream'
import type { ToolGroup } from '../apps-panel-model'
import type { ArtifactImageRefinementRequest } from '../../lib/artifact-image-refinement-prompt'
import {
  getTalkComposerTextareaHeight,
  hasTalkComposerMultipleVisualRows,
} from './composer-layout'
import { ImagePreviewButton } from './image-preview'
import { useTalkImagePreviewUrls } from './use-talk-image-preview-urls'

const EMPTY_TALK_IMAGE_ATTACHMENTS: TalkModeAttachment[] = []

export type TalkConversationTurnState = {
  id: string
  prompt: string
  displayAttachments: TalkModeAttachment[]
  status: 'running' | 'completed' | 'failed'
  items: ProcessedItem[]
  eventCount: number
  error: string
}

export type TalkComposerTextControl = {
  clear: () => void
  getValue: () => string
  restoreIfEmpty: (value: string) => void
}

export function TalkConversationUserMessage({
  actions,
  appearanceMode,
  text,
  displayAttachments = EMPTY_TALK_IMAGE_ATTACHMENTS,
}: {
  actions?: ReactNode
  appearanceMode: AppearanceMode
  text: string
  displayAttachments?: TalkModeAttachment[]
}) {
  const imageAttachments = useMemo(
    () =>
      displayAttachments.filter(
        (attachment) => attachment.source === 'pasted-chat-image',
      ),
    [displayAttachments],
  )
  const previewUrls = useTalkImagePreviewUrls(imageAttachments)

  return (
    <div className="group/message ml-auto w-fit max-w-[82%]">
      <div
        data-talk-task-user-message
        className="ml-auto w-fit max-w-full whitespace-pre-wrap break-words rounded-2xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] px-4 py-3 text-[14px] leading-6 text-[color:var(--talk-foreground-text)]"
      >
        {text ? <div>{text}</div> : null}
        {imageAttachments.length > 0 ? (
          <div className={`${text ? 'mt-3' : ''} flex flex-wrap gap-2`}>
            {imageAttachments.map((attachment) => {
              const previewUrl = previewUrls.get(attachment.id)

              return previewUrl ? (
                <ImagePreviewButton
                  key={attachment.id}
                  appearanceMode={appearanceMode}
                  src={previewUrl}
                  name={attachment.displayName}
                  buttonClassName="h-16 w-24 cursor-zoom-in overflow-hidden rounded-xl border border-white/10 bg-white/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
                  imageClassName="h-full w-full object-cover"
                />
              ) : (
                <span
                  key={attachment.id}
                  className="grid h-16 w-24 place-items-center rounded-xl border border-white/10 bg-white/[0.045]"
                  aria-label={`Loading ${attachment.displayName}`}
                >
                  <LoaderCircle
                    className="size-4 animate-spin text-[#8fa1b0]"
                    aria-hidden="true"
                  />
                </span>
              )
            })}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div className="mt-2 flex items-center justify-end gap-1">{actions}</div>
      ) : null}
    </div>
  )
}

export function TalkConversationTurn({
  appearanceMode,
  displayAttachments,
  items,
  error,
  onOpenPath,
  onSubmitImageRefinement,
  prompt,
  status,
  showResponseActions,
  highlightResultOutput,
  toolGroups,
  userMessageActions,
  workspaceFiles = [],
  workspaceRoot = null,
}: {
  appearanceMode: AppearanceMode
  displayAttachments?: TalkModeAttachment[]
  error?: string
  items: ProcessedItem[]
  onOpenPath?: (path: string) => void
  onSubmitImageRefinement?: (
    request: ArtifactImageRefinementRequest,
  ) => Promise<boolean> | boolean
  prompt: string
  status: 'running' | 'completed' | 'failed'
  showResponseActions?: boolean
  highlightResultOutput?: boolean
  toolGroups: ToolGroup[]
  userMessageActions?: ReactNode
  workspaceFiles?: WorkspaceEntry[]
  workspaceRoot?: string | null
}) {
  return (
    <div className="space-y-4">
      {prompt.trim() || displayAttachments?.length || userMessageActions ? (
        <TalkConversationUserMessage
          actions={userMessageActions}
          appearanceMode={appearanceMode}
          text={prompt}
          displayAttachments={displayAttachments}
        />
      ) : null}
      <RunEventStream
        appearance="talk"
        items={items}
        status={status}
        showResponseActions={showResponseActions}
        highlightResultOutput={highlightResultOutput}
        workspaceRoot={workspaceRoot}
        workspaceFiles={workspaceFiles}
        toolGroups={toolGroups}
        onOpenPath={onOpenPath}
        onSubmitImageRefinement={onSubmitImageRefinement}
      />
      {error ? (
        <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 px-3 py-2 text-[11px] leading-4 text-red-200">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export const TalkComposerTextInput = forwardRef<
  TalkComposerTextControl,
  {
    inputId?: string
    textareaRef: RefObject<HTMLTextAreaElement | null>
    placeholder: string
    placeholderClassName: string
    submitAriaLabel: string
    leadingControl: ReactNode
    composerBusy: boolean
    imageAttachmentBusy: boolean
    holdingDiscussionActive: boolean
    taskStopVisible: boolean
    taskStopBusy: boolean
    modeSwitchEnabled: boolean
    instructionInvocationEnabled: boolean
    selectedInstructions: CodexSkillSummary[]
    onPaste: (event: ReactClipboardEvent<HTMLTextAreaElement>) => void
    onStopHoldingDiscussion: () => void
    onStopTask: () => void
    onSwitchMode: () => void
    onToggleInstruction: (skill: CodexSkillSummary) => void
    onRemoveLastInstruction: () => void
    onSubmit: (value: string) => void
    onTextChange: () => void
    onMultipleVisualRowsChange: (multipleRows: boolean) => void
  }
>(function TalkComposerTextInput(
  {
    inputId = 'talk-input',
    textareaRef,
    placeholder,
    placeholderClassName,
    submitAriaLabel,
    leadingControl,
    composerBusy,
    imageAttachmentBusy,
    holdingDiscussionActive,
    taskStopVisible,
    taskStopBusy,
    modeSwitchEnabled,
    instructionInvocationEnabled,
    selectedInstructions,
    onPaste,
    onStopHoldingDiscussion,
    onStopTask,
    onSwitchMode,
    onToggleInstruction,
    onRemoveLastInstruction,
    onSubmit,
    onTextChange,
    onMultipleVisualRowsChange,
  },
  controlRef,
) {
  const [value, setValue] = useState('')
  const multipleRowsRef = useRef(false)
  const instructionPicker = useInstructionSlashPicker({
    enabled: instructionInvocationEnabled,
    value,
    selectedInstructions,
    textareaRef,
    onValueChange: setValue,
    onAttach: onToggleInstruction,
    onTextChange,
    testId: 'talk-instruction-menu',
  })
  const clearInstructionPicker = instructionPicker.clear

  useImperativeHandle(
    controlRef,
    () => ({
      clear: () => {
        clearInstructionPicker()
        setValue('')
      },
      getValue: () => value,
      restoreIfEmpty: (nextValue) => {
        setValue((current) => (current.trim() ? current : nextValue))
      },
    }),
    [clearInstructionPicker, value],
  )

  useLayoutEffect(() => {
    const element = textareaRef.current
    if (!element) {
      return
    }

    if (!value.trim()) {
      element.style.height = '28px'
      if (multipleRowsRef.current) {
        multipleRowsRef.current = false
        onMultipleVisualRowsChange(false)
      }
      return
    }

    element.style.height = 'auto'
    const nextHeight = getTalkComposerTextareaHeight({
      value,
      scrollHeight: element.scrollHeight,
    })
    element.style.height = `${nextHeight}px`
    const multipleRows = hasTalkComposerMultipleVisualRows(nextHeight)
    if (multipleRows !== multipleRowsRef.current) {
      multipleRowsRef.current = multipleRows
      onMultipleVisualRowsChange(multipleRows)
    }
  }, [onMultipleVisualRowsChange, textareaRef, value])

  const hasText = Boolean(value.trim())
  const hasSubmission = hasText || selectedInstructions.length > 0

  return (
    <>
      <InstructionSlashMenu {...instructionPicker.menuProps} />
      <div className="flex items-end gap-2 px-4 py-2.5">
        {leadingControl}
        <textarea
          id={inputId}
          ref={textareaRef}
          value={value}
          onChange={(event) =>
            instructionPicker.handleValueChange(event.target.value)
          }
          onPaste={onPaste}
          onKeyDown={(event) => {
            if (event.key === 'Tab' && event.shiftKey && modeSwitchEnabled) {
              event.preventDefault()
              onSwitchMode()
              return
            }

            if (instructionPicker.handleKeyDown(event)) {
              return
            }

            if (
              event.key === 'Backspace' &&
              !value &&
              selectedInstructions.length > 0
            ) {
              event.preventDefault()
              onRemoveLastInstruction()
              return
            }

            if (event.key === 'Escape' && holdingDiscussionActive) {
              event.preventDefault()
              onStopHoldingDiscussion()
              return
            }

            if (event.key === 'Escape' && !hasText) {
              event.preventDefault()
              return
            }

            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              if (
                !composerBusy &&
                !taskStopVisible &&
                !imageAttachmentBusy &&
                hasSubmission
              ) {
                onSubmit(value)
              }
            }
          }}
          rows={1}
          spellCheck
          placeholder={placeholder}
          className={`min-h-7 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent text-[13px] leading-6 text-[color:var(--talk-foreground-text)] outline-none ${leadingControl ? 'pl-1' : 'pl-3'} ${placeholderClassName}`}
        />
        <div className="flex items-center gap-1.5">
          {taskStopVisible ? (
            <button
              type="button"
              disabled={taskStopBusy}
              onClick={onStopTask}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--talk-composer-send-background)] text-[color:var(--talk-composer-send-text)] transition hover:brightness-90 disabled:opacity-60"
              aria-label="Stop current task response"
              title="Stop current task response"
            >
              {taskStopBusy ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : (
                <Square
                  className="size-3"
                  fill="currentColor"
                  strokeWidth={0}
                />
              )}
            </button>
          ) : (
            <button
              type="submit"
              disabled={
                composerBusy ||
                imageAttachmentBusy ||
                !hasSubmission
              }
              className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[10px] font-medium transition ${
                !hasSubmission
                  ? 'bg-[color:var(--talk-composer-send-disabled-background)] text-[color:var(--talk-composer-send-disabled-text)]'
                  : 'bg-[color:var(--talk-composer-send-background)] text-[color:var(--talk-composer-send-text)] hover:brightness-90 disabled:opacity-40'
              }`}
              aria-label={submitAriaLabel}
            >
              {composerBusy && hasSubmission ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : (
                <ArrowUp className="size-4" />
              )}
            </button>
          )}
        </div>
      </div>
    </>
  )
})
