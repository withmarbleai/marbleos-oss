import {
  ArrowLeft,
  EllipsisVertical,
  FolderOpen,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Play,
  ScrollText,
  X,
} from 'lucide-react'
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type Dispatch,
  type SetStateAction,
} from 'react'
import type { ProcessedItem } from '../chat-event-stream'
import type { ChatSearchMatchTarget } from '../chat-search'
import { findChatSearchScrollTargetElement } from '../chat-search-scroll-target'
import { JumpToLatestButton } from '../jump-to-latest-button'
import {
  getScrollAreaBottomScrollTop,
  isScrollAreaScrolledToBottom,
} from '../../lib/scroll-position'
import { StandaloneFileViewer } from '../file-preview-panel'
import { PRIMARY_CTA_CLASS } from '../button-styles'
import { WorkflowPromptDocumentEditor } from '../workflow-prompt-document-editor'
import type { ArtifactImageRefinementRequest } from '../../lib/artifact-image-refinement-prompt'
import type { WorkflowPromptDocument } from '../../lib/workflow-prompt-document'
import type {
  TalkTaskCard,
  TalkTaskCardInstruction,
  TalkTaskDraft,
  TalkTaskPreparingDraft,
} from '../talk-mode'
import { AppGroupIcon } from '../app-group-icon'
import type { ToolGroup } from '../apps-panel-model'
import { InstructionsSettings } from '../instructions-settings'
import { WorkspaceFileIcon } from '../workspace-file-icon'
import { TalkSettingsPanel } from './settings-panel'
import {
  getWorkspaceFileLocationActionLabel,
  isMacDesktopPlatform,
} from '../workspace-file-preview-utils'
import { TALK_TASK_STAGE_TOP_OFFSET_PX } from './task-stage-layout'
import { TalkConversationTurn } from './conversation-ui'
import { ImagePreviewButton } from './image-preview'
import { useTalkImagePreviewUrls } from './use-talk-image-preview-urls'
import { TALK_CARD_FOREGROUND_STYLE } from './theme'
import { getTalkToolIconUrl } from './widgets/tool-inventory-model'
import {
  liveAgentItemsStore,
  type LiveAgentItems,
} from '../../lib/live-agent-items-store'
import { MessageCopyButton } from '../message-copy-button'

type TalkTaskPanelTurn = {
  id: string
  prompt: string
  selectedToolIds?: string[]
  displayAttachments?: TalkModeAttachment[]
  instructionSkills?: TalkTaskCardInstruction[]
  taskContext?: TalkTaskContext
  status: 'running' | 'completed' | 'failed'
  events: ProcessedItem[]
}

type TalkTaskPanelThread = {
  turns: TalkTaskPanelTurn[]
}

const TALK_TASK_STAGE_TITLE_CLASS_NAME =
  'font-serif text-2xl leading-tight tracking-[-0.02em] text-[color:var(--talk-foreground-text)]'

function formatCustomWidgetSnapshotTime(updatedAt: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(updatedAt))
}

type TalkTaskSubmitScrollRequest = {
  cardId: string
  minTurnCount: number
  requestId: number
}

export type TalkSidePanelView = 'instructions' | 'settings'

