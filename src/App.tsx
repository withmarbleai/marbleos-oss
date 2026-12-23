import {
  MessageSquareText,
  Check,
  Cpu,
  Download,
  Folder,
  FolderOpen,
  KeyRound,
  LoaderCircle,
  ChevronDown,
  LogIn,
  Pencil,
  Plus,
  Search,
  Sparkles,
  TerminalSquare,
  Trash2,
  PanelRight,
  Settings as SettingsIcon,
  X,
} from 'lucide-react'
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { AppGroupIcon } from './components/app-group-icon'
import { ChatGptAccounts, ChatGptConsent } from './components/chatgpt-accounts'
import { ProviderKeySettings } from './components/provider-key-settings'
import { AiConnectionFields } from './components/ai-connection-fields'
import { ApifySetupDialog } from './components/apify-setup-dialog'
import { getBrowseCatalog, type BrowseCatalogItem } from './components/browse-catalog'
import type { SpreadsheetSelection } from './components/spreadsheet-viewer'
import {
  BUILTIN_TOOL_GROUPS,
  buildConnectedApifyActorToolGroups,
  hasToolProviderKey,
  buildToolGroups,
  orbGroups,
  orbId,
  type MergedOrb,
  type OrbItem,
  type ToolGroup,
} from './components/apps-panel-model'
import { buildTree } from './components/files-panel-tree'
import { RunEventStream } from './components/chat-event-stream'
import {
  ChatSearchPanel,
  type ChatSearchEntry,
  type ChatSearchMatchTarget,
  type ChatSearchPart,
  type ChatSearchResult,
} from './components/chat-search'
import {
  buildChatSearchEntriesForSurface,
  getChatSearchSurface,
} from './lib/chat-search-surface'
import {
  getRunArrayUpdatesForEvent,
  liveAgentItemsStore,
} from './lib/live-agent-items-store'
import {
  buildArtifactImageRefinementHiddenImages,
  buildArtifactImageRefinementPrompt,
  withGraphicCapabilityAppId,
  type WorkflowArtifactImageRefinementRequest,
} from './lib/artifact-image-refinement-prompt'
import {
  isDelimitedSpreadsheetFile,
  isHtmlFile,
  isImageFile,
  isMarkdownFile,
  isPdfPreviewContent,
  isSpreadsheetFile,
  isSvgFile,
} from './components/workspace-file-preview-utils'
import { CodexReasoningEffortSelect } from './components/codex-reasoning-effort-select'
import { ChatGptModelToggle } from './components/chatgpt-model-toggle'
import { ModalLayer } from './components/modal-layer'
import { InstructionsSettings } from './components/instructions-settings'
import { WhatsNewModal } from './components/whats-new-modal'
import { WorkspaceFileIcon } from './components/workspace-file-icon'
import { WorkspacePickerRow } from './components/workspace-picker-row'
import { RightPanel, type HomeTab, type RightPanelMode } from './components/right-panel'
import {
  TalkMode,
  type TalkTaskCard,
  type TalkTaskCardInstruction,
} from './components/talk-mode'
import type { TalkTaskCardGroup } from './components/talk-mode/task-card-group-model'
import {
  buildCustomWidgetTaskPromotion,
  getCustomWidgetTaskContextForFirstFollowUp,
  type CustomWidgetTaskPromotionInput,
} from './components/talk-mode/widgets/custom-widget-task-promotion'
import { getTalkThemeStyle } from './components/talk-mode/theme'
import { DEFAULT_CLAUDE_PROXY_MODEL } from './lib/claude-models'
import {
  AI_PROVIDER_OPTIONS,
  buildSavedAiConnectionDraft,
  type AiConnectionDraft,
  type AiProviderId,
} from './lib/ai-connection-draft'
import {
  SHARED_CURATED_APIFY_SERVER_NAME,
  listCuratedApifyApps,
} from './lib/curated-apify-apps'
import {
  fetchChangelogEntryForVersion,
  fetchChangelogForVersion,
} from './lib/app-updates'
import {
  hasMcpBearerAuthorizationHeader,
  parseMcpArgsLines,
  parseMcpEnvLines,
  redactMcpUrlCredentials,
} from './lib/mcp-config'
import {
  CLASSIC_TASK_STORAGE_UNAVAILABLE_MESSAGE,
  isClassicTaskStorageReady,
  loadClassicTaskRunsFromSqlite,
  type ClassicTaskStorageRuntimeState,
} from './lib/classic-task-storage'
import {
  buildTalkAttachedFileHiddenContext,
  mergeTalkAttachedFiles,
} from './lib/talk-mode-file-attachments'
import {
  buildCanvasSelectedToolsHiddenContext,
  buildTalkPlannedToolsHiddenContext,
} from './lib/selected-tool-prompts'
import { buildTalkTaskDiscussionHiddenContext } from './prompts/talk-task-context'
import {
  compactTalkModeStateEventForPersistence,
  compactTalkModeRunForPersistence,
  normalizeStoredTalkModeTaskCard,
} from './lib/talk-mode-state-persistence'
import {
  DEFAULT_TALK_MODE_BOARD_ID,
  createDefaultTalkModeBoard,
} from '../shared/talk-mode-boards.js'
import {
  AgentRunTranscriptCache,
  type ProcessedItem,
} from './lib/agent-event-processing'
import {
  getThreadAppIdParts,
  resolveThreadAppGroups,
  resolveThreadAppItemId,
} from './lib/sidebar-thread-apps'
import { formatUserFacingErrorMessage } from './lib/user-facing-errors'
import {
  CHATGPT_REAUTH_REQUIRED_UI_MESSAGE,
  isChatGptReauthRequiredMessage,
} from '../shared/codex-auth-errors.js'
import {
  RELOADED_CODEX_RUN_INTERRUPTED_MESSAGE,
  USER_STOPPED_CODEX_RUN_MESSAGE,
} from '../shared/codex-run-events.js'
import {
  buildTaskOutputDirectoryRelativePath,
  buildTaskOutputFolderName,
  isPathInsideAnyTaskTmpDirectory,
  isPathInsideTaskOutputDirectory,
  normalizeTaskOutputDirectoryRelativePath,
} from '../shared/marble-output-paths.js'
import {
  NATIVE_WEB_SEARCH_BUILTIN_ID,
  normalizeNativeWebSearchAppId,
  supportsNativeWebSearch,
} from '../shared/native-web-search.js'
import { isArtifactRevisionPath } from '../shared/artifact-revision-paths.js'

const E2E_TEST_HOOKS_ENABLED = import.meta.env.VITE_MARBLEOS_E2E_TEST_HOOKS === '1'

type AgentRun = {
  id: string
  threadRootId: string
  workflowLabel: string | null
  appId: string | null
  filePath: string | null
  secondaryFilePath: string | null
  fileContextKey: string | null
  outputDirectoryRelativePath: string | null
  prompt: string
  selectedToolIds?: string[]
  displayAttachments?: TalkModeAttachment[]
  instructionSkills?: TalkTaskCardInstruction[]
  taskContext?: TalkTaskContext
  promptEdits?: ScheduledTaskPromptEdit[]
  createdAt: string
  status: 'running' | 'completed' | 'failed'
  exitCode?: number
  events: AgentStreamEvent[]
}

type WorkflowThreadTurn = {
  id: string
  appId: string | null
  prompt: string
  selectedToolIds?: string[]
  outputDirectoryRelativePath: string | null
  displayAttachments?: TalkModeAttachment[]
  instructionSkills?: TalkTaskCardInstruction[];
  taskContext?: TalkTaskContext
  promptEdits?: ScheduledTaskPromptEdit[]
  createdAt: string
  status: 'running' | 'completed' | 'failed'
  events: ProcessedItem[]
}

type WorkflowThread = {
  id: string
  appId: string
  label: string
  prompt: string
  outputDirectoryRelativePath: string | null
  latestActivityAt: string
  status: 'running' | 'completed' | 'failed'
  events: ProcessedItem[]
  turns: WorkflowThreadTurn[]
}

type DeleteWorkflowThreadFileCandidate = WorkflowDeleteFileCandidate & {
  entry: WorkspaceEntry
  selected: boolean
  keepReason?: string
}

type DeleteWorkflowThreadDialogState = {
  thread: WorkflowThread
  fileCandidates: DeleteWorkflowThreadFileCandidate[]
}

type DeleteWorkspaceFileDialogState = {
  entry: WorkspaceEntry
  onDeleted?: () => void
}

function buildE2eCuratedApifyStatus(
  installedCuratedAppIds: string[],
): CodexMcpServerStatus | null {
  if (!E2E_TEST_HOOKS_ENABLED) {
    return null
  }

  const installedAppIds = new Set(installedCuratedAppIds)
  const tools: Record<string, CodexMcpToolStatus> = {}

  for (const app of listCuratedApifyApps()) {
    if (!installedAppIds.has(app.id)) {
      continue
    }

    tools[app.toolName] = {
      name: app.toolName,
      title: app.title,
      description: app.description,
    }
  }

  if (Object.keys(tools).length === 0) {
    return null
  }

  return {
    name: SHARED_CURATED_APIFY_SERVER_NAME,
    tools,
    resources: [],
    resourceTemplates: [],
  }
}

function collectProcessedItemSearchText(item: ProcessedItem) {
  switch (item.kind) {
    case 'assistant-message':
      return item.message
    case 'artifact':
      return `${item.label} ${item.relativePath}`
    case 'session-error':
      return item.message
    default:
      return ''
  }
}

function createWorkflowThreadSearchTarget(
  thread: WorkflowThread,
  turnId?: string | null,
): ChatSearchMatchTarget {
  return {
    threadId: thread.id,
    turnId: turnId ?? thread.turns[0]?.id ?? null,
  }
}

function collectWorkflowThreadSearchParts(
  thread: WorkflowThread,
  extraParts: ChatSearchPart[] = [],
) {
  const parts: ChatSearchPart[] = [
    {
      text: thread.label,
      target: createWorkflowThreadSearchTarget(thread),
    },
    ...extraParts,
  ]

  for (const turn of thread.turns) {
    const target = createWorkflowThreadSearchTarget(thread, turn.id)
    parts.push({ text: turn.prompt, target })
    for (const item of turn.events) {
      parts.push({
        text: collectProcessedItemSearchText(item),
        target:
          item.kind === 'assistant-message'
            ? { ...target, eventCallId: item.callId }
            : target,
      })
    }
  }

  return parts
    .map((part) => ({
      ...part,
      text: part.text.trim(),
    }))
    .filter((part) => part.text)
}

function normalizeChatSearchEntryText(value: string) {
  return value.toLowerCase().replace(/\s+/g, ' ').trim()
}

function createChatSearchEntry(input: Omit<ChatSearchEntry, 'searchText'>): ChatSearchEntry {
  return {
    ...input,
    searchText: normalizeChatSearchEntryText(input.textParts.map((part) => part.text).join(' ')),
  }
}

function buildCanvasChatSearchEntries(threads: WorkflowThread[]) {
  return threads.map((thread) =>
    createChatSearchEntry({
      id: `canvas:${thread.id}`,
      surface: 'canvas',
      title: thread.label,
      subtitle: 'Canvas',
      status: thread.status,
      activityMs: getIsoTimestamp(thread.latestActivityAt),
      textParts: collectWorkflowThreadSearchParts(thread),
      threadId: thread.id,
    }),
  )
}

function buildTalkChatSearchEntries(threads: WorkflowThread[], cards: TalkTaskCard[]) {
  const threadById = new Map(threads.map((thread) => [thread.id, thread]))

  return cards.map((card) => {
    const thread = threadById.get(card.threadRootId) ?? null
    const textParts = thread
      ? collectWorkflowThreadSearchParts(thread, [
          {
            text: card.label,
            target: createWorkflowThreadSearchTarget(thread),
          },
          {
            text: card.summary,
            target: createWorkflowThreadSearchTarget(thread),
          },
          {
            text: card.prompt,
            target: createWorkflowThreadSearchTarget(thread),
          },
        ])
      : [card.label, card.summary, card.prompt]
          .filter(Boolean)
          .map((text) => ({
            text,
            target: {
              threadId: card.threadRootId,
              turnId: null,
            },
          }))

    return createChatSearchEntry({
      id: `talk:${card.cardId}`,
      surface: 'talk',
      title: card.label,
      subtitle: 'Talk beta',
      status: thread?.status ?? 'running',
      activityMs: Math.max(
        card.updatedAtMs,
        card.createdAtMs,
        getIsoTimestamp(thread?.latestActivityAt),
      ),
      textParts,
      threadId: card.threadRootId,
      talkCardId: card.cardId,
    })
  })
}

type ScheduledTaskDraft = {
  id?: string
  name: string
  description: string
  prompt: string
  outputFolderName?: string
  outputDirectoryRelativePath?: string
  connectors: ScheduledTaskConnector[]
}

type ScheduledTaskRunLookupEntry = {
  taskId: string
  appId: string | null
  threadRootId: string
  workflowLabel: string | null
  prompt: string
  promptEdits?: ScheduledTaskPromptEdit[]
  outputDirectoryRelativePath: string | null
}

function markWorkflowThreadRunsStopped(
  runs: AgentRun[],
  threadId: string,
  timestamp: string,
): AgentRun[] {
  let changed = false
  const stopEvent: AgentStreamEvent = {
    type: 'session.error',
    message: USER_STOPPED_CODEX_RUN_MESSAGE,
    timestamp,
  }

  const nextRuns = runs.map((run) => {
    if (run.threadRootId !== threadId || run.status !== 'running') {
      return run
    }

    changed = true
    const hasTerminalEvent = run.events.some(
      (event) => event.type === 'session.complete' || event.type === 'session.error',
    )

    return {
      ...run,
      status: 'failed' as const,
      events: hasTerminalEvent ? run.events : [...run.events, stopEvent],
    }
  })

  return changed ? nextRuns : runs
}

function buildSupersededRunCompleteEvent(timestamp: string): AgentStreamEvent {
  return {
    type: 'session.complete',
    exitCode: 0,
    success: true,
    timestamp,
  }
}

function markWorkflowThreadRunsSuperseded(
  runs: AgentRun[],
  threadId: string,
  completeEvent: AgentStreamEvent,
): AgentRun[] {
  let changed = false

  const nextRuns = runs.map((run) => {
    if (run.threadRootId !== threadId || run.status !== 'running') {
      return run
    }

    changed = true
    const hasTerminalEvent = run.events.some(
      (event) => event.type === 'session.complete' || event.type === 'session.error',
    )

    return {
      ...run,
      status: 'completed' as const,
      exitCode: 0,
      events: hasTerminalEvent ? run.events : [...run.events, completeEvent],
    }
  })

  return changed ? nextRuns : runs
}

function buildDeleteWorkflowThreadFileCandidates(
  outputDirectoryRelativePath: string | null,
  workspaceEntries: WorkspaceEntry[],
): DeleteWorkflowThreadFileCandidate[] {
  const seenPaths = new Set<string>()
  const fileCandidates: DeleteWorkflowThreadFileCandidate[] = []
  const outputDirectory = normalizeTaskOutputDirectoryRelativePath(
    outputDirectoryRelativePath,
  )

  if (!outputDirectory) {
    return []
  }

  for (const entry of workspaceEntries) {
    if (entry.type !== 'file') {
      continue
    }

    if (seenPaths.has(entry.relativePath)) {
      continue
    }

    if (!isPathInsideTaskOutputDirectory(entry.relativePath, outputDirectory)) {
      continue
    }

    if (
      isArtifactRevisionPath(entry.relativePath) ||
      isPathInsideAnyTaskTmpDirectory(entry.relativePath)
    ) {
      continue
    }

    seenPaths.add(entry.relativePath)
    fileCandidates.push({
      relativePath: entry.relativePath,
      confidence: 'high',
      reason: 'Stored in this task output folder.',
      entry,
      selected: true,
    })
  }

  return fileCandidates.sort((left, right) =>
    left.entry.relativePath.localeCompare(right.entry.relativePath),
  )
}

function buildWorkflowDeleteTranscriptTurns(
  thread: WorkflowThread,
  runs: AgentRun[],
): IdentifyWorkflowDeleteFilesTurn[] {
  return runs
    .filter((run) => run.threadRootId === thread.id)
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    .map((run) => ({
      id: run.id,
      prompt: run.prompt,
      createdAt: run.createdAt,
      status: run.status,
      events: run.events,
    }))
}

function buildWorkflowDeleteKeepCandidateFiles(
  candidates: DeleteWorkflowThreadFileCandidate[],
): WorkflowDeleteKeepCandidateFile[] {
  return candidates.map((candidate) => ({
    relativePath: candidate.entry.relativePath,
    name: candidate.entry.name,
    size: candidate.entry.size,
    modifiedAt: candidate.entry.modifiedAt,
    reason: candidate.reason,
  }))
}

function applyWorkflowDeleteKeepRecommendations(
  candidates: DeleteWorkflowThreadFileCandidate[],
  keepFiles: WorkflowDeleteKeepFileRecommendation[],
): DeleteWorkflowThreadFileCandidate[] {
  const keepByPath = new Map(
    keepFiles.map(
      (file): [string, string] => [
        file.relativePath,
        file.reason.trim() || 'Recommended to keep based on the task transcript.',
      ],
    ),
  )

  return candidates.map((candidate) => {
    const keepReason = keepByPath.get(candidate.entry.relativePath)
    if (!keepReason) {
      return { ...candidate, selected: true, keepReason: undefined }
    }

    return {
      ...candidate,
      selected: false,
      keepReason,
      reason: `Recommended to keep: ${keepReason}`,
    }
  })
}

function formatWorkspaceFileSize(size: number) {
  if (!Number.isFinite(size) || size <= 0) {
    return '0 KB'
  }

  if (size < 1024) {
    return `${size} B`
  }

  if (size < 1024 * 1024) {
    return `${Math.round(size / 1024)} KB`
  }

  const megabytes = size / (1024 * 1024)
  return `${megabytes >= 10 ? Math.round(megabytes) : megabytes.toFixed(1)} MB`
}

function DeleteThreadOutputFileTile({
  candidate,
  busy,
  onToggle,
}: {
  candidate: DeleteWorkflowThreadFileCandidate
  busy: boolean
  onToggle: (relativePath: string) => void
}) {
  const file = candidate.entry
  const title =
    file.type === 'directory'
      ? file.relativePath
      : `${file.relativePath} (${formatWorkspaceFileSize(file.size)})${
          candidate.reason ? `\n${candidate.reason}` : ''
        }`
  const markedForDeletion = candidate.selected
  const markedForKeep = !markedForDeletion

  return (
    <button
      type="button"
      title={title}
      aria-pressed={markedForKeep}
      aria-label={
        markedForKeep
          ? `Keep ${file.relativePath}`
          : `Move ${file.relativePath} to trash`
      }
      disabled={busy}
      onClick={() => onToggle(file.relativePath)}
      className={`relative flex w-full cursor-pointer flex-col items-center gap-2 rounded-xl p-3 ring-1 transition ${
        markedForDeletion
          ? 'bg-red-400/10 ring-red-300/20 hover:bg-red-400/14'
          : 'bg-white/6 ring-white/8 hover:bg-white/10'
      } ${busy ? 'cursor-default' : ''} ${markedForDeletion ? 'opacity-70' : ''}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-2 top-2 grid size-4 place-items-center rounded-[5px] transition ${
          markedForKeep
            ? 'bg-[#7aacca]/25 ring-1 ring-[#7aacca]/55 text-[#e5f3fb]'
            : 'bg-transparent ring-1 ring-white/30'
        }`}
      >
        {markedForKeep ? <Check className="size-3" strokeWidth={3} /> : null}
      </span>
      {file.type === 'directory' ? (
        <FolderOpen
          className={`size-9 ${markedForDeletion ? 'text-red-200/80' : 'text-[#7aacca]'}`}
          strokeWidth={1.25}
        />
      ) : (
        <div className={markedForDeletion ? 'text-red-200/80' : ''}>
          <WorkspaceFileIcon
            path={file.relativePath}
            modifiedAt={file.modifiedAt}
            className="size-9"
          />
        </div>
      )}
      <span
        className={`line-clamp-2 w-full break-all text-center text-[11px] leading-tight ${
          markedForDeletion ? 'text-red-100/70 line-through' : 'text-[#c4d0da]'
        }`}
      >
        {file.name}
      </span>
    </button>
  )
}

