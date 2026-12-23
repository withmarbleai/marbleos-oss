import { useComposioConnectionActions } from './talk-mode/use-composio-connection-actions'
import {
  Check,
  CheckCircle2,
  ChevronDown,
  FolderOpen,
  House,
  Layers2,
  Lightbulb,
  LoaderCircle,
  MessageSquareText,
  Minus,
  Palette,
  Pencil,
  ScrollText,
  Plus,
  Settings,
  TriangleAlert,
  X,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type CSSProperties,
  type Dispatch,
  type DragEvent as ReactDragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type SetStateAction,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import { createPortal } from 'react-dom'
import type { ProcessedItem } from './chat-event-stream'
import {
  PROBING_BUBBLE_KEYFRAMES_CSS,
  TasteBoardQuestionBubble,
} from './question-bubble'
import {
  createTasteBoardBubble,
  type TasteBoardBubble,
} from './taste-board-bubbles'
import {
  buildWorkflowPromptDocument,
  compileWorkflowPromptDocument,
  type WorkflowPromptDocument,
} from '../lib/workflow-prompt-document'
import type {
  ArtifactImageRefinementRequest,
  WorkflowArtifactImageRefinementRequest,
} from '../lib/artifact-image-refinement-prompt'
import {
  buildTalkAttachedFileFromWorkspaceEntry,
  dataTransferHasWorkspaceFile,
  getTalkImportedRootEntries,
  mergeTalkAttachedFiles,
  parseDroppedWorkspaceFilePath,
  removeTalkAttachedFilesByPath,
} from '../lib/talk-mode-file-attachments'
import {
  dataTransferHasTalkTool,
  parseDroppedTalkToolId,
} from '../lib/talk-mode-tool-drag'
import { doesTalkTaskCompletionNeedAttention } from '../lib/talk-mode-announcements'
import {
  TalkTaskToolIcons,
  TalkTaskPanel,
  type TalkSettingsPanelProps,
  type TalkSidePanelView,
} from './talk-mode/task-panel'
import {
  TalkTaskCardGroupView,
} from './talk-mode/task-card-group'
import {
  getTalkTaskCardGroup,
  pointIsInsideRect,
  TALK_TASK_GROUP_DROP_INSET_PX,
  TALK_TASK_GROUP_HEIGHT_PX,
  TALK_TASK_GROUP_WIDTH_PX,
  type TalkTaskCardGroup,
  type TalkTaskCardGroupDragPreview,
  type TalkTaskCardGroupDragState,
  type TalkTaskCardGroupItem,
} from './talk-mode/task-card-group-model'
import { cancelHallwayGeneration } from './hallway-mode/cancel-generation'
import { HallwayMode } from './hallway-mode/hallway-mode'
import { useHallwayController } from './hallway-mode/use-hallway-controller'
import {
  hallwayIntentionsToDocument,
  type HallwayActionPanelState,
  type HallwayIntentionItem,
  type HallwayTaskDraft,
} from './hallway-mode/model'
import {
  getTalkTaskComposerMaxWidth,
  getTalkTaskStageBottomOffset,
  getTalkTaskStageDockedComposerHeight,
  TALK_TASK_STAGE_DOCKED_BOTTOM_OFFSET_PX,
  TALK_TASK_STAGE_TOP_OFFSET_PX,
} from './talk-mode/task-stage-layout'
import type { ChatSearchMatchTarget } from './chat-search'
import {
  getConnectedApifyActorGroupId,
  hasToolProviderKey,
  orbGroups,
  type OrbItem,
  type ToolGroup,
} from './apps-panel-model'
import { AppGroupIcon } from './app-group-icon'
import { useTypeToFocusComposer } from './use-type-to-focus-composer'
import { SelectedInstructionTags } from './instruction-slash-picker'
import { ImagePreviewButton } from './talk-mode/image-preview'
import { useAmbientSuggestionRotation } from './use-ambient-suggestion-rotation'
import {
  buildTalkAvailableToolsForGroups,
  buildTalkExecutionToolsFromMcpServerStatuses,
  buildTalkSuggestedToolsFromMcpServers,
} from '../../shared/talk-tool-capabilities.js'
import {
  attachTalkTaskDiscussion,
  createTalkTaskContext,
  extendTalkTaskContext,
  hydrateTalkTaskDiscussion,
} from '../prompts/talk-task-context'
import { TalkToolWidget } from './talk-mode/widgets/tools-widget'
import {
  TalkToolInventory,
  type TalkToolInventoryOriginRect,
} from './talk-mode/widgets/tool-inventory'
import {
  getTalkPinnedToolPresentation,
  getTalkToolIconUrl,
  loadTalkCachedMcpToolGroups,
  loadTalkPinnedToolIds,
  mergeTalkCachedMcpToolGroups,
  pinAvailableTalkTools,
  pinTalkTool,
  saveTalkCachedMcpToolGroups,
  saveTalkPinnedToolIds,
  type TalkCachedMcpToolGroup,
  unpinTalkTool,
  updateTalkCachedMcpToolGroups,
} from './talk-mode/widgets/tool-inventory-model'
import { IntegrationPicker } from './talk-mode/integration-picker'
import {
  buildConnectedComposioToolGroups,
  getComposioToolGroupId,
} from './talk-mode/integration-picker-model'
import { useComposioConnections } from './talk-mode/use-composio-connections'
import {
  getTalkToolWidgetHeight,
  TALK_TOOL_WIDGET_INITIAL_TOP_PX,
  TALK_TOOL_WIDGET_INSET_PX,
  TALK_TOOL_WIDGET_WIDTH_PX,
} from './talk-mode/widgets/tools-widget-layout'
import {
  getDisplayedTalkToolWidgetExpanded,
  getTalkToolShortcutIndex,
  isTalkToolShortcutModifierActive,
} from './talk-mode/widgets/tools-widget-shortcuts'
import {
  TalkFilesWidget,
} from './talk-mode/widgets/files-widget'
import {
  TalkHoldingWidget,
} from './talk-mode/widgets/holding-widget'
import {
  getTalkHoldingWidgetHeight,
  TALK_HOLDING_WIDGET_INITIAL_TOP_PX,
  TALK_HOLDING_WIDGET_INSET_PX,
  TALK_HOLDING_WIDGET_WIDTH_PX,
} from './talk-mode/widgets/holding-widget-layout'
import { getTalkOpeningReply } from './talk-mode/opening-copy'
import {
  SavedTasksDrawer,
  type SavedTask,
} from './talk-mode/saved-tasks-drawer'
import type { SavedTaskPreviewTask } from './talk-mode/saved-task-preview'
import {
  getTalkFilesWidgetEntries,
  getTalkFilesWidgetParentFolderPath,
} from './talk-mode/widgets/files-widget-model'
import {
  getTalkFilesWidgetHeight,
  TALK_FILES_WIDGET_INITIAL_TOP_PX,
  TALK_FILES_WIDGET_INSET_PX,
  TALK_FILES_WIDGET_WIDTH_PX,
} from './talk-mode/widgets/files-widget-layout'
import { TalkCustomFeedWidgetsLayer } from './talk-mode/widgets/custom-feed-widgets-layer'
import type { CustomWidgetTaskPromotionInput } from './talk-mode/widgets/custom-widget-task-promotion'
import {
  TALK_REPLY_CAPTION_SIDE_INSET_PX,
  TALK_REPLY_CAPTION_SIDE_WIDTH_PX,
  TalkReplyCaption,
} from './talk-mode/reply-caption'
import {
  extractPastedTalkImageFiles,
  TALK_PASTED_IMAGE_LIMIT,
} from './talk-mode/conversation-input'
import {
  TalkComposerTextInput,
  type TalkComposerTextControl,
} from './talk-mode/conversation-ui'
import { useHoldingDiscussionState } from './talk-mode/holding-discussion-state'
import { useAnimationFramePreview } from './talk-mode/use-animation-frame-preview'
import {
  advanceTalkBoardSwipe,
  createTalkBoardSwipeState,
} from './talk-mode/board-swipe'
import {
  getTalkThemeStyle,
  TALK_CARD_FOREGROUND_STYLE,
} from './talk-mode/theme'
import { TalkPalettePanel } from './talk-mode/palette-panel'
import {
  DEFAULT_TALK_PROTOTYPE_PALETTE,
  getTalkPrototypePalette,
  TALK_PROTOTYPE_PALETTE_CSS_VARIABLES,
  type TalkPrototypePalette,
} from './talk-mode/palette-model'
import {
  createTalkSessionMemoryContextState,
} from './talk-mode/session-memory'
import { WorkspaceFileIcon } from './workspace-file-icon'
import { getTalkTaskCardActivitySignature } from '../lib/talk-mode-state-persistence'
import { filterAmbientWorkspaceFilesForIdeas } from '../lib/workspace-idea-context'
import { MARBLE_OUTPUT_DIRECTORY } from '../../shared/marble-output-paths.js'
import {
  buildVisibleTextFromAssistantMessages,
  markdownToVisibleText,
  stripResultOutputMarkup,
} from '../../shared/result-output.js'
import { useExternalFileDrop } from './use-external-file-drop'
import { buildWorkspaceTreeContext } from './files-panel-tree'

const TALK_HISTORY_LIMIT = 16
const TALK_BUBBLE_VISIBLE_COUNT = 2
const TALK_BUBBLE_PENDING_LIMIT = 6
const TALK_BUBBLE_STAGGER_MS = 2400
const TALK_BUBBLE_REFILL_DELAY_MS = 150
const TALK_BUBBLE_RETRY_DELAY_MS = 8000
const TALK_TASK_PANEL_WIDTH_PX = 680
const TALK_SETTINGS_PANEL_WIDTH_PX = 460
const TALK_COMPOSER_BOTTOM_OFFSET_PX = 48
const TALK_COMPOSER_MAX_WIDTH_CLASS = 'max-w-[640px]'
const TALK_REPLY_CAPTION_DEFAULT_BOTTOM_OFFSET_PX = 176
const TALK_REPLY_CAPTION_COMPOSER_GAP_PX = 24
const TALK_TASK_STAGE_COMPOSER_GAP_PX = 16
const TALK_DRAFT_REPLY_CAPTION_MIN_HEIGHT_PX = 136
const TALK_DRAFT_REPLY_CAPTION_MAX_VIEWPORT_RATIO = 0.38
const TALK_DRAFT_REPLY_CAPTION_SIDE_WIDGET_GAP_PX = 28
const TALK_DRAFT_REPLY_CAPTION_PANEL_GAP_PX = 18
const TALK_DRAFT_TASK_STAGE_MIN_HEIGHT_PX = 520
const TALK_SURFACE_MOTION_MS = 380
const TALK_SURFACE_FADE_MS = 220
const TALK_SURFACE_EASING = 'cubic-bezier(0.16,1,0.3,1)'
const TALK_WORKSPACE_TOGGLE_ENABLED = false
// Files get a wider stage than task output, mainly for spreadsheets.
const TALK_FILE_PANEL_WIDTH_PX = 900
const TALK_REPLY_HIDE_MS = 12000
const TALK_TRANSCRIPT_TAG = 'transcript'
const TALK_TRANSCRIPT_MARBLE_TAG = 'marble-question'
const TALK_TRANSCRIPT_USER_TAG = 'user-response'
const TALK_TASK_CARD_WIDTH_PX = 280
const TALK_TASK_CARD_HEIGHT_PX = 156
const TALK_TASK_CARD_DESCRIPTION_CHAR_LIMIT = 160
const TALK_TASK_CARD_GAP_PX = 16
const TALK_TASK_CARD_INSET_PX = 28
const TALK_TASK_CARD_TOP_LIMIT_PX = 104
const TALK_TASK_CARD_BOTTOM_LIMIT_PX = 132
const TALK_TASK_CARD_COMPOSER_GAP_PX = 18
const TALK_TASK_CARD_MANAGER_LEFT_PX = 18
const TALK_TASK_CARD_MANAGER_TOP_PX = 148
const TALK_TASK_CARD_MANAGER_GAP_PX = TALK_TASK_CARD_HEIGHT_PX
const TALK_TASK_CARD_DOCK_THRESHOLD_PX = 112
const TALK_BOARD_TRANSFER_TRIGGER_HEIGHT_PX = 96
const TALK_TASK_STAGE_CARD_GAP_PX = 24
const TALK_TASK_STAGE_LEFT_LANE_WIDTH_PX = 340
const TALK_TASK_STAGE_RIGHT_LANE_WIDTH_PX = 280
const TALK_TASK_STAGE_MIN_WIDTH_PX = 500
const TALK_TASK_STAGE_STACK_TOP_PX = 136
const TALK_TASK_STAGE_STACK_GAP_PX = TALK_TASK_CARD_HEIGHT_PX - 6
// Staged cards render at this scale (left-center origin).
const TALK_TASK_STAGE_CARD_SCALE = 0.86
const TALK_TASK_MINIMIZED_CARD_SCALE = 0.64
// The staged transform (perspective + rotateY(22deg) + scale) projects a
// card's right edge to roughly this fraction of its raw width from the left
// edge. The scrollbar hugs that visual edge so it tracks the cards, not the
// untransformed 280px box.
const TALK_TASK_STAGE_CARD_VISUAL_RIGHT_FRACTION = 0.72
// Minimized cards use a steeper rotation and smaller scale than staged cards,
// so their visible right edge sits closer to the left side of the raw box.
const TALK_TASK_MINIMIZED_CARD_VISUAL_RIGHT_FRACTION = 0.48
const TALK_TASK_CARD_STACK_SCROLL_OFFSET_CSS_VAR =
  '--talk-task-card-stack-scroll-offset'
// Space kept clear below the staged column so the last card never collides
// with the composer / suggestion pills.
const TALK_TASK_STAGE_STACK_BOTTOM_RESERVE_PX = 220
const TALK_TASK_STAGE_SCROLLBAR_WIDTH_PX = 4
const TALK_TASK_STAGE_SCROLLBAR_MIN_THUMB_PX = 40
const TALK_TASK_STAGE_SCROLLBAR_GAP_PX = 8
const TALK_BOARD_SWIPE_COMMIT_PX = 96
const TALK_BOARD_SWIPE_IDLE_MS = 180
const TALK_RECENT_OUTPUT_CARD_LIMIT = 2
const TALK_SELECTED_CHAT_CONTEXT_LIMIT = 8
const TALK_OUTPUT_CONTEXT_CHAR_LIMIT = 1000
const TALK_ARTIFACT_PREVIEW_LIMIT_PER_CARD = 2
const TALK_STARTER_SUGGESTION_VISIBLE_COUNT = 3
const TALK_TASK_SUGGESTION_VISIBLE_COUNT = 2
const TALK_SUGGESTIONS_ROTATION_MS = 5600
const TALK_TOOL_WIDGET_RECOMMENDED_IDS = [
  'mcp_reddit',
  '__builtin_sheets',
  'gmail',
  '__builtin_web_search',
  'curated_app_website_content_crawler',
  '__builtin_pdf',
  '__builtin_html',
  '__builtin_slides',
]
const TALK_STARTER_QUESTIONS = [
  'What do you do for work?',
  'What takes up most of your day?',
  'What would you love to never do again?',
  'What feels harder than it should?',
  'What would you automate if you could?',
  'What keeps wasting your time?',
]

type TalkTranscriptTurn = {
  role: 'user' | 'marble'
  text: string
}

type TalkRunStatus = 'running' | 'completed' | 'failed'

// Structural subset of App.tsx's WorkflowThread, so Talk mode can read live
// run state without importing App types.
type TalkTaskThread = {
  id: string
  prompt: string
  outputDirectoryRelativePath: string | null
  status: TalkRunStatus
  turns: Array<{
    id: string
    prompt: string
    selectedToolIds?: string[]
    displayAttachments?: TalkModeAttachment[]
    instructionSkills?: TalkTaskCardInstruction[]
    taskContext?: TalkTaskContext
    status: TalkRunStatus
    events: ProcessedItem[]
  }>
}

type TalkSavedTaskSourceTurn = {
  prompt?: string
  status?: TalkRunStatus
  assistantText?: string
}

type TalkSavedTaskSourceInput = {
  label: string
  summary?: string
  prompt: string
  turns: TalkSavedTaskSourceTurn[]
}

type TalkSaveTaskUiState = {
  status: 'idle' | 'creating' | 'saved' | 'error'
  message: string
}

type TalkDraftTaskSource =
  | {
      kind: 'holding'
      intentionId: string
      discussionId?: string
    }
  | null

type TalkHoldingOpenOptions = {
  source?: 'holding_widget' | 'talk_reply' | 'hallway_reply'
  taskContext?: TalkTaskContext
}

type TalkTaskRunDiscussionContext = GetHallwayDiscussionRunContextResult & {
  intentionId?: string
}

type ReadyHallwayActionPanel = Extract<
  HallwayActionPanelState,
  { status: 'ready' }
>

function getLastHallwayDiscussionReply(
  discussion: GetHallwayDiscussionRunContextResult | null,
) {
  if (!discussion?.action) {
    return null
  }
  const lastTurn = discussion?.turns.at(-1)
  if (lastTurn?.role !== 'marble') {
    return null
  }

  return lastTurn.text.trim() || null
}

// A task the user ran from Talk mode. Live status and output always come
// from the task thread; the card only pins identity and labels.
export type TalkTaskCard = {
  cardId: string
  threadRootId: string
  boardId: string
  label: string
  summary: string
  prompt: string
  toolIds?: string[]
  instructionSkills?: TalkTaskCardInstruction[]
  x: number
  y: number
  createdAtMs: number
  updatedAtMs: number
  minimized?: boolean
  displayAttachments?: TalkModeAttachment[]
}

export type TalkTaskCardInstruction = Pick<
  CodexSkillSummary,
  'name' | 'displayName'
>

export type TalkTaskDraft = Omit<TalkModeTask, 'attachments'> & {
  displayAttachments?: TalkModeAttachment[]
  taskContext?: TalkTaskContext
}

export type TalkTaskPreparingDraft = {
  error?: string
}

type TalkDraftReplyCaptionBelowMeasurement = {
  captionText: string
  heightPx: number
  loading: boolean
  maxHeightPx: number | null
  maxWidthPx: number
  replySeq: number
}

type TalkTaskCardDragState = {
  cardId: string
  pointerId: number
  originX: number
  originY: number
  savedX: number
  savedY: number
  startClientX: number
  startClientY: number
  startedMinimized: boolean
  startedStaged: boolean
  sourceGroupId: string | null
}

type TalkTaskCardDragPreview = {
  cardId: string
  x: number
  y: number
  moved: boolean
}

type TalkBoardTransferDrag = {
  itemId: string
  itemType: 'task-card' | 'custom-widget'
  targetBoardId: string | null
}

type TalkBoardTransferNotice = {
  destinationBoardId: string
  itemLabel: string
  onUndo: () => void
}

type TalkTaskCardAttachment = {
  path: string
  name: string
  fresh: boolean
}

type TalkTaskCardAttachmentTooltip = {
  name: string
  anchorRect: {
    left: number
    top: number
    width: number
    height: number
  }
}

type TalkComposerAttachedImage = TalkModeAttachment & {
  previewUrl: string
}

type TalkRightRailButtonProps = {
  ariaLabel: string
  children: ReactNode
  className?: string
  disabled?: boolean
  onClick: () => void
  pressed?: boolean
  tooltip: string
}

function TalkRightRailButton({
  ariaLabel,
  children,
  className =
    'text-[color:var(--talk-rail-icon-text)] hover:text-[color:var(--talk-rail-icon-text-hover)]',
  disabled = false,
  onClick,
  pressed,
  tooltip,
}: TalkRightRailButtonProps) {
  const tooltipId = useId()

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-describedby={tooltipId}
        aria-pressed={pressed}
        className={`peer grid size-10 place-items-center transition disabled:pointer-events-none disabled:opacity-35 ${className}`}
      >
        {children}
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className="pointer-events-none invisible absolute right-full top-1/2 z-[70] mr-2 -translate-y-1/2 whitespace-nowrap rounded-md border border-white/10 bg-[#2d3137] px-3 py-2 text-[11px] font-medium leading-4 text-[#d4d8dd] opacity-0 shadow-[0_14px_34px_rgba(7,10,14,0.28)] transition-opacity group-hover:visible group-hover:opacity-100 peer-focus-visible:visible peer-focus-visible:opacity-100"
      >
        {tooltip}
        <span className="absolute right-[-5px] top-1/2 size-2.5 -translate-y-1/2 rotate-45 border-r border-t border-white/10 bg-[#2d3137]" />
      </span>
    </div>
  )
}

type TalkToolWidgetDragState = {
  pointerId: number
  originX: number
  originY: number
  startClientX: number
  startClientY: number
}

type TalkFilesWidgetDragState = TalkToolWidgetDragState
type TalkHoldingWidgetDragState = TalkToolWidgetDragState
type TalkBoardWidgetId = 'tools' | 'files' | 'holding' | 'custom-widgets'
type TalkComposerMode = 'discuss' | 'go'
const TALK_COMPOSER_MODES: Array<{
  id: TalkComposerMode
  label: string
  description: string
}> = [
  {
    id: 'discuss',
    label: 'Discuss',
    description: 'Talk it through',
  },
  {
    id: 'go',
    label: 'Go',
    description: 'Run it now',
  },
]
// Future mode-color experiment:
// const getTalkComposerModeTextClassName = (mode: TalkComposerMode) =>
//   mode === 'discuss'
//     ? 'text-[color:var(--talk-mode-discuss-text)]'
//     : 'text-[color:var(--talk-mode-go-text)]'
// When Later is ready to ship, add it to this control and route that selection
// through the existing Holding submit path instead of adding a second control.
const TALK_PALETTE_EASTER_EGG_ENABLED = true
type TalkBoardSize = {
  width: number
  height: number
}

function getTalkTaskCardManagerTop(minimizedIndex: number) {
  return TALK_TASK_CARD_MANAGER_TOP_PX + minimizedIndex * TALK_TASK_CARD_MANAGER_GAP_PX
}

function getMinimizedTalkTaskCardIndex(cards: TalkTaskCard[], cardId: string) {
  return cards.filter((card) => card.minimized).findIndex((card) => card.cardId === cardId)
}

function getTalkTaskCardBottomReservePx(composerStackHeightPx: number) {
  return Math.max(
    TALK_TASK_CARD_BOTTOM_LIMIT_PX,
    TALK_COMPOSER_BOTTOM_OFFSET_PX +
      composerStackHeightPx +
      TALK_TASK_CARD_COMPOSER_GAP_PX,
  )
}

function getTalkTaskCardPositionBounds(
  boardWidth: number,
  boardHeight: number,
  bottomReservePx: number,
  itemWidthPx = TALK_TASK_CARD_WIDTH_PX,
  itemHeightPx = TALK_TASK_CARD_HEIGHT_PX,
) {
  const maxX = Math.max(
    TALK_TASK_CARD_INSET_PX,
    boardWidth - itemWidthPx - TALK_TASK_CARD_INSET_PX,
  )
  const maxY = Math.max(
    TALK_TASK_CARD_TOP_LIMIT_PX,
    boardHeight - itemHeightPx - bottomReservePx,
  )

  return {
    minX: TALK_TASK_CARD_INSET_PX,
    maxX,
    minY: TALK_TASK_CARD_TOP_LIMIT_PX,
    maxY,
  }
}

function clampTalkTaskCardPosition(
  position: {
    x: number
    y: number
  },
  bounds: ReturnType<typeof getTalkTaskCardPositionBounds>,
) {
  return {
    x: clamp(position.x, bounds.minX, bounds.maxX),
    y: clamp(position.y, bounds.minY, bounds.maxY),
  }
}

function getBoundedTalkTaskCardPosition(
  position: {
    x: number
    y: number
  },
  boardSize: TalkBoardSize,
  bottomReservePx: number,
) {
  if (boardSize.width <= 0 || boardSize.height <= 0) {
    return position
  }

  return clampTalkTaskCardPosition(
    position,
    getTalkTaskCardPositionBounds(
      boardSize.width,
      boardSize.height,
      bottomReservePx,
    ),
  )
}

function getDraggedTalkTaskCardPosition(
  dragState: TalkTaskCardDragState,
  clientX: number,
  clientY: number,
  board: HTMLElement,
  bottomReservePx: number,
) {
  const nextX = dragState.originX + (clientX - dragState.startClientX)
  const nextY = dragState.originY + (clientY - dragState.startClientY)

  return clampTalkTaskCardPosition(
    { x: nextX, y: nextY },
    getTalkTaskCardPositionBounds(
      board.clientWidth,
      board.clientHeight,
      bottomReservePx,
    ),
  )
}

function getBoundedTalkTaskGroupPosition(
  position: { x: number; y: number },
  boardSize: TalkBoardSize,
  bottomReservePx: number,
) {
  if (boardSize.width <= 0 || boardSize.height <= 0) {
    return position
  }

  return clampTalkTaskCardPosition(
    position,
    getTalkTaskCardPositionBounds(
      boardSize.width,
      boardSize.height,
      bottomReservePx,
      TALK_TASK_GROUP_WIDTH_PX,
      TALK_TASK_GROUP_HEIGHT_PX,
    ),
  )
}

function getTalkTaskCardStageLeftLimit(
  boardWidth: number,
  stageWidth: number,
) {
  const stageLeft = Math.max(0, (boardWidth - stageWidth) / 2)
  return Math.max(
    TALK_TASK_CARD_INSET_PX,
    stageLeft - TALK_TASK_CARD_WIDTH_PX - TALK_TASK_STAGE_CARD_GAP_PX,
  )
}

function getTalkStagePanelWidth(baseWidth: number, boardWidth: number) {
  if (boardWidth <= 0) {
    return baseWidth
  }

  const availableWidth =
    boardWidth -
    TALK_TASK_STAGE_LEFT_LANE_WIDTH_PX -
    TALK_TASK_STAGE_RIGHT_LANE_WIDTH_PX

  return Math.min(baseWidth, Math.max(TALK_TASK_STAGE_MIN_WIDTH_PX, availableWidth))
}

function getTalkTaskStageStackTop(index: number) {
  return TALK_TASK_STAGE_STACK_TOP_PX + index * TALK_TASK_STAGE_STACK_GAP_PX
}

function orderTalkTaskCardsForStageStack(
  cards: TalkTaskCard[],
  readStatus: (card: TalkTaskCard) => TalkRunStatus,
) {
  return cards
    .map((card, index) => ({
      card,
      index,
      status: readStatus(card),
    }))
    .sort((left, right) => {
      const runningOrder =
        Number(right.status === 'running') - Number(left.status === 'running')
      if (runningOrder !== 0) {
        return runningOrder
      }

      const minimizedOrder =
        Number(Boolean(left.card.minimized)) -
        Number(Boolean(right.card.minimized))
      if (minimizedOrder !== 0) {
        return minimizedOrder
      }

      return left.index - right.index
    })
    .map(({ card }) => card)
}

function getTalkWidgetLaneX(
  boardWidth: number,
  widgetWidth: number,
  inset: number,
) {
  return Math.max(inset, boardWidth - widgetWidth - inset)
}

function getInitialTalkToolWidgetPosition(boardElement: HTMLDivElement | null) {
  if (!boardElement) {
    return { x: TALK_TOOL_WIDGET_INSET_PX, y: TALK_TOOL_WIDGET_INITIAL_TOP_PX }
  }

  return {
    x: Math.max(
      TALK_TOOL_WIDGET_INSET_PX,
      boardElement.clientWidth -
        TALK_TOOL_WIDGET_WIDTH_PX -
        TALK_TOOL_WIDGET_INSET_PX -
        40,
    ),
    y: TALK_TOOL_WIDGET_INITIAL_TOP_PX,
  }
}

function getDraggedTalkToolWidgetPosition(
  dragState: TalkToolWidgetDragState,
  clientX: number,
  clientY: number,
  board: HTMLElement,
  expanded: boolean,
  toolCount: number,
) {
  const nextX = dragState.originX + (clientX - dragState.startClientX)
  const nextY = dragState.originY + (clientY - dragState.startClientY)
  const height = getTalkToolWidgetHeight(toolCount, expanded)
  const maxX = Math.max(
    TALK_TOOL_WIDGET_INSET_PX,
    board.clientWidth - TALK_TOOL_WIDGET_WIDTH_PX - TALK_TOOL_WIDGET_INSET_PX,
  )
  const maxY = Math.max(
    TALK_TOOL_WIDGET_INSET_PX,
    board.clientHeight - height - TALK_TOOL_WIDGET_INSET_PX,
  )

  return {
    x: clamp(nextX, TALK_TOOL_WIDGET_INSET_PX, maxX),
    y: clamp(nextY, TALK_TOOL_WIDGET_INSET_PX, maxY),
  }
}

function getInitialTalkFilesWidgetPosition(boardElement: HTMLDivElement | null) {
  if (!boardElement) {
    return { x: TALK_FILES_WIDGET_INSET_PX, y: TALK_FILES_WIDGET_INITIAL_TOP_PX }
  }

  return {
    x: Math.max(
      TALK_FILES_WIDGET_INSET_PX,
      boardElement.clientWidth -
        TALK_FILES_WIDGET_WIDTH_PX -
        TALK_FILES_WIDGET_INSET_PX -
        40,
    ),
    y: TALK_FILES_WIDGET_INITIAL_TOP_PX,
  }
}

function getInitialTalkHoldingWidgetPosition(boardElement: HTMLDivElement | null) {
  if (!boardElement) {
    return {
      x: TALK_HOLDING_WIDGET_INSET_PX + 260,
      y: TALK_HOLDING_WIDGET_INITIAL_TOP_PX,
    }
  }

  return {
    x: Math.max(
      TALK_HOLDING_WIDGET_INSET_PX,
      boardElement.clientWidth -
        TALK_TOOL_WIDGET_WIDTH_PX -
        TALK_HOLDING_WIDGET_WIDTH_PX -
        TALK_HOLDING_WIDGET_INSET_PX -
        64,
    ),
    y: TALK_HOLDING_WIDGET_INITIAL_TOP_PX,
  }
}

function getDraggedTalkHoldingWidgetPosition(
  dragState: TalkHoldingWidgetDragState,
  clientX: number,
  clientY: number,
  board: HTMLElement,
  intentionCount: number,
) {
  const nextX = dragState.originX + (clientX - dragState.startClientX)
  const nextY = dragState.originY + (clientY - dragState.startClientY)
  const height = getTalkHoldingWidgetHeight(intentionCount, false)
  const maxX = Math.max(
    TALK_HOLDING_WIDGET_INSET_PX,
    board.clientWidth -
      TALK_HOLDING_WIDGET_WIDTH_PX -
      TALK_HOLDING_WIDGET_INSET_PX,
  )
  const maxY = Math.max(
    TALK_HOLDING_WIDGET_INSET_PX,
    board.clientHeight - height - TALK_HOLDING_WIDGET_INSET_PX,
  )

  return {
    x: clamp(nextX, TALK_HOLDING_WIDGET_INSET_PX, maxX),
    y: clamp(nextY, TALK_HOLDING_WIDGET_INSET_PX, maxY),
  }
}

function getDraggedTalkFilesWidgetPosition(
  dragState: TalkFilesWidgetDragState,
  clientX: number,
  clientY: number,
  board: HTMLElement,
  expanded: boolean,
  fileCount: number,
  canAddFiles: boolean,
) {
  const nextX = dragState.originX + (clientX - dragState.startClientX)
  const nextY = dragState.originY + (clientY - dragState.startClientY)
  const height = getTalkFilesWidgetHeight(fileCount, expanded, canAddFiles)
  const maxX = Math.max(
    TALK_FILES_WIDGET_INSET_PX,
    board.clientWidth - TALK_FILES_WIDGET_WIDTH_PX - TALK_FILES_WIDGET_INSET_PX,
  )
  const maxY = Math.max(
    TALK_FILES_WIDGET_INSET_PX,
    board.clientHeight - height - TALK_FILES_WIDGET_INSET_PX,
  )

  return {
    x: clamp(nextX, TALK_FILES_WIDGET_INSET_PX, maxX),
    y: clamp(nextY, TALK_FILES_WIDGET_INSET_PX, maxY),
  }
}

function getTalkModeToolGroups(
  orbItems: OrbItem[],
  composioConnections: ComposioIntegration[],
  mcpToolGroups: ToolGroup[],
) {
  const groupsById = new Map<string, ToolGroup>()

  for (const item of orbItems) {
    for (const group of orbGroups(item)) {
      if (!groupsById.has(group.id)) {
        groupsById.set(group.id, group)
      }
    }
  }

  for (const group of buildConnectedComposioToolGroups(composioConnections)) {
    groupsById.set(group.id, group)
  }

  for (const group of mcpToolGroups) {
    groupsById.set(group.id, group)
  }

  const allGroups = [...groupsById.values()]
  const recommendedGroups = TALK_TOOL_WIDGET_RECOMMENDED_IDS
    .map((id) => groupsById.get(id))
    .filter((group): group is ToolGroup => Boolean(group))

  const recommendedIds = new Set(recommendedGroups.map((group) => group.id))
  const remainingGroups = allGroups
    .filter((group) => !recommendedIds.has(group.id))

  return {
    allGroups: [...recommendedGroups, ...remainingGroups],
  }
}

function orderTalkToolGroups(groups: ToolGroup[], orderedIds: string[]) {
  if (groups.length === 0) {
    return []
  }

  const groupsById = new Map(groups.map((group) => [group.id, group]))
  const orderedGroups: ToolGroup[] = []
  const usedIds = new Set<string>()

  for (const id of orderedIds) {
    const group = groupsById.get(id)
    if (!group || usedIds.has(id)) {
      continue
    }

    orderedGroups.push(group)
    usedIds.add(id)
  }

  for (const group of groups) {
    if (usedIds.has(group.id)) {
      continue
    }

    orderedGroups.push(group)
  }

  return orderedGroups
}

function getTalkToolGroupsForIds(groups: ToolGroup[], ids: string[]) {
  return ids
    .map((id) => groups.find((group) => group.id === id))
    .filter((group): group is ToolGroup => Boolean(group))
}

function getTalkSelectedToolsForIds(groups: ToolGroup[], ids: string[]) {
  return getTalkToolGroupsForIds(groups, ids)
    .map((group) => ({ id: group.id, name: group.name }))
}

function getTalkFileNameFromPath(filePath: string) {
  return filePath.replaceAll('\\', '/').split('/').filter(Boolean).pop() || filePath
}

function formatTalkReplyErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ''
  const unsupportedFormatMatch = message.match(
    /Marble could not attach\s+(.+?):\s+unsupported_format\.?/i,
  )

  if (unsupportedFormatMatch) {
    const fileName = getTalkFileNameFromPath(unsupportedFormatMatch[1].trim())
    return `Oops! The file format in ${fileName} isn't supported. Remove it and try again.`
  }

  return message || 'Marble could not reply.'
}

function getTalkImageAttachmentPayload(files: TalkComposerAttachedImage[]) {
  return files.map((file) => ({
    id: file.id,
    displayName: file.displayName,
    mimeType: file.mimeType,
    byteSize: file.byteSize,
    createdAt: file.createdAt,
    source: file.source,
  }))
}

function getTalkTaskDisplayAttachments(task: TalkTaskDraft | null) {
  return task?.displayAttachments ?? []
}

function buildTalkTaskDraft(
  task: TalkModeTask,
  displayAttachments?: TalkModeAttachment[],
  taskContext?: TalkTaskContext,
): TalkTaskDraft {
  const nextDisplayAttachments = displayAttachments ?? task.attachments ?? []

  return {
    label: task.label,
    summary: task.summary,
    prompt: task.prompt,
    tools: task.tools,
    attachedFiles: task.attachedFiles,
    ...(task.requestedSkillNames && task.requestedSkillNames.length > 0
      ? { requestedSkillNames: [...task.requestedSkillNames] }
      : {}),
    ...(taskContext ? { taskContext } : {}),
    ...(nextDisplayAttachments.length > 0
      ? {
          displayAttachments: nextDisplayAttachments.map((attachment) => ({
            ...attachment,
          })),
        }
      : {}),
  }
}

function buildTalkModeTaskFromDraft(task: TalkTaskDraft): TalkModeTask {
  return {
    label: task.label,
    summary: task.summary,
    prompt: task.prompt,
    tools: task.tools,
    attachedFiles: task.attachedFiles,
    ...(task.requestedSkillNames && task.requestedSkillNames.length > 0
      ? { requestedSkillNames: [...task.requestedSkillNames] }
      : {}),
    ...(task.displayAttachments && task.displayAttachments.length > 0
      ? {
          attachments: task.displayAttachments.map((attachment) => ({
            ...attachment,
          })),
        }
      : {}),
  }
}

function mergeTalkRequestedSkillNames(...nameGroups: Array<string[] | undefined>) {
  const names: string[] = []
  const seenNames = new Set<string>()
  for (const nameGroup of nameGroups) {
    for (const name of nameGroup ?? []) {
      if (seenNames.has(name)) {
        continue
      }
      seenNames.add(name)
      names.push(name)
    }
  }
  return names
}

function getTalkTaskInstructionSkills(
  requestedSkillNames: string[] | undefined,
  availableSkills: CodexSkillSummary[],
): TalkTaskCardInstruction[] {
  const skillsByName = new Map(
    availableSkills.map((skill) => [skill.name, skill]),
  )

  return (requestedSkillNames ?? []).map((name) => {
    const availableSkill = skillsByName.get(name)
    if (availableSkill) {
      return {
        name: availableSkill.name,
        displayName: availableSkill.displayName,
      }
    }

    const spacedName = name.replaceAll('-', ' ').replaceAll('_', ' ')
    return {
      name,
      displayName: spacedName
        ? spacedName[0].toUpperCase() + spacedName.slice(1)
        : name,
    }
  })
}

function mergeTalkTaskRequestedSkills(
  task: TalkTaskDraft,
  requestedSkillNames: string[],
) {
  const mergedNames = mergeTalkRequestedSkillNames(
    task.requestedSkillNames,
    requestedSkillNames,
  )
  return {
    ...task,
    ...(mergedNames.length > 0 ? { requestedSkillNames: mergedNames } : {}),
  }
}

function mergeTalkTaskTools(
  task: TalkTaskDraft,
  selectedTools: TalkModeSelectedTool[],
) {
  const tools = Array.isArray(task.tools) ? [...task.tools] : []
  const seenIds = new Set(tools.map((tool) => tool.id))

  for (const tool of selectedTools) {
    if (seenIds.has(tool.id)) {
      continue
    }

    seenIds.add(tool.id)
    tools.push(tool)
  }

  return {
    ...task,
    tools,
  }
}

type TalkModeProps = Omit<
  TalkSettingsPanelProps,
  'thinking' | 'onCloseSettings' | 'onBackToMarble' | 'onResetThreadHistory' | 'onRenameWorkspace'
> & {
  aiReady: boolean
  memoryContext: MarbleMemoryContext
  memoryText: string
  mcpServers: CodexMcpServerSummary[]
  mcpServerStatuses: CodexMcpServerStatus[]
  mcpServersLoaded: boolean
  mcpServerStatusesLoaded: boolean
  mcpLoading: boolean
  mcpBusyAction: string | null
  mcpError: string
  mcpOauthLoginSetup: {
    name: string
    authorizationUrl: string
  } | null
  persistenceError: string;
  initialTalkSurface: TalkSurface;
  workspaceFiles: WorkspaceEntry[];
  workflowThreads: TalkTaskThread[];
  orbItems: OrbItem[];
  mcpToolGroups: ToolGroup[];
  boards: TalkModeBoardState[];
  activeBoardId: string;
  onCreateBoard: () => Promise<TalkModeBoardState>;
  onSetActiveBoard: (boardId: string) => void;
  taskCards: TalkTaskCard[];
  onTaskCardsChange: Dispatch<SetStateAction<TalkTaskCard[]>>;
  taskCardGroups: TalkTaskCardGroup[];
  onTaskCardGroupsChange: Dispatch<SetStateAction<TalkTaskCardGroup[]>>;
  onCreateTaskCard: (card: Omit<TalkTaskCard, 'cardId'>) => Promise<TalkTaskCard>;
  onCreateCustomWidgetTask: (input: {
    promotion: CustomWidgetTaskPromotionInput
    x: number
    y: number
  }) => Promise<TalkTaskCard>
  onUpdateTaskCardMetadata: (input: {
    cardId: string
    threadRootId: string
    label: string
    summary: string
  }) => Promise<void>;
  onUpdateTaskCardLayout: (input: {
    cardId: string
    x: number
    y: number
    minimized: boolean
    boardId?: string
  }) => void;
  onUpdateTaskCardActivity: (input: {
    cardId: string
    updatedAtMs: number
  }) => void;
  onDeleteTaskCard: (cardId: string) => void;
  onUpsertTaskCardGroup: (group: TalkTaskCardGroup) => void;
  onDeleteTaskCardGroup: (groupId: string) => void;
  onGenerateTaskCardGroupLabel: (
    cards: Array<Pick<TalkTaskCard, 'label' | 'summary'>>,
  ) => Promise<string>;
  onAppendTranscriptToMemory: (
    transcriptText: string,
  ) => Promise<MarbleMemoryContext>;
  connectedApifyActors: ConnectedApifyActor[];
  onConnectApifyStoreActor: (actor: ApifyStoreActor) => Promise<void>;
  onDisconnectApifyStoreActor: (actorId: string) => Promise<void>;
  onRefreshMcpServers: () => Promise<void>;
  onAddCustomMcpServer: (input: AddCodexMcpServerInput) => Promise<boolean>;
  onLoginMcpServer: (name: string) => Promise<boolean>;
  onCancelMcpServerLogin: (
    name: string,
    removeServer: boolean,
  ) => Promise<boolean>;
  onRemoveMcpServer: (name: string) => Promise<boolean>
  onPrepareAiConnectionSettings: () => void
  onSetTalkSurface: (surface: TalkSurface) => void
  onRenameWorkspace: (
    item: Pick<WorkspaceListItem, 'root'>,
    displayName: string,
  ) => Promise<WorkspaceListItem>
  onImportWorkspaceFiles: (targetFolderPath?: string | null) => void
  onCreateMarkdownFile: (
    targetFolderPath?: string | null,
  ) => Promise<WorkspaceEntry | null>
  onDeleteWorkspaceFile: (relativePath: string, onDeleted?: () => void) => void
  onRenameWorkspaceFile: (
    relativePath: string,
    nextName: string,
  ) => Promise<string | null>
  onDropExternalFiles: (
    paths: string[],
    targetFolderPath?: string | null,
  ) => Promise<WorkspaceEntry[]>
  onClose: () => void
  savedTasksEnabled: boolean
  savedTasks: SavedTask[]
  savedTasksLoading?: boolean
  openSavedTaskId?: string | null
  onOpenSavedTaskHandled?: (taskId: string) => void
  openTaskCardId?: string | null
  onOpenTaskCardHandled?: (cardId: string) => void
  chatSearchScrollTarget?: ChatSearchMatchTarget | null
  onChatSearchScrollHandled?: (target: ChatSearchMatchTarget) => void
  onRunTask: (
    task: TalkTaskDraft,
    discussion?: TalkTaskRunDiscussionContext,
    isDirect?: boolean,
    instructionSkills?: TalkTaskCardInstruction[],
    selectedTools?: TalkModeSelectedTool[],
  ) => Promise<string | null>
  onPrepareSavedTask: (
    input: TalkSavedTaskSourceInput,
  ) => Promise<SavedTaskPreviewTask>
  onSaveTask: (task: SavedTaskPreviewTask) => Promise<SavedTask>
  onDeleteSavedTask: (task: SavedTask) => Promise<void> | void
  onSendCardFollowUp: (input: {
    taskId: string
    threadRootId: string
    label: string
    prompt: string
    selectedTools: TalkModeSelectedTool[]
    attachedFiles?: TalkModeAttachedFile[]
    currentTurnImageAttachments?: TalkModeAttachment[]
    requestedSkillNames?: string[]
    instructionSkills?: TalkTaskCardInstruction[]
  }) => Promise<boolean>
  onSubmitImageRefinement: (
    input: WorkflowArtifactImageRefinementRequest,
  ) => Promise<boolean> | boolean
  onStopCardRun: (threadRootId: string) => Promise<boolean>
}

function stripMemoryTags(memoryText: string) {
  return memoryText
    .replace(/<\/?(?:transcript|marble-(?:question|answer|note)|user-response)>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function isMarbleOutputPath(relativePath: string | null) {
  return (
    relativePath === MARBLE_OUTPUT_DIRECTORY ||
    relativePath?.startsWith(`${MARBLE_OUTPUT_DIRECTORY}/`) === true
  )
}

function escapeTranscriptText(value: string) {
  return value
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function serializeTalkTranscript(turns: TalkTranscriptTurn[]) {
  const lines = turns
    .map((turn) => {
      const text = escapeTranscriptText(turn.text)
      if (!text) {
        return ''
      }

      const tag =
        turn.role === 'marble'
          ? TALK_TRANSCRIPT_MARBLE_TAG
          : TALK_TRANSCRIPT_USER_TAG
      return `<${tag}>${text}</${tag}>`
    })
    .filter(Boolean)

  if (lines.length === 0) {
    return ''
  }

  return [`<${TALK_TRANSCRIPT_TAG}>`, ...lines, `</${TALK_TRANSCRIPT_TAG}>`].join('\n')
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

function getNextTalkTaskCardPosition(
  index: number,
  boardElement: HTMLDivElement | null,
  bottomReservePx: number,
) {
  if (!boardElement) {
    return {
      x: TALK_TASK_CARD_INSET_PX,
      y: TALK_TASK_CARD_TOP_LIMIT_PX + index * (TALK_TASK_CARD_HEIGHT_PX + TALK_TASK_CARD_GAP_PX),
    }
  }

  const bounds = getTalkTaskCardPositionBounds(
    boardElement.clientWidth,
    boardElement.clientHeight,
    bottomReservePx,
  )
  const centeredX =
    TALK_TASK_CARD_INSET_PX +
    (bounds.maxX - TALK_TASK_CARD_INSET_PX) / 2
  const centeredY =
    TALK_TASK_CARD_TOP_LIMIT_PX +
    (bounds.maxY - TALK_TASK_CARD_TOP_LIMIT_PX) / 2
  const stackIndex = index % 6
  const stackDirection = stackIndex % 2 === 0 ? -1 : 1
  const stackStep = Math.ceil(stackIndex / 2)
  const x =
    centeredX +
    stackDirection *
      stackStep *
      Math.min(42, Math.max(0, bounds.maxX - TALK_TASK_CARD_INSET_PX))
  const y = centeredY + stackIndex * 18

  return clampTalkTaskCardPosition({ x, y }, bounds)
}

function getLatestAssistantText(thread: TalkTaskThread | null) {
  if (!thread) {
    return ''
  }

  for (let turnIndex = thread.turns.length - 1; turnIndex >= 0; turnIndex--) {
    const events = thread.turns[turnIndex].events
    for (let eventIndex = events.length - 1; eventIndex >= 0; eventIndex--) {
      const item = events[eventIndex]
      if (item.kind === 'assistant-message' && item.message.trim()) {
        return item.message.trim()
      }
    }
  }

  return ''
}

function getLatestVisibleAssistantText(thread: TalkTaskThread | null) {
  return stripResultOutputMarkup(getLatestAssistantText(thread)).trim()
}

function getTalkTaskTurnAssistantText(turn: TalkTaskThread['turns'][number]) {
  const assistantMessages = turn.events.filter(
    (item): item is Extract<ProcessedItem, { kind: 'assistant-message' }> =>
      item.kind === 'assistant-message',
  )

  return buildVisibleTextFromAssistantMessages(assistantMessages).trim()
}

function getTalkSavedTaskSourceTurns(
  thread: TalkTaskThread,
): TalkSavedTaskSourceTurn[] {
  return thread.turns.map((turn) => ({
    prompt: turn.prompt,
    status: turn.status,
    assistantText: getTalkTaskTurnAssistantText(turn),
  }))
}

function getTaskCardDescription(
  thread: TalkTaskThread | null,
  status: TalkRunStatus,
) {
  const text = markdownToVisibleText(getLatestVisibleAssistantText(thread))
    .replace(/\s+/g, ' ')
    .trim()

  if (!text) {
    if (status === 'failed') {
      return 'Something went wrong with this task.'
    }

    return status === 'running' ? 'Working on it...' : ''
  }

  if (text.length <= TALK_TASK_CARD_DESCRIPTION_CHAR_LIMIT) {
    return text
  }

  if (status === 'running') {
    return `...${text.slice(-TALK_TASK_CARD_DESCRIPTION_CHAR_LIMIT)}`
  }

  return `${text.slice(0, TALK_TASK_CARD_DESCRIPTION_CHAR_LIMIT)}...`
}

function getTaskArtifactEvents(thread: TalkTaskThread | null) {
  if (!thread) {
    return []
  }

  return thread.turns.flatMap((turn) =>
    turn.events.filter((event) => event.kind === 'artifact'),
  )
}

function getTaskThreadEvents(thread: TalkTaskThread | null) {
  if (!thread) {
    return []
  }

  return thread.turns.flatMap((turn) => turn.events)
}

function getLatestArtifactBatchPaths(thread: TalkTaskThread | null) {
  const events = getTaskThreadEvents(thread)
  const latestBatchPaths = new Set<string>()
  let lastArtifactIndex = -1

  for (let index = events.length - 1; index >= 0; index--) {
    if (events[index].kind === 'artifact') {
      lastArtifactIndex = index
      break
    }
  }

  for (let index = lastArtifactIndex; index >= 0; index--) {
    const event = events[index]
    if (event.kind !== 'artifact') {
      break
    }

    latestBatchPaths.add(event.relativePath)
  }

  return latestBatchPaths
}

function getLatestMentionedArtifactPaths(
  thread: TalkTaskThread | null,
  artifactPaths: string[],
) {
  const latestAssistantText = getLatestAssistantText(thread)
  if (!latestAssistantText) {
    return new Set<string>()
  }

  return new Set(
    artifactPaths.filter((path) => {
      const fileName = path.split(/[\\/]/).pop() || path
      return latestAssistantText.includes(path) || latestAssistantText.includes(fileName)
    }),
  )
}

function getTaskArtifactPaths(thread: TalkTaskThread | null) {
  const paths: string[] = []

  for (const event of getTaskArtifactEvents(thread)) {
    const existingIndex = paths.indexOf(event.relativePath)
    if (existingIndex >= 0) {
      paths.splice(existingIndex, 1)
    }

    paths.push(event.relativePath)
  }

  return paths
}

function getTaskCardAttachments(thread: TalkTaskThread | null) {
  const artifactPaths = getTaskArtifactPaths(thread)
  const latestMentionedPaths = getLatestMentionedArtifactPaths(thread, artifactPaths)
  const latestBatchPaths =
    latestMentionedPaths.size > 0
      ? latestMentionedPaths
      : getLatestArtifactBatchPaths(thread)

  return artifactPaths
    .slice(-2)
    .map((path) => ({
      path,
      name: path.split(/[\\/]/).pop() || path,
      fresh: latestBatchPaths.has(path),
    }))
}

function getTaskThreadSuggestionSignature(
  thread: TalkTaskThread | null,
  status: TalkRunStatus,
) {
  const latestAssistantText = getLatestAssistantText(thread)
  const artifactPaths = getTaskArtifactPaths(thread)
  return [
    status,
    latestAssistantText.length,
    latestAssistantText.slice(-180),
    artifactPaths.join('|'),
  ].join('\n')
}

function getContextTail(text: string, limit = TALK_OUTPUT_CONTEXT_CHAR_LIMIT) {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (normalized.length <= limit) {
    return normalized
  }

  return `...${normalized.slice(-limit)}`
}

function getFileContextTail(text: string, limit = TALK_OUTPUT_CONTEXT_CHAR_LIMIT) {
  const normalized = text.trim()
  if (normalized.length <= limit) {
    return normalized
  }

  return `...${normalized.slice(-limit)}`
}

function formatRelativeAge(timestampMs: number, nowMs: number) {
  const elapsedSeconds = Math.max(0, Math.round((nowMs - timestampMs) / 1000))

  if (elapsedSeconds < 5) {
    return 'just now'
  }

  if (elapsedSeconds < 60) {
    return `${elapsedSeconds}s ago`
  }

  const elapsedMinutes = Math.round(elapsedSeconds / 60)
  if (elapsedMinutes < 60) {
    return `${elapsedMinutes}m ago`
  }

  const elapsedHours = Math.round(elapsedMinutes / 60)
  if (elapsedHours < 24) {
    return `${elapsedHours}h ago`
  }

  const elapsedDays = Math.round(elapsedHours / 24)
  return `${elapsedDays}d ago`
}

async function readTaskArtifactPreviews(thread: TalkTaskThread | null) {
  const artifactPaths = getTaskArtifactPaths(thread).slice(
    -TALK_ARTIFACT_PREVIEW_LIMIT_PER_CARD,
  )
  const previews: Array<{ path: string; preview: string }> = []

  for (const path of artifactPaths) {
    try {
      const file = await window.marble.readFileIfPresent(path)
      if (!file || file.isBinary || !file.content.trim()) {
        continue
      }

      previews.push({
        path,
        preview: getFileContextTail(file.content),
      })
    } catch (error) {
      console.warn('Unable to read Talk task artifact for context.', {
        path,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return previews
}

async function buildTalkActiveCardContexts(
  cards: TalkTaskCard[],
  threads: TalkTaskThread[],
) {
  const nowMs = Date.now()
  const recentOutputCardIds = new Set(
    [...cards]
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .slice(0, TALK_RECENT_OUTPUT_CARD_LIMIT)
      .map((card) => card.cardId),
  )

  return Promise.all(
    cards.map(async (card) => {
      const thread = threads.find((entry) => entry.id === card.threadRootId) ?? null
      const status = thread?.status ?? 'running'
      const baseCard: TalkModeActiveCard = {
        id: card.cardId,
        label: card.label,
        summary: card.summary,
        status,
        startedAgo: formatRelativeAge(card.createdAtMs, nowMs),
        lastUpdatedAgo: formatRelativeAge(card.updatedAtMs, nowMs),
        ...(card.displayAttachments && card.displayAttachments.length > 0
          ? {
              attachments: card.displayAttachments.map((attachment) => ({
                ...attachment,
              })),
            }
          : {}),
      }

      if (!recentOutputCardIds.has(card.cardId)) {
        return baseCard
      }

      const latestAssistantOutput = getContextTail(getLatestVisibleAssistantText(thread))
      const artifactPreviews = await readTaskArtifactPreviews(thread)

      return {
        ...baseCard,
        ...(latestAssistantOutput ? { latestAssistantOutput } : {}),
        ...(artifactPreviews.length > 0 ? { artifactPreviews } : {}),
      }
    }),
  )
}

async function buildTalkSelectedChatContexts(
  cards: TalkTaskCard[],
  threads: TalkTaskThread[],
  selectedChatIds: string[],
) {
  const selectedIdSet = new Set(selectedChatIds)
  const selectedCards = cards
    .filter((card) => selectedIdSet.has(card.cardId))
    .slice(0, TALK_SELECTED_CHAT_CONTEXT_LIMIT)
  const nowMs = Date.now()

  return Promise.all(
    selectedCards.map(async (card) => {
      const thread = threads.find((entry) => entry.id === card.threadRootId) ?? null
      const status = thread?.status ?? 'running'
      const latestAssistantOutput = getContextTail(getLatestVisibleAssistantText(thread))
      const artifactPreviews = await readTaskArtifactPreviews(thread)

      return {
        id: card.cardId,
        label: card.label,
        summary: card.summary,
        status,
        startedAgo: formatRelativeAge(card.createdAtMs, nowMs),
        lastUpdatedAgo: formatRelativeAge(card.updatedAtMs, nowMs),
        ...(latestAssistantOutput ? { latestAssistantOutput } : {}),
        ...(artifactPreviews.length > 0 ? { artifactPreviews } : {}),
      }
    }),
  )
}

function formatSelectedChatContextForTaskPrompt(chats: TalkModeSelectedChat[]) {
  if (chats.length === 0) {
    return ''
  }

  return [
    'Referenced Talk chats:',
    ...chats.map((chat) => {
      const parts = [`- ${chat.label}`, `status: ${chat.status}`]
      if (chat.summary?.trim()) {
        parts.push(`summary: ${chat.summary.trim()}`)
      }
      if (chat.latestAssistantOutput?.trim()) {
        parts.push(`latest output: ${chat.latestAssistantOutput.trim()}`)
      }
      return parts.join('; ')
    }),
  ].join('\n')
}

function TalkTaskRunningIndicator() {
  return (
    <span
      data-talk-running-indicator="true"
      data-talk-running-indicator-location="task-card"
      className="block size-3.5 shrink-0 text-[color:var(--talk-accent-button)]"
      aria-hidden="true"
    >
      <span
        data-talk-running-indicator-spinner="true"
        className="marble-stepped-spinner block size-full will-change-transform"
      >
        <LoaderCircle className="size-full" />
      </span>
    </span>
  )
}

function TalkTaskCardView({
  label,
  draft = false,
  metadataPending,
  status,
  fresh,
  description,
  tools,
  attachments,
  dragging,
  dropTarget = false,
  minimized,
  placement,
  selected,
  onPointerDown,
  onClick,
  onMinimize,
  onRemove,
  onAttachmentClick,
}: {
  label: string
  draft?: boolean
  metadataPending: boolean
  status: TalkRunStatus
  fresh: boolean
  description: string
  tools: ToolGroup[]
  attachments: TalkTaskCardAttachment[]
  dragging: boolean
  dropTarget?: boolean
  minimized?: boolean
  placement: 'side' | 'active'
  selected: boolean
  onPointerDown?: (event: ReactPointerEvent<HTMLDivElement>) => void
  onClick: (event?: ReactMouseEvent<HTMLDivElement>) => void
  onMinimize?: () => void
  onRemove?: () => void
  onAttachmentClick?: (path: string) => void
}) {
  const borderClass =
    draft
      ? 'border-[3px] border-dashed border-[color:var(--talk-accent-ring)] shadow-[0_0_24px_var(--talk-accent-glow),0_16px_40px_rgba(0,0,0,0.3)]'
      : dropTarget
        ? 'border-[color:var(--talk-accent-ring)] shadow-[0_0_28px_var(--talk-accent-glow),0_16px_40px_rgba(0,0,0,0.3)]'
        : status === 'failed'
          ? 'border-[#d39b9b]/45'
          : selected
            ? 'border-[color:var(--talk-accent-ring)] shadow-[0_0_22px_var(--talk-accent-glow),0_16px_40px_rgba(0,0,0,0.3)]'
            : status === 'completed' && fresh
              ? 'border-[#7ed9a0]/60 shadow-[0_0_28px_rgba(126,217,160,0.3),0_16px_40px_rgba(0,0,0,0.3)]'
              : placement === 'side'
                ? 'border-[color:var(--talk-side-card-border)]'
                : 'border-[color:var(--talk-active-card-border)]'
  const hasAttachments = attachments.length > 0 && Boolean(onAttachmentClick)
  const statusIcon =
    draft ? null : status === 'running' ? (
      <TalkTaskRunningIndicator />
    ) : status === 'completed' && fresh ? (
      <CheckCircle2 className="size-3.5 shrink-0 text-[#7ed9a0]" />
    ) : status === 'failed' ? (
      <TriangleAlert className="size-3.5 shrink-0 text-[#d39b9b]" />
    ) : null
  const titleClass = `line-clamp-2 min-w-0 flex-1 break-words pr-9 text-[15px] font-semibold leading-5 ${
    minimized
      ? 'text-[color:var(--talk-foreground-text-muted)]'
      : 'text-[color:var(--talk-foreground-text)]'
  }`
  const [attachmentTooltip, setAttachmentTooltip] =
    useState<TalkTaskCardAttachmentTooltip | null>(null)
  const backgroundClassName =
    placement === 'side'
      ? 'bg-[color:var(--talk-side-card-background)]'
      : 'bg-[color:var(--talk-active-card-background)]'

  function showAttachmentTooltip(name: string, element: HTMLElement) {
    const rect = element.getBoundingClientRect()
    setAttachmentTooltip({
      name,
      anchorRect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      },
    })
  }

  function hideAttachmentTooltip() {
    setAttachmentTooltip(null)
  }

  return (
    <div
      role="button"
      tabIndex={0}
      data-talk-task-card="true"
      onPointerDown={onPointerDown}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) {
          return
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onClick()
        }
      }}
      style={{
        ...TALK_CARD_FOREGROUND_STYLE,
        height: TALK_TASK_CARD_HEIGHT_PX,
      }}
      className={`group/card relative flex w-full touch-none flex-col overflow-hidden rounded-[20px] border px-5 py-4 text-left shadow-[0_16px_40px_var(--talk-foreground-shadow)] outline-none transition hover:-translate-y-0.5 hover:brightness-[1.03] focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#35434f] ${backgroundClassName} ${
        dragging
          ? 'cursor-grabbing transition-none brightness-[1.05]'
          : onPointerDown && !minimized
            ? 'cursor-grab'
            : 'cursor-pointer'
      } ${borderClass}`}
    >
      {onMinimize || onRemove ? (
        <div
          className="absolute right-2 top-2 z-20 flex items-center gap-0.5 opacity-0 transition group-hover/card:opacity-100 focus-within:opacity-100"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        >
          {onMinimize && !minimized ? (
            <button
              type="button"
              data-focus-composer-on-type="true"
              className="grid size-6 place-items-center rounded-full text-[color:var(--talk-foreground-text-subtle)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
              aria-label="Minimize card"
              title="Minimize card"
              onClick={onMinimize}
            >
              <Minus className="size-3.5" />
            </button>
          ) : null}
          {onRemove ? (
            <button
              type="button"
              data-focus-composer-on-type="true"
              className="grid size-6 place-items-center rounded-full text-[color:var(--talk-foreground-text-subtle)] transition hover:bg-red-400/10 hover:text-[#b55050] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
              aria-label="Remove card"
              title="Remove card"
              onClick={onRemove}
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="relative flex flex-1 flex-col">
        <div className="flex items-center gap-2">
          {statusIcon}
          <p className={titleClass}>
            {metadataPending ? (
              <span className="block w-full" aria-label="Generating task title">
                <span className="block h-4 w-3/4 animate-pulse rounded-full bg-[color:var(--talk-foreground-inner-background-hover)]" />
              </span>
            ) : label}
          </p>
        </div>
        {description ? (
          <p
            data-talk-task-card-description="true"
            className={`mt-2 line-clamp-2 text-[11px] leading-4 text-[color:var(--talk-foreground-text-muted)] ${
              hasAttachments ? 'pr-10' : ''
            }`}
          >
            {description}
          </p>
        ) : null}
        <div className={hasAttachments ? 'mt-auto pt-3 pr-10' : 'mt-auto pt-3'}>
          <TalkTaskToolIcons tools={tools} className="" />
        </div>
      </div>
      {hasAttachments ? (
        <div
          className="pointer-events-none absolute bottom-3 right-3 flex items-end"
        >
          {attachments.map((attachment, index) => {
            const newest = index === attachments.length - 1
            const freshAttachment = fresh && attachment.fresh
            return (
              <button
                type="button"
                key={attachment.path}
                aria-label={`Open ${attachment.name}`}
                onPointerEnter={(event) =>
                  showAttachmentTooltip(attachment.name, event.currentTarget)
                }
                onPointerLeave={hideAttachmentTooltip}
                onFocus={(event) =>
                  showAttachmentTooltip(attachment.name, event.currentTarget)
                }
                onBlur={hideAttachmentTooltip}
                onPointerDown={(event) => {
                  event.stopPropagation()
                }}
                onClick={(event) => {
                  event.stopPropagation()
                  hideAttachmentTooltip()
                  onAttachmentClick?.(attachment.path)
                }}
                className={`pointer-events-auto grid size-9 cursor-pointer place-items-center rounded-xl border text-[color:var(--talk-accent-button)] transition hover:-translate-y-0.5 hover:border-[color:var(--talk-accent-border)] hover:brightness-[1.03] hover:text-[color:var(--talk-foreground-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#35434f] ${backgroundClassName} ${
                  freshAttachment
                    ? 'border-[#59606b] shadow-[0_10px_24px_rgba(0,0,0,0.34),0_0_16px_rgba(126,217,160,0.10)]'
                    : 'border-[color:var(--talk-foreground-inner-border)] shadow-[0_10px_24px_rgba(0,0,0,0.18)]'
                } ${
                  index > 0 ? '-ml-3' : ''
                }`}
                style={{
                  transform: `rotate(${newest ? 7 : -7}deg)`,
                  zIndex: index + 1,
                }}
              >
                <WorkspaceFileIcon
                  path={attachment.path}
                  className="size-5"
                  fallbackIconClassName="text-[color:var(--talk-foreground-text-muted)]"
                />
              </button>
            )
          })}
        </div>
      ) : null}
      {attachmentTooltip && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="tooltip"
              className="pointer-events-none fixed z-[9999] max-w-[240px] rounded-md border border-white/10 bg-[#2d3137] px-3 py-2 text-[11px] font-medium leading-4 text-[#d4d8dd] shadow-[0_14px_34px_rgba(7,10,14,0.28)]"
              style={{
                left: `${
                  attachmentTooltip.anchorRect.left +
                  attachmentTooltip.anchorRect.width / 2
                }px`,
                top: `${
                  attachmentTooltip.anchorRect.top +
                  attachmentTooltip.anchorRect.height +
                  10
                }px`,
                transform: 'translateX(-50%)',
              }}
            >
              <span className="break-all">{attachmentTooltip.name}</span>
              <span className="absolute left-1/2 top-[-5px] size-2.5 -translate-x-1/2 rotate-45 border-l border-t border-white/10 bg-[#2d3137]" />
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}

function TalkStarterSuggestionPills({
  suggestions,
  toolGroups,
  disabled,
  loading,
  visibleCount = TALK_STARTER_SUGGESTION_VISIBLE_COUNT,
  onSuggestionClick,
}: {
  suggestions: TalkModeAmbientSuggestion[]
  toolGroups: ToolGroup[]
  disabled: boolean
  loading: boolean
  visibleCount?: number
  onSuggestionClick: (suggestion: TalkModeAmbientSuggestion) => void
}) {
  const {
    page,
    pillMotionClassName,
    pauseRotation,
    resumeRotation,
  } = useAmbientSuggestionRotation({
    suggestionCount: suggestions.length,
    visibleCount,
    rotationMs: TALK_SUGGESTIONS_ROTATION_MS,
  })
  const groupsById = useMemo(
    () => new Map(toolGroups.map((group) => [group.id, group])),
    [toolGroups],
  )
  const visibleSuggestions = useMemo(() => {
    if (suggestions.length <= visibleCount) {
      return suggestions
    }

    const startIndex = (page * visibleCount) % suggestions.length
    return Array.from(
      { length: visibleCount },
      (_, index) => suggestions[(startIndex + index) % suggestions.length],
    ).filter(Boolean)
  }, [page, suggestions, visibleCount])

  if (visibleSuggestions.length === 0 && !loading) {
    return null
  }

  return (
    <div
      className="pointer-events-auto flex min-h-[38px] w-fit max-w-[720px] items-center justify-center overflow-visible"
      data-testid="talk-starter-suggestion-pills"
      onMouseEnter={pauseRotation}
      onMouseLeave={resumeRotation}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-center gap-2">
        {loading && visibleSuggestions.length === 0
          ? Array.from({ length: visibleCount }, (_, index) => (
              <span
                key={`loading-${index}`}
                className="h-[30px] rounded-full border border-[color:var(--talk-card-inner-border)] bg-[color:var(--talk-input-background)] shadow-[0_2px_8px_var(--talk-card-shadow)]"
                style={{
                  width: `${124 + index * 24}px`,
                }}
              />
            ))
          : null}
        {visibleSuggestions.map((suggestion, index) => {
          const tool = suggestion.toolId ? groupsById.get(suggestion.toolId) : null

          return (
            <button
              key={`${page}-${index}-${suggestion.text}-${suggestion.toolId ?? 'marble'}`}
              type="button"
              disabled={disabled}
              onClick={() => onSuggestionClick(suggestion)}
              className={`${pillMotionClassName} inline-flex max-w-[220px] items-center gap-1.5 rounded-full border border-[color:var(--talk-card-inner-border)] bg-[color:var(--talk-input-background)] px-3.5 py-1.5 text-[12px] font-medium text-[color:var(--talk-card-text-muted)] shadow-[0_2px_8px_var(--talk-card-shadow)] transition hover:border-[color:var(--talk-accent-border)] hover:bg-[color:var(--talk-tool-button-background-hover)] hover:text-[color:var(--talk-card-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:pointer-events-none disabled:opacity-50`}
              title={suggestion.text}
            >
              {tool ? (
                <AppGroupIcon
                  name={tool.name}
                  iconUrl={tool.iconUrl}
                  iconName={tool.iconName}
                  className="size-3.5 shrink-0 rounded-sm object-contain"
                />
              ) : (
                <span className="size-2 rounded-full bg-[color:var(--talk-accent-dot)]" />
              )}
              <span className="min-w-0 truncate">{suggestion.text}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function isEditableElement(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false

  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  )
}

function useTalkBubbles(
  getIntent: () => string,
  refreshVersion: number,
  enabled: boolean,
) {
  const [bubbles, setBubbles] = useState<TasteBoardBubble[]>([])
  const [pendingCount, setPendingCount] = useState(0)
  const pendingRef = useRef<TasteBoardBubble[]>([])
  const historyRef = useRef<string[]>([])
  const genActiveRef = useRef(false)
  const generationEpochRef = useRef(0)
  const genSideRef = useRef(0)
  const starterCursorRef = useRef(0)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const getIntentRef = useRef(getIntent)
  const enabledRef = useRef(enabled)
  getIntentRef.current = getIntent
  enabledRef.current = enabled

  const pushPending = useCallback((questions: string[]) => {
    const seen = new Set(
      historyRef.current.map((entry) =>
        entry.trim().toLowerCase().replace(/\s+/g, ' '),
      ),
    )
    const nextBubbles: TasteBoardBubble[] = []

    for (const question of questions) {
      const text = question.trim()
      const key = text.toLowerCase().replace(/\s+/g, ' ')
      if (!text || seen.has(key)) {
        continue
      }

      seen.add(key)
      historyRef.current.push(text)
      nextBubbles.push(
        createTasteBoardBubble({
          text,
          side: genSideRef.current++ % 2 === 0 ? 'left' : 'right',
          kind: 'generated',
          startDelayMs: 0,
        }),
      )
    }

    if (nextBubbles.length > 0) {
      pendingRef.current = [...pendingRef.current, ...nextBubbles].slice(
        -TALK_BUBBLE_PENDING_LIMIT,
      )
      setPendingCount(pendingRef.current.length)
    }

    return nextBubbles.length > 0
  }, [])

  const requestQuestions = useCallback(async () => {
    if (genActiveRef.current || !enabledRef.current) {
      return
    }

    genActiveRef.current = true
    const generationEpoch = generationEpochRef.current
    try {
      const intent = getIntentRef.current()

      if (intent.length < 5) {
        const cursor = starterCursorRef.current
        const starters = Array.from(
          { length: TALK_BUBBLE_VISIBLE_COUNT },
          (_, offset) =>
            TALK_STARTER_QUESTIONS[(cursor + offset) % TALK_STARTER_QUESTIONS.length],
        )
        starterCursorRef.current =
          (cursor + TALK_BUBBLE_VISIBLE_COUNT) % TALK_STARTER_QUESTIONS.length
        // Starters repeat over time, so let them re-enter the queue.
        historyRef.current = historyRef.current.filter(
          (entry) => !TALK_STARTER_QUESTIONS.includes(entry),
        )
        pushPending(starters)
        return
      }

      const result = await window.marble.generateTalkModeBubbleQuestions({
        intent,
        previousQuestions: [...historyRef.current],
      })

      if (!enabledRef.current || generationEpoch !== generationEpochRef.current) {
        return
      }

      if (!pushPending(result.questions)) {
        retryTimerRef.current = setTimeout(() => {
          retryTimerRef.current = null
          void requestQuestions()
        }, TALK_BUBBLE_RETRY_DELAY_MS)
      }
    } catch {
      if (enabledRef.current && generationEpoch === generationEpochRef.current) {
        retryTimerRef.current = setTimeout(() => {
          retryTimerRef.current = null
          void requestQuestions()
        }, TALK_BUBBLE_RETRY_DELAY_MS)
      }
    } finally {
      genActiveRef.current = false
    }
  }, [pushPending])

  const clearQueuedBubbles = useCallback(() => {
    generationEpochRef.current += 1
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current)
      retryTimerRef.current = null
    }
    pendingRef.current = []
    setPendingCount(0)
    setBubbles([])
  }, [])

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current)
      }
    }
  }, [])

  // Conversation turns pause bubbles during replies, then regenerate after
  // the caption has faded out so old prompts do not compete with the reply.
  useEffect(() => {
    if (!enabled) {
      clearQueuedBubbles()
      return
    }

    if (refreshVersion === 0) {
      return
    }

    clearQueuedBubbles()
    void requestQuestions()
  }, [clearQueuedBubbles, enabled, refreshVersion, requestQuestions])

  useEffect(() => {
    if (!enabled) {
      return
    }

    if (bubbles.length >= TALK_BUBBLE_VISIBLE_COUNT) {
      return
    }

    if (pendingRef.current.length === 0) {
      void requestQuestions()
      return
    }

    const refillTimer = window.setTimeout(() => {
      const openSlots = TALK_BUBBLE_VISIBLE_COUNT - bubbles.length
      const nextBubbles = pendingRef.current
        .slice(0, openSlots)
        .map((bubble, index) => ({
          ...bubble,
          startDelayMs: bubbles.length === 0 ? index * TALK_BUBBLE_STAGGER_MS : 0,
        }))
      pendingRef.current = pendingRef.current.slice(nextBubbles.length)
      setPendingCount(pendingRef.current.length)
      setBubbles((current) => [...current, ...nextBubbles])
    }, TALK_BUBBLE_REFILL_DELAY_MS)

    return () => window.clearTimeout(refillTimer)
  }, [bubbles.length, enabled, pendingCount, requestQuestions])

  const removeBubble = useCallback((bubble: TasteBoardBubble) => {
    setBubbles((current) => current.filter((entry) => entry.id !== bubble.id))
  }, [])

  return { bubbles, removeBubble }
}

function TalkComposerModePicker({
  mode,
  disabled,
  onChange,
}: {
  mode: TalkComposerMode
  disabled: boolean
  onChange: (mode: TalkComposerMode) => void
}) {
  const [open, setOpen] = useState(false)
  const selectedMode = TALK_COMPOSER_MODES.find((option) => option.id === mode)

  return (
    <div
      className="relative mb-0.5 h-7 w-20 shrink-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false)
        }
      }}
      data-testid="talk-composer-mode-picker"
    >
      {open ? (
        <div
          role="menu"
          aria-label="Message mode"
          className="absolute bottom-full left-0 z-[80] mb-3 flex w-52 flex-col gap-1 rounded-xl border border-[color:var(--talk-input-border)] bg-[color:var(--talk-input-background)] p-1.5 shadow-[0_18px_42px_var(--talk-foreground-shadow)]"
          data-testid="talk-composer-mode-menu"
        >
          {TALK_COMPOSER_MODES.map((option) => {
            const selected = option.id === mode

            return (
              <button
                key={option.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => {
                  onChange(option.id)
                  setOpen(false)
                }}
                className={`flex h-10 w-full items-center rounded-lg px-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)] ${
                  selected
                    ? 'bg-[color:var(--talk-foreground-inner-background-hover)]'
                    : 'hover:bg-[color:var(--talk-foreground-inner-background)]'
                }`}
              >
                <span className="text-[12px] font-medium text-[color:var(--talk-foreground-text)]">
                  {option.label}
                </span>
                <span className="ml-2 text-[11px] text-[color:var(--talk-foreground-text-subtle)]">
                  {option.description}
                </span>
                {selected ? (
                  <Check
                    className="ml-auto size-3.5 text-[color:var(--talk-foreground-text-muted)]"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex h-7 w-full items-center justify-between rounded-lg bg-[color:var(--talk-foreground-inner-background)] px-2.5 text-[11px] font-medium text-[color:var(--talk-foreground-text-muted)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)] disabled:cursor-default disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)]"
      >
        <span>{selectedMode?.label ?? mode}</span>
        <ChevronDown
          className={`size-3 transition ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
    </div>
  )
}

export function TalkMode({
  memoryContext: latestMemoryContext,
  memoryText,
  aiConnection,
  aiReady,
  providerKeys,
  onSetProviderKey,
  codexAuthStatus,
  onSignOutChatGpt,
  mcpServers,
  mcpServerStatuses,
  mcpServersLoaded,
  mcpServerStatusesLoaded,
  mcpLoading,
  mcpBusyAction,
  mcpError,
  mcpOauthLoginSetup,
  selectedAiProvider,
  openAiApiKeyInput,
  claudeApiKeyInput,
  claudeModelInput,
  setupBusyAction,
  setupError,
  persistenceError,
  appVersion,
  initialTalkSurface,
  talkTheme,
  appearanceMode,
  talkShowIntroMessage,
  talkShowSuggestionPills,
  talkShowHoldingWidget,
  talkShowMarbleOutputFiles,
  reasoningEffort,
  chatGptModel,
  chatGptModels,
  onRefreshChatGptModels,
  appUpdateReadyInSettings,
  appUpdateVersion,
  appUpdateDescription,
  appUpdateInstallBusy,
  workspaceRoot,
  workspaceTitle,
  workspaceFiles,
  workflowThreads,
  orbItems,
  mcpToolGroups,
  boards,
  activeBoardId,
  onCreateBoard,
  onSetActiveBoard,
  taskCards,
  onTaskCardsChange,
  taskCardGroups,
  onTaskCardGroupsChange,
  onCreateTaskCard,
  onCreateCustomWidgetTask,
  onUpdateTaskCardMetadata,
  onUpdateTaskCardLayout,
  onUpdateTaskCardActivity,
  onDeleteTaskCard,
  onUpsertTaskCardGroup,
  onDeleteTaskCardGroup,
  onGenerateTaskCardGroupLabel,
  onAppendTranscriptToMemory,
  connectedApifyActors,
  onConnectApifyStoreActor,
  onDisconnectApifyStoreActor,
  onRefreshMcpServers,
  onAddCustomMcpServer,
  onLoginMcpServer,
  onCancelMcpServerLogin,
  onRemoveMcpServer,
  onSetSelectedAiProvider,
  onSetOpenAiApiKeyInput,
  onSetClaudeApiKeyInput,
  onSetClaudeModelInput,
  onSaveAiConnection,
  onPrepareAiConnectionSettings,
  onResetAiConnectionDraft,
  onSetTalkTheme,
  onSetAppearanceMode,
  onSetTalkSurface,
  onSetTalkShowIntroMessage,
  onSetTalkShowSuggestionPills,
  onSetTalkShowHoldingWidget,
  onSetTalkShowMarbleOutputFiles,
  onSetReasoningEffort,
  onSetChatGptModel,
  onInstallAppUpdate,
  onCreateWorkspace,
  onOpenWorkspace,
  onSelectWorkspace,
  onRenameWorkspace,
  onImportWorkspaceFiles,
  onCreateMarkdownFile,
  onDeleteWorkspaceFile,
  onRenameWorkspaceFile,
  onDropExternalFiles,
  onClose,
  savedTasksEnabled,
  savedTasks,
  savedTasksLoading = false,
  openSavedTaskId = null,
  onOpenSavedTaskHandled,
  openTaskCardId = null,
  onOpenTaskCardHandled,
  chatSearchScrollTarget = null,
  onChatSearchScrollHandled,
  onRunTask,
  onPrepareSavedTask,
  onSaveTask,
  onDeleteSavedTask,
  onSendCardFollowUp,
  onSubmitImageRefinement,
  onStopCardRun,
}: TalkModeProps) {
  const openingReply = useMemo(
    () =>
      getTalkOpeningReply({
        hasFiles: workspaceFiles.some((entry) => entry.type === 'file'),
        hasMemory: Boolean(stripMemoryTags(memoryText)),
      }),
    [memoryText, workspaceFiles],
  )
  const talkRootRef = useRef<HTMLDivElement | null>(null)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const prototypePaletteRef = useRef<TalkPrototypePalette>({
    ...DEFAULT_TALK_PROTOTYPE_PALETTE,
  })
  const prototypeBackgroundRef = useRef<string | null>(null)
  const sessionMemoryContextStateRef = useRef<ReturnType<
    typeof createTalkSessionMemoryContextState
  > | null>(null)
  if (!sessionMemoryContextStateRef.current) {
    sessionMemoryContextStateRef.current =
      createTalkSessionMemoryContextState(latestMemoryContext)
  }
  const memoryContext = sessionMemoryContextStateRef.current.getReplyContext()
  const toolWidgetContainerRef = useRef<HTMLDivElement | null>(null)
  const composerStackRef = useRef<HTMLDivElement | null>(null)
  const composerStackHeightRef = useRef(0)
  const composerTagRowRef = useRef<HTMLDivElement | null>(null)
  const composerTagRowClipRef = useRef<HTMLDivElement | null>(null)
  const composerFormRef = useRef<HTMLFormElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const composerTextControlRef = useRef<TalkComposerTextControl | null>(null)
  const workspaceRenameInputRef = useRef<HTMLInputElement | null>(null)

  useTypeToFocusComposer(inputRef)
  const openingReplyRef = useRef(openingReply)
  const shouldShowIntroOnMountRef = useRef(talkShowIntroMessage)
  const historyRef = useRef<TalkModeHistoryTurn[]>(
    talkShowIntroMessage ? [{ role: 'marble', text: openingReply }] : [],
  )
  const includeOpeningReplyInNextTranscriptRef = useRef(talkShowIntroMessage)
  const thinkingRef = useRef(false)
  const taskFollowUpSendingRef = useRef(false)
  const stopHoldingDiscussionRef = useRef<() => void>(() => {})
  const openHoldingIntentionRef = useRef<
    (
      intention: HallwayIntentionItem,
      options?: TalkHoldingOpenOptions,
    ) => void
  >(() => {})

  const [workspaceRenameEditing, setWorkspaceRenameEditing] = useState(false)
  const [workspaceRenameDraft, setWorkspaceRenameDraft] = useState(workspaceTitle)
  const [workspaceRenameSubmitting, setWorkspaceRenameSubmitting] =
    useState(false)
  const [composerStackHeightPx, setComposerStackHeightPx] = useState(0)
  const [inputHasMultipleVisualRows, setInputHasMultipleVisualRows] = useState(false)
  const [replyQuestion, setReplyQuestion] = useState<string | null>(null)
  const holdingDiscussion = useHoldingDiscussionState()
  const stopHoldingDiscussionState = holdingDiscussion.stop
  const revealHoldingDiscussionState = holdingDiscussion.revealDraft
  const [
    holdingQuestionStageBottomReservedPx,
    setHoldingQuestionStageBottomReservedPx,
  ] = useState(0)
  const [latestReply, setLatestReply] = useState('')
  const [replySeq, setReplySeq] = useState(0)
  const [replyVisible, setReplyVisible] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [taskFollowUpSending, setTaskFollowUpSending] = useState(false)
  const [taskStopBusy, setTaskStopBusy] = useState(false)
  const [task, setTask] = useState<TalkTaskDraft | null>(null)
  const [taskPreparingDraft, setTaskPreparingDraft] =
    useState<TalkTaskPreparingDraft | null>(null)
  const [
    draftReplyCaptionBelowMeasurement,
    setDraftReplyCaptionBelowMeasurement,
  ] = useState<TalkDraftReplyCaptionBelowMeasurement | null>(null)
  const [taskSource, setTaskSource] = useState<TalkDraftTaskSource>(null)
  const [taskPromptMemoryContext, setTaskPromptMemoryContext] =
    useState<MarbleMemoryContext>(memoryContext)
  const [taskVersion, setTaskVersion] = useState(0)
  const [taskDocument, setTaskDocument] = useState<WorkflowPromptDocument | null>(null)
  const [taskDocumentLoading, setTaskDocumentLoading] = useState(false)
  const [compiledTaskPrompt, setCompiledTaskPrompt] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [boardCreateBusy, setBoardCreateBusy] = useState(false)
  const [boardTransitionOffsetPx, setBoardTransitionOffsetPx] = useState(0)
  const boardSwipeStateRef = useRef(createTalkBoardSwipeState())
  const boardSwipeIdleRef = useRef<number | null>(null)
  const boardTransitionFrameRef = useRef<number | null>(null)
  const [transcriptPersistenceError, setTranscriptPersistenceError] =
    useState<string | null>(null)
  const [taskStarting, setTaskStarting] = useState(false)
  const [runningSavedTaskId, setRunningSavedTaskId] = useState<string | null>(null)
  const [taskSubmitScrollRequest, setTaskSubmitScrollRequest] = useState<{
    cardId: string
    minTurnCount: number
    requestId: number
  } | null>(null)
  const [saveTaskState, setSaveTaskState] = useState<TalkSaveTaskUiState>({
    status: 'idle',
    message: '',
  })
  const [revealSavedTaskId, setRevealSavedTaskId] = useState<string | null>(null)
  const [shortcutsPanelOpen, setShortcutsPanelOpen] = useState(false)
  const [palettePanelOpen, setPalettePanelOpen] = useState(false)
  const [talkSurface, setTalkSurface] =
    useState<TalkSurface>(
      TALK_WORKSPACE_TOGGLE_ENABLED ? initialTalkSurface : 'home',
    )
  const [composerMode, setComposerMode] = useState<TalkComposerMode>('discuss')
  const [directRunMetadataPendingCardIds, setDirectRunMetadataPendingCardIds] =
    useState<Set<string>>(new Set())
  const [openCardId, setOpenCardId] = useState<string | null>(null)
  const [openFilePath, setOpenFilePath] = useState<string | null>(null)
  const [fileViewerExpanded, setFileViewerExpanded] = useState(false)
  const [mainWindowFocused, setMainWindowFocused] = useState(false)
  const [freshDoneCardIds, setFreshDoneCardIds] = useState<Set<string>>(new Set())
  const [announcementQueue, setAnnouncementQueue] = useState<string[]>([])

  const [taskCardDragState, setTaskCardDragState] =
    useState<TalkTaskCardDragState | null>(null)
  const [boardTransferDrag, setBoardTransferDrag] =
    useState<TalkBoardTransferDrag | null>(null)
  const boardTransferTargetIdRef = useRef<string | null>(null)
  const [boardTransferNotice, setBoardTransferNotice] =
    useState<TalkBoardTransferNotice | null>(null)
  const {
    preview: taskCardDragPreview,
    setPreview: setTaskCardDragPreview,
    schedulePreview: scheduleTaskCardDragPreview,
    clearPendingPreview: clearPendingTaskCardDragPreview,
  } = useAnimationFramePreview<TalkTaskCardDragPreview>()
  const [taskCardGroupDragState, setTaskCardGroupDragState] =
    useState<TalkTaskCardGroupDragState | null>(null)
  const {
    preview: taskCardGroupDragPreview,
    setPreview: setTaskCardGroupDragPreview,
    schedulePreview: scheduleTaskCardGroupDragPreview,
    clearPendingPreview: clearPendingTaskCardGroupDragPreview,
  } = useAnimationFramePreview<TalkTaskCardGroupDragPreview>()
  const [taskCardDropGroupId, setTaskCardDropGroupId] =
    useState<string | null>(null)
  const [taskCardDropCardId, setTaskCardDropCardId] =
    useState<string | null>(null)
  const [boardSize, setBoardSize] = useState<TalkBoardSize>({
    width: 0,
    height: 0,
  })
  // Wheel/drag scroll offset for the staged or minimized task-card column.
  // Scroll is kept in refs so wheel events can move the card layer without
  // rerendering the whole Talk surface on every tick.
  const stageStackScrollYRef = useRef(0)
  const stageStackContentRef = useRef<HTMLDivElement | null>(null)
  const stageStackScrollbarThumbRef = useRef<HTMLDivElement | null>(null)
  const stageStackScrollFrameRef = useRef<number | null>(null)
  const stageStackScrollMetricsRef = useRef({
    maxScroll: 0,
    thumbTravel: 0,
  })
  // True only while the user is actively scrolling the column, so we can drop
  // the staged cards' 420ms top transition and let them track the scroll 1:1
  // (the transition still plays for the open/stage slide-in animations).
  const [stageStackScrolling, setStageStackScrolling] = useState(false)
  const stageStackScrollingRef = useRef(false)
  const stageStackScrollIdleRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  )
  const stageStackThumbDragRef = useRef<{
    startClientY: number
    startScroll: number
  } | null>(null)
  const [toolWidgetExpanded, setToolWidgetExpanded] = useState(false)
  const [toolShortcutHintsVisible, setToolShortcutHintsVisible] = useState(false)
  const [toolInventoryOpen, setToolInventoryOpen] = useState(false)
  const [toolInventoryMounted, setToolInventoryMounted] = useState(false)
  const [toolInventoryOriginRect, setToolInventoryOriginRect] =
    useState<TalkToolInventoryOriginRect | null>(null)
  const toolInventoryOpenFrameRef = useRef<number | null>(null)
  const [pinnedToolIds, setPinnedToolIds] = useState<string[] | null>(() =>
    loadTalkPinnedToolIds(window.localStorage),
  )
  const [cachedMcpToolGroups, setCachedMcpToolGroups] = useState<
    TalkCachedMcpToolGroup[]
  >(() => loadTalkCachedMcpToolGroups(window.localStorage))
  const [integrationPickerOpen, setIntegrationPickerOpen] = useState(false)
  const [customMcpOpen, setCustomMcpOpen] = useState(false)
  const {
    connections: composioConnections,
    connectionsReady: composioConnectionsReady,
    syncError: composioSyncError,
    commitConnections: commitComposioConnections,
  } = useComposioConnections(providerKeys.composio)
  const pendingPinnedComposioToolkitSlugsRef = useRef(new Set<string>())
  const pendingPinnedCustomMcpServerNamesRef = useRef(new Set<string>())
  const pendingPinnedApifyActorIdsRef = useRef(new Set<string>())
  const handleComposioConnectionStarted = useCallback((toolkitSlug: string) => {
    pendingPinnedComposioToolkitSlugsRef.current.add(toolkitSlug)
  }, [])
  const composioConnectionActions = useComposioConnectionActions({
    configured: providerKeys.composio,
    syncError: composioSyncError,
    connections: composioConnections,
    connectionsReady: composioConnectionsReady,
    onConnectionsChange: commitComposioConnections,
    onConnectionStarted: handleComposioConnectionStarted,
  })
  const handleAddCustomMcpServer = useCallback(
    async (input: AddCodexMcpServerInput) => {
      pendingPinnedCustomMcpServerNamesRef.current.add(input.name)
      const added = await onAddCustomMcpServer(input)
      if (!added) {
        pendingPinnedCustomMcpServerNamesRef.current.delete(input.name)
      }
      return added
    },
    [onAddCustomMcpServer],
  )
  const handleConnectApifyStoreActor = useCallback(
    async (actor: ApifyStoreActor) => {
      pendingPinnedApifyActorIdsRef.current.add(actor.actorId)
      try {
        await onConnectApifyStoreActor(actor)
      } catch (error) {
        pendingPinnedApifyActorIdsRef.current.delete(actor.actorId)
        throw error
      }
    },
    [onConnectApifyStoreActor],
  )
  const closeIntegrationPicker = useCallback(() => setIntegrationPickerOpen(false), [])
  const [toolWidgetPosition, setToolWidgetPosition] = useState(() =>
    getInitialTalkToolWidgetPosition(null),
  )
  const [toolWidgetDragState, setToolWidgetDragState] =
    useState<TalkToolWidgetDragState | null>(null)
  const [toolWidgetMovedDuringStage, setToolWidgetMovedDuringStage] =
    useState(false)
  const [filesWidgetExpanded, setFilesWidgetExpanded] = useState(false)
  const [filesWidgetFolderPath, setFilesWidgetFolderPath] = useState<string | null>(
    null,
  )
  const [filesWidgetCreatingFile, setFilesWidgetCreatingFile] = useState(false)
  const [filesWidgetImporting, setFilesWidgetImporting] = useState(false)
  const [filesWidgetPosition, setFilesWidgetPosition] = useState(() =>
    getInitialTalkFilesWidgetPosition(null),
  )
  const [filesWidgetDragState, setFilesWidgetDragState] =
    useState<TalkFilesWidgetDragState | null>(null)
  const [filesWidgetMovedDuringStage, setFilesWidgetMovedDuringStage] =
    useState(false)
  const [holdingWidgetExpanded, setHoldingWidgetExpanded] = useState(false)
  const [holdingWidgetPosition, setHoldingWidgetPosition] = useState(() =>
    getInitialTalkHoldingWidgetPosition(null),
  )
  const [holdingWidgetDragState, setHoldingWidgetDragState] =
    useState<TalkHoldingWidgetDragState | null>(null)
  const [holdingWidgetMovedDuringStage, setHoldingWidgetMovedDuringStage] =
    useState(false)
  const [customWidgetEditorOpen, setCustomWidgetEditorOpen] = useState(false)
  const [freshHoldingIntentionId, setFreshHoldingIntentionId] =
    useState<string | null>(null)
  const previousHoldingIntentionIdsRef = useRef<Set<string> | null>(null)
  const pendingHoldingCaptureRef = useRef(false)
  const [activeBoardWidgetId, setActiveBoardWidgetId] =
    useState<TalkBoardWidgetId>('tools')
  const [selectedToolIds, setSelectedToolIds] = useState<string[]>([])
  const [selectedInstructionSkills, setSelectedInstructionSkills] = useState<
    CodexSkillSummary[]
  >([])
  const [selectedChatIds, setSelectedChatIds] = useState<string[]>([])
  const [attachedFiles, setAttachedFiles] = useState<TalkModeAttachedFile[]>([])
  const [attachedImageFiles, setAttachedImageFiles] = useState<
    TalkComposerAttachedImage[]
  >([])
  const [imageAttachmentBusy, setImageAttachmentBusy] = useState(false)
  const [composerWorkspaceFileDragActive, setComposerWorkspaceFileDragActive] =
    useState(false)
  const [composerToolDragActive, setComposerToolDragActive] = useState(false)
  const [ambientToolOrderIds, setAmbientToolOrderIds] = useState<string[]>([])
  const [toolWidgetOrderLockedIds, setToolWidgetOrderLockedIds] = useState<
    string[] | null
  >(null)
  const toolWidgetPointerInsideRef = useRef(false)
  const toolWidgetDraggingRef = useRef(false)
  const toolShortcutModifierHeldRef = useRef(false)
  const taskStageOpenRef = useRef(false)
  const pendingAmbientToolOrderIdsRef = useRef<string[] | null>(null)
  const [ambientSuggestions, setAmbientSuggestions] = useState<
    TalkModeAmbientSuggestion[]
  >([])
  const [ambientSuggestionsLoading, setAmbientSuggestionsLoading] = useState(false)
  const [starterSuggestionsVisible, setStarterSuggestionsVisible] = useState(true)
  const [settingsPanelOpen, setSettingsPanelOpen] = useState(false)
  const [sidePanelView, setSidePanelView] =
    useState<TalkSidePanelView>('settings')
  const replyHideTimerRef = useRef<number | null>(null)
  const taskDocumentSeqRef = useRef(0)
  const ambientUiSeqRef = useRef(0)
  const initialAmbientUiRequestedRef = useRef(false)
  const taskSuggestionSignatureRef = useRef('')
  const taskSubmitScrollRequestSeqRef = useRef(0)
  const taskCardsRef = useRef<TalkTaskCard[]>([])
  const taskCardGroupsRef = useRef<TalkTaskCardGroup[]>([])
  const workflowThreadsRef = useRef<TalkTaskThread[]>([])
  const attachedImagePreviewUrlsRef = useRef<Set<string>>(new Set())
  const cardStatusRef = useRef<Map<string, TalkRunStatus>>(new Map())
  const cardActivitySignatureRef = useRef<Map<string, string>>(new Map())
  const didTaskCardDragRef = useRef(false)
  const setTaskCards = onTaskCardsChange
  const taskCardBottomReservePx =
    getTalkTaskCardBottomReservePx(composerStackHeightPx)
  taskCardsRef.current = taskCards
  taskCardGroupsRef.current = taskCardGroups
  workflowThreadsRef.current = workflowThreads

  const getBoardTransferTarget = useCallback(
    (clientX: number, clientY: number) => {
      const element = document.elementFromPoint(clientX, clientY)
      const target = element?.closest<HTMLElement>(
        '[data-talk-board-transfer-id]',
      )
      const boardId = target?.dataset.talkBoardTransferId ?? null
      if (
        !boardId ||
        boardId === activeBoardId ||
        !boards.some((board) => board.boardId === boardId)
      ) {
        return null
      }
      return boardId
    },
    [activeBoardId, boards],
  )

  const updateBoardTransferDrag = useCallback(
    ({
      itemId,
      itemType,
      clientX,
      clientY,
    }: {
      itemId: string
      itemType: TalkBoardTransferDrag['itemType']
      clientX: number
      clientY: number
    }) => {
      const board = boardRef.current
      const boardRect = board?.getBoundingClientRect()
      const insideTransferZone = Boolean(
        boardRect &&
          boards.length > 1 &&
          clientX >= boardRect.left &&
          clientX <= boardRect.right &&
          clientY >= boardRect.top &&
          clientY <= boardRect.top + TALK_BOARD_TRANSFER_TRIGGER_HEIGHT_PX,
      )
      if (!insideTransferZone) {
        boardTransferTargetIdRef.current = null
        setBoardTransferDrag(null)
        return
      }

      const targetBoardId = getBoardTransferTarget(clientX, clientY)
      boardTransferTargetIdRef.current = targetBoardId
      setBoardTransferDrag((current) => {
        if (
          current?.itemId === itemId &&
          current.itemType === itemType &&
          current.targetBoardId === targetBoardId
        ) {
          return current
        }
        return { itemId, itemType, targetBoardId }
      })
    },
    [boards.length, getBoardTransferTarget],
  )

  const finishBoardTransferDrag = useCallback(
    (clientX: number, clientY: number) => {
      const targetBoardId =
        getBoardTransferTarget(clientX, clientY) ??
        boardTransferTargetIdRef.current
      boardTransferTargetIdRef.current = null
      setBoardTransferDrag(null)
      return targetBoardId
    },
    [getBoardTransferTarget],
  )

  const cancelBoardTransferDrag = useCallback(() => {
    boardTransferTargetIdRef.current = null
    setBoardTransferDrag(null)
  }, [])

  const showBoardTransferNotice = useCallback(
    (notice: TalkBoardTransferNotice) => {
      setBoardTransferNotice(notice)
    },
    [],
  )

  const updateCustomWidgetBoardTransferDrag = useCallback(
    (input: { itemId: string; clientX: number; clientY: number }) => {
      updateBoardTransferDrag({
        ...input,
        itemType: 'custom-widget',
      })
    },
    [updateBoardTransferDrag],
  )

  useEffect(() => {
    return () => {
      if (boardSwipeIdleRef.current !== null) {
        window.clearTimeout(boardSwipeIdleRef.current)
      }
      if (boardTransitionFrameRef.current !== null) {
        window.cancelAnimationFrame(boardTransitionFrameRef.current)
      }
    }
  }, [])

  const applyStageStackScrollStyles = useCallback((scrollOffset: number) => {
    if (stageStackContentRef.current) {
      stageStackContentRef.current.style.transform =
        `translate3d(0, ${-scrollOffset}px, 0)`
      stageStackContentRef.current.style.setProperty(
        TALK_TASK_CARD_STACK_SCROLL_OFFSET_CSS_VAR,
        `${scrollOffset}px`,
      )
    }

    if (stageStackScrollbarThumbRef.current) {
      const { maxScroll, thumbTravel } = stageStackScrollMetricsRef.current
      const thumbTop =
        maxScroll > 0 ? (scrollOffset / maxScroll) * thumbTravel : 0

      stageStackScrollbarThumbRef.current.style.transform =
        `translate3d(0, ${thumbTop}px, 0)`
    }
  }, [])

  const scheduleStageStackScrollStyleUpdate = useCallback(() => {
    if (stageStackScrollFrameRef.current !== null) {
      return
    }

    stageStackScrollFrameRef.current = window.requestAnimationFrame(() => {
      stageStackScrollFrameRef.current = null
      applyStageStackScrollStyles(stageStackScrollYRef.current)
    })
  }, [applyStageStackScrollStyles])

  const setStageStackScrollOffset = useCallback(
    (
      scrollOffset: number,
      options?: {
        force?: boolean
        immediate?: boolean
      },
    ) => {
      const { maxScroll } = stageStackScrollMetricsRef.current
      const nextScrollOffset = clamp(scrollOffset, 0, maxScroll)

      if (
        !options?.force &&
        nextScrollOffset === stageStackScrollYRef.current
      ) {
        return false
      }

      stageStackScrollYRef.current = nextScrollOffset

      if (options?.immediate) {
        if (stageStackScrollFrameRef.current !== null) {
          window.cancelAnimationFrame(stageStackScrollFrameRef.current)
          stageStackScrollFrameRef.current = null
        }
        applyStageStackScrollStyles(nextScrollOffset)
      } else {
        scheduleStageStackScrollStyleUpdate()
      }

      return true
    },
    [applyStageStackScrollStyles, scheduleStageStackScrollStyleUpdate],
  )

  useEffect(() => {
    let disposed = false
    const applyFocusState = (payload: { focused: boolean }) => {
      if (!disposed) {
        setMainWindowFocused(payload.focused)
      }
    }

    const unsubscribe = window.marble.onMainWindowFocusChanged(applyFocusState)
    void window.marble
      .getMainWindowFocusState()
      .then(applyFocusState)
      .catch((error) => {
        console.warn('Unable to read MarbleOS window focus state.', {
          message: error instanceof Error ? error.message : String(error),
        })
      })

    return () => {
      disposed = true
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!workspaceRenameEditing) {
      setWorkspaceRenameDraft(workspaceTitle)
    }
  }, [workspaceRenameEditing, workspaceTitle])

  useEffect(() => {
    if (!workspaceRenameEditing) {
      return
    }

    workspaceRenameInputRef.current?.focus()
    workspaceRenameInputRef.current?.select()
  }, [workspaceRenameEditing])

  const focusComposerInput = useCallback(() => {
    window.requestAnimationFrame(() => {
      inputRef.current?.focus()
    })
  }, [])

  const getComposerTextControl = useCallback(() => {
    const control = composerTextControlRef.current
    if (!control) {
      throw new Error('Talk composer text control is not mounted.')
    }
    return control
  }, [])

  const readComposerInput = useCallback(
    () => getComposerTextControl().getValue(),
    [getComposerTextControl],
  )

  const clearComposerInput = useCallback(() => {
    getComposerTextControl().clear()
  }, [getComposerTextControl])

  const restoreComposerInputIfEmpty = useCallback(
    (value: string) => {
      getComposerTextControl().restoreIfEmpty(value)
    },
    [getComposerTextControl],
  )

  const resetComposerAfterSubmitStart = useCallback(() => {
    clearComposerInput()
    setInputHasMultipleVisualRows(false)
    focusComposerInput()
  }, [clearComposerInput, focusComposerInput])

  const clearDraftTaskPromptDocument = useCallback(() => {
    setTaskDocument(null)
    setTaskDocumentLoading(false)
    setCompiledTaskPrompt('')
  }, [])

  const prepareDraftTaskPromptDocument = useCallback((nextTask: TalkTaskDraft) => {
    setTaskDocument(null)
    setTaskDocumentLoading(true)
    setCompiledTaskPrompt(nextTask.prompt)
  }, [])

  const getCardThread = useCallback(
    (card: TalkTaskCard) =>
      workflowThreadsRef.current.find((thread) => thread.id === card.threadRootId) ??
      null,
    [],
  )

  const getCardStatus = useCallback(
    (card: TalkTaskCard): TalkRunStatus => getCardThread(card)?.status ?? 'running',
    [getCardThread],
  )

  useEffect(() => {
    const targetCardId = openTaskCardId?.trim()
    if (!targetCardId) {
      return
    }

    const targetCard = taskCards.find((card) => card.cardId === targetCardId)
    if (!targetCard) {
      return
    }
    if (targetCard.boardId !== activeBoardId) {
      onSetActiveBoard(targetCard.boardId)
    }

    setFreshDoneCardIds((current) => {
      if (!current.has(targetCard.cardId)) {
        return current
      }

      const next = new Set(current)
      next.delete(targetCard.cardId)
      return next
    })
    if (task) {
      console.info('[talk-mode] Task draft kept while searched task chat opened.', {
        cardId: targetCard.cardId,
        draftLabel: task.label,
      })
    } else {
      stopHoldingDiscussionRef.current()
      setTaskSource(null)
    }
    setOpenFilePath(null)
    setFileViewerExpanded(false)
    setSettingsPanelOpen(false)
    setSaveTaskState({ status: 'idle', message: '' })
    setOpenCardId(targetCard.cardId)
    onOpenTaskCardHandled?.(targetCard.cardId)
    focusComposerInput()
  }, [
    activeBoardId,
    focusComposerInput,
    onOpenTaskCardHandled,
    openTaskCardId,
    onSetActiveBoard,
    task,
    taskCards,
  ])

  useEffect(() => {
    const element = composerStackRef.current
    if (!element) {
      return
    }
    const observedElement = element

    function updateComposerStackHeight() {
      const tagRow = composerTagRowRef.current
      const tagRowClip = composerTagRowClipRef.current
      const renderedStackHeight =
        observedElement.getBoundingClientRect().height
      const renderedTagRowHeight = tagRow?.getBoundingClientRect().height ?? 0
      const finalTagRowHeight =
        tagRow?.getAttribute('aria-hidden') === 'false'
          ? (tagRowClip?.scrollHeight ?? renderedTagRowHeight)
          : 0
      // Replace the row's partial animated height with its final content
      // height so React only receives the space the composer will occupy.
      const nextHeight = Math.ceil(
        renderedStackHeight - renderedTagRowHeight + finalTagRowHeight,
      )

      if (nextHeight === composerStackHeightRef.current) {
        return
      }

      composerStackHeightRef.current = nextHeight
      setComposerStackHeightPx(nextHeight)
    }

    updateComposerStackHeight()
    const resizeObserver = new ResizeObserver(updateComposerStackHeight)
    resizeObserver.observe(observedElement)
    window.addEventListener('resize', updateComposerStackHeight)

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', updateComposerStackHeight)
    }
  }, [])

  useEffect(() => {
    const boardElement = boardRef.current
    if (!boardElement) {
      return
    }
    const measuredBoard: HTMLDivElement = boardElement

    function updateBoardSize() {
      setBoardSize({
        width: measuredBoard.clientWidth,
        height: measuredBoard.clientHeight,
      })
    }

    updateBoardSize()

    const resizeObserver = new ResizeObserver(updateBoardSize)
    resizeObserver.observe(measuredBoard)

    return () => {
      resizeObserver.disconnect()
    }
  }, [])

  // Snap the staged column back to the top whenever a different card takes
  // focus, so the freshly opened card is always in view.
  useLayoutEffect(() => {
    setStageStackScrollOffset(0, {
      force: true,
      immediate: true,
    })
  }, [openCardId, setStageStackScrollOffset])

  // Clear the idle timer that ends a scroll gesture when the component unmounts.
  useEffect(() => {
    return () => {
      if (stageStackScrollIdleRef.current) {
        clearTimeout(stageStackScrollIdleRef.current)
      }
      if (stageStackScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(stageStackScrollFrameRef.current)
      }
    }
  }, [])

  useEffect(() => {
    setSaveTaskState({
      status: 'idle',
      message: '',
    })
    setTaskSubmitScrollRequest(null)
  }, [openCardId])

  const { allGroups } = useMemo(
    () => getTalkModeToolGroups(orbItems, composioConnections, mcpToolGroups),
    [composioConnections, mcpToolGroups, orbItems],
  )
  const selectedToolSet = useMemo(() => new Set(selectedToolIds), [selectedToolIds])
  const selectedChatSet = useMemo(() => new Set(selectedChatIds), [selectedChatIds])
  const orderedToolGroups = useMemo(
    () => orderTalkToolGroups(allGroups, ambientToolOrderIds),
    [allGroups, ambientToolOrderIds],
  )
  const visibleToolGroups = useMemo(() => {
    if (!toolWidgetOrderLockedIds) {
      return orderedToolGroups
    }

    const groupsById = new Map(orderedToolGroups.map((group) => [group.id, group]))
    const lockedGroups = toolWidgetOrderLockedIds
      .map((id) => groupsById.get(id))
      .filter((group): group is ToolGroup => Boolean(group))
    const lockedIds = new Set(lockedGroups.map((group) => group.id))
    const remainingGroups = orderedToolGroups.filter(
      (group) => !lockedIds.has(group.id),
    )

    return [...lockedGroups, ...remainingGroups]
  }, [orderedToolGroups, toolWidgetOrderLockedIds])
  const availableToolIds = useMemo(
    () => visibleToolGroups.map((group) => group.id),
    [visibleToolGroups],
  )
  useEffect(() => {
    const configuredMcpServerNames = mcpServersLoaded
      ? new Set(mcpServers.map((server) => server.name))
      : null

    setCachedMcpToolGroups((current) =>
      updateTalkCachedMcpToolGroups(
        current,
        mcpToolGroups,
        configuredMcpServerNames,
      ),
    )
  }, [mcpServers, mcpServersLoaded, mcpToolGroups])
  useEffect(() => {
    saveTalkCachedMcpToolGroups(window.localStorage, cachedMcpToolGroups)
  }, [cachedMcpToolGroups])
  useEffect(() => {
    const connectedToolkitSlugs = composioConnections
      .filter(
        (connection) =>
          connection.connectionStatus === 'connected' &&
          pendingPinnedComposioToolkitSlugsRef.current.has(
            connection.toolkitSlug,
          ),
      )
      .map((connection) => connection.toolkitSlug)
    if (connectedToolkitSlugs.length === 0) {
      return
    }

    for (const toolkitSlug of connectedToolkitSlugs) {
      pendingPinnedComposioToolkitSlugsRef.current.delete(toolkitSlug)
    }
    setPinnedToolIds((current) =>
      pinAvailableTalkTools(
        current,
        availableToolIds,
        connectedToolkitSlugs.map(getComposioToolGroupId),
      ),
    )
  }, [availableToolIds, composioConnections])
  useEffect(() => {
    const newlyAvailableGroupIds = mcpToolGroups
      .filter(
        (group) =>
          group.mcpServerName &&
          pendingPinnedCustomMcpServerNamesRef.current.has(group.mcpServerName),
      )
      .map((group) => group.id)
    if (newlyAvailableGroupIds.length === 0) {
      return
    }

    for (const group of mcpToolGroups) {
      if (newlyAvailableGroupIds.includes(group.id) && group.mcpServerName) {
        pendingPinnedCustomMcpServerNamesRef.current.delete(group.mcpServerName)
      }
    }
    setPinnedToolIds((current) =>
      pinAvailableTalkTools(current, availableToolIds, newlyAvailableGroupIds),
    )
  }, [availableToolIds, mcpToolGroups])
  useEffect(() => {
    pendingPinnedComposioToolkitSlugsRef.current.clear()
  }, [providerKeys.composio])
  useEffect(() => {
    const newlyConnectedActors = connectedApifyActors
      .filter((actor) => pendingPinnedApifyActorIdsRef.current.has(actor.actorId))
      .filter((actor) =>
        availableToolIds.includes(getConnectedApifyActorGroupId(actor.actorId)),
      )
    const newlyConnectedActorGroupIds = newlyConnectedActors.map((actor) =>
      getConnectedApifyActorGroupId(actor.actorId),
    )
    if (newlyConnectedActorGroupIds.length === 0) {
      return
    }
    for (const actor of newlyConnectedActors) {
      pendingPinnedApifyActorIdsRef.current.delete(actor.actorId)
    }
    setPinnedToolIds((current) =>
      pinAvailableTalkTools(
        current,
        availableToolIds,
        newlyConnectedActorGroupIds,
      ),
    )
  }, [availableToolIds, connectedApifyActors])
  const visibleCachedMcpGroups = useMemo(
    () => cachedMcpToolGroups.filter((group) => hasToolProviderKey(group.id, providerKeys)),
    [cachedMcpToolGroups, providerKeys],
  )
  const pinnedToolPresentation = useMemo(
    () =>
      getTalkPinnedToolPresentation(
        pinnedToolIds,
        visibleToolGroups,
        visibleCachedMcpGroups,
      ),
    [visibleCachedMcpGroups, pinnedToolIds, visibleToolGroups],
  )
  const visiblePinnedToolIds = pinnedToolPresentation.visiblePinnedToolIds
  const pinnedToolGroups = pinnedToolPresentation.groups
  const cachedPinnedToolIdSet = pinnedToolPresentation.cachedToolIds
  const mcpStatusCheckFinished =
    mcpServerStatusesLoaded || (!mcpLoading && Boolean(mcpError))
  const checkingPinnedToolIdSet = useMemo(
    () =>
      mcpStatusCheckFinished
        ? new Set<string>()
        : new Set(cachedPinnedToolIdSet),
    [cachedPinnedToolIdSet, mcpStatusCheckFinished],
  )
  const unavailablePinnedToolIdSet = useMemo(
    () =>
      mcpStatusCheckFinished
        ? new Set(cachedPinnedToolIdSet)
        : new Set<string>(),
    [cachedPinnedToolIdSet, mcpStatusCheckFinished],
  )
  const displayedToolWidgetExpanded = getDisplayedTalkToolWidgetExpanded({
    toolCount: pinnedToolGroups.length,
    manuallyExpanded: toolWidgetExpanded,
    shortcutHintsVisible: toolShortcutHintsVisible,
  })
  const pinnedToolIdSet = useMemo(
    () => new Set(visiblePinnedToolIds),
    [visiblePinnedToolIds],
  )
  const inventoryToolGroups = useMemo(
    () => visibleToolGroups.filter((group) => !pinnedToolIdSet.has(group.id)),
    [pinnedToolIdSet, visibleToolGroups],
  )
  useEffect(() => {
    if (pinnedToolIds === null) {
      return
    }

    saveTalkPinnedToolIds(window.localStorage, pinnedToolIds)
  }, [pinnedToolIds])
  const openToolInventory = useCallback(() => {
    if (toolInventoryMounted) {
      return
    }
    const widgetRect = toolWidgetContainerRef.current?.getBoundingClientRect()
    setToolInventoryOriginRect(
      widgetRect
        ? {
            top: widgetRect.top,
            left: widgetRect.left,
            height: widgetRect.height,
          }
        : null,
    )
    setActiveBoardWidgetId('tools')
    setToolInventoryMounted(true)
    toolInventoryOpenFrameRef.current = window.requestAnimationFrame(() => {
      toolInventoryOpenFrameRef.current = null
      setToolInventoryOpen(true)
    })
  }, [toolInventoryMounted])
  const closeToolInventory = useCallback(() => {
    if (toolInventoryOpenFrameRef.current !== null) {
      window.cancelAnimationFrame(toolInventoryOpenFrameRef.current)
      toolInventoryOpenFrameRef.current = null
      setToolInventoryMounted(false)
    }
    setToolInventoryOpen(false)
  }, [])
  const handlePinTool = useCallback(
    (toolId: string) => {
      if (
        !availableToolIds.includes(toolId) ||
        visiblePinnedToolIds.includes(toolId)
      ) {
        return
      }

      const nextPinnedToolIds = pinTalkTool(pinnedToolIds ?? visiblePinnedToolIds, toolId)
      setPinnedToolIds(nextPinnedToolIds)
    },
    [availableToolIds, pinnedToolIds, visiblePinnedToolIds],
  )
  const handleUnpinTool = useCallback(
    (toolId: string) => {
      if (!visiblePinnedToolIds.includes(toolId)) {
        return
      }

      const nextPinnedToolIds = unpinTalkTool(pinnedToolIds ?? visiblePinnedToolIds, toolId)
      setPinnedToolIds(nextPinnedToolIds)
    },
    [pinnedToolIds, visiblePinnedToolIds],
  )
  const handleConnectMoreTools = useCallback(() => {
    setPinnedToolIds((current) => current ?? availableToolIds)
    setIntegrationPickerOpen(true)
  }, [availableToolIds])
  const handleBrowseWidgetConnections = useCallback(() => {
    openToolInventory()
    handleConnectMoreTools()
  }, [handleConnectMoreTools, openToolInventory])
  const handleToolInventoryExitComplete = useCallback(() => {
    setToolInventoryMounted(false)
    setToolInventoryOriginRect(null)
    setIntegrationPickerOpen(false)
    setCustomMcpOpen(false)
  }, [])
  useEffect(() => {
    return () => {
      if (toolInventoryOpenFrameRef.current !== null) {
        window.cancelAnimationFrame(toolInventoryOpenFrameRef.current)
      }
    }
  }, [])
  const filesWidgetWorkspaceFiles = useMemo(
    () =>
      talkShowMarbleOutputFiles
        ? workspaceFiles
        : workspaceFiles.filter((entry) => !isMarbleOutputPath(entry.relativePath)),
    [talkShowMarbleOutputFiles, workspaceFiles],
  )
  const workspaceContextPayload = useMemo(
    () =>
      buildWorkspaceTreeContext(
        filterAmbientWorkspaceFilesForIdeas(workspaceFiles),
      ),
    [workspaceFiles],
  )
  const visibleWorkspaceFiles = useMemo(
    () => getTalkFilesWidgetEntries(filesWidgetWorkspaceFiles, filesWidgetFolderPath),
    [filesWidgetFolderPath, filesWidgetWorkspaceFiles],
  )
  const filesWidgetInMarbleOutput = isMarbleOutputPath(filesWidgetFolderPath)
  const filesWidgetCanAddFiles = !filesWidgetInMarbleOutput
  const workspaceFolderPathSet = useMemo(() => {
    const paths = new Set<string>()
    for (const entry of filesWidgetWorkspaceFiles) {
      if (entry.type === 'directory') {
        paths.add(entry.relativePath)
      }
    }
    return paths
  }, [filesWidgetWorkspaceFiles])

  useEffect(() => {
    if (!filesWidgetFolderPath || workspaceFolderPathSet.has(filesWidgetFolderPath)) {
      return
    }

    setFilesWidgetFolderPath(null)
  }, [filesWidgetFolderPath, workspaceFolderPathSet])

  useEffect(() => {
    setSelectedChatIds((current) =>
      current.filter((cardId) => taskCards.some((card) => card.cardId === cardId)),
    )
  }, [taskCards])

  const selectedTalkTools = useMemo(
    () => getTalkToolGroupsForIds(allGroups, selectedToolIds),
    [allGroups, selectedToolIds],
  )
  const selectedTalkToolPayload = useMemo(
    () => getTalkSelectedToolsForIds(allGroups, selectedToolIds),
    [allGroups, selectedToolIds],
  )
  const selectedRequestedSkillNames = useMemo(
    () => selectedInstructionSkills.map((skill) => skill.name),
    [selectedInstructionSkills],
  )
  const selectedTalkChats = useMemo(
    () =>
      selectedChatIds
        .map((cardId) => taskCards.find((card) => card.cardId === cardId))
        .filter((card): card is TalkTaskCard => Boolean(card)),
    [selectedChatIds, taskCards],
  )
  const availableTalkToolPayload = useMemo(
    () => buildTalkAvailableToolsForGroups(allGroups),
    [allGroups],
  )
  const executionToolPayload = useMemo(
    () => buildTalkExecutionToolsFromMcpServerStatuses(mcpServerStatuses),
    [mcpServerStatuses],
  )
  const suggestedToolPayload = useMemo(
    () => buildTalkSuggestedToolsFromMcpServers(mcpServers),
    [mcpServers],
  )
  async function handleDroppedTalkFilePaths(paths: string[]) {
    if (!workspaceRoot) {
      setError('Open a workspace before attaching files.')
      return
    }

    try {
      const importedEntries = await onDropExternalFiles(paths, null)
      const rootEntries = getTalkImportedRootEntries(importedEntries)
      const nextFiles = rootEntries.map((entry) =>
        buildTalkAttachedFileFromWorkspaceEntry(entry, importedEntries),
      )

      if (nextFiles.length === 0) {
        setError('Marble could not attach those files.')
        return
      }

      setAttachedFiles((current) => mergeTalkAttachedFiles(current, nextFiles))
      setError(null)
      focusComposerInput()
    } catch (dropError) {
      setError(
        dropError instanceof Error
          ? dropError.message
          : 'Marble could not attach those files.',
      )
    }
  }
  function handleDroppedTalkWorkspaceFilePaths(relativePaths: string[]) {
    if (!workspaceRoot) {
      setError('Open a workspace before attaching files.')
      return
    }

    const entries = relativePaths
      .map((relativePath) =>
        workspaceFiles.find((entry) => entry.relativePath === relativePath),
      )
      .filter((entry): entry is WorkspaceEntry => Boolean(entry))

    if (entries.length === 0) {
      setError('Marble could not attach that workspace file.')
      return
    }

    const nextFiles = entries.map((entry) =>
      buildTalkAttachedFileFromWorkspaceEntry(entry, workspaceFiles),
    )

    setAttachedFiles((current) => mergeTalkAttachedFiles(current, nextFiles))
    setError(null)
    focusComposerInput()
  }
  function handleDroppedTalkToolId(toolId: string) {
    const tool = allGroups.find((candidate) => candidate.id === toolId)
    if (!tool) {
      setError('Marble could not attach that tool.')
      return
    }

    applyTalkToolSelection(tool, 'add')
  }

  const { dragActive: composerFileDragActive, dropTargetProps: composerDropTargetProps } =
    useExternalFileDrop((paths) => {
      void handleDroppedTalkFilePaths(paths)
    })
  const handleComposerDragEnter = useCallback(
    (event: ReactDragEvent<HTMLFormElement>) => {
      if (dataTransferHasTalkTool(event.dataTransfer)) {
        event.preventDefault()
        setComposerToolDragActive(true)
        return
      }

      if (!dataTransferHasWorkspaceFile(event.dataTransfer)) {
        composerDropTargetProps.onDragEnter(event)
        return
      }

      event.preventDefault()
      setComposerWorkspaceFileDragActive(true)
    },
    [composerDropTargetProps],
  )
  const handleComposerDragOver = useCallback(
    (event: ReactDragEvent<HTMLFormElement>) => {
      if (dataTransferHasTalkTool(event.dataTransfer)) {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setComposerToolDragActive(true)
        return
      }

      if (!dataTransferHasWorkspaceFile(event.dataTransfer)) {
        composerDropTargetProps.onDragOver(event)
        return
      }

      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
      setComposerWorkspaceFileDragActive(true)
    },
    [composerDropTargetProps],
  )
  const handleComposerDragLeave = useCallback(
    (event: ReactDragEvent<HTMLFormElement>) => {
      if (dataTransferHasTalkTool(event.dataTransfer)) {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
          return
        }

        setComposerToolDragActive(false)
        return
      }

      if (!dataTransferHasWorkspaceFile(event.dataTransfer)) {
        composerDropTargetProps.onDragLeave(event)
        return
      }

      if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
        return
      }

      setComposerWorkspaceFileDragActive(false)
    },
    [composerDropTargetProps],
  )
  function handleComposerDrop(event: ReactDragEvent<HTMLFormElement>) {
    if (dataTransferHasTalkTool(event.dataTransfer)) {
      event.preventDefault()
      setComposerToolDragActive(false)

      const toolId = parseDroppedTalkToolId(event.dataTransfer)
      if (!toolId) {
        setError('Marble could not attach that tool.')
        return
      }

      handleDroppedTalkToolId(toolId)
      return
    }

    if (!dataTransferHasWorkspaceFile(event.dataTransfer)) {
      composerDropTargetProps.onDrop(event)
      return
    }

    event.preventDefault()
    setComposerWorkspaceFileDragActive(false)

    const relativePath = parseDroppedWorkspaceFilePath(event.dataTransfer)
    if (!relativePath) {
      setError('Marble could not attach that workspace file.')
      return
    }

    handleDroppedTalkWorkspaceFilePaths([relativePath])
  }

  const cancelTaskPreparation = useCallback(() => {
    setTaskPreparingDraft(null)
  }, [])

  const clearStageSelection = useCallback(() => {
    stopHoldingDiscussionRef.current()
    cancelTaskPreparation()
    setOpenFilePath(null)
    setFileViewerExpanded(false)
    setOpenCardId(null)
    setSaveTaskState({ status: 'idle', message: '' })
  }, [cancelTaskPreparation])

  const updateShortcutsPanelOpen = useCallback(
    (open: boolean) => {
      setShortcutsPanelOpen(open)
      if (!open) {
        return
      }

      setSettingsPanelOpen(false)
      clearStageSelection()
      setTask(null)
      setTaskSource(null)
      clearDraftTaskPromptDocument()
    },
    [clearDraftTaskPromptDocument, clearStageSelection],
  )

  const switchTalkSurface = useCallback(
    (nextSurface: TalkSurface) => {
      if (!TALK_WORKSPACE_TOGGLE_ENABLED && nextSurface !== 'home') {
        return
      }

      setTalkSurface(nextSurface)
      onSetTalkSurface(nextSurface)

      if (nextSurface === 'hallway') {
        setShortcutsPanelOpen(false)
        setSettingsPanelOpen(false)
        clearStageSelection()
      }
    },
    [clearStageSelection, onSetTalkSurface],
  )

  useEffect(() => {
    if (!TALK_WORKSPACE_TOGGLE_ENABLED && talkSurface !== 'home') {
      setTalkSurface('home')
    }
  }, [talkSurface])

  useEffect(() => {
    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isEditableElement(event.target)
      ) {
        return
      }

      if (event.key === '1') {
        event.preventDefault()
        switchTalkSurface('home')
        return
      }

      if (TALK_WORKSPACE_TOGGLE_ENABLED && event.key === '2') {
        event.preventDefault()
        switchTalkSurface('hallway')
      }
    }

    document.addEventListener('keydown', handleDocumentKeyDown)

    return () => {
      document.removeEventListener('keydown', handleDocumentKeyDown)
    }
  }, [switchTalkSurface])

  const revokeAttachedImagePreviewUrl = useCallback((previewUrl: string) => {
    if (!attachedImagePreviewUrlsRef.current.has(previewUrl)) {
      return
    }

    URL.revokeObjectURL(previewUrl)
    attachedImagePreviewUrlsRef.current.delete(previewUrl)
  }, [])

  const clearAttachedImageFiles = useCallback(() => {
    for (const previewUrl of attachedImagePreviewUrlsRef.current) {
      URL.revokeObjectURL(previewUrl)
    }

    attachedImagePreviewUrlsRef.current.clear()
    setAttachedImageFiles([])
  }, [])

  const clearTaskSubmitScrollRequest = useCallback((requestId: number) => {
    setTaskSubmitScrollRequest((current) =>
      current?.requestId === requestId ? null : current,
    )
  }, [])

  const queueTaskSubmitScrollRequest = useCallback(
    (card: TalkTaskCard, thread: TalkTaskThread | null) => {
      const submitScrollRequestId = taskSubmitScrollRequestSeqRef.current + 1
      taskSubmitScrollRequestSeqRef.current = submitScrollRequestId
      setTaskSubmitScrollRequest({
        cardId: card.cardId,
        minTurnCount: (thread?.turns.length ?? 0) + 1,
        requestId: submitScrollRequestId,
      })
      return submitScrollRequestId
    },
    [],
  )

  const cancelReplyHide = useCallback(() => {
    if (replyHideTimerRef.current !== null) {
      window.clearTimeout(replyHideTimerRef.current)
      replyHideTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    const previewUrls = attachedImagePreviewUrlsRef.current

    return () => {
      for (const previewUrl of previewUrls) {
        URL.revokeObjectURL(previewUrl)
      }

      previewUrls.clear()
    }
  }, [])

  useEffect(() => cancelReplyHide, [cancelReplyHide])

  const dismissCurrentReply = useCallback(() => {
    cancelReplyHide()
    setReplyVisible(false)
  }, [cancelReplyHide])

  const showReply = useCallback((keepVisible = false) => {
    cancelReplyHide()
    setReplyVisible(true)
    if (!keepVisible) {
      replyHideTimerRef.current = window.setTimeout(() => {
        replyHideTimerRef.current = null
        setReplyVisible(false)
      }, TALK_REPLY_HIDE_MS)
    }
  }, [cancelReplyHide])

  const hallway = useHallwayController({
    workspaceRoot,
    workspaceContext: workspaceContextPayload,
    memoryContext,
    availableTools: availableTalkToolPayload,
    onSubmitStart: () => {
      cancelReplyHide()
      setError(null)
      resetComposerAfterSubmitStart()
      setReplyQuestion(null)
      setStarterSuggestionsVisible(false)
      setAmbientSuggestions([])
      setAmbientSuggestionsLoading(false)
      thinkingRef.current = true
      setThinking(true)
    },
    onReply: (reply, options) => {
      setLatestReply(reply)
      setReplySeq((current) => current + 1)
      showReply(options?.keepCaptionVisible)
    },
    onError: (error) => {
      setError(formatTalkReplyErrorMessage(error))
      focusComposerInput()
    },
    onRestoreInput: (inputText) => {
      restoreComposerInputIfEmpty(inputText)
    },
    onFinish: () => {
      thinkingRef.current = false
      setThinking(false)
    },
    onFocusIntention: (intention, options) => {
      if (talkSurface !== 'home') {
        return false
      }

      openHoldingIntentionRef.current(intention, {
        source: 'hallway_reply',
        taskContext: options.taskContext,
      })
      return true
    },
  })
  const applyHoldingDiscussionTaskUpdate = useCallback(
    ({
      intentionId,
      currentTask,
      taskUpdate,
      taskContext,
    }: {
      intentionId: string
      currentTask: TalkTaskDraft
      taskUpdate: HallwayTaskDraft
      taskContext: TalkTaskContext
    }) => {
      const nextTask = buildTalkTaskDraft(
        taskUpdate,
        taskContext.images,
        taskContext,
      )

      setTaskPromptMemoryContext(memoryContext)
      if (currentTask.prompt !== nextTask.prompt) {
        prepareDraftTaskPromptDocument(nextTask)
      }
      setTask(nextTask)
      if (
        currentTask.label !== nextTask.label ||
        currentTask.summary !== nextTask.summary ||
        currentTask.prompt !== nextTask.prompt
      ) {
        setTaskVersion((current) => current + 1)
      }
      hallway.applyCommittedIntentionTask(
        intentionId,
        taskUpdate,
        taskContext,
      )
      return nextTask
    },
    [hallway, memoryContext, prepareDraftTaskPromptDocument],
  )

  const completeHoldingDiscussion = useCallback(() => {
    const stoppedDiscussion = stopHoldingDiscussionState()
    if (!stoppedDiscussion) {
      return null
    }
    cancelHallwayGeneration()
    setReplyQuestion(null)
    return stoppedDiscussion
  }, [stopHoldingDiscussionState])

  const revealHoldingDiscussionDraft = useCallback(
    (
      intentionId: string,
      reason: 'user_requested' | 'questions_finished',
    ) => {
      if (!revealHoldingDiscussionState(intentionId)) {
        return
      }
      console.info('[talk-mode] Holding discussion draft shown.', {
        intentionId,
        reason,
      })
    },
    [revealHoldingDiscussionState],
  )

  const presentTalkReply = useCallback(
    ({
      reply,
      answerQuestion = null,
    }: {
      reply: string
      answerQuestion?: string | null
    }) => {
      setReplyQuestion(answerQuestion)
      if (answerQuestion) {
        setComposerMode('discuss')
      }
      if (!reply) {
        return
      }

      setLatestReply(reply)
      setReplySeq((current) => current + 1)
      showReply(Boolean(answerQuestion))
    },
    [showReply],
  )

  useEffect(() => {
    const nextIds = new Set(hallway.intentions.map((intention) => intention.id))
    const previousIds = previousHoldingIntentionIdsRef.current

    if (previousIds && pendingHoldingCaptureRef.current) {
      const addedIntention = hallway.intentions.find(
        (intention) => !previousIds.has(intention.id),
      )
      if (addedIntention) {
        setFreshHoldingIntentionId(addedIntention.id)
      }
    }

    pendingHoldingCaptureRef.current = false
    previousHoldingIntentionIdsRef.current = nextIds
  }, [hallway.intentions])

  useEffect(() => {
    if (!freshHoldingIntentionId) {
      return
    }

    const timeout = window.setTimeout(() => {
      setFreshHoldingIntentionId((current) =>
        current === freshHoldingIntentionId ? null : current,
      )
    }, 2600)

    return () => window.clearTimeout(timeout)
  }, [freshHoldingIntentionId])

  useEffect(() => {
    openingReplyRef.current = openingReply
  }, [openingReply])

  useEffect(() => {
    if (!shouldShowIntroOnMountRef.current) {
      return
    }

    const currentOpeningReply = openingReplyRef.current
    setLatestReply(currentOpeningReply)
    setReplySeq((current) => current + 1)
    showReply()
  }, [showReply])

  // Watch live thread state for running cards. A run finishing gets the fresh
  // "done" treatment and completion notice only when the user is not
  // actively focused on that same card chat.
  useEffect(() => {
    const nowMs = Date.now()
    const cardsToMarkUpdated: string[] = []

    for (const card of taskCards) {
      const status = getCardStatus(card)
      const thread = getCardThread(card)
      const activitySignature = getTalkTaskCardActivitySignature(
        status,
        getTaskArtifactPaths(thread),
      )
      const previousActivitySignature = cardActivitySignatureRef.current.get(
        card.cardId,
      )
      cardActivitySignatureRef.current.set(card.cardId, activitySignature)

      if (
        previousActivitySignature !== undefined &&
        previousActivitySignature !== activitySignature
      ) {
        cardsToMarkUpdated.push(card.cardId)
      }

      const previousStatus = cardStatusRef.current.get(card.cardId)
      cardStatusRef.current.set(card.cardId, status)

      if (previousStatus !== 'running' || status === 'running') {
        continue
      }

      const completionNeedsAttention = doesTalkTaskCompletionNeedAttention({
        cardId: card.cardId,
        mainWindowFocused,
        openCardId,
        openFilePath,
        settingsPanelOpen,
      })
      if (status === 'completed') {
        if (!completionNeedsAttention) {
          continue
        }

        setFreshDoneCardIds((current) => new Set(current).add(card.cardId))
        const announcement = `Your task "${card.label}" is done. Open the card to take a look, or tell me what to change.`
        setAnnouncementQueue((current) => [...current, announcement])
      } else {
        if (!completionNeedsAttention) {
          continue
        }

        setAnnouncementQueue((current) => [
          ...current,
          `Your task "${card.label}" hit a problem. Open the card to see what happened.`,
        ])
      }
    }

    if (cardsToMarkUpdated.length > 0) {
      const updatedIds = new Set(cardsToMarkUpdated)
      setTaskCards((current) =>
        current.map((card) =>
          updatedIds.has(card.cardId) ? { ...card, updatedAtMs: nowMs } : card,
        ),
      )
      for (const cardId of updatedIds) {
        onUpdateTaskCardActivity({ cardId, updatedAtMs: nowMs })
      }
    }
  }, [
    getCardStatus,
    getCardThread,
    mainWindowFocused,
    openCardId,
    openFilePath,
    onUpdateTaskCardActivity,
    setTaskCards,
    settingsPanelOpen,
    taskCards,
    workflowThreads,
  ])

  // Wait for the current reply to clear before showing the next task notice.
  useEffect(() => {
    if (
      announcementQueue.length === 0 ||
      thinking ||
      replyVisible
    ) {
      return
    }

    const [nextAnnouncement, ...remaining] = announcementQueue
    setAnnouncementQueue(remaining)
    historyRef.current = [
      ...historyRef.current,
      { role: 'marble' as const, text: nextAnnouncement },
    ].slice(-TALK_HISTORY_LIMIT)
    setLatestReply(nextAnnouncement)
    setReplySeq((current) => current + 1)
    showReply()
  }, [announcementQueue, showReply, replyVisible, thinking])

  const applyAmbientToolOrderIds = useCallback((orderedIds: string[]) => {
    if (
      toolWidgetPointerInsideRef.current ||
      toolWidgetDraggingRef.current ||
      toolShortcutModifierHeldRef.current
    ) {
      pendingAmbientToolOrderIdsRef.current = orderedIds
      return
    }

    pendingAmbientToolOrderIdsRef.current = null
    setAmbientToolOrderIds(orderedIds)
  }, [])

  const flushPendingAmbientToolOrderIds = useCallback(() => {
    if (
      toolWidgetPointerInsideRef.current ||
      toolWidgetDraggingRef.current ||
      toolShortcutModifierHeldRef.current
    ) {
      return
    }

    const pendingOrderIds = pendingAmbientToolOrderIdsRef.current
    if (!pendingOrderIds) {
      return
    }

    pendingAmbientToolOrderIdsRef.current = null
    setAmbientToolOrderIds(pendingOrderIds)
  }, [])

  const releaseToolWidgetOrderLockIfIdle = useCallback(() => {
    if (
      toolWidgetPointerInsideRef.current ||
      toolWidgetDraggingRef.current ||
      toolShortcutModifierHeldRef.current
    ) {
      return
    }

    setToolWidgetOrderLockedIds(null)
    flushPendingAmbientToolOrderIds()
  }, [flushPendingAmbientToolOrderIds])

  const handleToolWidgetPointerPresenceChange = useCallback(
    (inside: boolean) => {
      toolWidgetPointerInsideRef.current = inside
      if (inside) {
        setToolWidgetOrderLockedIds((current) =>
          current ?? visibleToolGroups.map((group) => group.id),
        )
        return
      }

      releaseToolWidgetOrderLockIfIdle()
    },
    [releaseToolWidgetOrderLockIfIdle, visibleToolGroups],
  )

  const requestAmbientUiUpdate = useCallback(
    async ({
      message,
      marbleReply,
      history,
      currentTask,
      activeCards,
      selectedTools,
      showSuggestionLoading = false,
      updateSuggestions = false,
    }: {
      message: string
      marbleReply: string
      history: TalkModeHistoryTurn[]
      currentTask: TalkModeTask | null
      activeCards: TalkModeActiveCard[]
      selectedTools: TalkModeSelectedTool[]
      showSuggestionLoading?: boolean
      updateSuggestions?: boolean
    }) => {
      if (!aiReady || allGroups.length === 0) {
        return
      }

      const requestSeq = ++ambientUiSeqRef.current
      if (showSuggestionLoading && updateSuggestions) {
        setAmbientSuggestionsLoading(true)
      }

      try {
        const result = await window.marble.generateTalkModeAmbientUi({
          message,
          marbleReply,
          history,
          memoryContext,
          currentTask,
          activeCards,
          selectedTools,
          availableTools: availableTalkToolPayload,
        })

        if (requestSeq !== ambientUiSeqRef.current) {
          return
        }

        if (result.modules.tools.shouldUpdate) {
          applyAmbientToolOrderIds(result.modules.tools.orderedIds)
        }
        if (updateSuggestions && result.modules.suggestions.shouldUpdate) {
          setAmbientSuggestions(result.modules.suggestions.items)
        }
      } catch (ambientError) {
        console.warn('Unable to update Talk ambient UI.', ambientError)
      } finally {
        if (showSuggestionLoading && updateSuggestions) {
          setAmbientSuggestionsLoading(false)
        }
      }
    },
    [
      aiReady,
      applyAmbientToolOrderIds,
      availableTalkToolPayload,
      allGroups.length,
      memoryContext,
    ],
  )

  useEffect(() => {
    if (
      !aiReady ||
      initialAmbientUiRequestedRef.current ||
      allGroups.length === 0
    ) {
      return
    }

    initialAmbientUiRequestedRef.current = true
    void (async () => {
      const activeCards = await buildTalkActiveCardContexts(
        taskCardsRef.current,
        workflowThreadsRef.current,
      )

      await requestAmbientUiUpdate({
        message: '',
        marbleReply: openingReplyRef.current,
        history: historyRef.current,
        currentTask: null,
        activeCards,
        selectedTools: selectedTalkToolPayload,
        showSuggestionLoading: true,
        updateSuggestions: true,
      })
    })()
  }, [
    aiReady,
    allGroups.length,
    requestAmbientUiUpdate,
    selectedTalkToolPayload,
  ])

  // Build the structured prompt document for the current task, reusing the
  // same generative prompt-template UI as the focused task editor.
  useEffect(() => {
    if (!task) {
      taskDocumentSeqRef.current += 1
      clearDraftTaskPromptDocument()
      return
    }

    if (taskStarting) {
      taskDocumentSeqRef.current += 1
      setTaskDocumentLoading(false)
      return
    }

    const documentSeq = ++taskDocumentSeqRef.current
    prepareDraftTaskPromptDocument(task)

    void window.marble
      .generateWorkflowPromptTemplate({
        prompt: task.prompt,
        attachedToolNames: task.tools.map((tool) => tool.name),
        memoryContext: taskPromptMemoryContext,
      })
      .then((result) => {
        if (documentSeq !== taskDocumentSeqRef.current) {
          return
        }

        const nextDocument = buildWorkflowPromptDocument(result)
        setTaskDocument(nextDocument)
        if (nextDocument) {
          setCompiledTaskPrompt(compileWorkflowPromptDocument(nextDocument))
        }
      })
      .catch(() => {
        if (documentSeq === taskDocumentSeqRef.current) {
          setTaskDocument(null)
        }
      })
      .finally(() => {
        if (documentSeq === taskDocumentSeqRef.current) {
          setTaskDocumentLoading(false)
        }
      })
  }, [
    clearDraftTaskPromptDocument,
    prepareDraftTaskPromptDocument,
    task,
    taskPromptMemoryContext,
    taskStarting,
  ])

  const saveTaskCardGroup = useCallback(
    (group: TalkTaskCardGroup) => {
      taskCardGroupsRef.current = [
        ...taskCardGroupsRef.current.filter(
          (entry) => entry.groupId !== group.groupId,
        ),
        group,
      ]
      onTaskCardGroupsChange((current) => [
        ...current.filter((entry) => entry.groupId !== group.groupId),
        group,
      ])
      onUpsertTaskCardGroup(group)
    },
    [onTaskCardGroupsChange, onUpsertTaskCardGroup],
  )

  const setTaskCardGroupLocally = useCallback(
    (groupId: string, nextGroup: TalkTaskCardGroup | null) => {
      taskCardGroupsRef.current = [
        ...taskCardGroupsRef.current.filter(
          (group) => group.groupId !== groupId,
        ),
        ...(nextGroup ? [nextGroup] : []),
      ]
      onTaskCardGroupsChange((current) => [
        ...current.filter((group) => group.groupId !== groupId),
        ...(nextGroup ? [nextGroup] : []),
      ])
    },
    [onTaskCardGroupsChange],
  )

  const removeTaskCardFromGroup = useCallback(
    (cardId: string, persist = true) => {
      const sourceGroup = getTalkTaskCardGroup(taskCardGroupsRef.current, cardId)
      if (!sourceGroup) {
        return null
      }

      const cardIds = sourceGroup.cardIds.filter((id) => id !== cardId)
      if (cardIds.length === 0) {
        setTaskCardGroupLocally(sourceGroup.groupId, null)
        if (persist) {
          onDeleteTaskCardGroup(sourceGroup.groupId)
        }
        return sourceGroup
      }

      const nextGroup = {
        ...sourceGroup,
        cardIds,
        updatedAtMs: Date.now(),
      }
      if (persist) {
        saveTaskCardGroup(nextGroup)
      } else {
        setTaskCardGroupLocally(sourceGroup.groupId, nextGroup)
      }
      return sourceGroup
    },
    [onDeleteTaskCardGroup, saveTaskCardGroup, setTaskCardGroupLocally],
  )

  const addTaskCardToGroup = useCallback(
    (cardId: string, targetGroup: TalkTaskCardGroup) => {
      const sourceGroup = getTalkTaskCardGroup(taskCardGroupsRef.current, cardId)
      if (sourceGroup?.groupId === targetGroup.groupId) {
        return
      }

      if (sourceGroup) {
        removeTaskCardFromGroup(cardId)
      }

      const latestTarget = taskCardGroupsRef.current.find(
        (group) => group.groupId === targetGroup.groupId,
      ) ?? targetGroup
      saveTaskCardGroup({
        ...latestTarget,
        cardIds: [...latestTarget.cardIds, cardId],
        updatedAtMs: Date.now(),
      })
    },
    [removeTaskCardFromGroup, saveTaskCardGroup],
  )

  const createTaskCardGroup = useCallback(
    (draggedCard: TalkTaskCard, targetCard: TalkTaskCard) => {
      const nowMs = Date.now()
      const group: TalkTaskCardGroup = {
        groupId: crypto.randomUUID(),
        boardId: targetCard.boardId,
        label: 'New group',
        x: targetCard.x,
        y: targetCard.y,
        cardIds: [targetCard.cardId, draggedCard.cardId],
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      }
      saveTaskCardGroup(group)

      void onGenerateTaskCardGroupLabel([targetCard, draggedCard])
        .then((label) => {
          const currentGroup = taskCardGroupsRef.current.find(
            (entry) => entry.groupId === group.groupId,
          )
          if (!currentGroup || currentGroup.label !== 'New group') {
            return
          }
          saveTaskCardGroup({
            ...currentGroup,
            label,
            updatedAtMs: Date.now(),
          })
        })
        .catch((labelError) => {
          setError(
            labelError instanceof Error
              ? labelError.message
              : 'Marble could not name this group.',
          )
        })
    },
    [onGenerateTaskCardGroupLabel, saveTaskCardGroup],
  )

  useEffect(() => {
    if (!taskCardDragState) {
      return
    }

    const activeDrag = taskCardDragState
    const groupedCardIds = new Set(
      taskCardGroupsRef.current
        .filter((group) => group.boardId === activeBoardId)
        .flatMap((group) => group.cardIds),
    )

    function getDropTarget(clientX: number, clientY: number) {
      const board = boardRef.current
      if (!board) {
        return { group: null, card: null }
      }

      const boardRect = board.getBoundingClientRect()
      const point = {
        x: clientX - boardRect.left,
        y: clientY - boardRect.top,
      }
      const targetGroup = taskCardGroupsRef.current.find((group) => {
        if (group.boardId !== activeBoardId) {
          return false
        }
        const position = getBoundedTalkTaskGroupPosition(
          group,
          { width: board.clientWidth, height: board.clientHeight },
          taskCardBottomReservePx,
        )
        return pointIsInsideRect(point, {
          x: position.x + TALK_TASK_GROUP_DROP_INSET_PX,
          y: position.y + TALK_TASK_GROUP_DROP_INSET_PX,
          width: TALK_TASK_GROUP_WIDTH_PX - TALK_TASK_GROUP_DROP_INSET_PX * 2,
          height: TALK_TASK_GROUP_HEIGHT_PX - TALK_TASK_GROUP_DROP_INSET_PX * 2,
        })
      })
      if (targetGroup) {
        return { group: targetGroup, card: null }
      }

      const targetCard = taskCardsRef.current.find((card) => {
        if (
          card.boardId !== activeBoardId ||
          card.cardId === activeDrag.cardId ||
          card.minimized ||
          groupedCardIds.has(card.cardId)
        ) {
          return false
        }
        const position = getBoundedTalkTaskCardPosition(
          card,
          { width: board.clientWidth, height: board.clientHeight },
          taskCardBottomReservePx,
        )
        return pointIsInsideRect(point, {
          x: position.x + TALK_TASK_GROUP_DROP_INSET_PX,
          y: position.y + TALK_TASK_GROUP_DROP_INSET_PX,
          width: TALK_TASK_CARD_WIDTH_PX - TALK_TASK_GROUP_DROP_INSET_PX * 2,
          height: TALK_TASK_CARD_HEIGHT_PX - TALK_TASK_GROUP_DROP_INSET_PX * 2,
        })
      })

      return { group: null, card: targetCard ?? null }
    }

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerId !== activeDrag.pointerId) {
        return
      }

      const board = boardRef.current
      if (!board) {
        return
      }

      const moved =
        Math.abs(event.clientX - activeDrag.startClientX) > 4 ||
        Math.abs(event.clientY - activeDrag.startClientY) > 4

      if (moved) {
        didTaskCardDragRef.current = true
        updateBoardTransferDrag({
          itemId: activeDrag.cardId,
          itemType: 'task-card',
          clientX: event.clientX,
          clientY: event.clientY,
        })
      } else {
        cancelBoardTransferDrag()
      }

      if (activeDrag.startedMinimized && !moved) {
        return
      }

      const nextPosition = getDraggedTalkTaskCardPosition(
        activeDrag,
        event.clientX,
        event.clientY,
        board,
        taskCardBottomReservePx,
      )

      scheduleTaskCardDragPreview({
        cardId: activeDrag.cardId,
        x: nextPosition.x,
        y: nextPosition.y,
        moved,
      })
      const dropTarget = moved
        ? getDropTarget(event.clientX, event.clientY)
        : { group: null, card: null }
      setTaskCardDropGroupId(dropTarget.group?.groupId ?? null)
      setTaskCardDropCardId(dropTarget.card?.cardId ?? null)
    }

    function handlePointerUp(event: PointerEvent) {
      if (event.pointerId === activeDrag.pointerId) {
        const board = boardRef.current
        const moved =
          Math.abs(event.clientX - activeDrag.startClientX) > 4 ||
          Math.abs(event.clientY - activeDrag.startClientY) > 4
        const destinationBoardId =
          event.type === 'pointerup' && moved
            ? finishBoardTransferDrag(event.clientX, event.clientY)
            : (cancelBoardTransferDrag(), null)

        if (board && moved) {
          const movedCard = taskCardsRef.current.find(
            (card) => card.cardId === activeDrag.cardId,
          )
          if (destinationBoardId && movedCard) {
            const sourceGroup = removeTaskCardFromGroup(activeDrag.cardId, false)
            const updateCardBoard = (boardId: string) =>
              (card: TalkTaskCard) =>
                card.cardId === activeDrag.cardId
                  ? {
                      ...card,
                      boardId,
                      x: activeDrag.savedX,
                      y: activeDrag.savedY,
                    }
                  : card

            taskCardsRef.current = taskCardsRef.current.map(
              updateCardBoard(destinationBoardId),
            )
            setTaskCards((current) =>
              current.map(updateCardBoard(destinationBoardId)),
            )
            onUpdateTaskCardLayout({
              cardId: activeDrag.cardId,
              boardId: destinationBoardId,
              x: activeDrag.savedX,
              y: activeDrag.savedY,
              minimized: Boolean(movedCard.minimized),
            })

            if (activeDrag.startedStaged) {
              clearStageSelection()
              setShortcutsPanelOpen(false)
              setTask(null)
              clearDraftTaskPromptDocument()
            }

            showBoardTransferNotice({
              destinationBoardId,
              itemLabel: movedCard.label,
              onUndo: () => {
                taskCardsRef.current = taskCardsRef.current.map(
                  updateCardBoard(movedCard.boardId),
                )
                setTaskCards((current) =>
                  current.map(updateCardBoard(movedCard.boardId)),
                )
                onUpdateTaskCardLayout({
                  cardId: activeDrag.cardId,
                  boardId: movedCard.boardId,
                  x: activeDrag.savedX,
                  y: activeDrag.savedY,
                  minimized: Boolean(movedCard.minimized),
                })
                if (sourceGroup) {
                  const restoredGroup = {
                    ...sourceGroup,
                    updatedAtMs: Date.now(),
                  }
                  setTaskCardGroupLocally(sourceGroup.groupId, restoredGroup)
                  onUpsertTaskCardGroup(restoredGroup)
                }
              },
            })
          } else {
            const finalPosition = getDraggedTalkTaskCardPosition(
              activeDrag,
              event.clientX,
              event.clientY,
              board,
              taskCardBottomReservePx,
            )
            const shouldDock = finalPosition.x <= TALK_TASK_CARD_DOCK_THRESHOLD_PX
            const dropTarget = getDropTarget(event.clientX, event.clientY)
            const shouldDetachFromStage = activeDrag.startedStaged && !shouldDock

            if (dropTarget.group) {
              addTaskCardToGroup(activeDrag.cardId, dropTarget.group)
            } else if (dropTarget.card) {
              if (activeDrag.sourceGroupId) {
                removeTaskCardFromGroup(activeDrag.cardId)
              }
              if (movedCard) {
                createTaskCardGroup(movedCard, dropTarget.card)
              }
            } else if (activeDrag.sourceGroupId) {
              removeTaskCardFromGroup(activeDrag.cardId)
            }

            const groupedOnDrop = Boolean(dropTarget.group || dropTarget.card)

            if (shouldDock && !groupedOnDrop) {
              setFreshDoneCardIds((current) => {
                if (!current.has(activeDrag.cardId)) {
                  return current
                }
                const next = new Set(current)
                next.delete(activeDrag.cardId)
                return next
              })
              setOpenFilePath(null)
              setFileViewerExpanded(false)
              setOpenCardId((current) =>
                current === activeDrag.cardId ? null : current,
              )
            } else if (shouldDetachFromStage && !groupedOnDrop) {
              clearStageSelection()
              setShortcutsPanelOpen(false)
              setTask(null)
              clearDraftTaskPromptDocument()
            }

            setTaskCards((current) =>
              current.map((card) =>
                card.cardId === activeDrag.cardId
                  ? shouldDock && !groupedOnDrop
                    ? {
                        ...card,
                        minimized: true,
                        x: activeDrag.savedX,
                        y: activeDrag.savedY,
                      }
                    : {
                        ...card,
                        minimized: false,
                        x:
                          dropTarget.group?.x ??
                          dropTarget.card?.x ??
                          finalPosition.x,
                        y:
                          dropTarget.group?.y ??
                          dropTarget.card?.y ??
                          finalPosition.y,
                      }
                  : card,
              ),
            )
            onUpdateTaskCardLayout({
              cardId: activeDrag.cardId,
              x:
                shouldDock && !groupedOnDrop
                  ? activeDrag.savedX
                  : dropTarget.group?.x ??
                    dropTarget.card?.x ??
                    finalPosition.x,
              y:
                shouldDock && !groupedOnDrop
                  ? activeDrag.savedY
                  : dropTarget.group?.y ??
                    dropTarget.card?.y ??
                    finalPosition.y,
              minimized: shouldDock && !groupedOnDrop,
            })
          }
        }

        clearPendingTaskCardDragPreview()
        setTaskCardDragPreview(null)
        setTaskCardDragState(null)
        setTaskCardDropGroupId(null)
        setTaskCardDropCardId(null)
      }
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
      clearPendingTaskCardDragPreview()
    }
  }, [
    activeBoardId,
    addTaskCardToGroup,
    cancelBoardTransferDrag,
    clearDraftTaskPromptDocument,
    clearPendingTaskCardDragPreview,
    clearStageSelection,
    createTaskCardGroup,
    finishBoardTransferDrag,
    onUpdateTaskCardLayout,
    onUpsertTaskCardGroup,
    removeTaskCardFromGroup,
    scheduleTaskCardDragPreview,
    setTaskCardDragPreview,
    setTaskCardGroupLocally,
    setTaskCards,
    showBoardTransferNotice,
    taskCardDragState,
    taskCardBottomReservePx,
    updateBoardTransferDrag,
  ])

  useEffect(() => {
    if (!taskCardGroupDragState) {
      return
    }

    const activeDrag = taskCardGroupDragState
    function getPosition(clientX: number, clientY: number) {
      const board = boardRef.current
      if (!board) {
        return { x: activeDrag.originX, y: activeDrag.originY }
      }
      return getBoundedTalkTaskGroupPosition(
        {
          x: activeDrag.originX + clientX - activeDrag.startClientX,
          y: activeDrag.originY + clientY - activeDrag.startClientY,
        },
        { width: board.clientWidth, height: board.clientHeight },
        taskCardBottomReservePx,
      )
    }

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerId !== activeDrag.pointerId) {
        return
      }
      const position = getPosition(event.clientX, event.clientY)
      scheduleTaskCardGroupDragPreview({
        groupId: activeDrag.groupId,
        ...position,
      })
    }

    function handlePointerUp(event: PointerEvent) {
      if (event.pointerId !== activeDrag.pointerId) {
        return
      }

      const group = taskCardGroupsRef.current.find(
        (entry) => entry.groupId === activeDrag.groupId,
      )
      const moved =
        Math.abs(event.clientX - activeDrag.startClientX) > 4 ||
        Math.abs(event.clientY - activeDrag.startClientY) > 4
      if (group && moved) {
        const position = getPosition(event.clientX, event.clientY)
        saveTaskCardGroup({
          ...group,
          ...position,
          updatedAtMs: Date.now(),
        })
      }

      clearPendingTaskCardGroupDragPreview()
      setTaskCardGroupDragPreview(null)
      setTaskCardGroupDragState(null)
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [
    clearPendingTaskCardGroupDragPreview,
    saveTaskCardGroup,
    scheduleTaskCardGroupDragPreview,
    setTaskCardGroupDragPreview,
    taskCardBottomReservePx,
    taskCardGroupDragState,
  ])

  useEffect(() => {
    const board = boardRef.current
    if (!board) {
      return
    }

    setToolWidgetPosition((current) => {
      if (
        current.x !== TALK_TOOL_WIDGET_INSET_PX ||
        current.y !== TALK_TOOL_WIDGET_INITIAL_TOP_PX
      ) {
        return current
      }

      return getInitialTalkToolWidgetPosition(board)
    })
  }, [])

  useEffect(() => {
    const board = boardRef.current
    if (!board) {
      return
    }

    setToolWidgetPosition((current) => {
      const clamped = getDraggedTalkToolWidgetPosition(
        {
          pointerId: -1,
          originX: current.x,
          originY: current.y,
          startClientX: 0,
          startClientY: 0,
        },
        0,
        0,
        board,
        false,
        pinnedToolGroups.length,
      )

      if (clamped.x === current.x && clamped.y === current.y) {
        return current
      }

      return clamped
    })
  }, [pinnedToolGroups.length])

  useEffect(() => {
    if (!toolWidgetDragState) {
      return
    }

    const activeDrag = toolWidgetDragState

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerId !== activeDrag.pointerId) {
        return
      }

      const board = boardRef.current
      if (!board) {
        return
      }

      setToolWidgetPosition(
        getDraggedTalkToolWidgetPosition(
          activeDrag,
          event.clientX,
          event.clientY,
          board,
          displayedToolWidgetExpanded,
          pinnedToolGroups.length,
        ),
      )
    }

    function handlePointerUp(event: PointerEvent) {
      if (event.pointerId === activeDrag.pointerId) {
        const toolWidgetElement = toolWidgetContainerRef.current
        if (toolWidgetElement) {
          const rect = toolWidgetElement.getBoundingClientRect()
          toolWidgetPointerInsideRef.current =
            event.clientX >= rect.left &&
            event.clientX <= rect.right &&
            event.clientY >= rect.top &&
            event.clientY <= rect.bottom
        }

        toolWidgetDraggingRef.current = false
        setToolWidgetDragState(null)
        releaseToolWidgetOrderLockIfIdle()
      }
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [
    releaseToolWidgetOrderLockIfIdle,
    toolWidgetDragState,
    displayedToolWidgetExpanded,
    pinnedToolGroups.length,
  ])

  useEffect(() => {
    const board = boardRef.current
    if (!board) {
      return
    }

    setFilesWidgetPosition((current) => {
      if (
        current.x !== TALK_FILES_WIDGET_INSET_PX ||
        current.y !== TALK_FILES_WIDGET_INITIAL_TOP_PX
      ) {
        return current
      }

      return getInitialTalkFilesWidgetPosition(board)
    })
  }, [])

  useEffect(() => {
    const board = boardRef.current
    if (!board) {
      return
    }

    setFilesWidgetPosition((current) => {
      const clamped = getDraggedTalkFilesWidgetPosition(
        {
          pointerId: -1,
          originX: current.x,
          originY: current.y,
          startClientX: 0,
          startClientY: 0,
        },
        0,
        0,
        board,
        false,
        visibleWorkspaceFiles.length,
        filesWidgetCanAddFiles,
      )

      if (clamped.x === current.x && clamped.y === current.y) {
        return current
      }

      return clamped
    })
  }, [filesWidgetCanAddFiles, visibleWorkspaceFiles.length])

  useEffect(() => {
    if (!filesWidgetDragState) {
      return
    }

    const activeDrag = filesWidgetDragState

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerId !== activeDrag.pointerId) {
        return
      }

      const board = boardRef.current
      if (!board) {
        return
      }

      setFilesWidgetPosition(
        getDraggedTalkFilesWidgetPosition(
          activeDrag,
          event.clientX,
          event.clientY,
          board,
          filesWidgetExpanded,
          visibleWorkspaceFiles.length,
          filesWidgetCanAddFiles,
        ),
      )
    }

    function handlePointerUp(event: PointerEvent) {
      if (event.pointerId === activeDrag.pointerId) {
        setFilesWidgetDragState(null)
      }
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [
    filesWidgetCanAddFiles,
    filesWidgetDragState,
    filesWidgetExpanded,
    visibleWorkspaceFiles.length,
  ])

  useEffect(() => {
    const board = boardRef.current
    if (!board) {
      return
    }

    setHoldingWidgetPosition((current) => {
      if (
        current.x !== TALK_HOLDING_WIDGET_INSET_PX + 260 ||
        current.y !== TALK_HOLDING_WIDGET_INITIAL_TOP_PX
      ) {
        return current
      }

      return getInitialTalkHoldingWidgetPosition(board)
    })
  }, [])

  useEffect(() => {
    const board = boardRef.current
    if (!board) {
      return
    }

    setHoldingWidgetPosition((current) => {
      const clamped = getDraggedTalkHoldingWidgetPosition(
        {
          pointerId: -1,
          originX: current.x,
          originY: current.y,
          startClientX: 0,
          startClientY: 0,
        },
        0,
        0,
        board,
        hallway.intentions.length,
      )

      if (clamped.x === current.x && clamped.y === current.y) {
        return current
      }

      return clamped
    })
  }, [hallway.intentions.length])

  useEffect(() => {
    if (!holdingWidgetDragState) {
      return
    }

    const activeDrag = holdingWidgetDragState

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerId !== activeDrag.pointerId) {
        return
      }

      const board = boardRef.current
      if (!board) {
        return
      }

      setHoldingWidgetPosition(
        getDraggedTalkHoldingWidgetPosition(
          activeDrag,
          event.clientX,
          event.clientY,
          board,
          hallway.intentions.length,
        ),
      )
    }

    function handlePointerUp(event: PointerEvent) {
      if (event.pointerId === activeDrag.pointerId) {
        setHoldingWidgetDragState(null)
      }
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [
    hallway.intentions.length,
    holdingWidgetDragState,
  ])

  const getBubbleIntent = useCallback(() => {
    const recentTurns = historyRef.current.slice(-8).map((turn) => {
      const speaker = turn.role === 'marble' ? 'Marble' : 'User'
      return `${speaker}: ${turn.text}`
    })

    return [stripMemoryTags(memoryText), ...recentTurns].join(' ').trim()
  }, [memoryText])

  const { bubbles, removeBubble } = useTalkBubbles(
    getBubbleIntent,
    0,
    false,
  )

  const persistTranscriptInBackground = useCallback(
    (turns: TalkTranscriptTurn[]) => {
      const transcriptTurns = includeOpeningReplyInNextTranscriptRef.current
        ? [
            { role: 'marble' as const, text: openingReplyRef.current },
            ...turns,
          ]
        : turns
      includeOpeningReplyInNextTranscriptRef.current = false

      const transcriptText = serializeTalkTranscript(transcriptTurns)
      if (!transcriptText) {
        return
      }

      void onAppendTranscriptToMemory(transcriptText)
        .then((nextMemoryContext) => {
          sessionMemoryContextStateRef.current?.recordPersistedContext(
            nextMemoryContext,
          )
          setTranscriptPersistenceError(null)
          console.info('[talk-mode] appended transcript to Marble memory.', {
            turnCount: transcriptTurns.length,
            transcriptLength: transcriptText.length,
          })
        })
        .catch((memoryError) => {
          console.error(
            '[talk-mode] background transcript persistence failed.',
            memoryError,
          )
          setTranscriptPersistenceError(
            memoryError instanceof Error
              ? memoryError.message
              : 'Marble could not save this Talk transcript.',
          )
        })
    },
    [onAppendTranscriptToMemory],
  )

  const handleResetThreadHistory = useCallback(() => {
    if (thinkingRef.current) {
      return
    }

    const confirmed = window.confirm(
      'Reset Talk thread history? This clears the current conversation context and draft task, but keeps task cards.',
    )
    if (!confirmed) {
      return
    }

    cancelReplyHide()
    const currentOpeningReply = openingReplyRef.current
    historyRef.current = talkShowIntroMessage
      ? [{ role: 'marble', text: currentOpeningReply }]
      : []
    includeOpeningReplyInNextTranscriptRef.current = talkShowIntroMessage
    sessionMemoryContextStateRef.current?.startNewThread()
    clearComposerInput()
    setReplyQuestion(null)
    setLatestReply(talkShowIntroMessage ? currentOpeningReply : '')
    setReplySeq((current) => current + 1)
    setReplyVisible(talkShowIntroMessage)
    setTask(null)
    setTaskSource(null)
    clearDraftTaskPromptDocument()
    setSelectedToolIds([])
    setSelectedInstructionSkills([])
    setSelectedChatIds([])
    clearAttachedImageFiles()
    setImageAttachmentBusy(false)
    setError(null)
    clearStageSelection()
  }, [
    cancelReplyHide,
    clearComposerInput,
    clearAttachedImageFiles,
    clearDraftTaskPromptDocument,
    clearStageSelection,
    talkShowIntroMessage,
  ])

  const handleSelectWorkspace = useCallback(
    async (nextWorkspaceRoot: string) => {
      setError(null)
      try {
        await onSelectWorkspace(nextWorkspaceRoot)
      } catch (workspaceError) {
        setError(
          workspaceError instanceof Error
            ? workspaceError.message
            : 'Marble could not switch workspaces.',
        )
      }
    },
    [onSelectWorkspace],
  )

  const handleOpenWorkspace = useCallback(async () => {
    setError(null)
    try {
      await onOpenWorkspace()
    } catch (workspaceError) {
      setError(
        workspaceError instanceof Error
          ? workspaceError.message
          : 'Marble could not open that workspace.',
      )
    }
  }, [onOpenWorkspace])

  const continueHoldingIntention = useCallback(
    async (
      message: string,
      intentionId: string,
      fileAttachments: TalkModeAttachedFile[],
      imageAttachments: TalkModeAttachment[],
    ) => {
      const intention = hallway.intentions.find(
        (entry) => entry.id === intentionId,
      )
      if (!intention) {
        throw new Error('Marble could not find that held task.')
      }

      if (!task) {
        throw new Error('Open the held task before continuing its discussion.')
      }
      const currentTask = {
        ...task,
        prompt: compiledTaskPrompt.trim() || task.prompt,
      }
      const holdingContext = holdingDiscussion.getCurrent()
      if (holdingContext?.intentionId !== intention.id) {
        throw new Error('Open the held task before continuing its discussion.')
      }
      let baseTaskContext = extendTalkTaskContext(
        intention.taskContext,
        {
          ...(holdingContext.taskContext ??
            currentTask.taskContext ??
            createTalkTaskContext({
              source: 'holding',
              turns: [],
              holdingIntentionId: intention.id,
            })),
          turns: [],
        },
      )
      if (imageAttachments.length > 0) {
        baseTaskContext = extendTalkTaskContext(
          baseTaskContext,
          createTalkTaskContext({
            source: 'holding',
            turns: [],
            images: imageAttachments,
            holdingIntentionId: intention.id,
          }),
        )
      }
      if (fileAttachments.length > 0) {
        baseTaskContext = extendTalkTaskContext(
          baseTaskContext,
          createTalkTaskContext({
            source: 'holding',
            turns: [],
            files: fileAttachments,
            holdingIntentionId: intention.id,
          }),
        )
      }

      const submittingDiscussion =
        holdingDiscussion.beginSubmit(intention.id)
      if (!submittingDiscussion) {
        return null
      }
      const requestId = submittingDiscussion.requestId

      try {
        const result = await window.marble.generateHallwayDiscussionTurn({
          discussionId: holdingContext.discussionId ?? undefined,
          intention: { ...intention, taskContext: baseTaskContext },
          task: buildTalkModeTaskFromDraft(currentTask),
          message,
          memoryContext,
          workspaceContext: workspaceContextPayload,
          currentTurnImageAttachments: imageAttachments,
        })
        if (!holdingDiscussion.isCurrentRequest(requestId, intention.id)) {
          return null
        }

        const applied = holdingDiscussion.applyResult(
          requestId,
          intention.id,
          {
            discussionId: result.discussion.id,
            discussionTurnCount: result.discussion.turns.length,
            taskContext: result.taskContext,
            action: result.action,
            reply: result.reply,
          },
        )
        if (!applied) {
          return null
        }
        const nextQuestion =
          result.action === 'ask_question' ? result.reply : null
        setTaskSource((current) =>
          current?.kind === 'holding' && current.intentionId === intention.id
            ? { ...current, discussionId: result.discussion.id }
            : current,
        )

        applyHoldingDiscussionTaskUpdate({
          intentionId: intention.id,
          currentTask,
          taskUpdate: result.task,
          taskContext: result.taskContext,
        })

        console.info('[hallway-discussion] routed turn applied', {
          requestId: result.requestId,
          discussionId: result.discussion.id,
          intentionId: intention.id,
          turnCount: result.discussion.turns.length,
          hasTaskUpdate:
            currentTask.label !== result.task.label ||
            currentTask.summary !== result.task.summary ||
            currentTask.prompt !== result.task.prompt,
          action: result.action,
          attachedFileCount: result.taskContext.files.length,
          displayImageCount: result.taskContext.images.length,
        })
        presentTalkReply({
          reply: result.reply,
          answerQuestion: nextQuestion,
        })
        if (result.action === 'show_draft') {
          revealHoldingDiscussionDraft(intention.id, 'questions_finished')
        }
        return result
      } catch (discussionError) {
        if (!holdingDiscussion.isCurrentRequest(requestId, intention.id)) {
          return null
        }
        holdingDiscussion.finishRequest(requestId, intention.id)
        throw discussionError
      }
    },
    [
      applyHoldingDiscussionTaskUpdate,
      compiledTaskPrompt,
      hallway,
      holdingDiscussion,
      memoryContext,
      presentTalkReply,
      revealHoldingDiscussionDraft,
      task,
      workspaceContextPayload,
    ],
  )

  async function submitTalk(
    nextInput: string,
    options?: {
      selectedTools?: TalkModeSelectedTool[]
    },
  ) {
    const requestedSkillNames = selectedRequestedSkillNames
    const trimmedInput =
      nextInput.trim() || requestedSkillNames.map((name) => `$${name}`).join(' ')
    if (
      !trimmedInput ||
      thinkingRef.current ||
      taskFollowUpSendingRef.current ||
      imageAttachmentBusy
    ) {
      return
    }

    if (!ensureAiReady()) return

    const imageAttachmentPayload = getTalkImageAttachmentPayload(
      attachedImageFiles,
    )
    const attachedFilesSnapshot = attachedFiles
    const selectedTools = options?.selectedTools ?? selectedTalkToolPayload
    const selectedChatsSnapshot = await buildTalkSelectedChatContexts(
      taskCardsRef.current,
      workflowThreadsRef.current,
      selectedChatIds,
    )

    if (talkSurface === 'hallway') {
      const hallwayTurnContext = createTalkTaskContext({
        source: 'holding',
        turns: [],
        files: attachedFilesSnapshot,
        tools: selectedTools,
        images: imageAttachmentPayload,
        selectedTasks: selectedChatsSnapshot,
      })
      const result = await hallway.submitHallwayMessage(trimmedInput, {
        includeOpenActionPanelContext: true,
        taskContext: hallwayTurnContext,
        currentTurnImageAttachments: imageAttachmentPayload,
      })
      if (result) {
        clearAttachedImageFiles()
        if (result.currentIntentionId) {
          setAttachedFiles((current) =>
            removeTalkAttachedFilesByPath(
              current,
              attachedFilesSnapshot.map((file) => file.relativePath),
            ),
          )
        }
      }
      return
    }

    const selectedChatTaskContext =
      formatSelectedChatContextForTaskPrompt(selectedChatsSnapshot)
    const openTaskCard = !settingsPanelOpen && openCardId
      ? taskCardsRef.current.find((card) => card.cardId === openCardId) ?? null
      : null
    if (openTaskCard) {
      const openTaskThread = getCardThread(openTaskCard)
      const submitScrollRequestId = queueTaskSubmitScrollRequest(
        openTaskCard,
        openTaskThread,
      )
      const directSelectedTools = options?.selectedTools ?? selectedTalkToolPayload
      const promptSections = [trimmedInput]
      if (selectedChatTaskContext) {
        promptSections.push(selectedChatTaskContext)
      }
      const promptForTask =
        promptSections.length > 1 ? promptSections.join('\n\n') : trimmedInput
      dismissCurrentReply()
      setError(null)
      resetComposerAfterSubmitStart()
      setReplyQuestion(null)
      setStarterSuggestionsVisible(false)
      setAmbientSuggestions([])
      setAmbientSuggestionsLoading(false)
      setFreshDoneCardIds((current) => {
        if (!current.has(openTaskCard.cardId)) {
          return current
        }
        const next = new Set(current)
        next.delete(openTaskCard.cardId)
        return next
      })
      setOpenFilePath(null)
      setFileViewerExpanded(false)
      taskFollowUpSendingRef.current = true
      setTaskFollowUpSending(true)

      try {
        const sent = await onSendCardFollowUp({
          taskId: openTaskCard.cardId,
          threadRootId: openTaskCard.threadRootId,
          label: openTaskCard.label,
          prompt: promptForTask,
          selectedTools: directSelectedTools,
          attachedFiles: attachedFilesSnapshot,
          currentTurnImageAttachments: imageAttachmentPayload,
          requestedSkillNames,
          instructionSkills: getTalkTaskInstructionSkills(
            requestedSkillNames,
            selectedInstructionSkills,
          ),
        })
        if (!sent) {
          clearTaskSubmitScrollRequest(submitScrollRequestId)
          setError('Marble could not send that message to the task.')
          focusComposerInput()
          restoreComposerInputIfEmpty(trimmedInput)
        } else {
          setAttachedFiles((current) =>
            removeTalkAttachedFilesByPath(
              current,
              attachedFilesSnapshot.map((file) => file.relativePath),
            ),
          )
          clearAttachedImageFiles()
          setSelectedToolIds([])
          setSelectedInstructionSkills([])
          setSelectedChatIds([])
        }
      } catch (sendError) {
        clearTaskSubmitScrollRequest(submitScrollRequestId)
        setError(
          sendError instanceof Error
            ? sendError.message
            : 'Marble could not send that message to the task.',
        )
        focusComposerInput()
        restoreComposerInputIfEmpty(trimmedInput)
      } finally {
        taskFollowUpSendingRef.current = false
        setTaskFollowUpSending(false)
      }
      return
    }

    const currentTask = task
      ? { ...task, prompt: compiledTaskPrompt.trim() || task.prompt }
      : null
    const currentTaskForModel = currentTask
      ? buildTalkModeTaskFromDraft(currentTask)
      : null

    const historySnapshot = historyRef.current
    const activeHoldingContext = holdingDiscussion.current
    const taskContextBase =
      activeHoldingContext?.taskContext ?? currentTask?.taskContext
    const hallwayCurrentTurnContext = createTalkTaskContext({
      source: 'holding',
      turns: [],
      files: attachedFilesSnapshot,
      tools: selectedTools,
      images: imageAttachmentPayload,
      selectedTasks: selectedChatsSnapshot,
    })
    const taskContextBeforeGeneration = extendTalkTaskContext(
      taskContextBase,
      createTalkTaskContext({
        source: 'talk',
        turns: taskContextBase?.holdingDiscussionId
          ? []
          : (taskContextBase?.turns ?? []),
        files: attachedFilesSnapshot,
        tools: selectedTools,
        images: imageAttachmentPayload,
        selectedTasks: selectedChatsSnapshot,
      }),
    )

    if (composerMode === 'go' && !activeHoldingContext && !currentTask) {
      const directTaskContext = createTalkTaskContext({
        source: 'talk',
        turns: historySnapshot,
        files: attachedFilesSnapshot,
        tools: selectedTools,
        images: imageAttachmentPayload,
        selectedTasks: selectedChatsSnapshot,
      })
      const metadataPromise = window.marble
        .generateTalkModeDirectRunMetadata({
          message: trimmedInput,
          taskContext: directTaskContext,
        })
        .then(
          (metadata) => ({ status: 'success' as const, metadata }),
          (metadataError: unknown) => ({
            status: 'error' as const,
            metadataError,
          }),
        )
      dismissCurrentReply()
      setError(null)
      resetComposerAfterSubmitStart()
      setReplyQuestion(null)
      setStarterSuggestionsVisible(false)
      setAmbientSuggestions([])
      setAmbientSuggestionsLoading(false)
      setTaskStarting(true)
      try {
        const createdCard = await startTalkTaskRun(
          {
            label: 'Starting task',
            summary: 'Generating a title for this running task.',
            prompt: trimmedInput,
            tools: selectedTools,
            attachedFiles: attachedFilesSnapshot,
            ...(requestedSkillNames.length > 0
              ? { requestedSkillNames }
              : {}),
            taskContext: directTaskContext,
            ...(imageAttachmentPayload.length > 0
              ? { displayAttachments: imageAttachmentPayload }
              : {}),
          },
          undefined,
          true,
          selectedTools,
        )
        setDirectRunMetadataPendingCardIds((current) => {
          const next = new Set(current)
          next.add(createdCard.cardId)
          return next
        })
        setAttachedFiles((current) =>
          removeTalkAttachedFilesByPath(
            current,
            attachedFilesSnapshot.map((file) => file.relativePath),
          ),
        )
        clearAttachedImageFiles()
        setSelectedToolIds([])
        setSelectedInstructionSkills([])
        setSelectedChatIds([])
        void metadataPromise
          .then(async (metadataResult) => {
            if (metadataResult.status === 'error') {
              throw metadataResult.metadataError
            }
            const { metadata } = metadataResult
            await onUpdateTaskCardMetadata({
              cardId: createdCard.cardId,
              threadRootId: createdCard.threadRootId,
              label: metadata.label,
              summary: metadata.summary,
            })
          })
          .catch((metadataError) => {
            setError(
              metadataError instanceof Error
                ? `The task started, but Marble could not name it: ${metadataError.message}`
                : 'The task started, but Marble could not name it.',
            )
          })
          .finally(() => {
            setDirectRunMetadataPendingCardIds((current) => {
              const next = new Set(current)
              next.delete(createdCard.cardId)
              return next
            })
          })
      } catch (runError) {
        setError(
          runError instanceof Error
            ? runError.message
            : 'Marble could not start this task.',
        )
        focusComposerInput()
        restoreComposerInputIfEmpty(trimmedInput)
      } finally {
        setTaskStarting(false)
      }
      return
    }
    const answeredQuestion = replyQuestion?.trim() || null
    const message = answeredQuestion && !activeHoldingContext
      ? `(answering Marble's question "${answeredQuestion}") ${trimmedInput}`
      : trimmedInput
    const continueHoldingTurn = async (intentionId: string) => {
      const discussionResult = await continueHoldingIntention(
        trimmedInput,
        intentionId,
        attachedFilesSnapshot,
        imageAttachmentPayload,
      )
      if (discussionResult) {
        setAttachedFiles((current) =>
          removeTalkAttachedFilesByPath(
            current,
            attachedFilesSnapshot.map((file) => file.relativePath),
          ),
        )
        clearAttachedImageFiles()
      }
      if (discussionResult?.reply) {
        const transcriptTurns = [
          { role: 'user' as const, text: trimmedInput },
          { role: 'marble' as const, text: discussionResult.reply },
        ]
        const nextHistory = [
          ...historySnapshot,
          ...transcriptTurns,
        ].slice(-TALK_HISTORY_LIMIT)
        historyRef.current = nextHistory
        persistTranscriptInBackground(transcriptTurns)
      }
      return discussionResult
    }

    if (!activeHoldingContext && !mcpServerStatusesLoaded) {
      setError(
        mcpError ||
          (mcpLoading
            ? 'Marble is still getting its tools ready. Try again in a moment.'
            : 'Marble could not confirm which tools are available.'),
      )
      focusComposerInput()
      return
    }

    dismissCurrentReply()
    setError(null)
    resetComposerAfterSubmitStart()
    setReplyQuestion(null)
    setStarterSuggestionsVisible(false)
    thinkingRef.current = true
    setThinking(true)

    try {
      if (activeHoldingContext) {
        console.info(
          '[hallway-discussion] Routing opened Holding message directly.',
          {
            intentionId: activeHoldingContext.intentionId,
            questionLength: holdingDiscussion.pendingQuestion?.length ?? 0,
            imageAttachmentCount: imageAttachmentPayload.length,
          },
        )
        await continueHoldingTurn(activeHoldingContext.intentionId)
        return
      }

      const activeCards = await buildTalkActiveCardContexts(
        taskCardsRef.current,
        workflowThreadsRef.current,
      )
      const holdingDocumentSnapshot = hallwayIntentionsToDocument(
        [],
      )
      const result = await window.marble.generateTalkModeReply({
        message,
        history: taskContextBeforeGeneration.holdingDiscussionId
          ? []
          : historySnapshot,
        memoryContext,
        currentTask: currentTaskForModel,
        activeCards,
        holdingEnabled: talkShowHoldingWidget,
        composerMode: 'now',
        holdingDocument: holdingDocumentSnapshot,
        activeHoldingContext: null,
        selectedChats: selectedChatsSnapshot,
        selectedTools,
        availableTools: availableTalkToolPayload,
        executionTools: executionToolPayload,
        suggestedTools: suggestedToolPayload,
        attachedFiles: attachedFilesSnapshot,
        workspaceContext: workspaceContextPayload,
        currentTurnImageAttachments: imageAttachmentPayload,
        taskContext: taskContextBeforeGeneration,
      })
      if (result.action.type === 'holding_continue') {
        await continueHoldingTurn(result.action.intentionId)
        return
      }

      if (result.action.type === 'holding_patch') {
        pendingHoldingCaptureRef.current = true
        completeHoldingDiscussion()
        await hallway.applyHallwayReplyResult({
          message: trimmedInput,
          result: {
            reply: result.reply,
            patch: result.action.patch,
            focusIntentionId: result.action.focusIntentionId,
            currentIntentionId: result.action.currentIntentionId,
            document: result.action.document,
          },
          previousDocument: holdingDocumentSnapshot,
          taskContext: hallwayCurrentTurnContext,
          priorTurns: historySnapshot,
          presentReply: false,
        })
        if (result.action.currentIntentionId) {
          setAttachedFiles((current) =>
            removeTalkAttachedFilesByPath(
              current,
              attachedFilesSnapshot.map((file) => file.relativePath),
            ),
          )
        }
      }

      const nextHistory = [
        ...historySnapshot,
        { role: 'user' as const, text: message },
        { role: 'marble' as const, text: result.reply },
      ].slice(-TALK_HISTORY_LIMIT)
      historyRef.current = nextHistory
      clearAttachedImageFiles()
      persistTranscriptInBackground([
        ...(answeredQuestion
          ? [{ role: 'marble' as const, text: answeredQuestion }]
          : []),
        { role: 'user' as const, text: trimmedInput },
        { role: 'marble' as const, text: result.reply },
      ])

      setLatestReply(result.reply)
      setReplySeq((current) => current + 1)
      cancelReplyHide()
      setReplyVisible(false)

      const actionTask =
        result.action.type === 'task' ? result.action.task : null
      const actionCardUpdate =
        result.action.type === 'card_update'
          ? result.action.cardUpdate
          : null
      const actionHoldingOpenIntentionId =
        result.action.type === 'holding_open'
          ? result.action.intentionId
          : null
      const currentTaskDisplayAttachments =
        getTalkTaskDisplayAttachments(currentTask)
      const shouldAppendTaskDiscussion =
        result.action.type === 'task'
      const discussionIntentionId =
        actionHoldingOpenIntentionId ??
        taskContextBeforeGeneration.holdingIntentionId
      const candidateTask = actionTask
        ? mergeTalkTaskRequestedSkills(
            mergeTalkTaskTools(
              buildTalkTaskDraft(
                actionTask,
                imageAttachmentPayload.length > 0
                  ? imageAttachmentPayload
                  : currentTaskDisplayAttachments.length > 0
                    ? currentTaskDisplayAttachments
                    : actionTask.attachments,
                taskContextBeforeGeneration,
              ),
              selectedTools,
            ),
            mergeTalkRequestedSkillNames(
              currentTask?.requestedSkillNames,
              requestedSkillNames,
            ),
          )
        : null
      const discussionExchange =
        shouldAppendTaskDiscussion && workspaceRoot
        ? await window.marble.commitHallwayDiscussionTurn({
            workspaceRoot,
            discussionId:
              discussionIntentionId &&
              taskContextBeforeGeneration.holdingIntentionId !==
                discussionIntentionId
                ? undefined
                : taskContextBeforeGeneration.holdingDiscussionId,
            intentionId: discussionIntentionId,
            priorTurns: historySnapshot,
            userMessage: trimmedInput,
            assistantReply: result.reply,
            action: null,
            taskDraft:
              discussionIntentionId && candidateTask
                ? buildTalkModeTaskFromDraft(candidateTask)
                : null,
            taskContext: discussionIntentionId
              ? candidateTask?.taskContext ?? taskContextBeforeGeneration
              : null,
            document: null,
          })
        : null
      const finalizedTaskContext = discussionExchange
        ? discussionExchange.taskContext ??
          attachTalkTaskDiscussion(taskContextBeforeGeneration, {
            discussionId: discussionExchange.discussion.id,
            intentionId: discussionIntentionId,
          })
        : { ...taskContextBeforeGeneration, turns: [] }

      const committedTask =
        discussionExchange?.taskDraft ??
        (candidateTask ? buildTalkModeTaskFromDraft(candidateTask) : null)
      const nextTask = committedTask
        ? buildTalkTaskDraft(
            committedTask,
            candidateTask?.displayAttachments,
            finalizedTaskContext,
          )
        : null

      if (nextTask) {
        clearStageSelection()
        setTaskSource(currentTask ? taskSource : null)
        setTaskPromptMemoryContext(memoryContext)
        prepareDraftTaskPromptDocument(nextTask)
        setTask(nextTask)
        setTaskVersion((current) => current + 1)
        setAttachedFiles((current) =>
          removeTalkAttachedFilesByPath(
            current,
            nextTask.attachedFiles.map((file) => file.relativePath),
          ),
        )
      } else if (currentTask && discussionExchange) {
        setTask({
          ...currentTask,
          taskContext: finalizedTaskContext,
        })
      }

      if (actionCardUpdate) {
        const cardUpdate = actionCardUpdate
        const card = taskCardsRef.current.find(
          (entry) => entry.cardId === cardUpdate.cardId,
        )
        if (card) {
          setFreshDoneCardIds((current) => {
            if (!current.has(card.cardId)) {
              return current
            }
            const next = new Set(current)
            next.delete(card.cardId)
            return next
          })
          void onSendCardFollowUp({
            taskId: card.cardId,
            threadRootId: card.threadRootId,
            label: card.label,
            prompt: cardUpdate.prompt,
            selectedTools,
            attachedFiles: cardUpdate.attachedFiles,
            currentTurnImageAttachments: imageAttachmentPayload,
            requestedSkillNames,
            instructionSkills: getTalkTaskInstructionSkills(
              requestedSkillNames,
              selectedInstructionSkills,
            ),
          })
            .then((sent) => {
              if (!sent) {
                setError('Marble could not send that update to the task.')
                return
              }

              setAttachedFiles((current) =>
                removeTalkAttachedFilesByPath(
                  current,
                  cardUpdate.attachedFiles.map((file) => file.relativePath),
                ),
              )
              setSelectedInstructionSkills([])
              setSelectedChatIds([])
            })
            .catch((error) => {
              setError(
                error instanceof Error
                  ? error.message
                  : 'Marble could not send that update to the task.',
              )
            })
        }
      }

      if (actionHoldingOpenIntentionId) {
        const holdingIntention = hallway.intentions.find(
          (intention) => intention.id === actionHoldingOpenIntentionId,
        )
        if (holdingIntention) {
          openHoldingIntentionRef.current(holdingIntention, {
            source: 'talk_reply',
            taskContext: finalizedTaskContext,
          })
        }
      }

      void requestAmbientUiUpdate({
        message,
        marbleReply: result.reply,
        history: nextHistory,
        currentTask: nextTask
          ? buildTalkModeTaskFromDraft(nextTask)
          : currentTaskForModel,
        activeCards,
        selectedTools,
      })

      showReply()
    } catch (replyError) {
      const message = formatTalkReplyErrorMessage(replyError)
      setError(message)
      focusComposerInput()
      restoreComposerInputIfEmpty(trimmedInput)
    } finally {
      thinkingRef.current = false
      setThinking(false)
    }
  }

  const handleSubmitTaskImageRefinement = useCallback(
    async (
      card: TalkTaskCard,
      request: ArtifactImageRefinementRequest,
    ) => {
      const cardThread = getCardThread(card)
      const submitScrollRequestId = queueTaskSubmitScrollRequest(card, cardThread)

      cancelReplyHide()
      setError(null)
      setOpenFilePath(null)
      setFileViewerExpanded(false)
      setFreshDoneCardIds((current) => {
        if (!current.has(card.cardId)) {
          return current
        }
        const next = new Set(current)
        next.delete(card.cardId)
        return next
      })
      taskFollowUpSendingRef.current = true
      setTaskFollowUpSending(true)

      try {
        const submitted = await onSubmitImageRefinement({
          ...request,
          taskId: card.cardId,
          threadId: card.threadRootId,
          appId: null,
          label: card.label,
          outputDirectoryRelativePath:
            cardThread?.outputDirectoryRelativePath ?? null,
        })

        if (!submitted) {
          clearTaskSubmitScrollRequest(submitScrollRequestId)
          setError('Marble could not start the image refinement.')
        }

        return submitted
      } catch (refinementError) {
        clearTaskSubmitScrollRequest(submitScrollRequestId)
        setError(
          refinementError instanceof Error
            ? refinementError.message
            : 'Marble could not start the image refinement.',
        )
        throw refinementError
      } finally {
        taskFollowUpSendingRef.current = false
        setTaskFollowUpSending(false)
      }
    },
    [
      cancelReplyHide,
      clearTaskSubmitScrollRequest,
      getCardThread,
      onSubmitImageRefinement,
      queueTaskSubmitScrollRequest,
    ],
  )

  function applyTalkToolSelection(tool: ToolGroup, mode: 'add' | 'toggle') {
    if (thinkingRef.current || taskFollowUpSendingRef.current) {
      return
    }

    setActiveBoardWidgetId('tools')

    const alreadySelected = selectedToolIds.includes(tool.id)
    const nextSelectedToolIds =
      mode === 'toggle' && alreadySelected
        ? selectedToolIds.filter((id) => id !== tool.id)
        : alreadySelected
          ? selectedToolIds
          : [...selectedToolIds, tool.id]
    const nextSelectedTools = getTalkSelectedToolsForIds(
      allGroups,
      nextSelectedToolIds,
    )

    setSelectedToolIds(nextSelectedToolIds)
    setError(null)
    focusComposerInput()

    void (async () => {
      const activeCards = await buildTalkActiveCardContexts(
        taskCardsRef.current,
        workflowThreadsRef.current,
      )
      const recentUserTurn = [...historyRef.current]
        .reverse()
        .find((turn) => turn.role === 'user')
      const recentMarbleTurn = [...historyRef.current]
        .reverse()
        .find((turn) => turn.role === 'marble')

      await requestAmbientUiUpdate({
        message:
          recentUserTurn?.text ??
          `Selected tools: ${nextSelectedTools.map((entry) => entry.name).join(', ')}`,
        marbleReply: recentMarbleTurn?.text ?? openingReplyRef.current,
        history: historyRef.current,
        currentTask: task
          ? buildTalkModeTaskFromDraft({
              ...task,
              prompt: compiledTaskPrompt.trim() || task.prompt,
            })
          : null,
        activeCards,
        selectedTools: nextSelectedTools,
      })
    })()
  }

  function toggleTalkToolSelection(tool: ToolGroup) {
    if (cachedPinnedToolIdSet.has(tool.id)) {
      return
    }

    applyTalkToolSelection(tool, 'toggle')
  }

  function handleTalkToolClick(tool: ToolGroup) {
    toggleTalkToolSelection(tool)
  }

  const applyTalkToolShortcut = useEffectEvent((tool: ToolGroup) => {
    toggleTalkToolSelection(tool)
  })

  function handleRemoveSelectedTool(toolId: string) {
    setSelectedToolIds((current) => current.filter((id) => id !== toolId))
  }

  function handleToggleSelectedInstruction(skill: CodexSkillSummary) {
    const removing = selectedInstructionSkills.some(
      (entry) => entry.name === skill.name,
    )
    setSelectedInstructionSkills((current) =>
      removing
        ? current.filter((entry) => entry.name !== skill.name)
        : [...current, skill],
    )
    setTask((current) =>
      current
        ? {
            ...current,
            requestedSkillNames: removing
              ? (current.requestedSkillNames ?? []).filter(
                  (name) => name !== skill.name,
                )
              : mergeTalkRequestedSkillNames(
                  current.requestedSkillNames,
                  [skill.name],
                ),
          }
        : current,
    )
    setError(null)
  }

  function handleRemoveSelectedInstruction(skillName: string) {
    setSelectedInstructionSkills((current) =>
      current.filter((skill) => skill.name !== skillName),
    )
    setTask((current) =>
      current
        ? {
            ...current,
            requestedSkillNames: (current.requestedSkillNames ?? []).filter(
              (name) => name !== skillName,
            ),
          }
        : current,
    )
  }

  function handleRemoveLastSelectedInstruction() {
    const lastSkillName = selectedInstructionSkills.at(-1)?.name
    setSelectedInstructionSkills((current) => current.slice(0, -1))
    if (lastSkillName) {
      setTask((current) =>
        current
          ? {
              ...current,
              requestedSkillNames: (current.requestedSkillNames ?? []).filter(
                (name) => name !== lastSkillName,
              ),
            }
          : current,
      )
    }
  }

  function handleToggleSelectedChat(card: TalkTaskCard) {
    setSelectedChatIds((current) =>
      current.includes(card.cardId)
        ? current.filter((id) => id !== card.cardId)
        : [...current, card.cardId],
    )
    setError(null)
    focusComposerInput()
  }

  function handleRemoveSelectedChat(cardId: string) {
    setSelectedChatIds((current) => current.filter((id) => id !== cardId))
  }

  function handleRemoveAttachedFile(relativePath: string) {
    setAttachedFiles((current) =>
      removeTalkAttachedFilesByPath(current, [relativePath]),
    )
  }

  function handleToggleWorkspaceFileReference(file: WorkspaceEntry) {
    if (!workspaceRoot) {
      setError('Open a workspace before attaching files.')
      return
    }

    setAttachedFiles((current) =>
      current.some((entry) => entry.relativePath === file.relativePath)
        ? removeTalkAttachedFilesByPath(current, [file.relativePath])
        : mergeTalkAttachedFiles(current, [
            buildTalkAttachedFileFromWorkspaceEntry(file, workspaceFiles),
          ]),
    )
    setError(null)
    focusComposerInput()
  }

  function handleRemoveAttachedImage(fileId: string) {
    setAttachedImageFiles((current) => {
      const removedFile = current.find((file) => file.id === fileId)
      if (removedFile) {
        revokeAttachedImagePreviewUrl(removedFile.previewUrl)
      }

      return current.filter((file) => file.id !== fileId)
    })
  }

  async function addTalkPastedImageFiles(files: File[]) {
    if (
      files.length === 0 ||
      thinkingRef.current ||
      taskFollowUpSendingRef.current
    ) {
      return
    }

    const remainingSlots = TALK_PASTED_IMAGE_LIMIT - attachedImageFiles.length
    if (remainingSlots <= 0) {
      setError(`Attach up to ${TALK_PASTED_IMAGE_LIMIT} pasted images per message.`)
      return
    }

    const filesToAttach = files.slice(0, remainingSlots)

    setImageAttachmentBusy(true)
    setError(null)

    const nextFiles: TalkComposerAttachedImage[] = []

    try {
      for (const file of filesToAttach) {
        const data = await file.arrayBuffer()
        const attachment = await window.marble.saveTalkAttachmentImage({
          data,
          name: file.name || undefined,
          mimeType: file.type,
        })
        const previewUrl = URL.createObjectURL(file)
        attachedImagePreviewUrlsRef.current.add(previewUrl)
        nextFiles.push({ ...attachment, previewUrl })
      }

      setAttachedImageFiles((current) =>
        [...current, ...nextFiles].slice(0, TALK_PASTED_IMAGE_LIMIT),
      )
      focusComposerInput()

      if (files.length > filesToAttach.length) {
        setError(`Attach up to ${TALK_PASTED_IMAGE_LIMIT} pasted images per message.`)
      }

      console.info('[talk-mode] attached pasted image files.', {
        pastedImageCount: files.length,
        acceptedImageCount: nextFiles.length,
        attachmentIds: nextFiles.map((file) => file.id),
      })
    } catch (pasteError) {
      for (const file of nextFiles) {
        revokeAttachedImagePreviewUrl(file.previewUrl)
      }

      setError(
        pasteError instanceof Error ? pasteError.message : 'Could not attach pasted image.',
      )
    } finally {
      setImageAttachmentBusy(false)
    }
  }

  function handleTalkInputPaste(event: ReactClipboardEvent<HTMLTextAreaElement>) {
    const imageFiles = extractPastedTalkImageFiles(event)
    if (imageFiles.length === 0) {
      return
    }

    event.preventDefault()
    void addTalkPastedImageFiles(imageFiles)
  }

  function handleToolWidgetToggleExpanded() {
    setActiveBoardWidgetId('tools')
    setToolWidgetExpanded(!toolWidgetExpanded)
  }

  function handleFilesWidgetToggleExpanded() {
    setActiveBoardWidgetId('files')
    setFilesWidgetExpanded(!filesWidgetExpanded)
  }

  function handleHoldingWidgetToggleExpanded() {
    setActiveBoardWidgetId('holding')
    setHoldingWidgetExpanded(!holdingWidgetExpanded)
  }

  function handleToolWidgetPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setActiveBoardWidgetId('tools')
    toolWidgetPointerInsideRef.current = true
    toolWidgetDraggingRef.current = true
    if (taskStageOpen) {
      setToolWidgetMovedDuringStage(true)
    }
    setToolWidgetOrderLockedIds((current) =>
      current ?? visibleToolGroups.map((group) => group.id),
    )
    const originPosition = displayedToolWidgetPosition
    setToolWidgetPosition(originPosition)

    setToolWidgetDragState({
      pointerId: event.pointerId,
      originX: originPosition.x,
      originY: originPosition.y,
      startClientX: event.clientX,
      startClientY: event.clientY,
    })
  }

  function handleFilesWidgetPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setActiveBoardWidgetId('files')
    if (taskStageOpen) {
      setFilesWidgetMovedDuringStage(true)
    }
    const originPosition = displayedFilesWidgetPosition
    setFilesWidgetPosition(originPosition)

    setFilesWidgetDragState({
      pointerId: event.pointerId,
      originX: originPosition.x,
      originY: originPosition.y,
      startClientX: event.clientX,
      startClientY: event.clientY,
    })
  }

  function handleHoldingWidgetPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setActiveBoardWidgetId('holding')
    if (taskStageOpen) {
      setHoldingWidgetMovedDuringStage(true)
    }
    const originPosition = displayedHoldingWidgetPosition
    setHoldingWidgetPosition(originPosition)

    setHoldingWidgetDragState({
      pointerId: event.pointerId,
      originX: originPosition.x,
      originY: originPosition.y,
      startClientX: event.clientX,
      startClientY: event.clientY,
    })
  }

  async function handleOpenHoldingIntention(
    intention: HallwayIntentionItem,
    options?: TalkHoldingOpenOptions,
  ) {
    if (holdingDiscussion.current?.intentionId === intention.id) {
      focusComposerInput()
      return
    }

    if (taskStarting) {
      return
    }

    if (holdingDiscussion.current) {
      completeHoldingDiscussion()
      hallway.dismissActionPanel()
    }

    setActiveBoardWidgetId('holding')
    setError(null)
    clearStageSelection()
    setSettingsPanelOpen(false)
    setTask(null)
    setTaskSource(null)
    setTaskDocument(null)
    setTaskDocumentLoading(false)
    setCompiledTaskPrompt('')
    const initialTaskContext = extendTalkTaskContext(
      intention.taskContext,
      options?.taskContext ??
        createTalkTaskContext({
          source: 'holding',
          turns: [],
          holdingIntentionId: intention.id,
        }),
    )
    const requestId = holdingDiscussion.begin({
      intentionId: intention.id,
      taskContext: initialTaskContext,
    })
    setTaskPromptMemoryContext(memoryContext)
    setFreshHoldingIntentionId(null)
    focusComposerInput()
    console.info('[talk-mode] Starting Holding discussion.', {
      intentionId: intention.id,
      source: options?.source ?? 'holding_widget',
    })

    try {
      const savedDiscussion = await window.marble.getHallwayDiscussionRunContext({
        intentionId: intention.id,
      })
      if (!holdingDiscussion.isCurrentRequest(requestId, intention.id)) {
        return
      }
      const savedReply = getLastHallwayDiscussionReply(savedDiscussion)
      if (
        savedDiscussion?.action &&
        savedReply &&
        intention.taskDraft
      ) {
        const restoredTaskContext = attachTalkTaskDiscussion(initialTaskContext, {
          discussionId: savedDiscussion.discussionId,
          intentionId: intention.id,
        })
        const restoredTask = buildTalkTaskDraft(
          intention.taskDraft,
          restoredTaskContext.images,
          restoredTaskContext,
        )

        if (
          !holdingDiscussion.applyResult(requestId, intention.id, {
            discussionId: savedDiscussion.discussionId,
            discussionTurnCount: savedDiscussion.turnCount,
            taskContext: restoredTaskContext,
            action: savedDiscussion.action,
            reply: savedReply,
          })
        ) {
          return
        }
        setTaskSource({
          kind: 'holding',
          intentionId: intention.id,
          discussionId: savedDiscussion.discussionId,
        })
        prepareDraftTaskPromptDocument(restoredTask)
        setTask(restoredTask)
        setTaskVersion((current) => current + 1)
        presentTalkReply({
          reply: savedReply,
          answerQuestion:
            savedDiscussion.action === 'ask_question'
              ? savedReply
              : null,
        })
        hallway.dismissActionPanel()
        console.info('[talk-mode] Restored saved Holding discussion.', {
          intentionId: intention.id,
          discussionId: savedDiscussion.discussionId,
          discussionTurnCount: savedDiscussion.turnCount,
          action: savedDiscussion.action,
        })
        return
      }

      const result = await hallway.prepareIntentionActionPanel(intention, {
        taskContext: options?.taskContext,
      })
      if (
        !result ||
        !holdingDiscussion.isCurrentRequest(requestId, intention.id)
      ) {
        return
      }
      const panel = result.panel

      const nextTask = mergeTalkTaskTools(
        buildTalkTaskDraft(
          panel.task,
          panel.taskContext.images,
          panel.taskContext,
        ),
        panel.taskContext.tools,
      )
      if (
        !holdingDiscussion.applyResult(requestId, intention.id, {
          discussionId: result.discussion.id,
          discussionTurnCount: result.discussion.turns.length,
          taskContext: result.taskContext,
          action: result.action,
          reply: result.reply,
        })
      ) {
        return
      }

      setTaskSource({
        kind: 'holding',
        intentionId: intention.id,
        discussionId: result.discussion.id,
      })
      setTask(nextTask)
      setTaskVersion((current) => current + 1)
      hallway.dismissActionPanel()
      console.info('[talk-mode] Holding discussion ready.', {
        intentionId: intention.id,
        source: options?.source ?? 'holding_widget',
        discussionId: result.discussion.id,
        action: result.action,
        draftHidden: result.action === 'ask_question',
      })
      if (result.action === 'show_draft') {
        revealHoldingDiscussionDraft(intention.id, 'questions_finished')
      }
    } catch (openError) {
      if (!holdingDiscussion.isCurrentRequest(requestId, intention.id)) {
        return
      }

      const message =
        openError instanceof Error
          ? openError.message
          : 'Marble could not start that discussion.'
      completeHoldingDiscussion()
      hallway.dismissActionPanel()
      setError(message)
    }
  }

  useLayoutEffect(() => {
    openHoldingIntentionRef.current = (intention, options) => {
      void handleOpenHoldingIntention(intention, options)
    }
  })

  function handleWorkspaceFileClick(
    file: WorkspaceEntry,
    event?: ReactMouseEvent<HTMLButtonElement>,
  ) {
    if (event?.metaKey) {
      handleToggleWorkspaceFileReference(file)
      return
    }
    setActiveBoardWidgetId('files')
    setSettingsPanelOpen(false)
    clearStageSelection()
    setTask(null)
    setTaskSource(null)
    clearDraftTaskPromptDocument()
    setOpenFilePath(file.relativePath)
  }

  function handleFilesWidgetFolderClick(
    folder: WorkspaceEntry,
    event?: ReactMouseEvent<HTMLButtonElement>,
  ) {
    if (event?.metaKey) {
      handleToggleWorkspaceFileReference(folder)
      return
    }

    setActiveBoardWidgetId('files')
    setFilesWidgetFolderPath(folder.relativePath)
    setFilesWidgetExpanded(true)
  }

  function handleFilesWidgetBackFolder() {
    setActiveBoardWidgetId('files')
    setFilesWidgetFolderPath((current) =>
      getTalkFilesWidgetParentFolderPath(current),
    )
  }

  function handleFilesWidgetAddFiles() {
    setActiveBoardWidgetId('files')
    onImportWorkspaceFiles(filesWidgetFolderPath)
  }

  function handleFilesWidgetShowInFolder() {
    setActiveBoardWidgetId('files')
    handleShowWorkspaceFileInFolder(filesWidgetFolderPath ?? '.')
  }

  async function handleFilesWidgetDropExternalFiles(paths: string[]) {
    if (filesWidgetImporting || !filesWidgetCanAddFiles || paths.length === 0) {
      return
    }

    const targetFolderPath = filesWidgetFolderPath
    setActiveBoardWidgetId('files')
    setFilesWidgetImporting(true)
    setError(null)
    console.info('[talk-mode] Importing dropped files through Files widget.', {
      fileCount: paths.length,
      targetFolderPath,
    })

    try {
      const importedEntries = await onDropExternalFiles(paths, targetFolderPath)
      if (importedEntries.length === 0) {
        setError('Marble could not add those files.')
        return
      }

      console.info('[talk-mode] Added dropped files through Files widget.', {
        fileCount: paths.length,
        importedEntryCount: importedEntries.length,
        targetFolderPath,
      })
    } catch (dropError) {
      setError(
        dropError instanceof Error
          ? dropError.message
          : 'Marble could not add those files.',
      )
    } finally {
      setFilesWidgetImporting(false)
    }
  }

  async function handleFilesWidgetCreateTextFile() {
    if (filesWidgetCreatingFile) {
      return
    }

    setActiveBoardWidgetId('files')
    setFilesWidgetCreatingFile(true)
    setError(null)

    try {
      const createdFile = await onCreateMarkdownFile(filesWidgetFolderPath)
      if (!createdFile) {
        return
      }

      handleWorkspaceFileClick(createdFile)
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : 'Marble could not create that text file.',
      )
    } finally {
      setFilesWidgetCreatingFile(false)
    }
  }

  function handleAmbientSuggestionClick(suggestion: TalkModeAmbientSuggestion) {
    const text = suggestion.text.trim()
    if (
      !text ||
      thinkingRef.current ||
      taskFollowUpSendingRef.current
    ) {
      return
    }

    const nextSelectedToolIds =
      suggestion.toolId && !selectedToolIds.includes(suggestion.toolId)
        ? [...selectedToolIds, suggestion.toolId]
        : selectedToolIds
    const selectedTools = getTalkSelectedToolsForIds(allGroups, nextSelectedToolIds)

    if (nextSelectedToolIds.length !== selectedToolIds.length) {
      setSelectedToolIds(nextSelectedToolIds)
    }

    void submitTalk(text, { selectedTools })
  }

  function handleBubbleClick(bubble: TasteBoardBubble) {
    removeBubble(bubble)
    presentTalkReply({ reply: bubble.text, answerQuestion: bubble.text })
    clearComposerInput()
    focusComposerInput()
  }

  function handleShowHoldingDiscussionDraft() {
    if (
      !holdingDiscussion.current ||
      !task ||
      holdingDiscussion.busy
    ) {
      return
    }

    revealHoldingDiscussionDraft(
      holdingDiscussion.current.intentionId,
      'user_requested',
    )
  }

  const handleStopHoldingDiscussion = useCallback(() => {
    const stoppedDiscussion = completeHoldingDiscussion()
    if (!stoppedDiscussion) {
      return
    }

    cancelTaskPreparation()
    hallway.dismissActionPanel()
    setTask(null)
    setTaskSource(null)
    clearDraftTaskPromptDocument()
    dismissCurrentReply()
    setReplyQuestion(null)
    clearComposerInput()
    setInputHasMultipleVisualRows(false)
    setError(null)
    focusComposerInput()
    console.info('[talk-mode] Holding discussion stopped.', {
      intentionId: stoppedDiscussion.intentionId,
    })
  }, [
    clearDraftTaskPromptDocument,
    completeHoldingDiscussion,
    cancelTaskPreparation,
    clearComposerInput,
    dismissCurrentReply,
    focusComposerInput,
    hallway,
  ])

  useLayoutEffect(() => {
    stopHoldingDiscussionRef.current = handleStopHoldingDiscussion
  }, [handleStopHoldingDiscussion])

  useEffect(() => {
    if (!holdingDiscussion.active) {
      return
    }

    function handleStopDiscussionKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.key !== 'Escape' ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isEditableElement(event.target)
      ) {
        return
      }

      event.preventDefault()
      handleStopHoldingDiscussion()
    }

    document.addEventListener('keydown', handleStopDiscussionKeyDown)
    return () => {
      document.removeEventListener('keydown', handleStopDiscussionKeyDown)
    }
  }, [handleStopHoldingDiscussion, holdingDiscussion.active])

  function handleDismissTask() {
    if (holdingDiscussion.active) {
      handleStopHoldingDiscussion()
      return
    }

    hallway.dismissActionPanel()
    cancelTaskPreparation()
    setTask(null)
    setTaskSource(null)
    clearDraftTaskPromptDocument()
    dismissCurrentReply()
  }

  async function startTalkTaskRun(
    startedTask: TalkTaskDraft,
    discussion?: TalkTaskRunDiscussionContext,
    isDirect = false,
    selectedTools: TalkModeSelectedTool[] = [],
  ) {
    dismissCurrentReply()
    const instructionSkills = getTalkTaskInstructionSkills(
      startedTask.requestedSkillNames,
      selectedInstructionSkills,
    )
    const threadRootId = await onRunTask(
      startedTask,
      discussion,
      isDirect,
      instructionSkills,
      selectedTools,
    )

    if (!threadRootId) {
      throw new Error('Marble could not start this task.')
    }

    const nowMs = Date.now()
    const nextPosition = getNextTalkTaskCardPosition(
      taskCardsRef.current.filter((card) => card.boardId === activeBoardId).length,
      boardRef.current,
      taskCardBottomReservePx,
    )
    const createdCard = await onCreateTaskCard({
      threadRootId,
      boardId: activeBoardId,
      label: startedTask.label,
      summary: startedTask.summary,
      prompt: startedTask.prompt,
      ...(startedTask.tools.length > 0
        ? { toolIds: startedTask.tools.map((tool) => tool.id) }
        : {}),
      x: nextPosition.x,
      y: nextPosition.y,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      displayAttachments: startedTask.displayAttachments?.map((attachment) => ({
        ...attachment,
      })),
    })
    setOpenFilePath(null)
    setFileViewerExpanded(false)
    setSettingsPanelOpen(false)
    setOpenCardId(createdCard.cardId)

    return createdCard
  }

  function openCustomWidgetTask(card: TalkTaskCard) {
    setFreshDoneCardIds((current) => {
      if (!current.has(card.cardId)) {
        return current
      }
      const next = new Set(current)
      next.delete(card.cardId)
      return next
    })
    stopHoldingDiscussionRef.current()
    cancelTaskPreparation()
    setTask(null)
    setTaskSource(null)
    clearDraftTaskPromptDocument()
    setOpenFilePath(null)
    setFileViewerExpanded(false)
    setShortcutsPanelOpen(false)
    setSettingsPanelOpen(false)
    setSaveTaskState({ status: 'idle', message: '' })
    setOpenCardId(card.cardId)
  }

  async function handleContinueCustomWidgetAsTask(
    promotion: CustomWidgetTaskPromotionInput,
    existingTaskCardId: string | null,
  ) {
    const existingCard = existingTaskCardId
      ? taskCardsRef.current.find((card) => card.cardId === existingTaskCardId)
      : null
    if (existingCard) {
      if (existingCard.boardId !== activeBoardId) {
        onSetActiveBoard(existingCard.boardId)
      }
      openCustomWidgetTask(existingCard)
      return existingCard.cardId
    }

    const nextPosition = getNextTalkTaskCardPosition(
      taskCardsRef.current.filter((card) => card.boardId === activeBoardId)
        .length,
      boardRef.current,
      taskCardBottomReservePx,
    )
    const createdCard = await onCreateCustomWidgetTask({
      promotion,
      x: nextPosition.x,
      y: nextPosition.y,
    })
    openCustomWidgetTask(createdCard)
    return createdCard.cardId
  }

  async function finishHoldingTaskConversion({
    intentionId,
    discussionId,
    card,
  }: {
    intentionId: string
    discussionId?: string | null
    card: TalkTaskCard
  }) {
    let removalFailed = false
    let discussionLinkFailed = false

    try {
      const removed = await hallway.removeIntention(intentionId)
      if (!removed) {
        throw new Error('The Holding intention was not found.')
      }
    } catch (removeError) {
      removalFailed = true
      console.warn('Unable to remove task-converted Holding intention.', {
        intentionId,
        taskCardId: card.cardId,
        threadRootId: card.threadRootId,
        message:
          removeError instanceof Error
            ? removeError.message
            : String(removeError),
      })
    }

    if (discussionId) {
      try {
        await window.marble.linkHallwayDiscussionTask({
          discussionId,
          intentionId,
          taskCardId: card.cardId,
          threadRootId: card.threadRootId,
        })
      } catch (linkError) {
        discussionLinkFailed = true
        console.warn('Unable to link Holding discussion to started task.', {
          discussionId,
          intentionId,
          taskCardId: card.cardId,
          threadRootId: card.threadRootId,
          message:
            linkError instanceof Error ? linkError.message : String(linkError),
        })
      }
    }

    if (removalFailed) {
      return 'The task started, but Marble could not remove its Holding item.'
    }
    if (discussionLinkFailed) {
      return 'The task started and left Holding, but Marble could not save its discussion link.'
    }
    return null
  }

  async function handleRunTaskClick() {
    if (
      !task ||
      taskStarting ||
      thinkingRef.current
    ) {
      return
    }
    if (!ensureAiReady()) return

    const holdingSource = taskSource?.kind === 'holding' ? taskSource : null
    setTaskStarting(true)
    setError(null)
    const promptForRun = compiledTaskPrompt.trim() || task.prompt

    try {
      const discussionId =
        task.taskContext?.holdingDiscussionId ?? holdingSource?.discussionId
      const savedDiscussionContext = discussionId
        ? await window.marble.getHallwayDiscussionRunContext({
            discussionId,
            intentionId: holdingSource?.intentionId,
          })
        : null
      const discussionContext = savedDiscussionContext
        ? {
            ...savedDiscussionContext,
            ...(holdingSource
              ? { intentionId: holdingSource.intentionId }
              : {}),
          }
        : undefined
      const taskContext = savedDiscussionContext && task.taskContext
        ? hydrateTalkTaskDiscussion(
            attachTalkTaskDiscussion(task.taskContext, {
              discussionId: savedDiscussionContext.discussionId,
              intentionId: holdingSource?.intentionId,
            }),
            savedDiscussionContext.turns,
          )
        : task.taskContext
      const startedTask = {
        ...task,
        prompt: promptForRun,
        requestedSkillNames: mergeTalkRequestedSkillNames(
          task.requestedSkillNames,
          selectedRequestedSkillNames,
        ),
        ...(taskContext ? { taskContext } : {}),
        displayAttachments: task.displayAttachments?.map((attachment) => ({
          ...attachment,
        })),
      }
      const createdCard = await startTalkTaskRun(
        startedTask,
        discussionContext,
      )
      handleStopHoldingDiscussion()
      const conversionError = holdingSource
        ? await finishHoldingTaskConversion({
            intentionId: holdingSource.intentionId,
            discussionId: discussionContext?.discussionId,
            card: createdCard,
          })
        : null
      setTask(null)
      setTaskSource(null)
      clearDraftTaskPromptDocument()
      setSelectedToolIds([])
      setSelectedInstructionSkills([])
      setSelectedChatIds([])
      if (conversionError) {
        setError(conversionError)
      }
    } catch (runError) {
      setError(
        runError instanceof Error ? runError.message : 'Marble could not start this task.',
      )
    } finally {
      setTaskStarting(false)
    }
  }

  async function handleRunHallwayActionPanel(
    actionPanel: ReadyHallwayActionPanel,
  ) {
    if (taskStarting) {
      return
    }
    if (!ensureAiReady()) return

    hallway.setActionPanelRunning()
    setTaskStarting(true)
    setError(null)

    try {
      const createdCard = await startTalkTaskRun(
        mergeTalkTaskTools(
          buildTalkTaskDraft(
            actionPanel.panel.task,
            actionPanel.panel.taskContext.images,
            actionPanel.panel.taskContext,
          ),
          actionPanel.panel.taskContext.tools,
        ),
      )

      const conversionError = await finishHoldingTaskConversion({
        intentionId: actionPanel.intention.id,
        discussionId: actionPanel.panel.taskContext.holdingDiscussionId,
        card: createdCard,
      })
      hallway.dismissActionPanel()
      setSelectedToolIds([])
      setSelectedChatIds([])
      if (conversionError) {
        setError(conversionError)
      }
    } catch (runError) {
      const message =
        runError instanceof Error
          ? runError.message
          : 'Marble could not start this task.'
      hallway.setActionPanelRunError(message)
      setError(message)
    } finally {
      setTaskStarting(false)
    }
  }

  async function handleRunHallwayMove(intention: HallwayIntentionItem) {
    if (taskStarting) {
      return
    }
    if (!ensureAiReady()) return

    try {
      const result = await hallway.prepareIntentionActionPanel(intention)
      if (!result) {
        return
      }
      const panel = result.panel

      await handleRunHallwayActionPanel({
        status: 'ready',
        intention,
        panel,
      })
    } catch (runError) {
      const message =
        runError instanceof Error
          ? runError.message
          : 'Marble could not start this move.'
      hallway.setActionPanelRunError(message)
      setError(message)
    }
  }

  async function handleRunSavedTask(task: SavedTask) {
    if (
      runningSavedTaskId ||
      taskStarting ||
      thinkingRef.current
    ) {
      return
    }

    if (!ensureAiReady()) return

    setRunningSavedTaskId(task.id)
    setError(null)

    try {
      clearStageSelection()
      setSettingsPanelOpen(false)
      setTask(null)
      setTaskSource(null)
      clearDraftTaskPromptDocument()
      await startTalkTaskRun({
        label: task.title,
        summary: task.description?.trim() || task.prompt,
        prompt: task.prompt,
        tools: [],
        attachedFiles: [],
      })
    } catch (runError) {
      setError(
        runError instanceof Error ? runError.message : 'Marble could not start this task.',
      )
    } finally {
      setRunningSavedTaskId(null)
    }
  }

  const handleSaveOpenTask = useCallback(async () => {
    const openCard = openCardId
      ? taskCardsRef.current.find((card) => card.cardId === openCardId) ?? null
      : null
    const openCardThread = openCard ? getCardThread(openCard) : null
    if (
      !openCard ||
      !openCardThread ||
      saveTaskState.status === 'creating'
    ) {
      return
    }

    const sourcePrompt = openCard.prompt.trim() || openCardThread.prompt.trim()
    if (!sourcePrompt) {
      setSaveTaskState({
        status: 'error',
        message: 'This task does not have a prompt to save.',
      })
      return
    }

    setSaveTaskState({
      status: 'creating',
      message: 'Creating shortcut...',
    })
    setError(null)

    try {
      const taskToSave = await onPrepareSavedTask({
        label: openCard.label,
        summary: openCard.summary,
        prompt: sourcePrompt,
        turns: getTalkSavedTaskSourceTurns(openCardThread),
      })
      const savedTask = await onSaveTask(taskToSave)
      setRevealSavedTaskId(savedTask.id)
      setSaveTaskState({
        status: 'saved',
        message: `Created "${savedTask.title}" shortcut.`,
      })
    } catch (saveError) {
      setSaveTaskState({
        status: 'error',
        message:
          saveError instanceof Error
            ? saveError.message
            : 'Marble could not create this shortcut.',
      })
    }
  }, [
    getCardThread,
    onPrepareSavedTask,
    onSaveTask,
    openCardId,
    saveTaskState.status,
  ])

  async function handleStopOpenCardRun() {
    if (!openCard || openCardStatus !== 'running' || taskStopBusy) {
      return
    }

    setTaskStopBusy(true)
    setError(null)

    try {
      const stopped = await onStopCardRun(openCard.threadRootId)
      if (!stopped) {
        setError('Marble could not stop this task.')
      }
    } catch (stopError) {
      setError(
        stopError instanceof Error
          ? stopError.message
          : 'Marble could not stop this task.',
      )
    } finally {
      setTaskStopBusy(false)
    }
  }

  const handleRemoveTaskCard = useCallback(
    (card: TalkTaskCard) => {
      const cardId = card.cardId
      removeTaskCardFromGroup(cardId)
      setTaskCards((current) => current.filter((card) => card.cardId !== cardId))
      onDeleteTaskCard(cardId)
      setFreshDoneCardIds((current) => {
        if (!current.has(cardId)) {
          return current
        }

        const next = new Set(current)
        next.delete(cardId)
        return next
      })
      setSelectedChatIds((current) => current.filter((id) => id !== cardId))
      if (openCardId === cardId) {
        clearStageSelection()
      }
      focusComposerInput()
    },
    [
      clearStageSelection,
      focusComposerInput,
      onDeleteTaskCard,
      openCardId,
      removeTaskCardFromGroup,
      setTaskCards,
    ],
  )

  function handleTaskCardClick(
    card: TalkTaskCard,
    event?: ReactMouseEvent<HTMLDivElement>,
  ) {
    if (didTaskCardDragRef.current) {
      didTaskCardDragRef.current = false
      return
    }

    if (event?.metaKey) {
      handleToggleSelectedChat(card)
      return
    }
    if (card.minimized && !taskStageOpen) {
      setTaskCards((current) =>
        current.map((entry) =>
          entry.cardId === card.cardId ? { ...entry, minimized: false } : entry,
        ),
      )
      onUpdateTaskCardLayout({
        cardId: card.cardId,
        x: card.x,
        y: card.y,
        minimized: false,
      })
      focusComposerInput()
      return
    }

    const openingCard = settingsPanelOpen || openCardId !== card.cardId

    setFreshDoneCardIds((current) => {
      if (!current.has(card.cardId)) {
        return current
      }
      const next = new Set(current)
      next.delete(card.cardId)
      return next
    })
    setOpenFilePath(null)
    setFileViewerExpanded(false)
    if (task) {
      if (openingCard) {
        console.info('[talk-mode] Task draft kept while task chat opened.', {
          cardId: card.cardId,
          draftLabel: task.label,
        })
      }
    } else {
      stopHoldingDiscussionRef.current()
      cancelTaskPreparation()
      setTaskSource(null)
    }
    setShortcutsPanelOpen(false)
    setSettingsPanelOpen(false)
    setOpenCardId((current) =>
      settingsPanelOpen || current !== card.cardId ? card.cardId : null,
    )
    focusComposerInput()
  }

  function handleTaskCardAttachmentClick(card: TalkTaskCard, path: string) {
    setFreshDoneCardIds((current) => {
      if (!current.has(card.cardId)) {
        return current
      }
      const next = new Set(current)
      next.delete(card.cardId)
      return next
    })
    if (task) {
      console.info('[talk-mode] Task draft kept while task file opened.', {
        cardId: card.cardId,
        draftLabel: task.label,
        path,
      })
    } else {
      stopHoldingDiscussionRef.current()
      cancelTaskPreparation()
      setTaskSource(null)
      clearDraftTaskPromptDocument()
    }
    setShortcutsPanelOpen(false)
    setSettingsPanelOpen(false)
    setOpenCardId(card.cardId)
    setFileViewerExpanded(false)
    setOpenFilePath(path)
  }

  function handleMinimizeTaskCard(card: TalkTaskCard) {
    setFreshDoneCardIds((current) => {
      if (!current.has(card.cardId)) {
        return current
      }
      const next = new Set(current)
      next.delete(card.cardId)
      return next
    })
    setOpenFilePath(null)
    setFileViewerExpanded(false)
    setOpenCardId((current) => (current === card.cardId ? null : current))
    focusComposerInput()
    setTaskCards((current) =>
      current.map((entry) =>
        entry.cardId === card.cardId ? { ...entry, minimized: true } : entry,
      ),
    )
    onUpdateTaskCardLayout({
      cardId: card.cardId,
      x: card.x,
      y: card.y,
      minimized: true,
    })
  }

  // A file opened from a card's output goes on the same stage, one level
  // deeper. Back returns to the task output. X returns to a preserved draft
  // when one exists, otherwise it clears the stage.
  const handleOpenFileOnStage = useCallback((path: string) => {
    if (!task) {
      stopHoldingDiscussionRef.current()
    }
    setShortcutsPanelOpen(false)
    setFileViewerExpanded(false)
    setOpenFilePath(path)
  }, [task])

  function handleDownloadWorkspaceFile(path: string) {
    void window.marble.downloadWorkspaceFile(path).catch((error) => {
      console.warn('Unable to download Talk task output file.', {
        path,
        message: error instanceof Error ? error.message : String(error),
      })
    })
  }

  function handleShowWorkspaceFileInFolder(path: string) {
    void window.marble
      .showWorkspacePathInFolder(path)
      .then(() => {
        console.info('[talk-mode] Revealed workspace path in file manager.', {
          path,
        })
      })
      .catch((error) => {
        console.warn('Unable to reveal Talk workspace path in file manager.', {
          path,
          message: error instanceof Error ? error.message : String(error),
        })
      })
  }

  function handleDeleteWorkspaceFileFromStage(path: string) {
    onDeleteWorkspaceFile(path, () => {
      handleCloseStage()
    })
  }

  async function handleRenameWorkspaceFileFromStage(path: string, nextName: string) {
    const nextPath = await onRenameWorkspaceFile(path, nextName)
    if (!nextPath) {
      return null
    }

    setOpenFilePath(nextPath)
    setAttachedFiles((current) =>
      current.map((file) =>
        file.relativePath === path
          ? {
              ...file,
              fileName: nextPath.split('/').filter(Boolean).at(-1) ?? nextName,
              relativePath: nextPath,
            }
          : file,
      ),
    )
    return nextPath
  }

  function handleCloseFileView() {
    setOpenFilePath(null)
    setFileViewerExpanded(false)
  }

  const restoreTaskDraft = useCallback((source: 'close' | 'draft_card') => {
    if (!task || !openCardId) {
      return false
    }

    const closedCardId = openCardId
    setOpenFilePath(null)
    setFileViewerExpanded(false)
    setOpenCardId(null)
    setSaveTaskState({ status: 'idle', message: '' })
    console.info('[talk-mode] Task draft restored after task chat closed.', {
      cardId: closedCardId,
      draftLabel: task.label,
      source,
    })
    focusComposerInput()
    return true
  }, [focusComposerInput, openCardId, task])

  const handleCloseStage = useCallback(() => {
    if (restoreTaskDraft('close')) {
      return
    }
    clearStageSelection()
    focusComposerInput()
  }, [clearStageSelection, focusComposerInput, restoreTaskDraft])

  function handleTaskCardPointerDown(
    event: ReactPointerEvent<HTMLDivElement>,
    card: TalkTaskCard,
    displayedPosition?: {
      x: number
      y: number
      staged: boolean
    },
  ) {
    if (event.metaKey) {
      return
    }

    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    didTaskCardDragRef.current = false
    const minimizedIndex = getMinimizedTalkTaskCardIndex(
      taskCardsRef.current.filter((entry) => entry.boardId === card.boardId),
      card.cardId,
    )
    const startedStaged = displayedPosition?.staged === true
    const startedMinimized =
      minimizedIndex >= 0 || startedStaged
    const sourceGroupId = getTalkTaskCardGroup(
      taskCardGroupsRef.current,
      card.cardId,
    )?.groupId ?? null
    const originX =
      displayedPosition?.x ??
      (startedMinimized ? TALK_TASK_CARD_MANAGER_LEFT_PX : card.x)
    const originY =
      displayedPosition?.y ??
      (startedMinimized
        ? getTalkTaskCardManagerTop(Math.max(0, minimizedIndex))
        : card.y)

    clearPendingTaskCardDragPreview()
    setTaskCardDragPreview({
      cardId: card.cardId,
      x: originX,
      y: originY,
      moved: false,
    })
    setTaskCardDragState({
      cardId: card.cardId,
      pointerId: event.pointerId,
      originX,
      originY,
      savedX: card.x,
      savedY: card.y,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startedMinimized,
      startedStaged,
      sourceGroupId,
    })
  }

  function handleTaskCardGroupPointerDown(
    event: ReactPointerEvent<HTMLDivElement>,
    group: TalkTaskCardGroup,
  ) {
    if (
      (event.target as HTMLElement).closest(
        'button, input, [data-talk-task-group-card="true"]',
      )
    ) {
      return
    }

    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const position = getBoundedTalkTaskGroupPosition(
      group,
      boardSize,
      taskCardBottomReservePx,
    )
    setTaskCardGroupDragState({
      groupId: group.groupId,
      pointerId: event.pointerId,
      originX: position.x,
      originY: position.y,
      startClientX: event.clientX,
      startClientY: event.clientY,
    })
    setTaskCardGroupDragPreview({
      groupId: group.groupId,
      x: position.x,
      y: position.y,
    })
  }

  const taskCardById = useMemo(
    () => new Map(taskCards.map((card) => [card.cardId, card])),
    [taskCards],
  )
  const workflowThreadById = useMemo(
    () => new Map(workflowThreads.map((thread) => [thread.id, thread])),
    [workflowThreads],
  )
  const taskCardThreadByCardId = useMemo(
    () =>
      new Map(
        taskCards.map((card) => [
          card.cardId,
          workflowThreadById.get(card.threadRootId) ?? null,
        ]),
      ),
    [taskCards, workflowThreadById],
  )
  const taskCardAttachmentsByCardId = useMemo(
    () =>
      new Map(
        taskCards.map((card) => [
          card.cardId,
          getTaskCardAttachments(taskCardThreadByCardId.get(card.cardId) ?? null),
        ]),
      ),
    [taskCards, taskCardThreadByCardId],
  )
  const openCard = openCardId ? taskCardById.get(openCardId) ?? null : null
  const handleRemoveOpenTaskCard = useCallback(() => {
    if (openCard) {
      handleRemoveTaskCard(openCard)
    }
  }, [handleRemoveTaskCard, openCard])
  const taskPresentationToolGroups = useMemo(
    () => mergeTalkCachedMcpToolGroups(allGroups, cachedMcpToolGroups),
    [allGroups, cachedMcpToolGroups],
  )
  const openCardTools = useMemo(
    () =>
      getTalkToolGroupsForIds(
        taskPresentationToolGroups,
        openCard?.toolIds ?? [],
      ),
    [openCard?.toolIds, taskPresentationToolGroups],
  )
  const taskCardToolsByCardId = useMemo(
    () =>
      new Map(
        taskCards.map((card) => [
          card.cardId,
          getTalkToolGroupsForIds(
            taskPresentationToolGroups,
            card.toolIds ?? [],
          ),
        ]),
      ),
    [taskCards, taskPresentationToolGroups],
  )
  const openCardThread = openCard
    ? taskCardThreadByCardId.get(openCard.cardId) ?? null
    : null
  const openCardStatus = openCard ? getCardStatus(openCard) : null
  const openCardSuggestionSignature = openCard
    ? getTaskThreadSuggestionSignature(
        openCardThread,
        openCardStatus ?? 'running',
      )
    : ''
  const holdingIntentions = hallway.intentions
  const focusedHoldingIntention = holdingDiscussion.current
    ? holdingIntentions.find(
        (intention) => intention.id === holdingDiscussion.current?.intentionId,
      ) ?? null
    : null
  const holdingDiscussionActive = holdingDiscussion.active
  const visibleTask =
    !holdingDiscussionActive || holdingDiscussion.draftVisible ? task : null
  const visibleTaskTools = useMemo(
    () =>
      getTalkToolGroupsForIds(
        allGroups,
        visibleTask?.tools.map((tool) => tool.id) ?? [],
      ),
    [allGroups, visibleTask?.tools],
  )
  const visibleTaskInstructionSkills = getTalkTaskInstructionSkills(
    visibleTask?.requestedSkillNames,
    selectedInstructionSkills,
  )
  const composerInstructionSkills = task ? [] : selectedInstructionSkills
  const hallwayActive = TALK_WORKSPACE_TOGGLE_ENABLED && talkSurface === 'hallway'
  const homeInteractive = !hallwayActive
  const surfaceTransition =
    `opacity ${TALK_SURFACE_FADE_MS}ms ease, ` +
    `transform ${TALK_SURFACE_MOTION_MS}ms ${TALK_SURFACE_EASING}`
  const homeCenterSurfaceStyle: CSSProperties = {
    opacity: hallwayActive ? 0 : 1,
    transform: hallwayActive
      ? 'translate3d(-34px, 0, 0) scale(0.99)'
      : `translate3d(${boardTransitionOffsetPx}px, 0, 0) scale(1)`,
    transition: surfaceTransition,
    willChange: 'opacity, transform',
    pointerEvents: homeInteractive ? undefined : 'none',
  }
  const homeWidgetSurfaceStyle: CSSProperties = {
    opacity: hallwayActive ? 0 : 1,
    transform: hallwayActive
      ? 'translate3d(42px, 0, 0) scale(0.99)'
      : `translate3d(${boardTransitionOffsetPx}px, 0, 0) scale(1)`,
    transition: surfaceTransition,
    willChange: 'opacity, transform',
  }
  const homeTopSurfaceStyle: CSSProperties = {
    opacity: hallwayActive ? 0 : 1,
    transform: hallwayActive ? 'translate3d(0, -18px, 0)' : 'translate3d(0, 0, 0)',
    transition: surfaceTransition,
    willChange: 'opacity, transform',
    pointerEvents: homeInteractive ? undefined : 'none',
  }
  const hallwaySurfaceStyle: CSSProperties = {
    opacity: hallwayActive ? 1 : 0,
    transform: hallwayActive
      ? 'translate3d(0, 0, 0) scale(1)'
      : 'translate3d(0, -26px, 0) scale(0.99)',
    transition: surfaceTransition,
    transitionDelay: hallwayActive ? '70ms' : '0ms',
    willChange: 'opacity, transform',
    pointerEvents: hallwayActive ? 'auto' : 'none',
  }
  const fileOnStage = hallwayActive ? null : openFilePath
  const taskPanelStageOpen = Boolean(
    !hallwayActive &&
      !settingsPanelOpen &&
      (fileOnStage || openCard || visibleTask || taskPreparingDraft),
  )
  const shortcutsStageOpen = Boolean(
    !hallwayActive && !settingsPanelOpen && shortcutsPanelOpen,
  )
  const taskStageOpen = taskPanelStageOpen || shortcutsStageOpen
  const orderedBoards = [...boards].sort(
    (first, second) => first.sortIndex - second.sortIndex,
  )
  const activeBoardIndex = Math.max(
    0,
    orderedBoards.findIndex((board) => board.boardId === activeBoardId),
  )
  const boardTransferDestinationIndex = boardTransferNotice
    ? orderedBoards.findIndex(
        (board) => board.boardId === boardTransferNotice.destinationBoardId,
      )
    : -1
  const boardNavigationEnabled = Boolean(
    homeInteractive &&
      !taskStageOpen &&
      !settingsPanelOpen &&
      !customWidgetEditorOpen &&
      !integrationPickerOpen &&
      !taskCardDragState &&
      !taskCardGroupDragState &&
      !toolWidgetDragState &&
      !filesWidgetDragState &&
      !holdingWidgetDragState,
  )

  function animateBoardEntry(direction: -1 | 1) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }
    if (boardTransitionFrameRef.current !== null) {
      window.cancelAnimationFrame(boardTransitionFrameRef.current)
    }
    setBoardTransitionOffsetPx(direction * 28)
    boardTransitionFrameRef.current = window.requestAnimationFrame(() => {
      boardTransitionFrameRef.current = null
      setBoardTransitionOffsetPx(0)
    })
  }

  function selectBoard(boardId: string) {
    if (!boardNavigationEnabled || boardId === activeBoardId) {
      return
    }
    const nextIndex = orderedBoards.findIndex((board) => board.boardId === boardId)
    if (nextIndex < 0) {
      return
    }
    animateBoardEntry(nextIndex > activeBoardIndex ? 1 : -1)
    onSetActiveBoard(boardId)
  }

  async function createBoard() {
    if (!boardNavigationEnabled || boardCreateBusy) {
      return
    }
    setBoardCreateBusy(true)
    setError(null)
    try {
      await onCreateBoard()
      animateBoardEntry(1)
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : 'Marble could not create another board.',
      )
    } finally {
      setBoardCreateBusy(false)
    }
  }
  // The staged and minimized columns have different card counts and spacing,
  // so neither should inherit the other column's scroll position.
  useLayoutEffect(() => {
    setStageStackScrollOffset(0, {
      force: true,
      immediate: true,
    })
  }, [setStageStackScrollOffset, taskStageOpen])
  useEffect(() => {
    if (taskStageOpen === taskStageOpenRef.current) {
      return
    }

    taskStageOpenRef.current = taskStageOpen
    setToolWidgetMovedDuringStage(false)
    setFilesWidgetMovedDuringStage(false)
    setHoldingWidgetMovedDuringStage(false)
  }, [taskStageOpen])
  const draftTaskStageOpen = Boolean(
    taskPanelStageOpen &&
      (visibleTask || taskPreparingDraft) &&
      !fileOnStage &&
      !openCard,
  )
  const stagePanelBaseWidth = fileOnStage
    ? TALK_FILE_PANEL_WIDTH_PX
    : TALK_TASK_PANEL_WIDTH_PX
  const stagePanelWidth = getTalkStagePanelWidth(
    stagePanelBaseWidth,
    boardSize.width,
  )
  const boardRightOffset = settingsPanelOpen ? TALK_SETTINGS_PANEL_WIDTH_PX : 0
  const holdingDraftPreparing = Boolean(
    taskPreparingDraft &&
      !taskPreparingDraft.error,
  )
  const replyThinking =
    thinking || holdingDraftPreparing || holdingDiscussion.busy
  const composerBusy =
    replyThinking || taskFollowUpSending || taskStopBusy || taskStarting
  const toolShortcutsEnabled = Boolean(
    homeInteractive &&
      !composerBusy &&
      !settingsPanelOpen &&
      !toolInventoryMounted &&
      !toolWidgetDragState &&
      pinnedToolGroups.length > 0,
  )
  const showToolShortcutHints = useEffectEvent(() => {
    toolShortcutModifierHeldRef.current = true
    setToolShortcutHintsVisible(true)
    setToolWidgetOrderLockedIds((current) =>
      current ?? visibleToolGroups.map((group) => group.id),
    )
  })
  const releaseToolShortcuts = useEffectEvent(() => {
    if (!toolShortcutModifierHeldRef.current) {
      return
    }

    toolShortcutModifierHeldRef.current = false
    setToolShortcutHintsVisible(false)
    releaseToolWidgetOrderLockIfIdle()
  })
  const handleToolShortcutKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const focusedOutsideComposer =
      isEditableElement(event.target) && event.target !== inputRef.current
    const shortcutModifierActive = isTalkToolShortcutModifierActive(event)

    if (event.key === 'Meta') {
      if (
        event.defaultPrevented ||
        event.repeat ||
        !shortcutModifierActive ||
        focusedOutsideComposer ||
        !toolShortcutsEnabled
      ) {
        releaseToolShortcuts()
        return
      }

      showToolShortcutHints()
      return
    }

    if (
      event.defaultPrevented ||
      !shortcutModifierActive ||
      focusedOutsideComposer ||
      !toolShortcutsEnabled
    ) {
      releaseToolShortcuts()
      return
    }

    const shortcutIndex = getTalkToolShortcutIndex(event.code)
    const tool =
      shortcutIndex === null ? null : pinnedToolGroups[shortcutIndex] ?? null
    if (!tool || cachedPinnedToolIdSet.has(tool.id)) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    if (event.repeat) {
      return
    }

    if (!toolShortcutModifierHeldRef.current) {
      showToolShortcutHints()
    }

    applyTalkToolShortcut(tool)
  })
  const handleToolShortcutKeyUp = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Meta') {
      releaseToolShortcuts()
      return
    }

    const focusedOutsideComposer =
      isEditableElement(event.target) && event.target !== inputRef.current
    if (
      !event.defaultPrevented &&
      isTalkToolShortcutModifierActive(event) &&
      !focusedOutsideComposer &&
      toolShortcutsEnabled
    ) {
      showToolShortcutHints()
      return
    }

    releaseToolShortcuts()
  })
  useEffect(() => {
    document.addEventListener('keydown', handleToolShortcutKeyDown)
    document.addEventListener('keyup', handleToolShortcutKeyUp)
    window.addEventListener('blur', releaseToolShortcuts)

    return () => {
      document.removeEventListener('keydown', handleToolShortcutKeyDown)
      document.removeEventListener('keyup', handleToolShortcutKeyUp)
      window.removeEventListener('blur', releaseToolShortcuts)
      toolShortcutModifierHeldRef.current = false
    }
  }, [])
  useEffect(() => {
    function handleToolInventoryShortcut(event: KeyboardEvent) {
      if (talkRootRef.current?.closest('[inert]')) return
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.key !== 'Tab' ||
        event.shiftKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return
      }

      if (toolInventoryMounted) {
        event.preventDefault()
        event.stopPropagation()
        closeToolInventory()
        return
      }

      if (
        !homeInteractive ||
        settingsPanelOpen ||
        integrationPickerOpen
      ) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      openToolInventory()
    }

    document.addEventListener('keydown', handleToolInventoryShortcut, true)
    return () => {
      document.removeEventListener('keydown', handleToolInventoryShortcut, true)
    }
  }, [
    closeToolInventory,
    homeInteractive,
    integrationPickerOpen,
    openToolInventory,
    settingsPanelOpen,
    toolInventoryMounted,
  ])
  const taskComposerActive = Boolean(!hallwayActive && !settingsPanelOpen && openCard)
  const taskStopVisible = taskComposerActive && openCardStatus === 'running'
  const showTalkSurfaceTabs = TALK_WORKSPACE_TOGGLE_ENABLED && !settingsPanelOpen
  const showTalkBoardNavigation = Boolean(
    !hallwayActive &&
      !settingsPanelOpen &&
      !taskStageOpen &&
      !customWidgetEditorOpen &&
      !integrationPickerOpen,
  )
  const showTalkRightRail = Boolean(
    !hallwayActive &&
      !customWidgetEditorOpen &&
      !settingsPanelOpen &&
      !shortcutsStageOpen &&
      !fileOnStage &&
      !openCard &&
      !visibleTask &&
      !taskPreparingDraft,
  )
  const showTalkPaletteControl = Boolean(
    TALK_PALETTE_EASTER_EGG_ENABLED &&
      !hallwayActive &&
      !settingsPanelOpen &&
      !shortcutsStageOpen,
  )
  const showHoldingWidget = Boolean(
    talkShowHoldingWidget &&
    !openCard &&
    (!task || (holdingDiscussionActive && !holdingDiscussion.draftVisible)) &&
    !taskPreparingDraft,
  )
  const showComposerModeControl = Boolean(
    !hallwayActive &&
      !settingsPanelOpen &&
      !taskComposerActive &&
      !holdingDiscussionActive &&
      !visibleTask &&
      !taskPreparingDraft,
  )
  const goComposerActive = Boolean(
    composerMode === 'go' && showComposerModeControl,
  )
  const composerPlaceholder = taskComposerActive
    ? 'Write a message...'
    : hallwayActive
      ? 'drop a thought for later...'
      : focusedHoldingIntention
        ? `answer about ${focusedHoldingIntention.title}...`
        : goComposerActive
          ? 'What should Marble do?'
          : replyQuestion
            ? 'type your answer...'
            : "What's on your mind?"
  const composerBorderClassName = taskComposerActive
    ? 'border-transparent'
    : 'border-[color:var(--talk-input-border)]'
  const composerBackgroundClassName = taskComposerActive
    ? 'bg-[color:var(--talk-task-composer-background)]'
    : 'bg-[color:var(--talk-input-background)]'
  const composerPlaceholderClassName = taskComposerActive
    ? 'placeholder:text-[color:var(--talk-task-composer-text-muted)]'
    : 'placeholder:text-[color:var(--talk-foreground-text-subtle)]'
  const displayedTaskCardLeftLimit =
    taskStageOpen && boardSize.width > 0
      ? getTalkTaskCardStageLeftLimit(boardSize.width, stagePanelWidth)
      : null
  const activeTaskCards = taskCards.filter(
    (card) => card.boardId === activeBoardId,
  )
  const activeTaskCardGroups = taskCardGroups.filter(
    (group) => group.boardId === activeBoardId,
  )
  const boardsWithFreshTasks = new Set(
    taskCards
      .filter((card) => freshDoneCardIds.has(card.cardId))
      .map((card) => card.boardId),
  )
  const groupedTaskCardIds = new Set(
    activeTaskCardGroups.flatMap((group) => group.cardIds),
  )
  const displayedTaskCards =
    hallwayActive
      ? []
      : taskStageOpen
      ? orderTalkTaskCardsForStageStack(
          activeTaskCards.filter((card) => card.cardId !== openCard?.cardId),
          getCardStatus,
        )
      : activeTaskCards.filter(
          (card) =>
            !groupedTaskCardIds.has(card.cardId) ||
            (taskCardDragPreview?.cardId === card.cardId &&
              taskCardDragPreview.moved),
        )
  const draftTaskCardInStage = Boolean(
    taskStageOpen && openCard && visibleTask,
  )
  // Staged cards and minimized Home cards both stack down the left lane. Once
  // the active column runs past the board, wheel and scrollbar input move that
  // column instead of leaving its lower cards unreachable.
  const stageStackCardCount = taskStageOpen
    ? displayedTaskCards.length + (draftTaskCardInStage ? 1 : 0)
    : displayedTaskCards.filter((card) => card.minimized).length
  const stageStackTop = taskStageOpen
    ? TALK_TASK_STAGE_STACK_TOP_PX
    : TALK_TASK_CARD_MANAGER_TOP_PX
  const stageStackGap = taskStageOpen
    ? TALK_TASK_STAGE_STACK_GAP_PX
    : TALK_TASK_CARD_MANAGER_GAP_PX
  // The centered Home composer does not overlap the left card lane, so tags
  // must not shrink this column or move its bottom fade upward.
  const stageStackBottomReserve = taskStageOpen
    ? TALK_TASK_STAGE_STACK_BOTTOM_RESERVE_PX
    : TALK_TASK_CARD_BOTTOM_LIMIT_PX
  const stageStackContentHeight =
    stageStackCardCount > 0
      ? (stageStackCardCount - 1) * stageStackGap +
        TALK_TASK_CARD_HEIGHT_PX
      : 0
  const stageStackViewportHeight = Math.max(
    0,
    boardSize.height - stageStackTop - stageStackBottomReserve,
  )
  const stageStackMaxScroll =
    boardSize.height > 0
      ? Math.max(0, stageStackContentHeight - stageStackViewportHeight)
      : 0
  // Render off the clamped offset so a shrinking stack never leaves the column
  // scrolled into empty space before the next wheel/drag re-clamps state.
  const stageStackScrollOffset = clamp(
    stageStackScrollYRef.current,
    0,
    stageStackMaxScroll,
  )
  stageStackScrollYRef.current = stageStackScrollOffset
  const stageStackScrollbarThumbHeight =
    stageStackContentHeight > 0
      ? Math.min(
          stageStackViewportHeight,
          Math.max(
            TALK_TASK_STAGE_SCROLLBAR_MIN_THUMB_PX,
            stageStackViewportHeight *
              (stageStackViewportHeight / stageStackContentHeight),
          ),
        )
      : 0
  const stageStackScrollbarThumbTravel = Math.max(
    0,
    stageStackViewportHeight - stageStackScrollbarThumbHeight,
  )
  const stageStackScrollbarThumbTop =
    stageStackMaxScroll > 0
      ? (stageStackScrollOffset / stageStackMaxScroll) *
        stageStackScrollbarThumbTravel
      : 0
  stageStackScrollMetricsRef.current = {
    maxScroll: stageStackMaxScroll,
    thumbTravel: stageStackScrollbarThumbTravel,
  }
  const stageStackScrollbarLeft = taskStageOpen
    ? displayedTaskCardLeftLimit !== null
      ? displayedTaskCardLeftLimit +
        TALK_TASK_CARD_WIDTH_PX * TALK_TASK_STAGE_CARD_VISUAL_RIGHT_FRACTION +
        TALK_TASK_STAGE_SCROLLBAR_GAP_PX
      : 0
    : TALK_TASK_CARD_MANAGER_LEFT_PX +
      TALK_TASK_CARD_WIDTH_PX *
        TALK_TASK_MINIMIZED_CARD_VISUAL_RIGHT_FRACTION +
      TALK_TASK_STAGE_SCROLLBAR_GAP_PX
  const stageStackScrollbarVisible =
    stageStackMaxScroll > 0 &&
    (!taskStageOpen || displayedTaskCardLeftLimit !== null)
  const stageStackWheelLaneWidth = taskStageOpen
    ? TALK_TASK_STAGE_LEFT_LANE_WIDTH_PX
    : stageStackScrollbarLeft + TALK_TASK_STAGE_SCROLLBAR_WIDTH_PX + 24
  const stageStackFadeOpaqueTop = taskStageOpen
    ? TALK_TASK_STAGE_STACK_TOP_PX - 4
    : TALK_TASK_CARD_TOP_LIMIT_PX
  const stageStackFadeTransparentTop = stageStackFadeOpaqueTop - 40
  // Fade the column at the top and bottom so scrolled cards dissolve before
  // the workspace header and composer instead of overlapping either one.
  const stageStackMaskImage =
    stageStackMaxScroll > 0
      ? `linear-gradient(to bottom, transparent 0px, transparent ${stageStackFadeTransparentTop}px, #000 ${stageStackFadeOpaqueTop}px, #000 calc(100% - ${stageStackBottomReserve}px), transparent calc(100% - ${
          stageStackBottomReserve - 80
        }px))`
      : undefined

  // Mark a scroll gesture as active and schedule it to end after a short idle.
  // This drives both the overlay scrollbar's visibility and the dropping of the
  // cards' top transition; the idle window is long enough to bridge the gaps
  // between discrete wheel notches so the bar does not flicker mid-scroll.
  function markStageStackScrolling() {
    if (!stageStackScrollingRef.current) {
      stageStackScrollingRef.current = true
      setStageStackScrolling(true)
    }
    if (stageStackScrollIdleRef.current) {
      clearTimeout(stageStackScrollIdleRef.current)
    }
    stageStackScrollIdleRef.current = setTimeout(() => {
      stageStackScrollingRef.current = false
      setStageStackScrolling(false)
    }, 600)
  }

  function handleStageStackWheel(event: ReactWheelEvent<HTMLDivElement>) {
    if (stageStackScrollMetricsRef.current.maxScroll <= 0) {
      return
    }
    const board = boardRef.current
    if (!board) {
      return
    }
    // Only hijack the wheel over the active left card lane. The stage panel,
    // right-side widgets, and composer keep their own input.
    const xInBoard = event.clientX - board.getBoundingClientRect().left
    if (xInBoard > stageStackWheelLaneWidth) {
      return
    }
    event.preventDefault()
    markStageStackScrolling()
    setStageStackScrollOffset(stageStackScrollYRef.current + event.deltaY)
  }

  function handleTalkBoardWheel(event: ReactWheelEvent<HTMLDivElement>) {
    const target = event.target instanceof Element ? event.target : null
    const interactionTarget = target?.closest(
      'button, a, input, textarea, select, [role="button"], [data-talk-task-card-group="true"], [data-talk-board-widget="true"]',
    )
    const horizontalDelta =
      event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? event.deltaX * 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? event.deltaX * Math.max(1, boardSize.width)
          : event.deltaX
    const verticalDelta =
      event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? event.deltaY * 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? event.deltaY * Math.max(1, boardSize.height)
          : event.deltaY
    const horizontalGesture =
      Math.abs(horizontalDelta) > Math.abs(verticalDelta) * 1.15

    if (
      !horizontalGesture ||
      !boardNavigationEnabled ||
      orderedBoards.length < 2 ||
      isEditableElement(event.target) ||
      interactionTarget ||
      target?.closest('[data-talk-board-swipe-ignore="true"]')
    ) {
      handleStageStackWheel(event)
      return
    }

    event.preventDefault()
    if (boardSwipeIdleRef.current !== null) {
      window.clearTimeout(boardSwipeIdleRef.current)
    }
    boardSwipeIdleRef.current = window.setTimeout(() => {
      boardSwipeIdleRef.current = null
      boardSwipeStateRef.current = createTalkBoardSwipeState()
    }, TALK_BOARD_SWIPE_IDLE_MS)

    const swipe = advanceTalkBoardSwipe(
      boardSwipeStateRef.current,
      horizontalDelta,
      TALK_BOARD_SWIPE_COMMIT_PX,
    )
    boardSwipeStateRef.current = swipe.state
    if (swipe.direction === null) {
      return
    }

    const nextBoard = orderedBoards[activeBoardIndex + swipe.direction]
    if (nextBoard) {
      selectBoard(nextBoard.boardId)
    }
  }

  function handleStageScrollbarPointerDown(
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    stageStackThumbDragRef.current = {
      startClientY: event.clientY,
      startScroll: stageStackScrollYRef.current,
    }
    markStageStackScrolling()
  }

  function handleStageScrollbarPointerMove(
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    const drag = stageStackThumbDragRef.current
    if (!drag) {
      return
    }
    const { maxScroll, thumbTravel } = stageStackScrollMetricsRef.current
    if (thumbTravel <= 0) {
      return
    }
    event.preventDefault()
    markStageStackScrolling()
    const scrollPerPx = maxScroll / thumbTravel
    setStageStackScrollOffset(
      drag.startScroll + (event.clientY - drag.startClientY) * scrollPerPx,
    )
  }

  function handleStageScrollbarPointerUp(
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    if (!stageStackThumbDragRef.current) {
      return
    }
    stageStackThumbDragRef.current = null
    event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const displayedToolWidgetPosition =
    taskStageOpen &&
    !toolWidgetDragState &&
    !toolWidgetMovedDuringStage &&
    boardSize.width > 0
      ? {
          x: getTalkWidgetLaneX(
            boardSize.width,
            TALK_TOOL_WIDGET_WIDTH_PX,
            TALK_TOOL_WIDGET_INSET_PX,
          ),
          y: TALK_TOOL_WIDGET_INITIAL_TOP_PX,
        }
      : toolWidgetPosition
  const displayedFilesWidgetPosition =
    taskStageOpen &&
    !filesWidgetDragState &&
    !filesWidgetMovedDuringStage &&
    boardSize.width > 0
      ? {
          x: getTalkWidgetLaneX(
            boardSize.width,
            TALK_FILES_WIDGET_WIDTH_PX,
            TALK_FILES_WIDGET_INSET_PX,
          ),
          y: TALK_FILES_WIDGET_INITIAL_TOP_PX,
        }
      : filesWidgetPosition
  const displayedHoldingWidgetPosition =
    taskStageOpen &&
    !holdingWidgetDragState &&
    !holdingWidgetMovedDuringStage &&
    boardSize.width > 0
      ? {
          x: getTalkWidgetLaneX(
            boardSize.width,
            TALK_HOLDING_WIDGET_WIDTH_PX,
            TALK_HOLDING_WIDGET_INSET_PX,
          ),
          y: TALK_HOLDING_WIDGET_INITIAL_TOP_PX,
        }
      : holdingWidgetPosition

  useLayoutEffect(() => {
    setStageStackScrollOffset(stageStackScrollYRef.current, {
      force: true,
      immediate: true,
    })
  }, [
    setStageStackScrollOffset,
    stageStackMaxScroll,
    stageStackScrollbarThumbHeight,
    stageStackViewportHeight,
  ])

  useEffect(() => {
    if (
      !aiReady ||
      !taskComposerActive ||
      openCardStatus !== 'completed' ||
      !openCard ||
      !openCardThread ||
      !openCardSuggestionSignature
    ) {
      return
    }

    const suggestionSignature = `${openCard.cardId}:${openCardSuggestionSignature}`
    if (taskSuggestionSignatureRef.current === suggestionSignature) {
      return
    }

    taskSuggestionSignatureRef.current = suggestionSignature
    setAmbientSuggestions([])

    void (async () => {
      const activeCards = await buildTalkActiveCardContexts(
        taskCardsRef.current,
        workflowThreadsRef.current,
      )

      await requestAmbientUiUpdate({
        message: `The task "${openCard.label}" just completed. Suggest concise follow-up messages the user could send to this task.`,
        marbleReply: getLatestAssistantText(openCardThread),
        history: historyRef.current,
        currentTask: null,
        activeCards,
        selectedTools: selectedTalkToolPayload,
        showSuggestionLoading: true,
        updateSuggestions: true,
      })
    })()
  }, [
    aiReady,
    openCard,
    openCardSuggestionSignature,
    openCardStatus,
    openCardThread,
    requestAmbientUiUpdate,
    selectedTalkToolPayload,
    taskComposerActive,
  ])

  const activePersistenceError = hallwayActive
    ? hallway.persistenceError || persistenceError
    : persistenceError
  const hasComposerTagRow = Boolean(
    !hallwayActive &&
      (selectedTalkTools.length > 0 ||
        composerInstructionSkills.length > 0 ||
        selectedTalkChats.length > 0 ||
        attachedFiles.length > 0 ||
        attachedImageFiles.length > 0 ||
        imageAttachmentBusy),
  )
  const hasComposerDetails = Boolean(
    !hallwayActive &&
      (holdingDiscussionActive ||
        inputHasMultipleVisualRows ||
        hasComposerTagRow),
  )
  const baseStageBottomOffsetPx = getTalkTaskStageBottomOffset({
    composerBottomOffsetPx: TALK_COMPOSER_BOTTOM_OFFSET_PX,
    composerStackHeightPx,
    composerGapPx: TALK_TASK_STAGE_COMPOSER_GAP_PX,
  })
  const replyCaptionBottomOffsetPx = Math.max(
    TALK_REPLY_CAPTION_DEFAULT_BOTTOM_OFFSET_PX,
    TALK_COMPOSER_BOTTOM_OFFSET_PX +
      composerStackHeightPx +
      TALK_REPLY_CAPTION_COMPOSER_GAP_PX,
  )
  const rightRailWidgetBottomPx = Math.max(
    displayedToolWidgetPosition.y +
      getTalkToolWidgetHeight(
        pinnedToolGroups.length,
        displayedToolWidgetExpanded,
      ),
    workspaceRoot
      ? displayedFilesWidgetPosition.y +
        getTalkFilesWidgetHeight(
          visibleWorkspaceFiles.length,
          filesWidgetExpanded,
          filesWidgetCanAddFiles,
        )
      : 0,
  )
  const replyCaptionText =
    holdingDiscussion.pendingQuestion ?? latestReply
  const draftReplyCaptionThinking = Boolean(
    replyThinking ||
      (replyCaptionText && replyVisible && taskDocumentLoading),
  )
  const draftReplyCaptionReady = Boolean(
    draftReplyCaptionThinking || (replyCaptionText && replyVisible),
  )
  const draftReplyCaptionBelowMaxWidthPx = Math.min(640, stagePanelWidth)
  const draftReplyCaptionViewportMaxHeightPx =
    draftTaskStageOpen && boardSize.height > 0
      ? Math.max(
          TALK_DRAFT_REPLY_CAPTION_MIN_HEIGHT_PX,
          Math.ceil(
            boardSize.height * TALK_DRAFT_REPLY_CAPTION_MAX_VIEWPORT_RATIO,
          ),
        )
      : null
  const currentDraftReplyCaptionBelowMeasurement =
    draftReplyCaptionBelowMeasurement?.captionText === replyCaptionText &&
    draftReplyCaptionBelowMeasurement.loading === draftReplyCaptionThinking &&
    draftReplyCaptionBelowMeasurement.maxHeightPx ===
      draftReplyCaptionViewportMaxHeightPx &&
    draftReplyCaptionBelowMeasurement.maxWidthPx ===
      draftReplyCaptionBelowMaxWidthPx &&
    draftReplyCaptionBelowMeasurement.replySeq === replySeq
      ? draftReplyCaptionBelowMeasurement
      : null
  // Placement is based only on the caption's height in the below-stage layout.
  // When its inputs change, render that layout once before paint to measure it.
  // A side-layout height never feeds back into this decision.
  const draftReplyCaptionNeedsBelowMeasurement = Boolean(
    draftTaskStageOpen &&
      draftReplyCaptionReady &&
      !currentDraftReplyCaptionBelowMeasurement,
  )
  const draftReplyCaptionLayoutHeightPx =
    currentDraftReplyCaptionBelowMeasurement?.heightPx ??
    (draftReplyCaptionThinking ? 48 : TALK_DRAFT_REPLY_CAPTION_MIN_HEIGHT_PX)
  const draftTaskStageHeightWithCaptionBelowPx =
    boardSize.height -
    TALK_TASK_STAGE_TOP_OFFSET_PX -
    baseStageBottomOffsetPx -
    draftReplyCaptionLayoutHeightPx -
    TALK_DRAFT_REPLY_CAPTION_PANEL_GAP_PX
  const draftReplyCaptionBelow = Boolean(
    draftTaskStageOpen &&
      draftReplyCaptionReady &&
      (draftReplyCaptionNeedsBelowMeasurement ||
        draftTaskStageHeightWithCaptionBelowPx >=
          TALK_DRAFT_TASK_STAGE_MIN_HEIGHT_PX),
  )
  const naturalStageBottomOffsetPx =
    baseStageBottomOffsetPx +
    (draftReplyCaptionBelow
      ? draftReplyCaptionLayoutHeightPx +
        TALK_DRAFT_REPLY_CAPTION_PANEL_GAP_PX
      : 0)
  const keepHoldingQuestionStageBottomOffset = Boolean(
    holdingQuestionStageBottomReservedPx > 0 &&
      (holdingDiscussion.current?.action === 'ask_question' ||
        draftReplyCaptionThinking),
  )
  const stageBottomOffsetPx = keepHoldingQuestionStageBottomOffset
    ? Math.max(
        naturalStageBottomOffsetPx,
        holdingQuestionStageBottomReservedPx,
      )
    : naturalStageBottomOffsetPx
  const taskComposerDocked = Boolean(
    taskComposerActive && (!fileOnStage || !fileViewerExpanded),
  )
  const taskComposerDockHeightPx = taskComposerDocked
    ? getTalkTaskStageDockedComposerHeight({
        composerBottomOffsetPx: TALK_COMPOSER_BOTTOM_OFFSET_PX,
        composerStackHeightPx,
      })
    : 0
  const taskPanelBottomOffsetPx = taskComposerDocked
    ? TALK_TASK_STAGE_DOCKED_BOTTOM_OFFSET_PX
    : stageBottomOffsetPx
  const draftReplyCaptionSideTopY =
    rightRailWidgetBottomPx + TALK_DRAFT_REPLY_CAPTION_SIDE_WIDGET_GAP_PX
  const draftReplyCaptionSideBottomY =
    boardSize.height - TALK_REPLY_CAPTION_SIDE_INSET_PX
  const draftReplyCaptionSideAvailableHeightPx =
    draftTaskStageOpen && boardSize.height > 0
      ? Math.max(
          0,
          Math.floor(
            draftReplyCaptionSideBottomY - draftReplyCaptionSideTopY,
          ),
        )
      : 0
  const draftReplyCaptionSideMaxHeightPx =
    draftTaskStageOpen && draftReplyCaptionViewportMaxHeightPx !== null
      ? Math.min(
          draftReplyCaptionViewportMaxHeightPx,
          draftReplyCaptionSideAvailableHeightPx,
        )
      : null
  const holdingReplyAction = holdingDiscussion.current?.action ?? null
  useLayoutEffect(() => {
    if (!draftTaskStageOpen) {
      setDraftReplyCaptionBelowMeasurement(null)
      setHoldingQuestionStageBottomReservedPx(0)
      return
    }

    if (!draftReplyCaptionReady) {
      setDraftReplyCaptionBelowMeasurement(null)
      return
    }

    if (
      holdingReplyAction === 'ask_question' &&
      !draftReplyCaptionNeedsBelowMeasurement
    ) {
      setHoldingQuestionStageBottomReservedPx((current) =>
        Math.max(current, naturalStageBottomOffsetPx),
      )
    }
  }, [
    draftReplyCaptionReady,
    draftTaskStageOpen,
    draftReplyCaptionNeedsBelowMeasurement,
    holdingReplyAction,
    naturalStageBottomOffsetPx,
  ])
  const handleDraftReplyCaptionBelowHeightChange = useCallback(
    (heightPx: number) => {
      if (heightPx <= 0) {
        return
      }

      setDraftReplyCaptionBelowMeasurement((current) => {
        if (
          current?.captionText === replyCaptionText &&
          current.heightPx === heightPx &&
          current.loading === draftReplyCaptionThinking &&
          current.maxHeightPx === draftReplyCaptionViewportMaxHeightPx &&
          current.maxWidthPx === draftReplyCaptionBelowMaxWidthPx &&
          current.replySeq === replySeq
        ) {
          return current
        }

        return {
          captionText: replyCaptionText,
          heightPx,
          loading: draftReplyCaptionThinking,
          maxHeightPx: draftReplyCaptionViewportMaxHeightPx,
          maxWidthPx: draftReplyCaptionBelowMaxWidthPx,
          replySeq,
        }
      })

      if (
        holdingReplyAction !== 'ask_question' &&
        !draftReplyCaptionThinking
      ) {
        setHoldingQuestionStageBottomReservedPx(0)
      }
    },
    [
      draftReplyCaptionBelowMaxWidthPx,
      draftReplyCaptionThinking,
      draftReplyCaptionViewportMaxHeightPx,
      holdingReplyAction,
      replyCaptionText,
      replySeq,
    ],
  )
  const taskSuggestionsVisible =
    taskComposerActive && openCardStatus === 'completed'
  const talkThemeStyle = useMemo(() => {
    const themeStyle = getTalkThemeStyle(talkTheme)
    if (!TALK_PALETTE_EASTER_EGG_ENABLED) {
      return themeStyle
    }

    const p = appearanceMode === 'dark'
      ? getTalkPrototypePalette('dark')
      : prototypePaletteRef.current
    return {
      ...themeStyle,
      ...(prototypeBackgroundRef.current
        ? { background: prototypeBackgroundRef.current }
        : {}),
      '--talk-side-card-background': p.sideCards,
      '--talk-active-card-background': p.activeCards,
      '--talk-widget-background': p.widgets,
      '--talk-input-background': p.inputBar,
      '--talk-task-composer-background': p.taskComposer,
      '--talk-task-composer-text-muted': p.taskComposerTextMuted,
      '--talk-composer-send-disabled-background':
        p.composerSendDisabledBackground,
      '--talk-composer-send-disabled-text': p.composerSendDisabledText,
      '--talk-composer-send-background': p.composerSendBackground,
      '--talk-composer-send-text': p.composerSendText,
      '--talk-task-panel-background': p.taskPanels,
      '--talk-tool-button-background': p.toolIconWells,
      '--talk-tool-button-background-hover': p.toolIconWellsHover,
      '--talk-tool-action-badge-background': p.toolActionBadgeBackground,
      '--talk-tool-action-badge-text': p.toolActionBadgeText,
      '--talk-widget-text': p.widgetText,
      '--talk-widget-border': p.widgetBorder,
      '--talk-widget-header-control-hover': p.widgetHeaderControlHover,
      '--talk-tool-inventory-border': p.toolInventoryBorder,
      '--talk-side-card-border': p.sideCardBorder,
      '--talk-active-card-border': p.activeCardBorder,
      '--talk-input-border': p.inputBarBorder,
      '--talk-mode-discuss-text': p.modeDiscussText,
      '--talk-mode-go-text': p.modeGoText,
      '--talk-card-text': p.cardText,
      '--talk-card-text-muted': p.cardTextMuted,
      '--talk-card-text-subtle': p.cardTextSubtle,
      '--talk-card-danger-text': p.cardDangerText,
      '--talk-card-danger-text-hover': p.cardDangerTextHover,
      '--talk-card-danger-background': p.cardDangerBackground,
      '--talk-card-link-text': p.cardLinkText,
      '--talk-card-border': p.cardBorder,
      '--talk-card-inner-background': p.cardInnerBg,
      '--talk-card-inner-background-hover': p.cardInnerBgHover,
      '--talk-card-inner-border': p.cardInnerBorder,
      '--talk-card-shadow': p.cardShadow,
      '--talk-mcp-call-background': p.mcpCallBackground,
      '--talk-mcp-call-secondary-background': p.mcpCallSecondaryBackground,
      '--talk-mcp-call-border': p.mcpCallBorder,
      '--talk-mcp-call-text': p.mcpCallText,
      '--talk-mcp-call-muted-text': p.mcpCallMutedText,
      '--talk-mcp-call-label-text': p.mcpCallLabelText,
      '--talk-integration-card-background': p.integrationCardBackground,
      '--talk-integration-card-background-hover':
        p.integrationCardBackgroundHover,
      '--talk-integration-card-border': p.integrationCardBorder,
    }
  }, [appearanceMode, talkTheme])
  const hallwayIntentionsBottomOffsetPx =
    TALK_COMPOSER_BOTTOM_OFFSET_PX + composerStackHeightPx + 32

  function ensureAiReady() {
    if (!aiReady) openSettings()
    return aiReady
  }

  function openSettings() {
    stopHoldingDiscussionRef.current()
    setSidePanelView('settings')
    setSettingsPanelOpen(true)
    setShortcutsPanelOpen(false)
    onPrepareAiConnectionSettings()
  }

  function startWorkspaceRename() {
    setWorkspaceRenameDraft(workspaceTitle)
    setWorkspaceRenameEditing(true)
  }

  function cancelWorkspaceRename() {
    setWorkspaceRenameDraft(workspaceTitle)
    setWorkspaceRenameEditing(false)
  }

  async function commitWorkspaceRename() {
    if (!workspaceRoot) {
      cancelWorkspaceRename()
      return
    }

    const trimmedName = workspaceRenameDraft.trim()
    if (!trimmedName || trimmedName === workspaceTitle) {
      cancelWorkspaceRename()
      return
    }

    setWorkspaceRenameSubmitting(true)
    try {
      await onRenameWorkspace(
        {
          root: workspaceRoot,
        },
        trimmedName,
      )
      console.info('[talk-mode] Workspace display name renamed from header.', {
        workspaceRoot,
        previousName: workspaceTitle,
        displayName: trimmedName,
      })
      setWorkspaceRenameEditing(false)
    } catch {
      workspaceRenameInputRef.current?.focus()
      workspaceRenameInputRef.current?.select()
    } finally {
      setWorkspaceRenameSubmitting(false)
    }
  }

  return (
    <div
      ref={talkRootRef}
      className="marble-fade-in relative h-screen overflow-hidden text-left text-[#e4e8ed]"
      style={talkThemeStyle}
    >
      <style>{PROBING_BUBBLE_KEYFRAMES_CSS}</style>
      <div className="drag-region absolute inset-x-0 top-0 h-10" />

      {/* Absolute children ignore padding, so settings still shrink the board via `right`. */}
      <div
        ref={boardRef}
        data-talk-task-dead-space="true"
        className="absolute inset-y-0 left-0 transition-[right] duration-500"
        style={{ right: boardRightOffset }}
        onWheel={handleTalkBoardWheel}
      >
        <div className="no-drag-region absolute left-6 top-12 z-30 flex items-center gap-2">
          {workspaceRenameEditing ? (
            <>
              <input
                ref={workspaceRenameInputRef}
                value={workspaceRenameDraft}
                disabled={workspaceRenameSubmitting}
                onChange={(event) => setWorkspaceRenameDraft(event.target.value)}
                onBlur={() => void commitWorkspaceRename()}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    event.currentTarget.blur()
                    return
                  }

                  if (event.key === 'Escape') {
                    event.preventDefault()
                    cancelWorkspaceRename()
                  }
                }}
                aria-label={`Rename workspace ${workspaceTitle}`}
                className="w-64 rounded-md border border-[#7ab7e3] bg-black/40 px-2 py-1 font-serif text-lg leading-tight tracking-[-0.02em] text-[#f1efe6]/90 outline-none ring-2 ring-[#3F72A8]/30 disabled:opacity-70"
              />
              {workspaceRenameSubmitting ? (
                <LoaderCircle className="size-3.5 animate-spin text-[#8fc7e6]" />
              ) : null}
            </>
          ) : (
            <div className="group flex items-center gap-2">
              <p className="font-serif text-lg leading-tight tracking-[-0.02em] text-[#f1efe6]/90">
                {workspaceTitle}
              </p>
              {workspaceRoot ? (
                <button
                  type="button"
                  onClick={startWorkspaceRename}
                  aria-label={`Rename workspace ${workspaceTitle}`}
                  title="Rename workspace"
                  className="pointer-events-none grid size-7 place-items-center opacity-0 text-[#6f7882] transition-[color,opacity] hover:text-[#a8b3bd] group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100"
                >
                  <Pencil className="size-3.5" />
                </button>
              ) : null}
            </div>
          )}
        </div>

        {boardTransferDrag ? (
          <div
            className={`no-drag-region absolute left-1/2 z-[76] flex max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-2 rounded-2xl border border-white/15 bg-[#1d2730]/95 px-3 py-2 text-[11px] text-white/65 shadow-[0_14px_38px_rgba(0,0,0,0.32)] backdrop-blur-xl ${
              showTalkSurfaceTabs ? 'top-11' : 'top-2'
            }`}
          >
            <span className="shrink-0 px-1 font-medium text-white/55">
              Move {boardTransferDrag.itemType === 'task-card' ? 'card' : 'widget'} to
            </span>
            <div
              role="listbox"
              aria-label="Move to space"
              className="flex min-w-0 items-center gap-1 overflow-x-auto"
            >
              {orderedBoards.map((board, index) => {
                const current = board.boardId === activeBoardId
                const targeted = board.boardId === boardTransferDrag.targetBoardId
                return (
                  <div
                    key={board.boardId}
                    role="option"
                    aria-selected={targeted}
                    aria-disabled={current}
                    {...(!current
                      ? { 'data-talk-board-transfer-id': board.boardId }
                      : {})}
                    className={`flex h-9 shrink-0 items-center gap-2 rounded-xl border px-3 transition-[background-color,border-color,color,transform] ${
                      current
                        ? 'border-transparent bg-white/[0.025] text-white/25'
                        : targeted
                          ? 'scale-[1.03] border-[#8fc7e6]/70 bg-[#3F72A8]/35 text-white'
                          : 'border-white/10 bg-white/[0.055] text-white/65'
                    }`}
                  >
                    <span
                      className={`size-1.5 rounded-full ${
                        targeted ? 'bg-[#b9e2f7]' : 'bg-current'
                      }`}
                    />
                    Space {index + 1}
                    {current ? (
                      <span className="text-[9px] uppercase tracking-[0.12em]">
                        Here
                      </span>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
        ) : showTalkBoardNavigation ? (
          <div
            className={`group no-drag-region absolute left-1/2 z-[72] grid -translate-x-1/2 grid-cols-[1.5rem_auto_1.5rem] items-center gap-2 rounded-full border border-transparent bg-black/0 px-2 py-2 transition hover:border-white/10 hover:bg-black/10 focus-within:border-white/10 focus-within:bg-black/10 ${
              showTalkSurfaceTabs ? 'top-12' : 'top-3'
            }`}
          >
            <span aria-hidden="true" className="size-6" />
            <div
              role="tablist"
              aria-label="Talk boards"
              className="flex items-center gap-2"
            >
              {orderedBoards.map((board, index) => {
                const active = board.boardId === activeBoardId
                const hasFreshTask = boardsWithFreshTasks.has(board.boardId)
                const receivedTransfer =
                  boardTransferNotice?.destinationBoardId === board.boardId
                return (
                  <button
                    key={board.boardId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Board ${index + 1}${hasFreshTask ? ', completed task' : ''}`}
                    title={`Board ${index + 1}`}
                    disabled={!boardNavigationEnabled}
                    onClick={() => selectBoard(board.boardId)}
                    className={`h-1.5 rounded-full transition-[width,background-color,opacity] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 ${
                      active
                        ? 'w-4 bg-white/80'
                        : receivedTransfer
                          ? 'w-1.5 animate-pulse bg-[#b9e2f7] shadow-[0_0_9px_rgba(143,199,230,0.8)]'
                          : hasFreshTask
                          ? 'w-1.5 bg-emerald-300/90 shadow-[0_0_8px_rgba(110,231,183,0.7)]'
                          : 'w-1.5 bg-white/35 hover:bg-white/60'
                    } disabled:pointer-events-none`}
                  />
                )
              })}
            </div>
            <div className="pointer-events-none flex size-6 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
              <button
                type="button"
                aria-label="Create board"
                title="Create board"
                disabled={!boardNavigationEnabled || boardCreateBusy}
                onClick={() => void createBoard()}
                className="grid size-6 place-items-center rounded-full text-white/55 transition hover:bg-white/10 hover:text-white/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 disabled:opacity-35"
              >
                {boardCreateBusy ? (
                  <LoaderCircle className="size-3 animate-spin" />
                ) : (
                  <Plus className="size-3.5" />
                )}
              </button>
            </div>
          </div>
        ) : null}

        {boardTransferNotice && boardTransferDestinationIndex >= 0 ? (
          <div className="no-drag-region absolute bottom-24 left-1/2 z-[78] flex max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-3 rounded-2xl border border-white/12 bg-[#1d2730]/95 px-4 py-3 text-[11px] font-medium text-white/75 shadow-[0_16px_34px_rgba(0,0,0,0.3)] backdrop-blur-xl">
            <span className="max-w-64 truncate">
              {boardTransferNotice.itemLabel} moved to Space{' '}
              {boardTransferDestinationIndex + 1}
            </span>
            <button
              type="button"
              onClick={() => {
                boardTransferNotice.onUndo()
                setBoardTransferNotice(null)
              }}
              className="rounded-full bg-white/10 px-3 py-1.5 font-semibold text-white/90 transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              Undo
            </button>
            <button
              type="button"
              aria-label="Dismiss move confirmation"
              onClick={() => setBoardTransferNotice(null)}
              className="grid size-6 place-items-center rounded-full text-white/45 transition hover:bg-white/10 hover:text-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ) : null}

        {showTalkSurfaceTabs ? (
          <div
            role="tablist"
            aria-label="Talk surface"
            className="no-drag-region absolute left-1/2 top-3 z-[70] flex -translate-x-1/2 items-center gap-0.5 rounded-full p-[3px] backdrop-blur-xl"
            style={{
              border: '1px solid color-mix(in oklab, rgb(0 0 0 / 80%) 20%, transparent)',
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={talkSurface === 'home'}
              aria-label="Talk home"
              title="Talk home"
              onClick={() => switchTalkSurface('home')}
              className={`relative grid h-7 place-items-center rounded-full px-3 transition ${
                talkSurface === 'home'
                  ? 'text-[color:var(--talk-accent-text)]'
                  : 'text-[#8e99a4] hover:bg-white/[0.045] hover:text-[#aeb8c2]'
              }`}
              style={talkSurface === 'home' ? { backgroundColor: 'color-mix(in oklab, #b3b3b3 15%, transparent)' } : undefined}
            >
              <House className="size-3.5" />
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={talkSurface === 'hallway'}
              aria-label="Hallway intentions"
              title="Hallway intentions"
              onClick={() => switchTalkSurface('hallway')}
              className={`relative grid h-7 place-items-center rounded-full px-3 transition ${
                talkSurface === 'hallway'
                  ? 'text-[color:var(--talk-accent-text)]'
                  : 'text-[#8e99a4] hover:bg-white/[0.045] hover:text-[#aeb8c2]'
              }`}
              style={talkSurface === 'hallway' ? { backgroundColor: 'color-mix(in oklab, #b3b3b3 15%, transparent)' } : undefined}
            >
              <Lightbulb className="size-3.5" />
              {/* TODO: revisit unread indicator -- a subtle dot or color
                  shift on the inactive tab would fit this compact layout
                  better than the numbered badge from the old rail. */}
            </button>
          </div>
        ) : null}

        {savedTasksEnabled && savedTasks.length > 0 ? (
          <div
            className="pointer-events-none absolute inset-0 z-[45]"
            style={homeTopSurfaceStyle}
          >
            <SavedTasksDrawer
              tasks={savedTasks}
              open={homeInteractive && shortcutsPanelOpen}
              showTrigger={false}
              stagePanelWidth={stagePanelWidth}
              stageBottomOffset={stageBottomOffsetPx}
              loading={savedTasksLoading}
              runningTaskId={runningSavedTaskId}
              openTaskId={openSavedTaskId}
              revealTaskId={revealSavedTaskId}
              onRunTask={handleRunSavedTask}
              onDeleteTask={onDeleteSavedTask}
              onOpenTaskHandled={onOpenSavedTaskHandled}
              onRevealTaskHandled={(taskId) => {
                setRevealSavedTaskId((current) => (current === taskId ? null : current))
              }}
              onOpenChange={updateShortcutsPanelOpen}
            />
          </div>
        ) : null}

        {workspaceRoot ? (
          <TalkCustomFeedWidgetsLayer
            key={workspaceRoot}
            boardRef={boardRef}
            workspaceRoot={workspaceRoot}
            workspaceFiles={workspaceFiles}
            appearanceMode={appearanceMode}
            activeBoardId={activeBoardId}
            availableConnections={visibleToolGroups}
            connectionsReady={composioConnectionsReady && mcpServerStatusesLoaded && !mcpLoading}
            knownConnections={taskPresentationToolGroups}
            interactive={homeInteractive}
            hidden={taskStageOpen}
            active={activeBoardWidgetId === 'custom-widgets'}
            surfaceStyle={homeWidgetSurfaceStyle}
            surfaceTransition={surfaceTransition}
            onActivate={() => setActiveBoardWidgetId('custom-widgets')}
            onEditorOpenChange={setCustomWidgetEditorOpen}
            connectionActions={composioConnectionActions}
            onBrowseConnections={handleBrowseWidgetConnections}
            onContinueAsTask={handleContinueCustomWidgetAsTask}
            onBoardTransferDragMove={updateCustomWidgetBoardTransferDrag}
            onBoardTransferDrop={finishBoardTransferDrag}
            onBoardTransferCancel={cancelBoardTransferDrag}
            onBoardTransferComplete={showBoardTransferNotice}
          />
        ) : null}

        <div
          ref={toolWidgetContainerRef}
          data-talk-board-widget="true"
          className="absolute transition-[left,top] duration-300"
          style={{
            width: TALK_TOOL_WIDGET_WIDTH_PX,
            left: displayedToolWidgetPosition.x,
            top: displayedToolWidgetPosition.y,
            zIndex: toolShortcutHintsVisible
              ? 35
              : activeBoardWidgetId === 'tools'
                ? 34
                : 30,
            ...homeWidgetSurfaceStyle,
            opacity: toolInventoryOpen ? 0 : homeWidgetSurfaceStyle.opacity,
            pointerEvents:
              homeInteractive && !toolInventoryOpen ? undefined : 'none',
            transition: toolWidgetDragState
              ? 'none'
              : `left 300ms ease, top 300ms ease, ${surfaceTransition}`,
          }}
        >
          <TalkToolWidget
            tools={pinnedToolGroups}
            checkingToolIds={checkingPinnedToolIdSet}
            unavailableToolIds={unavailablePinnedToolIdSet}
            expanded={displayedToolWidgetExpanded}
            selectedToolIds={selectedToolSet}
            shortcutHintsVisible={toolShortcutHintsVisible}
            disabled={!homeInteractive || composerBusy}
            dragging={Boolean(toolWidgetDragState)}
            onToggleExpanded={handleToolWidgetToggleExpanded}
            onToolClick={handleTalkToolClick}
            onEditTools={openToolInventory}
            onPointerDown={handleToolWidgetPointerDown}
            onPointerPresenceChange={handleToolWidgetPointerPresenceChange}
          />
        </div>

        {toolInventoryMounted ? (
          <TalkToolInventory
            open={toolInventoryOpen}
            originRect={toolInventoryOriginRect}
            inventoryTools={inventoryToolGroups}
            providerKeys={providerKeys}
            onOpenSettings={() => {
              closeToolInventory()
              openSettings()
            }}
            pinnedTools={pinnedToolGroups}
            browseToolsOpen={integrationPickerOpen}
            customMcpOpen={customMcpOpen}
            browseToolsContent={
              <IntegrationPicker
                open={integrationPickerOpen}
                apifyConfigured={providerKeys.apify}
                connections={composioConnections}
                connectedApifyActors={connectedApifyActors}
                mcpServers={mcpServers}
                mcpServerStatuses={mcpServerStatuses}
                mcpLoading={mcpLoading}
                mcpBusyAction={mcpBusyAction}
                mcpError={mcpError}
                mcpOauthLoginSetup={mcpOauthLoginSetup}
                customMcpOpen={customMcpOpen}
                connectionActions={composioConnectionActions}
                onConnectApifyStoreActor={handleConnectApifyStoreActor}
                onDisconnectApifyStoreActor={onDisconnectApifyStoreActor}
                onRefreshMcpServers={onRefreshMcpServers}
                onAddCustomMcpServer={handleAddCustomMcpServer}
                onLoginMcpServer={onLoginMcpServer}
                onCancelMcpServerLogin={onCancelMcpServerLogin}
                onRemoveMcpServer={onRemoveMcpServer}
                onCustomMcpOpenChange={setCustomMcpOpen}
                onBack={closeIntegrationPicker}
              />
            }
            onPinTool={handlePinTool}
            onUnpinTool={handleUnpinTool}
            onConnectMore={handleConnectMoreTools}
            onDismiss={closeToolInventory}
            onExitComplete={handleToolInventoryExitComplete}
          />
        ) : null}

        {workspaceRoot ? (
          <div
            data-talk-board-widget="true"
            className="absolute transition-[left,top] duration-300"
            style={{
              width: TALK_FILES_WIDGET_WIDTH_PX,
              left: displayedFilesWidgetPosition.x,
              top: displayedFilesWidgetPosition.y,
              zIndex: activeBoardWidgetId === 'files' ? 34 : 30,
              ...homeWidgetSurfaceStyle,
              pointerEvents: homeInteractive ? undefined : 'none',
              transition: filesWidgetDragState
                ? 'none'
                : `left 300ms ease, top 300ms ease, ${surfaceTransition}`,
            }}
          >
            <TalkFilesWidget
              files={visibleWorkspaceFiles}
              expanded={filesWidgetExpanded}
              currentFolderPath={filesWidgetFolderPath}
              selectedFilePaths={
                new Set(attachedFiles.map((file) => file.relativePath))
              }
              canAddFiles={filesWidgetCanAddFiles}
              disabled={
                !homeInteractive ||
                composerBusy ||
                filesWidgetCreatingFile ||
                filesWidgetImporting
              }
              dragging={Boolean(filesWidgetDragState)}
              onToggleExpanded={handleFilesWidgetToggleExpanded}
              onFileClick={handleWorkspaceFileClick}
              onFolderClick={handleFilesWidgetFolderClick}
              onBackFolder={handleFilesWidgetBackFolder}
              onAddFiles={handleFilesWidgetAddFiles}
              onShowInFolder={handleFilesWidgetShowInFolder}
              onCreateTextFile={() => void handleFilesWidgetCreateTextFile()}
              onDropExternalFiles={(paths) => {
                void handleFilesWidgetDropExternalFiles(paths)
              }}
              onPointerDown={handleFilesWidgetPointerDown}
            />
          </div>
        ) : null}

        {workspaceRoot && showHoldingWidget ? (
          <div
            data-talk-board-widget="true"
            className="absolute transition-[left,top] duration-300"
            style={{
              width: TALK_HOLDING_WIDGET_WIDTH_PX,
              left: displayedHoldingWidgetPosition.x,
              top: displayedHoldingWidgetPosition.y,
              zIndex: activeBoardWidgetId === 'holding' ? 34 : 30,
              ...homeWidgetSurfaceStyle,
              pointerEvents: homeInteractive ? undefined : 'none',
              transition: holdingWidgetDragState
                ? 'none'
                : `left 300ms ease, top 300ms ease, ${surfaceTransition}`,
            }}
          >
            <TalkHoldingWidget
              intentions={holdingIntentions}
              expanded={holdingWidgetExpanded}
              disabled={!homeInteractive || composerBusy}
              dragging={Boolean(holdingWidgetDragState)}
              freshIntentionId={freshHoldingIntentionId}
              focusedIntentionId={
                holdingDiscussion.current?.intentionId ?? null
              }
              onToggleExpanded={handleHoldingWidgetToggleExpanded}
              onIntentionClick={(intention) => {
                void handleOpenHoldingIntention(intention)
              }}
              onPointerDown={handleHoldingWidgetPointerDown}
            />
          </div>
        ) : null}

        <div
          className="absolute inset-0 overflow-hidden"
          data-talk-task-dead-space="true"
          style={homeCenterSurfaceStyle}
          aria-hidden={!homeInteractive}
        >
          {!hallwayActive ? (
            <>
              {bubbles.map((bubble) => (
                <TasteBoardQuestionBubble
                  key={bubble.id}
                  bubble={bubble}
                  onClick={() => handleBubbleClick(bubble)}
                  onFloatEnd={() => removeBubble(bubble)}
                />
              ))}
            </>
          ) : null}
        </div>

        <div
          data-talk-settings-dead-space="true"
          className="absolute inset-0"
          style={hallwaySurfaceStyle}
          aria-hidden={!hallwayActive}
        >
          <HallwayMode
            intentions={hallway.intentions}
            bottomOffsetPx={hallwayIntentionsBottomOffsetPx}
            interactive={hallwayActive}
            actionPanel={hallway.actionPanel}
            onDismissActionPanel={hallway.dismissActionPanel}
            onRunMove={(intention) => {
              void handleRunHallwayMove(intention)
            }}
            onRunActionPanel={(actionPanel) =>
              void handleRunHallwayActionPanel(actionPanel)
            }
          />
        </div>

        {!hallwayActive && !taskStageOpen
          ? activeTaskCardGroups.map((group) => {
              const preview = taskCardGroupDragPreview?.groupId === group.groupId
                ? taskCardGroupDragPreview
                : getBoundedTalkTaskGroupPosition(
                    group,
                    boardSize,
                    taskCardBottomReservePx,
                  )
              const items: TalkTaskCardGroupItem[] = group.cardIds.flatMap((cardId) => {
                const card = taskCardById.get(cardId)
                if (!card) {
                  return []
                }
                const attachments =
                  taskCardAttachmentsByCardId.get(card.cardId) ?? []
                return [{
                  cardId: card.cardId,
                  label: card.label,
                  tools: taskCardToolsByCardId.get(card.cardId) ?? [],
                  latestAttachmentPath: attachments.at(-1)?.path ?? null,
                }]
              })
              const dragging = taskCardGroupDragState?.groupId === group.groupId
              const dropTarget = taskCardDropGroupId === group.groupId

              return (
                <TalkTaskCardGroupView
                  key={group.groupId}
                  group={group}
                  items={items}
                  position={preview}
                  dragging={dragging}
                  dropTarget={dropTarget}
                  draggedCardId={
                    taskCardDragPreview?.moved
                      ? taskCardDragPreview.cardId
                      : null
                  }
                  onPointerDown={(event) =>
                    handleTaskCardGroupPointerDown(event, group)
                  }
                  onCardPointerDown={(event, cardId) => {
                    const card = taskCardById.get(cardId)
                    if (!card) {
                      return
                    }
                    const boardRect =
                      boardRef.current?.getBoundingClientRect() ?? null
                    const cardRect = event.currentTarget.getBoundingClientRect()
                    handleTaskCardPointerDown(event, card, {
                      x: boardRect ? cardRect.left - boardRect.left : group.x,
                      y: boardRect ? cardRect.top - boardRect.top : group.y,
                      staged: false,
                    })
                  }}
                  onCardClick={(cardId, event) => {
                    const card = taskCardById.get(cardId)
                    if (card) {
                      handleTaskCardClick(card, event)
                    }
                  }}
                />
              )
            })
          : null}

        {/* Running and finished task cards */}
        {displayedTaskCards.length > 0 || draftTaskCardInStage ? (
          <div
            className={`pointer-events-none absolute inset-0 ${
              taskCardDragPreview?.moved ? 'z-[22]' : 'z-20'
            }`}
            data-talk-task-dead-space="true"
            style={
              stageStackMaskImage
                ? {
                    ...homeCenterSurfaceStyle,
                    WebkitMaskImage: stageStackMaskImage,
                    maskImage: stageStackMaskImage,
                  }
                : homeCenterSurfaceStyle
            }
            aria-hidden={!homeInteractive}
          >
            <div
              ref={stageStackContentRef}
              className="pointer-events-none absolute inset-0 will-change-transform"
              style={{
                transform: `translate3d(0, ${-stageStackScrollOffset}px, 0)`,
                [TALK_TASK_CARD_STACK_SCROLL_OFFSET_CSS_VAR]:
                  `${stageStackScrollOffset}px`,
              } as CSSProperties}
            >
              {draftTaskCardInStage && visibleTask ? (
                <div
                  className={`absolute ${
                    homeInteractive ? 'pointer-events-auto' : 'pointer-events-none'
                  }`}
                  data-talk-draft-side-card="true"
                  style={{
                    width: TALK_TASK_CARD_WIDTH_PX,
                    left: displayedTaskCardLeftLimit ?? 0,
                    top: getTalkTaskStageStackTop(0),
                    zIndex: 24,
                    transform: `perspective(760px) rotateY(22deg) rotateZ(-2deg) scale(${TALK_TASK_STAGE_CARD_SCALE})`,
                    transformOrigin: 'left center',
                    transition:
                      'left 420ms cubic-bezier(0.22,1,0.36,1), top 420ms cubic-bezier(0.22,1,0.36,1), transform 420ms cubic-bezier(0.22,1,0.36,1), opacity 220ms ease',
                  }}
                >
                  <TalkTaskCardView
                    label={visibleTask.label}
                    draft
                    metadataPending={false}
                    status="completed"
                    fresh={false}
                    description={visibleTask.summary}
                    tools={visibleTaskTools}
                    attachments={[]}
                    dragging={false}
                    placement="side"
                    selected={false}
                    onClick={() => {
                      restoreTaskDraft('draft_card')
                    }}
                  />
                </div>
              ) : null}
              {displayedTaskCards.map((card, cardIndex) => {
              const cardThread = taskCardThreadByCardId.get(card.cardId) ?? null
              const cardStatus = cardThread?.status ?? 'running'
              const isDragging = taskCardDragState?.cardId === card.cardId
              const dragPreview =
                taskCardDragPreview?.cardId === card.cardId
                  ? taskCardDragPreview
                  : null
              const isOpenTaskCard = openCardId === card.cardId
              const minimizedIndex = getMinimizedTalkTaskCardIndex(
                activeTaskCards,
                card.cardId,
              )
              const isMinimized = minimizedIndex >= 0
              const isVisuallyMinimized =
                isMinimized && (!dragPreview || !dragPreview.moved)
              const managerTop = getTalkTaskCardManagerTop(Math.max(0, minimizedIndex))
              const isClickOpeningTaskCard =
                isOpenTaskCard && isDragging && (!dragPreview || !dragPreview.moved)
              const shouldStageCard =
                taskStageOpen && (!isDragging || isClickOpeningTaskCard)
              const showCardDescription =
                !shouldStageCard && !isVisuallyMinimized
              const boundedCardPosition = getBoundedTalkTaskCardPosition(
                { x: card.x, y: card.y },
                boardSize,
                taskCardBottomReservePx,
              )
              const displayedCardLeft =
                shouldStageCard && displayedTaskCardLeftLimit !== null
                  ? displayedTaskCardLeftLimit
                  : dragPreview
                  ? dragPreview.x
                  : isVisuallyMinimized
                    ? TALK_TASK_CARD_MANAGER_LEFT_PX
                    : boundedCardPosition.x
              const cardScrollsWithStack =
                shouldStageCard || isVisuallyMinimized
              const displayedCardBaseTop = shouldStageCard
                ? getTalkTaskStageStackTop(
                    cardIndex + (draftTaskCardInStage ? 1 : 0),
                  )
                : dragPreview
                  ? dragPreview.y
                  : isVisuallyMinimized
                    ? managerTop
                    : boundedCardPosition.y
              const displayedCardTop = cardScrollsWithStack
                ? displayedCardBaseTop
                : `calc(${displayedCardBaseTop}px + var(${TALK_TASK_CARD_STACK_SCROLL_OFFSET_CSS_VAR}))`
              const displayedCardScreenTop = cardScrollsWithStack
                ? displayedCardBaseTop - stageStackScrollOffset
                : displayedCardBaseTop
              const dockTarget =
                isDragging &&
                !isVisuallyMinimized &&
                displayedCardLeft <= TALK_TASK_CARD_DOCK_THRESHOLD_PX
              const displayedCardScale = shouldStageCard
                ? TALK_TASK_STAGE_CARD_SCALE
                : isVisuallyMinimized
                  ? TALK_TASK_MINIMIZED_CARD_SCALE
                  : 1
              const displayedCardTransform = shouldStageCard
                ? `perspective(760px) rotateY(22deg) rotateZ(-2deg) scale(${displayedCardScale})`
                : isVisuallyMinimized
                  ? `perspective(760px) rotateY(34deg) rotateZ(-3deg) scale(${displayedCardScale})`
                  : dockTarget
                    ? 'perspective(760px) rotateY(-5deg) rotateZ(-1.5deg) scale(1)'
                    : 'perspective(760px) rotateY(0deg) rotateZ(0deg) scale(1)'

              return (
                <div
                  key={card.cardId}
                  className={`absolute ${
                    homeInteractive ? 'pointer-events-auto' : 'pointer-events-none'
                  }`}
                  style={{
                    width: TALK_TASK_CARD_WIDTH_PX,
                    left: displayedCardLeft,
                    top: displayedCardTop,
                    zIndex:
                      isDragging || isOpenTaskCard
                        ? 24
                        : shouldStageCard
                          ? 23 - Math.min(cardIndex, 8)
                        : isVisuallyMinimized
                          ? 22 - Math.min(minimizedIndex, 6)
                          : 20,
                    transform: displayedCardTransform,
                    transformOrigin: 'left center',
                    transition: isDragging
                      ? 'none'
                      : stageStackScrolling
                        ? 'left 420ms cubic-bezier(0.22,1,0.36,1), transform 420ms cubic-bezier(0.22,1,0.36,1), opacity 220ms ease'
                        : 'left 420ms cubic-bezier(0.22,1,0.36,1), top 420ms cubic-bezier(0.22,1,0.36,1), transform 420ms cubic-bezier(0.22,1,0.36,1), opacity 220ms ease',
                  }}
                >
                  <TalkTaskCardView
                    label={card.label}
                    metadataPending={directRunMetadataPendingCardIds.has(card.cardId)}
                    status={cardStatus}
                    fresh={freshDoneCardIds.has(card.cardId)}
                    description={
                      showCardDescription
                        ? getTaskCardDescription(cardThread, cardStatus)
                        : ''
                    }
                    tools={taskCardToolsByCardId.get(card.cardId) ?? []}
                    attachments={
                      taskCardAttachmentsByCardId.get(card.cardId) ?? []
                    }
                    dragging={isDragging}
                    dropTarget={taskCardDropCardId === card.cardId}
                    minimized={isVisuallyMinimized || shouldStageCard}
                    placement={
                      isVisuallyMinimized || shouldStageCard ? 'side' : 'active'
                    }
                    selected={selectedChatSet.has(card.cardId)}
                    onPointerDown={(event) => {
                      const boardRect =
                        boardRef.current?.getBoundingClientRect() ?? null
                      const cardRect = event.currentTarget.getBoundingClientRect()

                      handleTaskCardPointerDown(event, card, {
                        x: boardRect
                          ? cardRect.left - boardRect.left
                          : displayedCardLeft,
                        y: boardRect
                          ? cardRect.top - boardRect.top
                          : displayedCardScreenTop,
                        staged: shouldStageCard,
                      })
                    }}
                    onClick={(event) => handleTaskCardClick(card, event)}
                    onMinimize={() => handleMinimizeTaskCard(card)}
                    onRemove={() => handleRemoveTaskCard(card)}
                    onAttachmentClick={(path) =>
                      handleTaskCardAttachmentClick(card, path)
                    }
                  />
                </div>
              )
            })}
            </div>
          </div>
        ) : null}

        {/* Overlay scrollbar for the active left task-card column. There is no
            always-on track: just a thin thumb that fades in while the user is
            scrolling (wheel or drag) and fades back out once the column is at
            rest, so it stays subtle. */}
        {stageStackScrollbarVisible ? (
          <div
            className={`pointer-events-none absolute z-[25] transition-opacity duration-300 ${
              stageStackScrolling ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              left: stageStackScrollbarLeft,
              top: stageStackTop,
              width: TALK_TASK_STAGE_SCROLLBAR_WIDTH_PX,
              height: stageStackViewportHeight,
            }}
          >
            <div
              role="scrollbar"
              aria-orientation="vertical"
              aria-label="Scroll task cards"
              onPointerDown={handleStageScrollbarPointerDown}
              onPointerMove={handleStageScrollbarPointerMove}
              onPointerUp={handleStageScrollbarPointerUp}
              onPointerCancel={handleStageScrollbarPointerUp}
              className="pointer-events-auto absolute inset-x-0 cursor-grab rounded-full bg-white/20 transition-colors hover:bg-white/30 active:cursor-grabbing active:bg-white/35"
              ref={stageStackScrollbarThumbRef}
              style={{
                top: 0,
                height: stageStackScrollbarThumbHeight,
                transform: `translate3d(0, ${stageStackScrollbarThumbTop}px, 0)`,
              }}
            />
          </div>
        ) : null}

        {draftTaskStageOpen ? (
          draftReplyCaptionReady ? (
            <TalkReplyCaption
              thinking={draftReplyCaptionThinking}
              latestReply={replyCaptionText}
              replyVisible={replyVisible}
              replySeq={replySeq}
              layout={draftReplyCaptionBelow ? 'overlay' : 'side'}
              bottomOffsetPx={
                draftReplyCaptionBelow ? baseStageBottomOffsetPx : 0
              }
              topOffsetPx={
                draftReplyCaptionBelow ? null : draftReplyCaptionSideTopY
              }
              maxWidthPx={
                draftReplyCaptionBelow
                  ? draftReplyCaptionBelowMaxWidthPx
                  : TALK_REPLY_CAPTION_SIDE_WIDTH_PX
              }
              maxHeightPx={
                draftReplyCaptionBelow
                  ? draftReplyCaptionViewportMaxHeightPx
                  : draftReplyCaptionSideMaxHeightPx
              }
              onHeightChange={
                draftReplyCaptionBelow
                  ? handleDraftReplyCaptionBelowHeightChange
                  : undefined
              }
            />
          ) : null
        ) : (
          <TalkReplyCaption
            thinking={replyThinking}
            latestReply={replyCaptionText}
            replyVisible={replyVisible}
            replySeq={replySeq}
            bottomOffsetPx={replyCaptionBottomOffsetPx}
            pointerPassthrough={taskStageOpen}
          />
        )}

        {/* Composer */}
        <div className="pointer-events-none absolute inset-x-0 bottom-12 z-[45] flex flex-col items-center gap-4 px-6">
          <div
            ref={composerStackRef}
            className="pointer-events-none flex w-full flex-col items-center gap-4"
          >
          {!aiReady && !settingsPanelOpen ? (
            <button
              type="button"
              onClick={openSettings}
              className="pointer-events-auto rounded-full bg-[color:var(--talk-accent-button)] px-4 py-2 text-sm font-semibold text-white hover:bg-[color:var(--talk-accent-button-hover)]"
            >
              {aiConnection?.configured ? 'Choose a ChatGPT model' : 'Connect an AI provider'}
            </button>
          ) : null}
          {error ? (
            <p className={`w-full ${TALK_COMPOSER_MAX_WIDTH_CLASS} text-center text-xs leading-5 text-[#d39b9b]`}>
              {error}
            </p>
          ) : transcriptPersistenceError ? (
            <p className={`w-full ${TALK_COMPOSER_MAX_WIDTH_CLASS} text-center text-xs leading-5 text-[#d39b9b]`}>
              {transcriptPersistenceError}
            </p>
          ) : activePersistenceError ? (
            <p className={`w-full ${TALK_COMPOSER_MAX_WIDTH_CLASS} text-center text-xs leading-5 text-[#d39b9b]`}>
              {activePersistenceError}
            </p>
          ) : null}

          <div
            className={`flex w-full items-center justify-center gap-2 ${TALK_COMPOSER_MAX_WIDTH_CLASS}`}
            style={
              taskComposerActive
                ? { maxWidth: `${getTalkTaskComposerMaxWidth(stagePanelWidth)}px` }
                : undefined
            }
          >
            <form
              ref={composerFormRef}
              style={TALK_CARD_FOREGROUND_STYLE}
              className={`pointer-events-auto relative flex flex-col transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none min-w-0 flex-1 border ${composerBorderClassName} ${composerBackgroundClassName} shadow-[0_18px_46px_var(--talk-foreground-shadow)] backdrop-blur-[22px] ${hasComposerDetails ? 'rounded-[20px]' : 'rounded-[25px]'} ${
                composerFileDragActive ||
                composerWorkspaceFileDragActive ||
                composerToolDragActive
                  ? 'ring-1 ring-[color:var(--talk-accent-ring)]'
                  : ''
              }`}
              onDragEnter={handleComposerDragEnter}
              onDragOver={handleComposerDragOver}
              onDragLeave={handleComposerDragLeave}
              onDrop={handleComposerDrop}
              onSubmit={(event) => {
                event.preventDefault()
                void submitTalk(readComposerInput())
              }}
            >
              {!hallwayActive && focusedHoldingIntention ? (
                <div
                  className="mx-1.5 mt-1.5 flex min-w-0 items-center gap-2 rounded-[14px] border border-[color:var(--talk-accent-soft)] bg-[color:var(--talk-accent-soft)] px-3 py-2"
                  data-testid="talk-holding-discussion-context"
                >
                  <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--talk-accent-button)]">
                    Discussing
                  </span>
                  <span
                    className="min-w-0 flex-1 truncate text-[12px] text-[color:var(--talk-foreground-text-muted)]"
                    title={focusedHoldingIntention.title}
                  >
                    {focusedHoldingIntention.title}
                  </span>
                  {!holdingDiscussion.draftVisible ? (
                    <button
                      type="button"
                      disabled={
                        !task ||
                        holdingDiscussion.busy ||
                        thinking
                      }
                      onClick={handleShowHoldingDiscussionDraft}
                      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] px-3 text-[10px] font-semibold text-[#edf7fb] transition hover:bg-[color:var(--talk-accent-button-hover)] disabled:cursor-default disabled:opacity-45"
                      aria-label="Show task draft"
                    >
                      {holdingDiscussion.current?.phase === 'preparing' ? (
                        <LoaderCircle
                          className="size-3 animate-spin"
                          aria-hidden="true"
                        />
                      ) : null}
                      Show draft
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleStopHoldingDiscussion()}
                    className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[color:var(--talk-foreground-text-subtle)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)]"
                    aria-label="Stop discussing"
                    title="Stop discussing"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            <TalkComposerTextInput
              ref={composerTextControlRef}
              textareaRef={inputRef}
              placeholder={composerPlaceholder}
              placeholderClassName={composerPlaceholderClassName}
              submitAriaLabel={goComposerActive ? 'Start task' : 'Submit'}
              leadingControl={showComposerModeControl ? (
                <TalkComposerModePicker
                  mode={composerMode}
                  disabled={composerBusy}
                  onChange={(nextMode) => {
                    setComposerMode(nextMode)
                    focusComposerInput()
                  }}
                />
              ) : null}
              composerBusy={composerBusy}
              imageAttachmentBusy={imageAttachmentBusy}
              holdingDiscussionActive={holdingDiscussionActive}
              taskStopVisible={taskStopVisible}
              taskStopBusy={taskStopBusy}
              modeSwitchEnabled={showComposerModeControl}
              instructionInvocationEnabled={!hallwayActive}
              selectedInstructions={hallwayActive ? [] : composerInstructionSkills}
              onPaste={handleTalkInputPaste}
              onStopHoldingDiscussion={() => handleStopHoldingDiscussion()}
              onStopTask={() => void handleStopOpenCardRun()}
              onSwitchMode={() => {
                setComposerMode((current) =>
                  current === 'discuss' ? 'go' : 'discuss',
                )
              }}
              onToggleInstruction={handleToggleSelectedInstruction}
              onRemoveLastInstruction={handleRemoveLastSelectedInstruction}
              onSubmit={(value) => void submitTalk(value)}
              onTextChange={() => setError(null)}
              onMultipleVisualRowsChange={setInputHasMultipleVisualRows}
            />
                <div
                  ref={composerTagRowRef}
                  aria-hidden={!hasComposerTagRow}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                    hasComposerTagRow
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'pointer-events-none grid-rows-[0fr] opacity-0'
                  }`}
                  data-testid="talk-composer-tag-row"
                >
                  <div
                    ref={composerTagRowClipRef}
                    className="min-h-0 overflow-hidden"
                  >
                    <div
                      className={`mx-3 mb-2 flex min-w-0 flex-wrap gap-2 border-t border-[color:var(--talk-foreground-inner-border)] pt-3 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                        hasComposerTagRow ? 'translate-y-0' : '-translate-y-1'
                      }`}
                    >
                    <SelectedInstructionTags
                      instructions={composerInstructionSkills}
                      onRemove={handleRemoveSelectedInstruction}
                      testId="talk-selected-instruction-tag"
                    />
                    {selectedTalkTools.map((tool) => (
                      <span
                        key={tool.id}
                        title={tool.name}
                        className="group/inputtag relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] text-[color:var(--talk-foreground-text-muted)]"
                        data-testid="talk-selected-tool-tag"
                      >
                        <img
                          alt={tool.name}
                          className="size-6 rounded-sm object-contain"
                          src={getTalkToolIconUrl(tool.iconUrl)}
                          draggable={false}
                        />
                        <button
                          type="button"
                          aria-label={`Remove ${tool.name}`}
                          title={`Remove ${tool.name}`}
                          onClick={() => handleRemoveSelectedTool(tool.id)}
                          className="absolute -right-1 -top-1 inline-flex size-4 items-center justify-center rounded-full border border-[#2a3038] bg-[#3b444f] text-[#eef2f6] opacity-0 shadow-sm transition hover:bg-[#46515d] focus:opacity-100 group-hover/inputtag:opacity-100"
                        >
                          <X className="size-2.5" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                    {selectedTalkChats.map((chat) => (
                      <span
                        key={chat.cardId}
                        title={chat.label}
                        className="group/inputtag relative inline-flex h-10 max-w-[240px] shrink-0 items-center gap-2 rounded-xl border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)] px-3 pr-4 text-[color:var(--talk-foreground-text-muted)]"
                        data-testid="talk-selected-chat-tag"
                      >
                        <MessageSquareText
                          className="size-4 shrink-0 text-[color:var(--talk-accent-button)]"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 truncate text-[12px] font-medium text-[color:var(--talk-foreground-text)]">
                          {chat.label}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${chat.label}`}
                          title={`Remove ${chat.label}`}
                          onClick={() => handleRemoveSelectedChat(chat.cardId)}
                          className="absolute -right-1 -top-1 inline-flex size-4 items-center justify-center rounded-full border border-[#2a3038] bg-[#3b444f] text-[#eef2f6] opacity-0 shadow-sm transition hover:bg-[#46515d] focus:opacity-100 group-hover/inputtag:opacity-100"
                        >
                          <X className="size-2.5" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                    {attachedFiles.map((file) => (
                      <span
                        key={file.relativePath}
                        title={file.relativePath}
                        className="group/inputtag relative inline-flex h-10 max-w-[240px] shrink-0 items-center gap-2 rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] px-3 pr-4 text-[color:var(--talk-foreground-text-muted)]"
                        data-testid="talk-attached-file-tag"
                      >
                        {file.type === 'directory' ? (
                          <FolderOpen
                            className="size-5 shrink-0 text-[color:var(--talk-accent-button)]"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                        ) : (
                          <WorkspaceFileIcon
                            path={file.relativePath}
                            className="size-5 shrink-0"
                            fallbackIconClassName="text-[color:var(--talk-input-icon-text)]"
                          />
                        )}
                        <span className="min-w-0 truncate text-[12px] font-medium text-[color:var(--talk-foreground-text)]">
                          {file.fileName}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${file.fileName}`}
                          title={`Remove ${file.fileName}`}
                          onClick={() => handleRemoveAttachedFile(file.relativePath)}
                          className="absolute -right-1 -top-1 inline-flex size-4 items-center justify-center rounded-full border border-[#2a3038] bg-[#3b444f] text-[#eef2f6] opacity-0 shadow-sm transition hover:bg-[#46515d] focus:opacity-100 group-hover/inputtag:opacity-100"
                        >
                          <X className="size-2.5" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                    {attachedImageFiles.map((file) => (
                      <span
                        key={file.id}
                        title={file.displayName}
                        className="group/inputtag relative inline-flex h-16 w-24 shrink-0 rounded-2xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] text-[color:var(--talk-foreground-text-muted)] shadow-[0_10px_22px_rgba(0,0,0,0.16)]"
                        data-testid="talk-attached-image-tag"
                      >
                        <ImagePreviewButton
                          appearanceMode={appearanceMode}
                          src={file.previewUrl}
                          name={file.displayName}
                          buttonClassName="h-full w-full cursor-zoom-in rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
                          imageClassName="h-full w-full rounded-2xl object-cover"
                        />
                        <button
                          type="button"
                          aria-label={`Remove ${file.displayName}`}
                          title={`Remove ${file.displayName}`}
                          onClick={() => handleRemoveAttachedImage(file.id)}
                          className="absolute -right-1 -top-1 inline-flex size-4 items-center justify-center rounded-full border border-[#2a3038] bg-[#3b444f] text-[#eef2f6] opacity-0 shadow-sm transition hover:bg-[#46515d] focus:opacity-100 group-hover/inputtag:opacity-100"
                        >
                          <X className="size-2.5" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                    {imageAttachmentBusy ? (
                      <span
                        className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-foreground-inner-background)] text-[color:var(--talk-foreground-text-muted)]"
                        data-testid="talk-attached-image-loading"
                      >
                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                      </span>
                    ) : null}
                    </div>
                  </div>
                </div>
            </form>
          </div>

          {!hallwayActive &&
          talkShowSuggestionPills &&
          (taskSuggestionsVisible || starterSuggestionsVisible) &&
          (ambientSuggestions.length > 0 || ambientSuggestionsLoading) ? (
            <TalkStarterSuggestionPills
              suggestions={ambientSuggestions}
              toolGroups={allGroups}
              disabled={composerBusy}
              loading={ambientSuggestionsLoading}
              visibleCount={
                taskSuggestionsVisible ? TALK_TASK_SUGGESTION_VISIBLE_COUNT : undefined
              }
              onSuggestionClick={handleAmbientSuggestionClick}
            />
          ) : null}
          </div>
        </div>

        {showTalkRightRail ? (
          <div className="absolute right-4 top-[62%] z-[60] flex -translate-y-1/2 flex-col gap-2">
            <TalkRightRailButton
              onClick={openSettings}
              ariaLabel="Open Talk settings"
              tooltip="Settings"
            >
              <Settings className="size-4" />
            </TalkRightRailButton>
            <TalkRightRailButton
              onClick={() => {
                stopHoldingDiscussionRef.current()
                setSidePanelView('instructions')
                setSettingsPanelOpen(true)
                setShortcutsPanelOpen(false)
              }}
              ariaLabel="Open instructions"
              tooltip="Instructions"
            >
              <ScrollText className="size-4" />
            </TalkRightRailButton>
            <TalkRightRailButton
              onClick={() => {
                updateShortcutsPanelOpen(!shortcutsPanelOpen)
              }}
              disabled={!savedTasksEnabled || savedTasks.length === 0}
              ariaLabel={shortcutsPanelOpen ? 'Hide shortcuts' : 'Show shortcuts'}
              tooltip={
                savedTasksEnabled && savedTasks.length > 0
                  ? 'Shortcuts'
                  : 'Shortcuts (none saved yet)'
              }
              pressed={shortcutsPanelOpen}
              className={
                shortcutsPanelOpen
                  ? 'text-[color:var(--talk-accent-text)]'
                  : undefined
              }
            >
              <Layers2 className="size-4" />
            </TalkRightRailButton>
          </div>
        ) : null}
        {showTalkPaletteControl ? (
          <div className="group/palette-hotspot absolute bottom-0 right-0 z-[60] size-20">
            <div
              className={`absolute bottom-3 right-3 transition duration-200 ${
                palettePanelOpen
                  ? 'pointer-events-auto translate-y-0 opacity-100'
                  : 'pointer-events-none translate-y-2 opacity-0 group-hover/palette-hotspot:pointer-events-auto group-hover/palette-hotspot:translate-y-0 group-hover/palette-hotspot:opacity-100 group-focus-within/palette-hotspot:pointer-events-auto group-focus-within/palette-hotspot:translate-y-0 group-focus-within/palette-hotspot:opacity-100'
              }`}
            >
              <TalkRightRailButton
                onClick={() => setPalettePanelOpen((current) => !current)}
                ariaLabel={
                  palettePanelOpen
                    ? 'Hide Talk color palette'
                    : 'Show Talk color palette'
                }
                tooltip="Prototype colors"
                pressed={palettePanelOpen}
                className={
                  palettePanelOpen
                    ? 'text-[color:var(--talk-accent-text)]'
                    : undefined
                }
              >
                <Palette className="size-4" />
              </TalkRightRailButton>
            </div>
          </div>
        ) : null}
        {showTalkPaletteControl && palettePanelOpen ? (
          <TalkPalettePanel
            initialBackground={
              prototypeBackgroundRef.current ??
              String(talkThemeStyle.background)
            }
            initialPalette={prototypePaletteRef.current}
            onClose={() => setPalettePanelOpen(false)}
            onBackgroundChange={(background) => {
              prototypeBackgroundRef.current = background
              talkRootRef.current?.style.setProperty('background', background)
            }}
            onColorChange={(id, color) => {
              prototypePaletteRef.current = {
                ...prototypePaletteRef.current,
                [id]: color,
              }
              talkRootRef.current?.style.setProperty(
                TALK_PROTOTYPE_PALETTE_CSS_VARIABLES[id],
                color,
              )
            }}
          />
        ) : null}
      </div>

      <TalkTaskPanel
        stageOpen={taskPanelStageOpen}
        stagePanelWidth={stagePanelWidth}
        stageBottomOffset={taskPanelBottomOffsetPx}
        composerDockHeight={taskComposerDockHeightPx}
        settingsPanelOpen={settingsPanelOpen}
        settingsPanelWidth={TALK_SETTINGS_PANEL_WIDTH_PX}
        settingsOpen={settingsPanelOpen}
        sidePanelView={sidePanelView}
        aiConnection={aiConnection}
        providerKeys={providerKeys}
        onSetProviderKey={onSetProviderKey}
        codexAuthStatus={codexAuthStatus}
        onSignOutChatGpt={onSignOutChatGpt}
        workspaceRoot={workspaceRoot}
        workspaceFiles={workspaceFiles}
        workspaceTitle={workspaceRoot ? workspaceTitle : 'No workspace'}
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
        fileOnStage={fileOnStage}
        fileViewerExpanded={fileViewerExpanded}
        fileWorkspaceRoot={workspaceRoot}
        openCard={openCard}
        openCardMetadataPending={Boolean(
          openCard && directRunMetadataPendingCardIds.has(openCard.cardId)
        )}
        openCardTools={openCardTools}
        availableToolGroups={taskPresentationToolGroups}
        taskTools={visibleTaskTools}
        taskInstructionSkills={visibleTaskInstructionSkills}
        openCardThread={openCardThread}
        taskSubmitScrollRequest={taskSubmitScrollRequest}
        chatSearchScrollTarget={chatSearchScrollTarget}
        onChatSearchScrollHandled={onChatSearchScrollHandled}
        task={visibleTask}
        taskPreparingDraft={taskPreparingDraft}
        taskVersion={taskVersion}
        taskDocument={taskDocument}
        taskDocumentLoading={taskDocumentLoading}
        taskStarting={taskStarting}
        saveTaskBusy={saveTaskState.status === 'creating'}
        saveTaskMessage={saveTaskState.message}
        saveTaskMessageTone={
          saveTaskState.status === 'saved'
            ? 'success'
            : saveTaskState.status === 'error'
              ? 'error'
              : 'idle'
        }
        thinking={thinking}
        onCloseFileView={handleCloseFileView}
        onCloseStage={handleCloseStage}
        onCloseSettings={() => setSettingsPanelOpen(false)}
        onBackToMarble={onClose}
        onResetThreadHistory={handleResetThreadHistory}
        onSetSelectedAiProvider={onSetSelectedAiProvider}
        onSetOpenAiApiKeyInput={onSetOpenAiApiKeyInput}
        onSetClaudeApiKeyInput={onSetClaudeApiKeyInput}
        onSetClaudeModelInput={onSetClaudeModelInput}
        onSaveAiConnection={onSaveAiConnection}
        onResetAiConnectionDraft={onResetAiConnectionDraft}
        onInstallAppUpdate={onInstallAppUpdate}
        onCreateWorkspace={onCreateWorkspace}
        onOpenWorkspace={handleOpenWorkspace}
        onSelectWorkspace={handleSelectWorkspace}
        onRenameWorkspace={onRenameWorkspace}
        onSetTalkTheme={onSetTalkTheme}
        onSetAppearanceMode={onSetAppearanceMode}
        onSetTalkShowIntroMessage={onSetTalkShowIntroMessage}
        onSetTalkShowSuggestionPills={onSetTalkShowSuggestionPills}
        onSetTalkShowHoldingWidget={onSetTalkShowHoldingWidget}
        onSetTalkShowMarbleOutputFiles={onSetTalkShowMarbleOutputFiles}
        onSetReasoningEffort={onSetReasoningEffort}
        onSetChatGptModel={onSetChatGptModel}
        onOpenFileOnStage={handleOpenFileOnStage}
        onDownloadFile={handleDownloadWorkspaceFile}
        onShowFileInFolder={handleShowWorkspaceFileInFolder}
        onDeleteFile={handleDeleteWorkspaceFileFromStage}
        onRenameFile={handleRenameWorkspaceFileFromStage}
        onFileViewerExpandedChange={setFileViewerExpanded}
        onSaveOpenTask={handleSaveOpenTask}
        onRemoveOpenTaskCard={handleRemoveOpenTaskCard}
        onTaskSubmitScrollComplete={clearTaskSubmitScrollRequest}
        onSubmitImageRefinement={handleSubmitTaskImageRefinement}
        onTaskDocumentChange={(nextDocument, compiledPrompt) => {
          setTaskDocument(nextDocument)
          setCompiledTaskPrompt(compiledPrompt)
        }}
        onDismissTask={handleDismissTask}
        onRunTask={() => void handleRunTaskClick()}
      />
    </div>
  )
}