function useLiveAgentItems(runId: string | null) {
  const subscribe = useCallback(
    (listener: () => void) => liveAgentItemsStore.subscribe(runId, listener),
    [runId],
  )
  const getSnapshot = useCallback(
    () => liveAgentItemsStore.getSnapshot(runId),
    [runId],
  )

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

type LiveProcessedItem = Extract<
  ProcessedItem,
  { kind: 'assistant-message' | 'reasoning-summary' }
>

function replaceOrAppendLiveItem(
  items: ProcessedItem[],
  replacement: LiveProcessedItem,
) {
  const existingIndex = items.findIndex(
    (item) =>
      item.kind === replacement.kind &&
      'callId' in item &&
      item.callId === replacement.callId,
  )
  if (existingIndex < 0) {
    return [...items, replacement]
  }

  return items.map((item, index) =>
    index === existingIndex ? replacement : item,
  )
}

function mergeLiveAgentItems(
  items: ProcessedItem[],
  liveItems: LiveAgentItems | null,
) {
  if (!liveItems) {
    return items
  }

  let mergedItems = items
  const assistantMessage = liveItems.assistantMessage
  if (assistantMessage) {
    const existing = items.find(
      (item) =>
        item.kind === 'assistant-message' &&
        item.callId === assistantMessage.itemId,
    )
    const item: Extract<ProcessedItem, { kind: 'assistant-message' }> = {
      kind: 'assistant-message',
      callId: assistantMessage.itemId,
      message: assistantMessage.message,
      running: true,
      ...(existing?.kind === 'assistant-message' && existing.phase
        ? { phase: existing.phase }
        : {}),
    }
    mergedItems = replaceOrAppendLiveItem(mergedItems, item)
  }

  const reasoningSummary = liveItems.reasoningSummary
  if (reasoningSummary) {
    const item: Extract<ProcessedItem, { kind: 'reasoning-summary' }> = {
      kind: 'reasoning-summary',
      callId: reasoningSummary.itemId,
      summary: reasoningSummary.summary,
      running: true,
    }
    mergedItems = replaceOrAppendLiveItem(mergedItems, item)
  }

  return mergedItems
}

function TalkTaskTurnStream({
  availableToolGroups,
  appearanceMode,
  isLatestTurn,
  onOpenFileOnStage,
  onSubmitImageRefinement,
  toolGroups,
  turn,
  workspaceRoot,
  workspaceFiles,
}: {
  availableToolGroups: ToolGroup[]
  appearanceMode: AppearanceMode
  isLatestTurn: boolean
  onOpenFileOnStage: (path: string) => void
  onSubmitImageRefinement?: (
    request: ArtifactImageRefinementRequest,
  ) => Promise<boolean> | boolean
  toolGroups: ToolGroup[]
  turn: TalkTaskPanelTurn
  workspaceRoot: string | null
  workspaceFiles: WorkspaceEntry[]
}) {
  const liveAgentItems = useLiveAgentItems(
    isLatestTurn ? turn.id : null,
  )
  const items = useMemo(
    () => mergeLiveAgentItems(turn.events, liveAgentItems),
    [liveAgentItems, turn.events],
  )
  const messageTools = useMemo(
    () => {
      const toolsById = new Map(availableToolGroups.map((tool) => [tool.id, tool]))
      return (turn.selectedToolIds ?? []).flatMap((toolId) => {
        const tool = toolsById.get(toolId)
        return tool ? [tool] : []
      })
    },
    [availableToolGroups, turn.selectedToolIds],
  )

  return (
    <div
      data-talk-task-turn
      data-talk-task-turn-id={turn.id}
      className="space-y-4"
    >
      <TalkConversationTurn
        appearanceMode={appearanceMode}
        prompt={turn.prompt}
        displayAttachments={turn.displayAttachments}
        items={items}
        status={turn.status}
        workspaceRoot={workspaceRoot}
        workspaceFiles={workspaceFiles}
        toolGroups={toolGroups}
        userMessageActions={
          turn.prompt.trim() ||
          messageTools.length > 0 ||
          (turn.instructionSkills?.length ?? 0) > 0 ? (
            <>
              {turn.prompt.trim() ? (
                <MessageCopyButton
                  text={turn.prompt}
                  className="pointer-events-none opacity-0 group-hover/message:pointer-events-auto group-hover/message:opacity-100 group-focus-within/message:pointer-events-auto group-focus-within/message:opacity-100"
                />
              ) : null}
              {messageTools.length > 0 ||
              (turn.instructionSkills?.length ?? 0) > 0 ? (
                <TalkTaskToolIcons
                  tools={messageTools}
                  instructions={turn.instructionSkills}
                  className=""
                  message
                  instructionTestId="talk-message-instruction-tag"
                />
              ) : null}
            </>
          ) : null
        }
        onOpenPath={onOpenFileOnStage}
        onSubmitImageRefinement={onSubmitImageRefinement}
      />
    </div>
  )
}

export type TalkSettingsPanelProps = ComponentProps<typeof TalkSettingsPanel>

type TalkTaskPanelProps = TalkSettingsPanelProps & {
  stageOpen: boolean
  stagePanelWidth: number
  stageBottomOffset: number
  composerDockHeight: number
  settingsPanelOpen: boolean
  settingsPanelWidth: number
  settingsOpen: boolean
  sidePanelView: TalkSidePanelView
  workspaceFiles: WorkspaceEntry[]
  fileOnStage: string | null
  fileViewerExpanded: boolean
  fileWorkspaceRoot: string | null
  openCard: TalkTaskCard | null
  openCardMetadataPending: boolean
  openCardTools: ToolGroup[]
  availableToolGroups: ToolGroup[]
  taskTools: ToolGroup[]
  taskInstructionSkills: TalkTaskCardInstruction[]
  openCardThread: TalkTaskPanelThread | null
  taskSubmitScrollRequest: TalkTaskSubmitScrollRequest | null
  chatSearchScrollTarget?: ChatSearchMatchTarget | null
  onChatSearchScrollHandled?: (target: ChatSearchMatchTarget) => void
  task: TalkTaskDraft | null
  taskPreparingDraft: TalkTaskPreparingDraft | null
  taskVersion: number
  taskDocument: WorkflowPromptDocument | null
  taskDocumentLoading: boolean
  taskStarting: boolean
  saveTaskBusy: boolean
  saveTaskMessage: string
  saveTaskMessageTone: 'idle' | 'success' | 'error'
  onCloseFileView: () => void
  onCloseStage: () => void
  onOpenFileOnStage: (path: string) => void
  onDownloadFile: (path: string) => void
  onShowFileInFolder: (path: string) => void
  onDeleteFile: (path: string) => void
  onRenameFile: (path: string, nextName: string) => Promise<string | null>
  onFileViewerExpandedChange: Dispatch<SetStateAction<boolean>>
  onSaveOpenTask: () => void
  onRemoveOpenTaskCard: () => void
  onTaskSubmitScrollComplete: (requestId: number) => void
  onSubmitImageRefinement?: (
    card: TalkTaskCard,
    request: ArtifactImageRefinementRequest,
  ) => Promise<boolean> | boolean
  onTaskDocumentChange: (
    document: WorkflowPromptDocument,
    compiledPrompt: string,
  ) => void
  onDismissTask: () => void
  onRunTask: () => void
}

export function TalkTaskPanel({
  stageOpen,
  stagePanelWidth,
  stageBottomOffset,
  composerDockHeight,
  settingsPanelOpen,
  settingsPanelWidth,
  settingsOpen,
  sidePanelView,
  aiConnection,
  providerKeys,
  onSetProviderKey,
  codexAuthStatus,
  onSignOutChatGpt,
  workspaceRoot,
  workspaceFiles,
  workspaceTitle,
  selectedAiProvider,
  openAiApiKeyInput,
  claudeApiKeyInput,
  claudeModelInput,
  setupBusyAction,
  setupError,
  appVersion,
  talkTheme,
  appearanceMode,
  talkShowIntroMessage,
  talkShowSuggestionPills,
  talkShowHoldingWidget,
  reasoningEffort,
  chatGptModel,
  chatGptModels,
  onRefreshChatGptModels,
  appUpdateReadyInSettings,
  appUpdateVersion,
  appUpdateDescription,
  appUpdateInstallBusy,
  talkShowMarbleOutputFiles,
  fileOnStage,
  fileViewerExpanded,
  fileWorkspaceRoot,
  openCard,
  openCardMetadataPending,
  openCardTools,
  availableToolGroups,
  taskTools,
  taskInstructionSkills,
  openCardThread,
  taskSubmitScrollRequest,
  chatSearchScrollTarget,
  onChatSearchScrollHandled,
  task,
  taskPreparingDraft,
  taskVersion,
  taskDocument,
  taskDocumentLoading,
  taskStarting,
  saveTaskBusy,
  saveTaskMessage,
  saveTaskMessageTone,
  thinking,
  onCloseFileView,
  onCloseStage,
  onCloseSettings,
  onBackToMarble,
  onResetThreadHistory,
  onSetSelectedAiProvider,
  onSetOpenAiApiKeyInput,
  onSetClaudeApiKeyInput,
  onSetClaudeModelInput,
  onSaveAiConnection,
  onResetAiConnectionDraft,
  onInstallAppUpdate,
  onCreateWorkspace,
  onOpenWorkspace,
  onSelectWorkspace,
  onRenameWorkspace,
  onSetTalkTheme,
  onSetAppearanceMode,
  onSetTalkShowIntroMessage,
  onSetTalkShowSuggestionPills,
  onSetTalkShowHoldingWidget,
  onSetTalkShowMarbleOutputFiles,
  onSetReasoningEffort,
  onSetChatGptModel,
  onOpenFileOnStage,
  onDownloadFile,
  onShowFileInFolder,
  onDeleteFile,
  onRenameFile,
  onFileViewerExpandedChange,
  onSaveOpenTask,
  onRemoveOpenTaskCard,
  onTaskSubmitScrollComplete,
  onSubmitImageRefinement,
  onTaskDocumentChange,
  onDismissTask,
  onRunTask,
}: TalkTaskPanelProps) {
  const settingsPanelRef = useRef<HTMLElement | null>(null)
  const stagePanelRef = useRef<HTMLElement | null>(null)
  const taskOutputScrollTopByCardIdRef = useRef<Map<string, number>>(new Map())
  const openCardId = openCard?.cardId ?? null
  const deferredOpenCardId = useDeferredValue(openCardId)
  const transcriptPending =
    openCardId !== null && deferredOpenCardId !== openCardId
  const visibleOpenCardThread = transcriptPending ? null : openCardThread
  const stageExpanded = Boolean(fileOnStage && fileViewerExpanded)
  const draftStageOpen = Boolean(
    !settingsOpen && !fileOnStage && !openCard && (task || taskPreparingDraft),
  )
  const stageTransitionClassName = draftStageOpen
    ? 'transition-[border-radius,opacity,top,transform,width]'
    : 'transition-[bottom,border-radius,opacity,top,transform,width]'
  const getTaskOutputScrollTop = useCallback(
    (cardId: string) => taskOutputScrollTopByCardIdRef.current.get(cardId) ?? null,
    [],
  )
  const handleTaskOutputScrollTopChange = useCallback(
    (cardId: string, scrollTop: number) => {
      taskOutputScrollTopByCardIdRef.current.set(cardId, Math.max(0, scrollTop))
    },
    [],
  )
  const handleRequestFileEscape = useCallback(() => {
    if (fileViewerExpanded) {
      onFileViewerExpandedChange(false)
      return
    }

    onCloseFileView()
  }, [fileViewerExpanded, onCloseFileView, onFileViewerExpandedChange])

  useEffect(() => {
    if (!stageOpen || settingsOpen || fileOnStage) {
      return
    }

    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') {
        return
      }

      event.preventDefault()
      if (openCard) {
        onCloseStage()
        return
      }

      if (task || taskPreparingDraft) {
        onDismissTask()
      }
    }

    document.addEventListener('keydown', handleDocumentKeyDown, true)

    return () => {
      document.removeEventListener('keydown', handleDocumentKeyDown, true)
    }
  }, [
    fileOnStage,
    onCloseStage,
    onDismissTask,
    openCard,
    settingsOpen,
    stageOpen,
    task,
    taskPreparingDraft,
  ])

  useEffect(() => {
    if (!stageOpen || settingsOpen || !fileOnStage) {
      return
    }

    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) {
        return
      }

      event.preventDefault()
      handleRequestFileEscape()
    }

    document.addEventListener('keydown', handleDocumentKeyDown)

    return () => {
      document.removeEventListener('keydown', handleDocumentKeyDown)
    }
  }, [fileOnStage, handleRequestFileEscape, settingsOpen, stageOpen])

  useEffect(() => {
    if (!stageOpen || settingsOpen || fileOnStage || !openCard) {
      return
    }

    function handleDocumentPointerDown(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Node)) {
        return
      }

      if (stagePanelRef.current?.contains(target)) {
        return
      }

      if (!isTalkTaskDeadSpaceTarget(target)) {
        return
      }

      onCloseStage()
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown, true)

    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
    }
  }, [fileOnStage, onCloseStage, openCard, settingsOpen, stageOpen])

  useEffect(() => {
    if (!settingsOpen) {
      return
    }

    function handleDocumentPointerDown(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Node)) {
        return
      }

      if (settingsPanelRef.current?.contains(target)) {
        return
      }

      if (!isTalkSettingsDeadSpaceTarget(target)) {
        return
      }

      event.stopPropagation()
      onCloseSettings()
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown, true)

    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
    }
  }, [onCloseSettings, settingsOpen])

  return (
    <>
      <aside
        ref={settingsPanelRef}
        className={`absolute right-0 top-0 z-50 flex h-full flex-col border-l border-white/10 bg-[rgba(15,18,22,0.92)] backdrop-blur-xl transition-[transform,width] duration-500 ${
          settingsPanelOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        style={{ width: settingsPanelWidth }}
        aria-hidden={!settingsPanelOpen}
      >
        {settingsOpen && sidePanelView === 'settings' ? (
          <TalkSettingsPanel
            aiConnection={aiConnection}
            providerKeys={providerKeys}
            onSetProviderKey={onSetProviderKey}
            codexAuthStatus={codexAuthStatus}
            onSignOutChatGpt={onSignOutChatGpt}
            workspaceRoot={workspaceRoot}
            workspaceTitle={workspaceTitle}
            selectedAiProvider={selectedAiProvider}
            openAiApiKeyInput={openAiApiKeyInput}
            claudeApiKeyInput={claudeApiKeyInput}
            claudeModelInput={claudeModelInput}
            setupBusyAction={setupBusyAction}
            setupError={setupError}
            appVersion={appVersion}
            talkTheme={talkTheme}
            appearanceMode={appearanceMode}
            talkShowIntroMessage={talkShowIntroMessage}
            talkShowSuggestionPills={talkShowSuggestionPills}
            talkShowHoldingWidget={talkShowHoldingWidget}
            reasoningEffort={reasoningEffort}
            chatGptModel={chatGptModel}
            chatGptModels={chatGptModels}
            onRefreshChatGptModels={onRefreshChatGptModels}
            appUpdateReadyInSettings={appUpdateReadyInSettings}
            appUpdateVersion={appUpdateVersion}
            appUpdateDescription={appUpdateDescription}
            appUpdateInstallBusy={appUpdateInstallBusy}
            talkShowMarbleOutputFiles={talkShowMarbleOutputFiles}
            thinking={thinking}
            onSetSelectedAiProvider={onSetSelectedAiProvider}
            onSetOpenAiApiKeyInput={onSetOpenAiApiKeyInput}
            onSetClaudeApiKeyInput={onSetClaudeApiKeyInput}
            onSetClaudeModelInput={onSetClaudeModelInput}
            onSaveAiConnection={onSaveAiConnection}
            onResetAiConnectionDraft={onResetAiConnectionDraft}
            onInstallAppUpdate={onInstallAppUpdate}
            onCreateWorkspace={onCreateWorkspace}
            onOpenWorkspace={onOpenWorkspace}
            onSelectWorkspace={onSelectWorkspace}
            onRenameWorkspace={onRenameWorkspace}
            onSetTalkTheme={onSetTalkTheme}
            onSetAppearanceMode={onSetAppearanceMode}
            onSetTalkShowIntroMessage={onSetTalkShowIntroMessage}
            onSetTalkShowSuggestionPills={onSetTalkShowSuggestionPills}
            onSetTalkShowHoldingWidget={onSetTalkShowHoldingWidget}
            onSetTalkShowMarbleOutputFiles={onSetTalkShowMarbleOutputFiles}
            onSetReasoningEffort={onSetReasoningEffort}
            onSetChatGptModel={onSetChatGptModel}
            onCloseSettings={onCloseSettings}
            onBackToMarble={onBackToMarble}
            onResetThreadHistory={onResetThreadHistory}
          />
        ) : null}
        {settingsOpen && sidePanelView === 'instructions' ? (
          <InstructionsSettings
            presentation="talk-panel"
            onClose={onCloseSettings}
          />
        ) : null}
      </aside>

      <aside
        ref={stagePanelRef}
        className={`absolute z-40 flex flex-col overflow-hidden border bg-[color:var(--talk-task-panel-background)] shadow-[0_28px_80px_var(--talk-foreground-shadow)] backdrop-blur-2xl ${stageTransitionClassName} duration-300 ${
          stageOpen
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        } ${
          stageExpanded
            ? 'rounded-none border-[color:var(--talk-foreground-inner-border)]'
            : 'rounded-[32px] border-[color:var(--talk-foreground-border)]'
        }`}
        style={{
          ...TALK_CARD_FOREGROUND_STYLE,
          left: '50%',
          top: stageExpanded ? 0 : TALK_TASK_STAGE_TOP_OFFSET_PX,
          bottom: stageExpanded ? 0 : stageBottomOffset,
          width: stageExpanded ? '100%' : stagePanelWidth,
          transform: stageOpen
            ? 'translateX(-50%) translateY(0) scale(1)'
            : 'translateX(-50%) translateY(16px) scale(0.985)',
        }}
        aria-hidden={!stageOpen}
      >
        {!settingsOpen && fileOnStage ? (
          <TalkTaskFileStage
            fileOnStage={fileOnStage}
            fileViewerExpanded={fileViewerExpanded}
            composerDockHeight={composerDockHeight}
            openCard={openCard}
            workspaceRoot={fileWorkspaceRoot}
            onCloseFileView={onCloseFileView}
            onRequestEscape={handleRequestFileEscape}
            onCloseStage={onCloseStage}
            onOpenFileOnStage={onOpenFileOnStage}
            onDownloadFile={onDownloadFile}
            onShowFileInFolder={onShowFileInFolder}
            onDeleteFile={onDeleteFile}
            onRenameFile={onRenameFile}
            onFileViewerExpandedChange={onFileViewerExpandedChange}
          />
        ) : !settingsOpen && openCard ? (
          <TalkTaskOutputStage
            key={openCard.cardId}
            openCard={openCard}
            metadataPending={openCardMetadataPending}
            openCardTools={openCardTools}
            availableToolGroups={availableToolGroups}
            openCardThread={visibleOpenCardThread}
            composerDockHeight={composerDockHeight}
            appearanceMode={appearanceMode}
            transcriptPending={transcriptPending}
            taskSubmitScrollRequest={taskSubmitScrollRequest}
            chatSearchScrollTarget={chatSearchScrollTarget}
            onChatSearchScrollHandled={onChatSearchScrollHandled}
            getInitialScrollTop={getTaskOutputScrollTop}
            workspaceRoot={fileWorkspaceRoot}
            workspaceFiles={workspaceFiles}
            saveTaskBusy={saveTaskBusy}
            saveTaskMessage={saveTaskMessage}
            saveTaskMessageTone={saveTaskMessageTone}
            onCloseStage={onCloseStage}
            onSaveOpenTask={onSaveOpenTask}
            onRemoveOpenTaskCard={onRemoveOpenTaskCard}
            onTaskSubmitScrollComplete={onTaskSubmitScrollComplete}
            onTaskOutputScrollTopChange={handleTaskOutputScrollTopChange}
            onOpenFileOnStage={onOpenFileOnStage}
            onSubmitImageRefinement={providerKeys.openai ? onSubmitImageRefinement : undefined}
          />
        ) : !settingsOpen && task ? (
          <TalkDraftTaskStage
            key={taskVersion}
            task={task}
            appearanceMode={appearanceMode}
            taskTools={taskTools}
            taskInstructionSkills={taskInstructionSkills}
            taskDocument={taskDocument}
            taskDocumentLoading={taskDocumentLoading}
            taskStarting={taskStarting}
            thinking={thinking}
            onTaskDocumentChange={onTaskDocumentChange}
            onDismissTask={onDismissTask}
            onRunTask={onRunTask}
          />
        ) : !settingsOpen && taskPreparingDraft ? (
          <TalkPreparingTaskStage
            draft={taskPreparingDraft}
            onDismissTask={onDismissTask}
          />
        ) : null}
        {composerDockHeight > 0 && !settingsOpen && openCard ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0"
            data-testid="talk-task-composer-dock"
            style={{ height: composerDockHeight }}
          />
        ) : null}
      </aside>
    </>
  )
}

function isTalkTaskDeadSpaceTarget(target: EventTarget | null) {
  if (!(target instanceof Node)) {
    return false
  }

  const targetElement = target instanceof Element ? target : target.parentElement
  return targetElement?.getAttribute('data-talk-task-dead-space') === 'true'
}

function isTalkSettingsDeadSpaceTarget(target: EventTarget | null) {
  if (!(target instanceof Node)) {
    return false
  }

  const targetElement = target instanceof Element ? target : target.parentElement
  if (!targetElement) {
    return false
  }

  if (targetElement.closest('[data-talk-settings-region="true"]')) {
    return false
  }

  return (
    targetElement.getAttribute('data-talk-task-dead-space') === 'true' ||
    Boolean(targetElement.closest('[data-talk-settings-dead-space="true"]'))
  )
}

const TALK_TASK_SUBMIT_RESERVE_LINES = 6
const TALK_TASK_SUBMIT_RESERVE_LINE_HEIGHT_PX = 24
const TALK_TASK_SUBMIT_RESERVE_PX =
  TALK_TASK_SUBMIT_RESERVE_LINES * TALK_TASK_SUBMIT_RESERVE_LINE_HEIGHT_PX

function clampTalkTaskOutputScrollTop(
  scrollArea: HTMLDivElement,
  scrollTop: number,
) {
  return Math.min(
    getScrollAreaBottomScrollTop(scrollArea),
    Math.max(0, scrollTop),
  )
}

function getTalkTaskPromptReserveScrollTop({
  scrollArea,
  promptElement,
  reservePx,
}: {
  scrollArea: HTMLDivElement
  promptElement: HTMLElement
  reservePx: number
}) {
  const scrollAreaRect = scrollArea.getBoundingClientRect()
  const promptRect = promptElement.getBoundingClientRect()
  const promptBottomInsideScrollArea =
    promptRect.bottom - scrollAreaRect.top + scrollArea.scrollTop
  const visiblePromptBottom = scrollArea.clientHeight - reservePx

  return clampTalkTaskOutputScrollTop(
    scrollArea,
    promptBottomInsideScrollArea - visiblePromptBottom,
  )
}

function getTalkTaskElementScrollTop({
  scrollArea,
  element,
  topReservePx,
}: {
  scrollArea: HTMLDivElement
  element: HTMLElement
  topReservePx: number
}) {
  const scrollAreaRect = scrollArea.getBoundingClientRect()
  const elementRect = element.getBoundingClientRect()
  const elementTopInsideScrollArea =
    elementRect.top - scrollAreaRect.top + scrollArea.scrollTop

  return clampTalkTaskOutputScrollTop(
    scrollArea,
    elementTopInsideScrollArea - topReservePx,
  )
}

function TalkTaskFileStage({
  fileOnStage,
  fileViewerExpanded,
  composerDockHeight,
  openCard,
  workspaceRoot,
  onCloseFileView,
  onRequestEscape,
  onCloseStage,
  onOpenFileOnStage,
  onDownloadFile,
  onShowFileInFolder,
  onDeleteFile,
  onRenameFile,
  onFileViewerExpandedChange,
}: {
  fileOnStage: string
  fileViewerExpanded: boolean
  composerDockHeight: number
  openCard: TalkTaskCard | null
  workspaceRoot: string | null
  onCloseFileView: () => void
  onRequestEscape: () => void
  onCloseStage: () => void
  onOpenFileOnStage: (path: string) => void
  onDownloadFile: (path: string) => void
  onShowFileInFolder: (path: string) => void
  onDeleteFile: (path: string) => void
  onRenameFile: (path: string, nextName: string) => Promise<string | null>
  onFileViewerExpandedChange: Dispatch<SetStateAction<boolean>>
}) {
  const locationActionLabel = getWorkspaceFileLocationActionLabel()
  const reserveMacWindowControls = fileViewerExpanded && isMacDesktopPlatform()
  const fileStageControls = (
    <div className="flex shrink-0 items-center gap-1">
      <StageOptionsMenu
        label="File options"
        actions={[
          {
            label: 'Download',
            onSelect: () => onDownloadFile(fileOnStage),
          },
          {
            label: locationActionLabel,
            onSelect: () => onShowFileInFolder(fileOnStage),
          },
          {
            label: 'Delete file',
            tone: 'danger',
            onSelect: () => onDeleteFile(fileOnStage),
          },
        ]}
      />
      <button
        type="button"
        onClick={() => onFileViewerExpandedChange((current) => !current)}
        className="grid size-8 place-items-center rounded-full text-[color:var(--talk-foreground-text-subtle)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)]"
        aria-label={fileViewerExpanded ? 'Collapse viewer' : 'Expand viewer'}
        title={fileViewerExpanded ? 'Collapse viewer' : 'Expand viewer'}
      >
        {fileViewerExpanded ? (
          <Minimize2 className="size-4" />
        ) : (
          <Maximize2 className="size-4" />
        )}
      </button>
      <button
        type="button"
        onClick={onCloseStage}
        className="grid size-8 place-items-center rounded-full text-[color:var(--talk-foreground-text-subtle)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)]"
        aria-label="Close file"
        title="Close file"
      >
        <X className="size-4" />
      </button>
    </div>
  )

  return (
    <div
      key={fileOnStage}
      className="marble-fade-in flex min-h-0 flex-1 flex-col"
      style={
        composerDockHeight > 0
          ? { paddingBottom: `${composerDockHeight}px` }
          : undefined
      }
    >
      <div className="min-h-0 flex-1 overflow-hidden">
        <StandaloneFileViewer
          path={fileOnStage}
          workspaceRoot={workspaceRoot}
          onSelectPath={onOpenFileOnStage}
          onRenamePath={onRenameFile}
          onRequestEscape={onRequestEscape}
          headerLeading={
            reserveMacWindowControls || openCard ? (
              <>
                {reserveMacWindowControls ? (
                  <span aria-hidden="true" className="w-24 shrink-0" />
                ) : null}
                {openCard ? (
                  <button
                    type="button"
                    onClick={onCloseFileView}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium text-[color:var(--talk-foreground-text-subtle)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)]"
                    aria-label="Back to task output"
                    title="Back to task output"
                  >
                    <ArrowLeft className="size-4" />
                    <span>Back</span>
                  </button>
                ) : null}
              </>
            ) : undefined
          }
          headerTrailing={fileStageControls}
        />
      </div>
    </div>
  )
}

const TalkTaskOutputStage = memo(function TalkTaskOutputStage({
  openCard,
  metadataPending,
  openCardTools,
  availableToolGroups,
  openCardThread,
  composerDockHeight,
  appearanceMode,
  transcriptPending,
  taskSubmitScrollRequest,
  chatSearchScrollTarget,
  onChatSearchScrollHandled,
  getInitialScrollTop,
  workspaceRoot,
  workspaceFiles,
  saveTaskBusy,
  saveTaskMessage,
  saveTaskMessageTone,
  onCloseStage,
  onSaveOpenTask,
  onRemoveOpenTaskCard,
  onTaskSubmitScrollComplete,
  onTaskOutputScrollTopChange,
  onOpenFileOnStage,
  onSubmitImageRefinement,
}: {
  openCard: TalkTaskCard
  metadataPending: boolean
  openCardTools: ToolGroup[]
  availableToolGroups: ToolGroup[]
  openCardThread: TalkTaskPanelThread | null
  composerDockHeight: number
  appearanceMode: AppearanceMode
  transcriptPending: boolean
  taskSubmitScrollRequest: TalkTaskSubmitScrollRequest | null
  chatSearchScrollTarget?: ChatSearchMatchTarget | null
  onChatSearchScrollHandled?: (target: ChatSearchMatchTarget) => void
  getInitialScrollTop: (cardId: string) => number | null
  workspaceRoot: string | null
  workspaceFiles: WorkspaceEntry[]
  saveTaskBusy: boolean
  saveTaskMessage: string
  saveTaskMessageTone: 'idle' | 'success' | 'error'
  onCloseStage: () => void
  onSaveOpenTask: () => void
  onRemoveOpenTaskCard: () => void
  onTaskSubmitScrollComplete: (requestId: number) => void
  onTaskOutputScrollTopChange: (cardId: string, scrollTop: number) => void
  onOpenFileOnStage: (path: string) => void
  onSubmitImageRefinement?: (
    card: TalkTaskCard,
    request: ArtifactImageRefinementRequest,
  ) => Promise<boolean> | boolean
}) {
  const scrollAreaRef = useRef<HTMLDivElement | null>(null)
  const submitScrollFrameRef = useRef<number | null>(null)
  const chatSearchScrollFrameRef = useRef<number | null>(null)
  const chatSearchScrollObserverRef = useRef<MutationObserver | null>(null)
  const restoredScrollCardIdRef = useRef<string | null>(null)
  const submitScrollHandledRef = useRef(false)
  const [jumpToLatestVisible, setJumpToLatestVisible] = useState(false)
  const turnCount = openCardThread?.turns.length ?? 0
  const threadAvailable = openCardThread !== null
  const latestTurn = turnCount > 0 ? openCardThread?.turns[turnCount - 1] : null
  const customWidgetContext = openCardThread?.turns.find(
    (turn) => turn.taskContext?.source === 'custom_widget',
  )?.taskContext?.customWidget
  const bottomReservePx = latestTurn?.status === 'running'
    ? TALK_TASK_SUBMIT_RESERVE_PX
    : 16
  const saveTaskOutputScrollState = useCallback(
    (scrollArea: HTMLDivElement) => {
      const isAtBottom = isScrollAreaScrolledToBottom(scrollArea)
      onTaskOutputScrollTopChange(openCard.cardId, scrollArea.scrollTop)
      setJumpToLatestVisible(!isAtBottom)
      return isAtBottom
    },
    [onTaskOutputScrollTopChange, openCard.cardId],
  )

  const jumpToLatestMessage = useCallback(() => {
    const scrollArea = scrollAreaRef.current
    if (!scrollArea) {
      return
    }

    scrollArea.scrollTop = getScrollAreaBottomScrollTop(scrollArea)
    onTaskOutputScrollTopChange(openCard.cardId, scrollArea.scrollTop)
    setJumpToLatestVisible(false)
  }, [onTaskOutputScrollTopChange, openCard.cardId])

  useLayoutEffect(() => {
    if (!openCardThread) {
      return
    }

    if (
      restoredScrollCardIdRef.current === openCard.cardId ||
      taskSubmitScrollRequest?.cardId === openCard.cardId ||
      chatSearchScrollTarget?.threadId === openCard.threadRootId ||
      submitScrollHandledRef.current
    ) {
      return
    }

    const scrollArea = scrollAreaRef.current
    if (!scrollArea) {
      return
    }

    const initialScrollTop = getInitialScrollTop(openCard.cardId)
    const nextScrollTop = clampTalkTaskOutputScrollTop(
      scrollArea,
      initialScrollTop ?? getScrollAreaBottomScrollTop(scrollArea),
    )
    scrollArea.scrollTop = nextScrollTop
    saveTaskOutputScrollState(scrollArea)
    restoredScrollCardIdRef.current = openCard.cardId
  }, [
    getInitialScrollTop,
    openCard.cardId,
    openCard.threadRootId,
    openCardThread,
    saveTaskOutputScrollState,
    chatSearchScrollTarget,
    taskSubmitScrollRequest,
  ])

  useLayoutEffect(() => {
    const target = chatSearchScrollTarget
    if (
      !target ||
      target.threadId !== openCard.threadRootId ||
      !openCardThread
    ) {
      return
    }

    if (chatSearchScrollFrameRef.current !== null) {
      window.cancelAnimationFrame(chatSearchScrollFrameRef.current)
      chatSearchScrollFrameRef.current = null
    }
    if (chatSearchScrollObserverRef.current) {
      chatSearchScrollObserverRef.current.disconnect()
      chatSearchScrollObserverRef.current = null
    }

    const scrollToTarget = (scrollArea: HTMLDivElement) => {
      const targetElement = findChatSearchScrollTargetElement({
        scrollArea,
        target,
        turnSelector: '[data-talk-task-turn]',
        turnIdAttribute: 'data-talk-task-turn-id',
      })

      if (!targetElement) {
        return false
      }

      const nextScrollTop = getTalkTaskElementScrollTop({
        scrollArea,
        element: targetElement,
        topReservePx: 20,
      })

      scrollArea.scrollTop = nextScrollTop
      saveTaskOutputScrollState(scrollArea)
      onChatSearchScrollHandled?.(target)
      return true
    }

    chatSearchScrollFrameRef.current = window.requestAnimationFrame(() => {
      const scrollArea = scrollAreaRef.current
      if (!scrollArea) {
        chatSearchScrollFrameRef.current = null
        return
      }

      if (scrollToTarget(scrollArea)) {
        chatSearchScrollFrameRef.current = null
        return
      }

      const observer = new MutationObserver(() => {
        if (!scrollToTarget(scrollArea)) {
          return
        }

        observer.disconnect()
        if (chatSearchScrollObserverRef.current === observer) {
          chatSearchScrollObserverRef.current = null
        }
      })
      observer.observe(scrollArea, { childList: true, subtree: true })
      chatSearchScrollObserverRef.current = observer
      chatSearchScrollFrameRef.current = null
    })

    return () => {
      if (chatSearchScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(chatSearchScrollFrameRef.current)
        chatSearchScrollFrameRef.current = null
      }
      if (chatSearchScrollObserverRef.current) {
        chatSearchScrollObserverRef.current.disconnect()
        chatSearchScrollObserverRef.current = null
      }
    }
  }, [
    chatSearchScrollTarget,
    onChatSearchScrollHandled,
    openCard.cardId,
    openCard.threadRootId,
    openCardThread,
    saveTaskOutputScrollState,
    turnCount,
  ])

  useLayoutEffect(() => {
    const request = taskSubmitScrollRequest
    if (
      !request ||
      request.cardId !== openCard.cardId ||
      turnCount < request.minTurnCount
    ) {
      return
    }

    if (submitScrollFrameRef.current !== null) {
      window.cancelAnimationFrame(submitScrollFrameRef.current)
      submitScrollFrameRef.current = null
    }

    submitScrollFrameRef.current = window.requestAnimationFrame(() => {
      const scrollArea = scrollAreaRef.current
      const promptElements = scrollArea?.querySelectorAll<HTMLElement>(
        '[data-talk-task-user-message]',
      )
      const latestPromptElement = promptElements?.[promptElements.length - 1]

      if (scrollArea && latestPromptElement) {
        const nextScrollTop = getTalkTaskPromptReserveScrollTop({
          scrollArea,
          promptElement: latestPromptElement,
          reservePx: TALK_TASK_SUBMIT_RESERVE_PX,
        })

        scrollArea.scrollTop = nextScrollTop
        onTaskOutputScrollTopChange(openCard.cardId, nextScrollTop)
        setJumpToLatestVisible(false)
        submitScrollHandledRef.current = true
        onTaskSubmitScrollComplete(request.requestId)
      }

      submitScrollFrameRef.current = null
    })

    return () => {
      if (submitScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(submitScrollFrameRef.current)
        submitScrollFrameRef.current = null
      }
    }
  }, [
    onTaskSubmitScrollComplete,
    onTaskOutputScrollTopChange,
    openCard.cardId,
    taskSubmitScrollRequest,
    turnCount,
  ])

  useLayoutEffect(() => {
    if (!threadAvailable) {
      return
    }

    const scrollArea = scrollAreaRef.current
    return () => {
      if (scrollArea) {
        onTaskOutputScrollTopChange(openCard.cardId, scrollArea.scrollTop)
      }
    }
  }, [onTaskOutputScrollTopChange, openCard.cardId, threadAvailable])

  useEffect(() => {
    if (!threadAvailable) {
      return
    }

    const scrollArea = scrollAreaRef.current
    const scrollContent = scrollArea?.firstElementChild
    if (!scrollArea || !scrollContent) {
      return
    }

    const resizeObserver = new ResizeObserver(() => {
      saveTaskOutputScrollState(scrollArea)
    })

    resizeObserver.observe(scrollArea)
    resizeObserver.observe(scrollContent)

    return () => {
      resizeObserver.disconnect()
    }
  }, [openCard.cardId, saveTaskOutputScrollState, threadAvailable])

  return (
    <div
      className="marble-fade-in flex min-h-0 flex-1 flex-col pb-7 pt-6"
      style={
        composerDockHeight > 0
          ? { paddingBottom: `${composerDockHeight}px` }
          : undefined
      }
    >
      <div className="flex items-start justify-between gap-3 px-7">
        <div className="min-w-0">
          <h2 className={TALK_TASK_STAGE_TITLE_CLASS_NAME}>
            {metadataPending ? (
              <span className="block w-64" aria-label="Generating task title">
                <span className="block h-6 w-48 animate-pulse rounded-full bg-[color:var(--talk-foreground-inner-background-hover)]" />
              </span>
            ) : openCard.label}
          </h2>
          <TalkTaskToolIcons
            tools={openCardTools}
            className="mt-3"
          />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <StageOptionsMenu
            label="Task options"
            actions={[
              {
                label: saveTaskBusy ? 'Creating...' : 'Create shortcut',
                disabled: saveTaskBusy || !openCardThread,
                onSelect: onSaveOpenTask,
              },
              {
                label: 'Remove card',
                tone: 'danger',
                onSelect: onRemoveOpenTaskCard,
              },
            ]}
          />
          <button
            type="button"
            onClick={onCloseStage}
            className="grid size-8 place-items-center rounded-full text-[color:var(--talk-foreground-text-subtle)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)]"
            aria-label="Close task output"
            title="Close task output"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {saveTaskMessage ? (
        <p
          className={`mt-2 px-7 text-[11px] leading-5 ${
            saveTaskMessageTone === 'error'
              ? 'text-[#ff7b7b]'
              : saveTaskMessageTone === 'success'
                ? 'text-[#9ccfba]'
                : 'text-[color:var(--talk-foreground-text-subtle)]'
          }`}
        >
          {saveTaskMessage}
        </p>
      ) : null}

      <div
        ref={scrollAreaRef}
        data-talk-task-output-scroll-area="true"
        className="mt-4 min-h-0 flex-1 overflow-y-auto border-t border-[color:var(--talk-foreground-inner-border)] px-7 pb-4 pt-5"
        onScroll={(event) => saveTaskOutputScrollState(event.currentTarget)}
      >
        {openCardThread ? (
          <div
            className="space-y-6"
            style={{ paddingBottom: `${bottomReservePx}px` }}
          >
            {customWidgetContext ? (
              <div className="rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] px-3 py-2 text-[11px] leading-4 text-[color:var(--talk-foreground-text-subtle)]">
                <span className="font-medium text-[color:var(--talk-foreground-text)]">
                  From {customWidgetContext.widgetName}
                </span>
                <span className="ml-1.5">
                  Widget snapshot {formatCustomWidgetSnapshotTime(customWidgetContext.result.updatedAt)}
                </span>
              </div>
            ) : null}
            {openCardThread.turns.map((turn) => (
              <TalkTaskTurnStream
                key={turn.id}
                availableToolGroups={availableToolGroups}
                appearanceMode={appearanceMode}
                isLatestTurn={turn.id === latestTurn?.id}
                onOpenFileOnStage={onOpenFileOnStage}
                onSubmitImageRefinement={onSubmitImageRefinement
                  ? (request) => onSubmitImageRefinement(openCard, request)
                  : undefined
                }
                toolGroups={openCardTools}
                turn={turn}
                workspaceRoot={workspaceRoot}
                workspaceFiles={workspaceFiles}
              />
            ))}
          </div>
        ) : (
          <div
            className="flex items-center gap-2 text-xs text-[color:var(--talk-foreground-text-subtle)]"
            aria-live="polite"
          >
            <LoaderCircle className="size-3.5 animate-spin" />
            {transcriptPending ? 'Opening...' : 'Starting...'}
          </div>
        )}
      </div>
      <JumpToLatestButton
        visible={jumpToLatestVisible}
        onClick={jumpToLatestMessage}
      />
    </div>
  )
})

export function TalkTaskToolIcons({
  tools,
  instructions = [],
  className,
  compact = false,
  message = false,
  limit,
  instructionTestId = 'talk-draft-instruction-tag',
}: {
  tools: ToolGroup[]
  instructions?: TalkTaskCardInstruction[]
  className: string
  compact?: boolean
  message?: boolean
  limit?: number
  instructionTestId?: string
}) {
  const hasItems = tools.length > 0 || instructions.length > 0
  const visibleTools = typeof limit === 'number' ? tools.slice(0, limit) : tools

  return (
    <div
      className={`${className} flex items-center ${
        message
          ? 'h-7 flex-nowrap gap-2 rounded-full border border-[color:var(--talk-foreground-inner-border)] px-2.5'
          : compact
            ? 'min-h-0 flex-nowrap gap-1'
            : 'min-h-8 flex-wrap gap-2'
      }`}
      aria-label={hasItems ? 'Task tools and instructions' : undefined}
      aria-hidden={hasItems ? undefined : true}
    >
      {visibleTools.map((tool) => (
        <span key={tool.id} className="relative">
          <AppGroupIcon
            name={tool.name}
            iconUrl={getTalkToolIconUrl(tool.iconUrl)}
            iconName={tool.iconName}
            className={`object-contain ${
              message
                ? 'size-[18px]'
                : compact
                  ? 'size-[18px] rounded border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] p-0.5'
                  : 'size-8 rounded-lg border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] p-1.5'
            }`}
          />
        </span>
      ))}
      <TalkInstructionBadges
        instructions={instructions}
        testId={instructionTestId}
        iconOnly={message}
      />
    </div>
  )
}

function TalkInstructionBadges({
  instructions,
  className = '',
  testId,
  iconOnly = false,
}: {
  instructions: TalkTaskCardInstruction[]
  className?: string
  testId: string
  iconOnly?: boolean
}) {
  if (instructions.length === 0) {
    return null
  }

  if (iconOnly) {
    return (
      <div className={`${className} flex items-center gap-2`}>
        {instructions.map((instruction) => (
          <span
            key={instruction.name}
            title={instruction.displayName}
            aria-label={instruction.displayName}
            className="inline-flex size-[18px] items-center justify-center"
            data-testid={testId}
          >
            <ScrollText
              className="size-3.5 text-[#7aacca]"
              strokeWidth={1.7}
              aria-hidden="true"
            />
          </span>
        ))}
      </div>
    )
  }

  return (
    <div className={`${className} flex flex-wrap gap-2`}>
      {instructions.map((instruction) => (
        <span
          key={instruction.name}
          title={instruction.displayName}
          className="inline-flex h-8 max-w-[240px] items-center gap-2 rounded-lg border border-[rgba(122,172,202,0.45)] bg-[rgba(122,172,202,0.10)] px-2.5 text-[color:var(--talk-foreground-text)]"
          data-testid={testId}
        >
          <ScrollText
            className="size-3.5 shrink-0 text-[#7aacca]"
            strokeWidth={1.7}
            aria-hidden="true"
          />
          <span className="truncate text-[11px] font-medium">
            {instruction.displayName}
          </span>
        </span>
      ))}
    </div>
  )
}

type StageOptionsMenuAction = {
  label: string
  disabled?: boolean
  tone?: 'normal' | 'danger'
  onSelect: () => void
}

export function StageOptionsMenu({
  label,
  focusComposerOnType = false,
  actions,
}: {
  label: string
  focusComposerOnType?: boolean
  actions: StageOptionsMenuAction[]
}) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) {
      return
    }

    function handleDocumentPointerDown(event: PointerEvent) {
      const target = event.target
      if (target instanceof Node && menuRef.current?.contains(target)) {
        return
      }

      setOpen(false)
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown, true)

    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
    }
  }, [open])

  return (
    <div ref={menuRef} className="relative select-none">
      <button
        type="button"
        data-focus-composer-on-type={
          focusComposerOnType && !open ? 'true' : undefined
        }
        onClick={() => setOpen((current) => !current)}
        className={`grid size-8 select-none place-items-center rounded-full text-[color:var(--talk-foreground-text-subtle)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] ${
          open
            ? 'bg-[color:var(--talk-foreground-inner-background-hover)] text-[color:var(--talk-foreground-text)]'
            : ''
        }`}
        aria-label={label}
        title={label}
        aria-expanded={open}
      >
        <EllipsisVertical className="size-4" />
      </button>

      {open ? (
        <div className="absolute right-0 top-9 z-20 min-w-36 select-none rounded-2xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-active-card-background)] p-1.5 shadow-[0_16px_34px_var(--talk-foreground-shadow)]">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              disabled={action.disabled}
              onClick={() => {
                setOpen(false)
                action.onSelect()
              }}
              className={`flex h-8 w-full select-none items-center rounded-xl px-2.5 text-left text-[12px] font-medium transition disabled:cursor-not-allowed disabled:opacity-45 ${
                action.tone === 'danger'
                  ? 'text-[color:var(--talk-card-danger-text)] hover:bg-[color:var(--talk-card-danger-background)] hover:text-[color:var(--talk-card-danger-text-hover)]'
                  : 'text-[color:var(--talk-foreground-text-muted)] hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)]'
              }`}
            >
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function TalkPromptSkeleton() {
  return (
    <div className="px-7 pt-5" aria-hidden="true">
      <div className="space-y-3">
        <div className="h-3 w-[88%] animate-pulse rounded-full bg-[color:var(--talk-foreground-inner-background-hover)]" />
        <div className="h-3 w-[72%] animate-pulse rounded-full bg-[color:var(--talk-foreground-inner-background-hover)]" />
        <div className="h-3 w-[80%] animate-pulse rounded-full bg-[color:var(--talk-foreground-inner-background)]" />
      </div>
    </div>
  )
}

function TalkDraftTaskActions({
  runBusy = false,
  runDisabled,
  onRunTask,
}: {
  runBusy?: boolean
  runDisabled: boolean
  onRunTask?: () => void
}) {
  return (
    <div className="mt-3">
      <button
        type="button"
        disabled={runDisabled}
        onClick={onRunTask}
        className={`inline-flex h-11 w-full min-w-0 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold backdrop-blur-xl transition disabled:opacity-60 ${PRIMARY_CTA_CLASS}`}
      >
        {runBusy ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <Play className="size-4" />
        )}
        {runBusy ? 'Starting...' : 'Run this task'}
      </button>
    </div>
  )
}

function TalkPreparingTaskStage({
  draft,
  onDismissTask,
}: {
  draft: TalkTaskPreparingDraft
  onDismissTask: () => void
}) {
  return (
    <div className="marble-fade-in flex h-full min-h-0 w-full flex-col overflow-hidden pb-[46px] pt-10">
      <div className="flex items-start justify-between gap-3 px-7">
        <div className="min-w-0 flex-1">
          {draft.error ? (
            <h2 className="font-serif text-2xl leading-tight tracking-[-0.02em] text-[color:var(--talk-foreground-text)]">
              Could not prepare task
            </h2>
          ) : (
            <div
              className="h-8 w-[72%] animate-pulse rounded-full bg-[color:var(--talk-foreground-inner-background-hover)]"
              aria-hidden="true"
            />
          )}
        </div>
        <button
          type="button"
          onClick={onDismissTask}
          className="grid size-8 shrink-0 place-items-center rounded-full text-[color:var(--talk-foreground-text-subtle)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)]"
          aria-label="Dismiss task"
          title="Dismiss task"
        >
          <X className="size-4" />
        </button>
      </div>

      {draft.error ? (
        <p className="mt-3 px-7 text-sm leading-6 text-[color:var(--talk-foreground-text-muted)]">
          The held item is still saved in Holding.
        </p>
      ) : (
        <div className="mt-4 px-7" aria-hidden="true">
          <div className="h-4 w-[82%] animate-pulse rounded-full bg-[color:var(--talk-foreground-inner-background-hover)]" />
        </div>
      )}

      <div className="mt-4 min-h-0 flex-1 overflow-hidden border-t border-[color:var(--talk-foreground-inner-border)]">
        {draft.error ? (
          <div className="px-7 pt-5">
            <div className="rounded-2xl border border-red-300/25 bg-red-300/10 px-4 py-3 text-[13px] leading-6 text-[#ffd7d7]">
              {draft.error}
            </div>
          </div>
        ) : (
          <TalkPromptSkeleton />
        )}
      </div>

      <div className="shrink-0 border-t border-[color:var(--talk-foreground-inner-border)] px-7 pt-4">
        <TalkDraftTaskActions
          runDisabled
        />
      </div>
    </div>
  )
}

function TalkDraftTaskStage({
  appearanceMode,
  task,
  taskTools,
  taskInstructionSkills,
  taskDocument,
  taskDocumentLoading,
  taskStarting,
  thinking,
  onTaskDocumentChange,
  onDismissTask,
  onRunTask,
}: {
  appearanceMode: AppearanceMode
  task: TalkTaskDraft
  taskTools: ToolGroup[]
  taskInstructionSkills: TalkTaskCardInstruction[]
  taskDocument: WorkflowPromptDocument | null
  taskDocumentLoading: boolean
  taskStarting: boolean
  thinking: boolean
  onTaskDocumentChange: (
    document: WorkflowPromptDocument,
    compiledPrompt: string,
  ) => void
  onDismissTask: () => void
  onRunTask: () => void
}) {
  const attachedFiles = task.attachedFiles ?? []
  const attachedImages = useMemo(
    () =>
      (task.displayAttachments ?? []).filter(
        (attachment) => attachment.source === 'pasted-chat-image',
      ),
    [task.displayAttachments],
  )
  const imagePreviewById = useTalkImagePreviewUrls(attachedImages)
  const hasFilesSection = attachedFiles.length > 0 || attachedImages.length > 0

  return (
    <div
      data-talk-draft-task-stage="true"
      className="marble-fade-in flex h-full min-h-0 w-full flex-col overflow-hidden pb-[46px] pt-10"
    >
      <div className="flex shrink-0 items-start justify-between gap-3 px-7">
        <div>
          <h2 className="font-serif text-2xl leading-tight tracking-[-0.02em] text-[color:var(--talk-foreground-text)]">
            {task.label}
          </h2>
        </div>
        <button
          type="button"
          disabled={thinking}
          onClick={onDismissTask}
          className="grid size-8 shrink-0 place-items-center rounded-full text-[color:var(--talk-foreground-text-subtle)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)] disabled:opacity-50"
          aria-label="Dismiss task"
          title="Dismiss task"
        >
          <X className="size-4" />
        </button>
      </div>

      {task.summary ? (
        <p className="mt-3 shrink-0 px-7 text-sm leading-6 text-[color:var(--talk-foreground-text-muted)]">
          {task.summary}
        </p>
      ) : null}

      <TalkTaskToolIcons
        tools={taskTools}
        instructions={taskInstructionSkills}
        className="mt-3 shrink-0 px-7"
      />

      <div className="mt-4 flex min-h-0 flex-1 overflow-hidden border-t border-[color:var(--talk-foreground-inner-border)]">
        {taskDocumentLoading ? (
          <div className="min-h-0 flex-1 overflow-hidden">
            <TalkPromptSkeleton />
          </div>
        ) : taskDocument ? (
          <div
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            inert={thinking ? true : undefined}
          >
            <WorkflowPromptDocumentEditor
              document={taskDocument}
              size="compact"
              onChange={onTaskDocumentChange}
            />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-6 pt-4">
            <p className="whitespace-pre-wrap text-[13px] leading-6 text-[color:var(--talk-foreground-text-muted)]">
              {task.prompt}
            </p>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-[color:var(--talk-foreground-inner-border)] px-7 pt-4">
        {hasFilesSection ? (
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[color:var(--talk-foreground-text-subtle)]">
              Files
            </p>
            <div className="flex min-w-0 flex-wrap justify-end gap-1.5">
              {attachedFiles.map((file) => (
                <span
                  key={file.relativePath}
                  title={file.relativePath}
                  className="inline-flex h-8 max-w-[190px] items-center gap-1.5 rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] px-2.5 text-[color:var(--talk-foreground-text-muted)]"
                >
                  {file.type === 'directory' ? (
                    <FolderOpen
                      className="size-4 shrink-0 text-[#7aacca]"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  ) : (
                    <WorkspaceFileIcon
                      path={file.relativePath}
                      className="size-4 shrink-0"
                    />
                  )}
                  <span className="min-w-0 truncate text-[11px] font-medium text-[color:var(--talk-foreground-text)]">
                    {file.fileName}
                  </span>
                </span>
              ))}
              {attachedImages.map((attachment) => {
                const previewUrl = imagePreviewById.get(attachment.id)

                return (
                  <span
                    key={attachment.id}
                    title={attachment.displayName}
                    className="inline-flex h-14 w-20 shrink-0 items-center justify-center rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] p-1 text-[color:var(--talk-foreground-text-muted)]"
                  >
                    {previewUrl ? (
                      <ImagePreviewButton
                        appearanceMode={appearanceMode}
                        src={previewUrl}
                        name={attachment.displayName}
                        buttonClassName="h-full w-full cursor-zoom-in rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
                        imageClassName="h-full w-full rounded-lg object-cover"
                      />
                    ) : (
                      <LoaderCircle
                        className="size-4 animate-spin text-[color:var(--talk-foreground-text-subtle)]"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                )
              })}
            </div>
          </div>
        ) : null}

        <TalkDraftTaskActions
          runBusy={taskStarting}
          runDisabled={
            taskStarting ||
            thinking
          }
          onRunTask={onRunTask}
        />
      </div>
    </div>
  )
}