function DeleteWorkflowThreadModal({
  state,
  busy,
  onDismiss,
  onConfirm,
  onToggleFile,
}: {
  state: DeleteWorkflowThreadDialogState
  busy: boolean
  onDismiss: () => void
  onConfirm: () => void
  onToggleFile: (relativePath: string) => void
}) {
  const outputFileCount = state.fileCandidates.length
  const selectedFileCount = state.fileCandidates.filter((file) => file.selected).length
  const hasOutputFiles = outputFileCount > 0
  const confirmLabel =
    selectedFileCount > 0
      ? `Delete task + ${selectedFileCount} file${selectedFileCount === 1 ? '' : 's'}`
      : 'Delete task'

  return (
    <ModalLayer
      onDismiss={onDismiss}
      dismissDisabled={busy}
      paddingClassName="px-6"
      labelledBy="delete-thread-modal-title"
      describedBy="delete-thread-modal-description"
      panelClassName="w-full max-w-[640px] overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3 px-6 pt-6">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-red-400/10 text-red-200">
            <Trash2 className="size-5" />
          </div>
          <div className="min-w-0">
            <h2
              id="delete-thread-modal-title"
              className="truncate text-base font-semibold text-[#eef3f7]"
            >
              Delete {state.thread.label}?
            </h2>
            <p
              id="delete-thread-modal-description"
              className="mt-1 text-[13px] leading-5 text-[#8f9daa]"
            >
              {hasOutputFiles
                ? 'Select the files you want to keep.'
                : state.thread.status === 'running'
                  ? 'This will stop the run in progress and clear the task.'
                  : "This will clear the task's chat and saved progress."}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          disabled={busy}
          aria-label="Cancel"
          className="rounded-lg p-1.5 text-[#788390] transition hover:bg-white/8 hover:text-white disabled:cursor-default disabled:opacity-45"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="px-6 pb-6 pt-5">
        {hasOutputFiles ? (
          <div className="rounded-2xl border border-white/8 bg-white/4 px-4 py-4">
            <div className="flex items-center gap-2 text-[13px] text-[#c4d0da]">
              <Folder className="size-4 text-[#7aacca]" strokeWidth={1.5} />
              <span className="font-medium">Files</span>
              <span className="text-[#83909d]">{outputFileCount}</span>
            </div>
            <div className="mt-3 max-h-[320px] overflow-y-auto">
              <div className="grid grid-cols-4 gap-3">
                {state.fileCandidates.map((candidate) => (
                  <DeleteThreadOutputFileTile
                    key={candidate.entry.relativePath}
                    candidate={candidate}
                    busy={busy}
                    onToggle={onToggleFile}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <div
          className={`flex flex-wrap items-center justify-end gap-2 ${
            hasOutputFiles ? 'mt-5' : ''
          }`}
        >
          <button
            type="button"
            onClick={onDismiss}
            disabled={busy}
            className="rounded-lg px-3.5 py-2 text-xs font-medium text-[#c4d0da] transition hover:bg-white/8 disabled:cursor-default disabled:opacity-45"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-lg bg-red-400/16 px-3.5 py-2 text-xs font-medium text-red-100 ring-1 ring-red-300/20 transition hover:bg-red-400/22 disabled:cursor-default disabled:opacity-45"
          >
            {busy ? (
              <span className="inline-flex items-center gap-2">
                <LoaderCircle className="size-3.5 animate-spin" />
                Deleting
              </span>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </ModalLayer>
  )
}

function DeleteWorkspaceFileModal({
  state,
  busy,
  onDismiss,
  onConfirm,
}: {
  state: DeleteWorkspaceFileDialogState
  busy: boolean
  onDismiss: () => void
  onConfirm: () => void
}) {
  const { entry } = state
  const kindLabel = entry.type === 'directory' ? 'folder' : 'file'

  return (
    <ModalLayer
      onDismiss={onDismiss}
      dismissDisabled={busy}
      paddingClassName="px-6"
      labelledBy="delete-workspace-file-modal-title"
      describedBy="delete-workspace-file-modal-description"
      panelClassName="w-full max-w-[420px] overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
        <h2
          id="delete-workspace-file-modal-title"
          className="text-sm font-medium text-[#e4e8ed]"
        >
          Are you sure you want to delete this {kindLabel}?
        </h2>
        <button
          type="button"
          onClick={onDismiss}
          disabled={busy}
          aria-label="Cancel"
          className="rounded-lg p-1.5 text-[#788390] transition hover:bg-white/8 hover:text-white disabled:cursor-default disabled:opacity-45"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div
        id="delete-workspace-file-modal-description"
        className="flex flex-col items-center gap-5 px-5 py-6"
      >
        <div
          title={entry.relativePath}
          className="flex w-[180px] flex-col items-center gap-2 rounded-xl p-2"
        >
          {entry.type === 'directory' ? (
            <FolderOpen className="size-10 text-[#7aacca]" strokeWidth={1.25} />
          ) : (
            <WorkspaceFileIcon
              path={entry.relativePath}
              modifiedAt={entry.modifiedAt}
              className="size-10"
            />
          )}
          <span className="line-clamp-2 w-full break-all text-center text-[11px] leading-tight text-[#c4d0da]">
            {entry.name}
          </span>
        </div>

        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onDismiss}
            disabled={busy}
            className="rounded-lg border border-white/8 px-3.5 py-2 text-xs font-medium text-[#c4d0da] transition hover:bg-white/8 disabled:cursor-default disabled:opacity-45"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-lg bg-red-400/16 px-3.5 py-2 text-xs font-medium text-red-100 ring-1 ring-red-300/20 transition hover:bg-red-400/22 disabled:cursor-default disabled:opacity-45"
          >
            {busy ? (
              <span className="inline-flex items-center gap-2">
                <LoaderCircle className="size-3.5 animate-spin" />
                Deleting
              </span>
            ) : (
              'Delete'
            )}
          </button>
        </div>
      </div>
    </ModalLayer>
  )
}

const MCP_CONNECTORS = [
  {
    id: 'openai_docs',
    name: 'OpenAI Docs',
    description: 'Official OpenAI developer docs MCP. No extra auth required.',
    payload: {
      name: 'openai_docs',
      transport: 'streamable_http' as const,
      url: 'https://developers.openai.com/mcp',
      authMode: 'none' as const,
    },
  },
  {
    id: 'context7',
    name: 'Context7',
    description: 'Live developer documentation over a local stdio MCP server.',
    payload: {
      name: 'context7',
      transport: 'stdio' as const,
      command: 'npx',
      args: ['-y', '@upstash/context7-mcp'],
    },
  },
  {
    id: 'slack',
    name: 'Slack',
    description:
      'Slack requires a fixed client app identity and does not support dynamic client registration, so this connector cannot be added automatically yet.',
    unavailableReason:
      'Not currently supported through MarbleOS because Slack MCP rejects generic dynamic client registration.',
    payload: {
      name: 'slack',
      transport: 'streamable_http' as const,
      url: 'https://mcp.slack.com/mcp',
      authMode: 'oauth' as const,
    },
  },
] satisfies Array<{
  id: string
  name: string
  description: string
  unavailableReason?: string
  payload: AddCodexMcpServerInput
}>

function getVisibleBuiltinToolGroups(providerId: AiProviderId | null | undefined) {
  return BUILTIN_TOOL_GROUPS.filter(
    (group) =>
      group.id !== NATIVE_WEB_SEARCH_BUILTIN_ID || supportsNativeWebSearch(providerId),
  )
}

type McpFormMode = 'connectors' | 'custom-http' | 'custom-stdio'
type CustomHttpAuthMode = 'oauth' | 'bearer_token' | 'none'

const DEFAULT_SANDBOX_MODE: SandboxMode = 'danger-full-access'

function normalizeSandboxMode(mode: SandboxMode | null | undefined): SandboxMode {
  return mode ?? DEFAULT_SANDBOX_MODE
}

function isCodexRuntimeReady(status: CodexStatus | null | undefined) {
  return Boolean(
    status?.available &&
      (status.source !== 'bundled' || status.bundledNodeAvailable),
  )
}

function getIsoTimestamp(value: string | null | undefined) {
  if (!value) {
    return 0
  }

  const timestamp = Date.parse(value)
  return Number.isNaN(timestamp) ? 0 : timestamp
}

function compareIsoTimestampsDesc(left: string | null | undefined, right: string | null | undefined) {
  return getIsoTimestamp(right) - getIsoTimestamp(left)
}

function isAgentModeRenderer() {
  if (typeof window === 'undefined') {
    return false
  }

  try {
    return new URL(window.location.href).searchParams.get('marbleAgentMode') === '1'
  } catch {
    return false
  }
}

let rendererLoggingInitialized = false

function getRunningWorkflowToolSetupDescription(itemTitle: string) {
  return `You cannot connect new tools while a task is running. Finish or stop the active task, then come back here to set up ${itemTitle}.`
}

function RunningWorkflowToolSetupNotice() {
  return (
    <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 px-4 py-4">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-200">
          <LoaderCircle className="size-4 animate-spin" />
        </div>
        <div>
          <p className="text-sm font-medium text-[#f2d9a3]">
            Tool setup is paused
          </p>
          <p className="mt-1 text-sm leading-6 text-[#c3ccd4]">
            Marble will re-enable tool setup as soon as the active task is no longer running.
          </p>
        </div>
      </div>
    </div>
  )
}

function RunningWorkflowToolSetupModal({
  itemTitle,
  onDismiss,
}: {
  itemTitle: string
  onDismiss: () => void
}) {
  return (
    <ModalLayer
      onDismiss={onDismiss}
      labelledBy="tool-setup-blocked-title"
      describedBy="tool-setup-blocked-description"
      panelClassName="flex w-full max-w-[520px] flex-col overflow-hidden rounded-[28px] border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] shadow-2xl"
    >
      <div className="flex shrink-0 items-start justify-between border-b border-white/8 px-6 py-5">
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-[#6f8190]">
            Connections
          </p>
          <h2 id="tool-setup-blocked-title" className="mt-1 text-xl font-semibold text-[#e4e8ed]">
            Task running
          </h2>
          <p id="tool-setup-blocked-description" className="mt-2 max-w-xl text-sm leading-6 text-[#8f9daa]">
            {getRunningWorkflowToolSetupDescription(itemTitle)}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-[#9fb0bd] transition hover:bg-white/8 hover:text-white"
        >
          Close
        </button>
      </div>

      <div className="px-6 py-5">
        <RunningWorkflowToolSetupNotice />
      </div>

      <div className="flex justify-end border-t border-white/8 px-6 py-4">
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-xl bg-[#2f4554] px-5 py-2 text-[12px] font-medium text-[#dce9f2] transition hover:bg-[#3a5568]"
        >
          Close
        </button>
      </div>
    </ModalLayer>
  )
}

function getWorkspaceLabel(
  workspaceRoot: string | null,
  workspaceName?: string | null,
): string | null {
  const trimmedWorkspaceName = workspaceName?.trim()
  if (trimmedWorkspaceName) {
    return trimmedWorkspaceName
  }

  if (!workspaceRoot) {
    return null
  }

  const parts = workspaceRoot.split(/[\\/]/).filter(Boolean)
  return parts.at(-1) ?? workspaceRoot
}

function buildMarbleMemoryContext(
  marbleMemory: MarbleMemory | null | undefined,
  workspaceRoot: string | null,
): MarbleMemoryContext {
  const workspace =
    workspaceRoot && marbleMemory?.byWorkspace
      ? marbleMemory.byWorkspace[workspaceRoot] ?? null
      : null
  const talkTranscriptWorkspace =
    workspaceRoot && marbleMemory?.talkTranscriptsByWorkspace
      ? marbleMemory.talkTranscriptsByWorkspace[workspaceRoot] ?? null
      : null
  const global = workspaceRoot ? null : marbleMemory?.global ?? null
  const talkTranscriptGlobal = workspaceRoot
    ? null
    : marbleMemory?.talkTranscriptGlobal ?? null
  const effectiveText = [
    workspace?.text,
    global?.text,
    talkTranscriptWorkspace?.text,
    talkTranscriptGlobal?.text,
  ].filter(Boolean).join('\n\n').trim()

  return {
    global,
    workspace,
    talkTranscriptGlobal,
    talkTranscriptWorkspace,
    effectiveText: effectiveText || null,
  }
}

function getMarbleMemoryText(
  marbleMemory: MarbleMemory | null | undefined,
  workspaceRoot: string | null,
): string {
  if (workspaceRoot) {
    return marbleMemory?.byWorkspace?.[workspaceRoot]?.text ?? ''
  }

  return marbleMemory?.global?.text ?? ''
}

function serializeRendererLogValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) {
    return value
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }

  if (typeof value === 'bigint') {
    return value.toString()
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
    }
  }

  if (Array.isArray(value)) {
    return value.map((item) => serializeRendererLogValue(item, seen))
  }

  if (typeof value === 'object') {
    if (seen.has(value)) {
      return '[Circular]'
    }

    seen.add(value)
    const entries = Object.entries(value).map(([key, entryValue]) => [
      key,
      serializeRendererLogValue(entryValue, seen),
    ])
    seen.delete(value)
    return Object.fromEntries(entries)
  }

  return String(value)
}

function formatRendererLogArgs(args: unknown[]) {
  return args
    .map((arg) => {
      if (typeof arg === 'string') {
        return arg
      }

      try {
        return JSON.stringify(serializeRendererLogValue(arg))
      } catch {
        return String(arg)
      }
    })
    .join(' ')
}

function forwardRendererLog(
  level: 'debug' | 'info' | 'warn' | 'error',
  message: string,
  context?: unknown,
) {
  if (typeof window === 'undefined' || !window.marble?.logRendererEvent) {
    return
  }

  try {
    window.marble.logRendererEvent({
      level,
      message,
      context,
      href: window.location.href,
      timestamp: new Date().toISOString(),
    })
  } catch {
    // Ignore log forwarding failures in the renderer.
  }
}

function initializeRendererFileLogging() {
  if (rendererLoggingInitialized || typeof window === 'undefined') {
    return
  }

  rendererLoggingInitialized = true

  const originalConsole = {
    debug: window.console.debug.bind(window.console),
    log: window.console.log.bind(window.console),
    info: window.console.info.bind(window.console),
    warn: window.console.warn.bind(window.console),
    error: window.console.error.bind(window.console),
  }

  window.console.debug = (...args: unknown[]) => {
    forwardRendererLog('debug', formatRendererLogArgs(args), args.map((arg) => serializeRendererLogValue(arg)))
    originalConsole.debug(...args)
  }

  window.console.log = (...args: unknown[]) => {
    forwardRendererLog('info', formatRendererLogArgs(args), args.map((arg) => serializeRendererLogValue(arg)))
    originalConsole.log(...args)
  }

  window.console.info = (...args: unknown[]) => {
    forwardRendererLog('info', formatRendererLogArgs(args), args.map((arg) => serializeRendererLogValue(arg)))
    originalConsole.info(...args)
  }

  window.console.warn = (...args: unknown[]) => {
    forwardRendererLog('warn', formatRendererLogArgs(args), args.map((arg) => serializeRendererLogValue(arg)))
    originalConsole.warn(...args)
  }

  window.console.error = (...args: unknown[]) => {
    forwardRendererLog('error', formatRendererLogArgs(args), args.map((arg) => serializeRendererLogValue(arg)))
    originalConsole.error(...args)
  }

  window.addEventListener('error', (event) => {
    forwardRendererLog('error', event.message || 'Unhandled renderer error.', {
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
      error: serializeRendererLogValue(event.error),
    })
  })

  window.addEventListener('unhandledrejection', (event) => {
    forwardRendererLog('error', 'Unhandled promise rejection in renderer.', {
      reason: serializeRendererLogValue(event.reason),
    })
  })

  forwardRendererLog('info', 'Renderer file logging initialized.', {
    href: window.location.href,
  })
}

function appAsset(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
}

const NAV_TAB_ICONS = {
  home: appAsset('icons/nav-apps.svg'),
  browse: appAsset('icons/nav-discover.svg'),
  saved: appAsset('icons/nav-saved.svg'),
} as const

function buildPromptPreview(content: string) {
  const normalized = content.split(/\r?\n/).slice(0, 40).join('\n')
  return normalized.slice(0, 6000)
}

function buildFileContextKey(primaryPath: string | null, secondaryPath: string | null) {
  if (!primaryPath) {
    return ''
  }

  if (!secondaryPath) {
    return primaryPath
  }

  return [primaryPath, secondaryPath].sort().join('::')
}

function getWorkspaceParentPath(path: string | null) {
  if (!path) {
    return null
  }

  const slashIndex = path.lastIndexOf('/')
  return slashIndex === -1 ? null : path.slice(0, slashIndex)
}

function isWorkspacePathOrDescendant(
  path: string | null,
  ancestorPath: string,
) {
  if (!path) {
    return false
  }

  return path === ancestorPath || path.startsWith(`${ancestorPath}/`)
}

function resolveFolderPathAfterWorkspaceDelete(
  currentPath: string | null,
  deletedPath: string,
  entries: WorkspaceEntry[],
) {
  if (!currentPath) {
    return null
  }

  const folderPathSet = new Set(
    entries
      .filter((entry) => entry.type === 'directory')
      .map((entry) => entry.relativePath),
  )

  if (!isWorkspacePathOrDescendant(currentPath, deletedPath)) {
    return folderPathSet.has(currentPath) ? currentPath : null
  }

  let candidate = getWorkspaceParentPath(currentPath)
  while (candidate && !folderPathSet.has(candidate)) {
    candidate = getWorkspaceParentPath(candidate)
  }

  return candidate
}

function dedupeToolGroups(groups: ToolGroup[]) {
  const seen = new Set<string>()
  return groups.filter((group) => {
    if (seen.has(group.id)) {
      return false
    }

    seen.add(group.id)
    return true
  })
}

function dedupeConnectorIds(connectors: ScheduledTaskConnector[] | undefined) {
  const seen = new Set<string>()
  const connectorIds: string[] = []

  for (const connector of connectors ?? []) {
    const connectorId = (connector.id ?? '').trim()
    if (!connectorId || seen.has(connectorId)) {
      continue
    }
    seen.add(connectorId)
    connectorIds.push(connectorId)
  }

  return connectorIds
}

function resolveCombinedAppId(appIds: string[]) {
  const normalizedAppIds = Array.from(
    new Set(
      appIds
        .map((appId) => normalizeNativeWebSearchAppId(appId))
        .filter(Boolean),
    ),
  )

  if (normalizedAppIds.length === 0) {
    return null
  }

  if (normalizedAppIds.length === 1) {
    return normalizedAppIds[0]
  }

  return normalizedAppIds.sort().join('+')
}

function resolveScheduledTaskAppId(task: Pick<ScheduledTask, 'connectors'>) {
  return resolveCombinedAppId(dedupeConnectorIds(task.connectors))
}

function getBuiltinGroupIdsForAppId(appId: string | null) {
  const normalizedAppId = normalizeNativeWebSearchAppId(appId)
  if (!normalizedAppId) {
    return []
  }

  const baseAppId = normalizedAppId.split('::')[0]
  return Array.from(
    new Set(
      baseAppId
        .split('+')
        .map((groupId) => groupId.trim())
        .filter((groupId) => groupId.startsWith('__builtin_')),
    ),
  )
}

function toWorkspacePromptPath(path: string) {
  if (!path) {
    return './'
  }

  return path.startsWith('./') ? path : `./${path.replace(/^\.?\//, '')}`
}

function buildFileConversationPrompt(input: {
  filePath: string
  secondaryFilePath?: string | null
  request: string
  selectionSummary?: string
}) {
  const sections =
    input.secondaryFilePath
      ? [
          'Active files:',
          `- ${toWorkspacePromptPath(input.filePath)}`,
          `- ${toWorkspacePromptPath(input.secondaryFilePath)}`,
          'Treat both files as the primary context for the request. Read both from the workspace before responding.',
          'Cross-reference the files when useful, and if the user asks for edits, update whichever of these files are relevant.',
        ]
      : [
          `Active file: ${toWorkspacePromptPath(input.filePath)}`,
          'Treat this file as the primary context for the request. Read it directly from the workspace before responding.',
          'If the user asks for edits, make the changes directly in this file when possible.',
        ]

  if (input.selectionSummary) {
    sections.push(`Selection context: ${input.selectionSummary}`)
  }

  sections.push(`User request: ${input.request.trim()}`)

  return sections.join('\n\n')
}

function isFileActionDebugEnabled() {
  return window.localStorage.getItem('marble:debug:file-actions') === '1'
}

function collectWorkflowRunAppIds(runs: AgentRun[]) {
  const seen = new Set<string>()
  const appIds: string[] = []

  for (const run of runs) {
    if (run.fileContextKey) {
      continue
    }

    const appId = run.appId?.trim()
    if (!appId || seen.has(appId)) {
      continue
    }

    seen.add(appId)
    appIds.push(appId)
  }

  return appIds
}

function collectCompletedWorkflowRunIds(runs: AgentRun[]) {
  const completedRunIds = new Set<string>()

  for (const run of runs) {
    if (run.fileContextKey || run.status !== 'completed') {
      continue
    }

    completedRunIds.add(run.id)
  }

  return completedRunIds
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function normalizeStoredRun(run: AgentRun): AgentRun | null {
  if (!run || typeof run !== 'object' || typeof run.id !== 'string') {
    return null
  }

  if (run.status !== 'running' && run.status !== 'completed' && run.status !== 'failed') {
    return null
  }

  const wasRunning = run.status === 'running'
  const events = Array.isArray(run.events) ? run.events : []
  const hasTerminalEvent = events.some(
    (event) => event?.type === 'session.complete' || event?.type === 'session.error',
  )
  const needsInterruptedEvent = wasRunning || (run.status === 'failed' && !hasTerminalEvent)

  return {
    ...run,
    appId: normalizeNativeWebSearchAppId(run.appId) || null,
    outputDirectoryRelativePath:
      normalizeTaskOutputDirectoryRelativePath(run.outputDirectoryRelativePath) || null,
    status: wasRunning ? 'failed' : run.status,
    events: needsInterruptedEvent
      ? [
          ...events,
          {
            type: 'session.error',
            message: RELOADED_CODEX_RUN_INTERRUPTED_MESSAGE,
            timestamp: new Date().toISOString(),
          },
        ]
      : events,
  }
}

function normalizeLoadedTalkModeState(state: TalkModeState | null) {
  const runs = (state?.runs ?? [])
    .map((run) => normalizeStoredRun(run))
    .filter((run): run is AgentRun => run !== null)
  const threadRootIds = new Set(runs.map((run) => run.threadRootId))
  const taskCards = (state?.taskCards ?? [])
    .map((card) => normalizeStoredTalkModeTaskCard(card))
    .filter((card) => threadRootIds.has(card.threadRootId))
  const boards = state?.boards?.length
    ? [...state.boards].sort((first, second) =>
        first.sortIndex - second.sortIndex,
      )
    : [createDefaultTalkModeBoard()]
  const boardIds = new Set(boards.map((board) => board.boardId))
  const activeBoardId =
    state?.activeBoardId && boardIds.has(state.activeBoardId)
      ? state.activeBoardId
      : boards[0].boardId
  const taskCardGroups = (state?.taskCardGroups ?? []).flatMap((group) => {
    const cardIds = group.cardIds.filter((cardId) =>
      taskCards.some((card) => card.cardId === cardId),
    )
    return cardIds.length > 0
      ? [
          {
            ...group,
            boardId: group.boardId ?? DEFAULT_TALK_MODE_BOARD_ID,
            cardIds,
          },
        ]
      : []
  })

  return { boards, activeBoardId, runs, taskCards, taskCardGroups }
}

function buildWorkflowThreadsFromRuns(
  runs: AgentRun[],
  transcriptCache: AgentRunTranscriptCache,
): WorkflowThread[] {
  transcriptCache.retainRunIds(runs.map((run) => run.id))
  const grouped = new Map<string, WorkflowThread>()

  for (const run of runs) {
    const rootId = run.threadRootId
    const existing = grouped.get(rootId)
    const turn: WorkflowThreadTurn = {
      id: run.id,
      appId: run.appId,
      prompt: run.prompt,
      selectedToolIds: run.selectedToolIds,
      outputDirectoryRelativePath: run.outputDirectoryRelativePath,
      displayAttachments: run.displayAttachments,
      instructionSkills: run.instructionSkills,
      taskContext: run.taskContext,
      promptEdits: run.promptEdits,
      createdAt: run.createdAt,
      status: run.status,
      events: transcriptCache.getItems(run.id, run.events),
    }

    if (!existing) {
      grouped.set(rootId, {
        id: rootId,
        appId: run.appId ?? '',
        label: run.workflowLabel ?? 'Task thread',
        prompt: run.prompt,
        outputDirectoryRelativePath: run.outputDirectoryRelativePath,
        latestActivityAt: run.createdAt,
        status: run.status,
        events: turn.events,
        turns: [turn],
      })
      continue
    }

    existing.turns.push(turn)
    if (compareIsoTimestampsDesc(existing.latestActivityAt, run.createdAt) >= 0) {
      existing.prompt = run.prompt
      existing.latestActivityAt = run.createdAt
      existing.status = run.status
      existing.events = turn.events
    }
    if (run.appId && !existing.appId) {
      existing.appId = run.appId
    }
    if (run.outputDirectoryRelativePath && !existing.outputDirectoryRelativePath) {
      existing.outputDirectoryRelativePath = run.outputDirectoryRelativePath
    }
  }

  return Array.from(grouped.values())
    .map((thread) => ({
      ...thread,
      turns: [...thread.turns].sort(
        (left, right) => getIsoTimestamp(left.createdAt) - getIsoTimestamp(right.createdAt),
      ),
    }))
    .sort((left, right) => {
      const timestampOrder = compareIsoTimestampsDesc(
        left.latestActivityAt,
        right.latestActivityAt,
      )
      if (timestampOrder !== 0) {
        return timestampOrder
      }

      return left.id.localeCompare(right.id)
    })
}

function updateRunsWithCodexEvent(
  runs: AgentRun[],
  payload: { runId: string; event: AgentStreamEvent },
) {
  let changed = false
  const nextRuns = runs.map((run) => {
    if (run.id !== payload.runId) {
      return run
    }

    changed = true
    const nextEvents = [...run.events, payload.event]
    const nextRun = {
      ...run,
      events: nextEvents,
    }

    if (payload.event.type === 'session.complete') {
      return {
        ...nextRun,
        status: payload.event.success ? 'completed' as const : 'failed' as const,
        exitCode: payload.event.exitCode,
      }
    }

    if (payload.event.type === 'session.error') {
      return {
        ...nextRun,
        status: 'failed' as const,
      }
    }

    return nextRun
  })

  return changed ? nextRuns : runs
}

async function buildTalkCurrentTurnImageRunContext(
  currentTurnImageAttachments?: TalkModeAttachment[] | null,
) {
  const visibleAttachments = Array.isArray(currentTurnImageAttachments)
    ? currentTurnImageAttachments.filter(
        (attachment) => attachment.source === 'pasted-chat-image',
      )
    : []

  if (visibleAttachments.length === 0) {
    return {
      hiddenContext: null as string | null,
      hiddenImages: null as CodexRunImageContext[] | null,
    }
  }

  const hiddenImages = await window.marble.readTalkAttachmentImages({
    attachments: visibleAttachments,
  })

  return {
    hiddenContext: null,
    hiddenImages: hiddenImages.length > 0 ? hiddenImages : null,
  }
}

function joinHiddenContexts(...contexts: Array<string | null | undefined>) {
  const joined = contexts
    .map((context) => (context ?? '').trim())
    .filter(Boolean)
    .join('\n\n')

  return joined || null
}

function resolveTaskOutputDirectory(input: {
  outputDirectoryRelativePath?: string | null
  outputFolderName?: string | null
  label?: string | null
  prompt?: string | null
  id?: string | null
}) {
  return (
    normalizeTaskOutputDirectoryRelativePath(input.outputDirectoryRelativePath) ||
    buildTaskOutputDirectoryRelativePath({
      outputFolderName: input.outputFolderName,
      label: input.label,
      prompt: input.prompt,
      id: input.id,
    })
  )
}

function emptyScheduledTaskDraft(
  prompt = '',
  name = '',
  connectors: ScheduledTaskConnector[] = [],
  outputFolderName?: string | null,
): ScheduledTaskDraft {
  const hasOutputNameSource = Boolean(
    (typeof outputFolderName === 'string' && outputFolderName.trim()) ||
      name.trim() ||
      prompt.trim(),
  )
  const resolvedOutputFolderName = hasOutputNameSource
    ? buildTaskOutputFolderName({
        outputFolderName,
        label: name,
        prompt,
      })
    : undefined
  return {
    name,
    description: '',
    prompt,
    outputFolderName: resolvedOutputFolderName,
    outputDirectoryRelativePath: resolvedOutputFolderName
      ? buildTaskOutputDirectoryRelativePath({
          outputFolderName: resolvedOutputFolderName,
        })
      : undefined,
    connectors,
  }
}

function formatMcpTransport(server: CodexMcpServerSummary) {
  if (server.transport.type === 'streamable_http') {
    return redactMcpUrlCredentials(server.transport.url)
  }

  const args = server.transport.args?.join(' ') ?? ''
  return [server.transport.command, args].filter(Boolean).join(' ')
}

function formatMcpAuthStatus(server: CodexMcpServerSummary) {
  if (
    server.transport.type === 'streamable_http' &&
    (server.transport.bearer_token_env_var ||
      hasMcpBearerAuthorizationHeader(server))
  ) {
    return 'bearer token'
  }

  if (!server.auth_status) {
    return 'unknown'
  }

  if (server.auth_status === 'unsupported') {
    return 'no auth required'
  }

  return server.auth_status.replace(/_/g, ' ')
}

function isAuthenticatedMcpServer(server: CodexMcpServerSummary) {
  return ['authenticated', 'logged_in', 'authorized'].includes(server.auth_status ?? '')
}

function mcpServerNeedsBrowserSignIn(
  status: CodexMcpServerStatus | undefined,
) {
  return status?.authStatus === 'notLoggedIn'
}

function canLoginMcpServer(server: CodexMcpServerSummary) {
  if (server.transport.type !== 'streamable_http') {
    return false
  }

  if (
    server.transport.bearer_token_env_var ||
    hasMcpBearerAuthorizationHeader(server)
  ) {
    return false
  }

  const authStatus = server.auth_status ?? ''
  return authStatus !== '' && authStatus !== 'unsupported'
}

/* ------------------------------------------------------------------ */
/*  App                                                                */
/* ------------------------------------------------------------------ */

function hasChatGptCodexAuth(status: CodexAuthStatus | null | undefined) {
  const authMethod = status?.authMethod
  return (
    (authMethod === 'chatgpt' || authMethod === 'chatgptAuthTokens') &&
    status?.accountType === 'chatgpt'
  )
}

function isChatGptReauthRequiredError(error: unknown) {
  return isChatGptReauthRequiredMessage(error)
}

function parseAppVersion(version: string): number[] | null {
  const normalized = version.trim()
  if (!normalized) {
    return null
  }

  const parts = normalized.split('.')
  if (parts.some((part) => !/^\d+$/.test(part))) {
    return null
  }

  return parts.map((part) => Number.parseInt(part, 10))
}

function compareAppVersions(left: string, right: string) {
  const leftParts = parseAppVersion(left)
  const rightParts = parseAppVersion(right)

  if (!leftParts && !rightParts) {
    return 0
  }

  if (!leftParts) {
    return -1
  }

  if (!rightParts) {
    return 1
  }

  const totalParts = Math.max(leftParts.length, rightParts.length)
  for (let index = 0; index < totalParts; index += 1) {
    const leftValue = leftParts[index] ?? 0
    const rightValue = rightParts[index] ?? 0

    if (leftValue !== rightValue) {
      return leftValue > rightValue ? 1 : -1
    }
  }

  return 0
}

const EMPTY_WORKSPACE_ENTRIES: WorkspaceEntry[] = []

function logRendererAppUpdateStatus(status: AppUpdateStatus, source: string) {
  console.info('[updater] renderer status observed.', {
    source,
    status: status.status,
    targetVersion: status.version,
    downloadedAt: status.downloadedAt,
    hasError: Boolean(status.error),
    error: status.error,
  })
}

function getErrorMessage(error: unknown) {
  let message: string
  if (error instanceof Error) {
    message = error.message
  } else if (error && typeof error === 'object') {
    try {
      message = JSON.stringify(error)
    } catch {
      message = String(error)
    }
  } else {
    message = String(error)
  }

  return formatUserFacingErrorMessage(message)
}

function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapPayload | null>(null)
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [selectedSecondaryPath, setSelectedSecondaryPath] = useState<string | null>(null)
  const [workspaceImportTargetFolderPath, setWorkspaceImportTargetFolderPath] =
    useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<FileContents | null>(null)
  const [selectedSecondaryFile, setSelectedSecondaryFile] = useState<FileContents | null>(null)
  const [fileError, setFileError] = useState('')
  const [secondaryFileError, setSecondaryFileError] = useState('')
  const [runs, setRuns] = useState<AgentRun[]>([])
  const runsRef = useRef<AgentRun[]>([])
  const runTranscriptCacheRef = useRef(new AgentRunTranscriptCache())
  const [talkRuns, setTalkRuns] = useState<AgentRun[]>([])
  const talkRunsRef = useRef<AgentRun[]>([])
  const talkRunTranscriptCacheRef = useRef(new AgentRunTranscriptCache())
  const scheduledRunTranscriptCacheRef = useRef(new AgentRunTranscriptCache())
  const [chatError, setChatError] = useState('')
  const [isBootstrapping, setIsBootstrapping] = useState(true)
  const [whatsNewEntry, setWhatsNewEntry] = useState<{ version: string; markdown: string } | null>(
    null,
  )
  const [whatsNewDismissBusy, setWhatsNewDismissBusy] = useState(false)
  const [appUpdateStatus, setAppUpdateStatus] = useState<AppUpdateStatus>({
    status: 'idle',
    version: null,
    downloadedAt: null,
    error: null,
  })
  const [appUpdatePromptDetail, setAppUpdatePromptDetail] = useState<{
    version: string
    text: string
  } | null>(null)
  const [dismissedAppUpdateKey, setDismissedAppUpdateKey] = useState<string | null>(null)
  const [appUpdateInstallBusy, setAppUpdateInstallBusy] = useState(false)
  const [setupPanelOpen, setSetupPanelOpen] = useState(false)
  const [setupBusyAction, setSetupBusyAction] = useState<
    'connect' | 'create-workspace' | 'reset-history' | null
  >(null)
  const [setupError, setSetupError] = useState('')
  const [setupCloseConfirmOpen, setSetupCloseConfirmOpen] = useState(false)
  const [chatGptReauthDialogOpen, setChatGptReauthDialogOpen] = useState(false)
  const [chatGptReauthBusy, setChatGptReauthBusy] = useState(false)
  const [chatGptReauthStatus, setChatGptReauthStatus] = useState('')
  const [chatGptReauthError, setChatGptReauthError] = useState('')
  const [reauthClientId, setReauthClientId] = useState<string | null>(null)
  const [chatGptSignInSuccessOpen, setChatGptSignInSuccessOpen] = useState(false)
  const [selectedAiProvider, setSelectedAiProvider] = useState<AiProviderId>('marble')
  const [marbleMemoryDraft, setMarbleMemoryDraft] = useState('')
  const [marbleMemorySaveBusy, setMarbleMemorySaveBusy] = useState(false)
  const [marbleMemorySaveError, setMarbleMemorySaveError] = useState('')
  const [marbleMemorySaveSuccess, setMarbleMemorySaveSuccess] = useState('')
  const marbleMemoryDraftWorkspaceRootRef = useRef<string | null>(null)
  const [workspaceImportBusy, setWorkspaceImportBusy] = useState(false)
  const [openAiApiKeyInput, setOpenAiApiKeyInput] = useState('')
  const [claudeApiKeyInput, setClaudeApiKeyInput] = useState('')
  const [claudeModelInput, setClaudeModelInput] = useState<string>(DEFAULT_CLAUDE_PROXY_MODEL)
  const [sandboxMode, setSandboxMode] = useState<SandboxMode>(DEFAULT_SANDBOX_MODE)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [chatSearchOpen, setChatSearchOpen] = useState(false)
  const [chatSearchQuery, setChatSearchQuery] = useState('')
  const [pendingOpenTalkCardId, setPendingOpenTalkCardId] = useState<string | null>(null)
  const [pendingChatSearchScrollTarget, setPendingChatSearchScrollTarget] =
    useState<ChatSearchMatchTarget | null>(null)
  const chatSearchInputRef = useRef<HTMLInputElement | null>(null)
  const [mcpPanelOpen, setMcpPanelOpen] = useState(false)
  const [mcpFormMode, setMcpFormMode] = useState<McpFormMode>('connectors')
  const [mcpServers, setMcpServers] = useState<CodexMcpServerSummary[]>([])
  const [mcpServerStatuses, setMcpServerStatuses] = useState<CodexMcpServerStatus[]>([])
  const [mcpServersLoaded, setMcpServersLoaded] = useState(false)
  const [mcpServerStatusesLoaded, setMcpServerStatusesLoaded] = useState(false)
  const [mcpLoading, setMcpLoading] = useState(false)
  const [mcpBusyAction, setMcpBusyAction] = useState<string | null>(null)
  const mcpActionInFlightRef = useRef<string | null>(null)
  const cancelledMcpActionKeysRef = useRef(new Set<string>())
  const [mcpError, setMcpError] = useState('')
  const [mcpOauthLoginSetup, setMcpOauthLoginSetup] = useState<{
    name: string
    authorizationUrl: string
  } | null>(null)
  const [codexAuthStatus, setCodexAuthStatus] = useState<CodexAuthStatus | null>(null)
  const [toolSetupBlockedItem, setToolSetupBlockedItem] = useState<BrowseCatalogItem | null>(null)
  const [customHttpName, setCustomHttpName] = useState('')
  const [customHttpUrl, setCustomHttpUrl] = useState('')
  const [customHttpAuthMode, setCustomHttpAuthMode] =
    useState<CustomHttpAuthMode>('oauth')
  const [customHttpBearerToken, setCustomHttpBearerToken] = useState('')
  const [customStdioName, setCustomStdioName] = useState('')
  const [customStdioCommand, setCustomStdioCommand] = useState('')
  const [customStdioArgs, setCustomStdioArgs] = useState('')
  const [customStdioEnv, setCustomStdioEnv] = useState('')
  const [rightPanelMode, setRightPanelMode] = useState<RightPanelMode>('apps')
  const [homeTab, setHomeTab] = useState<HomeTab>('home')
  const [talkModeOpen, setTalkModeOpen] = useState(false)
  const [chatSearchExperienceOverride, setChatSearchExperienceOverride] =
    useState<MarbleExperienceMode | null>(null)
  const [openTalkSavedTaskId, setOpenTalkSavedTaskId] = useState<string | null>(null)
  const [talkBoards, setTalkBoards] = useState<TalkModeBoardState[]>(() => [
    createDefaultTalkModeBoard(),
  ])
  const [activeTalkBoardId, setActiveTalkBoardId] = useState<string>(
    DEFAULT_TALK_MODE_BOARD_ID,
  )
  const [talkTaskCards, setTalkTaskCards] = useState<TalkTaskCard[]>([])
  const [talkTaskCardGroups, setTalkTaskCardGroups] = useState<
    TalkTaskCardGroup[]
  >([])
  const [talkPersistenceError, setTalkPersistenceError] = useState('')
  const applyLoadedTalkModeState = useCallback((state: TalkModeState | null) => {
    const normalized = normalizeLoadedTalkModeState(state)
    talkRunsRef.current = normalized.runs
    setTalkRuns(normalized.runs)
    setTalkBoards(normalized.boards)
    setActiveTalkBoardId(normalized.activeBoardId)
    setTalkTaskCards(normalized.taskCards)
    setTalkTaskCardGroups(normalized.taskCardGroups)
    setTalkPersistenceError('')
    return normalized
  }, [])
  const [activeAppId, setActiveAppId] = useState<string | null>(null)
  const [workspacePickerOpen, setWorkspacePickerOpen] = useState(false)
  const [workspacePickerItems, setWorkspacePickerItems] = useState<WorkspaceListItem[]>([])
  const [workspacePickerLoading, setWorkspacePickerLoading] = useState(false)
  const [workspacePickerError, setWorkspacePickerError] = useState('')
  const [workspacePickerSelectingRoot, setWorkspacePickerSelectingRoot] =
    useState<string | null>(null)
  const [workspacePickerActionRoot, setWorkspacePickerActionRoot] =
    useState<string | null>(null)
  const [, setOpenedAppIds] = useState<string[]>([])
  const [classicTaskStorageRuntime, setClassicTaskStorageRuntime] =
    useState<ClassicTaskStorageRuntimeState>({
      workspaceRoot: null,
      status: 'idle',
      errorMessage: '',
    })
  const [activeWorkflowThreadId, setActiveWorkflowThreadId] = useState<string | null>(null)
  const [deletingWorkflowThreadId, setDeletingWorkflowThreadId] = useState<string | null>(null)
  const [scanningWorkflowThreadId, setScanningWorkflowThreadId] = useState<string | null>(null)
  const [deleteWorkflowThreadDialog, setDeleteWorkflowThreadDialog] =
    useState<DeleteWorkflowThreadDialogState | null>(null)
  const [deleteWorkspaceFileDialog, setDeleteWorkspaceFileDialog] =
    useState<DeleteWorkspaceFileDialogState | null>(null)
  const [seenCompletedTurnIds, setSeenCompletedTurnIds] = useState<Set<string>>(new Set())
  const [mergedOrbs, setMergedOrbs] = useState<MergedOrb[]>([])
  const [scheduledTasks, setScheduledTasks] = useState<ScheduledTask[]>([])
  const [scheduledTasksLoading, setScheduledTasksLoading] = useState(false)
  const [scheduledTasksError, setScheduledTasksError] = useState('')
  const [activeScheduledTaskId, setActiveScheduledTaskId] = useState<string | null>(null)
  const [activeScheduledTaskRuns, setActiveScheduledTaskRuns] = useState<ScheduledTaskRun[]>([])
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false)
  const [scheduleModalBusy, setScheduleModalBusy] = useState(false)
  const [scheduleModalError, setScheduleModalError] = useState('')
  const [workflowInputDetectionBusy, setWorkflowInputDetectionBusy] = useState(false)
  const [scheduleDraft, setScheduleDraft] = useState<ScheduledTaskDraft>(
    emptyScheduledTaskDraft(),
  )
  const [taskRunLookup, setTaskRunLookup] = useState<Record<string, ScheduledTaskRunLookupEntry>>(
    {},
  )
  const [activeScheduledRunIds, setActiveScheduledRunIds] = useState<string[]>([])
  const [viewerExpanded, setViewerExpanded] = useState(false)
  const [spreadsheetSelection, setSpreadsheetSelection] =
    useState<SpreadsheetSelection | null>(null)
  const [fileSuggestions, setFileSuggestions] = useState<FileActionSuggestion[]>([])
  const [fileSuggestionsLoading, setFileSuggestionsLoading] = useState(false)
  const [fileSuggestionsError, setFileSuggestionsError] = useState('')
  const [lastFileSuggestionAction, setLastFileSuggestionAction] = useState('')
  const [fileThreadRootIds, setFileThreadRootIds] = useState<Record<string, string>>({})
  const logRef = useRef<HTMLDivElement | null>(null)
  const refreshTimerRef = useRef<number | null>(null)
  const viewerRef = useRef<HTMLElement | null>(null)
  const workspacePickerRef = useRef<HTMLDivElement | null>(null)
  const windowReadySentRef = useRef(false)
  const classicTaskStorageRuntimeRef = useRef<ClassicTaskStorageRuntimeState>({
    workspaceRoot: null,
    status: 'idle',
    errorMessage: '',
  })

  useEffect(() => {
    initializeRendererFileLogging()
    console.info('App mounted.')
  }, [])

  useEffect(() => {
    runsRef.current = runs
  }, [runs])

  useEffect(() => {
    talkRunsRef.current = talkRuns
  }, [talkRuns])

  useEffect(() => {
    classicTaskStorageRuntimeRef.current = classicTaskStorageRuntime
  }, [classicTaskStorageRuntime])

  const workspaceUploadEntries = workspace?.files ?? EMPTY_WORKSPACE_ENTRIES
  const tree = useMemo(() => buildTree(workspaceUploadEntries), [workspaceUploadEntries])
  const workspaceFolderPathSet = useMemo(
    () =>
      new Set(
        workspaceUploadEntries
          .filter((entry) => entry.type === 'directory')
          .map((entry) => entry.relativePath),
      ),
    [workspaceUploadEntries],
  )
  const workspaceRoot = workspace?.root ?? bootstrap?.workspaceRoot ?? null
  const workspaceLabel = getWorkspaceLabel(workspaceRoot, bootstrap?.workspaceName)

  const classicTaskRunsReady = isClassicTaskStorageReady(
    classicTaskStorageRuntime,
    workspaceRoot,
  )
  const classicTaskStorageError =
    classicTaskStorageRuntime.workspaceRoot === workspaceRoot &&
    classicTaskStorageRuntime.status === 'error'
      ? classicTaskStorageRuntime.errorMessage
      : ''
  const isRunning = runs.some((run) => run.status === 'running')
  const codexBusy = isRunning || activeScheduledRunIds.length > 0
  const viewerVisible = !!selectedPath
  const viewerIsExpanded = viewerVisible && viewerExpanded

  useEffect(() => {
    liveAgentItemsStore.clearAll()
  }, [workspaceRoot])

  const openChatSearch = useCallback(() => {
    setChatSearchOpen(true)
    setWorkspacePickerOpen(false)
  }, [])

  const closeChatSearch = useCallback(() => {
    setChatSearchOpen(false)
  }, [])

  useEffect(() => {
    if (!chatSearchOpen) {
      return
    }

    const frame = window.requestAnimationFrame(() => {
      chatSearchInputRef.current?.focus()
      chatSearchInputRef.current?.select()
    })

    return () => {
      window.cancelAnimationFrame(frame)
    }
  }, [chatSearchOpen])

  useEffect(() => {
    function handleGlobalSearchShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        openChatSearch()
        return
      }

      if (event.key === 'Escape' && chatSearchOpen) {
        event.preventDefault()
        closeChatSearch()
      }
    }

    window.addEventListener('keydown', handleGlobalSearchShortcut)
    return () => {
      window.removeEventListener('keydown', handleGlobalSearchShortcut)
    }
  }, [chatSearchOpen, closeChatSearch, openChatSearch])

  useEffect(() => {
    if (!workspacePickerOpen) {
      return
    }

    function handleDocumentPointerDown(event: MouseEvent) {
      const target = event.target
      if (
        target instanceof Node &&
        workspacePickerRef.current &&
        !workspacePickerRef.current.contains(target)
      ) {
        setWorkspacePickerOpen(false)
      }
    }

    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setWorkspacePickerOpen(false)
      }
    }

    document.addEventListener('mousedown', handleDocumentPointerDown)
    document.addEventListener('keydown', handleDocumentKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleDocumentPointerDown)
      document.removeEventListener('keydown', handleDocumentKeyDown)
    }
  }, [workspacePickerOpen])

  useEffect(() => {
    if (sidebarCollapsed || viewerIsExpanded) {
      setWorkspacePickerOpen(false)
    }
  }, [sidebarCollapsed, viewerIsExpanded])

  useEffect(() => {
    if (
      workspaceImportTargetFolderPath &&
      !workspaceFolderPathSet.has(workspaceImportTargetFolderPath)
    ) {
      setWorkspaceImportTargetFolderPath(null)
    }
  }, [workspaceFolderPathSet, workspaceImportTargetFolderPath])

  const activeFileContextKey = useMemo(
    () => buildFileContextKey(selectedPath, selectedSecondaryPath),
    [selectedPath, selectedSecondaryPath],
  )
  const isSelectedSpreadsheet = useMemo(
    () => !!selectedPath && isSpreadsheetFile(selectedPath),
    [selectedPath],
  )
  const isSelectedDelimitedSpreadsheet = useMemo(
    () => !!selectedPath && isDelimitedSpreadsheetFile(selectedPath),
    [selectedPath],
  )
  const isSelectedMarkdown = useMemo(
    () => !!selectedPath && isMarkdownFile(selectedPath),
    [selectedPath],
  )
  const isSelectedSvg = useMemo(
    () => !!selectedPath && isSvgFile(selectedPath),
    [selectedPath],
  )
  const isSelectedHtml = useMemo(
    () => !!selectedPath && isHtmlFile(selectedPath),
    [selectedPath],
  )
  const isSelectedPdf = useMemo(
    () => isPdfPreviewContent(selectedPath, selectedFile),
    [selectedPath, selectedFile],
  )
  const isSelectedImage = useMemo(
    () => !!selectedPath && isImageFile(selectedPath),
    [selectedPath],
  )
  const isSelectedSecondarySpreadsheet = useMemo(
    () => !!selectedSecondaryPath && isSpreadsheetFile(selectedSecondaryPath),
    [selectedSecondaryPath],
  )
  const isSelectedSecondaryDelimitedSpreadsheet = useMemo(
    () => !!selectedSecondaryPath && isDelimitedSpreadsheetFile(selectedSecondaryPath),
    [selectedSecondaryPath],
  )
  const isSelectedSecondaryMarkdown = useMemo(
    () => !!selectedSecondaryPath && isMarkdownFile(selectedSecondaryPath),
    [selectedSecondaryPath],
  )
  const isSelectedSecondarySvg = useMemo(
    () => !!selectedSecondaryPath && isSvgFile(selectedSecondaryPath),
    [selectedSecondaryPath],
  )
  const isSelectedSecondaryHtml = useMemo(
    () => !!selectedSecondaryPath && isHtmlFile(selectedSecondaryPath),
    [selectedSecondaryPath],
  )
  const isSelectedSecondaryPdf = useMemo(
    () => isPdfPreviewContent(selectedSecondaryPath, selectedSecondaryFile),
    [selectedSecondaryPath, selectedSecondaryFile],
  )
  const isSelectedSecondaryImage = useMemo(
    () => !!selectedSecondaryPath && isImageFile(selectedSecondaryPath),
    [selectedSecondaryPath],
  )

  const promptPreview = useMemo(() => {
    if (!selectedFile?.content || selectedFile.isBinary) {
      return ''
    }

    return buildPromptPreview(selectedFile.content)
  }, [selectedFile])
  const secondaryPromptPreview = useMemo(() => {
    if (!selectedSecondaryFile?.content || selectedSecondaryFile.isBinary) {
      return ''
    }

    return buildPromptPreview(selectedSecondaryFile.content)
  }, [selectedSecondaryFile])

  const mcpServerMap = useMemo(
    () => new Map(mcpServers.map((server) => [server.name, server])),
    [mcpServers],
  )
  const mcpServerStatusMap = useMemo(() => {
    const statusMap = new Map(mcpServerStatuses.map((server) => [server.name, server]))
    const e2eCuratedStatus = buildE2eCuratedApifyStatus(
      bootstrap?.installedCuratedAppIds ?? [],
    )

    if (e2eCuratedStatus && !statusMap.has(e2eCuratedStatus.name)) {
      statusMap.set(e2eCuratedStatus.name, e2eCuratedStatus)
    }

    return statusMap
  }, [bootstrap?.installedCuratedAppIds, mcpServerStatuses])
  const browseCatalog = useMemo(() => getBrowseCatalog(), [])

  const savedAiProviderId = bootstrap?.aiConnection.providerId
  const aiReady = Boolean(
    bootstrap?.aiConnection.configured &&
      (savedAiProviderId !== 'marble' || bootstrap.chatGptModel),
  )
  const hasApifyKey = Boolean(bootstrap?.providerKeys.apify)
  const hasOpenAiKey = Boolean(bootstrap?.providerKeys.openai)
  const toolAvailable = useCallback(
    (group: ToolGroup) => hasToolProviderKey(group.id, { apify: hasApifyKey, openai: hasOpenAiKey }),
    [hasApifyKey, hasOpenAiKey],
  )
  const savedClaudeModel = bootstrap?.aiConnection.proxyModel
  const savedAiConnectionDraft = useMemo(
    () =>
      buildSavedAiConnectionDraft({
        providerId: savedAiProviderId ?? null,
        proxyModel: savedClaudeModel ?? null,
      }),
    [savedAiProviderId, savedClaudeModel],
  )
  const activeMarbleMemoryText = getMarbleMemoryText(
    bootstrap?.marbleMemory,
    workspaceRoot,
  )
  const activeMarbleMemoryScope = workspaceRoot ? 'workspace' : 'global'
  const applyAiConnectionDraft = useCallback((draft: AiConnectionDraft) => {
    setSelectedAiProvider(draft.providerId)
    setOpenAiApiKeyInput(draft.openAiApiKey)
    setClaudeApiKeyInput(draft.claudeApiKey)
    setClaudeModelInput(draft.claudeModel)
  }, [])

  const resetAiConnectionDraftToSaved = useCallback(() => {
    applyAiConnectionDraft(savedAiConnectionDraft)
    setSetupError('')
  }, [applyAiConnectionDraft, savedAiConnectionDraft])

  const hasUnsavedConnectionChanges = (() => {
    if (selectedAiProvider !== savedAiConnectionDraft.providerId) return true
    if (selectedAiProvider === 'openai' && openAiApiKeyInput !== savedAiConnectionDraft.openAiApiKey) return true
    if (selectedAiProvider === 'claude' && claudeApiKeyInput !== savedAiConnectionDraft.claudeApiKey) return true
    if (selectedAiProvider === 'claude' && claudeModelInput !== savedAiConnectionDraft.claudeModel) return true
    return false
  })()

  const openSetupPanel = useCallback(() => {
    resetAiConnectionDraftToSaved()
    setMarbleMemorySaveError('')
    setMarbleMemorySaveSuccess('')
    setSetupCloseConfirmOpen(false)
    setSetupPanelOpen(true)
  }, [resetAiConnectionDraftToSaved])

  function closeSetupPanel() {
    setSetupCloseConfirmOpen(false)
    setSetupPanelOpen(false)
  }

  function discardSetupPanelChanges() {
    resetAiConnectionDraftToSaved()
    closeSetupPanel()
  }

  const openChatGptReauthDialog = useCallback(() => {
    setReauthClientId(null)
    setSetupPanelOpen(false)
    setSetupCloseConfirmOpen(false)
    setChatGptReauthStatus('')
    setChatGptReauthError('')
    setChatGptReauthDialogOpen(true)
    setChatError(CHATGPT_REAUTH_REQUIRED_UI_MESSAGE)
  }, [])

  const hasUnsavedMarbleMemoryChanges =
    marbleMemoryDraft !== activeMarbleMemoryText
  const hasUnsavedSetupChanges =
    hasUnsavedConnectionChanges || hasUnsavedMarbleMemoryChanges

  function requestCloseSetupPanel() {
    if (hasUnsavedSetupChanges) {
      setSetupCloseConfirmOpen(true)
      return
    }
    closeSetupPanel()
  }

  const appUpdateReadyKey =
    appUpdateStatus.status === 'downloaded'
      ? appUpdateStatus.version ?? appUpdateStatus.downloadedAt ?? 'downloaded'
      : null
  const showAppUpdatePrompt =
    appUpdateReadyKey !== null && dismissedAppUpdateKey !== appUpdateReadyKey
  const showAppUpdateHeaderButton =
    appUpdateReadyKey !== null && dismissedAppUpdateKey === appUpdateReadyKey
  const appUpdatePromptDetailText =
    appUpdateStatus.version &&
    appUpdatePromptDetail?.version === appUpdateStatus.version
      ? appUpdatePromptDetail.text
      : null
  const appUpdateSettingsDescription =
    appUpdatePromptDetailText ??
    'Marble will close and reopen to apply the latest improvements.'

  useEffect(() => {
    console.info('[updater] renderer prompt state.', {
      status: appUpdateStatus.status,
      targetVersion: appUpdateStatus.version,
      downloadedAt: appUpdateStatus.downloadedAt,
      hasError: Boolean(appUpdateStatus.error),
      error: appUpdateStatus.error,
      readyKey: appUpdateReadyKey,
      dismissedKey: dismissedAppUpdateKey,
      showPrompt: showAppUpdatePrompt,
      showHeaderButton: showAppUpdateHeaderButton,
      installBusy: appUpdateInstallBusy,
      hasPromptDetail: Boolean(appUpdatePromptDetailText),
      promptDetailVersion: appUpdatePromptDetail?.version ?? null,
    })
  }, [
    appUpdateInstallBusy,
    appUpdatePromptDetail?.version,
    appUpdatePromptDetailText,
    appUpdateReadyKey,
    appUpdateStatus.downloadedAt,
    appUpdateStatus.error,
    appUpdateStatus.status,
    appUpdateStatus.version,
    dismissedAppUpdateKey,
    showAppUpdateHeaderButton,
    showAppUpdatePrompt,
  ])

  useEffect(() => {
    const version =
      appUpdateStatus.status === 'downloaded' && appUpdateStatus.version
        ? appUpdateStatus.version.trim()
        : ''
    if (!version) {
      setAppUpdatePromptDetail(null)
      return
    }

    let cancelled = false
    setAppUpdatePromptDetail((current) =>
      current?.version === version ? current : null,
    )

    void fetchChangelogEntryForVersion(version)
      .then((entry) => {
        if (cancelled) {
          return
        }

        const updatePrompt = entry?.updatePrompt?.trim() ?? ''
        console.info('[updater] renderer prompt detail loaded.', {
          targetVersion: version,
          hasChangelogEntry: Boolean(entry),
          hasUpdatePrompt: Boolean(updatePrompt),
        })
        setAppUpdatePromptDetail(
          updatePrompt ? { version, text: updatePrompt } : null,
        )
      })
      .catch((error) => {
        if (!cancelled) {
          console.warn('[updater] renderer prompt detail failed.', {
            targetVersion: version,
            message: getErrorMessage(error),
          })
          setAppUpdatePromptDetail(null)
        }
      })

    return () => {
      cancelled = true
    }
  }, [appUpdateStatus.status, appUpdateStatus.version])

  const handleInstallAppUpdate = useCallback(async () => {
    if (appUpdateInstallBusy) {
      console.info('[updater] renderer install ignored.', {
        reason: 'busy',
        status: appUpdateStatus.status,
        targetVersion: appUpdateStatus.version,
        downloadedAt: appUpdateStatus.downloadedAt,
      })
      return
    }

    setAppUpdateInstallBusy(true)
    console.info('[updater] renderer install requested.', {
      status: appUpdateStatus.status,
      targetVersion: appUpdateStatus.version,
      downloadedAt: appUpdateStatus.downloadedAt,
    })

    try {
      const result = await window.marble.installAppUpdate()
      console.info('[updater] renderer install response.', {
        installing: result.installing,
        status: appUpdateStatus.status,
        targetVersion: appUpdateStatus.version,
        downloadedAt: appUpdateStatus.downloadedAt,
      })
      if (!result.installing) {
        setAppUpdateInstallBusy(false)
      }
    } catch (error) {
      console.warn('[updater] renderer install failed.', {
        message: getErrorMessage(error),
        status: appUpdateStatus.status,
        targetVersion: appUpdateStatus.version,
        downloadedAt: appUpdateStatus.downloadedAt,
      })
      setAppUpdateInstallBusy(false)
    }
  }, [
    appUpdateInstallBusy,
    appUpdateStatus.downloadedAt,
    appUpdateStatus.status,
    appUpdateStatus.version,
  ])

  function dismissAppUpdatePrompt() {
    if (!appUpdateReadyKey) {
      return
    }

    console.info('[updater] renderer prompt dismissed.', {
      readyKey: appUpdateReadyKey,
      status: appUpdateStatus.status,
      targetVersion: appUpdateStatus.version,
      downloadedAt: appUpdateStatus.downloadedAt,
    })
    setDismissedAppUpdateKey(appUpdateReadyKey)
  }

  const handleDismissWhatsNew = useCallback(async () => {
    if (!whatsNewEntry || whatsNewDismissBusy) {
      return
    }

    setWhatsNewDismissBusy(true)

    try {
      await window.marble.markAppVersionSeen(whatsNewEntry.version)
    } catch (error) {
      console.warn('Unable to persist seen app version.', {
        version: whatsNewEntry.version,
        message: error instanceof Error ? error.message : String(error),
      })
    } finally {
      setWhatsNewDismissBusy(false)
      setWhatsNewEntry(null)
    }
  }, [whatsNewDismissBusy, whatsNewEntry])

  const whatsNewModal = whatsNewEntry ? (
    <WhatsNewModal
      version={whatsNewEntry.version}
      markdown={whatsNewEntry.markdown}
      dismissing={whatsNewDismissBusy}
      onDismiss={() => void handleDismissWhatsNew()}
    />
  ) : null
  const appUpdatePrompt = showAppUpdatePrompt ? (
    <div className="fixed bottom-6 right-6 z-[60] w-[340px] max-w-[calc(100vw-3rem)] overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] p-4 shadow-2xl shadow-black/40 backdrop-blur">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[#3F72A8] text-white">
          <Download className="size-3.5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#6f8190]">Update ready</p>
              <h2 className="mt-1 text-sm font-semibold text-[#eef3f7]">
                New version of MarbleOS
              </h2>
            </div>
            <button
              type="button"
              onClick={dismissAppUpdatePrompt}
              disabled={appUpdateInstallBusy}
              aria-label="Dismiss update prompt"
              className="-mr-1 -mt-1 rounded-md p-1 text-[#788390] transition hover:bg-white/8 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <p className="mt-2 text-xs leading-5 text-[#9fb0bd]">
            {appUpdateSettingsDescription}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleInstallAppUpdate()}
              disabled={appUpdateInstallBusy}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#3F72A8] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#35608C] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {appUpdateInstallBusy ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : null}
              Update now
            </button>
            <button
              type="button"
              onClick={dismissAppUpdatePrompt}
              disabled={appUpdateInstallBusy}
              className="rounded-full px-3 py-1.5 text-xs text-[#788390] transition hover:text-[#cdd6df] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Later
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : null
  const dismissChatGptReauthDialog = () => {
    if (chatGptReauthBusy) {
      return
    }

    setChatGptReauthDialogOpen(false)
    setChatGptReauthStatus('')
    setChatGptReauthError('')
  }
  const reauthAccounts = codexAuthStatus?.chatGptAccounts ?? []
  const selectedReauthClientId =
    reauthClientId ?? reauthAccounts.find((account) => account.active)?.clientId ?? ''
  const chatGptReauthDialog = chatGptReauthDialogOpen ? (
    <ModalLayer
      onDismiss={dismissChatGptReauthDialog}
      dismissDisabled={chatGptReauthBusy}
      labelledBy="chatgpt-reauth-title"
      describedBy="chatgpt-reauth-description"
      zIndexClassName="z-[80]"
      panelClassName="w-full max-w-[460px] rounded-2xl border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] p-6 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#7aacca]/25 bg-[#7aacca]/10 text-[#bfe0f2]">
            <LogIn className="size-5" />
          </div>
          <div className="min-w-0">
            <h2 id="chatgpt-reauth-title" className="text-lg font-semibold text-[#e4e8ed]">
              Your ChatGPT session has expired
            </h2>
            <p
              id="chatgpt-reauth-description"
              className="mt-3 text-sm leading-6 text-[#9fb0bd]"
            >
              Reconnect your ChatGPT account to continue running tasks.
            </p>
            <ChatGptConsent />
          </div>
        </div>
        <button
          type="button"
          onClick={dismissChatGptReauthDialog}
          disabled={chatGptReauthBusy}
          className="rounded-lg p-1.5 text-[#788390] transition hover:bg-white/8 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Close"
        >
          <X className="size-4" />
        </button>
      </div>

      {reauthAccounts.length > 0 ? (
        <select
          aria-label="ChatGPT account"
          value={selectedReauthClientId}
          disabled={chatGptReauthBusy}
          onChange={(event) => setReauthClientId(event.target.value)}
          className="mt-4 w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-sm text-[#e4e8ed]"
        >
          {reauthAccounts.map(({ clientId, label }) => (
            <option key={clientId} value={clientId}>{label}</option>
          ))}
          <option value="">Use a new account</option>
        </select>
      ) : null}
      {chatGptReauthStatus ? (
        <div className="mt-5 rounded-xl border border-[#7aacca]/20 bg-[#7aacca]/10 px-3 py-2.5 text-sm leading-5 text-[#c8dfed]">
          {chatGptReauthStatus}
        </div>
      ) : null}

      {chatGptReauthError ? (
        <div className="mt-5 rounded-xl bg-red-900/20 px-3 py-2.5 text-sm leading-5 text-red-300">
          {chatGptReauthError}
        </div>
      ) : null}

      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={dismissChatGptReauthDialog}
          disabled={chatGptReauthBusy}
          className="inline-flex items-center justify-center rounded-full border border-white/10 px-4 py-2 text-sm font-medium text-[#9fb0bd] transition hover:bg-white/8 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          Not now
        </button>
        <button
          type="button"
          onClick={() => void handleChatGptReauthSignIn()}
          disabled={chatGptReauthBusy}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#3b6b8a] px-4 py-2 text-sm font-medium text-[#eaf0f6] transition hover:bg-[#4a7d9e] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {chatGptReauthBusy ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <LogIn className="size-4" />
          )}
          {chatGptReauthBusy ? 'Waiting for sign-in' : 'Continue with ChatGPT'}
        </button>
      </div>
    </ModalLayer>
  ) : null
  const chatGptSignInSuccessModal = chatGptSignInSuccessOpen ? (
    <ModalLayer
      onDismiss={() => setChatGptSignInSuccessOpen(false)}
      labelledBy="chatgpt-sign-in-success-title"
      describedBy="chatgpt-sign-in-success-description"
      zIndexClassName="z-[70]"
      panelClassName="w-full max-w-[440px] rounded-2xl border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] p-6 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="chatgpt-sign-in-success-title" className="text-lg font-semibold text-[#e4e8ed]">
            ChatGPT connected
          </h2>
          <p
            id="chatgpt-sign-in-success-description"
            className="mt-3 text-sm leading-6 text-[#9fb0bd]"
          >
            You've successfully signed in with ChatGPT! Your ChatGPT subscription is now
            powering MarbleOS.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setChatGptSignInSuccessOpen(false)}
          className="rounded-lg p-1.5 text-[#788390] transition hover:bg-white/8 hover:text-white"
          aria-label="Close"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={() => setChatGptSignInSuccessOpen(false)}
          className="rounded-full bg-[#3b6b8a] px-5 py-2 text-sm font-medium text-[#eaf0f6] transition hover:bg-[#4a7d9e]"
        >
          Close
        </button>
      </div>
    </ModalLayer>
  ) : null
  const deleteWorkspaceFileModal = deleteWorkspaceFileDialog ? (
    <DeleteWorkspaceFileModal
      state={deleteWorkspaceFileDialog}
      busy={workspaceImportBusy}
      onDismiss={() => {
        if (workspaceImportBusy) {
          return
        }

        setDeleteWorkspaceFileDialog(null)
      }}
      onConfirm={() => {
        void confirmDeleteWorkspaceFile()
      }}
    />
  ) : null
  const marbleMemoryContext = useMemo(
    () => buildMarbleMemoryContext(bootstrap?.marbleMemory, workspaceRoot),
    [bootstrap?.marbleMemory, workspaceRoot],
  )
  const connectedApifyActorToolGroups = useMemo(
    () => buildConnectedApifyActorToolGroups(bootstrap?.connectedApifyActors ?? []),
    [bootstrap?.connectedApifyActors],
  )
  const toolGroups = useMemo(
    () => [
      ...buildToolGroups(mcpServerStatusMap, bootstrap?.installedCuratedAppIds ?? []),
      ...connectedApifyActorToolGroups,
    ].filter(toolAvailable),
    [bootstrap?.installedCuratedAppIds, connectedApifyActorToolGroups, mcpServerStatusMap, toolAvailable],
  )
  const visibleToolGroups = useMemo(
    () => dedupeToolGroups(toolGroups),
    [toolGroups],
  )
  const visibleTalkToolGroups = useMemo(
    () =>
      dedupeToolGroups(
        buildToolGroups(mcpServerStatusMap, bootstrap?.installedCuratedAppIds ?? [], {
          includeUncatalogedMcp: true,
        }).filter(toolAvailable),
      ),
    [bootstrap?.installedCuratedAppIds, mcpServerStatusMap, toolAvailable],
  )
  const visibleBuiltinToolGroups = useMemo(
    () => getVisibleBuiltinToolGroups(savedAiProviderId).filter(toolAvailable),
    [savedAiProviderId, toolAvailable],
  )
  const availableToolGroupsById = useMemo(() => {
    return new Map(
      [...visibleBuiltinToolGroups, ...visibleTalkToolGroups].map((group) => [
        group.id,
        group,
      ]),
    )
  }, [visibleBuiltinToolGroups, visibleTalkToolGroups])

  const orbItems = useMemo(() => {
    // Built-in tools always appear first
    const builtins: OrbItem[] = visibleBuiltinToolGroups.map((group) => ({
      kind: 'single',
      group,
    }))

    // Connected apps from MCP.
    const connected: OrbItem[] = visibleToolGroups.map((group) => ({
      kind: 'single',
      group,
    }))

    // Rebuild merged orbs using latest tool groups (tools may have changed)
    const allAvailableGroups = [...visibleBuiltinToolGroups, ...visibleToolGroups]
    const merged: OrbItem[] = mergedOrbs
      .map((orb) => {
        const freshGroups = orb.groups
          .map((g) => allAvailableGroups.find((tg) => tg.id === g.id))
          .filter((g): g is ToolGroup => g !== undefined)
        if (freshGroups.length < 2) return null
        return {
          kind: 'merged' as const,
          orb: { ...orb, groups: freshGroups },
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
    return [...builtins, ...connected, ...merged]
  }, [visibleBuiltinToolGroups, visibleToolGroups, mergedOrbs])
  const activeOrbItem = useMemo(
    () => orbItems.find((item) => orbId(item) === activeAppId) ?? null,
    [activeAppId, orbItems],
  )

  const activeScheduledTask = useMemo(
    () => scheduledTasks.find((task) => task.id === activeScheduledTaskId) ?? null,
    [activeScheduledTaskId, scheduledTasks],
  )
  const talkSavedTasks = useMemo(
    () =>
      scheduledTasks
        .filter((task) => task.source === 'talk-save-task')
        .map((task) => ({
          id: task.id,
          title: task.name,
          description: task.description,
          prompt: task.prompt,
          simpleView: task.simpleView,
        })),
    [scheduledTasks],
  )

  const ensureAppAvailable = useCallback(
    (appId: string | null) => {
      const normalizedAppId = normalizeNativeWebSearchAppId(appId)
      if (!normalizedAppId) {
        return null
      }

      if (!normalizedAppId.includes('+')) {
        return normalizedAppId
      }

      if (orbItems.some((item) => orbId(item) === normalizedAppId)) {
        return normalizedAppId
      }

      const groupsById = new Map<string, ToolGroup>()
      for (const item of orbItems) {
        for (const group of orbGroups(item)) {
          if (!groupsById.has(group.id)) {
            groupsById.set(group.id, group)
          }
        }
      }

      const groupIds = normalizedAppId.split('+')
      const groups = groupIds
        .map((groupId) => groupsById.get(groupId))
        .filter((group): group is ToolGroup => Boolean(group))
      if (groups.length !== groupIds.length) {
        return normalizedAppId
      }

      setMergedOrbs((current) => {
        if (current.some((orb) => orb.id === normalizedAppId)) {
          return current
        }
        return [...current, { id: normalizedAppId, groups }]
      })

      return normalizedAppId
    },
    [orbItems],
  )

  const ensureScheduledTaskAppAvailable = useCallback(
    (task: Pick<ScheduledTask, 'connectors'>) => ensureAppAvailable(resolveScheduledTaskAppId(task)),
    [ensureAppAvailable],
  )

  const upsertScheduledWorkflowRun = useCallback(
    (task: ScheduledTask, run: ScheduledTaskRun, appId: string | null, threadRootId: string) => {
      const runStatus: AgentRun['status'] =
        run.status === 'completed' ? 'completed' : run.status === 'failed' ? 'failed' : 'running'
      const nextRun: AgentRun = {
        id: run.id,
        threadRootId,
        workflowLabel: task.name || 'Saved task',
        appId,
        filePath: null,
        secondaryFilePath: null,
        fileContextKey: null,
        outputDirectoryRelativePath:
          normalizeTaskOutputDirectoryRelativePath(
            run.outputDirectoryRelativePath ??
              task.outputDirectoryRelativePath ??
              null,
          ) || null,
        prompt: run.prompt || task.prompt,
        promptEdits: run.promptEdits,
        createdAt: run.createdAt,
        status: runStatus,
        exitCode: run.exitCode ?? undefined,
        events: run.events,
      }

      setRuns((currentRuns) => {
        if (!currentRuns.some((existingRun) => existingRun.id === run.id)) {
          return [...currentRuns, nextRun]
        }

        return currentRuns.map((existingRun) =>
          existingRun.id === run.id
            ? {
                ...existingRun,
                ...nextRun,
              }
            : existingRun,
        )
      })
      setTalkRuns((currentRuns) => {
        if (!currentRuns.some((existingRun) => existingRun.id === run.id)) {
          return [...currentRuns, nextRun]
        }

        return currentRuns.map((existingRun) =>
          existingRun.id === run.id
            ? {
                ...existingRun,
                ...nextRun,
              }
            : existingRun,
        )
      })
    },
    [],
  )

  const workflowThreads = useMemo(
    () => buildWorkflowThreadsFromRuns(runs, runTranscriptCacheRef.current),
    [runs],
  )
  const talkWorkflowThreads = useMemo(
    () => buildWorkflowThreadsFromRuns(talkRuns, talkRunTranscriptCacheRef.current),
    [talkRuns],
  )
  const chatSearchSurface = getChatSearchSurface({
    chatSearchExperienceOverride,
    experienceMode: bootstrap?.experienceMode,
    talkModeOpen,
    workspaceAvailable: Boolean(workspace),
  })
  const chatSearchEntries = useMemo(
    () =>
      buildChatSearchEntriesForSurface({
        buildCanvasEntries: () => buildCanvasChatSearchEntries(workflowThreads),
        buildTalkEntries: () =>
          buildTalkChatSearchEntries(talkWorkflowThreads, talkTaskCards),
        open: chatSearchOpen,
        surface: chatSearchSurface,
      }),
    [
      chatSearchOpen,
      chatSearchSurface,
      talkTaskCards,
      talkWorkflowThreads,
      workflowThreads,
    ],
  )
  const reportTalkPersistenceFailure = useCallback(
    (
      operation: string,
      error: unknown,
      context: Record<string, unknown> = {},
    ) => {
      setTalkPersistenceError(
        'Marble could not save Talk tasks. Current cards may not reopen after restart.',
      )
      console.warn('Unable to persist Talk mode state.', {
        workspaceRoot,
        operation,
        ...context,
        message: getErrorMessage(error),
      })
    },
    [workspaceRoot],
  )
  const reportClassicTaskStorageSqliteWriteFailure = useCallback(
    (
      reason: string,
      error: unknown,
      context: Record<string, unknown> = {},
    ) => {
      const errorMessage = getErrorMessage(error)
      console.warn('Unable to persist Classic task run to SQLite.', {
        workspaceRoot,
        reason,
        ...context,
        message: errorMessage,
      })
    },
    [workspaceRoot],
  )
  const upsertPersistedClassicTaskRun = useCallback(
    async (run: AgentRun, reason: string) => {
      if (
        !workspaceRoot ||
        !isClassicTaskStorageReady(
          classicTaskStorageRuntimeRef.current,
          workspaceRoot,
        )
      ) {
        return false
      }

      const compactedRun = compactTalkModeRunForPersistence(run)
      try {
        await window.marble.upsertClassicTaskRun({
          workspaceRoot,
          run: compactedRun,
        })
        return true
      } catch (error) {
        reportClassicTaskStorageSqliteWriteFailure(reason, error, {
          runId: run.id,
          threadRootId: run.threadRootId,
          runCount: 1,
        })
        return false
      }
    },
    [reportClassicTaskStorageSqliteWriteFailure, workspaceRoot],
  )
  const deletePersistedTaskThreadRuns = useCallback(
    async (threadRootId: string, reason: string) => {
      if (
        !workspaceRoot ||
        !isClassicTaskStorageReady(
          classicTaskStorageRuntimeRef.current,
          workspaceRoot,
        )
      ) {
        return false
      }

      try {
        await window.marble.deleteTaskThreadRuns({
          workspaceRoot,
          threadRootId,
        })
        return true
      } catch (error) {
        reportClassicTaskStorageSqliteWriteFailure(reason, error, {
          threadRootId,
          runCount: 0,
        })
        return false
      }
    },
    [reportClassicTaskStorageSqliteWriteFailure, workspaceRoot],
  )
  const createPersistedTalkRun = useCallback(
    async (run: AgentRun) => {
      if (!workspaceRoot) {
        return false
      }

      try {
        await window.marble.createTalkModeRun({
          workspaceRoot,
          run: compactTalkModeRunForPersistence(run),
        })
        setTalkPersistenceError('')
        return true
      } catch (error) {
        reportTalkPersistenceFailure('create-run', error, {
          runId: run.id,
          threadRootId: run.threadRootId,
        })
        return false
      }
    },
    [reportTalkPersistenceFailure, workspaceRoot],
  )
  const appendPersistedTalkRunEvent = useCallback(
    async (runId: string, event: AgentStreamEvent) => {
      if (!workspaceRoot) {
        return
      }

      const compactedEvent = compactTalkModeStateEventForPersistence(event)
      if (!compactedEvent) {
        return
      }

      try {
        await window.marble.appendTalkModeRunEvent({
          workspaceRoot,
          runId,
          event: compactedEvent,
        })
        setTalkPersistenceError('')
      } catch (error) {
        reportTalkPersistenceFailure('append-run-event', error, {
          runId,
          eventType: event.type,
        })
      }
    },
    [reportTalkPersistenceFailure, workspaceRoot],
  )
  const createPersistedTalkBoard = useCallback(async () => {
    if (!workspaceRoot) {
      throw new Error('Open a workspace before creating a Talk board.')
    }

    try {
      const { board } = await window.marble.createTalkModeBoard({ workspaceRoot })
      setTalkBoards((current) => [...current, board])
      setActiveTalkBoardId(board.boardId)
      setTalkPersistenceError('')
      return board
    } catch (error) {
      reportTalkPersistenceFailure('create-board', error, { workspaceRoot })
      throw error
    }
  }, [reportTalkPersistenceFailure, workspaceRoot])
  const setPersistedActiveTalkBoard = useCallback(
    (boardId: string) => {
      if (!workspaceRoot || boardId === activeTalkBoardId) {
        return
      }

      setActiveTalkBoardId(boardId)
      void window.marble
        .setActiveTalkModeBoard({ workspaceRoot, boardId })
        .then(() => setTalkPersistenceError(''))
        .catch((error) => {
          reportTalkPersistenceFailure('set-active-board', error, { boardId })
        })
    },
    [activeTalkBoardId, reportTalkPersistenceFailure, workspaceRoot],
  )
  const createPersistedTalkTaskCard = useCallback(
    async (card: Omit<TalkTaskCard, 'cardId'>) => {
      if (!workspaceRoot) {
        throw new Error('Open a workspace before creating a Talk task card.')
      }

      try {
        const { card: insertedCard } = await window.marble.createTalkModeTaskCard({
          workspaceRoot,
          card: { ...card, boardId: card.boardId || activeTalkBoardId },
        })
        const normalizedCard = normalizeStoredTalkModeTaskCard(insertedCard)
        setTalkTaskCards((current) => [...current, normalizedCard])
        setTalkPersistenceError('')
        return normalizedCard
      } catch (error) {
        reportTalkPersistenceFailure('create-task-card', error, {
          threadRootId: card.threadRootId,
        })
        throw error
      }
    },
    [activeTalkBoardId, reportTalkPersistenceFailure, workspaceRoot],
  )
  const createPersistedTalkCustomWidgetTask = useCallback(
    async (input: {
      promotion: CustomWidgetTaskPromotionInput
      x: number
      y: number
    }) => {
      if (!workspaceRoot) {
        throw new Error('Open a workspace before continuing a widget answer as a task.')
      }

      const taskSnapshot = buildCustomWidgetTaskPromotion({
        ...input,
        appId: resolveCombinedAppId(
          input.promotion.connections.map((connection) => connection.id),
        ),
        createdAtMs: Date.now(),
        createId: () => crypto.randomUUID(),
      })
      const outputDirectoryRelativePath = resolveTaskOutputDirectory({
        label: taskSnapshot.card.label,
        prompt: taskSnapshot.card.prompt,
        id: taskSnapshot.card.threadRootId,
      })
      const taskRuns = taskSnapshot.runs.map((run) => ({
        ...run,
        outputDirectoryRelativePath,
      }))

      try {
        const { card: insertedCard } = await window.marble.createTalkModeTaskSnapshot({
          workspaceRoot,
          runs: taskRuns.map((run) =>
            compactTalkModeRunForPersistence(run),
          ),
          card: { ...taskSnapshot.card, boardId: activeTalkBoardId },
        })
        const normalizedCard = normalizeStoredTalkModeTaskCard(insertedCard)
        const nextTalkRuns = [...talkRunsRef.current, ...taskRuns]
        talkRunsRef.current = nextTalkRuns
        setTalkRuns(nextTalkRuns)
        const nextClassicRuns = [...runsRef.current, ...taskRuns]
        runsRef.current = nextClassicRuns
        setRuns(nextClassicRuns)
        setTalkTaskCards((current) => [...current, normalizedCard])
        setTalkPersistenceError('')
        return normalizedCard
      } catch (error) {
        reportTalkPersistenceFailure('create-custom-widget-task', error, {
          widgetId: input.promotion.widgetId,
        })
        throw error
      }
    },
    [activeTalkBoardId, reportTalkPersistenceFailure, workspaceRoot],
  )
  const updatePersistedTalkTaskCardMetadata = useCallback(
    async (input: {
      cardId: string
      threadRootId: string
      label: string
      summary: string
    }) => {
      if (!workspaceRoot) {
        throw new Error('Open a workspace before updating a Talk task card.')
      }

      try {
        await window.marble.updateTalkModeTaskCardMetadata({
          workspaceRoot,
          cardId: input.cardId,
          label: input.label,
          summary: input.summary,
        })
        setTalkTaskCards((current) =>
          current.map((entry) =>
            entry.cardId === input.cardId
              ? { ...entry, label: input.label, summary: input.summary }
              : entry,
          ),
        )
        const updateRunLabels = (current: AgentRun[]) =>
          current.map((run) =>
            run.threadRootId === input.threadRootId
              ? { ...run, workflowLabel: input.label }
              : run,
          )
        setTalkRuns((current) => {
          const next = updateRunLabels(current)
          talkRunsRef.current = next
          return next
        })
        setRuns((current) => {
          const next = updateRunLabels(current)
          runsRef.current = next
          return next
        })
        setTalkPersistenceError('')
      } catch (error) {
        reportTalkPersistenceFailure('update-task-card-metadata', error, {
          cardId: input.cardId,
        })
        throw error
      }
    },
    [reportTalkPersistenceFailure, workspaceRoot],
  )
  const updatePersistedTalkTaskCardLayout = useCallback(
    (input: {
      cardId: string
      x: number
      y: number
      minimized: boolean
      boardId?: string
    }) => {
      if (!workspaceRoot) {
        return
      }

      void window.marble
        .updateTalkModeTaskCardLayout({
          workspaceRoot,
          ...input,
        })
        .then(() => {
          setTalkPersistenceError('')
        })
        .catch((error) => {
          reportTalkPersistenceFailure('update-task-card-layout', error, {
            cardId: input.cardId,
          })
        })
    },
    [reportTalkPersistenceFailure, workspaceRoot],
  )
  const updatePersistedTalkTaskCardActivity = useCallback(
    (input: { cardId: string; updatedAtMs: number }) => {
      if (!workspaceRoot) {
        return
      }

      void window.marble
        .updateTalkModeTaskCardActivity({
          workspaceRoot,
          ...input,
        })
        .then(() => {
          setTalkPersistenceError('')
        })
        .catch((error) => {
          reportTalkPersistenceFailure('update-task-card-activity', error, {
            cardId: input.cardId,
          })
        })
    },
    [reportTalkPersistenceFailure, workspaceRoot],
  )
  const deletePersistedTalkTaskCard = useCallback(
    (cardId: string) => {
      if (!workspaceRoot) {
        return
      }

      void window.marble
        .deleteTalkModeTaskCard({
          workspaceRoot,
          cardId,
        })
        .then(() => {
          setTalkPersistenceError('')
        })
        .catch((error) => {
          reportTalkPersistenceFailure('delete-task-card', error, {
            cardId,
          })
        })
    },
    [reportTalkPersistenceFailure, workspaceRoot],
  )
  const upsertPersistedTalkTaskCardGroup = useCallback(
    (group: TalkTaskCardGroup) => {
      if (!workspaceRoot) {
        return
      }

      void window.marble
        .upsertTalkModeTaskCardGroup({ workspaceRoot, group })
        .then(() => setTalkPersistenceError(''))
        .catch((error) => {
          reportTalkPersistenceFailure('upsert-task-card-group', error, {
            groupId: group.groupId,
          })
        })
    },
    [reportTalkPersistenceFailure, workspaceRoot],
  )
  const deletePersistedTalkTaskCardGroup = useCallback(
    (groupId: string) => {
      if (!workspaceRoot) {
        return
      }

      void window.marble
        .deleteTalkModeTaskCardGroup({ workspaceRoot, groupId })
        .then(() => setTalkPersistenceError(''))
        .catch((error) => {
          reportTalkPersistenceFailure('delete-task-card-group', error, {
            groupId,
          })
        })
    },
    [reportTalkPersistenceFailure, workspaceRoot],
  )

  useEffect(() => {
    if (bootstrap) {
      setTalkModeOpen(bootstrap.experienceMode === 'talk-beta')
    }
  }, [bootstrap])

  useEffect(() => {
    if (!activeWorkflowThreadId) {
      return
    }

    const activeThread =
      workflowThreads.find((thread) => thread.id === activeWorkflowThreadId) ?? null
    const latestTurn = activeThread?.turns[activeThread.turns.length - 1] ?? null
    if (latestTurn?.status !== 'completed') {
      return
    }

    setSeenCompletedTurnIds((prev) => {
      if (prev.has(latestTurn.id)) {
        return prev
      }

      const next = new Set(prev)
      next.add(latestTurn.id)
      return next
    })
  }, [activeWorkflowThreadId, workflowThreads])

  const fileConversationThreads = useMemo(() => {
    const grouped = new Map<
      string,
      {
        id: string
        filePath: string
        status: 'running' | 'completed' | 'failed'
        turns: Array<{
          id: string
          prompt: string
          status: 'running' | 'completed' | 'failed'
          events: ProcessedItem[]
        }>
      }
    >()

    for (const run of runs) {
      if (!run.fileContextKey) {
        continue
      }

      const rootId = run.threadRootId
      const existing = grouped.get(rootId)
      if (!existing) {
        grouped.set(rootId, {
          id: rootId,
          filePath: run.filePath ?? run.fileContextKey,
          status: run.status,
          turns: [
            {
              id: run.id,
              prompt: run.prompt,
              status: run.status,
              events: runTranscriptCacheRef.current.getItems(run.id, run.events),
            },
          ],
        })
        continue
      }

      existing.status = run.status
      existing.turns.push({
        id: run.id,
        prompt: run.prompt,
        status: run.status,
        events: runTranscriptCacheRef.current.getItems(run.id, run.events),
      })
    }

    return grouped
  }, [runs])

  const activeFileConversation = useMemo(() => {
    if (!activeFileContextKey) {
      return null
    }

    const rootId = fileThreadRootIds[activeFileContextKey]
    if (!rootId) {
      return null
    }

    return fileConversationThreads.get(rootId) ?? null
  }, [activeFileContextKey, fileConversationThreads, fileThreadRootIds])

  const spreadsheetSelectionKey = useMemo(() => {
    if (!spreadsheetSelection) {
      return ''
    }

    return JSON.stringify(spreadsheetSelection)
  }, [spreadsheetSelection])

  const handleSelectApp = useCallback((id: string) => {
    setOpenedAppIds((current) => (current.includes(id) ? current : [...current, id]))
    setRightPanelMode('apps')
    setHomeTab('home')
    setActiveAppId(id)
    setActiveWorkflowThreadId(null)
    setViewerExpanded(false)
    setSelectedPath(null)
    setSelectedSecondaryPath(null)
  }, [])

  const handleRightPanelModeChange = useCallback((mode: RightPanelMode) => {
    setRightPanelMode(mode)
    if (mode === 'apps') {
      setViewerExpanded(false)
      return
    }

    setActiveAppId(null)
  }, [])

  const handleSelectHomeTab = useCallback(
    (tab: HomeTab) => {
      setHomeTab(tab)
      setActiveAppId(null)
      setActiveWorkflowThreadId(null)
      setRightPanelMode('apps')
      setViewerExpanded(false)
      setSelectedPath(null)
      setSelectedSecondaryPath(null)
    },
    [],
  )

  const loadScheduledTasks = useCallback(async () => {
    if (!workspaceRoot) {
      setScheduledTasks([])
      return
    }

    setScheduledTasksLoading(true)
    setScheduledTasksError('')

    try {
      const nextTasks = await window.marble.listSavedTasks(workspaceRoot)
      setScheduledTasks(nextTasks)
      setActiveScheduledTaskId((current) =>
        current && nextTasks.some((task) => task.id === current) ? current : null,
      )
    } catch (error) {
      setScheduledTasksError(
        error instanceof Error ? error.message : 'Unable to load saved tasks.',
      )
    } finally {
      setScheduledTasksLoading(false)
    }
  }, [workspaceRoot])

  const loadScheduledTaskDetail = useCallback(async (taskId: string) => {
    try {
      const detail = await window.marble.getSavedTask(taskId)
      const appId = ensureScheduledTaskAppAvailable(detail.task)
      scheduledRunTranscriptCacheRef.current.retainRunIds(
        detail.runs.map((run) => run.id),
      )
      setActiveScheduledTaskRuns(detail.runs)
      setActiveScheduledRunIds((currentIds) => {
        const nextIds = currentIds.filter(
          (runId) => !detail.runs.some((run) => run.id === runId),
        )
        for (const run of detail.runs) {
          if (
            (run.status === 'queued' || run.status === 'running') &&
            !nextIds.includes(run.id)
          ) {
            nextIds.push(run.id)
          }
        }
        return nextIds
      })
      setTaskRunLookup((current) => {
        const next = { ...current }
        for (const run of detail.runs) {
          next[run.id] = {
            taskId: detail.task.id,
            appId,
            threadRootId: run.id,
            workflowLabel: detail.task.name || 'Saved task',
            prompt: run.prompt || detail.task.prompt,
            outputDirectoryRelativePath:
              normalizeTaskOutputDirectoryRelativePath(
                run.outputDirectoryRelativePath ??
                  detail.task.outputDirectoryRelativePath ??
                  null,
              ) || null,
          }
        }
        return next
      })
      for (const run of detail.runs) {
        if (run.status === 'running' || run.status === 'queued') {
          upsertScheduledWorkflowRun(detail.task, run, appId, run.id)
        }
      }
      setScheduledTasks((current) =>
        current.map((task) => (task.id === detail.task.id ? detail.task : task)),
      )
      setActiveScheduledTaskId(detail.task.id)
    } catch (error) {
      setScheduledTasksError(
        error instanceof Error ? error.message : 'Unable to load saved task.',
      )
    }
  }, [ensureScheduledTaskAppAvailable, upsertScheduledWorkflowRun])

  const openCreateScheduledTaskModal = useCallback(
    (seed?: {
      name?: string
      prompt?: string
      outputFolderName?: string | null
      connectors?: ScheduledTaskConnector[]
    }) => {
      const prompt = seed?.prompt ?? ''
      setScheduleDraft(
        emptyScheduledTaskDraft(
          prompt,
          seed?.name ?? '',
          seed?.connectors ?? [],
          seed?.outputFolderName ?? null,
        ),
      )
      setScheduleModalError('')
      setScheduleModalOpen(true)
    },
    [],
  )

  const openEditScheduledTaskModal = useCallback((task: ScheduledTask, promptOverride?: string) => {
    setScheduleDraft({
      id: task.id,
      name: task.name,
      description: task.description,
      prompt:
        typeof promptOverride === 'string' && promptOverride.trim()
          ? promptOverride.trim()
          : task.prompt,
      outputFolderName: task.outputFolderName,
      outputDirectoryRelativePath: task.outputDirectoryRelativePath,
      connectors: task.connectors ?? [],
    })
    setScheduleModalError('')
    setScheduleModalOpen(true)
  }, [])

  const handleSelectPath = useCallback((path: string) => {
    setSelectedPath(path)
    setSelectedSecondaryPath(null)
  }, [])

  const handleOpenWorkspacePath = useCallback((path: string) => {
    if (!path) {
      return
    }

    setSelectedPath(path)
    setSelectedSecondaryPath(null)
    setViewerExpanded(false)
  }, [])

  const handleMergeFiles = useCallback((sourcePath: string, targetPath: string) => {
    if (!sourcePath || !targetPath || sourcePath === targetPath) {
      return
    }

    setSelectedPath(sourcePath)
    setSelectedSecondaryPath(targetPath)
    setViewerExpanded(false)
  }, [])

  const clearFileSelection = useCallback(() => {
    setSelectedPath(null)
    setSelectedSecondaryPath(null)
    setViewerExpanded(false)
  }, [])

  const handleFileDoubleClick = useCallback((path: string) => {
    setSelectedPath(path)
    setSelectedSecondaryPath(null)
    setViewerExpanded(true)
  }, [])

  const handleRequestEscapePreview = useCallback(() => {
    if (viewerExpanded) {
      setViewerExpanded(false)
      return
    }

    clearFileSelection()
  }, [clearFileSelection, viewerExpanded])

  const fetchMcpSnapshot = useCallback(async (
    options: { includeStatusesWhileRunning?: boolean } = {},
  ) => {
    const servers = await window.marble.listMcpServers()
    setMcpServers(servers)
    setMcpServersLoaded(true)

    let statuses: CodexMcpServerStatus[] = []
    let statusesLoaded = false
    if (options.includeStatusesWhileRunning || (!isRunning && !codexBusy)) {
      try {
        statuses = await window.marble.listMcpServerStatuses()
        setMcpServerStatuses(statuses)
        setMcpServerStatusesLoaded(true)
        statusesLoaded = true
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to load MCP server statuses.'

        if (!message.includes('while a Codex run is in progress')) {
          if (!message.includes('Codex app-server disconnected')) {
            throw error
          }

          await wait(500)
          statuses = await window.marble.listMcpServerStatuses()
          setMcpServerStatuses(statuses)
          setMcpServerStatusesLoaded(true)
          statusesLoaded = true
        }
      }
    }

    return { servers, statuses, statusesLoaded }
  }, [codexBusy, isRunning])

  const loadMcpServers = useCallback(async () => {
    setMcpLoading(true)
    setMcpError('')

    try {
      await fetchMcpSnapshot()
    } catch (error) {
      setMcpError(error instanceof Error ? error.message : 'Unable to load MCP servers.')
    } finally {
      setMcpLoading(false)
    }
  }, [fetchMcpSnapshot])

  const loadCodexAuthStatus = useCallback(async () => {
    const status = await window.marble.getCodexAuthStatus()
    setCodexAuthStatus(status)
    return status
  }, [])

  const runMcpAction = useCallback(
    async (actionKey: string, action: () => Promise<unknown>) => {
      if (mcpActionInFlightRef.current !== null) {
        return false
      }

      mcpActionInFlightRef.current = actionKey
      setMcpBusyAction(actionKey)
      setMcpError('')

      try {
        await action()
        await loadMcpServers()
        return true
      } catch (error) {
        if (!cancelledMcpActionKeysRef.current.delete(actionKey)) {
          setMcpError(error instanceof Error ? error.message : 'MCP action failed.')
        }
        return false
      } finally {
        if (mcpActionInFlightRef.current === actionKey) {
          mcpActionInFlightRef.current = null
          setMcpBusyAction(null)
        }
      }
    },
    [loadMcpServers],
  )

  useEffect(() => {
    let cancelled = false

    async function loadBootstrap() {
      async function markVersionSeen(version: string) {
        try {
          await window.marble.markAppVersionSeen(version)
        } catch (error) {
          console.warn('Unable to persist seen app version.', {
            version,
            message: getErrorMessage(error),
          })
        }
      }

      try {
        const nextBootstrap = await window.marble.getBootstrap()
        if (cancelled) {
          return
        }

        setBootstrap(nextBootstrap)
        setSandboxMode(normalizeSandboxMode(nextBootstrap.sandboxMode))
        console.info('Bootstrap loaded.', {
          workspaceRoot: nextBootstrap.workspaceRoot,
          sandboxMode: nextBootstrap.sandboxMode,
          aiProvider: nextBootstrap.aiConnection.providerId,
          aiSource: nextBootstrap.aiConnection.source,
        })

        void (async () => {
          const { appVersion, previousAppVersion } = nextBootstrap
          if (previousAppVersion === null) {
            await markVersionSeen(appVersion)
            return
          }

          if (previousAppVersion === appVersion) {
            return
          }

          if (compareAppVersions(appVersion, previousAppVersion) <= 0) {
            await markVersionSeen(appVersion)
            return
          }

          const markdown = await fetchChangelogForVersion(appVersion)
          if (cancelled) {
            return
          }

          if (markdown) {
            setWhatsNewEntry({
              version: appVersion,
              markdown,
            })
            return
          }

          await markVersionSeen(appVersion)
        })()

        if (nextBootstrap.workspaceRoot) {
          const snapshot = await window.marble.getWorkspaceSnapshot()
          if (snapshot && !cancelled) {
            setWorkspace(snapshot)
            console.info('Workspace snapshot loaded.', {
              workspaceRoot: snapshot.root,
              fileCount: snapshot.files.length,
            })
            setSelectedPath((current) => {
              return current && snapshot.files.some((file) => file.relativePath === current)
                ? current
                : null
            })
            setSelectedSecondaryPath((current) =>
              current && snapshot.files.some((file) => file.relativePath === current)
                ? current
                : null,
            )
          }
        }
      } catch (error) {
        if (!cancelled) {
          setChatError(
            error instanceof Error ? error.message : 'Unable to initialize MarbleOS.',
          )
        }
      } finally {
        if (!cancelled) {
          setIsBootstrapping(false)
        }
      }
    }

    loadBootstrap()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    window.marble.getAppUpdateStatus()
      .then((status) => {
        if (!cancelled) {
          logRendererAppUpdateStatus(status, 'initial')
          setAppUpdateStatus(status)
        }
      })
      .catch((error) => {
        console.warn('Unable to load app update status.', {
          message: getErrorMessage(error),
        })
      })

    const unsubscribe = window.marble.onAppUpdateStatus((status) => {
      logRendererAppUpdateStatus(status, 'event')
      setAppUpdateStatus(status)
    })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    return window.marble.onMcpOauthLoginStarted(setMcpOauthLoginSetup)
  }, [])

  useEffect(() => {
    if (!workspaceRoot && !mcpPanelOpen) {
      return
    }

    void loadMcpServers()
  }, [loadMcpServers, mcpPanelOpen, workspaceRoot])

  useEffect(() => {
    if (isBootstrapping) return

    void loadCodexAuthStatus().catch((error) => {
      console.warn('Unable to load Codex auth status.', {
        message: error instanceof Error ? error.message : String(error),
      })
    })
  }, [isBootstrapping, savedAiProviderId, loadCodexAuthStatus])

  useEffect(() => {
    applyAiConnectionDraft(savedAiConnectionDraft)
  }, [applyAiConnectionDraft, savedAiConnectionDraft])

  useEffect(() => {
    if (marbleMemoryDraftWorkspaceRootRef.current !== workspaceRoot) {
      marbleMemoryDraftWorkspaceRootRef.current = workspaceRoot
      setMarbleMemoryDraft(activeMarbleMemoryText)
      setMarbleMemorySaveError('')
      setMarbleMemorySaveSuccess('')
      return
    }

    if (!setupPanelOpen || marbleMemoryDraft === activeMarbleMemoryText) {
      setMarbleMemoryDraft(activeMarbleMemoryText)
      setMarbleMemorySaveError('')
      setMarbleMemorySaveSuccess('')
    }
  }, [activeMarbleMemoryText, setupPanelOpen, marbleMemoryDraft, workspaceRoot])

  useEffect(() => {
    if (!activeAppId) {
      return
    }

    if (activeOrbItem) {
      return
    }

    setActiveAppId(null)
  }, [activeAppId, activeOrbItem])

  useEffect(() => {
    if (!workspaceRoot) {
      runsRef.current = []
      setRuns([])
      setOpenedAppIds([])
      setSeenCompletedTurnIds(new Set())
      setClassicTaskStorageRuntime({
        workspaceRoot: null,
        status: 'idle',
        errorMessage: '',
      })
      console.info('Cleared in-memory runs because no workspace is selected.')
      return
    }

    let cancelled = false
    const resolvedWorkspaceRoot = workspaceRoot

    setClassicTaskStorageRuntime({
      workspaceRoot: resolvedWorkspaceRoot,
      status: 'loading',
      errorMessage: '',
    })
    runsRef.current = []
    setRuns([])

    async function hydrateClassicTaskStorage() {
      try {
        const loadedRuns = await loadClassicTaskRunsFromSqlite(
          resolvedWorkspaceRoot,
          window.marble.loadTalkModeState,
        )
        if (cancelled) {
          return
        }

        const storedRuns = loadedRuns
          .map((run) => normalizeStoredRun(run))
          .filter((run): run is AgentRun => run !== null)

        console.info('Restored Classic task state from SQLite.', {
          workspaceRoot: resolvedWorkspaceRoot,
          runCount: storedRuns.length,
        })
        runsRef.current = storedRuns
        setRuns(storedRuns)
        setOpenedAppIds(collectWorkflowRunAppIds(storedRuns))
        setSeenCompletedTurnIds(collectCompletedWorkflowRunIds(storedRuns))
        setClassicTaskStorageRuntime({
          workspaceRoot: resolvedWorkspaceRoot,
          status: 'ready',
          errorMessage: '',
        })
      } catch (error) {
        if (cancelled) {
          return
        }

        console.error('Unable to load Classic task state from SQLite.', {
          workspaceRoot: resolvedWorkspaceRoot,
          message: getErrorMessage(error),
        })
        setClassicTaskStorageRuntime({
          workspaceRoot: resolvedWorkspaceRoot,
          status: 'error',
          errorMessage: CLASSIC_TASK_STORAGE_UNAVAILABLE_MESSAGE,
        })
      }
    }

    void hydrateClassicTaskStorage()

    return () => {
      cancelled = true
    }
  }, [workspaceRoot])

  useEffect(() => {
    if (!classicTaskRunsReady) {
      return
    }

    const appIds = collectWorkflowRunAppIds(runs)
      .map((appId) => ensureAppAvailable(appId))
      .filter((appId): appId is string => Boolean(appId))

    if (appIds.length === 0) {
      return
    }

    setOpenedAppIds((current) => {
      const next = [...current]
      for (const appId of appIds) {
        if (!next.includes(appId)) {
          next.push(appId)
        }
      }
      return next.length === current.length ? current : next
    })
  }, [classicTaskRunsReady, ensureAppAvailable, runs])

  useEffect(() => {
    if (!workspaceRoot) {
      setScheduledTasks([])
      setActiveScheduledTaskId(null)
      setActiveScheduledTaskRuns([])
      scheduledRunTranscriptCacheRef.current.clear()
      return
    }

    void loadScheduledTasks()
  }, [loadScheduledTasks, workspaceRoot])

  useEffect(() => {
    if (!activeScheduledTaskId) {
      setActiveScheduledTaskRuns([])
      scheduledRunTranscriptCacheRef.current.clear()
      return
    }

    void loadScheduledTaskDetail(activeScheduledTaskId)
  }, [activeScheduledTaskId, loadScheduledTaskDetail])

  useEffect(() => {
    if (!workspaceRoot) {
      talkRunsRef.current = []
      setTalkRuns([])
      setTalkBoards([createDefaultTalkModeBoard()])
      setActiveTalkBoardId(DEFAULT_TALK_MODE_BOARD_ID)
      setTalkTaskCards([])
      setTalkTaskCardGroups([])
      setTalkPersistenceError('')
      console.info('Cleared Talk mode state because no workspace is selected.')
      return
    }

    let cancelled = false
    talkRunsRef.current = []
    setTalkRuns([])
    setTalkBoards([createDefaultTalkModeBoard()])
    setActiveTalkBoardId(DEFAULT_TALK_MODE_BOARD_ID)
    setTalkTaskCards([])
    setTalkTaskCardGroups([])
    setTalkPersistenceError('')

    window.marble
      .loadTalkModeState({ workspaceRoot })
      .then(({ state }) => {
        if (cancelled) {
          return
        }

        const normalized = applyLoadedTalkModeState(state)

        console.info('Restored Talk mode state from SQLite.', {
          workspaceRoot,
          runCount: normalized.runs.length,
          cardCount: normalized.taskCards.length,
          groupCount: normalized.taskCardGroups.length,
          boardCount: normalized.boards.length,
        })
      })
      .catch(() => {
        if (cancelled) {
          return
        }

        talkRunsRef.current = []
        setTalkRuns([])
        setTalkBoards([createDefaultTalkModeBoard()])
        setActiveTalkBoardId(DEFAULT_TALK_MODE_BOARD_ID)
        setTalkTaskCards([])
        setTalkTaskCardGroups([])
        setTalkPersistenceError(
          'Marble could not load saved Talk tasks for this workspace.',
        )
      })

    return () => {
      cancelled = true
    }
  }, [applyLoadedTalkModeState, workspaceRoot])

  useEffect(() => {
    const element = logRef.current
    if (!element) {
      return
    }

    element.scrollTop = element.scrollHeight
  }, [runs])

  useEffect(() => {
    if (!selectedPath) {
      setSelectedFile(null)
      setFileError('')
      return
    }

    setSelectedFile(null)
    setFileError('')
    const currentSelectedPath = selectedPath
    let cancelled = false

    async function loadFile() {
      setFileError('')

      try {
        const nextFile = await window.marble.readFile(currentSelectedPath)
        if (!cancelled) {
          setSelectedFile(nextFile)
        }
      } catch (error) {
        if (!cancelled) {
          setSelectedFile(null)
          setFileError(
            error instanceof Error ? error.message : 'Unable to read file.',
          )
        }
      }
    }

    loadFile()

    return () => {
      cancelled = true
    }
  }, [selectedPath])

  useEffect(() => {
    if (!selectedSecondaryPath) {
      setSelectedSecondaryFile(null)
      setSecondaryFileError('')
      return
    }

    setSelectedSecondaryFile(null)
    setSecondaryFileError('')
    const currentSelectedPath = selectedSecondaryPath
    let cancelled = false

    async function loadFile() {
      setSecondaryFileError('')

      try {
        const nextFile = await window.marble.readFile(currentSelectedPath)
        if (!cancelled) {
          setSelectedSecondaryFile(nextFile)
        }
      } catch (error) {
        if (!cancelled) {
          setSelectedSecondaryFile(null)
          setSecondaryFileError(
            error instanceof Error ? error.message : 'Unable to read file.',
          )
        }
      }
    }

    void loadFile()

    return () => {
      cancelled = true
    }
  }, [selectedSecondaryPath])

  useEffect(() => {
    setSpreadsheetSelection(null)
    setFileSuggestions([])
    setFileSuggestionsError('')
    setFileSuggestionsLoading(false)
    setLastFileSuggestionAction('')
  }, [activeFileContextKey])

  useEffect(() => {
    if (
      !aiReady ||
      !selectedPath ||
      !selectedFile ||
      selectedFile.relativePath !== selectedPath ||
      fileError ||
      (selectedSecondaryPath &&
        (!selectedSecondaryFile ||
          selectedSecondaryFile.relativePath !== selectedSecondaryPath ||
          secondaryFileError))
    ) {
      setFileSuggestions([])
      setFileSuggestionsError('')
      setFileSuggestionsLoading(false)
      return
    }

    const currentSelectedPath = selectedPath
    const activeFile = selectedFile
    const timeoutId = window.setTimeout(() => {
      void loadSuggestions()
    }, 180)
    let cancelled = false

    async function loadSuggestions() {
      setFileSuggestionsLoading(true)
      setFileSuggestionsError('')

      try {
        const request = {
          path: currentSelectedPath,
          content: promptPreview || undefined,
          mimeType: activeFile.mimeType,
          isBinary: activeFile.isBinary,
          size: activeFile.size,
          secondaryPath: selectedSecondaryPath || undefined,
          secondaryContent: secondaryPromptPreview || undefined,
          secondaryMimeType: selectedSecondaryFile?.mimeType,
          secondaryIsBinary: selectedSecondaryFile?.isBinary,
          secondarySize: selectedSecondaryFile?.size,
          lastAction: lastFileSuggestionAction || undefined,
          selectionContext:
            selectedSecondaryPath ? undefined : spreadsheetSelection?.promptSummary || undefined,
        }

        if (isFileActionDebugEnabled()) {
          console.debug('[file-actions] request', request)
        }

        const payload = await window.marble.generateFileActionSuggestions(request)

        if (cancelled) {
          return
        }

        if (isFileActionDebugEnabled()) {
          console.debug('[file-actions] response', payload)
        }

        setFileSuggestions(payload.suggestions)
      } catch (error) {
        if (cancelled) {
          return
        }

        if (isFileActionDebugEnabled()) {
          console.debug('[file-actions] error', error)
        }

        setFileSuggestions([])
        setFileSuggestionsError(
          error instanceof Error ? error.message : 'Unable to generate suggested prompts.',
        )
      } finally {
        if (!cancelled) {
          setFileSuggestionsLoading(false)
        }
      }
    }

    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
    }
  }, [
    activeFileContextKey,
    aiReady,
    savedAiProviderId,
    fileError,
    lastFileSuggestionAction,
    promptPreview,
    secondaryFileError,
    secondaryPromptPreview,
    selectedFile,
    selectedPath,
    selectedSecondaryFile,
    selectedSecondaryPath,
    spreadsheetSelection,
    spreadsheetSelectionKey,
  ])

  useEffect(() => {
    if (windowReadySentRef.current || isBootstrapping) {
      return
    }

    const frameId = window.requestAnimationFrame(() => {
      if (windowReadySentRef.current) {
        return
      }

      window.marble.notifyWindowReady()
      windowReadySentRef.current = true
    })

    return () => window.cancelAnimationFrame(frameId)
  }, [isBootstrapping])

  useEffect(() => {
    if (selectedPath) {
      return
    }

    setSelectedSecondaryPath(null)
    setSelectedSecondaryFile(null)
    setSecondaryFileError('')
  }, [selectedPath])

  useEffect(() => {
    const unsubscribeWorkspaceChanged = window.marble.onWorkspaceChanged(
      async () => {
        try {
          const nextBootstrap = await window.marble.getBootstrap()
          setBootstrap(nextBootstrap)
          console.info('Workspace changed.', {
            workspaceRoot: nextBootstrap.workspaceRoot,
          })

          if (!nextBootstrap.workspaceRoot) {
            setWorkspace(null)
            setSelectedFile(null)
            setSelectedSecondaryFile(null)
            setSelectedPath(null)
            setSelectedSecondaryPath(null)
            setChatError('')
            return
          }

          const snapshot = await window.marble.getWorkspaceSnapshot()
          if (!snapshot) {
            return
          }

          setChatError('')
          startTransition(() => {
            setWorkspace(snapshot)
            setSelectedPath((current) => {
              return current && snapshot.files.some((file) => file.relativePath === current)
                ? current
                : null
            })
            setSelectedSecondaryPath((current) =>
              current && snapshot.files.some((file) => file.relativePath === current)
                ? current
                : null,
            )
          })
        } catch (error) {
          setChatError(
            error instanceof Error ? error.message : 'Unable to refresh the workspace.',
          )
        }
      },
    )

    const unsubscribeWorkspaceWatch = window.marble.onWorkspaceWatch(() => {
      if (refreshTimerRef.current) {
        window.clearTimeout(refreshTimerRef.current)
      }

      refreshTimerRef.current = window.setTimeout(async () => {
        try {
          const snapshot = await window.marble.getWorkspaceSnapshot()
          if (!snapshot) {
            return
          }

          setChatError('')
          startTransition(() => {
            setWorkspace(snapshot)
          })

          if (selectedPath && !snapshot.files.some((file) => file.relativePath === selectedPath)) {
            clearFileSelection()
            return
          }

          if (
            selectedSecondaryPath &&
            !snapshot.files.some((file) => file.relativePath === selectedSecondaryPath)
          ) {
            setSelectedSecondaryPath(null)
            setSelectedSecondaryFile(null)
            setSecondaryFileError('')
          }

          if (selectedPath) {
            try {
              const refreshed = await window.marble.readFile(selectedPath)
              setSelectedFile(refreshed)
              setFileError('')
            } catch {
              setSelectedFile(null)
            }
          }

          if (selectedSecondaryPath) {
            try {
              const refreshed = await window.marble.readFile(selectedSecondaryPath)
              setSelectedSecondaryFile(refreshed)
              setSecondaryFileError('')
            } catch {
              setSelectedSecondaryFile(null)
            }
          }
        } catch (error) {
          setChatError(
            error instanceof Error ? error.message : 'Unable to refresh the workspace.',
          )
        }
      }, 250)
    })

    const unsubscribeCodex = window.marble.onCodexEvent((payload) => {
      if (payload.event.type !== 'agent.output') {
        console.info('Received codex event.', {
          runId: payload.runId,
          type: payload.event.type,
          success:
            payload.event.type === 'session.complete' ? payload.event.success : undefined,
          exitCode:
            payload.event.type === 'session.complete' ? payload.event.exitCode : undefined,
          message:
            payload.event.type === 'session.error' ? payload.event.message : undefined,
        })
      }

      if (
        payload.event.type === 'session.error' &&
        isChatGptReauthRequiredMessage(payload.event.message)
      ) {
        openChatGptReauthDialog()
      }

      const scheduledRunLookupEntry = taskRunLookup[payload.runId]
      const scheduledTaskId = scheduledRunLookupEntry?.taskId
      if (scheduledTaskId) {
        setActiveScheduledTaskRuns((currentRuns) =>
          currentRuns.map((run) => {
            if (run.id !== payload.runId) {
              return run
            }

            const nextRun = {
              ...run,
              events: [...run.events, payload.event],
            }

            if (payload.event.type === 'session.started') {
              return {
                ...nextRun,
                status: 'running',
                startedAt: run.startedAt ?? payload.event.timestamp,
              }
            }

            if (payload.event.type === 'session.error') {
              return {
                ...nextRun,
                status: run.status === 'queued' ? 'failed' : run.status,
                error: payload.event.message,
              }
            }

            if (payload.event.type === 'session.complete') {
              return {
                ...nextRun,
                status: payload.event.success ? 'completed' : 'failed',
                exitCode: payload.event.exitCode,
                completedAt: payload.event.timestamp,
              }
            }

            return nextRun
          }),
        )

        if (
          payload.event.type === 'session.complete' ||
          payload.event.type === 'session.error'
        ) {
          setActiveScheduledRunIds((currentIds) =>
            currentIds.filter((runId) => runId !== payload.runId),
          )
          void loadScheduledTasks()
          if (activeScheduledTaskId === scheduledTaskId) {
            void loadScheduledTaskDetail(scheduledTaskId)
          }
        } else if (payload.event.type === 'session.started') {
          setActiveScheduledRunIds((currentIds) =>
            currentIds.includes(payload.runId) ? currentIds : [...currentIds, payload.runId],
          )
        }

        if (scheduledRunLookupEntry) {
          setRuns((currentRuns) => {
            if (currentRuns.some((run) => run.id === payload.runId)) {
              return currentRuns
            }

            const scheduledAgentRun: AgentRun = {
              id: payload.runId,
              threadRootId: scheduledRunLookupEntry.threadRootId,
              workflowLabel: scheduledRunLookupEntry.workflowLabel,
              appId: scheduledRunLookupEntry.appId,
              filePath: null,
              secondaryFilePath: null,
              fileContextKey: null,
              outputDirectoryRelativePath:
                scheduledRunLookupEntry.outputDirectoryRelativePath,
              prompt: scheduledRunLookupEntry.prompt,
              promptEdits: scheduledRunLookupEntry.promptEdits,
              createdAt: new Date().toISOString(),
              status: 'running',
              events: [],
            }
            return [...currentRuns, scheduledAgentRun]
          })
        }
      }

      const runStatePayload = {
        ...payload,
        event: liveAgentItemsStore.getEventForRunState(
          payload.runId,
          payload.event,
        ),
      }
      liveAgentItemsStore.applyEvent(payload.runId, payload.event)
      const runArrayUpdates = getRunArrayUpdatesForEvent(
        payload.event,
        chatSearchSurface === 'talk',
      )
      if (runArrayUpdates.updateRuns) {
        setRuns((currentRuns) => updateRunsWithCodexEvent(currentRuns, runStatePayload))
      }
      if (talkRunsRef.current.some((run) => run.id === payload.runId)) {
        void appendPersistedTalkRunEvent(payload.runId, payload.event)
      }
      if (runArrayUpdates.updateTalkRuns) {
        setTalkRuns((currentRuns) =>
          updateRunsWithCodexEvent(currentRuns, runStatePayload),
        )
      }
    })

    return () => {
      unsubscribeWorkspaceChanged()
      unsubscribeWorkspaceWatch()
      unsubscribeCodex()

      if (refreshTimerRef.current) {
        window.clearTimeout(refreshTimerRef.current)
      }
    }
  }, [
    activeScheduledTaskId,
    bootstrap,
    clearFileSelection,
    loadScheduledTaskDetail,
    loadScheduledTasks,
    appendPersistedTalkRunEvent,
    selectedPath,
    selectedSecondaryPath,
    openChatGptReauthDialog,
    chatSearchSurface,
    taskRunLookup,
  ])

  useEffect(() => {
    function handleSidebarShortcut(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        viewerIsExpanded ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== 'b'
      ) {
        return
      }

      event.preventDefault()
      setSidebarCollapsed((current) => !current)
    }

    document.addEventListener('keydown', handleSidebarShortcut)
    return () => document.removeEventListener('keydown', handleSidebarShortcut)
  }, [viewerIsExpanded])

  useEffect(() => {
    if (!selectedPath || viewerExpanded) {
      return
    }

    function handleViewerDismiss(event: MouseEvent) {
      const target = event.target
      if (!(target instanceof Node)) {
        return
      }

      if (viewerRef.current?.contains(target)) {
        return
      }

      if (
        target instanceof Element &&
        target.closest('[data-file-tree-item="true"], [data-file-panel-control="true"]')
      ) {
        return
      }

      clearFileSelection()
    }

    document.addEventListener('mousedown', handleViewerDismiss)
    return () => document.removeEventListener('mousedown', handleViewerDismiss)
  }, [clearFileSelection, selectedPath, viewerExpanded])

  useEffect(() => {
    if (!selectedPath) {
      return
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) {
        return
      }

      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement ||
          target.isContentEditable)
      ) {
        return
      }

      if (viewerExpanded) {
        setViewerExpanded(false)
        return
      }

      clearFileSelection()
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [clearFileSelection, selectedPath, viewerExpanded])

  function applyBootstrapState(nextBootstrap: BootstrapPayload) {
    setBootstrap(nextBootstrap)
    setSandboxMode(normalizeSandboxMode(nextBootstrap.sandboxMode))
  }

  async function handleConnectApifyStoreActor(actor: ApifyStoreActor) {
    applyBootstrapState(await window.marble.connectApifyStoreActor(actor))
  }

  async function handleDisconnectApifyStoreActor(actorId: string) {
    applyBootstrapState(await window.marble.disconnectApifyStoreActor(actorId))
  }

  async function refreshBootstrapState() {
    const nextBootstrap = await window.marble.getBootstrap()
    applyBootstrapState(nextBootstrap)
    return nextBootstrap
  }

  async function handleSetProviderKey(input: Parameters<typeof window.marble.setProviderKey>[0]) {
    const nextBootstrap = await window.marble.setProviderKey(input)
    applyBootstrapState(nextBootstrap)
    if (input.provider === 'openai') setOpenAiApiKeyInput('')
    if (input.provider === 'claude') setClaudeApiKeyInput('')
    await loadMcpServers()
  }

  async function handleSignOutChatGpt() {
    setSetupBusyAction('connect')
    setSetupError('')
    try {
      const { revoked } = await window.marble.signOutChatGpt()
      setCodexAuthStatus(null)
      await Promise.all([refreshBootstrapState(), loadCodexAuthStatus(), loadMcpServers()])
      if (!revoked) {
        setSetupError(
          'Signed out locally. Remote revocation could not be confirmed. Disconnect Marble in ChatGPT Settings.',
        )
      }
    } catch (error) {
      setSetupError(error instanceof Error ? error.message : 'Unable to sign out of ChatGPT.')
    } finally {
      setSetupBusyAction(null)
    }
  }

  async function connectChatGpt(clientId?: string) {
    const { loginId } = await window.marble.startCodexChatGptLogin(
      clientId ? { clientId } : undefined,
    )
    await waitForCodexChatGptAuth(loginId)
    await window.marble.focusMainWindow().catch((error) => {
      console.warn('Unable to focus MarbleOS after ChatGPT sign-in.', {
        message: error instanceof Error ? error.message : String(error),
      })
    })
    const next = await refreshBootstrapState()
    if (!next.chatGptModel || next.chatGptModels.error) {
      throw new Error(next.chatGptModels.error || 'ChatGPT has no available model. Refresh models in Settings.')
    }
    await loadMcpServers()
  }

  async function handleSaveAiConnection(
    providerId: AiProviderId = selectedAiProvider,
    clientId?: string,
  ) {
    setSetupBusyAction('connect')
    setSetupError('')

    try {
      if (providerId === 'marble') {
        await connectChatGpt(clientId)
        setChatGptSignInSuccessOpen(true)
      } else {
        const apiKey = (providerId === 'openai' ? openAiApiKeyInput : claudeApiKeyInput).trim()
        if (!apiKey && !bootstrap?.providerKeys[providerId]) {
          throw new Error(providerId === 'openai' ? 'OpenAI API key is required.' : 'Claude API key is required.')
        }
        if (providerId === 'claude' && !claudeModelInput.trim()) {
          throw new Error('Claude model ID is required.')
        }
        const nextBootstrap = await window.marble.configureAiConnection({
          providerId,
          apiKey: apiKey || undefined,
          model: providerId === 'claude' ? claudeModelInput.trim() : undefined,
        })
        applyBootstrapState(nextBootstrap)
        await loadMcpServers()
      }
      setOpenAiApiKeyInput('')
      setClaudeApiKeyInput('')
      setSetupPanelOpen(false)
      setChatError('')
      return true
    } catch (error) {
      setSetupError(
        error instanceof Error ? error.message : 'Unable to save AI connection.',
      )
      return false
    } finally {
      setSetupBusyAction(null)
    }
  }

  async function handleChatGptReauthSignIn() {
    if (chatGptReauthBusy) return

    setChatGptReauthBusy(true)
    setChatGptReauthError('')
    setChatGptReauthStatus('Finish ChatGPT sign-in in your browser.')
    try {
      await connectChatGpt(selectedReauthClientId || undefined)
      setChatGptReauthDialogOpen(false)
      setChatError('')
    } catch (error) {
      setChatGptReauthError(
        error instanceof Error ? error.message : 'Unable to start ChatGPT sign-in.',
      )
    } finally {
      setChatGptReauthStatus('')
      setChatGptReauthBusy(false)
    }
  }

  async function handleSaveMarbleMemory() {
    if (marbleMemorySaveBusy) return

    setMarbleMemorySaveBusy(true)
    setMarbleMemorySaveError('')
    setMarbleMemorySaveSuccess('')
    try {
      const nextBootstrap = await window.marble.updateMarbleMemory({
        text: marbleMemoryDraft,
        source: 'manual',
        workspaceRoot,
      })
      applyMarbleMemoryBootstrap(nextBootstrap, workspaceRoot)
      setMarbleMemorySaveSuccess(
        workspaceRoot ? 'Saved workspace memory.' : 'Saved Marble memory.',
      )
    } catch (error) {
      setMarbleMemorySaveError(
        error instanceof Error ? error.message : 'Unable to save Marble memory.',
      )
    } finally {
      setMarbleMemorySaveBusy(false)
    }
  }

  async function handleSetExperienceMode(mode: MarbleExperienceMode) {
    try {
      const nextBootstrap = await window.marble.setExperienceMode(mode)
      setBootstrap(nextBootstrap)
      setChatSearchExperienceOverride(null)

      if (mode === 'talk-beta') {
        setSetupPanelOpen(false)
        setTalkModeOpen(true)
        return
      }

      setTalkModeOpen(false)
    } catch (error) {
      setSetupError(
        error instanceof Error ? error.message : 'Unable to switch Marble experience.',
      )
    }
  }

  function handleSelectChatSearchResult(result: ChatSearchResult) {
    setChatSearchOpen(false)
    setPendingChatSearchScrollTarget(result.matchTarget)

    if (result.surface === 'talk') {
      if (!result.talkCardId) {
        setPendingChatSearchScrollTarget(null)
        return
      }

      setChatSearchExperienceOverride('talk-beta')
      setPendingOpenTalkCardId(result.talkCardId)
      setSetupPanelOpen(false)
      setTalkModeOpen(true)
      return
    }

    setChatSearchExperienceOverride('classic')
    setPendingOpenTalkCardId(null)
    setTalkModeOpen(false)
    setRightPanelMode('apps')
    setHomeTab('home')
    setActiveAppId(null)
    setActiveWorkflowThreadId(result.threadId)
    setViewerExpanded(false)
    setSelectedPath(null)
    setSelectedSecondaryPath(null)

    const thread = workflowThreads.find((candidate) => candidate.id === result.threadId)
    const latestTurn = thread?.turns[thread.turns.length - 1] ?? null
    if (latestTurn?.status === 'completed') {
      setSeenCompletedTurnIds((prev) => {
        if (prev.has(latestTurn.id)) {
          return prev
        }

        const next = new Set(prev)
        next.add(latestTurn.id)
        return next
      })
    }
  }

  async function handleSetTalkTheme(theme: TalkTheme) {
    try {
      const nextBootstrap = await window.marble.setTalkTheme(theme)
      setBootstrap(nextBootstrap)
    } catch (error) {
      setSetupError(
        error instanceof Error ? error.message : 'Unable to switch Talk theme.',
      )
    }
  }

  async function handleSetAppearanceMode(mode: AppearanceMode) {
    try {
      const nextBootstrap = await window.marble.setAppearanceMode(mode)
      setBootstrap(nextBootstrap)
    } catch (error) {
      setSetupError(
        error instanceof Error
          ? error.message
          : 'Unable to switch Marble appearance.',
      )
    }
  }

  async function handleSetReasoningEffort(effort: CodexReasoningEffort) {
    const previousEffort = bootstrap?.reasoningEffort
    setBootstrap((current) =>
      current ? { ...current, reasoningEffort: effort } : current,
    )

    try {
      await window.marble.setReasoningEffort(effort)
    } catch (error) {
      if (previousEffort) {
        setBootstrap((current) =>
          current?.reasoningEffort === effort
            ? { ...current, reasoningEffort: previousEffort }
            : current,
        )
      }
      throw error instanceof Error
        ? error
        : new Error('Unable to update the reasoning effort.')
    }
  }

  async function handleRefreshChatGptModels() {
    const next = await window.marble.refreshChatGptModels()
    applyBootstrapState(next)
    setSetupError((current) => current === bootstrap?.chatGptModels.error ? '' : current)
  }

  async function handleSetChatGptModel(model: ChatGptModel) {
    const previousModel = bootstrap?.chatGptModel
    setBootstrap((current) =>
      current ? { ...current, chatGptModel: model } : current,
    )

    try {
      await window.marble.setChatGptModel(model)
      setSetupError((current) => current === bootstrap?.chatGptModels.error ? '' : current)
    } catch (error) {
      if (previousModel !== undefined) {
        setBootstrap((current) =>
          current?.chatGptModel === model
            ? { ...current, chatGptModel: previousModel }
            : current,
        )
      }
      throw error instanceof Error
        ? error
        : new Error('Unable to update the ChatGPT model.')
    }
  }

  async function handleSetTalkSurface(surface: TalkSurface) {
    try {
      const nextBootstrap = await window.marble.setTalkSurface(surface)
      setBootstrap(nextBootstrap)
    } catch (error) {
      setSetupError(
        error instanceof Error
          ? error.message
          : 'Unable to update Talk surface.',
      )
    }
  }

  async function handleSetTalkShowIntroMessage(show: boolean) {
    try {
      const nextBootstrap = await window.marble.setTalkShowIntroMessage(show)
      setBootstrap(nextBootstrap)
    } catch (error) {
      setSetupError(
        error instanceof Error
          ? error.message
          : 'Unable to update Talk intro message.',
      )
    }
  }

  async function handleSetTalkShowSuggestionPills(show: boolean) {
    try {
      const nextBootstrap = await window.marble.setTalkShowSuggestionPills(show)
      setBootstrap(nextBootstrap)
    } catch (error) {
      setSetupError(
        error instanceof Error
          ? error.message
          : 'Unable to update Talk suggestion pills.',
      )
    }
  }

  async function handleSetTalkShowHoldingWidget(show: boolean) {
    try {
      const nextBootstrap = await window.marble.setTalkShowHoldingWidget(show)
      setBootstrap(nextBootstrap)
    } catch (error) {
      setSetupError(
        error instanceof Error
          ? error.message
          : 'Unable to update Talk Holding visibility.',
      )
    }
  }

  async function handleSetTalkShowMarbleOutputFiles(show: boolean) {
    try {
      const nextBootstrap = await window.marble.setTalkShowMarbleOutputFiles(show)
      setBootstrap(nextBootstrap)
    } catch (error) {
      setSetupError(
        error instanceof Error
          ? error.message
          : 'Unable to update Talk file visibility.',
      )
    }
  }

  function applyMarbleMemoryBootstrap(
    nextBootstrap: BootstrapPayload,
    targetWorkspaceRoot: string | null,
  ) {
    setBootstrap(nextBootstrap)
    setMarbleMemoryDraft(
      getMarbleMemoryText(nextBootstrap.marbleMemory, targetWorkspaceRoot),
    )
    setMarbleMemorySaveError('')
    setMarbleMemorySaveSuccess('')
  }

  async function appendTalkTranscriptToMarbleMemory(transcriptText: string) {
    const trimmedTranscript = transcriptText.trim()
    if (!trimmedTranscript) {
      throw new Error('Talk transcript text is required.')
    }

    const targetWorkspaceRoot = workspaceRoot
    const nextBootstrap = await window.marble.appendMarbleMemory({
      text: trimmedTranscript,
      workspaceRoot: targetWorkspaceRoot,
    })
    applyMarbleMemoryBootstrap(nextBootstrap, targetWorkspaceRoot)

    const transcriptMemory = targetWorkspaceRoot
      ? nextBootstrap.marbleMemory?.talkTranscriptsByWorkspace?.[
          targetWorkspaceRoot
        ] ?? null
      : nextBootstrap.marbleMemory?.talkTranscriptGlobal ?? null

    console.info('[talk-mode] persisted transcript memory update.', {
      scope: targetWorkspaceRoot ? 'workspace' : 'global',
      transcriptLength: trimmedTranscript.length,
      totalTranscriptMemoryLength: transcriptMemory?.text.length ?? 0,
    })

    return buildMarbleMemoryContext(
      nextBootstrap.marbleMemory,
      targetWorkspaceRoot,
    )
  }

  async function loadWorkspacePickerItems() {
    setWorkspacePickerLoading(true)
    setWorkspacePickerError('')

    try {
      const nextItems = await window.marble.listWorkspaces()
      setWorkspacePickerItems(nextItems)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to load workspaces.'
      setWorkspacePickerError(message)
    } finally {
      setWorkspacePickerLoading(false)
    }
  }

  function handleToggleWorkspacePicker() {
    if (workspacePickerOpen) {
      setWorkspacePickerOpen(false)
      return
    }

    setWorkspacePickerOpen(true)
    void loadWorkspacePickerItems()
  }

  function handleStartNewWorkspaceFromPicker() {
    setWorkspacePickerOpen(false)
    void handleCreateFreshWorkspace()
  }

  async function selectWorkspaceRoot(workspaceRoot: string) {
    const nextWorkspace = await window.marble.selectWorkspace(workspaceRoot)
    setWorkspace(nextWorkspace)
    await refreshBootstrapState()
    clearFileSelection()
    setSetupPanelOpen(false)
  }

  async function handleSelectWorkspaceFromPicker(nextWorkspaceRoot: string) {
    setChatError('')
    setSetupError('')
    setWorkspacePickerError('')
    setWorkspacePickerSelectingRoot(nextWorkspaceRoot)

    try {
      await selectWorkspaceRoot(nextWorkspaceRoot)
      setWorkspacePickerOpen(false)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to open workspace.'
      setChatError(message)
      setSetupError(message)
      setWorkspacePickerError(message)
    } finally {
      setWorkspacePickerSelectingRoot(null)
    }
  }

  async function renameWorkspaceItem(
    item: Pick<WorkspaceListItem, 'root'>,
    displayName: string,
  ) {
    const renamedWorkspace = await window.marble.renameWorkspace(
      item.root,
      displayName,
    )
    await refreshBootstrapState()
    return renamedWorkspace
  }

  async function handleRenameWorkspaceFromPicker(
    item: WorkspaceListItem,
    displayName: string,
  ) {
    const trimmedName = displayName.trim()
    if (!trimmedName) {
      const message = 'Workspace name is required.'
      setWorkspacePickerError(message)
      throw new Error(message)
    }

    setChatError('')
    setSetupError('')
    setWorkspacePickerError('')
    setWorkspacePickerActionRoot(item.root)

    try {
      const renamedWorkspace = await renameWorkspaceItem(item, trimmedName)
      setWorkspacePickerItems((current) =>
        current.map((workspaceItem) =>
          workspaceItem.root === item.root ? renamedWorkspace : workspaceItem,
        ),
      )
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to rename workspace.'
      setChatError(message)
      setSetupError(message)
      setWorkspacePickerError(message)
      throw error instanceof Error ? error : new Error(message)
    } finally {
      setWorkspacePickerActionRoot(null)
    }
  }

  async function handleSelectWorkspaceFromTalkSettings(workspaceRoot: string) {
    setChatError('')
    setSetupError('')

    try {
      await selectWorkspaceRoot(workspaceRoot)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to open workspace.'
      setChatError(message)
      setSetupError(message)
      throw error
    }
  }

  async function handleOpenWorkspace(
    defaultLocation: 'current' | 'documents' | 'managedWorkspaces' = 'current',
    options: { throwOpenFailure?: boolean } = {},
  ) {
    setChatError('')
    setSetupError('')

    let nextWorkspace: WorkspaceSnapshot | null
    try {
      nextWorkspace = await window.marble.openWorkspace(defaultLocation)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to open workspace.'
      setChatError(message)
      setSetupError(message)
      if (options.throwOpenFailure) {
        throw new Error('Marble could not open that folder.')
      }
      return
    }

    if (!nextWorkspace) {
      return
    }

    try {
      setWorkspace(nextWorkspace)
      await refreshBootstrapState()
      clearFileSelection()
      setSetupPanelOpen(false)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to open workspace.'
      setChatError(message)
      setSetupError(message)
    }
  }

  async function handleOpenWorkspaceFromPicker() {
    setWorkspacePickerOpen(false)
    await handleOpenWorkspace('documents')
  }

  async function handleCreateFreshWorkspace() {
    setChatError('')
    setSetupError('')
    setSetupBusyAction('create-workspace')

    try {
      setWorkspace(await window.marble.createFreshWorkspace())
      await refreshBootstrapState()
      clearFileSelection()
      setSetupPanelOpen(false)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to create a new workspace.'
      setChatError(message)
      setSetupError(message)
    } finally {
      setSetupBusyAction(null)
    }
  }

  async function handleImportFilesIntoWorkspace(targetFolderPath: string | null = null) {
    setWorkspaceImportBusy(true)
    setChatError('')

    try {
      await window.marble.importFiles(
        targetFolderPath ?? undefined,
      )
      const snapshot = await window.marble.getWorkspaceSnapshot()
      if (snapshot) {
        setWorkspace(snapshot)
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to import files into this workspace.'
      setChatError(message)
    } finally {
      setWorkspaceImportBusy(false)
    }
  }

  async function handleDropFilesIntoWorkspace(
    paths: string[],
    targetFolderPath: string | null = workspaceImportTargetFolderPath,
  ) {
    if (paths.length === 0) {
      return []
    }

    setWorkspaceImportBusy(true)
    setChatError('')

    try {
      const importedNames = await window.marble.importExternalFiles(
        paths,
        targetFolderPath ?? undefined,
      )
      const snapshot = await window.marble.getWorkspaceSnapshot()
      if (snapshot) {
        setWorkspace(snapshot)
        return snapshot.files.filter((entry) =>
          importedNames.some(
            (name) =>
              entry.relativePath === name ||
              entry.relativePath.startsWith(`${name}/`),
          ),
        )
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to import dropped files.'
      setChatError(message)
    } finally {
      setWorkspaceImportBusy(false)
    }

    return []
  }

  async function handleCreateMarkdownFileInWorkspace(
    targetFolderPath: string | null = null,
  ) {
    setWorkspaceImportBusy(true)
    setChatError('')

    try {
      const createdFile = await window.marble.createMarkdownFile(
        targetFolderPath ?? undefined,
      )
      const snapshot = await window.marble.getWorkspaceSnapshot()
      if (snapshot) {
        setWorkspace(snapshot)
        return (
          snapshot.files.find(
            (entry) => entry.relativePath === createdFile.relativePath,
          ) ?? null
        )
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to create a text file.'
      setChatError(message)
      throw error
    } finally {
      setWorkspaceImportBusy(false)
    }

    return null
  }

  function requestDeleteWorkspaceFile(relativePath: string, onDeleted?: () => void) {
    if (!relativePath) {
      return
    }

    const entry = workspace?.files.find((file) => file.relativePath === relativePath) ?? {
      name: relativePath.split('/').filter(Boolean).at(-1) ?? relativePath,
      relativePath,
      absolutePath: '',
      type: 'file' as const,
      size: 0,
      modifiedAt: new Date().toISOString(),
    }

    setDeleteWorkspaceFileDialog({ entry, onDeleted })
  }

  async function deleteWorkspaceFileImmediately(relativePath: string) {
    if (!relativePath) {
      return
    }

    setWorkspaceImportBusy(true)
    setChatError('')

    try {
      await window.marble.deleteWorkspaceFile(relativePath)

      if (isWorkspacePathOrDescendant(selectedPath, relativePath)) {
        clearFileSelection()
        setSelectedFile(null)
        setSelectedSecondaryFile(null)
        setFileError('')
        setSecondaryFileError('')
      } else if (isWorkspacePathOrDescendant(selectedSecondaryPath, relativePath)) {
        setSelectedSecondaryPath(null)
        setSelectedSecondaryFile(null)
        setSecondaryFileError('')
      }

      const snapshot = await window.marble.getWorkspaceSnapshot()
      if (snapshot) {
        setWorkspace(snapshot)
        setWorkspaceImportTargetFolderPath((currentPath) =>
          resolveFolderPathAfterWorkspaceDelete(
            currentPath,
            relativePath,
            snapshot.files,
          ),
        )
      }

      return true
    } catch (error) {
      const message = getErrorMessage(error)
      setChatError(message)
      return false
    } finally {
      setWorkspaceImportBusy(false)
    }
  }

  async function renameWorkspaceFileImmediately(
    relativePath: string,
    nextName: string,
  ) {
    if (!relativePath) {
      return null
    }

    setWorkspaceImportBusy(true)
    setChatError('')

    try {
      const result = await window.marble.renameWorkspaceFile(relativePath, nextName)
      const snapshot = await window.marble.getWorkspaceSnapshot()
      if (snapshot) {
        setWorkspace(snapshot)
      }

      if (selectedPath === relativePath) {
        setSelectedPath(result.relativePath)
      }
      if (selectedSecondaryPath === relativePath) {
        setSelectedSecondaryPath(result.relativePath)
      }

      return result.relativePath
    } catch (error) {
      const message = getErrorMessage(error)
      setChatError(message)
      return null
    } finally {
      setWorkspaceImportBusy(false)
    }
  }

  async function confirmDeleteWorkspaceFile() {
    const dialogState = deleteWorkspaceFileDialog
    if (!dialogState) {
      return
    }

    const succeeded = await deleteWorkspaceFileImmediately(dialogState.entry.relativePath)
    if (succeeded) {
      dialogState.onDeleted?.()
      setDeleteWorkspaceFileDialog(null)
    }
  }

  async function handleResetThreadHistory() {
    if (!workspaceRoot) {
      setSetupError('Open a workspace before resetting thread history.')
      return
    }

    const confirmed = window.confirm(
      'Reset thread history for this workspace? This clears visible run history and stored Codex session context.',
    )
    if (!confirmed) {
      return
    }

    setSetupBusyAction('reset-history')
    setSetupError('')

    try {
      await window.marble.resetCodexSession()
      await window.marble.clearTalkModeState(workspaceRoot)
      runsRef.current = []
      talkRunsRef.current = []
      setRuns([])
      setTalkRuns([])
      setActiveWorkflowThreadId(null)
      setSeenCompletedTurnIds(new Set())
    } catch (error) {
      setSetupError(
        error instanceof Error ? error.message : 'Unable to reset thread history.',
      )
    } finally {
      setSetupBusyAction(null)
    }
  }

  async function handleDeleteWorkflowThread(threadId: string) {
    if (!workspaceRoot) {
      setChatError('Open a workspace before deleting a thread.')
      return
    }

    if (deletingWorkflowThreadId === threadId || scanningWorkflowThreadId === threadId) {
      return
    }

    const thread = workflowThreads.find((candidate) => candidate.id === threadId)
    if (!thread) {
      return
    }

    setScanningWorkflowThreadId(thread.id)
    setChatError('')

    let threadForDeletion = thread
    let runsForKeepRecommendation = runsRef.current
    let stoppedThreadNotice = ''

    try {
      const stoppedThreadBeforeScan = thread.status === 'running'

      if (stoppedThreadBeforeScan) {
        const stopped = await interruptRunningThread(thread.id)
        if (!stopped) {
          return
        }

        const stoppedAt = new Date().toISOString()
        const nextRuns = markWorkflowThreadRunsStopped(
          runsRef.current,
          thread.id,
          stoppedAt,
        )
        if (nextRuns !== runsRef.current) {
          runsRef.current = nextRuns
          setRuns(nextRuns)
          const stoppedById = new Map(nextRuns.map((run) => [run.id, run]))
          const nextTalkRuns = talkRunsRef.current.map(
            (run) => stoppedById.get(run.id) ?? run,
          )
          talkRunsRef.current = nextTalkRuns
          setTalkRuns(nextTalkRuns)
        }
        runsForKeepRecommendation = nextRuns
        threadForDeletion = {
          ...thread,
          status: 'failed',
          turns: thread.turns.map((turn) =>
            turn.status === 'running' ? { ...turn, status: 'failed' } : turn,
          ),
        }
      }

      stoppedThreadNotice = stoppedThreadBeforeScan
        ? ' The run in progress has been stopped.'
        : ''
      let currentWorkspaceFiles = workspace?.files ?? []
      const snapshot = await window.marble.getWorkspaceSnapshot().catch(() => null)
      if (snapshot) {
        currentWorkspaceFiles = snapshot.files
        setWorkspace(snapshot)
      }

      const fileCandidates = buildDeleteWorkflowThreadFileCandidates(
        threadForDeletion.outputDirectoryRelativePath,
        currentWorkspaceFiles,
      )

      if (fileCandidates.length === 0) {
        setDeleteWorkflowThreadDialog({
          thread: threadForDeletion,
          fileCandidates: [],
        })
        return
      }

      let fileCandidatesWithDefaults: DeleteWorkflowThreadFileCandidate[] =
        fileCandidates.map((candidate) => ({
          ...candidate,
          selected: false,
          keepReason: undefined,
        }))
      try {
        const keepRecommendations = await window.marble.recommendWorkflowDeleteKeptFiles({
          label: threadForDeletion.label,
          turns: buildWorkflowDeleteTranscriptTurns(
            threadForDeletion,
            runsForKeepRecommendation,
          ),
          workspaceMemory: marbleMemoryContext,
          candidateFiles: buildWorkflowDeleteKeepCandidateFiles(fileCandidates),
        })
        fileCandidatesWithDefaults = applyWorkflowDeleteKeepRecommendations(
          fileCandidates,
          keepRecommendations.keepFiles,
        )
      } catch (error) {
        console.warn('Unable to prepare workflow delete file defaults.', {
          workflowLabel: threadForDeletion.label,
          message:
            error instanceof Error
              ? error.message
              : 'Unable to prepare file deletion defaults.',
        })
      }

      setDeleteWorkflowThreadDialog({
        thread: threadForDeletion,
        fileCandidates: fileCandidatesWithDefaults,
      })
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to prepare file deletion defaults.'
      const confirmed = window.confirm(
        `We couldn't prepare file deletion defaults for "${thread.label}" (${message}). Delete the task on its own? Its chat and saved progress will be cleared.${stoppedThreadNotice}`,
      )
      if (confirmed) {
        await deleteWorkflowThreadAndFiles(threadForDeletion, [])
      }
    } finally {
      setScanningWorkflowThreadId((current) => (current === thread.id ? null : current))
    }
  }

  function toggleDeleteWorkflowThreadFile(relativePath: string) {
    setDeleteWorkflowThreadDialog((current) => {
      if (!current) {
        return current
      }

      return {
        ...current,
        fileCandidates: current.fileCandidates.map((candidate) =>
          candidate.entry.relativePath === relativePath
            ? { ...candidate, selected: !candidate.selected }
            : candidate,
        ),
      }
    })
  }

  async function confirmDeleteWorkflowThread(deleteSelectedFiles: boolean) {
    const dialogState = deleteWorkflowThreadDialog
    if (!dialogState || !workspaceRoot) {
      return
    }

    const filesToDelete = deleteSelectedFiles
      ? dialogState.fileCandidates
          .filter((candidate) => candidate.selected)
          .map((candidate) => candidate.entry)
      : []
    await deleteWorkflowThreadAndFiles(dialogState.thread, filesToDelete)
  }

  async function deleteWorkflowThreadAndFiles(
    thread: WorkflowThread,
    filesToDelete: WorkspaceEntry[],
  ) {
    setDeletingWorkflowThreadId(thread.id)
    setChatError('')

    try {
      const failedFilePaths: string[] = []

      for (const file of filesToDelete) {
        try {
          await window.marble.deleteWorkspaceFile(file.relativePath)
        } catch {
          failedFilePaths.push(file.relativePath)
        }
      }

      if (thread.outputDirectoryRelativePath) {
        await window.marble
          .deleteArtifactRevisionsUnderDirectory(thread.outputDirectoryRelativePath)
          .catch((error) => {
            console.warn('Unable to remove hidden artifact revisions for deleted task.', {
              threadId: thread.id,
              outputDirectoryRelativePath: thread.outputDirectoryRelativePath,
              message: error instanceof Error ? error.message : String(error),
            })
          })
      }

      await window.marble.deleteCodexThreadSession(thread.id)
      const deleted = await deletePersistedTaskThreadRuns(
        thread.id,
        'delete-thread-runs',
      )
      if (!deleted) {
        throw new Error('Unable to delete task rows from SQLite.')
      }

      const nextRuns = runsRef.current.filter((run) => run.threadRootId !== thread.id)
      const nextTalkRuns = talkRunsRef.current.filter(
        (run) => run.threadRootId !== thread.id,
      )
      runsRef.current = nextRuns
      talkRunsRef.current = nextTalkRuns
      setRuns(nextRuns)
      setTalkRuns(nextTalkRuns)
      setSeenCompletedTurnIds((prev) => {
        const next = new Set(prev)
        for (const turn of thread.turns) {
          next.delete(turn.id)
        }
        return next
      })
      setActiveWorkflowThreadId((current) =>
        current === thread.id ? null : current,
      )
      setDeleteWorkflowThreadDialog((current) =>
        current?.thread.id === thread.id ? null : current,
      )

      if (filesToDelete.length > 0) {
        const deletedPathSet = new Set(filesToDelete.map((file) => file.relativePath))
        if (
          (selectedPath && deletedPathSet.has(selectedPath)) ||
          (selectedSecondaryPath && deletedPathSet.has(selectedSecondaryPath))
        ) {
          clearFileSelection()
          setSelectedFile(null)
          setSelectedSecondaryFile(null)
          setFileError('')
          setSecondaryFileError('')
        }

        const snapshot = await window.marble.getWorkspaceSnapshot().catch(() => null)
        if (snapshot) {
          setWorkspace(snapshot)
        }
      }

      if (failedFilePaths.length > 0) {
        setChatError(
          `Deleted thread, but could not move ${failedFilePaths.length} related file${failedFilePaths.length === 1 ? '' : 's'} to the trash.`,
        )
      }
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Unable to delete thread.')
    } finally {
      setDeletingWorkflowThreadId(null)
    }
  }

  async function interruptRunningThread(
    threadRootId: string,
    options?: {
      message?: string
      completeSilently?: boolean
      finalizeImmediately?: boolean
    },
  ) {
    try {
      await window.marble.stopCodexRun(threadRootId, options)
      return true
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Unable to interrupt run.')
      return false
    }
  }

  function completeSupersededWorkflowThreadRuns(threadRootId: string) {
    const completeEvent = buildSupersededRunCompleteEvent(new Date().toISOString())
    const nextRuns = markWorkflowThreadRunsSuperseded(
      runsRef.current,
      threadRootId,
      completeEvent,
    )
    if (nextRuns !== runsRef.current) {
      runsRef.current = nextRuns
      setRuns(nextRuns)
      const supersededById = new Map(nextRuns.map((run) => [run.id, run]))
      const nextTalkRuns = talkRunsRef.current.map(
        (run) => supersededById.get(run.id) ?? run,
      )
      talkRunsRef.current = nextTalkRuns
      setTalkRuns(nextTalkRuns)
    }
  }

  function completeSupersededTalkThreadRuns(threadRootId: string) {
    const completeEvent = buildSupersededRunCompleteEvent(new Date().toISOString())
    const supersededRunIds = talkRunsRef.current
      .filter((run) => run.threadRootId === threadRootId && run.status === 'running')
      .map((run) => run.id)
    const nextRuns = markWorkflowThreadRunsSuperseded(
      talkRunsRef.current,
      threadRootId,
      completeEvent,
    )
    if (nextRuns !== talkRunsRef.current) {
      talkRunsRef.current = nextRuns
      setTalkRuns(nextRuns)
      const supersededById = new Map(nextRuns.map((run) => [run.id, run]))
      const nextClassicRuns = runsRef.current.map(
        (run) => supersededById.get(run.id) ?? run,
      )
      runsRef.current = nextClassicRuns
      setRuns(nextClassicRuns)
      for (const runId of supersededRunIds) {
        void appendPersistedTalkRunEvent(runId, completeEvent)
      }
    }
  }

  async function stopRunningWorkflowThreadBeforeFollowup(threadRootId: string) {
    const thread = workflowThreads.find((candidate) => candidate.id === threadRootId)
    if (thread?.status !== 'running') {
      return true
    }

    const stopped = await interruptRunningThread(threadRootId, {
      completeSilently: true,
      finalizeImmediately: true,
    })
    if (!stopped) {
      return false
    }

    completeSupersededWorkflowThreadRuns(threadRootId)
    return true
  }

  async function stopRunningTalkThreadBeforeFollowup(threadRootId: string) {
    const thread = talkWorkflowThreads.find((candidate) => candidate.id === threadRootId)
    if (thread?.status !== 'running') {
      return true
    }

    const stopped = await interruptRunningThread(threadRootId, {
      completeSilently: true,
      finalizeImmediately: true,
    })
    if (!stopped) {
      return false
    }

    completeSupersededTalkThreadRuns(threadRootId)
    return true
  }

  async function handleStopTalkThread(threadRootId: string) {
    const thread = talkWorkflowThreads.find((candidate) => candidate.id === threadRootId)
    if (thread?.status !== 'running') {
      return true
    }

    const stopped = await interruptRunningThread(threadRootId, {
      finalizeImmediately: true,
    })
    if (!stopped) {
      return false
    }

    const stoppedAt = new Date().toISOString()
    const nextRuns = markWorkflowThreadRunsStopped(
      talkRunsRef.current,
      threadRootId,
      stoppedAt,
    )
    if (nextRuns !== talkRunsRef.current) {
      talkRunsRef.current = nextRuns
      setTalkRuns(nextRuns)
      const stoppedById = new Map(nextRuns.map((run) => [run.id, run]))
      const nextClassicRuns = runsRef.current.map(
        (run) => stoppedById.get(run.id) ?? run,
      )
      runsRef.current = nextClassicRuns
      setRuns(nextClassicRuns)
    }
    console.info('Talk task run stopped from task chat.', {
      threadRootId,
      updatedRunCount: nextRuns.filter((run) => run.threadRootId === threadRootId).length,
    })

    return true
  }

  async function handleStopWorkflowThread(threadRootId: string) {
    const thread = workflowThreads.find((candidate) => candidate.id === threadRootId)
    if (thread?.status !== 'running') {
      return true
    }

    const stopped = await interruptRunningThread(threadRootId, {
      finalizeImmediately: true,
    })
    if (!stopped) {
      return false
    }

    const stoppedAt = new Date().toISOString()
    const nextRuns = markWorkflowThreadRunsStopped(
      runsRef.current,
      threadRootId,
      stoppedAt,
    )
    if (nextRuns !== runsRef.current) {
      runsRef.current = nextRuns
      setRuns(nextRuns)
      const stoppedById = new Map(nextRuns.map((run) => [run.id, run]))
      const nextTalkRuns = talkRunsRef.current.map(
        (run) => stoppedById.get(run.id) ?? run,
      )
      talkRunsRef.current = nextTalkRuns
      setTalkRuns(nextTalkRuns)
    }

    return true
  }

  async function handleAddConnector(input: AddCodexMcpServerInput) {
    await runMcpAction(`add:${input.name}`, async () => {
      await window.marble.addMcpServer(input)
    })
  }

  async function handleAddCustomMcpServer(input: AddCodexMcpServerInput) {
    return runMcpAction(`add:${input.name}`, async () => {
      await window.marble.addMcpServer(input)

      if (input.transport === 'streamable_http' && input.authMode === 'oauth') {
        await loadMcpServers()
        await loginMcpServerWithSetup(input.name)
      }

      if (input.transport === 'streamable_http' && input.authMode === 'auto') {
        const snapshot = await fetchMcpSnapshot({
          includeStatusesWhileRunning: true,
        })
        const status = snapshot.statuses.find(
          (candidate) => candidate.name === input.name,
        )
        if (mcpServerNeedsBrowserSignIn(status)) {
          await loginMcpServerWithSetup(input.name)
        }
      }
    })
  }

  async function loginMcpServerWithSetup(name: string) {
    setMcpOauthLoginSetup(null)
    try {
      await window.marble.loginMcpServer(name)
    } finally {
      setMcpOauthLoginSetup((current) =>
        current?.name === name ? null : current,
      )
    }
  }

  async function handleAddCustomHttpServer() {
    const name = customHttpName.trim()
    const url = customHttpUrl.trim()

    if (!name || !url) {
      setMcpError('Custom HTTP MCP servers require both a name and a URL.')
      return
    }

    if (customHttpAuthMode === 'bearer_token' && !customHttpBearerToken.trim()) {
      setMcpError('Paste the bearer token for this MCP server.')
      return
    }

    const connected = await handleAddCustomMcpServer({
      name,
      transport: 'streamable_http',
      url,
      authMode: customHttpAuthMode,
      bearerToken:
        customHttpAuthMode === 'bearer_token'
          ? customHttpBearerToken.trim()
          : undefined,
    })

    if (connected) {
      setCustomHttpName('')
      setCustomHttpUrl('')
      setCustomHttpAuthMode('oauth')
      setCustomHttpBearerToken('')
    }
  }

  async function handleAddCustomStdioServer() {
    const name = customStdioName.trim()
    const command = customStdioCommand.trim()

    if (!name || !command) {
      setMcpError('Custom stdio MCP servers require both a name and a command.')
      return
    }

    const connected = await handleAddCustomMcpServer({
      name,
      transport: 'stdio',
      command,
      args: parseMcpArgsLines(customStdioArgs),
      env: parseMcpEnvLines(customStdioEnv),
    })

    if (connected) {
      setCustomStdioName('')
      setCustomStdioCommand('')
      setCustomStdioArgs('')
      setCustomStdioEnv('')
    }
  }

  async function handleLoginMcpServer(name: string) {
    return runMcpAction(`login:${name}`, async () => {
      await loginMcpServerWithSetup(name)
    })
  }

  async function handleCancelMcpServerLogin(
    name: string,
    removeServer: boolean,
  ) {
    const actionKey = mcpActionInFlightRef.current
    if (
      actionKey !== `add:${name}` &&
      actionKey !== `login:${name}`
    ) {
      return false
    }

    cancelledMcpActionKeysRef.current.add(actionKey)
    setMcpOauthLoginSetup(null)

    try {
      await window.marble.cancelMcpServerLogin(name, removeServer)
      setMcpError('')
      await loadMcpServers()
      return true
    } catch (error) {
      cancelledMcpActionKeysRef.current.delete(actionKey)
      setMcpError(
        error instanceof Error ? error.message : 'Unable to cancel MCP sign-in.',
      )
      return false
    }
  }

  async function handleLogoutMcpServer(name: string) {
    return runMcpAction(`logout:${name}`, async () => {
      await window.marble.logoutMcpServer(name)
    })
  }

  async function handleRemoveMcpServer(name: string) {
    return runMcpAction(`remove:${name}`, async () => {
      await window.marble.removeMcpServer(name)
    })
  }

  async function waitForCodexChatGptAuth(loginId: string) {
    // The main process owns the browser callback deadline and reports timeout as a failure.
    while (true) {
      const status = await loadCodexAuthStatus()
      if (status.lastChatGptLoginId !== loginId) {
        throw new Error('This ChatGPT sign-in is no longer active.')
      }
      if (status.lastChatGptLoginSucceeded === false) {
        throw new Error(status.lastChatGptLoginError || 'ChatGPT sign-in did not complete.')
      }
      if (status.lastChatGptLoginSucceeded === true) {
        if (!hasChatGptCodexAuth(status)) {
          throw new Error('ChatGPT did not connect. Please sign in again.')
        }
        return
      }
      await wait(2000)
    }
  }

  async function handleOpenInstalledBrowseItem(item: BrowseCatalogItem) {
    if (item.installAction?.type === 'curated_app') {
      handleSelectApp(item.browseAppId ?? `mcp_${item.installAction.serverName}`)
      return
    }

    if (item.browseAppId) {
      handleSelectApp(item.browseAppId)
    }
  }

  async function handleInstallBrowseItem(item: BrowseCatalogItem) {
    if (!item.installAction) {
      if (item.href) {
        await window.marble.openExternalUrl(item.href)
      }
      return
    }

    const installAction = item.installAction

    if (isRunning && installAction.type !== 'open_connections') {
      setMcpError('')
      setToolSetupBlockedItem(item)
      return
    }

    if (installAction.type === 'curated_app') {
      await runMcpAction(`add:curated_app:${installAction.appId}`, async () => {
        await window.marble.installCuratedApp(installAction.appId)
      })
      const nextBootstrap = await window.marble.getBootstrap()
      setBootstrap(nextBootstrap)
      return
    }

    if (installAction.type === 'mcp_connector') {
      await handleAddConnector(installAction.payload)
      return
    }

    setMcpPanelOpen(true)
    setMcpFormMode('connectors')
    setMcpError('')
    setRightPanelMode('apps')
  }

  function handleScheduleDraftPromptChange(nextPrompt: string) {
    setScheduleDraft((current) => ({
      ...current,
      prompt: nextPrompt,
    }))
  }

  const handleRun = useCallback(async function handleRun(
    nextPrompt?: string,
    runMode: CodexRunMode = 'workflow_manual',
    workflowLabel: string | null = null,
    appId: string | null = null,
    threadRootId?: string,
    filePath: string | null = null,
    secondaryFilePath: string | null = null,
    fileContextKey: string | null = null,
    displayPrompt?: string | null,
    sandboxModeOverride?: SandboxMode | null,
    hiddenContext?: string | null,
    hiddenImages?: CodexRunImageContext[] | null,
    outputDirectoryRelativePath?: string | null,
    taskStore: 'legacy' | 'talk' = 'legacy',
    isDirect = false,
    taskContext?: TalkTaskContext,
    displayAttachments?: TalkModeAttachment[] | null,
    requestedSkillNames?: string[],
    instructionSkills?: TalkTaskCardInstruction[],
    selectedToolIds?: string[],
  ): Promise<string | null> {
    const trimmedPrompt = (nextPrompt ?? '').trim()
    const trimmedDisplayPrompt = (displayPrompt ?? trimmedPrompt).trim()
    const selectedCanvasTools =
      taskStore === 'legacy'
        ? resolveThreadAppGroups(appId, availableToolGroupsById).filter(
            (group) => !group.id.startsWith('__builtin_'),
          )
        : []
    const selectedCanvasToolsHiddenContext =
      buildCanvasSelectedToolsHiddenContext(selectedCanvasTools)
    const trimmedHiddenContext = (
      joinHiddenContexts(hiddenContext, selectedCanvasToolsHiddenContext) ?? ''
    ).trim()

    if (!trimmedPrompt || !workspaceRoot) {
      return null
    }

    if (taskStore === 'legacy' && !aiReady) {
      openSetupPanel()
      return null
    }

    if (taskStore === 'legacy' && !classicTaskRunsReady) {
      console.warn('Blocked Classic task start because saved task storage is unavailable.', {
        workspaceRoot,
        storageWorkspaceRoot: classicTaskStorageRuntimeRef.current.workspaceRoot,
        storageStatus: classicTaskStorageRuntimeRef.current.status,
      })
      setChatError(
        classicTaskStorageRuntimeRef.current.status === 'error'
          ? CLASSIC_TASK_STORAGE_UNAVAILABLE_MESSAGE
          : 'Wait for your saved tasks to finish loading, then try again.',
      )
      return null
    }

    const runId = crypto.randomUUID()
    const resolvedOutputDirectoryRelativePath =
      normalizeTaskOutputDirectoryRelativePath(outputDirectoryRelativePath) ||
      (runMode === 'workflow_manual'
        ? resolveTaskOutputDirectory({
            label: isDirect ? null : workflowLabel,
            prompt: trimmedDisplayPrompt || trimmedPrompt,
            id: threadRootId ?? runId,
          })
        : null)
    const nextRun: AgentRun = {
      id: runId,
      threadRootId: threadRootId ?? runId,
      workflowLabel,
      appId,
      filePath,
      secondaryFilePath,
      fileContextKey,
      outputDirectoryRelativePath: resolvedOutputDirectoryRelativePath,
      prompt: trimmedDisplayPrompt,
      ...(selectedToolIds && selectedToolIds.length > 0
        ? { selectedToolIds: [...selectedToolIds] }
        : {}),
      ...(displayAttachments && displayAttachments.length > 0
        ? {
            displayAttachments: displayAttachments.map((attachment) => ({
              ...attachment,
            })),
          }
        : {}),
      ...(instructionSkills && instructionSkills.length > 0
        ? {
            instructionSkills: instructionSkills.map((skill) => ({
              name: skill.name,
              displayName: skill.displayName,
            })),
          }
        : {}),
      ...(taskContext ? { taskContext } : {}),
      createdAt: new Date().toISOString(),
      status: 'running',
      events: [],
    }

    console.info('Starting renderer run.', {
      runId,
      threadRootId: nextRun.threadRootId,
      runMode,
      workflowLabel,
      appId,
      workspaceRoot,
      outputDirectoryRelativePath: resolvedOutputDirectoryRelativePath,
      hiddenImageCount: hiddenImages?.length ?? 0,
      selectedCanvasToolIds: selectedCanvasTools.map((tool) => tool.id),
      hasSelectedCanvasToolsHiddenContext: Boolean(
        selectedCanvasToolsHiddenContext,
      ),
      requestedSkillCount: requestedSkillNames?.length ?? 0,
      taskContextTurnCount: taskContext?.turns.length ?? 0,
      taskContextFileCount: taskContext?.files.length ?? 0,
      taskContextToolCount: taskContext?.tools.length ?? 0,
      taskContextImageCount: taskContext?.images.length ?? 0,
      taskContextSelectedTaskCount: taskContext?.selectedTasks.length ?? 0,
    })
    if (taskStore === 'talk') {
      const persisted = await createPersistedTalkRun(nextRun)
      if (!persisted) {
        return null
      }
      const nextRuns = [...talkRunsRef.current, nextRun]
      talkRunsRef.current = nextRuns
      setTalkRuns(nextRuns)
      const nextClassicRuns = [...runsRef.current, nextRun]
      runsRef.current = nextClassicRuns
      setRuns(nextClassicRuns)
    } else {
      const persisted = await upsertPersistedClassicTaskRun(nextRun, 'run-started')
      if (!persisted) {
        setChatError('Marble could not save this task before starting it.')
        return null
      }
      const nextRuns = [...runsRef.current, nextRun]
      runsRef.current = nextRuns
      setRuns(nextRuns)
      const nextTalkRuns = [...talkRunsRef.current, nextRun]
      talkRunsRef.current = nextTalkRuns
      setTalkRuns(nextTalkRuns)
    }
    setChatError('')

    const builtinGroupIds = getBuiltinGroupIdsForAppId(appId)
    try {
      const startResult = await window.marble.startCodexRun(
        trimmedPrompt,
        runId,
        sandboxModeOverride ?? sandboxMode,
        runMode,
        nextRun.threadRootId,
        builtinGroupIds.length > 0 ? builtinGroupIds : undefined,
        trimmedHiddenContext || undefined,
        hiddenImages && hiddenImages.length > 0 ? hiddenImages : undefined,
        resolvedOutputDirectoryRelativePath ?? undefined,
        requestedSkillNames && requestedSkillNames.length > 0
          ? requestedSkillNames
          : undefined,
      )
      if (startResult.runId !== runId) {
        throw new Error('Codex attached this request to a different active run.')
      }
      return runId
    } catch (error) {
      console.error('Unable to start renderer run.', {
        runId,
        error,
      })
      const markRunFailed = (errorEvent: AgentStreamEvent | null = null) => {
        if (taskStore === 'talk') {
          if (errorEvent) {
            void appendPersistedTalkRunEvent(runId, errorEvent)
          }
          const nextFailedRuns = talkRunsRef.current.map((run) =>
            run.id === runId
              ? {
                  ...run,
                  status: 'failed' as const,
                  events: errorEvent ? [...run.events, errorEvent] : run.events,
                }
              : run,
          )
          talkRunsRef.current = nextFailedRuns
          setTalkRuns(nextFailedRuns)
          const nextClassicRuns = runsRef.current.map((run) =>
            run.id === runId
              ? {
                  ...run,
                  status: 'failed' as const,
                  events: errorEvent ? [...run.events, errorEvent] : run.events,
                }
              : run,
          )
          runsRef.current = nextClassicRuns
          setRuns(nextClassicRuns)
          return
        }

        const nextFailedRuns = runsRef.current.map((run) =>
          run.id === runId
            ? {
                ...run,
                status: 'failed' as const,
                events: errorEvent ? [...run.events, errorEvent] : run.events,
              }
            : run,
        )
        runsRef.current = nextFailedRuns
        setRuns(nextFailedRuns)
        if (errorEvent) {
          void appendPersistedTalkRunEvent(runId, errorEvent)
        }
        const nextTalkRuns = talkRunsRef.current.map((run) =>
          run.id === runId
            ? {
                ...run,
                status: 'failed' as const,
                events: errorEvent ? [...run.events, errorEvent] : run.events,
              }
            : run,
        )
        talkRunsRef.current = nextTalkRuns
        setTalkRuns(nextTalkRuns)
      }

      if (isChatGptReauthRequiredError(error)) {
        markRunFailed({
          type: 'session.error',
          message: CHATGPT_REAUTH_REQUIRED_UI_MESSAGE,
          timestamp: new Date().toISOString(),
        })
        openChatGptReauthDialog()
        return null
      }

      const startErrorMessage = getErrorMessage(error) || 'Unable to start run.'
      markRunFailed({
        type: 'session.error',
        message: startErrorMessage,
        timestamp: new Date().toISOString(),
      })
      setChatError(startErrorMessage)
      return null
    }
  }, [
    appendPersistedTalkRunEvent,
    availableToolGroupsById,
    aiReady,
    classicTaskRunsReady,
    createPersistedTalkRun,
    openChatGptReauthDialog,
    openSetupPanel,
    sandboxMode,
    upsertPersistedClassicTaskRun,
    workspaceRoot,
  ])

  const runWorkflowPromptFromApp = useCallback(async (
    input: MarbleAgentWorkflowPromptInput,
  ): Promise<MarbleAgentWorkflowPromptResult> => {
    const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : ''
    if (!prompt) {
      throw new Error('Prompt is required.')
    }

    const label =
      typeof input.label === 'string' && input.label.trim()
        ? input.label.trim()
        : 'Task run'
    const appId =
      typeof input.appId === 'string' && input.appId.trim()
        ? input.appId.trim()
        : null
    const ensuredAppId = ensureAppAvailable(appId)
    const outputDirectoryRelativePath = resolveTaskOutputDirectory({
      outputDirectoryRelativePath: input.outputDirectoryRelativePath,
      outputFolderName: input.outputFolderName,
      label,
      prompt,
    })
    const runId = await handleRun(
      prompt,
      'workflow_manual',
      label,
      ensuredAppId,
      undefined,
      null,
      null,
      null,
      null,
      input.sandboxMode ?? null,
      input.hiddenContext ?? null,
      input.hiddenImages ?? null,
      outputDirectoryRelativePath,
    )

    if (!runId) {
      throw new Error('Unable to start task run.')
    }

    setRightPanelMode('apps')
    setHomeTab('home')
    setActiveWorkflowThreadId(runId)
    if (ensuredAppId) {
      setOpenedAppIds((current) =>
        current.includes(ensuredAppId) ? current : [...current, ensuredAppId],
      )
    }

    return {
      runId,
      threadRootId: runId,
      appId: ensuredAppId,
      label,
    }
  }, [ensureAppAvailable, handleRun])

  useEffect(() => {
    if (!isAgentModeRenderer()) {
      return
    }

    window.__marbleAgent = {
      runWorkflowPrompt: runWorkflowPromptFromApp,
      getWorkflowRun: (runId: string) => {
        const run = runs.find((candidate) => candidate.id === runId)
        if (!run) {
          return null
        }

        return {
          runId: run.id,
          threadRootId: run.threadRootId,
          appId: run.appId,
          label: run.workflowLabel,
          prompt: run.prompt,
          status: run.status,
          eventCount: run.events.length,
          exitCode: run.exitCode,
        }
      },
    }

    return () => {
      delete window.__marbleAgent
    }
  }, [runWorkflowPromptFromApp, runs])

  async function handleSubmitFileAction(prompt: string) {
    if (!selectedPath) {
      return false
    }

    const trimmedPrompt = prompt.trim()
    if (!trimmedPrompt) {
      return false
    }

    const contextKey = activeFileContextKey
    if (!contextKey) {
      return false
    }

    const existingRootId = fileThreadRootIds[contextKey]
    const threadRootId = existingRootId ?? crypto.randomUUID()

    if (!existingRootId) {
      setFileThreadRootIds((current) => ({
        ...current,
        [contextKey]: threadRootId,
      }))
    }

    if (activeFileConversation?.status === 'running') {
      const interrupted = await interruptRunningThread(threadRootId, {
        completeSilently: true,
        finalizeImmediately: true,
      })
      if (!interrupted) {
        return false
      }

      completeSupersededWorkflowThreadRuns(threadRootId)
    }

    const runId = await handleRun(
      buildFileConversationPrompt({
        filePath: selectedPath,
        secondaryFilePath: selectedSecondaryPath,
        request: trimmedPrompt,
        selectionSummary:
          selectedSecondaryPath ? undefined : spreadsheetSelection?.promptSummary,
      }),
      'chat',
      selectedSecondaryPath
        ? `${selectedPath.split('/').pop() ?? selectedPath} <> ${selectedSecondaryPath.split('/').pop() ?? selectedSecondaryPath}`
        : selectedPath.split('/').pop() ?? 'File conversation',
      null,
      threadRootId,
      selectedPath,
      selectedSecondaryPath,
      contextKey,
      trimmedPrompt,
    )

    if (!runId) {
      if (!existingRootId) {
        setFileThreadRootIds((current) => {
          if (current[contextKey] !== threadRootId) {
            return current
          }

          const next = { ...current }
          delete next[contextKey]
          return next
        })
      }

      return false
    }

    setLastFileSuggestionAction(trimmedPrompt)
    return true
  }

  const handleResetFileConversation = useCallback(() => {
    if (!selectedPath || !activeFileContextKey) {
      return
    }

    const rootId = fileThreadRootIds[activeFileContextKey]
    if (!rootId) {
      return
    }

    setFileThreadRootIds((current) => {
      const next = { ...current }
      delete next[activeFileContextKey]
      return next
    })
    setRuns((current) =>
      current.filter(
        (run) => !(run.fileContextKey === activeFileContextKey && run.threadRootId === rootId),
      ),
    )
    setLastFileSuggestionAction('')
  }, [activeFileContextKey, fileThreadRootIds, selectedPath])

  async function runScheduledTaskWithInputs(
    task: ScheduledTask,
    promptOverride?: string,
    promptEdits?: ScheduledTaskPromptEdit[],
  ) {
    try {
      const result = await window.marble.runSavedTaskNow(
        task.id,
        sandboxMode,
        promptOverride,
        promptEdits,
      )
      const appId = ensureScheduledTaskAppAvailable(task)
      const threadRootId = result.run.id
      const outputDirectoryRelativePath =
        normalizeTaskOutputDirectoryRelativePath(
          result.run.outputDirectoryRelativePath ??
            task.outputDirectoryRelativePath ??
            null,
        ) || null
      const lookupEntry: ScheduledTaskRunLookupEntry = {
        taskId: task.id,
        appId,
        threadRootId,
        workflowLabel: task.name || 'Saved task',
        prompt: result.run.prompt || promptOverride || task.prompt,
        promptEdits: result.run.promptEdits,
        outputDirectoryRelativePath,
      }
      if (result.run.status === 'queued' || result.run.status === 'running') {
        setActiveScheduledRunIds((currentIds) =>
          currentIds.includes(result.run.id) ? currentIds : [...currentIds, result.run.id],
        )
      }
      setTaskRunLookup((current) => ({
        ...current,
        [result.run.id]: lookupEntry,
      }))
      if (activeScheduledTaskId === task.id) {
        setActiveScheduledTaskRuns((current) => [result.run, ...current])
      }
      upsertScheduledWorkflowRun(task, result.run, appId, threadRootId)
      setActiveWorkflowThreadId(threadRootId)
      if (appId) {
        setOpenedAppIds((current) => (current.includes(appId) ? current : [...current, appId]))
      }
      await loadScheduledTasks()
      if (activeScheduledTaskId === task.id) {
        await loadScheduledTaskDetail(task.id)
      }
      return true
    } catch (error) {
      setScheduledTasksError(
        error instanceof Error ? error.message : 'Unable to run saved task.',
      )
      return false
    }
  }

  async function handleWorkflowRunIntent(input: {
    taskId?: string
    label?: string
    prompt: string
    promptEdits?: ScheduledTaskPromptEdit[]
  }) {
    if (input.taskId) {
      const task = scheduledTasks.find((item) => item.id === input.taskId)
      if (task) {
        void runScheduledTaskWithInputs(task, input.prompt, input.promptEdits)
      }
      return
    }

    void handleRun(input.prompt, 'workflow_manual', input.label ?? null, null)
  }

  async function handleContinueThread(input: {
    appId: string
    label: string
    prompt: string
    hiddenContext?: string | null
    hiddenImages?: CodexRunImageContext[] | null
    requestedSkillNames?: string[]
  }) {
    if (!aiReady) {
      openSetupPanel()
      return false
    }
    const threadRootId = activeWorkflowThreadId ?? undefined
    const activeThread =
      threadRootId ? workflowThreads.find((thread) => thread.id === threadRootId) : null

    console.info('Continuing task thread.', {
      threadRootId,
      activeThreadStatus: activeThread?.status ?? null,
      appId: input.appId,
      promptLength: input.prompt.trim().length,
      hiddenImageCount: input.hiddenImages?.length ?? 0,
    })

    if (threadRootId) {
      const stopped = await stopRunningWorkflowThreadBeforeFollowup(threadRootId)
      if (!stopped) {
        return false
      }
    }

    const runId = await handleRun(
      input.prompt,
      'chat',
      input.label,
      ensureAppAvailable(input.appId),
      threadRootId,
      null,
      null,
      null,
      null,
      null,
      input.hiddenContext ?? null,
      input.hiddenImages ?? null,
      activeThread?.outputDirectoryRelativePath ?? null,
      'legacy',
      false,
      undefined,
      undefined,
      input.requestedSkillNames,
    )
    return runId !== null
  }

  async function submitArtifactImageRefinement(
    input: WorkflowArtifactImageRefinementRequest,
    options: {
      taskStore: 'legacy' | 'talk'
      activateWorkflowThread: boolean
      surface: 'workflow' | 'talk'
    },
  ) {
    const trimmedPrompt = input.prompt.trim()
    if (!trimmedPrompt || !input.threadId) {
      return false
    }
    if (!hasOpenAiKey) {
      throw new Error('Add an OpenAI API key in Settings to edit images.')
    }
    if (!aiReady) {
      throw new Error('Connect an AI provider in Settings to edit images.')
    }

    const stopped =
      options.taskStore === 'talk'
        ? await stopRunningTalkThreadBeforeFollowup(input.threadId)
        : await stopRunningWorkflowThreadBeforeFollowup(input.threadId)
    if (!stopped) {
      return false
    }

    const nextAppId = ensureAppAvailable(withGraphicCapabilityAppId(input.appId))
    const codexPrompt = buildArtifactImageRefinementPrompt(input)
    const hiddenImages = buildArtifactImageRefinementHiddenImages(input)
    console.info('Starting artifact image refinement run.', {
      surface: options.surface,
      threadId: input.threadId,
      artifactPath: input.artifactPath,
      outputDirectoryRelativePath: input.outputDirectoryRelativePath ?? null,
      selectedWidth: input.selection.width,
      selectedHeight: input.selection.height,
      hiddenImageCount: hiddenImages.length,
    })
    const runId = await handleRun(
      codexPrompt,
      'chat',
      input.label || input.artifactTitle || 'Image refinement',
      nextAppId,
      input.threadId,
      null,
      null,
      null,
      trimmedPrompt,
      null,
      null,
      hiddenImages,
      input.outputDirectoryRelativePath ?? null,
      options.taskStore,
    )

    if (!runId) {
      return false
    }

    if (options.activateWorkflowThread) {
      setRightPanelMode('apps')
      setHomeTab('home')
      setActiveWorkflowThreadId(input.threadId)
    }
    return true
  }

  async function handleSubmitWorkflowImageRefinement(
    input: WorkflowArtifactImageRefinementRequest,
  ) {
    return submitArtifactImageRefinement(input, {
      taskStore: 'legacy',
      activateWorkflowThread: true,
      surface: 'workflow',
    })
  }

  async function handleSubmitTalkImageRefinement(
    input: WorkflowArtifactImageRefinementRequest,
  ) {
    return submitArtifactImageRefinement(input, {
      taskStore: 'talk',
      activateWorkflowThread: false,
      surface: 'talk',
    })
  }

  async function handleSaveScheduledTask() {
    if (!workspaceRoot) {
      return
    }

    setScheduleModalBusy(true)
    setScheduleModalError('')

    try {
      const outputFolderName = buildTaskOutputFolderName({
        outputFolderName: scheduleDraft.outputFolderName,
        label: scheduleDraft.name,
        prompt: scheduleDraft.prompt,
        id: scheduleDraft.id,
      })
      const outputDirectoryRelativePath =
        normalizeTaskOutputDirectoryRelativePath(
          scheduleDraft.outputDirectoryRelativePath,
        ) ||
        buildTaskOutputDirectoryRelativePath({
          outputFolderName,
        })
      const input = {
        ...scheduleDraft,
        outputFolderName,
        outputDirectoryRelativePath,
        workspaceRoot,
      }

      const savedTask = scheduleDraft.id
        ? await window.marble.updateSavedTask({
            ...input,
            id: scheduleDraft.id,
          })
        : await window.marble.createSavedTask(input)

      setScheduleModalOpen(false)
      setRightPanelMode('scheduled')
      setActiveScheduledTaskId(savedTask.id)
      await loadScheduledTasks()
      await loadScheduledTaskDetail(savedTask.id)
    } catch (error) {
      setScheduleModalError(
        error instanceof Error ? error.message : 'Unable to save task.',
      )
    } finally {
      setScheduleModalBusy(false)
    }
  }

  function removeScheduledTaskFromState(taskId: string) {
    setScheduledTasks((current) => current.filter((item) => item.id !== taskId))
    setActiveScheduledRunIds((currentIds) =>
      currentIds.filter((runId) => taskRunLookup[runId]?.taskId !== taskId),
    )
    setTaskRunLookup((current) => {
      const next = { ...current }
      for (const [runId, entry] of Object.entries(next)) {
        if (entry.taskId === taskId) {
          delete next[runId]
        }
      }
      return next
    })
    if (activeScheduledTaskId === taskId) {
      setActiveScheduledTaskId(null)
      setActiveScheduledTaskRuns([])
    }
  }

  async function deleteSavedTaskAndRemoveFromState(task: ScheduledTask) {
    await window.marble.deleteSavedTask(task.id)
    removeScheduledTaskFromState(task.id)
  }

  async function handleDeleteScheduledTask(
    task: ScheduledTask,
    options: { label?: string } = {},
  ) {
    const taskLabel = options.label ?? 'saved task'
    const confirmed = window.confirm(`Delete ${taskLabel} "${task.name}"?`)
    if (!confirmed) {
      return false
    }

    try {
      await deleteSavedTaskAndRemoveFromState(task)
      return true
    } catch (error) {
      setScheduledTasksError(
        error instanceof Error ? error.message : `Unable to delete ${taskLabel}.`,
      )
      return false
    }
  }

  async function handleDeleteTalkSavedTask(savedTask: { id: string }) {
    const savedTaskToDelete = scheduledTasks.find(
      (task) => task.id === savedTask.id && task.source === 'talk-save-task',
    )
    if (!savedTaskToDelete) {
      throw new Error('Unable to find shortcut to delete.')
    }

    try {
      await deleteSavedTaskAndRemoveFromState(savedTaskToDelete)
    } catch (error) {
      throw new Error(
        error instanceof Error ? error.message : 'Unable to delete shortcut.',
      )
    }
  }

  async function handleSaveScheduledTaskPrompt(task: ScheduledTask, prompt: string) {
    try {
      const trimmedPrompt = prompt.trim()
      if (!trimmedPrompt) {
        return
      }

      const savedTask = await window.marble.updateSavedTask({
        id: task.id,
        name: task.name,
        description: task.description,
        prompt: trimmedPrompt,
        outputFolderName: task.outputFolderName,
        outputDirectoryRelativePath: task.outputDirectoryRelativePath,
        connectors: task.connectors ?? [],
        workspaceRoot: task.workspaceRoot,
      })

      await loadScheduledTasks()
      await loadScheduledTaskDetail(savedTask.id)
    } catch (error) {
      setScheduledTasksError(
        error instanceof Error ? error.message : 'Unable to save prompt changes.',
      )
    }
  }

  function handleRunScheduledTask(
    task: ScheduledTask,
    promptOverride?: string,
    promptEdits?: ScheduledTaskPromptEdit[],
  ) {
    void handleWorkflowRunIntent({
      taskId: task.id,
      prompt: promptOverride ?? task.prompt,
      promptEdits,
    })
  }

  function renderScheduledTaskRun(run: ScheduledTaskRun) {
    const items = scheduledRunTranscriptCacheRef.current.getItems(run.id, run.events)
    if (items.length === 0) {
      return (
        <div className="space-y-2">
          <p className="text-[11px] leading-5 text-[#788390]">
            Waiting for streamed output.
          </p>
        </div>
      )
    }

    const runStatus: 'running' | 'completed' | 'failed' =
      run.status === 'running'
        ? 'running'
        : run.status === 'completed'
          ? 'completed'
          : 'failed'
    const lookupEntry = taskRunLookup[run.id]

    return (
      <RunEventStream
        appearance="classic"
        items={items}
        status={runStatus}
        workspaceRoot={workspaceRoot}
        workspaceFiles={workspace?.files ?? []}
        toolGroups={toolGroups}
        onOpenPath={handleOpenWorkspacePath}
        onSubmitImageRefinement={
          lookupEntry && hasOpenAiKey && aiReady
            ? (request) =>
                handleSubmitWorkflowImageRefinement({
                  ...request,
                  threadId: lookupEntry.threadRootId,
                  appId: lookupEntry.appId,
                  label: lookupEntry.workflowLabel ?? 'Image refinement',
                  outputDirectoryRelativePath:
                    lookupEntry.outputDirectoryRelativePath,
                })
            : undefined
        }
      />
    )
  }

  const shouldRenderTalkMode = chatSearchSurface === 'talk'
  const settingsLabel = aiReady ? 'Settings' : 'Settings - Connect AI'
  const apifySetupDialog = bootstrap && !whatsNewEntry && !chatGptReauthDialogOpen && !chatGptSignInSuccessOpen ? (
    <ApifySetupDialog
      hasKey={bootstrap.providerKeys.apify}
      onSetProviderKey={handleSetProviderKey}
    />
  ) : null

  const bootTalkTheme = bootstrap?.talkTheme ?? 'original'
  const bootThemeStyle = getTalkThemeStyle(bootTalkTheme)
  const chatSearchPanel = (
    <ChatSearchPanel
      open={chatSearchOpen}
      query={chatSearchQuery}
      entries={chatSearchEntries}
      inputRef={chatSearchInputRef}
      onQueryChange={setChatSearchQuery}
      onClose={closeChatSearch}
      onSelect={handleSelectChatSearchResult}
    />
  )

  /* ── Loading state ── */
  if (isBootstrapping) {
    return (
      <>
        <main
          className="relative flex h-screen items-center justify-center overflow-hidden text-[var(--talk-caption-text)]"
          style={bootThemeStyle}
        >
          <div className="relative z-10 flex flex-col items-center gap-3">
            <LoaderCircle className="size-6 animate-spin text-[var(--talk-accent)]" />
            <p className="text-sm text-[var(--talk-accent-muted)]">Booting MarbleOS...</p>
          </div>
        </main>
        {appUpdatePrompt}
        {whatsNewModal}
        {chatGptSignInSuccessModal}
      </>
    )
  }

  /* ── No workspace selected ── */
  if (!workspace) {
    return (
      <>
        <main className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,#323d44_0%,#3d464d_30%,#4a5048_60%,#564e3f_100%)] text-[#e4e8ed]">
          <div className="mx-auto w-full max-w-2xl px-6 text-center">
            <h1 className="text-3xl font-semibold tracking-tight text-[#e4e8ed]">
              MarbleOS
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[#8a95a2]">
              Open a folder so Marble can use your files as context, or start fresh
              with a Marble workspace that is ready for imported files.
            </p>

            {setupError || chatError ? (
              <p className="mx-auto mt-6 max-w-xl rounded-2xl bg-red-900/20 px-4 py-3 text-sm text-red-300">
                {setupError || chatError}
              </p>
            ) : null}

            <div className="mt-8 grid gap-3 md:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleOpenWorkspace('documents')}
                disabled={setupBusyAction !== null}
                className="rounded-[1.75rem] border border-white/10 bg-white/5 p-5 text-left transition hover:bg-white/8 disabled:opacity-50"
              >
                <FolderOpen className="size-5 text-[#7aacca]" />
                <p className="mt-4 text-lg font-medium text-[#eef3f7]">Open...</p>
                <p className="mt-2 text-sm leading-6 text-[#8ea0ae]">
                  Use an existing folder that already has the files behind this work.
                </p>
              </button>
              <button
                type="button"
                onClick={() => void handleCreateFreshWorkspace()}
                disabled={setupBusyAction !== null}
                className="rounded-[1.75rem] border border-[#7aacca]/20 bg-[rgba(59,107,138,0.14)] p-5 text-left transition hover:bg-[rgba(59,107,138,0.2)] disabled:opacity-50"
              >
                {setupBusyAction === 'create-workspace' ? (
                  <LoaderCircle className="size-5 animate-spin text-[#7aacca]" />
                ) : (
                  <Sparkles className="size-5 text-[#7aacca]" />
                )}
                <p className="mt-4 text-lg font-medium text-[#eef3f7]">Start fresh</p>
                <p className="mt-2 text-sm leading-6 text-[#8ea0ae]">
                  Marble creates a workspace folder in its app storage so
                  you can start importing files right away.
                </p>
              </button>
            </div>
          </div>
        </main>
        {appUpdatePrompt}
        {whatsNewModal}
        {chatGptSignInSuccessModal}
      </>
    )
  }

  if (shouldRenderTalkMode && bootstrap) {
    return (
      <>
        {chatSearchPanel}
        <TalkMode
          key={workspaceRoot ?? 'no-workspace'}
          memoryContext={marbleMemoryContext}
          memoryText={activeMarbleMemoryText}
          aiConnection={bootstrap?.aiConnection ?? null}
          aiReady={aiReady}
          providerKeys={bootstrap.providerKeys}
          onSetProviderKey={handleSetProviderKey}
          codexAuthStatus={codexAuthStatus}
          onSignOutChatGpt={handleSignOutChatGpt}
          connectedApifyActors={bootstrap.connectedApifyActors}
          mcpServers={mcpServers}
          mcpServerStatuses={mcpServerStatuses}
          mcpServersLoaded={mcpServersLoaded}
          mcpServerStatusesLoaded={mcpServerStatusesLoaded}
          mcpLoading={mcpLoading}
          mcpBusyAction={mcpBusyAction}
          mcpError={mcpError}
          mcpOauthLoginSetup={mcpOauthLoginSetup}
          selectedAiProvider={selectedAiProvider}
          openAiApiKeyInput={openAiApiKeyInput}
          claudeApiKeyInput={claudeApiKeyInput}
          claudeModelInput={claudeModelInput}
          setupBusyAction={setupBusyAction}
          setupError={setupError}
          persistenceError={talkPersistenceError}
          appVersion={bootstrap.appVersion}
          initialTalkSurface={bootstrap.talkSurface}
          talkTheme={bootstrap.talkTheme}
          appearanceMode={bootstrap.appearanceMode}
          talkShowIntroMessage={bootstrap.talkShowIntroMessage}
          talkShowSuggestionPills={bootstrap.talkShowSuggestionPills}
          talkShowHoldingWidget={bootstrap.talkShowHoldingWidget}
          talkShowMarbleOutputFiles={bootstrap.talkShowMarbleOutputFiles}
          reasoningEffort={bootstrap.reasoningEffort}
          chatGptModel={bootstrap.chatGptModel}
          chatGptModels={bootstrap.chatGptModels}
          onRefreshChatGptModels={handleRefreshChatGptModels}
          onAppendTranscriptToMemory={appendTalkTranscriptToMarbleMemory}
          onConnectApifyStoreActor={handleConnectApifyStoreActor}
          onDisconnectApifyStoreActor={handleDisconnectApifyStoreActor}
          onRefreshMcpServers={loadMcpServers}
          onAddCustomMcpServer={handleAddCustomMcpServer}
          onLoginMcpServer={handleLoginMcpServer}
          onCancelMcpServerLogin={handleCancelMcpServerLogin}
          onRemoveMcpServer={handleRemoveMcpServer}
          onSetSelectedAiProvider={setSelectedAiProvider}
          onSetOpenAiApiKeyInput={setOpenAiApiKeyInput}
          onSetClaudeApiKeyInput={setClaudeApiKeyInput}
          onSetClaudeModelInput={setClaudeModelInput}
          onSaveAiConnection={handleSaveAiConnection}
          onPrepareAiConnectionSettings={resetAiConnectionDraftToSaved}
          onResetAiConnectionDraft={resetAiConnectionDraftToSaved}
          onSetTalkTheme={(theme) => void handleSetTalkTheme(theme)}
          onSetAppearanceMode={(mode) => void handleSetAppearanceMode(mode)}
          onSetTalkSurface={(surface) => void handleSetTalkSurface(surface)}
          onSetTalkShowIntroMessage={(show) =>
            void handleSetTalkShowIntroMessage(show)
          }
          onSetTalkShowSuggestionPills={(show) =>
            void handleSetTalkShowSuggestionPills(show)
          }
          onSetTalkShowHoldingWidget={(show) =>
            void handleSetTalkShowHoldingWidget(show)
          }
          onSetTalkShowMarbleOutputFiles={(show) =>
            void handleSetTalkShowMarbleOutputFiles(show)
          }
          onSetReasoningEffort={handleSetReasoningEffort}
          onSetChatGptModel={handleSetChatGptModel}
          appUpdateReadyInSettings={showAppUpdateHeaderButton}
          appUpdateVersion={appUpdateStatus.version}
          appUpdateDescription={appUpdateSettingsDescription}
          appUpdateInstallBusy={appUpdateInstallBusy}
          onInstallAppUpdate={() => void handleInstallAppUpdate()}
          onCreateWorkspace={handleCreateFreshWorkspace}
          onOpenWorkspace={() =>
            handleOpenWorkspace('documents', { throwOpenFailure: true })
          }
          onSelectWorkspace={handleSelectWorkspaceFromTalkSettings}
          onRenameWorkspace={renameWorkspaceItem}
          onImportWorkspaceFiles={(targetFolderPath) => {
            void handleImportFilesIntoWorkspace(targetFolderPath ?? null)
          }}
          onCreateMarkdownFile={handleCreateMarkdownFileInWorkspace}
          onDeleteWorkspaceFile={(relativePath, onDeleted) => {
            requestDeleteWorkspaceFile(relativePath, onDeleted)
          }}
          onRenameWorkspaceFile={renameWorkspaceFileImmediately}
          onDropExternalFiles={handleDropFilesIntoWorkspace}
          workspaceRoot={workspaceRoot}
          workspaceTitle={workspaceLabel ?? 'Talk to Marble'}
          workspaceFiles={workspace?.files ?? []}
          workflowThreads={talkWorkflowThreads}
          orbItems={orbItems}
          mcpToolGroups={visibleTalkToolGroups}
          boards={talkBoards}
          activeBoardId={activeTalkBoardId}
          onCreateBoard={createPersistedTalkBoard}
          onSetActiveBoard={setPersistedActiveTalkBoard}
          taskCards={talkTaskCards}
          onTaskCardsChange={setTalkTaskCards}
          taskCardGroups={talkTaskCardGroups}
          onTaskCardGroupsChange={setTalkTaskCardGroups}
          onCreateTaskCard={createPersistedTalkTaskCard}
          onCreateCustomWidgetTask={createPersistedTalkCustomWidgetTask}
          onUpdateTaskCardMetadata={updatePersistedTalkTaskCardMetadata}
          onUpdateTaskCardLayout={updatePersistedTalkTaskCardLayout}
          onUpdateTaskCardActivity={updatePersistedTalkTaskCardActivity}
          onDeleteTaskCard={deletePersistedTalkTaskCard}
          onUpsertTaskCardGroup={upsertPersistedTalkTaskCardGroup}
          onDeleteTaskCardGroup={deletePersistedTalkTaskCardGroup}
          onGenerateTaskCardGroupLabel={async (cards) => {
            const result = await window.marble.generateTalkTaskGroupLabel({ cards })
            return result.label
          }}
          onClose={() => void handleSetExperienceMode('classic')}
          savedTasksEnabled
          savedTasks={talkSavedTasks}
          savedTasksLoading={scheduledTasksLoading}
          openSavedTaskId={openTalkSavedTaskId}
          onOpenSavedTaskHandled={(taskId) => {
            setOpenTalkSavedTaskId((current) => (current === taskId ? null : current))
          }}
          openTaskCardId={pendingOpenTalkCardId}
          onOpenTaskCardHandled={(cardId) => {
            setPendingOpenTalkCardId((current) => (current === cardId ? null : current))
          }}
          chatSearchScrollTarget={pendingChatSearchScrollTarget}
          onChatSearchScrollHandled={(target) => {
            setPendingChatSearchScrollTarget((current) =>
              current?.threadId === target.threadId && current.turnId === target.turnId
                ? null
                : current,
            )
          }}
          onPrepareSavedTask={async (input) => {
            if (!workspaceRoot) {
              throw new Error('Open a workspace before saving a task.')
            }

            const generatedTask = await window.marble.generateTalkSavedTask(input)
            const simpleView = await window.marble.generateWorkflowSimpleView({
              prompt: generatedTask.prompt,
              services: [],
              memoryContext: marbleMemoryContext,
            })
            return {
              title: generatedTask.title,
              description: generatedTask.description,
              prompt: generatedTask.prompt,
              simpleView: {
                summary: simpleView.summary,
                slots: simpleView.slots,
              },
            }
          }}
          onSaveTask={async (task) => {
            if (!workspaceRoot) {
              throw new Error('Open a workspace before saving a task.')
            }

            const outputFolderName = buildTaskOutputFolderName({
              label: task.title,
              prompt: task.prompt,
            })
            const savedTask = await window.marble.createSavedTask({
              name: task.title,
              description: task.description ?? '',
              prompt: task.prompt,
              source: 'talk-save-task',
              simpleView: task.simpleView,
              outputFolderName,
              outputDirectoryRelativePath: buildTaskOutputDirectoryRelativePath({
                outputFolderName,
              }),
              connectors: [],
              workspaceRoot,
            })


            await loadScheduledTasks()
            return {
              id: savedTask.id,
              title: savedTask.name,
              description: savedTask.description,
              prompt: savedTask.prompt,
              simpleView: savedTask.simpleView,
            }
          }}
          onDeleteSavedTask={handleDeleteTalkSavedTask}
          onRunTask={async (
            task,
            discussion,
            isDirect,
            instructionSkills,
            selectedTools,
          ) => {
            const attachmentContext = await buildTalkCurrentTurnImageRunContext(
              task.displayAttachments,
            )
            const plannedToolsHiddenContext = buildTalkPlannedToolsHiddenContext(
              task.tools,
            )
            const taskFiles = mergeTalkAttachedFiles(
              task.attachedFiles,
              task.taskContext?.files ?? [],
            )
            const plannedToolIds = task.tools.map((tool) => tool.id)
            const plannedAppId = resolveCombinedAppId(plannedToolIds)

            console.info('Starting Talk task run with planned tools.', {
              label: task.label,
              plannedToolIds,
              hasPlannedToolsHiddenContext: Boolean(plannedToolsHiddenContext),
              hallwayDiscussionId: discussion?.discussionId ?? null,
              hallwayDiscussionTurnCount: discussion?.turnCount ?? 0,
            })

            return handleRun(
              task.prompt,
              'workflow_manual',
              task.label,
              plannedAppId,
              undefined,
              null,
              null,
              null,
              null,
              null,
              joinHiddenContexts(
                buildTalkAttachedFileHiddenContext(taskFiles),
                plannedToolsHiddenContext,
                attachmentContext.hiddenContext,
                task.taskContext
                  ? buildTalkTaskDiscussionHiddenContext(task.taskContext)
                  : null,
              ),
              attachmentContext.hiddenImages,
              null,
              'talk',
              isDirect,
              task.taskContext,
              task.displayAttachments,
              task.requestedSkillNames,
              instructionSkills,
              selectedTools?.map((tool) => tool.id),
            )
          }}
          onSendCardFollowUp={async ({
            threadRootId,
            label,
            prompt,
            selectedTools,
            attachedFiles,
            currentTurnImageAttachments,
            requestedSkillNames,
            instructionSkills,
          }) => {
            const cardThread = talkWorkflowThreads.find(
              (thread) => thread.id === threadRootId,
            )
            const followUpAppId = resolveCombinedAppId([
              ...getThreadAppIdParts(cardThread?.appId),
              ...selectedTools.map((tool) => tool.id),
            ])
            if (cardThread?.status === 'running') {
              const interrupted = await stopRunningTalkThreadBeforeFollowup(threadRootId)
              if (!interrupted) {
                return false
              }
            }

            const attachmentContext = await buildTalkCurrentTurnImageRunContext(
              currentTurnImageAttachments,
            )
            const customWidgetTaskContext = cardThread
              ? getCustomWidgetTaskContextForFirstFollowUp(cardThread.turns)
              : null
            const runId = await handleRun(
              prompt,
              'chat',
              label,
              followUpAppId,
              threadRootId,
              null,
              null,
              null,
              null,
              null,
              joinHiddenContexts(
                buildTalkAttachedFileHiddenContext(attachedFiles ?? []),
                attachmentContext.hiddenContext,
                buildTalkPlannedToolsHiddenContext(selectedTools),
                customWidgetTaskContext
                  ? buildTalkTaskDiscussionHiddenContext(customWidgetTaskContext)
                  : null,
              ),
              attachmentContext.hiddenImages,
              cardThread?.outputDirectoryRelativePath ?? null,
              'talk',
              false,
              undefined,
              currentTurnImageAttachments,
              requestedSkillNames,
              instructionSkills,
              selectedTools.map((tool) => tool.id),
            )
            return runId !== null
          }}
          onSubmitImageRefinement={handleSubmitTalkImageRefinement}
          onStopCardRun={handleStopTalkThread}
        />
        {appUpdatePrompt}
        {whatsNewModal}
        {chatGptReauthDialog}
        {chatGptSignInSuccessModal}
        {deleteWorkspaceFileModal}
        {apifySetupDialog}
      </>
    )
  }

  const sidebarThreads = workflowThreads.map((thread) => {
    return {
      thread,
      itemId: resolveThreadAppItemId(thread.appId, availableToolGroupsById),
      groups: resolveThreadAppGroups(thread.appId, availableToolGroupsById),
    }
  })

  /* ── Workspace active ── */
  return (
    <>
      {chatSearchPanel}
      <main className="marble-app-background flex h-screen flex-col overflow-hidden text-[#e4e8ed]">
        {/* Drag bar: replaces the native title bar so the window can be moved by dragging here */}
        {viewerIsExpanded ? null : <div className="drag-region h-12 w-full shrink-0" />}
        <div className={`flex w-full flex-1 flex-col overflow-hidden ${viewerIsExpanded ? '' : 'mx-auto max-w-[1480px] px-6 pb-5'}`}>


        {classicTaskStorageError && !viewerIsExpanded ? (
          <p className="mb-3 shrink-0 rounded-lg bg-red-900/20 px-4 py-2.5 text-sm text-red-300">
            {classicTaskStorageError}
          </p>
        ) : null}

        {chatError && !viewerIsExpanded ? (
          <p className="mb-3 shrink-0 rounded-lg bg-red-900/20 px-4 py-2.5 text-sm text-red-300">
            {chatError}
          </p>
        ) : null}

        {/* Main two-panel grid */}
        <div className={`grid min-h-0 flex-1 ${
          viewerIsExpanded
            ? 'grid-cols-[minmax(0,1fr)] gap-0'
            : sidebarCollapsed
              ? 'gap-4 lg:grid-cols-[64px_minmax(0,1fr)]'
              : 'gap-4 lg:grid-cols-[240px_minmax(0,1fr)]'
        }`}>
          {viewerIsExpanded ? null : (
            <aside
              className={`relative z-40 flex min-h-0 flex-col overflow-visible rounded-2xl bg-[rgba(34,39,46,0.9)] backdrop-blur-md ${
              sidebarCollapsed ? 'px-2 py-2' : ''
            }`}
            >
              <div className={`shrink-0 border-b border-white/8 ${
                sidebarCollapsed ? 'px-0 pb-2' : 'px-3 pb-3 pt-3'
              }`}>
                <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'gap-2'}`}>
                  {sidebarCollapsed ? (
                    <button
                      type="button"
                      onClick={() => setSidebarCollapsed(false)}
                      aria-label="Expand sidebar"
                      title="Expand sidebar"
                      className="grid size-10 place-items-center rounded-xl text-[#9aa6b2] transition hover:bg-white/8 hover:text-white"
                    >
                      <PanelRight className="size-4 -scale-x-100" />
                    </button>
                  ) : (
                    <>
                      <div ref={workspacePickerRef} className="relative min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={handleToggleWorkspacePicker}
                          title={workspaceLabel ?? undefined}
                          aria-label={workspaceLabel ? `Change workspace: ${workspaceLabel}` : 'Change workspace'}
                          aria-expanded={workspacePickerOpen}
                          className="group inline-flex w-full min-w-0 items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-left text-xs text-[#9faab6] hover:text-[#d7e1ea]"
                        >
                          <FolderOpen className="size-3.5 shrink-0" />
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {workspaceLabel ?? 'Change Workspace'}
                          </span>
                          <ChevronDown className="size-3 shrink-0 text-[#788390] group-hover:text-[#b8c3ce]" />
                        </button>

                        {workspacePickerOpen ? (
                          <div className="absolute left-0 top-[calc(100%+8px)] z-50 w-[216px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-white/10 bg-[rgba(34,39,46,0.9)] shadow-2xl shadow-black/35 backdrop-blur-md">
                            <div className="p-1.5">
                              <button
                                type="button"
                                onClick={handleStartNewWorkspaceFromPicker}
                                disabled={
                                  workspacePickerSelectingRoot !== null ||
                                  workspacePickerActionRoot !== null
                                }
                                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[12px] text-[#dce5ed] transition hover:bg-white/8 disabled:opacity-60"
                              >
                                <Plus className="size-4 shrink-0 text-[#8fc7e6]" />
                                <span className="min-w-0 flex-1 truncate font-medium">
                                  New workspace
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleOpenWorkspaceFromPicker()}
                                disabled={
                                  workspacePickerSelectingRoot !== null ||
                                  workspacePickerActionRoot !== null
                                }
                                className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[12px] text-[#dce5ed] transition hover:bg-white/8 disabled:opacity-60"
                              >
                                <FolderOpen className="size-4 shrink-0 text-[#8fc7e6]" />
                                <span className="min-w-0 flex-1 truncate font-medium">
                                  Open folder
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setWorkspacePickerOpen(false)
                                  openSetupPanel()
                                }}
                                disabled={
                                  workspacePickerSelectingRoot !== null ||
                                  workspacePickerActionRoot !== null
                                }
                                className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[12px] text-[#dce5ed] transition hover:bg-white/8 disabled:opacity-60"
                              >
                                <Pencil className="size-4 shrink-0 text-[#8fc7e6]" />
                                <span className="min-w-0 flex-1 truncate font-medium">
                                  Update Marble's memory
                                </span>
                              </button>
                            </div>

                            <div className="h-px bg-white/8" />

                            <div className="max-h-[360px] overflow-y-auto p-1.5">
                              {workspacePickerLoading ? (
                                <div className="flex items-center gap-2 px-3 py-3 text-[12px] text-[#9faab6]">
                                  <LoaderCircle className="size-3.5 animate-spin" />
                                  <span>Loading workspaces...</span>
                                </div>
                              ) : null}

                              {!workspacePickerLoading && workspacePickerError ? (
                                <div className="px-3 py-3 text-[12px] leading-5 text-red-300">
                                  {workspacePickerError}
                                </div>
                              ) : null}

                              {!workspacePickerLoading &&
                              !workspacePickerError &&
                              workspacePickerItems.length === 0 ? (
                                <div className="px-3 py-3 text-[12px] leading-5 text-[#9faab6]">
                                  No Marble workspaces yet.
                                </div>
                              ) : null}

                              {!workspacePickerLoading && !workspacePickerError
                                ? workspacePickerItems.map((item) => {
                                    const isCurrentWorkspace = item.root === workspaceRoot
                                    const isSelecting =
                                      workspacePickerSelectingRoot === item.root
                                    const isActionBusy =
                                      workspacePickerActionRoot === item.root

                                    return (
                                      <WorkspacePickerRow
                                        key={item.root}
                                        item={item}
                                        current={isCurrentWorkspace}
                                        selecting={isSelecting}
                                        actionBusy={isActionBusy}
                                        disabled={
                                          workspacePickerSelectingRoot !== null ||
                                          workspacePickerActionRoot !== null
                                        }
                                        onSelect={() => {
                                          void handleSelectWorkspaceFromPicker(item.root)
                                        }}
                                        onRename={(displayName) =>
                                          handleRenameWorkspaceFromPicker(
                                            item,
                                            displayName,
                                          )
                                        }
                                      />
                                    )
                                  })
                                : null}
                            </div>
                          </div>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={openChatSearch}
                        aria-label="Search chats"
                        title="Search chats"
                        className="grid size-8 shrink-0 place-items-center rounded-xl text-[#8e9aa6] transition hover:bg-white/8 hover:text-[#d7e1ea]"
                      >
                        <Search className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSidebarCollapsed(true)}
                        aria-label="Collapse sidebar"
                        title="Collapse sidebar"
                        className="grid size-8 shrink-0 place-items-center rounded-xl text-[#8e9aa6] transition hover:text-[#d7e1ea]"
                      >
                        <PanelRight className="size-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className={`min-h-0 flex-1 overflow-y-auto ${
                sidebarCollapsed ? 'px-0 py-3' : 'px-3 py-3'
              }`}>
                <div className="space-y-1">
                {([
                  { id: 'home', label: 'Canvas' },
                  { id: 'browse', label: 'Browse' },
                  { id: 'saved', label: 'Saved' },
                ] as const).map((tab) => {
                  const isActive =
                    !activeAppId && rightPanelMode === 'apps' && homeTab === tab.id
                  const tabButton = (
                    <button
                      key={tab.id}
                      type="button"
                      title={sidebarCollapsed ? tab.label : undefined}
                      onClick={() => handleSelectHomeTab(tab.id)}
                      className={`flex w-full items-center rounded-xl text-left transition ${
                        isActive ? 'bg-white/10' : 'hover:bg-white/6'
                      } ${sidebarCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2'}`}
                    >
                      <img
                        src={NAV_TAB_ICONS[tab.id]}
                        alt=""
                        aria-hidden="true"
                        className={`size-5 object-contain transition-opacity ${
                          isActive ? 'opacity-100' : 'opacity-80'
                        }`}
                      />
                      {sidebarCollapsed ? null : (
                        <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-[#d0d6dd]">
                          {tab.label}
                        </span>
                      )}
                      {!sidebarCollapsed && tab.id === 'saved' && scheduledTasks.length > 0 ? (
                        <span className="shrink-0 text-[10px] text-[#5a6575]">
                          {scheduledTasks.length}
                        </span>
                      ) : null}
                    </button>
                  )
                  if (tab.id !== 'home') {
                    return tabButton
                  }

                  return [
                    tabButton,
                    <button
                      key="talk"
                      type="button"
                      title={sidebarCollapsed ? 'Talk beta' : undefined}
                      onClick={() => void handleSetExperienceMode('talk-beta')}
                      className={`flex w-full items-center rounded-xl text-left transition hover:bg-white/6 ${
                        sidebarCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2'
                      }`}
                    >
                      <MessageSquareText className="size-5 shrink-0 text-[#9aa6b2]" />
                      {sidebarCollapsed ? null : (
                        <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-[#d0d6dd]">
                          Talk beta
                        </span>
                      )}
                    </button>,
                  ]
                })}
                </div>
                {!sidebarCollapsed && sidebarThreads.length > 0 ? (
                  <div className="my-3 h-px bg-white/8" />
                ) : null}
                {!sidebarCollapsed ? (
              <div className="space-y-1">
                {sidebarThreads.map(({ thread, itemId, groups }) => {
                  const latestTurn = thread.turns[thread.turns.length - 1] ?? null
                  const scanningThread = scanningWorkflowThreadId === thread.id
                  const deletingThread =
                    deletingWorkflowThreadId === thread.id || scanningThread
                  const showCompletedDot =
                    latestTurn?.status === 'completed' &&
                    activeWorkflowThreadId !== thread.id &&
                    !seenCompletedTurnIds.has(latestTurn.id)

                  return (
                    <button
                      key={thread.id}
                      type="button"
                      disabled={deletingThread}
                      onClick={() => {
                        setRightPanelMode('apps')
                        setHomeTab('home')
                        setActiveAppId(itemId)
                        setActiveWorkflowThreadId(thread.id)
                        setViewerExpanded(false)
                        setSelectedPath(null)
                        setSelectedSecondaryPath(null)
                        if (latestTurn?.status === 'completed') {
                          setSeenCompletedTurnIds((prev) => {
                            if (prev.has(latestTurn.id)) return prev
                            const next = new Set(prev)
                            next.add(latestTurn.id)
                            return next
                          })
                        }
                      }}
                      onContextMenu={(event) => {
                        event.preventDefault()
                        if (deletingThread) {
                          return
                        }

                        void handleDeleteWorkflowThread(thread.id)
                      }}
                      title={
                        scanningThread
                          ? 'Choosing file defaults...'
                          : deletingThread
                            ? 'Deleting task...'
                            : 'Right-click to delete task'
                      }
                      className={`group/thread flex w-full items-center rounded-xl text-left transition disabled:opacity-50 ${
                        activeWorkflowThreadId === thread.id
                          ? 'bg-white/10 text-[#dce4eb]'
                          : 'text-[#95a1ae] hover:bg-white/6 hover:text-[#d0d6dd]'
                      } gap-2.5 px-3 py-3`}
                    >
                      {deletingThread ? (
                        <LoaderCircle className="size-3.5 shrink-0 animate-spin text-[#788390]" />
                      ) : thread.status === 'running' ? (
                        <LoaderCircle className="size-3.5 shrink-0 animate-spin text-[#7aacca]" />
                      ) : thread.status === 'failed' ? (
                        <X className="size-3.5 shrink-0 text-red-400" />
                      ) : showCompletedDot ? (
                        <span className="relative flex size-2.5 shrink-0">
                          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/60" />
                          <span className="relative inline-flex size-2.5 rounded-full bg-emerald-400" />
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                        {thread.label}
                      </span>
                      <span className="flex h-5 shrink-0 items-center">
                        {groups.length > 0 ? (
                          <span className="flex -space-x-1.5 group-hover/thread:hidden">
                            {groups.map((group) => (
                              <AppGroupIcon
                                key={group.id}
                                name={group.name}
                                iconUrl={group.iconUrl}
                                iconName={group.iconName}
                                className="size-5 rounded-md object-contain"
                              />
                            ))}
                          </span>
                        ) : null}
                        <span
                          role="button"
                          tabIndex={-1}
                          onClick={(event) => {
                            event.stopPropagation()
                            if (!deletingThread) {
                              void handleDeleteWorkflowThread(thread.id)
                            }
                          }}
                          className="hidden size-5 items-center justify-center rounded-md text-[#788390] hover:bg-white/10 hover:text-[#d0d6dd] group-hover/thread:flex"
                        >
                          <X className="size-3.5" />
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
                ) : null}
            </div>
              <div className={`shrink-0 border-t border-white/8 ${
                sidebarCollapsed ? 'space-y-1 px-0 pt-2' : 'space-y-1 px-3 pb-3 pt-3'
              }`}>
                {showAppUpdateHeaderButton ? (
                  <button
                    type="button"
                    title={sidebarCollapsed ? 'Update MarbleOS' : undefined}
                    onClick={() => void handleInstallAppUpdate()}
                    disabled={appUpdateInstallBusy}
                    className={`flex w-full items-center rounded-xl text-left text-[12px] font-medium text-[#f2d7a1] transition hover:bg-[#e1c07a]/20 disabled:cursor-not-allowed disabled:opacity-60 ${
                      sidebarCollapsed
                        ? 'justify-center px-0 py-2.5'
                        : 'gap-3 border border-[#e1c07a]/30 bg-[#e1c07a]/14 px-3 py-2.5'
                    }`}
                  >
                    {appUpdateInstallBusy ? (
                      <LoaderCircle className="size-4 shrink-0 animate-spin" />
                    ) : (
                      <Download className="size-4 shrink-0" />
                    )}
                    {sidebarCollapsed ? null : (
                      <span className="min-w-0 flex-1 truncate">Update MarbleOS</span>
                    )}
                  </button>
                ) : null}
                <button
                  type="button"
                  title={sidebarCollapsed ? settingsLabel : undefined}
                  aria-label={settingsLabel}
                  onClick={openSetupPanel}
                  className={`flex w-full items-center rounded-xl text-left text-[12px] font-medium text-[#d0d6dd] transition hover:bg-white/8 ${
                    sidebarCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2.5'
                  }`}
                >
                  <SettingsIcon className="size-4 shrink-0" />
                  {sidebarCollapsed ? null : <span className="min-w-0 flex-1 truncate">{settingsLabel}</span>}
                </button>
              </div>
          </aside>
          )}

          <RightPanel
            mode={rightPanelMode}
            homeTab={homeTab}
            onModeChange={handleRightPanelModeChange}
            workspaceFiles={workspace?.files ?? []}
            appsPanelProps={{
              aiReady,
              onConnectAi: openSetupPanel,
              workspaceRoot,
              memoryContext: marbleMemoryContext,
              onOpenWorkspacePath: handleOpenWorkspacePath,
              onDropExternalFiles: handleDropFilesIntoWorkspace,
              orbItems,
              workflowActionBusy: workflowInputDetectionBusy,
              taskRunsReady: classicTaskRunsReady,
              workflowThreads,
              activeWorkflowThreadId,
              chatSearchScrollTarget: pendingChatSearchScrollTarget,
              onChatSearchScrollHandled: (target) => {
                setPendingChatSearchScrollTarget((current) =>
                  current?.threadId === target.threadId && current.turnId === target.turnId
                    ? null
                    : current,
                )
              },
              onRunPrompt: ({
                appId,
                label,
                prompt: workflowPrompt,
                outputFolderName,
                hiddenContext,
                hiddenImages,
              }) => {
                void runWorkflowPromptFromApp({
                  appId,
                  label,
                  prompt: workflowPrompt,
                  outputFolderName,
                  hiddenContext,
                  hiddenImages,
                })
              },
              onContinueThread: handleContinueThread,
              onStopThread: (threadId) => handleStopWorkflowThread(threadId),
              onSubmitImageRefinement: hasOpenAiKey && aiReady
                ? handleSubmitWorkflowImageRefinement
                : undefined,
              onBackFromWorkflowThread: () => {
                setActiveWorkflowThreadId(null)
                setActiveAppId(null)
                setHomeTab('home')
                setRightPanelMode('apps')
              },
              onScheduleWorkflow: ({
                label,
                prompt: workflowPrompt,
                outputFolderName,
                connectors,
              }) => {
                const nextConnectors: ScheduledTaskConnector[] = connectors && connectors.length > 0
                  ? connectors
                  : activeOrbItem
                  ? orbGroups(activeOrbItem).map((g) => ({
                      id: g.id,
                      name: g.name,
                      iconUrl: g.iconUrl,
                      iconName: g.iconName,
                      color: g.color,
                    }))
                  : []
                setWorkflowInputDetectionBusy(true)
                openCreateScheduledTaskModal({
                  name: label,
                  prompt: workflowPrompt,
                  outputFolderName,
                  connectors: nextConnectors,
                })
                setWorkflowInputDetectionBusy(false)
              },
              onOpenMcpSettings: () => {
                setMcpPanelOpen(true)
                setMcpFormMode('connectors')
                setMcpError('')
              },
            }}
            browsePanelProps={{
              apifyConfigured: hasApifyKey,
              onSetupApify: openSetupPanel,
              catalog: browseCatalog,
              serverMap: mcpServerMap,
              installedCuratedAppIds: bootstrap?.installedCuratedAppIds ?? [],
              busyAction: mcpBusyAction,
              errorMessage: mcpError,
              onInstallItem: (item) => {
                void handleInstallBrowseItem(item)
              },
              onOpenInstalledApp: (item) => {
                void handleOpenInstalledBrowseItem(item)
              },
              onOpenConnections: () => {
                setMcpPanelOpen(true)
                setMcpFormMode('connectors')
                setMcpError('')
              },
              onOpenExternalUrl: (url) => {
                void window.marble.openExternalUrl(url)
              },
              onLoginServer: (name) => {
                void handleLoginMcpServer(name)
              },
            }}
            scheduledTasksPanelProps={{
              tasks: scheduledTasks,
              activeTask: activeScheduledTask,
              activeTaskRuns: activeScheduledTaskRuns,
              memoryContext: marbleMemoryContext,
              loading: scheduledTasksLoading,
              error: scheduledTasksError,
              onSelectTask: (taskId) => {
                setRightPanelMode('scheduled')
                setActiveScheduledTaskId(taskId)
              },
              onBack: () => {
                setActiveScheduledTaskId(null)
                setActiveScheduledTaskRuns([])
              },
              onEditTask: openEditScheduledTaskModal,
              onSaveTaskPrompt: (task, prompt) =>
                void handleSaveScheduledTaskPrompt(task, prompt),
              onDeleteTask: (task) => void handleDeleteScheduledTask(task),
              onRunNow: (task, promptOverride, promptEdits) =>
                void handleRunScheduledTask(task, promptOverride, promptEdits),
              renderRun: renderScheduledTaskRun,
            }}
            filesPanelProps={{
              workspace,
              workspaceRoot: workspaceRoot!,
              tree,
              selectedPath,
              selectedSecondaryPath,
              selectedFile,
              selectedSecondaryFile,
              fileError,
              secondaryFileError,
              viewerVisible,
              viewerIsExpanded,
              isSelectedSpreadsheet,
              isSelectedDelimitedSpreadsheet,
              isSelectedMarkdown,
              isSelectedSvg,
              isSelectedHtml,
              isSelectedPdf,
              isSelectedImage,
              isSelectedSecondarySpreadsheet,
              isSelectedSecondaryDelimitedSpreadsheet,
              isSelectedSecondaryMarkdown,
              isSelectedSecondarySvg,
              isSelectedSecondaryHtml,
              isSelectedSecondaryPdf,
              isSelectedSecondaryImage,
              spreadsheetSelection,
              fileSuggestions,
              fileSuggestionsLoading,
              fileSuggestionsError,
              fileConversation: activeFileConversation,
              viewerRef,
              onSelectPath: handleSelectPath,
              onRequestEscapePreview: handleRequestEscapePreview,
              onMergeFiles: handleMergeFiles,
              currentFolderPath: workspaceImportTargetFolderPath,
              onCurrentFolderPathChange: setWorkspaceImportTargetFolderPath,
              onDropExternalFiles: (paths, targetFolderPath) => {
                void handleDropFilesIntoWorkspace(paths, targetFolderPath)
              },
              onImportFiles: (targetFolderPath) => {
                void handleImportFilesIntoWorkspace(targetFolderPath ?? null)
              },
              onDeleteFile: (filePath) => {
                requestDeleteWorkspaceFile(filePath)
              },
              fileImportBusy: workspaceImportBusy,
              onClearSelection: clearFileSelection,
              onDoubleClickFile: handleFileDoubleClick,
              onToggleViewerExpanded: () => setViewerExpanded((v) => !v),
              onSpreadsheetSelectionChange: setSpreadsheetSelection,
              onSubmitFileAction: handleSubmitFileAction,
              onResetFileConversation: handleResetFileConversation,
            }}
          />
        </div>
              </div>

      {deleteWorkflowThreadDialog ? (
        <DeleteWorkflowThreadModal
          state={deleteWorkflowThreadDialog}
          busy={deletingWorkflowThreadId === deleteWorkflowThreadDialog.thread.id}
          onDismiss={() => {
            if (deletingWorkflowThreadId) {
              return
            }

            setDeleteWorkflowThreadDialog(null)
          }}
          onConfirm={() => {
            void confirmDeleteWorkflowThread(true)
          }}
          onToggleFile={toggleDeleteWorkflowThreadFile}
        />
      ) : null}

      {deleteWorkspaceFileModal}

      {scheduleModalOpen ? (
        <ModalLayer
          onDismiss={() => setScheduleModalOpen(false)}
          paddingClassName="px-6"
          labelledBy="schedule-modal-title"
          panelClassName="w-full max-w-[680px] overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] shadow-2xl"
        >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
              <div className="flex items-center gap-2.5">
                {scheduleDraft.connectors.length > 0 ? (
                  <div className="flex -space-x-1">
                    {scheduleDraft.connectors.map((c) => (
                      <AppGroupIcon
                        key={c.id}
                        name={c.name}
                        iconUrl={c.iconUrl}
                        iconName={c.iconName}
                        className="size-5 rounded-md object-contain"
                      />
                    ))}
                  </div>
                ) : (
                  <Sparkles className="size-4 text-[#7aacca]" />
                )}
                <h2 id="schedule-modal-title" className="text-sm font-medium text-[#e4e8ed]">
                  {scheduleDraft.id ? 'Edit task' : 'Save task'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="rounded-lg p-1.5 text-[#788390] transition hover:bg-white/8 hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            </div>

            {/* Body */}
            <div className="grid gap-4 px-5 py-5">
              {/* Name */}
              <label className="grid gap-2">
                <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#748492]">Name</span>
                <input
                  value={scheduleDraft.name}
                  onChange={(event) =>
                    setScheduleDraft((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-white/8 bg-[rgba(18,22,28,0.6)] px-3.5 py-2.5 text-[12px] text-[#d0d6dd] placeholder-[#5a6575] outline-none transition focus:border-[#7aacca]/40 focus:bg-[rgba(18,22,28,0.8)]"
                  placeholder="Task name"
                />
              </label>

              {/* Description */}
              <label className="grid gap-2">
                <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#748492]">
                  Description
                  <span className="ml-1.5 normal-case tracking-normal text-[#5a6575]">(optional)</span>
                </span>
                <input
                  value={scheduleDraft.description}
                  onChange={(event) =>
                    setScheduleDraft((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-white/8 bg-[rgba(18,22,28,0.6)] px-3.5 py-2.5 text-[12px] text-[#d0d6dd] placeholder-[#5a6575] outline-none transition focus:border-[#7aacca]/40 focus:bg-[rgba(18,22,28,0.8)]"
                  placeholder="Short description"
                />
              </label>

              {/* Prompt */}
              <label className="grid gap-2">
                <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#748492]">
                  Prompt
                </span>
                <textarea
                  rows={4}
                  value={scheduleDraft.prompt}
                  onChange={(event) => handleScheduleDraftPromptChange(event.target.value)}
                  spellCheck
                  className="w-full resize-none rounded-xl border border-white/8 bg-[rgba(18,22,28,0.6)] px-3.5 py-3 text-[12px] leading-relaxed text-[#d0d6dd] placeholder-[#5a6575] outline-none transition focus:border-[#7aacca]/40 focus:bg-[rgba(18,22,28,0.8)]"
                  placeholder="Describe what this task should do..."
                />
              </label>

              {scheduleModalError ? (
                <p className="rounded-lg bg-red-900/20 px-3 py-2 text-[12px] text-red-300">
                  {scheduleModalError}
                </p>
              ) : null}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-white/8 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="rounded-xl border border-white/8 bg-white/5 px-4 py-2 text-[12px] font-medium text-[#d0d6dd] transition hover:bg-white/8"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveScheduledTask()}
                disabled={!scheduleDraft.name.trim() || !scheduleDraft.prompt.trim() || scheduleModalBusy}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2f4554] px-5 py-2 text-[12px] font-medium text-[#dce9f2] transition hover:bg-[#3a5568] disabled:opacity-40"
              >
                {scheduleModalBusy ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : null}
                {scheduleDraft.id ? 'Save changes' : 'Save task'}
              </button>
            </div>
        </ModalLayer>
      ) : null}

      {setupPanelOpen ? (
        <ModalLayer
          onDismiss={requestCloseSetupPanel}
          labelledBy="setup-panel-title"
          panelClassName="flex w-full max-w-[880px] max-h-[calc(100vh-4rem)] flex-col overflow-hidden rounded-[28px] border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] shadow-2xl"
        >
            <div className="flex shrink-0 items-start justify-between border-b border-white/8 px-6 py-5">
              <div>
                <p className="text-[11px] uppercase tracking-[0.24em] text-[#6f8190]">
                  MarbleOS
                </p>
                <h2 id="setup-panel-title" className="mt-1 text-xl font-semibold text-[#e4e8ed]">
                  Settings
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[#8f9daa]">
                  Manage runtime settings and how Marble connects to AI.
                  {bootstrap?.appVersion ? (
                    <span className="ml-2 text-xs text-[#5f6e7a]">v{bootstrap.appVersion}</span>
                  ) : null}
                </p>
              </div>
              <button
                type="button"
                onClick={requestCloseSetupPanel}
                className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-[#9fb0bd] transition hover:bg-white/8 hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <section className="rounded-2xl border border-white/6 bg-[rgba(16,20,25,0.65)] p-5 lg:col-span-2">
                <h3 className="text-sm font-medium text-[#d0d6dd]">AI connection</h3>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                  {AI_PROVIDER_OPTIONS.map(({ id, label, description }) => {
                    const Icon = id === 'marble' ? LogIn : KeyRound
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={selectedAiProvider === id}
                        disabled={setupBusyAction !== null}
                        onClick={() => {
                          setSelectedAiProvider(id)
                          setSetupError('')
                        }}
                        className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                          selectedAiProvider === id
                            ? 'border-[#6fa3c2] bg-[rgba(59,107,138,0.16)]'
                            : 'border-white/8 bg-white/5 hover:bg-white/8'
                        }`}
                      >
                        <Icon className="mt-0.5 size-4 shrink-0 text-[#7aacca]" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#eef3f7]">{label}</p>
                          <p className="mt-1 text-xs leading-5 text-[#8ea0ae]">{description}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>
                {selectedAiProvider === 'marble' ? (
                  <>
                    <ChatGptAccounts
                      codexAuthStatus={codexAuthStatus}
                      onSignOutChatGpt={handleSignOutChatGpt}
                      onSaveAiConnection={handleSaveAiConnection}
                      busy={setupBusyAction !== null}
                    />
                    {bootstrap?.aiConnection.providerId === 'marble' && bootstrap.aiConnection.configured ? (
                      <ChatGptModelToggle
                        value={bootstrap.chatGptModel}
                        models={bootstrap.chatGptModels}
                        onRefresh={handleRefreshChatGptModels}
                        disabled={setupBusyAction !== null}
                        onChange={handleSetChatGptModel}
                      />
                    ) : null}
                  </>
                ) : bootstrap ? (
                  <AiConnectionFields
                    selectedAiProvider={selectedAiProvider}
                    openAiApiKeyInput={openAiApiKeyInput}
                    claudeApiKeyInput={claudeApiKeyInput}
                    claudeModelInput={claudeModelInput}
                    onSetOpenAiApiKeyInput={setOpenAiApiKeyInput}
                    onSetClaudeApiKeyInput={setClaudeApiKeyInput}
                    onSetClaudeModelInput={setClaudeModelInput}
                    providerKeys={bootstrap.providerKeys}
                  />
                ) : null}
                {setupError ? (
                  <div role="alert" className="mt-4 rounded-xl bg-red-900/20 px-3 py-2.5 text-sm text-red-300">
                    {setupError}
                  </div>
                ) : null}
                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleSaveAiConnection()}
                    disabled={setupBusyAction !== null}
                    className="inline-flex items-center gap-2 rounded-full bg-[#3b6b8a] px-4 py-2 text-xs font-medium text-[#eaf0f6] transition hover:bg-[#4a7d9e] disabled:opacity-40"
                  >
                    {setupBusyAction === 'connect' ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : selectedAiProvider === 'marble' ? (
                      <LogIn className="size-3.5" />
                    ) : (
                      <KeyRound className="size-3.5" />
                    )}
                    {selectedAiProvider === 'marble' ? 'Continue with ChatGPT' : 'Save connection'}
                  </button>
                </div>
              </section>
              {bootstrap ? (
                <div className="lg:col-span-2">
                  <ProviderKeySettings
                    providerKeys={bootstrap.providerKeys}
                    onSetProviderKey={handleSetProviderKey}
                  />
                </div>
              ) : null}
              <section className="rounded-2xl border border-white/6 bg-[rgba(16,20,25,0.65)] p-5 lg:col-span-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-[#7aacca]" />
                  <p className="text-sm font-medium text-[#d0d6dd]">
                    {workspaceRoot
                      ? 'What Marble should know for this workspace'
                      : 'What Marble should know'}
                  </p>
                </div>
                <p className="mt-2 max-w-3xl text-xs leading-5 text-[#7e8d99]">
                  {workspaceRoot
                    ? 'Tell Marble what matters in this folder. This memory stays tied to the current workspace.'
                    : "Tell Marble a bit about you and your work. We'll remember this until you open a workspace-specific memory."}
                </p>
                <textarea
                  value={marbleMemoryDraft}
                  onChange={(event) => {
                    setMarbleMemoryDraft(event.target.value)
                    setMarbleMemorySaveError('')
                    setMarbleMemorySaveSuccess('')
                  }}
                  rows={4}
                  placeholder={
                    workspaceRoot
                      ? "Share what you're working on in this folder, its goals, or anything Marble should keep in mind here."
                      : "Share what you're working on, your goals, or anything you'd like Marble to keep in mind."
                  }
                  className="mt-4 w-full resize-none rounded-2xl border border-white/8 bg-[rgba(18,22,28,0.72)] px-4 py-3 text-sm leading-6 text-[#e4e8ed] outline-none transition placeholder:text-[#60707d] focus:border-[#79a8c6] focus:ring-1 focus:ring-[#79a8c6]"
                />
                <p className="mt-2 text-[11px] leading-5 text-[#7e8d99]">
                  Saving updates {activeMarbleMemoryScope} memory.
                </p>
                {marbleMemorySaveError ? (
                  <div className="mt-3 rounded-xl bg-red-900/20 px-3 py-2.5 text-sm text-red-300">
                    {marbleMemorySaveError}
                  </div>
                ) : null}
                {marbleMemorySaveSuccess ? (
                  <div className="mt-3 rounded-xl bg-emerald-900/20 px-3 py-2.5 text-sm text-emerald-300">
                    {marbleMemorySaveSuccess}
                  </div>
                ) : null}
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      void handleSaveMarbleMemory()
                    }}
                    disabled={marbleMemorySaveBusy || setupBusyAction !== null || !hasUnsavedMarbleMemoryChanges}
                    className="inline-flex items-center gap-2 rounded-full bg-[#3b6b8a] px-4 py-2 text-xs font-medium text-[#eaf0f6] transition hover:bg-[#4a7d9e] disabled:opacity-40"
                  >
                    {marbleMemorySaveBusy ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="size-3.5" />
                    )}
                    Save memory
                  </button>
                </div>
              </section>

              <InstructionsSettings />

              <section className="rounded-2xl border border-white/6 bg-[rgba(16,20,25,0.65)] p-5">
                <div className="flex items-center gap-2">
                  <Cpu className="size-4 text-[#7aacca]" />
                  <p className="text-sm font-medium text-[#d0d6dd]">Runtime</p>
                </div>
                <p className="mt-4 text-sm text-[#e4e8ed]">
                  {!bootstrap?.codexStatus.available
                    ? 'Missing'
                    : !isCodexRuntimeReady(bootstrap.codexStatus)
                      ? 'Bundled runtime unavailable'
                      : 'Installed'}
                </p>
                <p className="mt-2 break-all font-mono text-[11px] leading-5 text-[#8ea0ae]">
                  {bootstrap?.codexStatus.version ||
                    bootstrap?.codexStatus.path ||
                    bootstrap?.codexStatus.bundledNodePath ||
                    'Bundled runtime unavailable'}
                </p>
                {bootstrap?.codexStatus.available &&
                bootstrap.codexStatus.source === 'bundled' &&
                !bootstrap.codexStatus.bundledNodeAvailable ? (
                  <p className="mt-2 text-xs leading-5 text-[#d7b57f]">
                    Marble could not find its bundled Node runtime.
                  </p>
                ) : null}
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      void handleResetThreadHistory()
                    }}
                    disabled={setupBusyAction !== null || !workspaceRoot}
                    className="inline-flex items-center gap-2 rounded-full border border-red-400/25 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-100 transition hover:bg-red-500/18 disabled:opacity-40"
                  >
                    {setupBusyAction === 'reset-history' ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <X className="size-3.5" />
                    )}
                    Reset thread history
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMcpPanelOpen(true)
                      setMcpFormMode('connectors')
                      setMcpError('')
                    }}
                    disabled={setupBusyAction !== null}
                    className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/6 px-4 py-2 text-xs font-medium text-[#dcebf4] transition hover:bg-white/10 disabled:opacity-40"
                  >
                    <TerminalSquare className="size-3.5" />
                    MCP
                  </button>
                </div>
              </section>

              <section className="rounded-2xl border border-white/6 bg-[rgba(16,20,25,0.65)] p-5">
                <div className="flex items-center gap-2">
                  <MessageSquareText className="size-4 text-[#7aacca]" />
                  <p className="text-sm font-medium text-[#d0d6dd]">Experience mode</p>
                </div>
                <p className="mt-4 text-sm text-[#e4e8ed]">
                  {bootstrap?.experienceMode === 'talk-beta'
                    ? 'Talk beta'
                    : 'Classic Marble'}
                </p>
                <p className="mt-2 text-xs leading-5 text-[#8ea0ae]">
                  Switch between the current canvas workspace and the experimental Talk experience.
                </p>
                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => {
                      void handleSetExperienceMode('talk-beta')
                    }}
                    disabled={
                      setupBusyAction !== null ||
                      bootstrap?.experienceMode === 'talk-beta'
                    }
                    className="inline-flex items-center gap-2 rounded-full border border-[#7aacca]/30 bg-[#7aacca]/10 px-4 py-2 text-xs font-medium text-[#dcebf4] transition hover:border-[#7aacca]/45 hover:bg-[#7aacca]/16 disabled:opacity-40"
                  >
                    <MessageSquareText className="size-3.5" />
                    Try Talk beta
                  </button>
                </div>
                {bootstrap ? (
                  <div className="mt-5 border-t border-white/8 pt-4">
                    <CodexReasoningEffortSelect
                      value={bootstrap.reasoningEffort}
                      disabled={setupBusyAction !== null}
                      onChange={handleSetReasoningEffort}
                    />
                  </div>
                ) : null}
              </section>

            </div>

          {setupCloseConfirmOpen ? (
            <ModalLayer
              onDismiss={() => setSetupCloseConfirmOpen(false)}
              zIndexClassName="z-[60]"
              labelledBy="setup-close-confirm-title"
              panelClassName="w-full max-w-[420px] rounded-[24px] border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] p-6 shadow-2xl"
            >
                <h3 id="setup-close-confirm-title" className="text-lg font-semibold text-[#e4e8ed]">
                  Close without saving?
                </h3>
                <p className="mt-3 text-sm leading-6 text-[#8f9daa]">
                  You have unsaved setup changes. Close anyway?
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSetupCloseConfirmOpen(false)}
                    className="rounded-full border border-white/10 px-4 py-2 text-xs font-medium text-[#d0d6dd] transition hover:bg-white/8"
                  >
                    Keep editing
                  </button>
                  <button
                    type="button"
                    onClick={discardSetupPanelChanges}
                    className="rounded-full bg-red-500/80 px-4 py-2 text-xs font-medium text-white transition hover:bg-red-500"
                  >
                    Close anyway
                  </button>
                </div>
            </ModalLayer>
          ) : null}
        </ModalLayer>
      ) : null}

      {toolSetupBlockedItem ? (
        <RunningWorkflowToolSetupModal
          itemTitle={toolSetupBlockedItem.title}
          onDismiss={() => setToolSetupBlockedItem(null)}
        />
      ) : null}

      {mcpPanelOpen ? (
        <ModalLayer
          onDismiss={() => setMcpPanelOpen(false)}
          labelledBy="mcp-panel-title"
          panelClassName="flex h-full max-h-[760px] w-full max-w-[1180px] flex-col overflow-hidden rounded-[28px] border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] shadow-2xl"
        >
            <div className="flex shrink-0 items-start justify-between border-b border-white/8 px-6 py-5">
              <div>
                <p className="text-[11px] uppercase tracking-[0.24em] text-[#6f8190]">
                  MarbleOS
                </p>
                <h2 id="mcp-panel-title" className="mt-1 text-xl font-semibold text-[#e4e8ed]">
                  Connections
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[#8f9daa]">
                  Manage the MCP servers available to MarbleOS. Add connectors
                  or define custom servers to extend what Marble can do.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMcpPanelOpen(false)}
                className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-[#9fb0bd] transition hover:bg-white/8 hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="grid min-h-0 flex-1 gap-5 overflow-hidden p-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(360px,0.75fr)]">
              <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/6 bg-[rgba(16,20,25,0.65)]">
                <div className="flex shrink-0 items-center justify-between border-b border-white/6 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-[#d0d6dd]">Current servers</p>
                    <p className="mt-1 text-xs text-[#778693]">
                      {mcpServers.length} configured
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadMcpServers()}
                    disabled={mcpLoading || mcpBusyAction !== null}
                    className="rounded-lg bg-white/6 px-2.5 py-1.5 text-[11px] text-[#9fb0bd] transition hover:bg-white/10 hover:text-white disabled:opacity-40"
                  >
                    {mcpLoading ? 'Refreshing...' : 'Refresh'}
                  </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                  {mcpError ? (
                    <div className="mb-3 rounded-xl bg-red-900/20 px-3 py-2.5 text-sm text-red-300">
                      {mcpError}
                    </div>
                  ) : null}

                  {mcpLoading && mcpServers.length === 0 ? (
                    <div className="flex h-full min-h-[240px] items-center justify-center text-sm text-[#8f9daa]">
                      Loading MCP servers...
                    </div>
                  ) : mcpServers.length === 0 ? (
                    <div className="flex h-full min-h-[240px] items-center justify-center">
                      <div className="max-w-sm text-center">
                        <p className="text-sm font-medium text-[#d0d6dd]">
                          No MCP servers configured
                        </p>
                        <p className="mt-2 text-xs leading-5 text-[#778693]">
                          Add one of the curated connectors or define a custom MCP
                          server on the right.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {mcpServers.map((server) => {
                        const actionPrefix = mcpBusyAction?.split(':')[0] ?? ''
                        const isBusy = mcpBusyAction?.endsWith(`:${server.name}`) ?? false
                        const canLogin = canLoginMcpServer(server)
                        const status = mcpServerStatusMap.get(server.name)
                        const toolNames = status ? Object.keys(status.tools ?? {}) : []
                        const visibleToolNames = toolNames.slice(0, 6)

                        return (
                          <article
                            key={server.name}
                            className="rounded-2xl border border-white/8 bg-[rgba(28,34,41,0.8)] px-4 py-3.5"
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-medium text-[#e4e8ed]">
                                    {server.name}
                                  </p>
                                  <span className="rounded-full bg-white/6 px-2 py-0.5 text-[10px] uppercase tracking-wide text-[#8ea1b2]">
                                    {server.transport.type === 'streamable_http'
                                      ? 'HTTP'
                                      : 'STDIO'}
                                  </span>
                                  <span className="rounded-full bg-[#2f4554] px-2 py-0.5 text-[10px] uppercase tracking-wide text-[#bfd4e4]">
                                    {server.enabled ? 'Enabled' : 'Disabled'}
                                  </span>
                                  <span className="rounded-full bg-[rgba(90,104,117,0.25)] px-2 py-0.5 text-[10px] uppercase tracking-wide text-[#90a1af]">
                                    {formatMcpAuthStatus(server)}
                                  </span>
                                </div>
                                <p className="mt-2 break-all font-mono text-[11px] leading-5 text-[#9fb0bd]">
                                  {formatMcpTransport(server)}
                                </p>
                                {server.tool_timeout_sec ? (
                                  <p className="mt-2 text-[11px] text-[#6f8190]">
                                    Tool timeout: {server.tool_timeout_sec}s
                                  </p>
                                ) : null}
                                <p className="mt-2 text-[11px] text-[#6f8190]">
                                  Exposed tools: {toolNames.length}
                                </p>
                                {visibleToolNames.length > 0 ? (
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {visibleToolNames.map((toolName) => (
                                      <span
                                        key={toolName}
                                        className="rounded-full bg-white/6 px-2 py-0.5 text-[10px] text-[#9fb0bd]"
                                      >
                                        {toolName}
                                      </span>
                                    ))}
                                    {toolNames.length > visibleToolNames.length ? (
                                      <span className="rounded-full bg-white/6 px-2 py-0.5 text-[10px] text-[#9fb0bd]">
                                        +{toolNames.length - visibleToolNames.length} more
                                      </span>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>

                              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                                {canLogin ? (
                                  isAuthenticatedMcpServer(server) ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleLogoutMcpServer(server.name)}
                                      disabled={isRunning || mcpBusyAction !== null}
                                      className="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-[#9fb0bd] transition hover:bg-white/8 hover:text-white disabled:opacity-40"
                                    >
                                      {isBusy && actionPrefix === 'logout'
                                        ? 'Logging out...'
                                        : 'Logout'}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => void handleLoginMcpServer(server.name)}
                                      disabled={isRunning || mcpBusyAction !== null}
                                      className="rounded-lg bg-[#315266] px-3 py-1.5 text-[11px] text-[#eaf0f6] transition hover:bg-[#41677d] disabled:opacity-40"
                                    >
                                      {isBusy && actionPrefix === 'login'
                                        ? 'Logging in...'
                                        : 'Login'}
                                    </button>
                                  )
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveMcpServer(server.name)}
                                  disabled={isRunning || mcpBusyAction !== null}
                                  className="rounded-lg border border-red-400/20 px-3 py-1.5 text-[11px] text-red-300 transition hover:bg-red-500/10 disabled:opacity-40"
                                >
                                  {isBusy && actionPrefix === 'remove'
                                    ? 'Removing...'
                                    : 'Remove'}
                                </button>
                              </div>
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  )}
                </div>
              </section>

              <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/6 bg-[rgba(16,20,25,0.65)]">
                <div className="shrink-0 border-b border-white/6 px-4 py-3">
                  <p className="text-sm font-medium text-[#d0d6dd]">Add connections</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[
                      ['connectors', 'Connectors'],
                      ['custom-http', 'Remote MCP'],
                      ['custom-stdio', 'Local MCP'],
                    ].map(([value, label]) => {
                      const active = mcpFormMode === value

                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setMcpFormMode(value as McpFormMode)}
                          className={`rounded-full px-3 py-1.5 text-[11px] transition ${
                            active
                              ? 'bg-[#2f4554] text-[#dce9f2]'
                              : 'bg-white/6 text-[#8f9daa] hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                  {mcpFormMode === 'connectors' ? (
                    <div className="space-y-4">
                      {MCP_CONNECTORS.map((connector) => {
                        const existing = mcpServerMap.get(connector.payload.name)
                        const isUnavailable = Boolean(connector.unavailableReason)

                        return (
                          <div
                            key={connector.id}
                            className="rounded-2xl border border-white/8 bg-[rgba(27,33,39,0.78)] px-4 py-4"
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <p className="text-sm font-medium text-[#e4e8ed]">
                                  {connector.name}
                                </p>
                                <p className="mt-2 text-xs leading-5 text-[#7e8d99]">
                                  {connector.description}
                                </p>
                              </div>
                              {existing ? (
                                <span className="rounded-full bg-[#2f4554] px-2 py-1 text-[10px] uppercase tracking-wide text-[#bfd4e4]">
                                  Added
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-4 flex items-center justify-between gap-3">
                              <code className="truncate text-[11px] text-[#93a7b8]">
                                {connector.payload.transport === 'streamable_http'
                                  ? connector.payload.url
                                  : `${connector.payload.command} ${(connector.payload.args ?? []).join(' ')}`}
                              </code>
                              <button
                                type="button"
                                disabled={
                                  isUnavailable ||
                                  Boolean(existing) ||
                                  isRunning ||
                                  mcpBusyAction !== null
                                }
                                onClick={() => void handleAddConnector(connector.payload)}
                                className="rounded-lg bg-[#3b6b8a] px-3 py-1.5 text-[11px] text-[#eaf0f6] transition hover:bg-[#4a7d9e] disabled:opacity-40"
                              >
                                {isUnavailable ? 'Unavailable' : 'Add'}
                              </button>
                            </div>
                            {connector.unavailableReason ? (
                              <p className="mt-3 text-[11px] leading-5 text-[#d8a36a]">
                                {connector.unavailableReason}
                              </p>
                            ) : null}
                          </div>
                        )
                      })}

                    </div>
                  ) : null}

                  {mcpFormMode === 'custom-http' ? (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-3">
                        <p className="text-sm font-medium text-[#d0d6dd]">
                          Connect any remote MCP server
                        </p>
                        <p className="mt-1 text-xs leading-5 text-[#778693]">
                          Paste the server details and choose how it authenticates.
                          Marble will handle browser sign-in or store a bearer token in Codex configuration.
                        </p>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
                          Server name
                        </label>
                        <input
                          value={customHttpName}
                          onChange={(event) => setCustomHttpName(event.target.value)}
                          placeholder="my-http-mcp"
                          className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-sm text-[#e4e8ed] placeholder:text-[#5a6575] focus:outline-none focus:ring-1 focus:ring-[#7aacca]/40"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
                          URL
                        </label>
                        <input
                          type="url"
                          value={customHttpUrl}
                          onChange={(event) => setCustomHttpUrl(event.target.value)}
                          placeholder="https://example.com/mcp"
                          className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-sm text-[#e4e8ed] placeholder:text-[#5a6575] focus:outline-none focus:ring-1 focus:ring-[#7aacca]/40"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
                          Authentication
                        </label>
                        <select
                          value={customHttpAuthMode}
                          onChange={(event) =>
                            setCustomHttpAuthMode(event.target.value as CustomHttpAuthMode)
                          }
                          className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-sm text-[#e4e8ed] placeholder:text-[#5a6575] focus:outline-none focus:ring-1 focus:ring-[#7aacca]/40"
                        >
                          <option value="oauth">Sign in with browser</option>
                          <option value="bearer_token">Bearer token</option>
                          <option value="none">No authentication</option>
                        </select>
                        <p className="mt-1 text-[11px] leading-5 text-[#6f8190]">
                          Browser sign-in works with OAuth MCP servers such as Granola.
                        </p>
                      </div>
                      {customHttpAuthMode === 'bearer_token' ? (
                        <div>
                          <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
                            Bearer token
                          </label>
                          <input
                            type="password"
                            value={customHttpBearerToken}
                            onChange={(event) => setCustomHttpBearerToken(event.target.value)}
                            placeholder="Paste token"
                            autoComplete="off"
                            className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-sm text-[#e4e8ed] placeholder:text-[#5a6575] focus:outline-none focus:ring-1 focus:ring-[#7aacca]/40"
                          />
                          <p className="mt-1 text-[11px] leading-5 text-[#6f8190]">
                            This token is stored in Codex's local configuration.
                          </p>
                        </div>
                      ) : null}
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={isRunning || mcpBusyAction !== null}
                          onClick={() => void handleAddCustomHttpServer()}
                          className="rounded-lg bg-[#3b6b8a] px-3 py-1.5 text-[11px] text-[#eaf0f6] transition hover:bg-[#4a7d9e] disabled:opacity-40"
                        >
                          {mcpBusyAction?.startsWith('add:')
                            ? customHttpAuthMode === 'oauth'
                              ? 'Waiting for browser...'
                              : 'Connecting...'
                            : customHttpAuthMode === 'oauth'
                              ? 'Connect in browser'
                              : 'Connect server'}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {mcpFormMode === 'custom-stdio' ? (
                    <div className="space-y-4">
                      <div>
                        <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
                          Server name
                        </label>
                        <input
                          value={customStdioName}
                          onChange={(event) => setCustomStdioName(event.target.value)}
                          placeholder="my-stdio-mcp"
                          className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-sm text-[#e4e8ed] placeholder:text-[#5a6575] focus:outline-none focus:ring-1 focus:ring-[#7aacca]/40"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
                          Command
                        </label>
                        <input
                          value={customStdioCommand}
                          onChange={(event) => setCustomStdioCommand(event.target.value)}
                          placeholder="npx"
                          className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-sm text-[#e4e8ed] placeholder:text-[#5a6575] focus:outline-none focus:ring-1 focus:ring-[#7aacca]/40"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
                          Args
                        </label>
                        <textarea
                          value={customStdioArgs}
                          onChange={(event) => setCustomStdioArgs(event.target.value)}
                          rows={4}
                          placeholder={'-y\n@upstash/context7-mcp'}
                          className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-sm text-[#e4e8ed] placeholder:text-[#5a6575] focus:outline-none focus:ring-1 focus:ring-[#7aacca]/40"
                        />
                        <p className="mt-1 text-[11px] text-[#6f8190]">
                          Enter one argument per line.
                        </p>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-[#748492]">
                          Env
                        </label>
                        <textarea
                          value={customStdioEnv}
                          onChange={(event) => setCustomStdioEnv(event.target.value)}
                          rows={4}
                          placeholder={'API_KEY=...\nMODE=production'}
                          className="w-full rounded-xl border border-white/8 bg-black/20 px-3 py-2 text-sm text-[#e4e8ed] placeholder:text-[#5a6575] focus:outline-none focus:ring-1 focus:ring-[#7aacca]/40"
                        />
                        <p className="mt-1 text-[11px] text-[#6f8190]">
                          Use one KEY=VALUE entry per line.
                        </p>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={isRunning || mcpBusyAction !== null}
                          onClick={() => void handleAddCustomStdioServer()}
                          className="rounded-lg bg-[#3b6b8a] px-3 py-1.5 text-[11px] text-[#eaf0f6] transition hover:bg-[#4a7d9e] disabled:opacity-40"
                        >
                          Add STDIO server
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>
            </div>
        </ModalLayer>
        ) : null}
      </main>
      {appUpdatePrompt}
      {whatsNewModal}
      {chatGptReauthDialog}
      {chatGptSignInSuccessModal}
      {apifySetupDialog}
    </>
  )
}

export default App
