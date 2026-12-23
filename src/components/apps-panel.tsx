import {
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eraser,
  FolderOpen,
  LoaderCircle,
  Play,
  Plus,
  Square,
  TerminalSquare,
  X,
} from 'lucide-react'
import {
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type RefObject,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

import { AppGroupIcon } from './app-group-icon'
import { type FileContext, type OrbItem, type ToolGroup } from './apps-panel-model'
import {
  buildVisibleBreadcrumbs,
  buildWorkspaceTreeContext,
} from './files-panel-tree'
import { WorkspaceFileIcon } from './workspace-file-icon'
import { WorkspaceFileDeleteButton } from './workspace-file-delete-button'
import { ExpandableWorkflowInputPill } from '../workflow-inputs'
import { RunEventStream, type ProcessedItem } from './chat-event-stream'
import type { ChatSearchMatchTarget } from './chat-search'
import { findChatSearchScrollTargetElement } from './chat-search-scroll-target'
import { JumpToLatestButton } from './jump-to-latest-button'
import { useTypeToFocusComposer } from './use-type-to-focus-composer'
import {
  InstructionSlashMenu,
  SelectedInstructionTags,
} from './instruction-slash-picker'
import { useInstructionSlashPicker } from './use-instruction-slash-picker'
import { useAmbientSuggestionRotation } from './use-ambient-suggestion-rotation'
import {
  getScrollAreaBottomScrollTop,
  isScrollAreaScrolledToBottom,
} from '../lib/scroll-position'
import {
  type ArtifactImageRefinementRequest,
  type WorkflowArtifactImageRefinementRequest,
} from '../lib/artifact-image-refinement-prompt'
import { WorkflowPromptDocumentEditor } from './workflow-prompt-document-editor'
import { WorkflowPromptEditor } from './workflow-prompt-editor'
import {
  dataTransferHasFiles,
  extractDroppedFilePaths,
  useExternalFileDrop,
} from './use-external-file-drop'
import { AddWorkspaceFilesButton } from './add-workspace-files-button'
import {
  detectPromptKeywordsFallback,
  filterPromptKeywordsForContext,
  sanitizePromptKeywords,
} from '../lib/workflow-prompt-highlighting'
import { rewriteKnownBuiltinToolNamesInPrompt } from '../lib/workflow-builtins'
import {
  buildWorkflowPromptDocument,
  compileWorkflowPromptDocument,
  type WorkflowPromptDocument,
} from '../lib/workflow-prompt-document'
import { resolveWorkflowCardFileContexts } from '../lib/workflow-card-files'
import { filterAmbientWorkspaceFilesForIdeas } from '../lib/workspace-idea-context'
import {
  getWorkflowToolbarFallbackDescription,
  useWorkflowToolbarTooltipDescriptions,
  type WorkflowToolbarTooltipDescriptions,
} from './workflow-toolbar-tooltips'
import {
  MARBLE_OUTPUT_DIRECTORY,
  getWorkspacePathParent,
  isDirectMarbleOutputChildPath,
  isDirectTaskOutputFilePath,
  isTaskOutputNestedPath,
} from '../../shared/marble-output-paths.js'
import {
  FOCUSED_PROMPT_CONTEXT_RECONCILIATION_INSTRUCTION,
  FOCUSED_PROMPT_CONTEXT_RECONCILIATION_LABEL,
  joinWorkflowHiddenContexts,
} from './apps-panel-prompts'

const E2E_TEST_HOOKS_ENABLED = import.meta.env.VITE_MARBLEOS_E2E_TEST_HOOKS === '1'

const GUIDANCE_HIGHLIGHT_STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'any',
  'check',
  'do',
  'find',
  'for',
  'get',
  'give',
  'help',
  'i',
  'in',
  'is',
  'it',
  'local',
  'look',
  'me',
  'my',
  'of',
  'on',
  'please',
  'search',
  'show',
  'some',
  'that',
  'the',
  'this',
  'to',
  'up',
  'use',
  'want',
  'what',
  'with',
])

const WORKFLOW_SUGGESTION_COUNT = 3
const WORKFLOW_AMBIENT_SUGGESTION_COUNT = 8
const WORKFLOW_THREAD_AMBIENT_SUGGESTION_COUNT = 6
const WORKFLOW_CANVAS_AMBIENT_ROTATION_MS = 5600
const WORKFLOW_THREAD_AMBIENT_ROTATION_MS = 9600
const WORKFLOW_PROMPT_SUGGESTION_ROTATION_MS = 6200
const WORKFLOW_THREAD_SUBMIT_RESERVE_LINES = 6
const WORKFLOW_THREAD_SUBMIT_RESERVE_LINE_HEIGHT_PX = 24
const WORKFLOW_THREAD_SUBMIT_RESERVE_PX =
  WORKFLOW_THREAD_SUBMIT_RESERVE_LINES *
  WORKFLOW_THREAD_SUBMIT_RESERVE_LINE_HEIGHT_PX
const WORKFLOW_THREAD_IMAGE_CONTEXT_LIMIT = 16
const WORKFLOW_THREAD_IMAGE_CONTEXT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
])

type WorkflowThreadDraftImage = {
  id: string
  name: string
  dataUrl: string
  mimeType?: string
  width?: number
  height?: number
  byteSize?: number
  capturedAt?: string
  attachment: TalkModeAttachment
}

function isWorkflowThreadImageContextMimeType(mimeType: string) {
  return WORKFLOW_THREAD_IMAGE_CONTEXT_MIME_TYPES.has(mimeType.toLowerCase())
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read pasted image.'))
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
        return
      }

      reject(new Error('Could not read pasted image.'))
    }
    reader.readAsDataURL(file)
  })
}

function readDataUrlImageDimensions(dataUrl: string) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      resolve({
        width: image.naturalWidth,
        height: image.naturalHeight,
      })
    }
    image.onerror = () => reject(new Error('Could not read pasted image size.'))
    image.src = dataUrl
  })
}

async function buildWorkflowThreadDraftImage(file: File, index: number) {
  const dataUrl = await readFileAsDataUrl(file)
  const dimensions = await readDataUrlImageDimensions(dataUrl)
  const attachment = await window.marble.saveTalkAttachmentImage({
    data: await file.arrayBuffer(),
    name: file.name || undefined,
    mimeType: file.type,
  })
  const name = attachment.displayName || file.name || `Pasted image ${index + 1}`

  return {
    id: attachment.id,
    name,
    dataUrl,
    mimeType: attachment.mimeType || file.type,
    width: dimensions.width,
    height: dimensions.height,
    byteSize: attachment.byteSize || file.size,
    capturedAt: attachment.createdAt,
    attachment,
  } satisfies WorkflowThreadDraftImage
}

async function readWorkflowThreadHiddenImages(
  images: WorkflowThreadDraftImage[],
): Promise<CodexRunImageContext[]> {
  if (images.length === 0) {
    return []
  }

  const hiddenImages = await window.marble.readTalkAttachmentImages({
    attachments: images.map((image) => image.attachment),
  })

  return hiddenImages.map((hiddenImage, index) => {
    const draftImage = images[index]
    return {
      ...hiddenImage,
      displayName: hiddenImage.displayName || draftImage?.name,
      width: hiddenImage.width ?? draftImage?.width,
      height: hiddenImage.height ?? draftImage?.height,
    }
  })
}

function extractPastedWorkflowThreadImageFiles(
  event: ReactClipboardEvent<HTMLTextAreaElement>,
) {
  const files = Array.from(event.clipboardData.items)
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file))

  return files.filter((file) =>
    isWorkflowThreadImageContextMimeType(file.type),
  )
}

function clampWorkflowThreadScrollTop(
  scrollArea: HTMLDivElement,
  scrollTop: number,
) {
  return Math.min(
    getScrollAreaBottomScrollTop(scrollArea),
    Math.max(0, scrollTop),
  )
}

function getWorkflowThreadPromptReserveScrollTop({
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

  return clampWorkflowThreadScrollTop(
    scrollArea,
    promptBottomInsideScrollArea - visiblePromptBottom,
  )
}

function getWorkflowThreadElementScrollTop({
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

  return clampWorkflowThreadScrollTop(
    scrollArea,
    elementTopInsideScrollArea - topReservePx,
  )
}
const DISABLE_SAVE_BTN = true

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getThreadPromptEdits(
  turns: Array<{ promptEdits?: ScheduledTaskPromptEdit[] }>,
) {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const promptEdits = turns[index]?.promptEdits
    if (promptEdits && promptEdits.length > 0) {
      return promptEdits
    }
  }

  return [] as ScheduledTaskPromptEdit[]
}

function normalizeHighlightTerm(value: string) {
  return value.trim().toLowerCase()
}

function extractHighlightTerms(text: string) {
  const matches = text.toLowerCase().match(/[a-z0-9]+/g) ?? []
  const uniqueTerms = new Set<string>()

  for (const match of matches) {
    if (match.length < 3) continue
    if (GUIDANCE_HIGHLIGHT_STOPWORDS.has(match)) continue
    uniqueTerms.add(match)
  }

  return [...uniqueTerms]
}

function normalizeGuidanceText(text: string) {
  return text.trim()
}

function appendGuidanceHistory(
  current: WorkflowGuidanceEntry[],
  entry: WorkflowGuidanceEntry,
) {
  const text = normalizeGuidanceText(entry.text)
  if (!text) {
    return current
  }

  const nextEntry: WorkflowGuidanceEntry = {
    source: entry.source,
    text,
  }
  const lastEntry = current[current.length - 1]

  if (
    lastEntry &&
    lastEntry.source === nextEntry.source &&
    lastEntry.text === nextEntry.text
  ) {
    return current
  }

  return [...current, nextEntry]
}

function renderHighlightedText(text: string, terms: string[]) {
  if (!text || terms.length === 0) {
    return text
  }

  const pattern = new RegExp(`\\b(${terms.map(escapeRegExp).sort((a, b) => b.length - a.length).join('|')})\\b`, 'gi')
  const parts = text.split(pattern)

  if (parts.length === 1) {
    return text
  }

  const termSet = new Set(terms.map(normalizeHighlightTerm))

  return parts.map((part, index) =>
    termSet.has(normalizeHighlightTerm(part)) ? (
      <span key={`${part}-${index}`} className="text-[#86d98f]">
        {part}
      </span>
    ) : (
      part
    ),
  )
}

/* ------------------------------------------------------------------ */
/*  Workflow Card Helpers                                             */
/* ------------------------------------------------------------------ */

type WorkflowCard = AppWorkflowSuggestion & {
  /** Unique key for React (survives refills where labels might repeat). */
  uid: string
  /** Set to true when the card is being discarded (triggers fade-out). */
  discarding?: boolean
  /** App tags the user removed from this card even if they remain globally selected. */
  excludedAppIds?: string[]
  /** File tags the user removed from this card even if they remain globally selected. */
  excludedFilePaths?: string[]
  /** Set while a targeted card rewrite is running after tag removal. */
  regenerating?: boolean
}

type FocusedPromptContext = {
  selectedGroups: ToolGroup[]
  selectedGroupIds: string[]
  selectedFiles: FileContext[]
}

type ApplyGuidanceSuggestions = (
  guidanceText: string,
  source: WorkflowGuidanceEntry['source'],
  explicitContext?: FocusedPromptContext,
) => Promise<void>

type FocusedPromptInstructionOptions = Partial<FocusedPromptContext> & {
  refreshCards?: boolean
  contextReconciliation?: boolean
  guidanceText?: string | null
  statusText?: string | null
}

type FocusedPromptCardMetadata = Partial<
  Pick<WorkflowCard, 'label' | 'summary' | 'outputFolderName'>
>

type FocusedPromptDocumentResolution = {
  cacheKey: string
  document: WorkflowPromptDocument | null
}

let _cardUid = 0
function nextCardUid() {
  return 'wc-' + ++_cardUid
}

function toCards(suggestions: AppWorkflowSuggestion[]): WorkflowCard[] {
  return suggestions.map((suggestion) => ({ ...suggestion, uid: nextCardUid() }))
}

function constrainWorkflowSuggestionsToSelectedContext({
  suggestions,
  selectedGroupIds,
  selectedFiles,
}: {
  suggestions: AppWorkflowSuggestion[]
  selectedGroupIds: string[]
  selectedFiles: FileContext[]
}) {
  const selectedGroupIdSet = new Set(selectedGroupIds)
  const selectedFilePathSet = new Set(selectedFiles.map((file) => file.relativePath))

  return suggestions.map((suggestion) => {
    const appIds = (suggestion.appIds ?? []).filter((appId) => selectedGroupIdSet.has(appId))
    const filePaths = (suggestion.filePaths ?? []).filter((filePath) =>
      selectedFilePathSet.has(filePath),
    )

    return {
      ...suggestion,
      appIds: appIds.length > 0 ? appIds : selectedGroupIds,
      filePaths: filePaths.length > 0 ? filePaths : selectedFiles.map((file) => file.relativePath),
    }
  })
}

function toWorkflowSuggestion(card: AppWorkflowSuggestion): AppWorkflowSuggestion {
  return {
    label: card.label,
    summary: card.summary,
    outputFolderName: card.outputFolderName,
    prompt: card.prompt,
    appIds: card.appIds,
    filePaths: card.filePaths,
  }
}

function buildFocusedPromptCardMetadata(
  result: ApplyWorkflowPromptTemplateSuggestionResult,
): FocusedPromptCardMetadata {
  return {
    ...(result.label?.trim() ? { label: result.label.trim() } : {}),
    ...(result.summary?.trim() ? { summary: result.summary.trim() } : {}),
    ...(result.outputFolderName?.trim()
      ? { outputFolderName: result.outputFolderName.trim() }
      : {}),
  }
}

function dedupeFileContexts(files: FileContext[]) {
  const seen = new Set<string>()
  const result: FileContext[] = []

  for (const file of files) {
    if (!file.relativePath || seen.has(file.relativePath)) {
      continue
    }

    seen.add(file.relativePath)
    result.push(file)
  }

  return result
}

function upsertFileContexts(current: FileContext[], files: FileContext[]) {
  const byPath = new Map(current.map((file) => [file.relativePath, file]))

  for (const file of files) {
    if (!file.relativePath || !file.fileName) {
      continue
    }

    byPath.set(file.relativePath, {
      ...(byPath.get(file.relativePath) ?? {}),
      ...file,
    })
  }

  return [...byPath.values()]
}

function getWorkflowCardAssociatedFiles({
  card,
  selectedFiles,
  workspaceContextFiles,
}: {
  card:
    | (Pick<AppWorkflowSuggestion, 'filePaths'> & {
        excludedFilePaths?: string[]
      })
    | null
  selectedFiles: FileContext[]
  workspaceContextFiles: FileContext[]
}) {
  if (!card) {
    return []
  }

  return dedupeFileContexts(
    resolveWorkflowCardFileContexts({
      card,
      selectedFiles,
      workspaceContextFiles,
    }),
  )
}

function buildPromptDocumentCacheKey({
  cardUid,
  prompt,
  servicesKey,
  memoryKey,
}: {
  cardUid: string | null
  prompt: string
  servicesKey: string
  memoryKey: string
}) {
  return `${cardUid ?? ''}\u0000${prompt}\u0000${servicesKey}\u0000${memoryKey}`
}

function buildMemoryContextCacheKey(memoryContext?: MarbleMemoryContext) {
  const global = memoryContext?.global
  const workspace = memoryContext?.workspace
  const talkTranscriptGlobal = memoryContext?.talkTranscriptGlobal
  const talkTranscriptWorkspace = memoryContext?.talkTranscriptWorkspace
  return [
    global?.source ?? '',
    global?.updatedAt ?? '',
    global?.text ?? '',
    workspace?.source ?? '',
    workspace?.updatedAt ?? '',
    workspace?.text ?? '',
    talkTranscriptGlobal?.source ?? '',
    talkTranscriptGlobal?.updatedAt ?? '',
    talkTranscriptGlobal?.text ?? '',
    talkTranscriptWorkspace?.source ?? '',
    talkTranscriptWorkspace?.updatedAt ?? '',
    talkTranscriptWorkspace?.text ?? '',
    memoryContext?.effectiveText ?? '',
  ].join('\u0000')
}



const MARBLE_GROUP_DRAG_MIME = 'application/x-marble-group'
const MARBLE_ERASER_DRAG_MIME = 'application/x-marble-eraser'
const WORKFLOW_CARD_UID_ATTRIBUTE = 'data-workflow-card-uid'

function dataTransferIncludesType(dataTransfer: DataTransfer | null, type: string) {
  if (!dataTransfer) {
    return false
  }

  const normalizedType = type.toLowerCase()
  return Array.from(dataTransfer.types).some(
    (candidate) => candidate.toLowerCase() === normalizedType,
  )
}

function dataTransferSupportsWorkflowAttach(dataTransfer: DataTransfer | null) {
  return (
    dataTransferIncludesType(dataTransfer, MARBLE_GROUP_DRAG_MIME) ||
    dataTransferIncludesType(dataTransfer, 'application/x-marble-file')
  )
}

function parseDroppedWorkflowFile(dataTransfer: DataTransfer | null) {
  if (!dataTransfer) {
    return null
  }

  const fileData = dataTransfer.getData('application/x-marble-file')
  if (!fileData) {
    return null
  }

  try {
    const parsed = JSON.parse(fileData) as FileContext
    if (!parsed.relativePath || !parsed.fileName) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function getDroppedWorkflowGroupId(dataTransfer: DataTransfer | null) {
  if (!dataTransfer) {
    return null
  }

  const groupId =
    dataTransfer.getData(MARBLE_GROUP_DRAG_MIME) ||
    dataTransfer.getData('text/plain')
  return groupId.trim() || null
}

function isPointInsideElement(element: HTMLElement | null, clientX: number, clientY: number) {
  if (!element || !Number.isFinite(clientX) || !Number.isFinite(clientY)) {
    return false
  }

  const rect = element.getBoundingClientRect()
  return (
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  )
}

function blurFocusedWorkflowDragSource() {
  const activeElement = document.activeElement
  if (!(activeElement instanceof HTMLElement)) {
    return
  }

  const dragSource = activeElement.closest('[draggable="true"]')
  if (!(dragSource instanceof HTMLElement)) {
    return
  }

  window.setTimeout(() => {
    if (document.activeElement === activeElement) {
      activeElement.blur()
    }
  }, 0)
}

function focusWorkflowDropTargetAfterDrag(target: HTMLElement | null) {
  window.setTimeout(() => {
    if (!target?.isConnected) {
      return
    }

    target.focus({ preventScroll: true })
  }, 0)
}

function settleWorkflowDropFocus(target: HTMLElement | null) {
  blurFocusedWorkflowDragSource()
  focusWorkflowDropTargetAfterDrag(target)
}

function findWorkflowCardUidAtPoint(clientX: number, clientY: number) {
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) {
    return null
  }

  const target = document.elementFromPoint(clientX, clientY)
  const card = target?.closest(`[${WORKFLOW_CARD_UID_ATTRIBUTE}]`)
  return card instanceof HTMLElement ? card.getAttribute(WORKFLOW_CARD_UID_ATTRIBUTE) : null
}

/* ------------------------------------------------------------------ */
/*  WorkflowIdeaCanvas                                                 */
/* ------------------------------------------------------------------ */

function buildCanvasAppIdFromIds(groupIds: string[]) {
  const ids = Array.from(new Set(groupIds.filter(Boolean))).sort()

  return ids.join('+')
}

function buildCanvasAppId(groups: Array<{ id: string }>) {
  return buildCanvasAppIdFromIds(groups.map((group) => group.id))
}

function getCanvasAppIdParts(appId: string | null | undefined) {
  return typeof appId === 'string' && appId.trim()
    ? appId.split('+').map((id) => id.trim()).filter(Boolean)
    : []
}

function getGroupsFromCanvasAppId(
  appId: string | null | undefined,
  groupMap: Map<string, ToolGroup>,
) {
  return getCanvasAppIdParts(appId)
    .map((groupId) => groupMap.get(groupId))
    .filter((group): group is ToolGroup => Boolean(group))
}

function uniqueToolGroups(groups: ToolGroup[]) {
  const seen = new Set<string>()
  const unique: ToolGroup[] = []

  for (const group of groups) {
    if (seen.has(group.id)) {
      continue
    }

    seen.add(group.id)
    unique.push(group)
  }

  return unique
}

function extractAssistantResponseFromEvents(events: ProcessedItem[]) {
  return events
    .filter(
      (item): item is Extract<ProcessedItem, { kind: 'assistant-message' }> =>
        item.kind === 'assistant-message',
    )
    .map((item) => item.message.trim())
    .filter(Boolean)
    .join('\n\n')
}

function logWorkflowThreadDraftRendererEvent(event: string, context: Record<string, unknown>) {
  if (typeof window === 'undefined' || !window.marble?.logRendererEvent) {
    return
  }

  try {
    window.marble.logRendererEvent({
      level: 'info',
      message: `workflow-thread-draft.${event}`,
      context,
      href: window.location.href,
      timestamp: new Date().toISOString(),
    })
  } catch {
    // Logging must not affect drag/drop or draft generation.
  }
}

const CARD_ERASE_REFILL_DELAY_MS = 900
const TOOLBAR_ERASER_TOOLTIP_KEY = '__toolbar_eraser__'
const ENABLE_WORKFLOW_TOOLBAR_ERASER = false

type ToolbarTooltipAnchorRect = {
  top: number
  left: number
  height: number
}

type ToolbarTooltipState = {
  key: string
  anchorRect: ToolbarTooltipAnchorRect
}

function getToolbarTooltipAnchorRect(element: HTMLElement): ToolbarTooltipAnchorRect {
  const rect = element.getBoundingClientRect()
  return {
    top: rect.top,
    left: rect.left,
    height: rect.height,
  }
}

function buildWorkflowCapabilityPayload(groups: ToolGroup[]) {
  return groups.map((group) => ({
    id: group.id,
    name: group.name,
    tools: group.tools.map((tool) => ({
      ...(typeof tool.name === 'string' && tool.name.trim() ? { name: tool.name } : {}),
      ...(typeof tool.displayName === 'string' && tool.displayName.trim()
        ? { displayName: tool.displayName }
        : {}),
      description: tool.description,
    })),
  }))
}

function WorkflowAppToolbar({
  pantryGroups,
  selectedGroupIdSet,
  hideSelectedGroups = false,
  dimWhenIdle = false,
  draggingGroupId,
  onDraggingGroupIdChange,
  onGroupClick,
  onGroupDragEnd,
  scrollAreaRef,
  scrollbarVisible,
  scrollbarMetrics,
  onScroll,
  eraserDragging = false,
  onEraserDragStart,
  onEraserDragEnd,
  tooltipDescriptions = {},
  tooltipsEnabled = true,
}: {
  pantryGroups: ToolGroup[]
  selectedGroupIdSet: Set<string>
  hideSelectedGroups?: boolean
  dimWhenIdle?: boolean
  draggingGroupId: string | null
  onDraggingGroupIdChange: (groupId: string | null) => void
  onGroupClick: (group: ToolGroup) => void
  onGroupDragEnd: (group: ToolGroup, event: ReactDragEvent<HTMLButtonElement>) => void
  scrollAreaRef: RefObject<HTMLDivElement | null>
  scrollbarVisible: boolean
  scrollbarMetrics: {
    enabled: boolean
    height: number
    offset: number
  }
  onScroll: () => void
  eraserDragging?: boolean
  onEraserDragStart?: (event: ReactDragEvent<HTMLButtonElement>) => void
  onEraserDragEnd?: (event: ReactDragEvent<HTMLButtonElement>) => void
  tooltipDescriptions?: WorkflowToolbarTooltipDescriptions
  tooltipsEnabled?: boolean
}) {
  const eraserDraggable =
    ENABLE_WORKFLOW_TOOLBAR_ERASER && Boolean(onEraserDragStart && onEraserDragEnd)
  const [activeTooltip, setActiveTooltip] = useState<ToolbarTooltipState | null>(null)
  const showToolbarTooltip = useCallback(
    (key: string, element: HTMLElement) => {
      if (!tooltipsEnabled) {
        return
      }

      setActiveTooltip({
        key,
        anchorRect: getToolbarTooltipAnchorRect(element),
      })
    },
    [tooltipsEnabled],
  )
  const hideToolbarTooltip = useCallback(() => {
    setActiveTooltip(null)
  }, [])
  const handleToolbarScroll = useCallback(() => {
    hideToolbarTooltip()
    onScroll()
  }, [hideToolbarTooltip, onScroll])
  const activeTooltipContent = useMemo(() => {
    if (!activeTooltip || !tooltipsEnabled) {
      return null
    }

    if (activeTooltip.key === TOOLBAR_ERASER_TOOLTIP_KEY) {
      return {
        title: 'Eraser',
        description: 'Removes cards or tools.',
        anchorRect: activeTooltip.anchorRect,
      }
    }

    const group = pantryGroups.find((candidate) => candidate.id === activeTooltip.key)
    if (!group) {
      return null
    }

    return {
      title: group.name,
      description:
        tooltipDescriptions[group.id] ||
        getWorkflowToolbarFallbackDescription(group),
      anchorRect: activeTooltip.anchorRect,
    }
  }, [activeTooltip, pantryGroups, tooltipDescriptions, tooltipsEnabled])

  return (
    <div
      className={`flex min-h-0 w-[52px] shrink-0 flex-col items-center overflow-hidden py-2 ${
        dimWhenIdle
          ? 'opacity-80 transition-opacity hover:opacity-100 focus-within:opacity-100'
          : ''
      }`}
    >
      {eraserDraggable ? (
        <>
          <div className="mb-1 shrink-0 px-1.5">
            <button
              type="button"
              aria-label="Eraser"
              draggable={eraserDraggable}
              onPointerEnter={(event) =>
                showToolbarTooltip(TOOLBAR_ERASER_TOOLTIP_KEY, event.currentTarget)
              }
              onPointerLeave={hideToolbarTooltip}
              onFocus={(event) =>
                showToolbarTooltip(TOOLBAR_ERASER_TOOLTIP_KEY, event.currentTarget)
              }
              onBlur={hideToolbarTooltip}
              onDragStart={(event) => {
                hideToolbarTooltip()
                onEraserDragStart?.(event)
              }}
              onDragEnd={(event) => {
                hideToolbarTooltip()
                onEraserDragEnd?.(event)
              }}
              className={`flex size-9 items-center justify-center rounded-xl border transition ${
                eraserDragging
                  ? 'border-[#b98a72] bg-[rgba(120,74,57,0.3)] text-[#f0c6b2]'
                  : 'border-white/8 bg-white/5 text-[#c0cad4] hover:bg-white/8'
              }`}
            >
              <Eraser className="size-4" />
            </button>
          </div>
          <div className="my-1 h-px w-6 bg-white/8" />
        </>
      ) : null}
      <div className="relative mt-1 min-h-0 flex-1 self-stretch">
        <div
          ref={scrollAreaRef}
          className="toolbar-scroll-area h-full overflow-y-auto overscroll-contain px-1.5"
          onScroll={handleToolbarScroll}
        >
          <div className="flex flex-col items-center gap-1.5 pb-1">
            {pantryGroups
              .filter((group) => !hideSelectedGroups || !selectedGroupIdSet.has(group.id))
              .map((group) => {
              const selected = selectedGroupIdSet.has(group.id)
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-label={group.name}
                  title={group.name}
                  data-testid="workflow-toolbar-app"
                  data-app-id={group.id}
                  data-app-name={group.name}
                  draggable={!selected}
                  onPointerEnter={(event) =>
                    showToolbarTooltip(group.id, event.currentTarget)
                  }
                  onPointerLeave={hideToolbarTooltip}
                  onFocus={(event) =>
                    showToolbarTooltip(group.id, event.currentTarget)
                  }
                  onBlur={hideToolbarTooltip}
                  onClick={() => {
                    hideToolbarTooltip()
                    onGroupClick(group)
                  }}
                  onDragStart={(event) => {
                    hideToolbarTooltip()
                    onDraggingGroupIdChange(group.id)
                    event.dataTransfer.effectAllowed = 'copy'
                    event.dataTransfer.setData(MARBLE_GROUP_DRAG_MIME, group.id)
                    event.dataTransfer.setData('text/plain', group.id)
                  }}
                  onDragEnd={(event) => {
                    hideToolbarTooltip()
                    onDraggingGroupIdChange(null)
                    onGroupDragEnd(group, event)
                  }}
                  className={`relative flex size-9 items-center justify-center rounded-xl border transition ${
                    selected
                      ? 'border-[#396744] bg-[#1d3324] text-[#c2ebca]'
                      : draggingGroupId === group.id
                          ? 'border-white/12 bg-[rgba(255,255,255,0.06)] opacity-50'
                          : 'border-white/6 bg-[rgba(255,255,255,0.04)] text-[#c0cad4] hover:border-white/12 hover:bg-[rgba(255,255,255,0.07)]'
                  }`}
                >
                  <AppGroupIcon
                    name={group.name}
                    iconUrl={group.iconUrl}
                    iconName={group.iconName}
                    className="size-5 rounded-sm object-contain"
                  />
                </button>
              )
            })}
          </div>
        </div>
        {scrollbarMetrics.enabled ? (
          <div
            aria-hidden="true"
            className={`toolbar-scrollbar-thumb ${
              scrollbarVisible ? 'toolbar-scrollbar-thumb--visible' : ''
            }`}
            style={{
              height: `${scrollbarMetrics.height}px`,
              transform: `translateY(${scrollbarMetrics.offset}px)`,
            }}
          />
        ) : null}
      </div>
      {activeTooltipContent && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="tooltip"
              className="pointer-events-none fixed z-[9999] w-[260px] rounded-md border border-white/8 bg-[#161a1f] px-[25px] py-4 text-white"
              style={{
                left: `${activeTooltipContent.anchorRect.left - 8}px`,
                top: `${
                  activeTooltipContent.anchorRect.top +
                  activeTooltipContent.anchorRect.height / 2
                }px`,
                transform: 'translate(-100%, -50%)',
              }}
            >
              <p className="text-[13px] font-semibold leading-5 text-white">
                {activeTooltipContent.title}
              </p>
              {activeTooltipContent.description ? (
                <p className="mt-2 text-[12px] leading-5 text-[#d4d8dd]">
                  {activeTooltipContent.description}
                </p>
              ) : null}
              <span className="absolute right-[-5px] top-1/2 size-2.5 -translate-y-1/2 rotate-45 border-r border-t border-white/8 bg-[#161a1f]" />
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}

const MemoizedWorkflowAppToolbar = memo(WorkflowAppToolbar)

function WorkflowThreadView({
  aiReady,
  onConnectAi,
  activeThread,
  pantryGroups,
  pantryGroupMap,
  memoryContext,
  workspaceContext,
  fileContextMap,
  workspaceRoot,
  workspaceFiles,
  toolGroups,
  onOpenWorkspacePath,
  onDropExternalFiles,
  onContinueThread,
  onStopThread,
  onSubmitImageRefinement,
  onBackFromWorkflowThread,
  draggingGroupId,
  onDraggingGroupIdChange,
  getThreadScrollTop,
  saveThreadScrollTop,
  toolbarScrollAreaRef,
  toolbarScrollbarVisible,
  toolbarScrollbarMetrics,
  onToolbarScroll,
  canvasFiles,
  chatSearchScrollTarget,
  onChatSearchScrollHandled,
  tooltipsEnabled = true,
}: {
  aiReady: boolean
  onConnectAi: () => void
  activeThread: WorkflowIdeaCanvasProps['workflowThreads'][number]
  pantryGroups: ToolGroup[]
  pantryGroupMap: Map<string, ToolGroup>
  memoryContext?: MarbleMemoryContext
  workspaceContext: GenerateWorkflowAmbientSuggestionsInput['workspaceContext']
  fileContextMap: Map<string, FileContext>
  workspaceRoot?: string | null
  workspaceFiles: WorkspaceEntry[]
  toolGroups: ToolGroup[]
  onOpenWorkspacePath?: (path: string) => void
  onDropExternalFiles?: WorkflowIdeaCanvasProps['onDropExternalFiles']
  onContinueThread: WorkflowIdeaCanvasProps['onContinueThread']
  onStopThread: WorkflowIdeaCanvasProps['onStopThread']
  onSubmitImageRefinement: WorkflowIdeaCanvasProps['onSubmitImageRefinement']
  onBackFromWorkflowThread: () => void
  draggingGroupId: string | null
  onDraggingGroupIdChange: (groupId: string | null) => void
  getThreadScrollTop: (threadId: string) => number | null
  saveThreadScrollTop: (threadId: string, scrollTop: number) => void
  toolbarScrollAreaRef: RefObject<HTMLDivElement | null>
  toolbarScrollbarVisible: boolean
  toolbarScrollbarMetrics: {
    enabled: boolean
    height: number
    offset: number
  }
  onToolbarScroll: () => void
  canvasFiles?: WorkflowIdeaCanvasProps['canvasFiles']
  chatSearchScrollTarget?: ChatSearchMatchTarget | null
  onChatSearchScrollHandled?: (target: ChatSearchMatchTarget) => void
  tooltipsEnabled?: boolean
}) {
  const [threadReply, setThreadReply] = useState('')
  const [threadDraftGroupIds, setThreadDraftGroupIds] = useState<string[]>([])
  const [threadDraftFiles, setThreadDraftFiles] = useState<FileContext[]>([])
  const [threadDraftImages, setThreadDraftImages] = useState<
    WorkflowThreadDraftImage[]
  >([])
  const [threadDraftLoading, setThreadDraftLoading] = useState(false)
  const [threadDraftError, setThreadDraftError] = useState<string | null>(null)
  const [threadStopBusy, setThreadStopBusy] = useState(false)
  const [threadDropHover, setThreadDropHover] = useState(false)
  const [threadComposerPulsing, setThreadComposerPulsing] = useState(false)
  const [threadAmbientSuggestions, setThreadAmbientSuggestions] = useState<
    WorkflowAmbientSuggestion[]
  >([])
  const [threadDraftInstructions, setThreadDraftInstructions] = useState<
    CodexSkillSummary[]
  >([])
  const [threadJumpToLatestVisible, setThreadJumpToLatestVisible] = useState(false)

  const threadDraftSeqRef = useRef(0)
  const threadAmbientSuggestionSeqRef = useRef(0)
  const threadTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const threadDropTargetRef = useRef<HTMLDivElement | null>(null)
  const threadScrollAreaRef = useRef<HTMLDivElement | null>(null)
  const threadComposerPulseTimerRef = useRef<number | null>(null)
  const threadScrollRestoreFrameRef = useRef<number | null>(null)
  const threadScrollRestoreReleaseFrameRef = useRef<number | null>(null)
  const threadSubmitScrollFrameRef = useRef<number | null>(null)
  const threadChatSearchScrollFrameRef = useRef<number | null>(null)
  const threadChatSearchScrollObserverRef = useRef<MutationObserver | null>(null)
  const threadScrollRestoringRef = useRef(false)
  const pendingThreadSubmitScrollRef = useRef<{
    threadId: string
    minTurnCount: number
  } | null>(null)

  useTypeToFocusComposer(threadTextareaRef)

  const attachThreadDraftInstruction = useCallback((skill: CodexSkillSummary) => {
    setThreadDraftInstructions((current) =>
      current.some((entry) => entry.name === skill.name)
        ? current
        : [...current, skill],
    )
  }, [])
  const removeThreadDraftInstruction = useCallback((skillName: string) => {
    setThreadDraftInstructions((current) =>
      current.filter((skill) => skill.name !== skillName),
    )
  }, [])
  const instructionPicker = useInstructionSlashPicker({
    enabled: true,
    value: threadReply,
    selectedInstructions: threadDraftInstructions,
    textareaRef: threadTextareaRef,
    onValueChange: setThreadReply,
    onAttach: attachThreadDraftInstruction,
    onTextChange: () => {
      setThreadDraftError(null)
    },
    testId: 'workflow-thread-instruction-menu',
  })
  const clearThreadInstructionPicker = instructionPicker.clear

  const activeThreadGroupIds = useMemo(
    () => getCanvasAppIdParts(activeThread.appId),
    [activeThread.appId],
  )
  const activeThreadGroups = useMemo(
    () => getGroupsFromCanvasAppId(activeThread.appId, pantryGroupMap),
    [activeThread.appId, pantryGroupMap],
  )
  const threadDraftGroups = useMemo(
    () =>
      threadDraftGroupIds
        .map((groupId) => pantryGroupMap.get(groupId))
        .filter((group): group is ToolGroup => Boolean(group)),
    [pantryGroupMap, threadDraftGroupIds],
  )
  const threadDraftLoadingGroup = threadDraftGroups.at(-1) ?? null
  const threadDraftGroupIdSet = useMemo(
    () => new Set(threadDraftGroupIds),
    [threadDraftGroupIds],
  )
  const threadCombinedAppId = useMemo(
    () => buildCanvasAppIdFromIds([...activeThreadGroupIds, ...threadDraftGroupIds]),
    [activeThreadGroupIds, threadDraftGroupIds],
  )
  const threadPromptEdits = useMemo(
    () => getThreadPromptEdits(activeThread.turns),
    [activeThread.turns],
  )
  const threadSuggestionGroups = useMemo(
    () => uniqueToolGroups([...activeThreadGroups, ...threadDraftGroups]),
    [activeThreadGroups, threadDraftGroups],
  )
  const threadSuggestionPayload = useMemo(
    () => buildWorkflowCapabilityPayload(threadSuggestionGroups),
    [threadSuggestionGroups],
  )
  const threadAvailableGroupsPayload = useMemo(
    () => buildWorkflowCapabilityPayload(pantryGroups),
    [pantryGroups],
  )
  const threadCurrentSuggestions = useMemo<AppWorkflowSuggestion[]>(
    () => [
      {
        label: activeThread.label,
        summary: `Task thread with ${activeThread.turns.length} turn${
          activeThread.turns.length === 1 ? '' : 's'
        }.`,
        prompt: activeThread.prompt,
        appIds: activeThreadGroupIds,
      },
    ],
    [activeThread.label, activeThread.prompt, activeThread.turns.length, activeThreadGroupIds],
  )
  const threadConversationHistoryKey = activeThread.turns
    .slice(-3)
    .map((turn) => [
      turn.status,
      turn.prompt,
      extractAssistantResponseFromEvents(turn.events).slice(0, 1600),
    ].join('\u0001'))
    .join('\u0000')
  const threadConversationHistory = useMemo(
    () => {
      const entries: WorkflowGuidanceEntry[] = []
      for (const item of threadConversationHistoryKey.split('\u0000').filter(Boolean)) {
        const [, prompt = '', assistantResponse = ''] = item.split('\u0001')
        if (prompt) {
          entries.push({
            source: 'text',
            text: `Recent thread prompt: ${prompt}`,
          })
        }
        if (assistantResponse) {
          entries.push({
            source: 'text',
            text: `Assistant response: ${assistantResponse}`,
          })
        }
      }
      return entries
    },
    [threadConversationHistoryKey],
  )
  const threadToolbarTooltipDescriptions = useWorkflowToolbarTooltipDescriptions({
    groups: pantryGroups,
    current: threadCurrentSuggestions,
    guidanceHistory: threadConversationHistory,
    enabled: aiReady && tooltipsEnabled && threadCurrentSuggestions.length > 0,
  })

  const triggerThreadComposerPulse = useCallback(() => {
    if (threadComposerPulseTimerRef.current) {
      window.clearTimeout(threadComposerPulseTimerRef.current)
    }

    setThreadComposerPulsing(false)
    window.requestAnimationFrame(() => {
      setThreadComposerPulsing(true)
      threadComposerPulseTimerRef.current = window.setTimeout(() => {
        setThreadComposerPulsing(false)
        threadComposerPulseTimerRef.current = null
      }, 950)
    })
  }, [])

  const draftThreadReplyForGroupIds = useCallback(
    async (
      draftGroupIds: string[],
      options: {
        draftInstruction?: string
        includeActiveThreadGroups?: boolean
      } = {},
    ) => {
      if (!aiReady) {
        onConnectAi()
        return
      }
      const draftInstruction = options.draftInstruction?.trim() ?? ''
      const draftGroups = draftGroupIds
        .map((groupId) => pantryGroupMap.get(groupId))
        .filter((group): group is ToolGroup => Boolean(group))
      const selectedApps = draftGroups.map((group) => ({
        id: group.id,
        name: group.name,
      }))

      if (selectedApps.length === 0 && !draftInstruction) {
        return
      }

      const requestId = ++threadDraftSeqRef.current
      const contextGroups =
        options.includeActiveThreadGroups === false ? [] : activeThreadGroups
      const threadGroups = uniqueToolGroups([
        ...contextGroups,
        ...draftGroups,
      ])

      logWorkflowThreadDraftRendererEvent('request', {
        requestId,
        threadId: activeThread.id,
        threadLabel: activeThread.label,
        activeThreadAppId: activeThread.appId,
        draftGroupIds,
        draftInstruction,
        includeActiveThreadGroups: options.includeActiveThreadGroups !== false,
        selectedApps,
        threadGroupIds: threadGroups.map((group) => group.id),
        threadGroupNames: threadGroups.map((group) => group.name),
        turnCount: activeThread.turns.length,
        currentPromptLength: activeThread.prompt.length,
      })

      setThreadDraftLoading(true)
      setThreadDraftError(null)

      try {
        const result = await window.marble.draftWorkflowThreadAppExtension({
          label: activeThread.label,
          initialPrompt: activeThread.turns[0]?.prompt ?? activeThread.prompt,
          currentPrompt: activeThread.prompt,
          turns: activeThread.turns.map((turn) => ({
            prompt: turn.prompt,
            assistantResponse: extractAssistantResponseFromEvents(turn.events),
          })),
          selectedApps,
          services: threadGroups.map((group) => group.name),
          groups: buildWorkflowCapabilityPayload(threadGroups),
          draftInstruction,
          memoryContext,
        })

        if (requestId !== threadDraftSeqRef.current) {
          logWorkflowThreadDraftRendererEvent('stale-response', {
            requestId,
            latestRequestId: threadDraftSeqRef.current,
            draftGroupIds,
            selectedApps,
          })
          return
        }

        const nextPrompt = result.prompt.trim()
        if (!nextPrompt) {
          throw new Error('Could not draft a task follow-up for that selection.')
        }

        setThreadReply(nextPrompt)
        triggerThreadComposerPulse()
        logWorkflowThreadDraftRendererEvent('response', {
          requestId,
          source: result.source,
          draftGroupIds,
          selectedApps,
          promptLength: nextPrompt.length,
          promptPreview: nextPrompt.slice(0, 400),
        })
      } catch (error) {
        if (requestId === threadDraftSeqRef.current) {
          setThreadDraftError(
            error instanceof Error
              ? error.message
              : 'Could not draft a task follow-up for that selection.',
          )
          logWorkflowThreadDraftRendererEvent('error', {
            requestId,
            draftGroupIds,
            selectedApps,
            error: error instanceof Error ? error.message : String(error),
          })
        }
      } finally {
        if (requestId === threadDraftSeqRef.current) {
          setThreadDraftLoading(false)
        }
      }
    },
    [
      activeThread,
      activeThreadGroups,
      aiReady,
      onConnectAi,
      memoryContext,
      pantryGroupMap,
      triggerThreadComposerPulse,
    ],
  )

  const addThreadDraftGroup = useCallback(
    (groupId: string, source = 'unknown') => {
      const group = pantryGroupMap.get(groupId)
      if (!group) {
        logWorkflowThreadDraftRendererEvent('ignored-unknown-group', {
          source,
          groupId,
          threadId: activeThread.id,
        })
        return
      }

      setThreadDraftGroupIds((current) => {
        if (current.includes(groupId)) {
          logWorkflowThreadDraftRendererEvent('ignored-duplicate-group', {
            source,
            groupId,
            groupName: group.name,
            currentGroupIds: current,
            threadId: activeThread.id,
          })
          return current
        }

        const next = [...current, groupId]
        logWorkflowThreadDraftRendererEvent('add-group', {
          source,
          groupId,
          groupName: group.name,
          previousGroupIds: current,
          nextGroupIds: next,
          threadId: activeThread.id,
          threadLabel: activeThread.label,
        })
        void draftThreadReplyForGroupIds(next)
        return next
      })
    },
    [activeThread.id, activeThread.label, draftThreadReplyForGroupIds, pantryGroupMap],
  )

  const addThreadDraftFiles = useCallback(
    (files: FileContext[]) => {
      const validFiles = files.filter((file) => file.relativePath && file.fileName)
      if (validFiles.length === 0) {
        return
      }

      setThreadDraftFiles((current) => upsertFileContexts(current, validFiles))
      triggerThreadComposerPulse()
    },
    [triggerThreadComposerPulse],
  )

  const removeThreadDraftFile = useCallback((relativePath: string) => {
    setThreadDraftFiles((current) =>
      current.filter((file) => file.relativePath !== relativePath),
    )
  }, [])

  const addThreadDraftImageFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) {
        return
      }

      setThreadDraftError(null)

      try {
        const remainingSlots =
          WORKFLOW_THREAD_IMAGE_CONTEXT_LIMIT - threadDraftImages.length
        if (remainingSlots <= 0) {
          setThreadDraftError(
            `Attach up to ${WORKFLOW_THREAD_IMAGE_CONTEXT_LIMIT} images per message.`,
          )
          return
        }

        const filesToAttach = files.slice(0, remainingSlots)
        const nextImages = await Promise.all(
          filesToAttach.map((file, index) =>
            buildWorkflowThreadDraftImage(
              file,
              threadDraftImages.length + index,
            ),
          ),
        )

        setThreadDraftImages((current) => {
          return [...current, ...nextImages].slice(
            0,
            WORKFLOW_THREAD_IMAGE_CONTEXT_LIMIT,
          )
        })

        if (nextImages.length > 0) {
          triggerThreadComposerPulse()
          window.requestAnimationFrame(() => {
            threadTextareaRef.current?.focus()
          })
        }

        if (files.length > filesToAttach.length) {
          setThreadDraftError(
            `Attach up to ${WORKFLOW_THREAD_IMAGE_CONTEXT_LIMIT} images per message.`,
          )
        }

        console.info('Attached pasted task thread images.', {
          threadId: activeThread.id,
          pastedImageCount: files.length,
          acceptedImageCount: nextImages.length,
        })
      } catch (error) {
        setThreadDraftError(
          error instanceof Error ? error.message : 'Could not attach pasted image.',
        )
      }
    },
    [activeThread.id, threadDraftImages.length, triggerThreadComposerPulse],
  )

  const handleThreadPaste = useCallback(
    (event: ReactClipboardEvent<HTMLTextAreaElement>) => {
      const imageFiles = extractPastedWorkflowThreadImageFiles(event)
      if (imageFiles.length === 0) {
        return
      }

      event.preventDefault()
      void addThreadDraftImageFiles(imageFiles)
    },
    [addThreadDraftImageFiles],
  )

  const removeThreadDraftImage = useCallback((imageId: string) => {
    setThreadDraftImages((current) =>
      current.filter((image) => image.id !== imageId),
    )
  }, [])

  const handleThreadDrop = useCallback(
    async (event: ReactDragEvent<HTMLDivElement>) => {
      if (
        !dataTransferSupportsWorkflowAttach(event.dataTransfer) &&
        !dataTransferHasFiles(event.dataTransfer)
      ) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      setThreadDropHover(false)

      if (dataTransferIncludesType(event.dataTransfer, MARBLE_ERASER_DRAG_MIME)) {
        return
      }

      if (dataTransferHasFiles(event.dataTransfer)) {
        const paths = extractDroppedFilePaths(event.dataTransfer.files)
        if (paths.length === 0 || !onDropExternalFiles) {
          return
        }

        const importedEntries = await onDropExternalFiles(paths)
        const importedRootEntries = getImportedRootEntries(importedEntries)
        addThreadDraftFiles(
          importedRootEntries.map((entry) =>
            buildFileContextFromWorkspaceEntry(entry, importedEntries),
          ),
        )
        settleWorkflowDropFocus(threadDropTargetRef.current)
        return
      }

      const parsedFile = parseDroppedWorkflowFile(event.dataTransfer)
      if (parsedFile) {
        addThreadDraftFiles([parsedFile])
        settleWorkflowDropFocus(threadDropTargetRef.current)
        return
      }

      const groupId =
        event.dataTransfer.getData(MARBLE_GROUP_DRAG_MIME) ||
        event.dataTransfer.getData('text/plain')
      logWorkflowThreadDraftRendererEvent('drop', {
        groupId,
        threadId: activeThread.id,
        threadLabel: activeThread.label,
        clientX: event.clientX,
        clientY: event.clientY,
      })
      addThreadDraftGroup(groupId, 'thread-drop')
      settleWorkflowDropFocus(threadDropTargetRef.current)
    },
    [
      activeThread.id,
      activeThread.label,
      addThreadDraftFiles,
      addThreadDraftGroup,
      onDropExternalFiles,
    ],
  )

  const scrollThreadToBottom = useCallback(() => {
    const scrollArea = threadScrollAreaRef.current
    if (!scrollArea) {
      return
    }

    scrollArea.scrollTop = getScrollAreaBottomScrollTop(scrollArea)
    saveThreadScrollTop(activeThread.id, scrollArea.scrollTop)
    setThreadJumpToLatestVisible(false)
  }, [activeThread.id, saveThreadScrollTop])

  const queueSubmittedThreadPromptScroll = useCallback(() => {
    pendingThreadSubmitScrollRef.current = {
      threadId: activeThread.id,
      minTurnCount: activeThread.turns.length + 1,
    }
  }, [activeThread.id, activeThread.turns.length])

  const clearSubmittedThreadPromptScroll = useCallback(() => {
    if (pendingThreadSubmitScrollRef.current?.threadId === activeThread.id) {
      pendingThreadSubmitScrollRef.current = null
    }
  }, [activeThread.id])

  const submitThreadImageRefinement = useCallback(
    async (request: ArtifactImageRefinementRequest) => {
      if (!onSubmitImageRefinement) return false
      queueSubmittedThreadPromptScroll()

      try {
        const submitted = await onSubmitImageRefinement({
          ...request,
          threadId: activeThread.id,
          appId: activeThread.appId || null,
          label: activeThread.label,
          outputDirectoryRelativePath:
            activeThread.outputDirectoryRelativePath ?? null,
        })

        if (submitted === false) {
          clearSubmittedThreadPromptScroll()
        }

        return submitted
      } catch (error) {
        clearSubmittedThreadPromptScroll()
        throw error
      }
    },
    [
      activeThread.appId,
      activeThread.id,
      activeThread.label,
      activeThread.outputDirectoryRelativePath,
      clearSubmittedThreadPromptScroll,
      onSubmitImageRefinement,
      queueSubmittedThreadPromptScroll,
    ],
  )

  const stopActiveThreadRun = useCallback(async () => {
    if (activeThread.status !== 'running' || threadStopBusy) {
      return
    }

    setThreadStopBusy(true)
    setThreadDraftError(null)
    try {
      const stopped = await onStopThread(activeThread.id)
      if (!stopped) {
        setThreadDraftError('Could not stop the current run.')
      }
    } finally {
      setThreadStopBusy(false)
    }
  }, [activeThread.id, activeThread.status, onStopThread, threadStopBusy])

  const submitThreadReply = useCallback(async () => {
    if (threadDraftLoading) {
      return
    }

    const trimmed = threadReply.trim()
    const requestedSkillNames = threadDraftInstructions.map((skill) => skill.name)
    if (!trimmed && requestedSkillNames.length === 0) {
      return
    }
    const submittedPrompt =
      trimmed || requestedSkillNames.map((name) => `$${name}`).join(' ')

    if (!aiReady) {
      onConnectAi()
      return
    }
    const submission = ++threadDraftSeqRef.current
    queueSubmittedThreadPromptScroll()
    setThreadDraftLoading(true)
    setThreadDraftError(null)
    try {
      const hiddenImages = await readWorkflowThreadHiddenImages(threadDraftImages)
      if (submission !== threadDraftSeqRef.current) return
      const accepted = await onContinueThread({
        appId: threadCombinedAppId || activeThread.appId,
        label: activeThread.label,
        prompt: submittedPrompt,
        hiddenContext: joinWorkflowHiddenContexts(
          buildWorkflowAttachedFilePathHiddenContext(threadDraftFiles),
        ),
        hiddenImages,
        requestedSkillNames,
      })
      if (submission !== threadDraftSeqRef.current) return
      if (!accepted) {
        clearSubmittedThreadPromptScroll()
        return
      }
      clearThreadInstructionPicker()
      setThreadReply((current) => current === threadReply ? '' : current)
      setThreadDraftGroupIds((current) => current.filter((id) => !threadDraftGroupIds.includes(id)))
      setThreadDraftFiles((current) => current.filter((file) => !threadDraftFiles.includes(file)))
      setThreadDraftImages((current) => current.filter((image) => !threadDraftImages.includes(image)))
      setThreadDraftInstructions((current) => current.filter((skill) => !threadDraftInstructions.includes(skill)))
    } catch (error) {
      if (submission !== threadDraftSeqRef.current) return
      clearSubmittedThreadPromptScroll()
      setThreadDraftError(
        error instanceof Error ? error.message : 'Could not send the message.',
      )
    } finally {
      if (submission === threadDraftSeqRef.current) setThreadDraftLoading(false)
    }
  }, [
    activeThread.appId,
    activeThread.label,
    aiReady,
    onConnectAi,
    clearSubmittedThreadPromptScroll,
    onContinueThread,
    queueSubmittedThreadPromptScroll,
    threadCombinedAppId,
    threadDraftGroupIds,
    threadDraftFiles,
    threadDraftImages,
    threadDraftInstructions,
    threadDraftLoading,
    threadReply,
    clearThreadInstructionPicker,
  ])

  const selectThreadAmbientSuggestion = useCallback(
    (suggestion: WorkflowAmbientSuggestion) => {
      const text = suggestion.text.trim()
      if (!text) {
        return
      }

      const suggestionAppIds = (suggestion.appIds ?? []).filter((appId) =>
        pantryGroupMap.has(appId),
      )
      const nextDraftGroupIds = Array.from(new Set(suggestionAppIds))

      setThreadDraftGroupIds(nextDraftGroupIds)
      setThreadDraftError(null)
      void draftThreadReplyForGroupIds(nextDraftGroupIds, {
        draftInstruction: text,
        includeActiveThreadGroups: false,
      })

      window.requestAnimationFrame(() => {
        const el = threadTextareaRef.current
        if (!el) {
          return
        }

        el.focus()
        el.selectionStart = el.value.length
        el.selectionEnd = el.value.length
      })
    },
    [draftThreadReplyForGroupIds, pantryGroupMap],
  )

  const saveThreadScrollState = useCallback((scrollArea: HTMLDivElement) => {
    const isAtBottom = isScrollAreaScrolledToBottom(scrollArea)
    saveThreadScrollTop(activeThread.id, scrollArea.scrollTop)
    setThreadJumpToLatestVisible(!isAtBottom)
    return isAtBottom
  }, [activeThread.id, saveThreadScrollTop])

  const saveCurrentThreadScrollPosition = useCallback(() => {
    const scrollArea = threadScrollAreaRef.current
    if (!scrollArea || threadScrollRestoringRef.current) {
      return
    }

    saveThreadScrollState(scrollArea)
  }, [saveThreadScrollState])

  const jumpToLatestThreadMessage = useCallback(() => {
    scrollThreadToBottom()
  }, [scrollThreadToBottom])

  const handleThreadScroll = useCallback(() => {
    saveCurrentThreadScrollPosition()
  }, [saveCurrentThreadScrollPosition])

  const handleBackFromWorkflowThread = useCallback(() => {
    saveCurrentThreadScrollPosition()
    onBackFromWorkflowThread()
  }, [onBackFromWorkflowThread, saveCurrentThreadScrollPosition])

  useEffect(() => {
    threadDraftSeqRef.current += 1
    threadAmbientSuggestionSeqRef.current += 1
    pendingThreadSubmitScrollRef.current = null
    if (threadSubmitScrollFrameRef.current) {
      window.cancelAnimationFrame(threadSubmitScrollFrameRef.current)
      threadSubmitScrollFrameRef.current = null
    }
    setThreadReply('')
    setThreadDraftGroupIds([])
    setThreadDraftFiles([])
    setThreadDraftImages([])
    setThreadDraftInstructions([])
    clearThreadInstructionPicker()
    setThreadDraftLoading(false)
    setThreadDraftError(null)
    setThreadStopBusy(false)
    setThreadDropHover(false)
    setThreadComposerPulsing(false)
    setThreadAmbientSuggestions([])
    setThreadJumpToLatestVisible(false)
  }, [activeThread.id, clearThreadInstructionPicker])

  useEffect(() => {
    const requestId = ++threadAmbientSuggestionSeqRef.current
    if (!aiReady || activeThread.status !== 'completed') {
      setThreadAmbientSuggestions([])
      return
    }

    let cancelled = false

    const generateThreadAmbientSuggestions = async () => {
      try {
        const result = await window.marble.generateWorkflowAmbientSuggestions({
          groups: threadSuggestionPayload,
          availableGroups: threadAvailableGroupsPayload,
          workspaceContext,
          memoryContext,
          current: threadCurrentSuggestions,
          guidanceHistory: threadConversationHistory,
          count: WORKFLOW_THREAD_AMBIENT_SUGGESTION_COUNT,
        })

        if (cancelled || requestId !== threadAmbientSuggestionSeqRef.current) {
          return
        }

        setThreadAmbientSuggestions(
          result.suggestions.slice(0, WORKFLOW_THREAD_AMBIENT_SUGGESTION_COUNT),
        )
      } catch {
        if (!cancelled && requestId === threadAmbientSuggestionSeqRef.current) {
          setThreadAmbientSuggestions([])
        }
      }
    }

    void generateThreadAmbientSuggestions()

    return () => {
      cancelled = true
    }
  }, [
    activeThread.status,
    aiReady,
    memoryContext,
    threadAvailableGroupsPayload,
    threadCurrentSuggestions,
    threadConversationHistory,
    threadSuggestionPayload,
    workspaceContext,
  ])

  useLayoutEffect(() => {
    const scrollArea = threadScrollAreaRef.current
    if (!scrollArea) {
      return
    }

    if (threadScrollRestoreFrameRef.current) {
      window.cancelAnimationFrame(threadScrollRestoreFrameRef.current)
      threadScrollRestoreFrameRef.current = null
    }
    if (threadScrollRestoreReleaseFrameRef.current) {
      window.cancelAnimationFrame(threadScrollRestoreReleaseFrameRef.current)
      threadScrollRestoreReleaseFrameRef.current = null
    }

    if (chatSearchScrollTarget?.threadId === activeThread.id) {
      return
    }

    const savedScrollTop = getThreadScrollTop(activeThread.id)
    const restoreScrollTop = () => {
      scrollArea.scrollTop =
        savedScrollTop ?? getScrollAreaBottomScrollTop(scrollArea)
    }

    threadScrollRestoringRef.current = true
    restoreScrollTop()
    threadScrollRestoreFrameRef.current = window.requestAnimationFrame(() => {
      restoreScrollTop()
      threadScrollRestoreFrameRef.current = null
      threadScrollRestoreReleaseFrameRef.current = window.requestAnimationFrame(() => {
        restoreScrollTop()
        threadScrollRestoringRef.current = false
        saveThreadScrollState(scrollArea)
        threadScrollRestoreReleaseFrameRef.current = null
      })
    })

    return () => {
      if (threadScrollRestoreFrameRef.current) {
        window.cancelAnimationFrame(threadScrollRestoreFrameRef.current)
        threadScrollRestoreFrameRef.current = null
      }
      if (threadScrollRestoreReleaseFrameRef.current) {
        window.cancelAnimationFrame(threadScrollRestoreReleaseFrameRef.current)
        threadScrollRestoreReleaseFrameRef.current = null
      }
      threadScrollRestoringRef.current = false
    }
  }, [
    activeThread.id,
    chatSearchScrollTarget,
    getThreadScrollTop,
    saveThreadScrollState,
  ])

  useLayoutEffect(() => {
    const target = chatSearchScrollTarget
    if (!target || target.threadId !== activeThread.id) {
      return
    }

    if (threadChatSearchScrollFrameRef.current) {
      window.cancelAnimationFrame(threadChatSearchScrollFrameRef.current)
      threadChatSearchScrollFrameRef.current = null
    }
    if (threadChatSearchScrollObserverRef.current) {
      threadChatSearchScrollObserverRef.current.disconnect()
      threadChatSearchScrollObserverRef.current = null
    }

    const scrollToTarget = (scrollArea: HTMLDivElement) => {
      const targetElement = findChatSearchScrollTargetElement({
        scrollArea,
        target,
        turnSelector: '[data-workflow-thread-turn]',
        turnIdAttribute: 'data-workflow-thread-turn-id',
      })

      if (!targetElement) {
        return false
      }

      const nextScrollTop = getWorkflowThreadElementScrollTop({
        scrollArea,
        element: targetElement,
        topReservePx: 24,
      })
      scrollArea.scrollTop = nextScrollTop
      saveThreadScrollTop(activeThread.id, nextScrollTop)
      setThreadJumpToLatestVisible(false)
      onChatSearchScrollHandled?.(target)
      return true
    }

    threadChatSearchScrollFrameRef.current = window.requestAnimationFrame(() => {
      const scrollArea = threadScrollAreaRef.current
      if (!scrollArea) {
        threadChatSearchScrollFrameRef.current = null
        return
      }

      if (scrollToTarget(scrollArea)) {
        threadChatSearchScrollFrameRef.current = null
        return
      }

      const observer = new MutationObserver(() => {
        if (!scrollToTarget(scrollArea)) {
          return
        }

        observer.disconnect()
        if (threadChatSearchScrollObserverRef.current === observer) {
          threadChatSearchScrollObserverRef.current = null
        }
      })
      observer.observe(scrollArea, { childList: true, subtree: true })
      threadChatSearchScrollObserverRef.current = observer
      threadChatSearchScrollFrameRef.current = null
    })

    return () => {
      if (threadChatSearchScrollFrameRef.current) {
        window.cancelAnimationFrame(threadChatSearchScrollFrameRef.current)
        threadChatSearchScrollFrameRef.current = null
      }
      if (threadChatSearchScrollObserverRef.current) {
        threadChatSearchScrollObserverRef.current.disconnect()
        threadChatSearchScrollObserverRef.current = null
      }
    }
  }, [
    activeThread.id,
    activeThread.turns.length,
    chatSearchScrollTarget,
    onChatSearchScrollHandled,
    saveThreadScrollTop,
  ])

  useLayoutEffect(() => {
    const pending = pendingThreadSubmitScrollRef.current
    if (
      !pending ||
      pending.threadId !== activeThread.id ||
      activeThread.turns.length < pending.minTurnCount
    ) {
      return
    }

    pendingThreadSubmitScrollRef.current = null

    if (threadSubmitScrollFrameRef.current) {
      window.cancelAnimationFrame(threadSubmitScrollFrameRef.current)
      threadSubmitScrollFrameRef.current = null
    }

    threadSubmitScrollFrameRef.current = window.requestAnimationFrame(() => {
      const scrollArea = threadScrollAreaRef.current
      const promptElements = scrollArea?.querySelectorAll<HTMLElement>(
        '[data-workflow-thread-prompt]',
      )
      const latestPromptElement = promptElements?.[promptElements.length - 1]

      if (scrollArea && latestPromptElement) {
        const nextScrollTop = getWorkflowThreadPromptReserveScrollTop({
          scrollArea,
          promptElement: latestPromptElement,
          reservePx: WORKFLOW_THREAD_SUBMIT_RESERVE_PX,
        })

        scrollArea.scrollTop = nextScrollTop
        saveThreadScrollTop(activeThread.id, nextScrollTop)
        setThreadJumpToLatestVisible(false)
      }

      threadSubmitScrollFrameRef.current = null
    })

    return () => {
      if (threadSubmitScrollFrameRef.current) {
        window.cancelAnimationFrame(threadSubmitScrollFrameRef.current)
        threadSubmitScrollFrameRef.current = null
      }
    }
  }, [activeThread.id, activeThread.turns.length, saveThreadScrollTop])

  useEffect(() => {
    const scrollArea = threadScrollAreaRef.current
    const scrollContent = scrollArea?.firstElementChild
    if (!scrollArea || !scrollContent) {
      return
    }

    const resizeObserver = new ResizeObserver(() => {
      saveThreadScrollState(scrollArea)
    })

    resizeObserver.observe(scrollArea)
    resizeObserver.observe(scrollContent)

    return () => {
      resizeObserver.disconnect()
    }
  }, [saveThreadScrollState])

  useEffect(() => {
    window.addEventListener('pointerdown', saveCurrentThreadScrollPosition, true)
    window.addEventListener('keydown', saveCurrentThreadScrollPosition, true)
    return () => {
      window.removeEventListener('pointerdown', saveCurrentThreadScrollPosition, true)
      window.removeEventListener('keydown', saveCurrentThreadScrollPosition, true)
    }
  }, [saveCurrentThreadScrollPosition])

  useLayoutEffect(() => {
    const el = threadTextareaRef.current
    if (el) {
      el.style.height = 'auto'
      el.style.height = `${Math.min(Math.max(el.scrollHeight, el.offsetHeight, 44), 320)}px`
    }
  }, [threadReply])

  useEffect(() => {
    return () => {
      if (threadComposerPulseTimerRef.current) {
        window.clearTimeout(threadComposerPulseTimerRef.current)
      }
      if (threadSubmitScrollFrameRef.current) {
        window.cancelAnimationFrame(threadSubmitScrollFrameRef.current)
      }
    }
  }, [])

  return (
    <div
      ref={threadDropTargetRef}
      tabIndex={-1}
      data-focus-composer-on-type="true"
      onDragOver={(event) => {
        if (
          !dataTransferSupportsWorkflowAttach(event.dataTransfer) &&
          !dataTransferHasFiles(event.dataTransfer)
        ) {
          return
        }

        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setThreadDropHover(true)
      }}
      onDragLeave={(event) => {
        const nextTarget = event.relatedTarget
        if (
          nextTarget instanceof Node &&
          threadDropTargetRef.current?.contains(nextTarget)
        ) {
          return
        }

        setThreadDropHover(false)
      }}
      onDrop={(event) => {
        void handleThreadDrop(event)
      }}
      className={`relative flex min-h-0 flex-1 flex-col overflow-hidden pb-4 pl-4 pr-2 pt-4 outline-none transition ${
        threadDropHover ? 'bg-[rgba(122,172,202,0.04)]' : ''
      }`}
    >
      <style>{`
        @keyframes workflow-thread-composer-pulse {
          0% { border-color: rgba(122, 172, 202, 0.28); box-shadow: 0 0 0 0 rgba(122, 172, 202, 0.22); }
          45% { border-color: rgba(122, 172, 202, 0.7); box-shadow: 0 0 0 6px rgba(122, 172, 202, 0.1); }
          100% { border-color: rgba(255, 255, 255, 0.08); box-shadow: 0 0 0 0 rgba(122, 172, 202, 0); }
        }
      `}</style>
      {threadDraftLoading ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <div className="flex size-16 items-center justify-center rounded-2xl border border-[#7aacca]/20 bg-[rgba(122,172,202,0.08)] text-[#d6e2eb] animate-spin">
            {threadDraftLoadingGroup ? (
              <AppGroupIcon
                name={threadDraftLoadingGroup.name}
                iconUrl={threadDraftLoadingGroup.iconUrl}
                iconName={threadDraftLoadingGroup.iconName}
                className="size-8 rounded-sm object-contain"
              />
            ) : (
              <LoaderCircle className="size-6" />
            )}
          </div>
        </div>
      ) : null}
      <div className="shrink-0 pb-3">
        <div className="relative flex items-center gap-3">
          <button
            type="button"
            aria-label="Back to Canvas"
            title="Back to Canvas"
            onClick={handleBackFromWorkflowThread}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-[#707886] transition hover:bg-white/8 hover:text-[#d0d6dd]"
          >
            <ArrowLeft className="size-3.5" />
          </button>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <p className="truncate pl-0.5 text-[12px] font-medium text-[#707886]">
              {activeThread.label}
            </p>
            {threadPromptEdits.length > 0 ? (
              <>
                <span className="text-[12px] text-[#4f5965]">|</span>
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {threadPromptEdits.map((edit) => (
                    <span
                      key={edit.id}
                      className="text-[12px] text-[#9ca7b3]"
                    >
                      <span className="text-[#788390]">{edit.label}:</span>{' '}
                      {edit.value}
                    </span>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-2">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <WorkflowThreadTranscript
            activeThread={activeThread}
            workspaceRoot={workspaceRoot}
            workspaceFiles={workspaceFiles}
            toolGroups={toolGroups}
            onOpenWorkspacePath={onOpenWorkspacePath}
            onSubmitImageRefinement={onSubmitImageRefinement ? submitThreadImageRefinement : undefined}
            scrollAreaRef={threadScrollAreaRef}
            bottomReservePx={
              activeThread.status === 'running'
                ? WORKFLOW_THREAD_SUBMIT_RESERVE_PX
                : 0
            }
            onScroll={handleThreadScroll}
          />
          <JumpToLatestButton
            visible={threadJumpToLatestVisible}
            onClick={jumpToLatestThreadMessage}
          />
          <form
            className="shrink-0 px-46 pb-4"
            onSubmit={(event) => {
              event.preventDefault()
              void submitThreadReply()
            }}
          >
            {threadDraftImages.length > 0 || threadDraftFiles.length > 0 ? (
              <div className="mb-2 flex min-w-0 flex-wrap gap-2 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2">
                {threadDraftImages.map((image) => (
                  <span
                    key={image.id}
                    title={image.name}
                    className="group/threadimage relative inline-flex h-12 max-w-[240px] shrink-0 items-center gap-2 rounded-lg border border-white/8 bg-white/5 px-2.5 pr-4 text-[#c0cad4]"
                  >
                    <img
                      src={image.dataUrl}
                      alt=""
                      className="size-8 shrink-0 rounded-md object-cover"
                    />
                    <span className="min-w-0">
                      <span className="block min-w-0 truncate text-[11px] font-medium text-[#d7e1ea]">
                        {image.name}
                      </span>
                      {image.width && image.height ? (
                        <span className="block text-[10px] text-[#788390]">
                          {image.width}x{image.height}
                        </span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${image.name}`}
                      title={`Remove ${image.name}`}
                      onClick={() => removeThreadDraftImage(image.id)}
                      className="absolute -right-1 -top-1 inline-flex size-4 items-center justify-center rounded-full border border-[#2a3038] bg-[#3b444f] text-[#eef2f6] opacity-0 shadow-sm transition hover:bg-[#46515d] focus:opacity-100 group-hover/threadimage:opacity-100"
                    >
                      <X className="size-2.5" />
                    </button>
                  </span>
                ))}
                {threadDraftFiles.map((file) => (
                  <span
                    key={file.relativePath}
                    title={file.relativePath}
                    className="group/threadfile relative inline-flex h-8 max-w-[220px] shrink-0 items-center gap-2 rounded-lg border border-white/8 bg-white/5 px-2.5 pr-4 text-[#c0cad4]"
                  >
                    <FileContextIcon file={file} className="size-4" />
                    <span className="min-w-0 truncate text-[11px] font-medium text-[#d7e1ea]">
                      {file.fileName}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${file.fileName}`}
                      title={`Remove ${file.fileName}`}
                      onClick={() => removeThreadDraftFile(file.relativePath)}
                      className="absolute -right-1 -top-1 inline-flex size-4 items-center justify-center rounded-full border border-[#2a3038] bg-[#3b444f] text-[#eef2f6] opacity-0 shadow-sm transition hover:bg-[#46515d] focus:opacity-100 group-hover/threadfile:opacity-100"
                    >
                      <X className="size-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            <div
              className={`relative flex flex-col rounded-xl border bg-[rgba(18,22,28,0.6)] transition ${
                threadDropHover
                  ? 'border-[#7aacca]/45 bg-[rgba(26,38,48,0.74)]'
                  : 'border-white/8'
              }`}
              style={
                threadComposerPulsing
                  ? { animation: 'workflow-thread-composer-pulse 900ms ease-out 1' }
                  : undefined
              }
            >
              <InstructionSlashMenu {...instructionPicker.menuProps} />
              {threadDraftInstructions.length > 0 ? (
                <div className="mx-3 flex min-w-0 flex-wrap gap-2 border-b border-white/8 py-3">
                  <SelectedInstructionTags
                    instructions={threadDraftInstructions}
                    onRemove={removeThreadDraftInstruction}
                    testId="workflow-thread-selected-instruction-tag"
                  />
                </div>
              ) : null}
              <div className="flex min-w-0 flex-1 items-end gap-2 px-4 py-3">
                <textarea
                  ref={threadTextareaRef}
                  value={threadReply}
                  onChange={(event) => {
                    instructionPicker.handleValueChange(event.target.value)
                  }}
                  onPaste={handleThreadPaste}
                  onKeyDown={(event) => {
                    if (instructionPicker.handleKeyDown(event)) {
                      return
                    }
                    if (
                      event.key === 'Backspace' &&
                      !threadReply &&
                      threadDraftInstructions.length > 0
                    ) {
                      event.preventDefault()
                      removeThreadDraftInstruction(
                        threadDraftInstructions[threadDraftInstructions.length - 1].name,
                      )
                      return
                    }
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      void submitThreadReply()
                    }
                  }}
                  rows={1}
                  spellCheck
                  className="max-h-[320px] min-h-0 flex-1 resize-none rounded-xl border-0 bg-transparent px-0 py-0 text-[16px] leading-7 text-[#d0d6dd] outline-none"
                  placeholder="Write a message..."
                />
                <div className="flex shrink-0 items-center gap-2">
                  {threadReply.trim() || threadDraftInstructions.length > 0 ? (
                    <button
                      type="submit"
                      disabled={threadDraftLoading}
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#2f4554] text-[#dce9f2] transition hover:bg-[#3a5568] disabled:opacity-40"
                    >
                      <ArrowUp className="size-4" strokeWidth={2} />
                    </button>
                  ) : activeThread.status === 'running' ? (
                    <button
                      type="button"
                      aria-label="Stop current run"
                      title="Stop current run"
                      disabled={threadStopBusy}
                      onClick={() => {
                        void stopActiveThreadRun()
                      }}
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#dce4eb] text-[#121820] transition hover:bg-[#eef4f8] disabled:opacity-60"
                    >
                      {threadStopBusy ? (
                        <LoaderCircle className="size-3.5 animate-spin" />
                      ) : (
                        <Square className="size-3" fill="currentColor" strokeWidth={0} />
                      )}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
            <AmbientSuggestionRiver
              suggestions={
                activeThread.status === 'completed' ? threadAmbientSuggestions : []
              }
              disabled={threadDraftLoading}
              pantryGroupMap={pantryGroupMap}
              fileContextMap={fileContextMap}
              rotationMs={WORKFLOW_THREAD_AMBIENT_ROTATION_MS}
              className="mx-auto mt-2 flex h-8 max-w-[720px] items-center justify-center overflow-hidden px-2"
              emptyClassName="mx-auto mt-2 h-8 max-w-[720px]"
              onSelect={selectThreadAmbientSuggestion}
            />
            {threadDraftError ? (
              <p className="mt-2 rounded-lg bg-red-900/20 px-3 py-2 text-[12px] text-red-300">
                {threadDraftError}
              </p>
            ) : null}
          </form>
        </div>
        <MemoizedWorkflowAppToolbar
          key={`${activeThread.id}:${tooltipsEnabled ? 'visible' : 'hidden'}`}
          pantryGroups={pantryGroups}
          selectedGroupIdSet={threadDraftGroupIdSet}
          dimWhenIdle
          draggingGroupId={draggingGroupId}
          onDraggingGroupIdChange={onDraggingGroupIdChange}
          onGroupClick={(group) => addThreadDraftGroup(group.id, 'toolbar-click')}
          onGroupDragEnd={(group, event) => {
            const droppedInsideThread = isPointInsideElement(
              threadDropTargetRef.current,
              event.clientX,
              event.clientY,
            )
            logWorkflowThreadDraftRendererEvent('drag-end', {
              groupId: group.id,
              groupName: group.name,
              threadId: activeThread.id,
              threadLabel: activeThread.label,
              clientX: event.clientX,
              clientY: event.clientY,
              droppedInsideThread,
            })
            if (droppedInsideThread) {
              addThreadDraftGroup(group.id, 'toolbar-drag-end')
              settleWorkflowDropFocus(threadDropTargetRef.current)
            }
          }}
          scrollAreaRef={toolbarScrollAreaRef}
          scrollbarVisible={toolbarScrollbarVisible}
          scrollbarMetrics={toolbarScrollbarMetrics}
          onScroll={onToolbarScroll}
          tooltipDescriptions={threadToolbarTooltipDescriptions}
          tooltipsEnabled={tooltipsEnabled}
        />
      </div>
      {canvasFiles ? (
        <CanvasFilesStrip {...canvasFiles} />
      ) : null}
    </div>
  )
}

const WorkflowThreadTranscript = memo(function WorkflowThreadTranscript({
  activeThread,
  workspaceRoot,
  workspaceFiles,
  toolGroups,
  onOpenWorkspacePath,
  onSubmitImageRefinement,
  scrollAreaRef,
  bottomReservePx,
  onScroll,
}: {
  activeThread: WorkflowIdeaCanvasProps['workflowThreads'][number]
  workspaceRoot?: string | null
  workspaceFiles: WorkspaceEntry[]
  toolGroups: ToolGroup[]
  onOpenWorkspacePath?: (path: string) => void
  onSubmitImageRefinement?: (
    request: ArtifactImageRefinementRequest,
  ) => Promise<boolean> | boolean
  scrollAreaRef: RefObject<HTMLDivElement | null>
  bottomReservePx: number
  onScroll: () => void
}) {
  return (
    <div
      ref={scrollAreaRef}
      onScroll={onScroll}
      className="min-h-0 flex-1 overflow-y-auto px-46"
    >
      <div
        className="space-y-6"
        style={{ paddingBottom: `${Math.max(16, bottomReservePx)}px` }}
      >
        {activeThread.turns.map((turn) => (
          <div
            key={turn.id}
            data-workflow-thread-turn
            data-workflow-thread-turn-id={turn.id}
            className="py-2"
          >
            <div
              data-workflow-thread-prompt
              className="mb-4 ml-auto max-w-[70%] whitespace-pre-wrap break-words rounded-xl border border-white/8 bg-[rgba(255,255,255,0.05)] px-5 py-3.5 text-[15px] leading-relaxed text-[#d0d6dd]"
            >
              {rewriteKnownBuiltinToolNamesInPrompt(turn.prompt)}
            </div>
            <div className="px-2">
              <RunEventStream
                appearance="classic"
                items={turn.events}
                status={turn.status}
                workspaceRoot={workspaceRoot}
                workspaceFiles={workspaceFiles}
                toolGroups={toolGroups}
                onOpenPath={onOpenWorkspacePath}
                onSubmitImageRefinement={onSubmitImageRefinement}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
})

function buildWorkspaceGenerationKey({
  workspaceRoot,
  workspaceFiles,
  workspaceContextFiles,
}: {
  workspaceRoot?: string | null
  workspaceFiles: WorkspaceEntry[]
  workspaceContextFiles: FileContext[]
}) {
  const workspaceFileParts = workspaceFiles
    .map((entry) =>
      [
        entry.relativePath,
        entry.type,
        entry.size,
        entry.modifiedAt,
      ].join(':'),
    )
    .sort()
  const contextFileParts = workspaceContextFiles
    .map((file) =>
      [
        file.relativePath,
        file.size ?? '',
      ].join(':'),
    )
    .sort()

  return [
    workspaceRoot?.trim() ?? '',
    ...workspaceFileParts,
    ...contextFileParts,
  ].join('\n')
}

function buildSelectionGenerationKey({
  selectedGroupIds,
  selectedFiles,
}: {
  selectedGroupIds: string[]
  selectedFiles: FileContext[]
}) {
  const fileParts = selectedFiles.map((file) =>
    [
      file.relativePath,
      file.type ?? '',
      file.size ?? '',
      file.mimeType ?? '',
    ].join(':'),
  )

  return [
    ...selectedGroupIds.map((groupId) => `app:${groupId}`),
    ...fileParts.map((filePart) => `file:${filePart}`),
  ].join('\n')
}

function buildWorkflowFileContextPayload(
  files: FileContext[],
  options: { includeContentPreview?: boolean } = {},
) {
  const includeContentPreview = options.includeContentPreview !== false

  return files.map((file) => ({
    fileName: file.fileName,
    relativePath: file.relativePath,
    type: file.type,
    mimeType: file.mimeType,
    size: file.size,
    attachmentMode: file.attachmentMode,
    attachmentSkipReasons: file.attachmentSkipReasons,
    recursiveItemCount: file.recursiveItemCount,
    ...(includeContentPreview ? { contentPreview: file.contentPreview } : {}),
  }))
}

function buildWorkflowAttachedFilePathHiddenContext(files: FileContext[]) {
  const paths = Array.from(
    new Set(
      files
        .map((file) => file.relativePath.trim())
        .filter(Boolean),
    ),
  )

  if (paths.length === 0) {
    return null
  }

  return [
    'Attached workspace paths:',
    'The user dragged these workspace-relative paths into this task turn. Treat them as candidate context paths and read whichever ones are useful for the current task.',
    ...paths.map((path) => `- ${path}`),
  ].join('\n')
}

const FOLDER_CONTEXT_ENTRY_LIMIT = 40

function isInsideWorkspaceFolder(entryPath: string, folderPath: string) {
  return entryPath.startsWith(`${folderPath}/`)
}

function getImportedRootEntries(importedEntries: WorkspaceEntry[]) {
  const importedPathSet = new Set(importedEntries.map((entry) => entry.relativePath))
  return importedEntries.filter((entry) => {
    let parentPath = entry.relativePath
    while (parentPath.includes('/')) {
      parentPath = parentPath.slice(0, parentPath.lastIndexOf('/'))
      if (importedPathSet.has(parentPath)) {
        return false
      }
    }

    return true
  })
}

function getRecursiveWorkspaceEntrySize(
  entry: WorkspaceEntry,
  workspaceEntries: WorkspaceEntry[],
) {
  if (entry.type === 'file') {
    return entry.size
  }

  return workspaceEntries
    .filter((candidate) => (
      candidate.type === 'file' &&
      isInsideWorkspaceFolder(candidate.relativePath, entry.relativePath)
    ))
    .reduce((total, candidate) => total + candidate.size, 0)
}

function buildFolderContextPreview(
  folder: WorkspaceEntry,
  workspaceEntries: WorkspaceEntry[],
) {
  const folderEntries = workspaceEntries
    .filter((entry) => isInsideWorkspaceFolder(entry.relativePath, folder.relativePath))
    .sort((left, right) => {
      if (left.type === 'directory' && right.type !== 'directory') return -1
      if (left.type !== 'directory' && right.type === 'directory') return 1
      return left.relativePath.localeCompare(right.relativePath)
    })

  if (folderEntries.length === 0) {
    return 'Folder contents: empty folder'
  }

  const lines = folderEntries
    .slice(0, FOLDER_CONTEXT_ENTRY_LIMIT)
    .map((entry) => `- ${entry.relativePath}${entry.type === 'directory' ? '/' : ''}`)

  if (folderEntries.length > FOLDER_CONTEXT_ENTRY_LIMIT) {
    lines.push(`- ... ${folderEntries.length - FOLDER_CONTEXT_ENTRY_LIMIT} more items`)
  }

  return ['Folder contents:', ...lines].join('\n')
}

function buildFileContextFromWorkspaceEntry(
  entry: WorkspaceEntry,
  importedEntries: WorkspaceEntry[],
): FileContext {
  if (entry.type === 'directory') {
    return {
      fileName: entry.name,
      relativePath: entry.relativePath,
      type: 'directory',
      mimeType: 'inode/directory',
      size: getRecursiveWorkspaceEntrySize(entry, importedEntries),
      contentPreview: buildFolderContextPreview(entry, importedEntries),
    }
  }

  return {
    fileName: entry.name,
    relativePath: entry.relativePath,
    type: 'file',
    size: entry.size,
  }
}

function FileContextIcon({
  file,
  className,
}: {
  file: Pick<FileContext, 'relativePath' | 'type'>
  className: string
}) {
  if (file.type === 'directory') {
    return <FolderOpen className={`${className} text-[#7aacca]`} strokeWidth={1.5} />
  }

  return <WorkspaceFileIcon path={file.relativePath} className={className} />
}

type AmbientSuggestionRiverProps = {
  suggestions: WorkflowAmbientSuggestion[]
  disabled?: boolean
  pantryGroupMap: Map<string, ToolGroup>
  fileContextMap: Map<string, FileContext>
  rotationMs?: number
  visibleCount?: number
  rowCount?: number
  rowOffsetPx?: number
  rowItemCounts?: number[]
  className?: string
  emptyClassName?: string
  onSelect: (suggestion: WorkflowAmbientSuggestion) => void
}

function buildAmbientSuggestionSignature(suggestions: WorkflowAmbientSuggestion[]) {
  return JSON.stringify(
    suggestions.map((suggestion) => [
      suggestion.text,
      suggestion.kind,
      suggestion.appIds ?? [],
      suggestion.filePaths ?? [],
    ]),
  )
}

function AmbientSuggestionRiver(props: AmbientSuggestionRiverProps) {
  const suggestionsSignature = useMemo(
    () => buildAmbientSuggestionSignature(props.suggestions),
    [props.suggestions],
  )

  return <AmbientSuggestionRiverContent key={suggestionsSignature} {...props} />
}

function AmbientSuggestionRiverContent({
  suggestions,
  disabled,
  pantryGroupMap,
  fileContextMap,
  rotationMs = WORKFLOW_CANVAS_AMBIENT_ROTATION_MS,
  visibleCount = 2,
  rowCount = 1,
  rowOffsetPx = 0,
  rowItemCounts,
  className = 'mx-auto mt-3 flex h-9 max-w-[880px] items-center justify-center overflow-hidden px-4',
  emptyClassName = 'mx-auto mt-3 h-9 max-w-[880px]',
  onSelect,
}: AmbientSuggestionRiverProps) {
  const normalizedVisibleCount = Math.max(1, Math.round(visibleCount))
  const {
    page,
    pillMotionClassName,
    pauseRotation,
    resumeRotation,
  } = useAmbientSuggestionRotation({
    suggestionCount: suggestions.length,
    visibleCount: normalizedVisibleCount,
    rotationMs,
  })
  const normalizedRowItemCounts = useMemo(
    () =>
      (rowItemCounts ?? [])
        .map((count) => Math.max(0, Math.round(count)))
        .filter((count) => count > 0),
    [rowItemCounts],
  )
  const normalizedRowCount =
    normalizedRowItemCounts.length > 0
      ? normalizedRowItemCounts.length
      : Math.max(1, Math.round(rowCount))
  const visibleSuggestions = useMemo(() => {
    if (suggestions.length <= normalizedVisibleCount) {
      return suggestions
    }

    const startIndex = (page * normalizedVisibleCount) % suggestions.length
    return Array.from(
      { length: normalizedVisibleCount },
      (_, index) => suggestions[(startIndex + index) % suggestions.length],
    ).filter(Boolean)
  }, [normalizedVisibleCount, page, suggestions])
  const visibleSuggestionRowSize = Math.ceil(
    visibleSuggestions.length / normalizedRowCount,
  )
  const visibleSuggestionRows = useMemo(() => {
    if (normalizedRowItemCounts.length > 0) {
      return normalizedRowItemCounts
        .map((count, rowIndex) => {
          const startIndex = normalizedRowItemCounts
            .slice(0, rowIndex)
            .reduce((total, rowCount) => total + rowCount, 0)
          return visibleSuggestions.slice(startIndex, startIndex + count)
        })
        .filter((row) => row.length > 0)
    }

    if (normalizedRowCount <= 1) {
      return [visibleSuggestions]
    }

    return Array.from({ length: normalizedRowCount }, (_, rowIndex) =>
      visibleSuggestions.slice(
        rowIndex * visibleSuggestionRowSize,
        (rowIndex + 1) * visibleSuggestionRowSize,
      ),
    ).filter((row) => row.length > 0)
  }, [
    normalizedRowCount,
    normalizedRowItemCounts,
    visibleSuggestionRowSize,
    visibleSuggestions,
  ])

  if (visibleSuggestions.length === 0) {
    return <div className={emptyClassName} aria-hidden="true" />
  }

  return (
    <div
      className={className}
      onMouseEnter={pauseRotation}
      onMouseLeave={resumeRotation}
    >
      <div
        className={
          normalizedRowCount > 1
            ? 'flex min-w-0 flex-col items-center gap-2'
            : 'flex min-w-0 items-center gap-2'
        }
      >
        {visibleSuggestionRows.map((row, rowIndex) => {
          const rowOffset =
            normalizedRowCount > 1 && rowOffsetPx
              ? (rowIndex - (visibleSuggestionRows.length - 1) / 2) * rowOffsetPx
              : 0

          return (
            <div
              key={`row-${rowIndex}`}
              className="flex min-w-0 items-center justify-center gap-2"
              style={rowOffset ? { transform: `translateX(${rowOffset}px)` } : undefined}
            >
              {row.map((suggestion, rowSuggestionIndex) => {
                const index = rowIndex * visibleSuggestionRowSize + rowSuggestionIndex
                const appBadges = (suggestion.appIds ?? [])
                  .map((appId) => pantryGroupMap.get(appId))
                  .filter((group): group is ToolGroup => Boolean(group))
                  .slice(0, 1)
                const fileBadges = (suggestion.filePaths ?? [])
                  .map((filePath) => fileContextMap.get(filePath))
                  .filter((file): file is FileContext => Boolean(file))
                  .slice(0, 1)

                return (
                  <button
                    key={`${page}-${index}-${suggestion.text}`}
                    type="button"
                    disabled={disabled}
                    title={suggestion.text}
                    onClick={() => onSelect(suggestion)}
                    className={`${pillMotionClassName} inline-flex max-w-[260px] items-center gap-1.5 rounded-full border border-[#7aacca]/22 bg-[rgba(11,15,20,0.36)] px-3.5 py-1.5 text-[12px] font-medium text-[#b8c5d0] shadow-[0_12px_26px_rgba(0,0,0,0.16)] backdrop-blur-md hover:border-[#7aacca]/45 hover:bg-[rgba(18,26,33,0.62)] hover:text-[#eef4f8] disabled:pointer-events-none disabled:opacity-50`}
                  >
                    {appBadges.map((group) => (
                      <AppGroupIcon
                        key={group.id}
                        name={group.name}
                        iconUrl={group.iconUrl}
                        iconName={group.iconName}
                        className="size-3.5 shrink-0 rounded-sm object-contain"
                      />
                    ))}
                    {fileBadges.map((file) => (
                      <FileContextIcon
                        key={file.relativePath}
                        file={file}
                        className="size-3.5 shrink-0"
                      />
                    ))}
                    <span className="min-w-0 truncate">{suggestion.text}</span>
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function PromptTemplateSuggestionRiver({
  suggestions,
  applyingId,
  disabled,
  className = 'mx-auto mt-3 flex h-9 max-w-[880px] items-center justify-center overflow-hidden px-4',
  onSelect,
}: {
  suggestions: WorkflowPromptTemplateSuggestion[]
  applyingId?: string | null
  disabled?: boolean
  className?: string
  onSelect: (suggestion: WorkflowPromptTemplateSuggestion) => void
}) {
  const visibleCount = 2
  const {
    page,
    pillMotionClassName,
    pauseRotation,
    resumeRotation,
  } = useAmbientSuggestionRotation({
    suggestionCount: suggestions.length,
    visibleCount,
    rotationMs: WORKFLOW_PROMPT_SUGGESTION_ROTATION_MS,
  })
  const visibleSuggestions = useMemo(() => {
    if (suggestions.length <= visibleCount) {
      return suggestions
    }

    const startIndex = (page * visibleCount) % suggestions.length
    return Array.from(
      { length: visibleCount },
      (_, index) => suggestions[(startIndex + index) % suggestions.length],
    ).filter(Boolean)
  }, [page, suggestions])

  return (
    <div
      className={className}
      onMouseEnter={pauseRotation}
      onMouseLeave={resumeRotation}
    >
      <div className="flex min-w-0 items-center gap-2">
        {visibleSuggestions.map((suggestion, index) => {
          const applying = applyingId === suggestion.id
          return (
            <button
              key={`${page}-${index}-${suggestion.id}`}
              type="button"
              title={suggestion.instruction}
              disabled={disabled || Boolean(applyingId)}
              onClick={() => onSelect(suggestion)}
              className={`${pillMotionClassName} inline-flex max-w-[260px] items-center gap-1.5 rounded-full border border-[#7aacca]/22 bg-[rgba(11,15,20,0.36)] px-3.5 py-1.5 text-[12px] font-medium text-[#b8c5d0] shadow-[0_12px_26px_rgba(0,0,0,0.16)] backdrop-blur-md transition hover:border-[#7aacca]/45 hover:bg-[rgba(18,26,33,0.62)] hover:text-[#eef4f8] disabled:pointer-events-none disabled:opacity-50 ${
                applying ? 'border-[#7aacca]/45 bg-[rgba(18,26,33,0.62)] text-[#eef4f8]' : ''
              }`}
            >
              {applying ? <LoaderCircle className="size-3 animate-spin" /> : null}
              <span className="min-w-0 truncate">+ {suggestion.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function WorkflowIdeaCanvas({
  aiReady,
  onConnectAi,
  workspaceRoot,
  workspaceFiles,
  memoryContext,
  onOpenWorkspacePath,
  onDropExternalFiles,
  onSuggestionSignalsChange,
  canvasVisible = true,
  orbItems,
  workflowThreads,
  activeWorkflowThreadId,
  chatSearchScrollTarget,
  onChatSearchScrollHandled,
  workflowActionBusy,
  taskRunsReady,
  onRunPrompt,
  onContinueThread,
  onStopThread,
  onSubmitImageRefinement,
  onBackFromWorkflowThread,
  onScheduleWorkflow,
  onOpenMcpSettings,
  canvasFiles,
}: WorkflowIdeaCanvasProps & {
  workspaceFiles: WorkspaceEntry[]
  onSuggestionSignalsChange?: (signals: {
    appIds: string[]
    filePaths: string[]
    selectedFilePaths: string[]
  }) => void
}) {
  const pantryGroups = useMemo(
    () =>
      orbItems
        .filter(
          (item): item is Extract<OrbItem, { kind: 'single' }> => item.kind === 'single',
        )
        .map((item) => item.group),
    [orbItems],
  )
  const pantryGroupMap = useMemo(
    () => new Map(pantryGroups.map((group) => [group.id, group])),
    [pantryGroups],
  )
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([])
  const [selectedFiles, setSelectedFiles] = useState<FileContext[]>([])
  const [draggingGroupId, setDraggingGroupId] = useState<string | null>(null)
  const [cards, setCards] = useState<WorkflowCard[] | null>(null)
  const [discardedHistory, setDiscardedHistory] = useState<AppWorkflowSuggestion[]>([])
  const [refilling, setRefilling] = useState(false)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [eraserDragging, setEraserDragging] = useState(false)
  const [focusedCard, setFocusedCard] = useState<WorkflowCard | null>(null)
  const [guidanceExpanded, setGuidanceExpanded] = useState(true)
  const [guidanceDraft, setGuidanceDraft] = useState('')
  const [guidanceApplied, setGuidanceApplied] = useState<{
    source: WorkflowGuidanceEntry['source']
    text: string
  } | null>(null)
  const [guidanceHistory, setGuidanceHistory] = useState<WorkflowGuidanceEntry[]>([])
  const [guidanceError, setGuidanceError] = useState<string | null>(null)
  const [guidanceProcessing, setGuidanceProcessing] = useState(false)
  const [ambientSuggestions, setAmbientSuggestions] = useState<WorkflowAmbientSuggestion[]>([])
  const [highlightTerms, setHighlightTerms] = useState<string[]>([])
  const [clearSuggestionsGenerationNonce, setClearSuggestionsGenerationNonce] =
    useState(0)
  const [editablePrompt, setEditablePrompt] = useState('')
  const [focusedPromptDocument, setFocusedPromptDocument] =
    useState<WorkflowPromptDocument | null>(null)
  const [focusedPromptDocumentSeed, setFocusedPromptDocumentSeed] = useState('')
  const [focusedPromptDocumentResultKey, setFocusedPromptDocumentResultKey] =
    useState<string | null>(null)
  const [focusedPromptDocumentLoading, setFocusedPromptDocumentLoading] = useState(false)
  const [pendingFocusedPromptContext, setPendingFocusedPromptContext] =
    useState<FocusedPromptContext | null>(null)
  const [focusedCardDisplaySnapshot, setFocusedCardDisplaySnapshot] =
    useState<WorkflowCard[] | null>(null)
  const [focusedPromptCardPulseScope, setFocusedPromptCardPulseScope] = useState<
    'canvas' | 'focused' | null
  >(null)
  const [focusedPromptSuggestions, setFocusedPromptSuggestions] = useState<
    WorkflowPromptTemplateSuggestion[]
  >([])
  const [, setFocusedPromptSuggestionLoading] = useState(false)
  const [focusedPromptSuggestionApplyingId, setFocusedPromptSuggestionApplyingId] =
    useState<string | null>(null)
  const [focusedPromptKeywords, setFocusedPromptKeywords] = useState<string[]>([])
  const [focusedActionError, setFocusedActionError] = useState<string | null>(null)
  const [workflowAttachDragActive, setWorkflowAttachDragActive] = useState(false)
  const [guidanceDropHover, setGuidanceDropHover] = useState(false)
  const [toolbarScrollbarVisible, setToolbarScrollbarVisible] = useState(false)
  const [toolbarScrollbarMetrics, setToolbarScrollbarMetrics] = useState({
    enabled: false,
    height: 0,
    offset: 0,
  })

  const generationSeqRef = useRef(0)
  const guidanceProcessingSeqRef = useRef(0)
  const generationDebounceRef = useRef<number | null>(null)
  const focusedPromptContextDebounceRef = useRef<number | null>(null)
  const focusedPromptContextSeqRef = useRef(0)
  const loadSuggestionsRef = useRef<((mode: 'generate' | 'refine') => Promise<void>) | null>(null)
  const refillTimerRef = useRef<number | null>(null)
  const focusedPromptKeywordSeqRef = useRef(0)
  const focusedPromptDocumentSeqRef = useRef(0)
  const focusedPromptSuggestionSeqRef = useRef(0)
  const focusedPromptDocumentCacheRef = useRef<Map<string, WorkflowPromptDocument | null>>(
    new Map(),
  )
  const cardsRef = useRef<WorkflowCard[] | null>(null)
  const selectedGroupIdsRef = useRef<string[]>(selectedGroupIds)
  const selectedFilesRef = useRef<FileContext[]>(selectedFiles)
  const focusedCardRef = useRef<WorkflowCard | null>(focusedCard)
  const pendingFocusedPromptContextRef = useRef<FocusedPromptContext | null>(null)
  const editablePromptRef = useRef(editablePrompt)
  const guidanceHistoryRef = useRef<WorkflowGuidanceEntry[]>(guidanceHistory)
  const guidancePillRef = useRef<HTMLFormElement | null>(null)
  const guidanceInputRef = useRef<HTMLTextAreaElement | null>(null)

  useTypeToFocusComposer(guidanceInputRef)
  const guidanceProcessingRef = useRef(false)
  const ambientSuggestionSeqRef = useRef(0)
  const suppressSelectionGenerationRunsRef = useRef(0)
  const applyGuidanceSuggestionsRef = useRef<ApplyGuidanceSuggestions | null>(null)
  const getCurrentCanvasSelectionContextRef = useRef<(() => FocusedPromptContext) | null>(
    null,
  )
  const erasedCardIdsDuringDragRef = useRef<Set<string>>(new Set())
  const canvasDropTargetRef = useRef<HTMLDivElement | null>(null)
  const toolbarScrollAreaRef = useRef<HTMLDivElement | null>(null)
  const threadScrollTopByIdRef = useRef<Map<string, number>>(new Map())
  const toolbarScrollbarHideTimerRef = useRef<number | null>(null)
  const focusedPromptInstructionRef = useRef<
    | ((instruction: string, options?: FocusedPromptInstructionOptions) => Promise<void>)
    | null
  >(null)
  const focusedPromptContextReconciliationRef = useRef<
    ((context: FocusedPromptContext) => void) | null
  >(null)
  const activeFocusedGuidanceInstructionRef = useRef<string | null>(null)

  const beginGuidanceProcessing = useCallback(() => {
    const processingId = ++guidanceProcessingSeqRef.current
    guidanceProcessingRef.current = true
    setGuidanceProcessing(true)
    return processingId
  }, [])

  const finishGuidanceProcessing = useCallback((processingId: number) => {
    if (guidanceProcessingSeqRef.current !== processingId) {
      return
    }

    guidanceProcessingRef.current = false
    setGuidanceProcessing(false)
  }, [])

  const cancelGuidanceProcessing = useCallback(() => {
    guidanceProcessingSeqRef.current += 1
    guidanceProcessingRef.current = false
    setGuidanceProcessing(false)
  }, [])

  const setPendingFocusedPromptContextState = useCallback(
    (context: FocusedPromptContext | null) => {
      pendingFocusedPromptContextRef.current = context
      setPendingFocusedPromptContext(context)
    },
    [],
  )

  const clearPendingFocusedPromptContext = useCallback(() => {
    setPendingFocusedPromptContextState(null)
  }, [setPendingFocusedPromptContextState])

  const holdFocusedCardDisplay = useCallback(() => {
    setFocusedCardDisplaySnapshot((current) => {
      if (current) {
        return current
      }

      const snapshot = (cardsRef.current ?? [])
        .filter((card) => !card.discarding)
        .slice(0, WORKFLOW_SUGGESTION_COUNT)
      return snapshot.length > 0 ? snapshot : null
    })
  }, [])

  const clearFocusedCardDisplayHold = useCallback(() => {
    setFocusedCardDisplaySnapshot(null)
  }, [])

  const commitGuidanceHistory = useCallback((nextHistory: WorkflowGuidanceEntry[]) => {
    guidanceHistoryRef.current = nextHistory
    setGuidanceHistory(nextHistory)
  }, [])

  const clearWorkflowAttachDragState = useCallback((defer = false) => {
    const clearState = () => {
      setWorkflowAttachDragActive(false)
      setGuidanceDropHover(false)
    }

    if (defer) {
      window.setTimeout(clearState, 80)
      return
    }

    clearState()
  }, [])

  const cancelFocusedPromptContextDebounce = useCallback(() => {
    if (!focusedPromptContextDebounceRef.current) {
      return
    }

    window.clearTimeout(focusedPromptContextDebounceRef.current)
    focusedPromptContextDebounceRef.current = null
  }, [])

  const buildFocusedGuidanceInstructionOptions = useCallback((): FocusedPromptInstructionOptions => {
    const pendingContext = pendingFocusedPromptContextRef.current
    if (!pendingContext) {
      return { refreshCards: true }
    }

    cancelFocusedPromptContextDebounce()
    return {
      refreshCards: true,
      contextReconciliation: true,
      selectedGroups: pendingContext.selectedGroups,
      selectedGroupIds: pendingContext.selectedGroupIds,
      selectedFiles: pendingContext.selectedFiles,
    }
  }, [cancelFocusedPromptContextDebounce])

  const hasClearableWorkflowState =
    focusedCard !== null ||
    loading ||
    refreshing ||
    refilling ||
    (cards ?? []).some((card) => !card.discarding)
  const hasClearableSuggestionContext =
    hasClearableWorkflowState ||
    selectedGroupIds.length > 0 ||
    selectedFiles.length > 0 ||
    guidanceDraft.trim().length > 0 ||
    guidanceHistory.length > 0 ||
    guidanceApplied !== null ||
    highlightTerms.length > 0 ||
    pendingFocusedPromptContext !== null

  const selectedGroups = useMemo(
    () =>
      selectedGroupIds
        .map((groupId) => pantryGroupMap.get(groupId))
        .filter((group): group is ToolGroup => Boolean(group)),
    [pantryGroupMap, selectedGroupIds],
  )
  const visibleSelectedGroups = pendingFocusedPromptContext?.selectedGroups ?? selectedGroups
  const visibleSelectedFiles = pendingFocusedPromptContext?.selectedFiles ?? selectedFiles
  const selectedGroupIdSet = useMemo(() => new Set(selectedGroupIds), [selectedGroupIds])
  const selectedFilePathSet = useMemo(
    () => new Set(selectedFiles.map((file) => file.relativePath)),
    [selectedFiles],
  )
  const selectedPayload = useMemo(
    () => buildWorkflowCapabilityPayload(selectedGroups),
    [selectedGroups],
  )
  const selectedFilePayload = useMemo(
    () => buildWorkflowFileContextPayload(selectedFiles),
    [selectedFiles],
  )
  const ambientWorkspaceFiles = useMemo(
    () => filterAmbientWorkspaceFilesForIdeas(workspaceFiles),
    [workspaceFiles],
  )
  const workspaceContextPayload = useMemo(
    () => buildWorkspaceTreeContext(ambientWorkspaceFiles),
    [ambientWorkspaceFiles],
  )
  const workspaceContextFiles: FileContext[] = workspaceContextPayload.files
  const ambientFileContextMap = useMemo(() => {
    const map = new Map<string, FileContext>()
    for (const file of [...workspaceContextFiles, ...selectedFiles]) {
      map.set(file.relativePath, file)
    }
    return map
  }, [selectedFiles, workspaceContextFiles])
  const workspaceGenerationKey = useMemo(
    () =>
      buildWorkspaceGenerationKey({
        workspaceRoot,
        workspaceFiles: ambientWorkspaceFiles,
        workspaceContextFiles,
      }),
    [ambientWorkspaceFiles, workspaceContextFiles, workspaceRoot],
  )
  const selectionGenerationKey = useMemo(
    () => buildSelectionGenerationKey({ selectedGroupIds, selectedFiles }),
    [selectedFiles, selectedGroupIds],
  )
  const hasSelectedCanvasContext =
    selectedGroupIds.length > 0 || selectedFiles.length > 0
  const suggestionAvailableGroups = useMemo(
    () => selectedPayload,
    [selectedPayload],
  )
  const activeThread = useMemo(
    () =>
      activeWorkflowThreadId
        ? workflowThreads.find((thread) => thread.id === activeWorkflowThreadId) ?? null
        : null,
    [activeWorkflowThreadId, workflowThreads],
  )
  const getGroupsForWorkflowCard = useCallback(
    (card: WorkflowCard) => {
      const excludedAppIds = new Set(card.excludedAppIds ?? [])
      const cardGroups =
        card.appIds
          ?.filter((appId) => !excludedAppIds.has(appId))
          ?.map((appId) => pantryGroupMap.get(appId))
          .filter((group): group is ToolGroup => Boolean(group)) ?? []

      if (cardGroups.length > 0) {
        return cardGroups
      }

      return selectedGroups.filter((group) => !excludedAppIds.has(group.id))
    },
    [pantryGroupMap, selectedGroups],
  )
  const focusedCardGroups = useMemo(() => {
    if (!focusedCard) {
      return []
    }

    return getGroupsForWorkflowCard(focusedCard)
  }, [focusedCard, getGroupsForWorkflowCard])
  const focusedCardUid = focusedCard?.uid ?? null

  const focusedPromptAnalysisGroups = useMemo(
    () => buildWorkflowCapabilityPayload(focusedCardGroups),
    [focusedCardGroups],
  )
  const focusedPromptAnalysisServices = useMemo(
    () => focusedCardGroups.map((group) => group.name),
    [focusedCardGroups],
  )
  const focusedPromptAnalysisServicesKey = useMemo(
    () => focusedPromptAnalysisServices.join('\u0000'),
    [focusedPromptAnalysisServices],
  )
  const focusedPromptTemplateAttachedToolNames = useMemo(
    () =>
      focusedPromptAnalysisServicesKey
        ? focusedPromptAnalysisServicesKey.split('\u0000')
        : [],
    [focusedPromptAnalysisServicesKey],
  )
  const focusedPromptMemoryKey = useMemo(
    () => buildMemoryContextCacheKey(memoryContext),
    [memoryContext],
  )
  const focusedPromptDocumentRequestKey = useMemo(() => {
    if (!focusedCardUid || !focusedPromptDocumentSeed.trim()) {
      return null
    }

    return buildPromptDocumentCacheKey({
      cardUid: focusedCardUid,
      prompt: focusedPromptDocumentSeed,
      servicesKey: focusedPromptAnalysisServicesKey,
      memoryKey: focusedPromptMemoryKey,
    })
  }, [
    focusedCardUid,
    focusedPromptAnalysisServicesKey,
    focusedPromptDocumentSeed,
    focusedPromptMemoryKey,
  ])
  const focusedPromptDocumentResolved =
    focusedPromptDocumentRequestKey !== null &&
    focusedPromptDocumentResultKey === focusedPromptDocumentRequestKey
  const currentFocusedPromptDocument = focusedPromptDocumentResolved
    ? focusedPromptDocument
    : null
  const focusedActionPrompt = useMemo(
    () =>
      currentFocusedPromptDocument
        ? compileWorkflowPromptDocument(currentFocusedPromptDocument).trim()
        : editablePrompt.trim(),
    [currentFocusedPromptDocument, editablePrompt],
  )
  const focusedPromptDocumentPending =
    focusedCard !== null &&
    focusedPromptDocumentRequestKey !== null &&
    !focusedPromptDocumentResolved
  const focusedContextReconciliationPending = pendingFocusedPromptContext !== null
  const focusedPromptUpdating =
    guidanceProcessing ||
    focusedPromptDocumentLoading ||
    focusedPromptDocumentPending ||
    focusedContextReconciliationPending ||
    focusedPromptSuggestionApplyingId !== null
  const visibleCanvasCards = useMemo(
    () =>
      (cards ?? [])
        .filter((card) => !card.discarding)
        .slice(0, WORKFLOW_SUGGESTION_COUNT),
    [cards],
  )
  const displayCanvasCards = focusedCardDisplaySnapshot ?? visibleCanvasCards
  const visibleCanvasWorkflowSuggestions = useMemo(
    () => visibleCanvasCards.map(toWorkflowSuggestion),
    [visibleCanvasCards],
  )
  const hasRegeneratingCard = visibleCanvasCards.some((card) => card.regenerating)
  const focusedCanvasCardBreathing =
    focusedCard !== null &&
    (focusedPromptCardPulseScope === 'canvas' || focusedContextReconciliationPending)
  const focusedEditCardBreathing =
    focusedCard !== null &&
    !focusedCanvasCardBreathing &&
    (
      focusedPromptCardPulseScope === 'focused' ||
      focusedPromptUpdating ||
      focusedCardDisplaySnapshot !== null
    )
  const canvasBreathing =
    (
      loading ||
      refreshing ||
      refilling ||
      (!focusedCard && guidanceProcessing)
    ) &&
    !hasRegeneratingCard
  const suggestionSignals = useMemo(() => {
    const appIds = new Set<string>()
    const filePaths = new Set<string>()

    for (const card of visibleCanvasCards) {
      for (const appId of card.appIds ?? []) {
        if (!selectedGroupIdSet.has(appId)) {
          appIds.add(appId)
        }
      }

      for (const file of getWorkflowCardAssociatedFiles({
        card,
        selectedFiles,
        workspaceContextFiles,
      })) {
        if (selectedFilePathSet.has(file.relativePath)) {
          continue
        }
        filePaths.add(file.relativePath)
      }
    }

    return {
      appIds: [...appIds],
      filePaths: [...filePaths],
      selectedFilePaths: selectedFiles.map((file) => file.relativePath),
    }
  }, [
    selectedFilePathSet,
    selectedFiles,
    selectedGroupIdSet,
    visibleCanvasCards,
    workspaceContextFiles,
  ])
  const selectWorkflowCard = useCallback((card: WorkflowCard) => {
    const servicesKey = getGroupsForWorkflowCard(card)
      .map((group) => group.name)
      .join('\u0000')
    const cacheKey = buildPromptDocumentCacheKey({
      cardUid: card.uid,
      prompt: card.prompt,
      servicesKey,
      memoryKey: focusedPromptMemoryKey,
    })
    const cachedDocument = focusedPromptDocumentCacheRef.current.has(cacheKey)
      ? focusedPromptDocumentCacheRef.current.get(cacheKey) ?? null
      : undefined

    focusedPromptDocumentSeqRef.current += 1
    setFocusedCard(card)
    setEditablePrompt(card.prompt)
    setFocusedPromptDocumentSeed(card.prompt)
    setFocusedPromptDocument(cachedDocument ?? null)
    setFocusedPromptDocumentResultKey(cachedDocument === undefined ? null : cacheKey)
    setFocusedPromptDocumentLoading(cachedDocument === undefined)
    setFocusedPromptSuggestions([])
    setFocusedActionError(null)
  }, [focusedPromptMemoryKey, getGroupsForWorkflowCard])
  const clearFocusedWorkflowCard = useCallback(() => {
    activeFocusedGuidanceInstructionRef.current = null
    clearPendingFocusedPromptContext()
    clearFocusedCardDisplayHold()
    setFocusedCard(null)
    setEditablePrompt('')
    setFocusedPromptDocument(null)
    setFocusedPromptDocumentSeed('')
    setFocusedPromptDocumentResultKey(null)
    setFocusedPromptDocumentLoading(false)
    setFocusedPromptSuggestions([])
    setFocusedPromptSuggestionLoading(false)
    setFocusedPromptSuggestionApplyingId(null)
    setFocusedPromptCardPulseScope(null)
    setFocusedPromptKeywords([])
    setFocusedActionError(null)
  }, [clearFocusedCardDisplayHold, clearPendingFocusedPromptContext])
  const toolbarTooltipDescriptions = useWorkflowToolbarTooltipDescriptions({
    groups: pantryGroups,
    current: visibleCanvasWorkflowSuggestions,
    guidanceHistory,
    enabled:
      aiReady &&
      canvasVisible &&
      visibleCanvasWorkflowSuggestions.length > 0 &&
      !canvasBreathing &&
      !activeThread,
  })

  useEffect(() => {
    if (activeThread) {
      return
    }

    const firstAvailableCard = visibleCanvasCards.find(
      (card) => !card.discarding && !card.regenerating,
    )

    if (!firstAvailableCard) {
      if (focusedCard) {
        clearFocusedWorkflowCard()
      }
      return
    }

    if (!focusedCard) {
      selectWorkflowCard(firstAvailableCard)
      return
    }

    const focusedCardStillVisible = visibleCanvasCards.some((card) => card.uid === focusedCard.uid)

    if (!focusedCardStillVisible) {
      selectWorkflowCard(firstAvailableCard)
    }
  }, [activeThread, clearFocusedWorkflowCard, focusedCard, selectWorkflowCard, visibleCanvasCards])

  const getThreadScrollTop = useCallback((threadId: string) => {
    return threadScrollTopByIdRef.current.get(threadId) ?? null
  }, [])

  const saveThreadScrollTop = useCallback((threadId: string, scrollTop: number) => {
    threadScrollTopByIdRef.current.set(threadId, scrollTop)
  }, [])

  useEffect(() => {
    cardsRef.current = cards
  }, [cards])

  useEffect(() => {
    selectedGroupIdsRef.current = selectedGroupIds
  }, [selectedGroupIds])

  useEffect(() => {
    selectedFilesRef.current = selectedFiles
  }, [selectedFiles])

  useEffect(() => {
    focusedCardRef.current = focusedCard
  }, [focusedCard])

  useEffect(() => {
    editablePromptRef.current = editablePrompt
  }, [editablePrompt])

  useEffect(() => {
    guidanceHistoryRef.current = guidanceHistory
  }, [guidanceHistory])

  useEffect(() => {
    if (focusedPromptUpdating || focusedPromptSuggestionApplyingId !== null) {
      return
    }

    clearFocusedCardDisplayHold()
  }, [
    clearFocusedCardDisplayHold,
    focusedPromptSuggestionApplyingId,
    focusedPromptUpdating,
  ])

  useEffect(() => {
    onSuggestionSignalsChange?.(suggestionSignals)
  }, [onSuggestionSignalsChange, suggestionSignals])

  useEffect(() => {
    return () => {
      onSuggestionSignalsChange?.({ appIds: [], filePaths: [], selectedFilePaths: [] })
    }
  }, [onSuggestionSignalsChange])

  const updateToolbarScrollbar = useCallback(() => {
    const scrollArea = toolbarScrollAreaRef.current
    if (!scrollArea) {
      return
    }

    const { clientHeight, scrollHeight, scrollTop } = scrollArea
    const scrollableHeight = scrollHeight - clientHeight

    if (clientHeight <= 0 || scrollableHeight <= 0) {
      setToolbarScrollbarMetrics((current) =>
        current.enabled || current.height !== 0 || current.offset !== 0
          ? { enabled: false, height: 0, offset: 0 }
          : current,
      )
      return
    }

    const thumbHeight = Math.max(18, Math.round((clientHeight / scrollHeight) * clientHeight))
    const maxThumbOffset = Math.max(0, clientHeight - thumbHeight)
    const thumbOffset =
      scrollableHeight > 0
        ? Math.round((scrollTop / scrollableHeight) * maxThumbOffset)
        : 0

    setToolbarScrollbarMetrics((current) =>
      current.enabled &&
      current.height === thumbHeight &&
      current.offset === thumbOffset
        ? current
        : {
            enabled: true,
            height: thumbHeight,
            offset: thumbOffset,
          },
    )
  }, [])

  const revealToolbarScrollbar = useCallback(() => {
    setToolbarScrollbarVisible(true)

    if (toolbarScrollbarHideTimerRef.current) {
      window.clearTimeout(toolbarScrollbarHideTimerRef.current)
    }

    toolbarScrollbarHideTimerRef.current = window.setTimeout(() => {
      setToolbarScrollbarVisible(false)
    }, 650)
  }, [])

  const handleToolbarScroll = useCallback(() => {
    updateToolbarScrollbar()
    revealToolbarScrollbar()
  }, [revealToolbarScrollbar, updateToolbarScrollbar])

  const scheduleRefill = useCallback(() => {
    if (refillTimerRef.current) {
      window.clearTimeout(refillTimerRef.current)
    }

    refillTimerRef.current = window.setTimeout(() => {
      refillTimerRef.current = null
      const currentCards = cardsRef.current
      if (!currentCards) {
        return
      }

      const remaining = currentCards.filter((card) => !card.discarding)
      if (remaining.length === currentCards.length) {
        return
      }

      cardsRef.current = remaining
      setCards(remaining)
      setRefilling(true)
    }, CARD_ERASE_REFILL_DELAY_MS)
  }, [])

  const handleDiscardCard = useCallback(
    (uid: string) => {
      const currentCards = cardsRef.current
      const card = currentCards?.find((candidate) => candidate.uid === uid)

      if (!currentCards || !card || card.discarding) {
        return
      }

      setDiscardedHistory((previous) => [
        ...previous,
        toWorkflowSuggestion(card),
      ])

      const nextCards = currentCards.map((candidate) =>
        candidate.uid === uid ? { ...candidate, discarding: true } : candidate,
      )
      cardsRef.current = nextCards
      setCards(nextCards)
      scheduleRefill()
    },
    [scheduleRefill],
  )

  const eraseCardDuringDrag = useCallback(
    (uid: string | null) => {
      if (!uid || erasedCardIdsDuringDragRef.current.has(uid)) {
        return
      }

      erasedCardIdsDuringDragRef.current.add(uid)
      handleDiscardCard(uid)
    },
    [handleDiscardCard],
  )

  useEffect(() => {
    if (!guidanceApplied) return
    const id = window.setTimeout(() => setGuidanceApplied(null), 10_000)
    return () => window.clearTimeout(id)
  }, [guidanceApplied])

  useEffect(() => {
    return () => {
      if (refillTimerRef.current) {
        window.clearTimeout(refillTimerRef.current)
      }
      if (toolbarScrollbarHideTimerRef.current) {
        window.clearTimeout(toolbarScrollbarHideTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!eraserDragging) {
      return
    }

    const handleDocumentDragOver = (event: DragEvent) => {
      eraseCardDuringDrag(findWorkflowCardUidAtPoint(event.clientX, event.clientY))
    }

    const handleDocumentDrop = (event: DragEvent) => {
      eraseCardDuringDrag(findWorkflowCardUidAtPoint(event.clientX, event.clientY))
    }

    document.addEventListener('dragover', handleDocumentDragOver)
    document.addEventListener('drop', handleDocumentDrop)

    return () => {
      document.removeEventListener('dragover', handleDocumentDragOver)
      document.removeEventListener('drop', handleDocumentDrop)
    }
  }, [eraseCardDuringDrag, eraserDragging])

  useEffect(() => {
    const scrollArea = toolbarScrollAreaRef.current
    if (!scrollArea) {
      return
    }

    updateToolbarScrollbar()

    const handleWindowResize = () => {
      updateToolbarScrollbar()
    }

    window.addEventListener('resize', handleWindowResize)

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        window.removeEventListener('resize', handleWindowResize)
      }
    }

    const resizeObserver = new ResizeObserver(() => {
      updateToolbarScrollbar()
    })

    resizeObserver.observe(scrollArea)
    const scrollContent = scrollArea.firstElementChild
    if (scrollContent) {
      resizeObserver.observe(scrollContent)
    }

    return () => {
      window.removeEventListener('resize', handleWindowResize)
      resizeObserver.disconnect()
    }
  }, [activeThread?.id, pantryGroups, updateToolbarScrollbar])

  useEffect(() => {
    if (!guidanceExpanded) return
    guidanceInputRef.current?.focus()
  }, [guidanceExpanded])

  useEffect(() => {
    if (!guidanceExpanded) return

    const handlePointerDown = (event: PointerEvent) => {
      if (!guidancePillRef.current?.contains(event.target as Node)) {
        guidanceInputRef.current?.blur()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [guidanceExpanded])

  useEffect(() => {
    const handleDocumentDragOver = (event: DragEvent) => {
      setWorkflowAttachDragActive(dataTransferSupportsWorkflowAttach(event.dataTransfer))
    }

    const clearDragActive = () => {
      clearWorkflowAttachDragState(true)
    }

    document.addEventListener('dragover', handleDocumentDragOver)
    document.addEventListener('drop', clearDragActive)
    document.addEventListener('dragend', clearDragActive)

    return () => {
      document.removeEventListener('dragover', handleDocumentDragOver)
      document.removeEventListener('drop', clearDragActive)
      document.removeEventListener('dragend', clearDragActive)
    }
  }, [clearWorkflowAttachDragState])

  useEffect(() => {
    setSelectedGroupIds((current) => {
      const next = current.every((groupId) => pantryGroupMap.has(groupId))
        ? current
        : current.filter((groupId) => pantryGroupMap.has(groupId))
      selectedGroupIdsRef.current = next
      return next
    })
  }, [pantryGroupMap])

  const clearSuggestionContext = useCallback(() => {
    generationSeqRef.current += 1
    focusedPromptContextSeqRef.current += 1
    suppressSelectionGenerationRunsRef.current = 0

    if (generationDebounceRef.current) {
      window.clearTimeout(generationDebounceRef.current)
      generationDebounceRef.current = null
    }
    if (focusedPromptContextDebounceRef.current) {
      window.clearTimeout(focusedPromptContextDebounceRef.current)
      focusedPromptContextDebounceRef.current = null
    }
    if (refillTimerRef.current) {
      window.clearTimeout(refillTimerRef.current)
      refillTimerRef.current = null
    }

    clearPendingFocusedPromptContext()
    clearFocusedCardDisplayHold()
    activeFocusedGuidanceInstructionRef.current = null
    selectedGroupIdsRef.current = []
    selectedFilesRef.current = []
    editablePromptRef.current = ''
    setSelectedGroupIds([])
    setSelectedFiles([])
    setDiscardedHistory([])
    setRefilling(false)
    setRefreshing(false)
    setLoading(false)
    setCards([])
    setFocusedCard(null)
    setEditablePrompt('')
    setFocusedPromptDocument(null)
    setFocusedPromptDocumentSeed('')
    setFocusedPromptDocumentResultKey(null)
    setFocusedPromptDocumentLoading(false)
    setFocusedPromptSuggestions([])
    setFocusedPromptSuggestionLoading(false)
    setFocusedPromptSuggestionApplyingId(null)
    setFocusedPromptCardPulseScope(null)
    setFocusedPromptKeywords([])
    setFocusedActionError(null)
    focusedPromptDocumentCacheRef.current.clear()
    setGuidanceDraft('')
    setGuidanceApplied(null)
    commitGuidanceHistory([])
    setGuidanceError(null)
    cancelGuidanceProcessing()
    setHighlightTerms([])
    setClearSuggestionsGenerationNonce((current) => current + 1)
  }, [
    cancelGuidanceProcessing,
    clearFocusedCardDisplayHold,
    clearPendingFocusedPromptContext,
    commitGuidanceHistory,
  ])

  const addSelectedFile = useCallback((file: FileContext) => {
    if (!file.relativePath || !file.fileName) {
      return
    }

    setSelectedFiles((current) => {
      const next = upsertFileContexts(current, [file])
      selectedFilesRef.current = next
      return next
    })
  }, [])

  const removeSelectedGroup = useCallback((groupId: string) => {
    setDraggingGroupId((current) => (current === groupId ? null : current))
    setSelectedGroupIds((current) => {
      const next = current.filter((currentGroupId) => currentGroupId !== groupId)
      selectedGroupIdsRef.current = next
      return next
    })
  }, [])

  const removeSelectedFile = useCallback((relativePath: string) => {
    setSelectedFiles((current) => {
      const next = current.filter((candidate) => candidate.relativePath !== relativePath)
      selectedFilesRef.current = next
      return next
    })
  }, [])

  const addSelectedGroup = useCallback(
    (groupId: string) => {
      const group = pantryGroupMap.get(groupId)
      if (!group) {
        return false
      }

      setDraggingGroupId((current) => (current === groupId ? null : current))
      setSelectedGroupIds((current) => {
        const next = current.includes(groupId) ? current : [...current, groupId]
        selectedGroupIdsRef.current = next
        return next
      })
      return true
    },
    [pantryGroupMap],

  )

  const toggleToolbarGroup = useCallback(
    (group: ToolGroup) => {
      if (selectedGroupIdSet.has(group.id)) {
        removeSelectedGroup(group.id)
        return
      }

      addSelectedGroup(group.id)
    },
    [addSelectedGroup, removeSelectedGroup, selectedGroupIdSet],
  )

  const getSelectedGroupsForIds = useCallback(
    (groupIds: string[]) =>
      groupIds
        .map((groupId) => pantryGroupMap.get(groupId))
        .filter((group): group is ToolGroup => Boolean(group)),
    [pantryGroupMap],
  )

  const buildFocusedPromptContext = useCallback(
    (overrides: Partial<FocusedPromptContext> = {}): FocusedPromptContext => {
      const nextSelectedGroupIds = overrides.selectedGroupIds ?? selectedGroupIdsRef.current
      const nextSelectedGroups =
        overrides.selectedGroups ?? getSelectedGroupsForIds(nextSelectedGroupIds)

      return {
        selectedGroups: nextSelectedGroups,
        selectedGroupIds: nextSelectedGroupIds,
        selectedFiles: overrides.selectedFiles ?? selectedFilesRef.current,
      }
    },
    [getSelectedGroupsForIds],
  )

  const getCurrentCanvasSelectionContext = useCallback(
    (): FocusedPromptContext =>
      buildFocusedPromptContext({
        selectedGroupIds: selectedGroupIdsRef.current,
        selectedFiles: selectedFilesRef.current,
      }),
    [buildFocusedPromptContext],
  )

  useEffect(() => {
    getCurrentCanvasSelectionContextRef.current = getCurrentCanvasSelectionContext
    return () => {
      if (getCurrentCanvasSelectionContextRef.current === getCurrentCanvasSelectionContext) {
        getCurrentCanvasSelectionContextRef.current = null
      }
    }
  }, [getCurrentCanvasSelectionContext])

  const getFocusedPromptContextDraft = useCallback(
    () => pendingFocusedPromptContextRef.current ?? buildFocusedPromptContext(),
    [buildFocusedPromptContext],
  )

  const addFocusedPromptGroupById = useCallback(
    (groupId: string) => {
      const group = pantryGroupMap.get(groupId)
      if (!group) {
        return false
      }

      const currentContext = getFocusedPromptContextDraft()
      const currentGroupIds = currentContext.selectedGroupIds
      const nextSelectedGroupIds = currentGroupIds.includes(groupId)
        ? currentGroupIds
        : [...currentGroupIds, groupId]
      const nextSelectedGroups = getSelectedGroupsForIds(nextSelectedGroupIds)

      if (!currentGroupIds.includes(groupId)) {
        setDraggingGroupId((current) => (current === groupId ? null : current))
      }

      focusedPromptContextReconciliationRef.current?.(
        {
          ...currentContext,
          selectedGroups: nextSelectedGroups,
          selectedGroupIds: nextSelectedGroupIds,
        },
      )
      return true
    },
    [getFocusedPromptContextDraft, getSelectedGroupsForIds, pantryGroupMap],
  )

  const addFocusedPromptFiles = useCallback(
    (files: FileContext[]) => {
      const validFiles = files.filter((file) => file.relativePath && file.fileName)
      if (validFiles.length === 0) {
        return
      }

      const currentContext = getFocusedPromptContextDraft()
      const nextSelectedFiles = upsertFileContexts(currentContext.selectedFiles, validFiles)
      focusedPromptContextReconciliationRef.current?.(
        {
          ...currentContext,
          selectedFiles: nextSelectedFiles,
        },
      )
    },
    [getFocusedPromptContextDraft],
  )

  const removeFocusedPromptGroupById = useCallback(
    (groupId: string) => {
      const currentContext = getFocusedPromptContextDraft()
      const nextSelectedGroupIds = currentContext.selectedGroupIds.filter(
        (currentGroupId) => currentGroupId !== groupId,
      )
      if (nextSelectedGroupIds.length === currentContext.selectedGroupIds.length) {
        return
      }

      const nextSelectedGroups = getSelectedGroupsForIds(nextSelectedGroupIds)
      setDraggingGroupId((current) => (current === groupId ? null : current))
      focusedPromptContextReconciliationRef.current?.({
        ...currentContext,
        selectedGroups: nextSelectedGroups,
        selectedGroupIds: nextSelectedGroupIds,
      })
    },
    [getFocusedPromptContextDraft, getSelectedGroupsForIds],
  )

  const removeFocusedPromptFileByPath = useCallback(
    (relativePath: string) => {
      const currentContext = getFocusedPromptContextDraft()
      const nextSelectedFiles = currentContext.selectedFiles.filter(
        (selectedFile) => selectedFile.relativePath !== relativePath,
      )
      if (nextSelectedFiles.length === currentContext.selectedFiles.length) {
        return
      }

      focusedPromptContextReconciliationRef.current?.({
        ...currentContext,
        selectedFiles: nextSelectedFiles,
      })
    },
    [getFocusedPromptContextDraft],
  )

  const loadDroppedFileContext = useCallback(
    async (fileInfo: FileContext) => {
      addSelectedFile({
        fileName: fileInfo.fileName,
        relativePath: fileInfo.relativePath,
        type: fileInfo.type ?? 'file',
        mimeType: fileInfo.mimeType,
        size: fileInfo.size,
      })
    },
    [addSelectedFile],
  )

  const handleGuidanceDrop = useCallback(
    async (event: ReactDragEvent<HTMLDivElement>) => {
      if (
        !dataTransferSupportsWorkflowAttach(event.dataTransfer) &&
        !dataTransferHasFiles(event.dataTransfer)
      ) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      clearWorkflowAttachDragState()

      if (dataTransferIncludesType(event.dataTransfer, MARBLE_ERASER_DRAG_MIME)) {
        return
      }

      if (dataTransferHasFiles(event.dataTransfer)) {
        const paths = extractDroppedFilePaths(event.dataTransfer.files)
        if (paths.length === 0 || !onDropExternalFiles) {
          return
        }

        const importedEntries = await onDropExternalFiles(paths)
        const importedRootEntries = getImportedRootEntries(importedEntries)
        const fileContexts = importedRootEntries.map((entry) =>
          buildFileContextFromWorkspaceEntry(entry, importedEntries),
        )
        if (focusedCard) {
          addFocusedPromptFiles(fileContexts)
          settleWorkflowDropFocus(canvasDropTargetRef.current)
          return
        }
        for (const fileContext of fileContexts) {
          await loadDroppedFileContext(fileContext)
        }
        settleWorkflowDropFocus(canvasDropTargetRef.current)
        return
      }

      const parsedFile = parseDroppedWorkflowFile(event.dataTransfer)
      if (parsedFile) {
        if (focusedCard) {
          addFocusedPromptFiles([parsedFile])
          settleWorkflowDropFocus(canvasDropTargetRef.current)
          return
        }
        void loadDroppedFileContext(parsedFile)
        settleWorkflowDropFocus(canvasDropTargetRef.current)
        return
      }

      const groupId = getDroppedWorkflowGroupId(event.dataTransfer)
      if (!groupId || selectedGroupIdSet.has(groupId)) {
        return
      }

      if (focusedCard) {
        addFocusedPromptGroupById(groupId)
        settleWorkflowDropFocus(canvasDropTargetRef.current)
        return
      }

      addSelectedGroup(groupId)
      settleWorkflowDropFocus(canvasDropTargetRef.current)
    },
    [
      addFocusedPromptFiles,
      addFocusedPromptGroupById,
      addSelectedGroup,
      clearWorkflowAttachDragState,
      focusedCard,
      loadDroppedFileContext,
      onDropExternalFiles,
      selectedGroupIdSet,
    ],
  )

  const handleCanvasDragOver = useCallback(
    (event: ReactDragEvent<HTMLDivElement>) => {
      event.preventDefault()
      event.dataTransfer.dropEffect = dataTransferIncludesType(
        event.dataTransfer,
        MARBLE_ERASER_DRAG_MIME,
      )
        ? 'move'
        : 'copy'
    },
    [],
  )

  const handleCanvasDrop = useCallback(
    async (event: ReactDragEvent<HTMLDivElement>) => {
      event.preventDefault()
      clearWorkflowAttachDragState()

      if (dataTransferHasFiles(event.dataTransfer)) {
        const paths = extractDroppedFilePaths(event.dataTransfer.files)
        if (paths.length === 0 || !onDropExternalFiles) {
          return
        }

        const importedEntries = await onDropExternalFiles(paths)
        const importedRootEntries = getImportedRootEntries(importedEntries)
        const fileContexts = importedRootEntries.map((entry) =>
          buildFileContextFromWorkspaceEntry(entry, importedEntries),
        )
        if (focusedCard) {
          addFocusedPromptFiles(fileContexts)
          settleWorkflowDropFocus(canvasDropTargetRef.current)
          return
        }
        for (const fileContext of fileContexts) {
          await loadDroppedFileContext(fileContext)
        }
        settleWorkflowDropFocus(canvasDropTargetRef.current)
        return
      }

      const parsedFile = parseDroppedWorkflowFile(event.dataTransfer)
      if (parsedFile) {
        if (focusedCard) {
          addFocusedPromptFiles([parsedFile])
          settleWorkflowDropFocus(canvasDropTargetRef.current)
          return
        }
        await loadDroppedFileContext(parsedFile)
        settleWorkflowDropFocus(canvasDropTargetRef.current)
        return
      }

      const groupId = getDroppedWorkflowGroupId(event.dataTransfer)
      if (!groupId || selectedGroupIdSet.has(groupId)) {
        return
      }

      if (focusedCard) {
        addFocusedPromptGroupById(groupId)
        settleWorkflowDropFocus(canvasDropTargetRef.current)
        return
      }

      addSelectedGroup(groupId)
      settleWorkflowDropFocus(canvasDropTargetRef.current)
    },
    [
      addFocusedPromptFiles,
      addFocusedPromptGroupById,
      addSelectedGroup,
      focusedCard,
      loadDroppedFileContext,
      onDropExternalFiles,
      selectedGroupIdSet,
      clearWorkflowAttachDragState,
    ],
  )

  const loadSuggestions = useCallback(
    async (mode: 'generate' | 'refine') => {
      const requestId = ++generationSeqRef.current
      setGuidanceError(null)
      if (refillTimerRef.current) {
        window.clearTimeout(refillTimerRef.current)
        refillTimerRef.current = null
      }
      if (mode === 'generate') {
        setDiscardedHistory((current) => (current.length === 0 ? current : []))
        setRefilling(false)
        setCards(null)
      }
      if (mode === 'refine') {
        setRefreshing(true)
      } else {
        setLoading(true)
        setHighlightTerms([])
      }

      try {
        const effectiveGuidanceHistory = guidanceHistoryRef.current
        const nextCards =
          mode === 'refine' && (cardsRef.current?.length ?? 0) > 0
            ? await window.marble.refineAppWorkflowSuggestions({
                groups: selectedPayload,
                availableGroups: suggestionAvailableGroups,
                current: (cardsRef.current ?? [])
                  .filter((card) => !card.discarding)
                  .map(toWorkflowSuggestion),
                fileContexts: selectedFilePayload,
                workspaceContext: workspaceContextPayload,
                memoryContext,
                discarded: discardedHistory,
                count: WORKFLOW_SUGGESTION_COUNT,
                guidanceHistory: effectiveGuidanceHistory,
              })
            : await window.marble.generateAppWorkflowSuggestions({
                groups: selectedPayload,
                availableGroups: suggestionAvailableGroups,
                fileContexts: selectedFilePayload,
                workspaceContext: workspaceContextPayload,
                memoryContext,
                guidanceHistory: effectiveGuidanceHistory,
              })

        if (requestId !== generationSeqRef.current) {
          return
        }

        setCards(
          toCards(
            constrainWorkflowSuggestionsToSelectedContext({
              suggestions: nextCards.suggestions.slice(0, WORKFLOW_SUGGESTION_COUNT),
              selectedGroupIds,
              selectedFiles,
            }),
          ),
        )
      } catch {
        if (requestId !== generationSeqRef.current) {
          return
        }

        if (mode === 'generate') {
          setCards([])
        }
        setGuidanceError(
          mode === 'refine'
            ? 'Could not refresh suggestions. Try again in a moment.'
            : 'Could not generate suggestions. Try again in a moment.',
        )
      } finally {
        if (requestId === generationSeqRef.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [
      discardedHistory,
      memoryContext,
      selectedFilePayload,
      selectedFiles,
      selectedGroupIds,
      selectedPayload,
      suggestionAvailableGroups,
      workspaceContextPayload,
    ],
  )

  useEffect(() => {
    loadSuggestionsRef.current = loadSuggestions
  }, [loadSuggestions])

  const applyGuidanceSuggestions = useCallback(
    async (
      guidanceText: string,
      source: WorkflowGuidanceEntry['source'],
      explicitContext?: {
        selectedGroups: ToolGroup[]
        selectedGroupIds: string[]
        selectedFiles: FileContext[]
      },
    ) => {
      const normalizedGuidanceText = normalizeGuidanceText(guidanceText)
      if (!normalizedGuidanceText) {
        cancelGuidanceProcessing()
        return
      }

      const processingId = beginGuidanceProcessing()
      const requestId = ++generationSeqRef.current
      setGuidanceError(null)
      const currentGuidanceHistory = guidanceHistoryRef.current
      const nextGuidanceHistory = appendGuidanceHistory(currentGuidanceHistory, {
        source,
        text: normalizedGuidanceText,
      })
      commitGuidanceHistory(nextGuidanceHistory)
      setGuidanceApplied({ source, text: normalizedGuidanceText })
      setHighlightTerms(extractHighlightTerms(normalizedGuidanceText))

      try {
        if (generationDebounceRef.current) {
          window.clearTimeout(generationDebounceRef.current)
          generationDebounceRef.current = null
        }
        if (refillTimerRef.current) {
          window.clearTimeout(refillTimerRef.current)
          refillTimerRef.current = null
        }
        setRefilling(false)

        const effectiveSelectedGroups = explicitContext?.selectedGroups ?? selectedGroups
        const effectiveSelectedGroupIds = explicitContext?.selectedGroupIds ?? selectedGroupIds
        const effectiveSelectedFiles = explicitContext?.selectedFiles ?? selectedFiles
        const effectiveSelectedPayload = explicitContext
          ? buildWorkflowCapabilityPayload(effectiveSelectedGroups)
          : selectedPayload
        const effectiveSelectedFilePayload = explicitContext
          ? buildWorkflowFileContextPayload(effectiveSelectedFiles)
          : selectedFilePayload

        const result = await window.marble.refineAppWorkflowSuggestions({
          groups: effectiveSelectedPayload,
          availableGroups: effectiveSelectedPayload,
          current: (cardsRef.current ?? [])
            .filter((card) => !card.discarding)
            .map(toWorkflowSuggestion),
          fileContexts: effectiveSelectedFilePayload,
          workspaceContext: workspaceContextPayload,
          memoryContext,
          discarded: discardedHistory,
          count: WORKFLOW_SUGGESTION_COUNT,
          guidanceHistory: nextGuidanceHistory,
        })

        if (requestId !== generationSeqRef.current) {
          return
        }

        setCards(
          toCards(
            constrainWorkflowSuggestionsToSelectedContext({
              suggestions: result.suggestions.slice(0, WORKFLOW_SUGGESTION_COUNT),
              selectedGroupIds: effectiveSelectedGroupIds,
              selectedFiles: effectiveSelectedFiles,
            }),
          ),
        )
        if (nextGuidanceHistory !== currentGuidanceHistory) {
          // This path already refined suggestions for the new guidance.
          suppressSelectionGenerationRunsRef.current = Math.max(
            suppressSelectionGenerationRunsRef.current,
            1,
          )
        }
      } catch {
        if (requestId !== generationSeqRef.current) {
          return
        }

        setGuidanceError(
          source === 'ambient'
            ? 'Could not update suggestions from that suggestion.'
            : 'Could not update suggestions from that text request.',
        )
      } finally {
        finishGuidanceProcessing(processingId)
        if (requestId === generationSeqRef.current) {
          setRefreshing(false)
          setLoading(false)
        }
      }
    },
    [
      beginGuidanceProcessing,
      cancelGuidanceProcessing,
      commitGuidanceHistory,
      discardedHistory,
      finishGuidanceProcessing,
      memoryContext,
      selectedFilePayload,
      selectedFiles,
      selectedGroupIds,
      selectedGroups,
      selectedPayload,
      workspaceContextPayload,
    ],
  )

  useEffect(() => {
    applyGuidanceSuggestionsRef.current = applyGuidanceSuggestions
    return () => {
      if (applyGuidanceSuggestionsRef.current === applyGuidanceSuggestions) {
        applyGuidanceSuggestionsRef.current = null
      }
    }
  }, [applyGuidanceSuggestions])

  const submitTextGuidance = useCallback(async () => {
    const trimmed = guidanceDraft.trim()
    if (
      !trimmed ||
      focusedPromptSuggestionApplyingId !== null ||
      (!focusedCard && guidanceProcessing)
    ) {
      return
    }

    setGuidanceDraft('')
    if (focusedCard && focusedPromptInstructionRef.current) {
      await focusedPromptInstructionRef.current(
        trimmed,
        buildFocusedGuidanceInstructionOptions(),
      )
      return
    }

    await applyGuidanceSuggestions(trimmed, 'text')
  }, [
    applyGuidanceSuggestions,
    buildFocusedGuidanceInstructionOptions,
    focusedCard,
    focusedPromptSuggestionApplyingId,
    guidanceDraft,
    guidanceProcessing,
  ])

  const ambientCurrentCards = useMemo(
    () =>
      (cards ?? [])
        .filter((card) => !card.discarding)
        .map(toWorkflowSuggestion),
    [cards],
  )

  useEffect(() => {
    const requestId = ++ambientSuggestionSeqRef.current
    if (!aiReady) {
      setAmbientSuggestions([])
      return
    }
    if (guidanceProcessing) {
      return
    }

    const draft = guidanceDraft.trim()
    const timeout = window.setTimeout(async () => {
      const appliedGuidance: WorkflowGuidanceEntry[] = [
        ...guidanceHistory,
        ...(draft ? [{ source: 'text' as const, text: `Current draft: ${draft}` }] : []),
      ]

      try {
        const result = await window.marble.generateWorkflowAmbientSuggestions({
          groups: selectedPayload,
          availableGroups: buildWorkflowCapabilityPayload(pantryGroups),
          fileContexts: selectedFilePayload,
          workspaceContext: workspaceContextPayload,
          memoryContext,
          current: ambientCurrentCards,
          discarded: discardedHistory,
          guidanceHistory: appliedGuidance,
          count: WORKFLOW_AMBIENT_SUGGESTION_COUNT,
        })

        if (requestId !== ambientSuggestionSeqRef.current) {
          return
        }

        setAmbientSuggestions(result.suggestions.slice(0, WORKFLOW_AMBIENT_SUGGESTION_COUNT))
      } catch {
        if (requestId === ambientSuggestionSeqRef.current) {
          setAmbientSuggestions([])
        }
      }
    }, 650)

    return () => {
      window.clearTimeout(timeout)
    }
  }, [
    ambientCurrentCards,
    aiReady,
    discardedHistory,
    guidanceDraft,
    guidanceHistory,
    guidanceProcessing,
    memoryContext,
    pantryGroups,
    selectedFilePayload,
    selectedPayload,
    workspaceContextPayload,
  ])

  const selectAmbientSuggestion = useCallback(
    (suggestion: WorkflowAmbientSuggestion) => {
      const text = suggestion.text.trim()
      if (!text || guidanceProcessing) {
        return
      }

      const nextSelectedGroupIds = [
        ...selectedGroupIds,
        ...(suggestion.appIds ?? []).filter((appId) => pantryGroupMap.has(appId)),
      ].filter((appId, index, list) => list.indexOf(appId) === index)
      const nextSelectedGroups = nextSelectedGroupIds
        .map((appId) => pantryGroupMap.get(appId))
        .filter((group): group is ToolGroup => Boolean(group))
      const nextSelectedFiles = [
        ...selectedFiles,
        ...(suggestion.filePaths ?? [])
          .map((filePath) => ambientFileContextMap.get(filePath))
          .filter((file): file is FileContext => Boolean(file)),
      ].filter(
        (file, index, list) =>
          list.findIndex((candidate) => candidate.relativePath === file.relativePath) === index,
      )

      const addedExplicitContext =
        nextSelectedGroupIds.length !== selectedGroupIds.length ||
        nextSelectedFiles.length !== selectedFiles.length

      if (addedExplicitContext) {
        suppressSelectionGenerationRunsRef.current = Math.max(
          suppressSelectionGenerationRunsRef.current,
          2,
        )
      }
      if (nextSelectedGroupIds.length !== selectedGroupIds.length) {
        setSelectedGroupIds(nextSelectedGroupIds)
      }
      if (nextSelectedFiles.length !== selectedFiles.length) {
        setSelectedFiles(nextSelectedFiles)
      }

      setGuidanceDraft('')
      void applyGuidanceSuggestions(text, 'ambient', {
        selectedGroups: nextSelectedGroups,
        selectedGroupIds: nextSelectedGroupIds,
        selectedFiles: nextSelectedFiles,
      })
    },
    [
      ambientFileContextMap,
      applyGuidanceSuggestions,
      guidanceProcessing,
      pantryGroupMap,
      selectedFiles,
      selectedGroupIds,
    ],
  )

  useEffect(() => {
    if (generationDebounceRef.current) {
      window.clearTimeout(generationDebounceRef.current)
    }
    if (refillTimerRef.current) {
      window.clearTimeout(refillTimerRef.current)
      refillTimerRef.current = null
    }

    if (!aiReady) return
    if (suppressSelectionGenerationRunsRef.current > 0) {
      suppressSelectionGenerationRunsRef.current -= 1
      return
    }

    const latestGuidance = guidanceHistoryRef.current[guidanceHistoryRef.current.length - 1]
    if (
      !focusedCardRef.current &&
      guidanceProcessingRef.current &&
      latestGuidance
    ) {
      if (generationDebounceRef.current) {
        window.clearTimeout(generationDebounceRef.current)
        generationDebounceRef.current = null
      }
      if (refillTimerRef.current) {
        window.clearTimeout(refillTimerRef.current)
        refillTimerRef.current = null
      }

      setRefilling(false)
      setGuidanceError(null)
      const activeApplyGuidanceSuggestions = applyGuidanceSuggestionsRef.current
      const currentCanvasSelectionContext = getCurrentCanvasSelectionContextRef.current?.()
      if (!activeApplyGuidanceSuggestions || !currentCanvasSelectionContext) {
        return
      }
      void activeApplyGuidanceSuggestions(
        latestGuidance.text,
        latestGuidance.source,
        currentCanvasSelectionContext,
      )
      return
    }

    if (!hasSelectedCanvasContext) {
      if (guidanceHistoryRef.current.length === 0) {
        generationSeqRef.current += 1
        setRefilling(false)
        setRefreshing(false)
        setLoading(false)
        setGuidanceError(null)
        setCards([])
      }
      return
    }

    const liveCardCount = (cardsRef.current ?? []).filter((card) => !card.discarding).length
    const nextMode: 'generate' | 'refine' = liveCardCount > 0 ? 'refine' : 'generate'

    generationSeqRef.current += 1
    setRefilling(false)
    setGuidanceError(null)
    cancelGuidanceProcessing()

    if (nextMode === 'refine') {
      setRefreshing(true)
    } else {
      setLoading(true)
      setCards(null)
    }
    generationDebounceRef.current = window.setTimeout(() => {
      void loadSuggestionsRef.current?.(nextMode)
    }, 220)

    return () => {
      if (generationDebounceRef.current) {
        window.clearTimeout(generationDebounceRef.current)
      }
    }
  }, [
    cancelGuidanceProcessing,
    aiReady,
    clearSuggestionsGenerationNonce,
    hasSelectedCanvasContext,
    selectionGenerationKey,
    workspaceGenerationKey,
  ])

  useEffect(() => {
    if (!aiReady || !refilling || !cardsRef.current) {
      return
    }

    const remainingCards = (cardsRef.current ?? []).filter((card) => !card.discarding)
    const slotsToFill = Math.max(
      0,
      WORKFLOW_SUGGESTION_COUNT - remainingCards.length,
    )

    if (slotsToFill === 0) {
      setRefilling(false)
      return
    }

    let cancelled = false
    const requestId = ++generationSeqRef.current
    const effectiveGuidanceHistory = guidanceHistoryRef.current
    setRefreshing(true)

    void window.marble
      .refineAppWorkflowSuggestions({
        groups: selectedPayload,
        availableGroups: suggestionAvailableGroups,
        current: remainingCards.map(toWorkflowSuggestion),
        fileContexts: selectedFilePayload,
        workspaceContext: workspaceContextPayload,
        memoryContext,
        discarded: discardedHistory,
        count: slotsToFill,
        guidanceHistory: effectiveGuidanceHistory,
      })
      .then((result) => {
        if (cancelled || requestId !== generationSeqRef.current) {
          return
        }

        setCards((current) => {
          if (!current) {
            return current
          }

          const liveCards = current.filter((card) => !card.discarding)
          return [
            ...liveCards,
            ...toCards(
              constrainWorkflowSuggestionsToSelectedContext({
                suggestions: result.suggestions.slice(
                  0,
                  Math.max(0, WORKFLOW_SUGGESTION_COUNT - liveCards.length),
                ),
                selectedGroupIds,
                selectedFiles,
              }),
            ),
          ].slice(0, WORKFLOW_SUGGESTION_COUNT)
        })
      })
      .catch(() => {
        // Keep the remaining cards if refill fails.
      })
      .finally(() => {
        if (!cancelled && requestId === generationSeqRef.current) {
          setRefilling(false)
          setRefreshing(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [
    discardedHistory,
    aiReady,
    memoryContext,
    refilling,
    selectedFilePayload,
    selectedFiles,
    selectedGroupIds,
    selectedPayload,
    suggestionAvailableGroups,
    workspaceContextPayload,
  ])

  useEffect(() => {
    if (!activeThread) {
      return
    }

    cancelGuidanceProcessing()
  }, [
    activeThread,
    cancelGuidanceProcessing,
  ])

  useEffect(() => {
    return () => {
      focusedPromptContextSeqRef.current += 1
      activeFocusedGuidanceInstructionRef.current = null
      if (focusedPromptContextDebounceRef.current) {
        window.clearTimeout(focusedPromptContextDebounceRef.current)
        focusedPromptContextDebounceRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!activeThread || !focusedCard) {
      return
    }

    clearFocusedWorkflowCard()
  }, [activeThread, clearFocusedWorkflowCard, focusedCard])

  const updateFocusedPromptText = useCallback(
    (nextPrompt: string) => {
      setEditablePrompt(nextPrompt)
      setFocusedPromptKeywords((current) =>
        sanitizePromptKeywords(nextPrompt, [
          ...filterPromptKeywordsForContext(current, focusedPromptAnalysisGroups),
          ...detectPromptKeywordsFallback(nextPrompt, focusedPromptAnalysisGroups),
        ]),
      )
      setFocusedActionError(null)
    },
    [focusedPromptAnalysisGroups],
  )

  const syncFocusedCardPrompt = useCallback(
    (nextPrompt: string, metadata: FocusedPromptCardMetadata = {}) => {
      if (!focusedCardUid) {
        return
      }

      cardsRef.current =
        cardsRef.current?.map((card) =>
          card.uid === focusedCardUid ? { ...card, ...metadata, prompt: nextPrompt } : card,
        ) ?? null
      setCards((current) =>
        current?.map((card) =>
          card.uid === focusedCardUid ? { ...card, ...metadata, prompt: nextPrompt } : card,
        ) ?? current,
      )
    },
    [focusedCardUid],
  )

  const commitFocusedPromptEditorState = useCallback(
    (
      nextPrompt: string,
      documentResolution?: FocusedPromptDocumentResolution,
    ) => {
      setEditablePrompt(nextPrompt)
      setFocusedPromptDocumentSeed(nextPrompt)
      if (documentResolution) {
        setFocusedPromptDocument(documentResolution.document)
        setFocusedPromptDocumentResultKey(documentResolution.cacheKey)
        setFocusedPromptDocumentLoading(false)
      } else {
        setFocusedPromptDocument(null)
        setFocusedPromptDocumentResultKey(null)
      }
      setFocusedPromptSuggestions([])
      setFocusedPromptKeywords((current) =>
        sanitizePromptKeywords(nextPrompt, [
          ...filterPromptKeywordsForContext(current, focusedPromptAnalysisGroups),
          ...detectPromptKeywordsFallback(nextPrompt, focusedPromptAnalysisGroups),
        ]),
      )
      setFocusedActionError(null)
    },
    [focusedPromptAnalysisGroups],
  )

  const commitFocusedPrompt = useCallback(
    (nextPrompt: string, metadata: FocusedPromptCardMetadata = {}) => {
      commitFocusedPromptEditorState(nextPrompt)
      syncFocusedCardPrompt(nextPrompt, metadata)
    },
    [commitFocusedPromptEditorState, syncFocusedCardPrompt],
  )

  const resolveFocusedPromptDocument = useCallback(
    async ({
      cardUid,
      prompt,
      attachedToolNames,
      attachedToolNamesKey,
    }: {
      cardUid: string
      prompt: string
      attachedToolNames: string[]
      attachedToolNamesKey: string
    }): Promise<FocusedPromptDocumentResolution> => {
      const cacheKey = buildPromptDocumentCacheKey({
        cardUid,
        prompt,
        servicesKey: attachedToolNamesKey,
        memoryKey: focusedPromptMemoryKey,
      })

      if (focusedPromptDocumentCacheRef.current.has(cacheKey)) {
        return {
          cacheKey,
          document: focusedPromptDocumentCacheRef.current.get(cacheKey) ?? null,
        }
      }

      try {
        const result = await window.marble.generateWorkflowPromptTemplate({
          prompt,
          attachedToolNames,
          memoryContext,
        })
        const nextDocument = buildWorkflowPromptDocument(result)
        focusedPromptDocumentCacheRef.current.set(cacheKey, nextDocument)
        return { cacheKey, document: nextDocument }
      } catch {
        focusedPromptDocumentCacheRef.current.set(cacheKey, null)
        return { cacheKey, document: null }
      }
    },
    [focusedPromptMemoryKey, memoryContext],
  )

  const refreshFocusedCardsFromPrompt = useCallback(
    async (
      nextPrompt: string,
      instruction: string,
      options?: FocusedPromptInstructionOptions,
      metadata: FocusedPromptCardMetadata = {},
    ) => {
      const focusedCardUid = focusedCard?.uid
      if (!focusedCardUid) {
        return
      }

      const focusedPromptRequestId = focusedPromptContextSeqRef.current
      const currentCards = (cardsRef.current ?? []).filter((card) => !card.discarding)
      const activeIndex = currentCards.findIndex((card) => card.uid === focusedCardUid)
      if (activeIndex < 0) {
        return
      }

      const activeCard = currentCards[activeIndex]
      const current = currentCards.map((card, index) => ({
        ...toWorkflowSuggestion(card),
        prompt: index === activeIndex ? nextPrompt : card.prompt,
      }))
      const guidanceText =
        options?.guidanceText === null ? null : options?.guidanceText ?? instruction
      const statusText = options?.statusText === null ? null : options?.statusText ?? instruction
      const currentGuidanceHistory = guidanceHistoryRef.current
      const nextGuidanceHistory =
        guidanceText === null
          ? currentGuidanceHistory
          : appendGuidanceHistory(currentGuidanceHistory, {
              source: 'text',
              text: guidanceText,
            })
      const effectiveSelectedGroups = options?.selectedGroups ?? selectedGroups
      const effectiveSelectedGroupIds = options?.selectedGroupIds ?? selectedGroupIds
      const effectiveSelectedFiles = options?.selectedFiles ?? selectedFiles
      const hasTargetSelectedGroups = Array.isArray(options?.selectedGroups)
      const effectiveGroups = hasTargetSelectedGroups
        ? effectiveSelectedGroups
        : uniqueToolGroups([
            ...effectiveSelectedGroups,
            ...focusedCardGroups,
          ])
      const effectivePayload = buildWorkflowCapabilityPayload(effectiveGroups)
      const addedFocusedAppIds = effectiveSelectedGroupIds.filter(
        (appId) => !selectedGroupIds.includes(appId),
      )
      const removedFocusedAppIds = selectedGroupIds.filter(
        (appId) => !effectiveSelectedGroupIds.includes(appId),
      )
      const addedFocusedFilePaths = effectiveSelectedFiles
        .map((file) => file.relativePath)
        .filter(
          (filePath) =>
            filePath &&
            !selectedFiles.some((selectedFile) => selectedFile.relativePath === filePath),
        )
      const effectiveSelectedFilePathSet = new Set(
        effectiveSelectedFiles.map((file) => file.relativePath),
      )
      const removedFocusedFilePaths = selectedFiles
        .map((file) => file.relativePath)
        .filter((filePath) => filePath && !effectiveSelectedFilePathSet.has(filePath))
      const baseFocusedAppIds = activeCard.appIds ?? focusedCardGroups.map((group) => group.id)
      const nextFocusedAppIds = hasTargetSelectedGroups
        ? effectiveSelectedGroups
            .map((group) => group.id)
            .filter((appId, index, list) => list.indexOf(appId) === index)
        : addedFocusedAppIds.length > 0 || removedFocusedAppIds.length > 0
          ? [...baseFocusedAppIds, ...addedFocusedAppIds]
              .filter((appId) => !removedFocusedAppIds.includes(appId))
              .filter((appId, index, list) => list.indexOf(appId) === index)
          : null
      const nextFocusedCard: WorkflowCard = {
        ...activeCard,
        ...metadata,
        prompt: nextPrompt,
        ...(nextFocusedAppIds ? { appIds: nextFocusedAppIds } : {}),
        ...(addedFocusedFilePaths.length > 0 || removedFocusedFilePaths.length > 0
          ? {
              filePaths: [...(activeCard.filePaths ?? []), ...addedFocusedFilePaths].filter(
                (filePath, index, list) =>
                  !removedFocusedFilePaths.includes(filePath) &&
                  list.indexOf(filePath) === index,
              ),
            }
          : {}),
      }
      const alternativeCount = Math.max(0, WORKFLOW_SUGGESTION_COUNT - 1)
      const promptDocumentAttachedToolNames = effectiveGroups.map((group) => group.name)
      const promptDocumentResolutionPromise = resolveFocusedPromptDocument({
        cardUid: focusedCardUid,
        prompt: nextPrompt,
        attachedToolNames: promptDocumentAttachedToolNames,
        attachedToolNamesKey: promptDocumentAttachedToolNames.join('\u0000'),
      })
      focusedPromptDocumentSeqRef.current += 1

      const commitRefreshState = (
        nextCards: WorkflowCard[],
        documentResolution: FocusedPromptDocumentResolution,
      ) => {
        if (focusedPromptRequestId !== focusedPromptContextSeqRef.current) {
          return
        }

        suppressSelectionGenerationRunsRef.current = Math.max(
          suppressSelectionGenerationRunsRef.current,
          1,
        )
        if (options?.contextReconciliation === true) {
          selectedGroupIdsRef.current = effectiveSelectedGroupIds
          selectedFilesRef.current = effectiveSelectedFiles
          setSelectedGroupIds(effectiveSelectedGroupIds)
          setSelectedFiles(effectiveSelectedFiles)
          clearPendingFocusedPromptContext()
        }
        cardsRef.current = nextCards
        setCards(nextCards)
        setFocusedCard(nextFocusedCard)
        commitFocusedPromptEditorState(nextPrompt, documentResolution)
        commitGuidanceHistory(nextGuidanceHistory)
        setGuidanceApplied(statusText === null ? null : { source: 'text', text: statusText })
        setHighlightTerms(statusText === null ? [] : extractHighlightTerms(statusText))
      }

      if (alternativeCount === 0) {
        const nextCards = currentCards.map((card) =>
          card.uid === focusedCardUid ? nextFocusedCard : card,
        )
        const documentResolution = await promptDocumentResolutionPromise
        commitRefreshState(nextCards, documentResolution)
        return
      }

      const requestId = ++generationSeqRef.current
      let result: Awaited<ReturnType<typeof window.marble.refineAppWorkflowSuggestions>> | null =
        null
      try {
        result = await window.marble.refineAppWorkflowSuggestions({
          groups: effectivePayload,
          availableGroups: effectivePayload,
          current,
          fileContexts: buildWorkflowFileContextPayload(effectiveSelectedFiles),
          workspaceContext: workspaceContextPayload,
          memoryContext,
          discarded: discardedHistory,
          count: alternativeCount,
          guidanceHistory: nextGuidanceHistory,
        })
      } catch {
        if (requestId !== generationSeqRef.current) {
          return
        }

        const nextCards = currentCards.map((card) =>
          card.uid === focusedCardUid ? nextFocusedCard : card,
        )
        const documentResolution = await promptDocumentResolutionPromise
        if (requestId !== generationSeqRef.current) {
          return
        }
        commitRefreshState(nextCards, documentResolution)
        return
      }

      if (requestId !== generationSeqRef.current) {
        return
      }

      const refreshedAlternatives = toCards(
        constrainWorkflowSuggestionsToSelectedContext({
          suggestions: result.suggestions.slice(0, alternativeCount),
          selectedGroupIds: effectiveSelectedGroupIds,
          selectedFiles: effectiveSelectedFiles,
        }),
      )
      const fallbackAlternatives = currentCards.filter((card) => card.uid !== focusedCardUid)
      const alternatives = [...refreshedAlternatives, ...fallbackAlternatives].slice(
        0,
        alternativeCount,
      )

      const nextCards: WorkflowCard[] = []
      let alternativeIndex = 0

      for (let index = 0; index < WORKFLOW_SUGGESTION_COUNT; index += 1) {
        if (index === activeIndex) {
          nextCards.push(nextFocusedCard)
          continue
        }

        const alternative = alternatives[alternativeIndex]
        alternativeIndex += 1
        if (alternative) {
          nextCards.push(alternative)
        }
      }

      const documentResolution = await promptDocumentResolutionPromise
      if (requestId !== generationSeqRef.current) {
        return
      }
      commitRefreshState(nextCards, documentResolution)
    },
    [
      clearPendingFocusedPromptContext,
      commitFocusedPromptEditorState,
      commitGuidanceHistory,
      discardedHistory,
      focusedCard?.uid,
      focusedCardGroups,
      memoryContext,
      resolveFocusedPromptDocument,
      selectedFiles,
      selectedGroupIds,
      selectedGroups,
      workspaceContextPayload,
    ],
  )

  const applyFocusedPromptInstruction = useCallback(
    async (
      instruction: string,
      options?: FocusedPromptInstructionOptions,
    ) => {
      const prompt = editablePromptRef.current.trim()
      const normalizedInstruction = normalizeGuidanceText(instruction)
      const contextReconciliation = options?.contextReconciliation === true
      const contextOnlyReconciliation =
        contextReconciliation &&
        options?.guidanceText === null &&
        options?.statusText === null &&
        normalizedInstruction === FOCUSED_PROMPT_CONTEXT_RECONCILIATION_INSTRUCTION
      if (!focusedCard || !prompt || !normalizedInstruction) {
        if (contextReconciliation) {
          clearPendingFocusedPromptContext()
        }
        setFocusedPromptCardPulseScope(null)
        return
      }

      holdFocusedCardDisplay()
      const requestId = ++focusedPromptContextSeqRef.current
      setFocusedPromptCardPulseScope(options?.refreshCards ? 'canvas' : 'focused')
      if (!contextOnlyReconciliation) {
        activeFocusedGuidanceInstructionRef.current = normalizedInstruction
      }
      guidanceProcessingRef.current = true
      setGuidanceProcessing(true)
      setGuidanceError(null)
      setFocusedActionError(null)

      try {
        const effectiveSelectedGroups = options?.selectedGroups ?? selectedGroups
        const effectiveSelectedFiles = options?.selectedFiles ?? selectedFiles
        const targetServices = contextReconciliation
          ? effectiveSelectedGroups.map((group) => group.name)
          : undefined
        const targetFiles = contextReconciliation
          ? buildWorkflowFileContextPayload(effectiveSelectedFiles, {
              includeContentPreview: false,
            })
          : undefined
        const result = await window.marble.applyWorkflowPromptTemplateSuggestion({
          prompt,
          suggestion: contextReconciliation
            ? FOCUSED_PROMPT_CONTEXT_RECONCILIATION_LABEL
            : normalizedInstruction,
          instruction: normalizedInstruction,
          services: targetServices ?? focusedPromptAnalysisServices,
          targetServices,
          targetFiles,
          memoryContext,
        })
        if (requestId !== focusedPromptContextSeqRef.current) {
          return
        }

        const nextPrompt = result.prompt.trim()
        if (!nextPrompt) {
          return
        }

        const metadata = buildFocusedPromptCardMetadata(result)
        if (options?.refreshCards) {
          await refreshFocusedCardsFromPrompt(nextPrompt, normalizedInstruction, options, metadata)
        } else {
          commitFocusedPrompt(nextPrompt, metadata)
          setGuidanceApplied({ source: 'text', text: normalizedInstruction })
        }
      } catch {
        if (requestId !== focusedPromptContextSeqRef.current) {
          return
        }
        setGuidanceError('Could not update the prompt from that request.')
      } finally {
        if (requestId === focusedPromptContextSeqRef.current) {
          if (activeFocusedGuidanceInstructionRef.current === normalizedInstruction) {
            activeFocusedGuidanceInstructionRef.current = null
          }
          guidanceProcessingRef.current = false
          setGuidanceProcessing(false)
          setFocusedPromptCardPulseScope(null)
          if (options?.contextReconciliation === true) {
            clearPendingFocusedPromptContext()
          }
        }
      }
    },
    [
      clearPendingFocusedPromptContext,
      commitFocusedPrompt,
      focusedCard,
      focusedPromptAnalysisServices,
      holdFocusedCardDisplay,
      memoryContext,
      refreshFocusedCardsFromPrompt,
      selectedFiles,
      selectedGroups,
    ],
  )

  useEffect(() => {
    focusedPromptInstructionRef.current = applyFocusedPromptInstruction
    return () => {
      focusedPromptInstructionRef.current = null
    }
  }, [applyFocusedPromptInstruction])

  const queueFocusedPromptContextReconciliation = useCallback(
    (context: FocusedPromptContext) => {
      if (!focusedCard) {
        return
      }

      if (focusedPromptContextDebounceRef.current) {
        window.clearTimeout(focusedPromptContextDebounceRef.current)
      }

      holdFocusedCardDisplay()
      setFocusedPromptCardPulseScope('canvas')
      setPendingFocusedPromptContextState(context)
      const activeGuidanceInstruction = activeFocusedGuidanceInstructionRef.current
      if (activeGuidanceInstruction) {
        setGuidanceError(null)
        setFocusedActionError(null)
        void applyFocusedPromptInstruction(activeGuidanceInstruction, {
          contextReconciliation: true,
          refreshCards: true,
          selectedGroups: context.selectedGroups,
          selectedGroupIds: context.selectedGroupIds,
          selectedFiles: context.selectedFiles,
        })
        return
      }

      focusedPromptContextSeqRef.current += 1
      setGuidanceApplied(null)
      setHighlightTerms([])
      setGuidanceError(null)
      setFocusedActionError(null)

      focusedPromptContextDebounceRef.current = window.setTimeout(() => {
        focusedPromptContextDebounceRef.current = null
        void applyFocusedPromptInstruction(FOCUSED_PROMPT_CONTEXT_RECONCILIATION_INSTRUCTION, {
          contextReconciliation: true,
          refreshCards: true,
          selectedGroups: context.selectedGroups,
          selectedGroupIds: context.selectedGroupIds,
          selectedFiles: context.selectedFiles,
          guidanceText: null,
          statusText: null,
        })
      }, 160)
    },
    [
      applyFocusedPromptInstruction,
      focusedCard,
      holdFocusedCardDisplay,
      setPendingFocusedPromptContextState,
    ],
  )

  useEffect(() => {
    focusedPromptContextReconciliationRef.current = queueFocusedPromptContextReconciliation
    return () => {
      focusedPromptContextReconciliationRef.current = null
    }
  }, [queueFocusedPromptContextReconciliation])

  useEffect(() => {
    if (!focusedCard) {
      focusedPromptDocumentSeqRef.current += 1
      focusedPromptSuggestionSeqRef.current += 1
      setFocusedPromptDocument(null)
      setFocusedPromptDocumentSeed('')
      setFocusedPromptDocumentResultKey(null)
      setFocusedPromptDocumentLoading(false)
      setFocusedPromptSuggestions([])
      setFocusedPromptSuggestionLoading(false)
      setFocusedPromptSuggestionApplyingId(null)
      setFocusedPromptCardPulseScope(null)
      focusedPromptKeywordSeqRef.current += 1
      setFocusedPromptKeywords([])
      setFocusedActionError(null)
      return
    }

    const trimmedPrompt = editablePrompt.trim()
    if (!trimmedPrompt) {
      focusedPromptSuggestionSeqRef.current += 1
      setFocusedPromptSuggestions([])
      setFocusedPromptSuggestionLoading(false)
      setFocusedPromptSuggestionApplyingId(null)
      setFocusedPromptCardPulseScope(null)
      focusedPromptKeywordSeqRef.current += 1
      setFocusedPromptKeywords([])
    }
  }, [editablePrompt, focusedCard])

  useEffect(() => {
    if (!aiReady || !focusedCardUid) {
      return
    }

    const prompt = focusedPromptDocumentSeed
    if (!prompt.trim()) {
      focusedPromptDocumentSeqRef.current += 1
      setFocusedPromptDocument(null)
      setFocusedPromptDocumentResultKey(null)
      setFocusedPromptDocumentLoading(false)
      return
    }

    const cacheKey = buildPromptDocumentCacheKey({
      cardUid: focusedCardUid,
      prompt,
      servicesKey: focusedPromptAnalysisServicesKey,
      memoryKey: focusedPromptMemoryKey,
    })
    if (focusedPromptDocumentCacheRef.current.has(cacheKey)) {
      focusedPromptDocumentSeqRef.current += 1
      setFocusedPromptDocument(focusedPromptDocumentCacheRef.current.get(cacheKey) ?? null)
      setFocusedPromptDocumentResultKey(cacheKey)
      setFocusedPromptDocumentLoading(false)
      return
    }

    const requestId = ++focusedPromptDocumentSeqRef.current
    setFocusedPromptDocument(null)
    setFocusedPromptDocumentResultKey(null)
    setFocusedPromptDocumentLoading(true)

    resolveFocusedPromptDocument({
      cardUid: focusedCardUid,
      prompt,
      attachedToolNames: focusedPromptTemplateAttachedToolNames,
      attachedToolNamesKey: focusedPromptAnalysisServicesKey,
    })
      .then((resolution) => {
        if (requestId !== focusedPromptDocumentSeqRef.current) {
          return
        }

        setFocusedPromptDocument(resolution.document)
        setFocusedPromptDocumentResultKey(resolution.cacheKey)
      })
      .finally(() => {
        if (requestId === focusedPromptDocumentSeqRef.current) {
          setFocusedPromptDocumentLoading(false)
        }
      })
  }, [
    focusedCardUid,
    aiReady,
    focusedPromptAnalysisServicesKey,
    focusedPromptDocumentSeed,
    focusedPromptTemplateAttachedToolNames,
    focusedPromptMemoryKey,
    resolveFocusedPromptDocument,
  ])

  useEffect(() => {
    if (!aiReady || !focusedCard) {
      return
    }

    const prompt = editablePrompt.trim()
    if (!prompt || focusedPromptSuggestionApplyingId) {
      return
    }

    const requestId = ++focusedPromptSuggestionSeqRef.current
    const timeoutId = window.setTimeout(() => {
      setFocusedPromptSuggestionLoading(true)

      window.marble
        .generateWorkflowPromptTemplateSuggestions({
          prompt,
          services: focusedPromptAnalysisServices,
          memoryContext,
        })
        .then((result) => {
          if (requestId !== focusedPromptSuggestionSeqRef.current) {
            return
          }

          setFocusedPromptSuggestions(result.suggestions)
        })
        .catch(() => {
          if (requestId !== focusedPromptSuggestionSeqRef.current) {
            return
          }

          setFocusedPromptSuggestions([])
        })
        .finally(() => {
          if (requestId === focusedPromptSuggestionSeqRef.current) {
            setFocusedPromptSuggestionLoading(false)
          }
        })
    }, 450)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [
    editablePrompt,
    aiReady,
    focusedCard,
    focusedPromptAnalysisServices,
    focusedPromptSuggestionApplyingId,
    memoryContext,
  ])

  useEffect(() => {
    if (!aiReady || !focusedCard) {
      return
    }

    const trimmedPrompt = editablePrompt.trim()
    if (!trimmedPrompt) {
      return
    }

    const requestId = ++focusedPromptKeywordSeqRef.current
    const timeoutId = window.setTimeout(() => {
      const fallbackKeywords = detectPromptKeywordsFallback(
        editablePrompt,
        focusedPromptAnalysisGroups,
      )

      window.marble
        .detectWorkflowPromptKeywords({
          prompt: editablePrompt,
          services: focusedPromptAnalysisServices,
          groups: focusedPromptAnalysisGroups,
          memoryContext,
        })
        .then((result) => {
          if (requestId !== focusedPromptKeywordSeqRef.current) {
            return
          }

          setFocusedPromptKeywords(
            sanitizePromptKeywords(editablePrompt, [
              ...filterPromptKeywordsForContext(result.keywords, focusedPromptAnalysisGroups),
              ...filterPromptKeywordsForContext(fallbackKeywords, focusedPromptAnalysisGroups),
            ]),
          )
        })
        .catch(() => {
          if (requestId !== focusedPromptKeywordSeqRef.current) {
            return
          }

          setFocusedPromptKeywords(
            filterPromptKeywordsForContext(fallbackKeywords, focusedPromptAnalysisGroups),
          )
        })
    }, 220)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [
    editablePrompt,
    aiReady,
    focusedCard,
    focusedPromptAnalysisGroups,
    focusedPromptAnalysisServices,
    memoryContext,
  ])

  const applyFocusedPromptSuggestion = useCallback(
    async (suggestion: WorkflowPromptTemplateSuggestion) => {
      const prompt = editablePrompt.trim()
      if (!prompt || focusedPromptSuggestionApplyingId) {
        return
      }

      holdFocusedCardDisplay()
      focusedPromptSuggestionSeqRef.current += 1
      setFocusedPromptCardPulseScope('focused')
      setFocusedPromptSuggestionApplyingId(suggestion.id)
      setFocusedPromptSuggestionLoading(false)
      setFocusedActionError(null)

      try {
        const result = await window.marble.applyWorkflowPromptTemplateSuggestion({
          prompt,
          suggestion: suggestion.label,
          instruction: suggestion.instruction,
          services: focusedPromptAnalysisServices,
          memoryContext,
        })
        const nextPrompt = result.prompt.trim()
        if (!nextPrompt) {
          return
        }

        commitFocusedPrompt(nextPrompt, buildFocusedPromptCardMetadata(result))
      } catch {
        setFocusedActionError('Could not apply that suggestion.')
      } finally {
        setFocusedPromptSuggestionApplyingId(null)
        setFocusedPromptCardPulseScope(null)
      }
    },
    [
      editablePrompt,
      commitFocusedPrompt,
      focusedPromptAnalysisServices,
      focusedPromptSuggestionApplyingId,
      holdFocusedCardDisplay,
      memoryContext,
    ],
  )

  const addFocusedPromptGroup = useCallback(
    (group: ToolGroup) => {
      if (!focusedCard) {
        toggleToolbarGroup(group)
        return
      }

      addFocusedPromptGroupById(group.id)
    },
    [addFocusedPromptGroupById, focusedCard, toggleToolbarGroup],
  )

  if (!activeThread && !aiReady) {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-[#d0d6dd]">Connect an AI provider to create and run tasks.</p>
          <button
            type="button"
            onClick={onConnectAi}
            className="rounded-xl bg-[#3b6b8a] px-4 py-2 text-sm text-white hover:bg-[#4a7d9e]"
          >
            Connect AI in Settings
          </button>
        </div>
        {canvasFiles ? <CanvasFilesStrip {...canvasFiles} /> : null}
      </div>
    )
  }

  if (!activeThread && pantryGroups.length === 0) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <div className="flex h-full min-h-[200px] items-center justify-center text-center">
          <div className="max-w-xs">
            <p className="text-sm font-medium text-[#d0d6dd]">No apps yet</p>
            <p className="mt-2 text-xs leading-5 text-[#788390]">
              Connect apps in MCP settings, then drag them into the canvas to explore task ideas.
            </p>
            <button
              type="button"
              onClick={onOpenMcpSettings}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#2f4554] px-4 py-2 text-xs font-medium text-[#dce9f2] transition hover:bg-[#3a5568]"
            >
              <TerminalSquare className="size-3.5" />
              Open MCP Settings
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (activeThread) {
    return (
      <WorkflowThreadView
        aiReady={aiReady}
        onConnectAi={onConnectAi}
        activeThread={activeThread}
        pantryGroups={pantryGroups}
        pantryGroupMap={pantryGroupMap}
        memoryContext={memoryContext}
        workspaceContext={workspaceContextPayload}
        fileContextMap={ambientFileContextMap}
        workspaceRoot={workspaceRoot}
        workspaceFiles={workspaceFiles}
        toolGroups={pantryGroups}
        onOpenWorkspacePath={onOpenWorkspacePath}
        onDropExternalFiles={onDropExternalFiles}
        onContinueThread={onContinueThread}
        onStopThread={onStopThread}
        onSubmitImageRefinement={onSubmitImageRefinement}
        onBackFromWorkflowThread={onBackFromWorkflowThread}
        draggingGroupId={draggingGroupId}
        onDraggingGroupIdChange={setDraggingGroupId}
        getThreadScrollTop={getThreadScrollTop}
        saveThreadScrollTop={saveThreadScrollTop}
        toolbarScrollAreaRef={toolbarScrollAreaRef}
        toolbarScrollbarVisible={toolbarScrollbarVisible}
        toolbarScrollbarMetrics={toolbarScrollbarMetrics}
        onToolbarScroll={handleToolbarScroll}
        canvasFiles={canvasFiles}
        chatSearchScrollTarget={chatSearchScrollTarget}
        onChatSearchScrollHandled={onChatSearchScrollHandled}
        tooltipsEnabled={canvasVisible}
      />
    )
  }

  const draftRunAppId = focusedCard ? buildCanvasAppId(focusedCardGroups) : ''
  const draftConnectors = focusedCardGroups.map((group) => ({
    id: group.id,
    name: group.name,
    iconUrl: group.iconUrl,
    iconName: group.iconName,
    color: group.color,
  }))
  const promptEditorOpen = Boolean(focusedCard)
  const floatingAmbientSuggestionsVisible =
    !promptEditorOpen && !loading && !refilling && displayCanvasCards.length === 0

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden pb-4 pl-4 pr-2 pt-4">
      <div className="min-h-[42px] shrink-0 pb-2">
        <div className="relative flex items-start justify-between gap-3">
          <div className="flex min-h-[28px] items-center gap-2">
            {hasClearableSuggestionContext ? (
              <button
                type="button"
                data-testid="workflow-clear-context"
                onClick={clearSuggestionContext}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-[#c0cad4] transition hover:bg-white/8"
              >
                Clear
              </button>
            ) : (
              <button
                type="button"
                aria-hidden="true"
                tabIndex={-1}
                className="invisible inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-[#c0cad4]"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-2">
        <div
          ref={canvasDropTargetRef}
          data-testid="workflow-canvas-drop-target"
          data-focus-composer-on-type="true"
          data-selected-group-ids={selectedGroupIds.join(',')}
          data-selected-file-paths={selectedFiles.map((file) => file.relativePath).join(',')}
          tabIndex={-1}
          onDragOver={handleCanvasDragOver}
          onDrop={handleCanvasDrop}
          className="relative flex min-h-0 min-w-0 flex-1 flex-col rounded-[26px] outline-none transition"
        >
          <div
            className="relative min-h-0 flex-1 overflow-hidden rounded-[26px] px-4 pb-6 pt-4"
          >
            <style>{`
              @keyframes workflow-card-breathe {
                0%, 100% { opacity: 0.45; }
                50% { opacity: 0.85; }
              }
              @keyframes workflow-footer-focus-slide {
                0% { opacity: 0.96; transform: translateX(-18px); }
                100% { opacity: 1; transform: translateX(0); }
              }
              @keyframes workflow-footer-center-slide {
                0% { opacity: 0.96; transform: translateX(18px); }
                100% { opacity: 1; transform: translateX(0); }
              }
            `}</style>
            {loading && cards === null ? (
              <div className="flex h-full min-h-[220px] items-center justify-center">
                <div className="flex items-center gap-2 text-[12px] text-[#8192a0]">
                  <LoaderCircle className="size-4 animate-spin" />
                  Building cards...
                </div>
              </div>
            ) : displayCanvasCards.length > 0 || refilling ? (
              <>
                <div
                  className={
                    promptEditorOpen
                      ? 'grid h-full w-full grid-cols-1 gap-5 lg:grid-cols-[minmax(180px,260px)_minmax(0,1fr)] 2xl:grid-cols-[minmax(200px,280px)_minmax(0,1fr)]'
                      : 'mx-auto flex h-full w-full max-w-[1320px] items-center justify-center'
                  }
                >
                  <div className={promptEditorOpen ? 'min-h-0 pr-1' : 'w-full'}>
                    {promptEditorOpen && focusedCard ? (
                      <div className="flex h-full min-h-0 flex-col justify-start gap-1.5">
                        {displayCanvasCards.map((card) => {
                          const active = card.uid === focusedCard.uid
                          const cardBreathing =
                            card.regenerating ||
                            (focusedCanvasCardBreathing
                              ? true
                              : focusedEditCardBreathing
                                ? active
                                : canvasBreathing)

                          return (
                            <button
                              key={card.uid}
                              type="button"
                              data-workflow-card-uid={card.uid}
                              disabled={card.discarding || cardBreathing}
                              onClick={() => selectWorkflowCard(card)}
                              className={`w-full rounded-md px-4 py-3 text-left transition-all ${
                                card.discarding
                                  ? 'pointer-events-none scale-95 opacity-0'
                                  : active
                                    ? 'border-l-[3px] border-[#7aacca] bg-[#2f39464d] text-white'
                                    : cardBreathing
                                      ? 'pointer-events-none opacity-60'
                                      : 'text-[#8a95a3] hover:bg-[#2f394638] hover:text-[#b0b8c2]'
                              }`}
                              style={
                                cardBreathing && !card.discarding
                                  ? { animation: 'workflow-card-breathe 2s ease-in-out infinite' }
                                  : undefined
                              }
                            >
                              <span className="text-[15px] font-medium leading-snug">
                                {renderHighlightedText(card.label, highlightTerms)}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                        {displayCanvasCards.map((card) => {
                          const cardBreathing = card.regenerating || canvasBreathing

                          return (
                            <div
                              key={card.uid}
                              role="button"
                              tabIndex={card.discarding || cardBreathing ? -1 : 0}
                              aria-label={`Use task ${card.label}`}
                              data-workflow-card-uid={card.uid}
                              onContextMenu={(event) => {
                                event.preventDefault()
                                handleDiscardCard(card.uid)
                              }}
                              onDragEnter={(event) => {
                                if (
                                  !dataTransferIncludesType(
                                    event.dataTransfer,
                                    MARBLE_ERASER_DRAG_MIME,
                                  )
                                ) {
                                  return
                                }

                                event.preventDefault()
                                eraseCardDuringDrag(card.uid)
                              }}
                              onDragOver={(event) => {
                                if (
                                  !dataTransferIncludesType(
                                    event.dataTransfer,
                                    MARBLE_ERASER_DRAG_MIME,
                                  )
                                ) {
                                  return
                                }

                                event.preventDefault()
                                event.dataTransfer.dropEffect = 'move'
                              }}
                              onDrop={(event) => {
                                if (
                                  !dataTransferIncludesType(
                                    event.dataTransfer,
                                    MARBLE_ERASER_DRAG_MIME,
                                  )
                                ) {
                                  return
                                }

                                event.preventDefault()
                              }}
                              onClick={() => {
                                if (card.discarding || card.regenerating) {
                                  return
                                }
                                selectWorkflowCard(card)
                              }}
                              onKeyDown={(event) => {
                                if (event.target !== event.currentTarget) {
                                  return
                                }
                                if (event.key !== 'Enter' && event.key !== ' ') {
                                  return
                                }

                                event.preventDefault()
                                if (card.discarding || card.regenerating) {
                                  return
                                }
                                selectWorkflowCard(card)
                              }}
                              className={`group flex min-h-[260px] flex-col overflow-hidden rounded-2xl border p-6 text-left transition-all duration-300 ${
                                card.discarding
                                  ? 'pointer-events-none scale-95 opacity-0'
                                  : cardBreathing
                                    ? 'pointer-events-none border-white/8 bg-[rgba(26,31,38,0.94)]'
                                    : 'cursor-pointer border-white/8 bg-[rgba(26,31,38,0.94)] hover:-translate-y-0.5 hover:border-[#7aacca]/30 hover:bg-[rgba(30,36,44,0.98)]'
                              }`}
                              style={
                                cardBreathing && !card.discarding
                                  ? { animation: 'workflow-card-breathe 2s ease-in-out infinite' }
                                  : undefined
                              }
                              title={eraserDragging ? 'Drag eraser across cards to discard' : undefined}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <p className="text-[18px] font-semibold leading-tight text-[#eef2f6]">
                                  {renderHighlightedText(card.label, highlightTerms)}
                                </p>
                              </div>
                              {card.summary ? (
                                <p className="mt-3 text-[14px] leading-6 text-[#93a0ad]">
                                  {renderHighlightedText(card.summary, highlightTerms)}
                                </p>
                              ) : null}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {promptEditorOpen ? (
                    <section
                      data-testid="workflow-prompt-editor"
                      className="relative flex h-full min-h-0 flex-col overflow-visible rounded-[22px] border border-white/8 bg-[#1a1f26f0]"
                    >
                      {E2E_TEST_HOOKS_ENABLED ? (
                        <output
                          hidden
                          data-testid="workflow-prompt-editor-state"
                          data-focused-card-uid={focusedCard?.uid ?? ''}
                          data-focused-card-prompt={focusedCard?.prompt ?? ''}
                          data-editable-prompt={editablePrompt}
                          data-focused-action-prompt={focusedActionPrompt}
                          data-structured-prompt-ready={
                            currentFocusedPromptDocument ? 'true' : 'false'
                          }
                        />
                      ) : null}
                      <div className="min-h-0 flex-1 overflow-visible px-4 pb-16 pt-4">
                        {focusedActionError ? (
                          <p className="mb-3 rounded-lg bg-red-900/20 px-3 py-2 text-[12px] text-red-300">
                            {focusedActionError}
                          </p>
                        ) : null}

                        {focusedCard ? (
                          <div className="flex h-full min-h-0 flex-col gap-3">
                            {focusedPromptUpdating ? (
                              <div className="relative flex min-h-0 flex-1 items-center justify-center">
                                <div className="inline-flex animate-pulse items-center gap-2 text-[12px] text-[#8192a0]">
                                  <LoaderCircle className="size-3.5 animate-spin" />
                                  Building prompt...
                                </div>
                              </div>
                            ) : currentFocusedPromptDocument ? (
                              <div className="flex min-h-0 flex-1 overflow-visible">
                                <WorkflowPromptDocumentEditor
                                  testId="workflow-prompt-document-editor"
                                  document={currentFocusedPromptDocument}
                                  onChange={(nextDocument, nextPrompt) => {
                                    const cacheKey = buildPromptDocumentCacheKey({
                                      cardUid: focusedCardUid,
                                      prompt: nextPrompt,
                                      servicesKey: focusedPromptAnalysisServicesKey,
                                      memoryKey: focusedPromptMemoryKey,
                                    })
                                    focusedPromptDocumentCacheRef.current.set(
                                      cacheKey,
                                      nextDocument,
                                    )
                                    setFocusedPromptDocument(nextDocument)
                                    updateFocusedPromptText(nextPrompt)
                                    syncFocusedCardPrompt(nextPrompt)
                                  }}
                                />
                              </div>
                            ) : (
                              <WorkflowPromptEditor
                                wrapperTestId="workflow-plain-prompt-editor"
                                editorTestId="workflow-plain-prompt-editor-input"
                                value={editablePrompt}
                                keywords={focusedPromptKeywords}
                                onChange={(nextPrompt) => {
                                  updateFocusedPromptText(nextPrompt)
                                  syncFocusedCardPrompt(nextPrompt)
                                }}
                                placeholder="Edit the prompt before running..."
                                wrapperClassName="relative min-h-0 flex-1 bg-transparent"
                                editorClassName="h-full min-h-[180px] overflow-y-auto whitespace-pre-wrap break-words px-10 pb-24 pt-14 text-[18px] leading-[2.4] text-[#d0d6dd] outline-none selection:bg-[#7aacca]/25 sm:px-12 xl:px-14"
                              />
                            )}
                          </div>
                        ) : (
                          <div className="flex h-full items-center justify-center text-[12px] text-[#788390]">
                            Building prompt UI...
                          </div>
                        )}
                      </div>

                      <div className="pointer-events-none absolute bottom-4 right-4 flex items-center justify-end gap-2">
                        {DISABLE_SAVE_BTN ? null : (
                          <button
                            type="button"
                            onClick={() => {
                              if (!focusedActionPrompt || !focusedCard) {
                                return
                              }
                              setFocusedActionError(null)
                              onScheduleWorkflow({
                                label: focusedCard.label,
                                prompt: focusedActionPrompt,
                                connectors: draftConnectors,
                                outputFolderName: focusedCard.outputFolderName ?? null,
                              })
                            }}
                            disabled={!focusedCard || !focusedActionPrompt || workflowActionBusy}
                            className="pointer-events-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-[#d0d6dd] transition hover:bg-white/8 disabled:opacity-40"
                          >
                            <Plus className="size-3" />
                            Save
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid="workflow-run-button"
                          title={taskRunsReady ? undefined : 'Loading saved tasks...'}
                          onClick={() => {
                            if (!focusedActionPrompt || !focusedCard) {
                              return
                            }
                            setFocusedActionError(null)
                            onRunPrompt({
                              appId: draftRunAppId || null,
                              label: focusedCard.label,
                              prompt: focusedActionPrompt,
                              outputFolderName: focusedCard.outputFolderName ?? null,
                              hiddenContext:
                                buildWorkflowAttachedFilePathHiddenContext(visibleSelectedFiles),
                            })
                          }}
                          disabled={
                            !focusedCard ||
                            !focusedActionPrompt ||
                            workflowActionBusy ||
                            !taskRunsReady
                          }
                          className="pointer-events-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#7aacca]/45 bg-[#3b6b8a] px-5 py-2 text-[11px] font-semibold text-white transition hover:border-[#9bd9ff]/60 hover:bg-[#477b9c] disabled:opacity-50"
                        >
                          <Play className="size-3" />
                          Run
                        </button>
                      </div>
                    </section>
                  ) : null}
                </div>
                {refilling ? (
                  <div className="mt-3 flex items-center gap-2 text-[12px] text-[#8192a0]">
                    <LoaderCircle className="size-3.5 animate-spin" />
                    Refreshing cards...
                  </div>
                ) : null}
              </>
            ) : (
              <div className="flex h-full min-h-[220px] items-center justify-center">
                <div className="flex w-full max-w-[940px] flex-col items-center text-center">
                  <div className="max-w-sm">
                    <p className="text-sm font-medium text-[#d0d6dd]">
                      {hasSelectedCanvasContext ? 'No cards available yet.' : 'Canvas is empty.'}
                    </p>
                    <p className="mt-2 text-[12px] leading-5 text-[#788390]">
                      {hasSelectedCanvasContext
                        ? 'Adjust the apps, files, or prompt to refresh the three cards.'
                        : 'Drag apps or files here, or type below to generate ideas.'}
                    </p>
                  </div>
                  {floatingAmbientSuggestionsVisible ? (
                    <AmbientSuggestionRiver
                      suggestions={ambientSuggestions}
                      disabled={
                        loading || refreshing || guidanceProcessing
                      }
                      pantryGroupMap={pantryGroupMap}
                      fileContextMap={ambientFileContextMap}
                      visibleCount={5}
                      rowItemCounts={[2, 3]}
                      rowOffsetPx={34}
                      className="mx-auto mt-10 flex min-h-[80px] w-full items-center justify-center overflow-visible px-4"
                      emptyClassName="mx-auto mt-10 min-h-[80px] w-full"
                      onSelect={selectAmbientSuggestion}
                    />
                  ) : null}
                </div>
              </div>
            )}

          </div>

          <div
            className={`shrink-0 pt-4 transition-all duration-300 ${
              promptEditorOpen ? 'px-4' : 'px-6'
            } ${floatingAmbientSuggestionsVisible ? 'pb-14' : 'pb-3'}`}
          >
            <div
              className={
                promptEditorOpen
                  ? 'grid w-full grid-cols-1 gap-5 lg:grid-cols-[minmax(180px,260px)_minmax(0,1fr)] 2xl:grid-cols-[minmax(200px,280px)_minmax(0,1fr)]'
                  : 'w-full'
              }
            >
              {promptEditorOpen ? <div className="hidden lg:block" aria-hidden="true" /> : null}
              <div
                className={
                  promptEditorOpen
                    ? 'min-w-0 animate-[workflow-footer-focus-slide_260ms_ease-out]'
                    : 'animate-[workflow-footer-center-slide_260ms_ease-out]'
                }
              >
            <div
              onDragEnter={(event) => {
                if (
                  !dataTransferSupportsWorkflowAttach(event.dataTransfer) &&
                  !dataTransferHasFiles(event.dataTransfer)
                ) {
                  return
                }

                event.preventDefault()
                event.stopPropagation()
                setGuidanceDropHover(true)
              }}
              onDragOver={(event) => {
                if (
                  !dataTransferSupportsWorkflowAttach(event.dataTransfer) &&
                  !dataTransferHasFiles(event.dataTransfer)
                ) {
                  return
                }

                event.preventDefault()
                event.stopPropagation()
                event.dataTransfer.dropEffect = 'copy'
                setGuidanceDropHover(true)
              }}
              onDragLeave={(event) => {
                const nextTarget = event.relatedTarget
                if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) {
                  return
                }

                setGuidanceDropHover(false)
              }}
              onDrop={(event) => {
                setGuidanceDropHover(false)
                void handleGuidanceDrop(event)
              }}
              className={`rounded-[28px] transition ${
                promptEditorOpen ? 'mx-0 w-full' : 'mx-auto max-w-[880px]'
              } ${
                guidanceDropHover || workflowAttachDragActive
                  ? 'ring-1 ring-[#7aacca]/45'
                  : ''
              }`}
            >
              <ExpandableWorkflowInputPill
                formRef={guidancePillRef}
                inputRef={guidanceInputRef}
                expanded={guidanceExpanded}
                expandedFormClassName={promptEditorOpen ? 'w-full' : undefined}
                draft={guidanceDraft}
                placeholder="What's on your mind?"
                formTestId="workflow-guidance-form"
                inputTestId="workflow-guidance-input"
                submitTestId="workflow-guidance-submit"
                expandButtonTestId="workflow-guidance-expand"
                disabled={
                  promptEditorOpen
                    ? focusedPromptSuggestionApplyingId !== null
                    : false
                }
                processing={promptEditorOpen ? false : guidanceProcessing}
                processingLabel="Updating..."
                statusText={
                  guidanceApplied
                    ? `${
                        guidanceApplied.source === 'ambient' ? 'Added' : 'Applied'
                      }: "${guidanceApplied.text}"`
                    : null
                }
                errorText={guidanceError}
                attachmentSlot={
                  visibleSelectedGroups.length > 0 || visibleSelectedFiles.length > 0 ? (
                    <div className="flex min-w-0 flex-wrap gap-2 border-t border-white/6 pt-3">
                      {visibleSelectedGroups.map((group) => (
                        <span
                          key={group.id}
                          title={group.name}
                          className="group/inputtag relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/8 bg-white/5 text-[#c0cad4]"
                        >
                          <AppGroupIcon
                            name={group.name}
                            iconUrl={group.iconUrl}
                            iconName={group.iconName}
                            className="size-6 rounded-sm object-contain"
                          />
                          <button
                            type="button"
                            aria-label={`Remove ${group.name}`}
                            title={`Remove ${group.name}`}
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              if (focusedCard && focusedPromptContextReconciliationRef.current) {
                                removeFocusedPromptGroupById(group.id)
                                return
                              }
                              removeSelectedGroup(group.id)
                            }}
                            className="absolute -right-1 -top-1 inline-flex size-4 items-center justify-center rounded-full border border-[#2a3038] bg-[#3b444f] text-[#eef2f6] opacity-0 shadow-sm transition hover:bg-[#46515d] focus:opacity-100 group-hover/inputtag:opacity-100"
                          >
                            <X className="size-2.5" />
                          </button>
                        </span>
                      ))}
                      {visibleSelectedFiles.map((file) => (
                        <span
                          key={file.relativePath}
                          title={file.relativePath}
                          className="group/inputtag relative inline-flex h-10 max-w-[240px] shrink-0 items-center gap-2 rounded-xl border border-white/8 bg-white/5 px-3 pr-4 text-[#c0cad4]"
                        >
                          <FileContextIcon file={file} className="size-6" />
                          <span className="min-w-0 truncate text-[12px] font-medium text-[#d7e1ea]">
                            {file.fileName}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${file.fileName}`}
                            title={`Remove ${file.fileName}`}
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              if (focusedCard && focusedPromptContextReconciliationRef.current) {
                                removeFocusedPromptFileByPath(file.relativePath)
                                return
                              }
                              removeSelectedFile(file.relativePath)
                            }}
                            className="absolute -right-1 -top-1 inline-flex size-4 items-center justify-center rounded-full border border-[#2a3038] bg-[#3b444f] text-[#eef2f6] opacity-0 shadow-sm transition hover:bg-[#46515d] focus:opacity-100 group-hover/inputtag:opacity-100"
                          >
                            <X className="size-2.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null
                }
                onExpandedChange={setGuidanceExpanded}
                onDraftChange={(value) => {
                  setGuidanceDraft(value)
                  setGuidanceError(null)
                }}
                onSubmit={submitTextGuidance}
                onInputKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    guidanceInputRef.current?.blur()
                  }
                }}
              />
            </div>
            {promptEditorOpen ? (
              <PromptTemplateSuggestionRiver
                suggestions={focusedPromptSuggestions}
                applyingId={focusedPromptSuggestionApplyingId}
                disabled={workflowActionBusy || guidanceProcessing}
                className="mt-3 flex h-9 w-full items-center justify-center overflow-hidden px-4"
                onSelect={(suggestion) => {
                  void applyFocusedPromptSuggestion(suggestion)
                }}
              />
            ) : floatingAmbientSuggestionsVisible ? null : (
              <AmbientSuggestionRiver
                suggestions={ambientSuggestions}
                disabled={loading || refreshing || guidanceProcessing}
                pantryGroupMap={pantryGroupMap}
                fileContextMap={ambientFileContextMap}
                onSelect={selectAmbientSuggestion}
              />
            )}
              </div>
            </div>
          </div>
        </div>

        <WorkflowAppToolbar
          key={canvasVisible ? 'canvas-toolbar-visible' : 'canvas-toolbar-hidden'}
          pantryGroups={pantryGroups}
          selectedGroupIdSet={selectedGroupIdSet}
          hideSelectedGroups
          draggingGroupId={draggingGroupId}
          onDraggingGroupIdChange={setDraggingGroupId}
          onGroupClick={promptEditorOpen ? addFocusedPromptGroup : toggleToolbarGroup}
          onGroupDragEnd={(group, event) => {
            if (
              isPointInsideElement(
                canvasDropTargetRef.current,
                event.clientX,
                event.clientY,
              )
            ) {
              if (promptEditorOpen) {
                addFocusedPromptGroup(group)
              } else {
                addSelectedGroup(group.id)
              }
              settleWorkflowDropFocus(canvasDropTargetRef.current)
            }
          }}
          scrollAreaRef={toolbarScrollAreaRef}
          scrollbarVisible={toolbarScrollbarVisible}
          scrollbarMetrics={toolbarScrollbarMetrics}
          onScroll={handleToolbarScroll}
          tooltipDescriptions={toolbarTooltipDescriptions}
          tooltipsEnabled={canvasVisible}
          eraserDragging={eraserDragging}
          onEraserDragStart={(event) => {
            setEraserDragging(true)
            erasedCardIdsDuringDragRef.current.clear()
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData(MARBLE_ERASER_DRAG_MIME, '1')
          }}
          onEraserDragEnd={(event) => {
            eraseCardDuringDrag(
              findWorkflowCardUidAtPoint(event.clientX, event.clientY),
            )
            setEraserDragging(false)
            erasedCardIdsDuringDragRef.current.clear()
          }}
        />
      </div>
      {canvasFiles ? (
        <CanvasFilesStrip {...canvasFiles} />
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  CanvasFilesStrip                                                    */
/* ------------------------------------------------------------------ */

function getFilesParentFolderPath(path: string | null) {
  if (!path) return null
  const slashIndex = path.lastIndexOf('/')
  return slashIndex === -1 ? null : path.slice(0, slashIndex)
}

function findVisibleFileFolderPath(
  path: string | null,
  folderPathSet: Set<string>,
) {
  if (isDirectMarbleOutputChildPath(path) || isTaskOutputNestedPath(path)) {
    return MARBLE_OUTPUT_DIRECTORY
  }

  if (!path || folderPathSet.has(path)) return path

  let parentPath = getFilesParentFolderPath(path)
  while (parentPath && !folderPathSet.has(parentPath)) {
    parentPath = getFilesParentFolderPath(parentPath)
  }
  return parentPath
}

function shouldShowEntryInCanvasFileFolder(entry: WorkspaceEntry, folderPath: string | null) {
  const parentPath = getWorkspacePathParent(entry.relativePath)
  const normalizedFolderPath = folderPath ?? ''

  if (normalizedFolderPath !== MARBLE_OUTPUT_DIRECTORY) {
    return parentPath === normalizedFolderPath
  }

  return entry.type === 'file' && isDirectTaskOutputFilePath(entry.relativePath)
}

function getVisibleCanvasFileEntries(
  files: WorkspaceEntry[],
  folderPath: string | null,
) {
  return files
    .filter((entry) => shouldShowEntryInCanvasFileFolder(entry, folderPath))
    .sort(
      (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime(),
    )
}

function CanvasFilesStrip({
  files,
  onSelectFile,
  onDoubleClickFile,
  onMergeFiles,
  onDropExternalFiles,
  onImportFiles,
  onDeleteFile,
  fileImportBusy,
  currentFolderPath,
  onCurrentFolderPathChange,
  selectedPath,
  secondarySelectedPath,
  suggestedFilePaths,
  dimmedFilePaths,
}: {
  files: WorkspaceEntry[]
  onSelectFile: (path: string) => void
  onDoubleClickFile: (path: string) => void
  onMergeFiles: (sourcePath: string, targetPath: string) => void
  onDropExternalFiles: (paths: string[], targetFolderPath?: string | null) => void
  onImportFiles: (targetFolderPath?: string | null) => void
  onDeleteFile: (path: string) => void
  fileImportBusy: boolean
  currentFolderPath: string | null
  onCurrentFolderPathChange: (path: string | null) => void
  selectedPath: string | null
  secondarySelectedPath: string | null
  suggestedFilePaths?: string[]
  dimmedFilePaths?: string[]
}) {
  const [expanded, setExpanded] = useState(false)
  const [dragOverPath, setDragOverPath] = useState<string | null>(null)
  const suggestedFilePathSet = useMemo(
    () => new Set(suggestedFilePaths ?? []),
    [suggestedFilePaths],
  )
  const dimmedFilePathSet = useMemo(
    () => new Set(dimmedFilePaths ?? []),
    [dimmedFilePaths],
  )

  const folderPathSet = useMemo(() => {
    const paths = new Set<string>()
    for (const entry of files) {
      if (entry.type === 'directory') {
        paths.add(entry.relativePath)
      }
    }
    return paths
  }, [files])

  const visibleFolderPath = findVisibleFileFolderPath(currentFolderPath, folderPathSet)
  const currentEntries = useMemo(
    () => getVisibleCanvasFileEntries(files, visibleFolderPath),
    [files, visibleFolderPath],
  )
  const breadcrumbs = buildVisibleBreadcrumbs('Files', visibleFolderPath)
  const { dragActive: externalDragActive, dropTargetProps } =
    useExternalFileDrop((paths) => onDropExternalFiles(paths, visibleFolderPath))

  return (
    <div
      {...dropTargetProps}
      className={`shrink-0 ${externalDragActive ? 'ring-1 ring-[#7aacca]/45 rounded-lg' : ''}`}
    >
      {expanded ? <div className="mx-4 h-px bg-white/6" /> : null}
      <div
        className="group/files-header flex cursor-pointer items-center justify-between px-4 py-2"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex min-w-0 items-center gap-2">
          <ChevronDown
            className={`size-3.5 text-[#9aa6b2] transition-transform group-hover/files-header:text-white ${
              expanded ? '' : 'rotate-180'
            }`}
          />
          <div className="flex min-w-0 items-center gap-0.5">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1
              return (
                <div key={crumb.path ?? '__root'} className="flex min-w-0 items-center gap-0.5">
                  {index > 0 ? (
                    <ChevronRight className="size-3 shrink-0 text-[#5a6575]" />
                  ) : null}
                  {isLast ? (
                    <span className="truncate text-[12px] font-medium text-[#d0d6dd] transition group-hover/files-header:text-white">
                      {crumb.label}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onCurrentFolderPathChange(crumb.path)
                      }}
                      className="truncate text-[12px] font-medium text-[#788390] transition hover:text-[#d0d6dd]"
                    >
                      {crumb.label}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      {expanded ? (
        <div className="min-h-0 overflow-x-auto overflow-y-hidden px-4 pb-3">
          <div className="flex w-max min-w-full gap-2">
            {currentEntries.map((entry) => {
              const isDir = entry.type === 'directory'
              const isPrimarySelected = selectedPath === entry.relativePath && !isDir
              const isSecondarySelected =
                secondarySelectedPath === entry.relativePath && !isDir
              const isSuggested =
                !isDir && suggestedFilePathSet.has(entry.relativePath)
              const isOnCanvas = dimmedFilePathSet.has(entry.relativePath)
              return (
                <div
                  key={entry.relativePath}
                  className="group/file-tile relative w-[88px]"
                >
                  <button
                    type="button"
                    data-file-tree-item="true"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'copy'
                      e.dataTransfer.setData(
                        'application/x-marble-file',
                        JSON.stringify({
                          fileName: entry.name,
                          relativePath: entry.relativePath,
                          type: entry.type,
                          absolutePath: entry.absolutePath,
                          size: entry.size,
                        }),
                      )
                    }}
                    onDragOver={
                      isDir
                        ? undefined
                        : (event) => {
                            if (!event.dataTransfer.types.includes('application/x-marble-file')) {
                              return
                            }
                            event.preventDefault()
                            event.dataTransfer.dropEffect = 'copy'
                            setDragOverPath(entry.relativePath)
                          }
                    }
                    onDragLeave={
                      isDir
                        ? undefined
                        : () => {
                            setDragOverPath((current) =>
                              current === entry.relativePath ? null : current,
                            )
                          }
                    }
                    onDrop={
                      isDir
                        ? undefined
                        : (event) => {
                            const fileData = event.dataTransfer.getData('application/x-marble-file')
                            setDragOverPath(null)
                            if (!fileData) return
                            try {
                              const parsed = JSON.parse(fileData) as { relativePath?: string }
                              if (typeof parsed.relativePath === 'string') {
                                onMergeFiles(parsed.relativePath, entry.relativePath)
                              }
                            } catch {
                              // Ignore malformed drag payloads.
                            }
                          }
                    }
                    onClick={() => {
                      if (isDir) onCurrentFolderPathChange(entry.relativePath)
                      else onSelectFile(entry.relativePath)
                    }}
                    onClickCapture={
                      isDir
                        ? undefined
                        : (event) => {
                            if (event.detail === 2) {
                              onDoubleClickFile(entry.relativePath)
                            }
                          }
                    }
                    onContextMenu={(e) => {
                      e.preventDefault()
                      onDeleteFile(entry.relativePath)
                    }}
                    className={`flex w-full flex-col items-center gap-1.5 rounded-xl p-1.5 transition ${
                      isPrimarySelected
                        ? 'bg-[#2f4554] ring-1 ring-white/15'
                        : isSecondarySelected
                          ? 'bg-[rgba(47,69,84,0.42)] ring-1 ring-white/10'
                          : isSuggested
                            ? 'bg-[rgba(122,172,202,0.08)] ring-1 ring-[#7aacca]/22 shadow-[0_0_16px_rgba(122,172,202,0.1)] hover:bg-[rgba(122,172,202,0.12)]'
                            : dragOverPath === entry.relativePath
                              ? 'bg-[rgba(122,172,202,0.12)] ring-1 ring-[#7aacca]/40'
                              : 'hover:bg-white/6'
                    } ${
                      isOnCanvas
                        ? 'opacity-45 saturate-50 hover:opacity-75 hover:saturate-100 focus-visible:opacity-75 focus-visible:saturate-100'
                        : ''
                    }`}
                  >
                    {isDir ? (
                      <div className="relative">
                        <FolderOpen className="size-8 text-[#7aacca]" strokeWidth={1.25} />
                      </div>
                    ) : (
                      <div className="relative">
                        <WorkspaceFileIcon
                          path={entry.relativePath}
                          modifiedAt={entry.modifiedAt}
                          className="size-8"
                        />
                      </div>
                    )}
                    <span className="line-clamp-2 w-full break-all text-center text-[10px] leading-tight text-[#c0cad4]">
                      {entry.name}
                    </span>
                  </button>
                  <WorkspaceFileDeleteButton
                    relativePath={entry.relativePath}
                    fileName={entry.name}
                    onDelete={onDeleteFile}
                    size="compact"
                    className="right-0.5 top-0.5"
                  />
                </div>
              )
            })}
            <AddWorkspaceFilesButton
              busy={fileImportBusy}
              size="compact"
              onClick={() => onImportFiles(visibleFolderPath)}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  WorkflowIdeaCanvas Props                                           */
/* ------------------------------------------------------------------ */

export type WorkflowIdeaCanvasProps = {
  aiReady: boolean
  onConnectAi: () => void
  workspaceRoot?: string | null
  memoryContext?: MarbleMemoryContext
  onOpenWorkspacePath?: (path: string) => void
  onDropExternalFiles?: (
    paths: string[],
    targetFolderPath?: string | null,
  ) => Promise<WorkspaceEntry[]>
  canvasVisible?: boolean
  orbItems: OrbItem[]
  workflowThreads: Array<{
    id: string
    appId: string
    label: string
    prompt: string
    outputDirectoryRelativePath: string | null
    status: 'running' | 'completed' | 'failed'
    events: ProcessedItem[]
    turns: Array<{
      id: string
      appId: string | null
      prompt: string
      promptEdits?: ScheduledTaskPromptEdit[]
      status: 'running' | 'completed' | 'failed'
      events: ProcessedItem[]
    }>
  }>
  activeWorkflowThreadId: string | null
  chatSearchScrollTarget?: ChatSearchMatchTarget | null
  onChatSearchScrollHandled?: (target: ChatSearchMatchTarget) => void
  workflowActionBusy: boolean
  taskRunsReady: boolean
  onRunPrompt: (input: {
    appId: string | null
    label: string
    prompt: string
    outputFolderName?: string | null
    hiddenContext?: string | null
    hiddenImages?: CodexRunImageContext[] | null
  }) => void
  onContinueThread: (input: {
    appId: string
    label: string
    prompt: string
    hiddenContext?: string | null
    hiddenImages?: CodexRunImageContext[] | null
    requestedSkillNames?: string[]
  }) => Promise<boolean>
  onStopThread: (threadId: string) => Promise<boolean> | boolean
  onSubmitImageRefinement?: (
    input: WorkflowArtifactImageRefinementRequest,
  ) => Promise<boolean> | boolean
  onBackFromWorkflowThread: () => void
  onScheduleWorkflow: (input: {
    label: string
    prompt: string
    outputFolderName?: string | null
    connectors?: ScheduledTaskConnector[]
  }) => void
  onOpenMcpSettings: () => void
  canvasFiles?: {
    files: WorkspaceEntry[]
    onSelectFile: (path: string) => void
    onDoubleClickFile: (path: string) => void
    onMergeFiles: (sourcePath: string, targetPath: string) => void
    onDropExternalFiles: (paths: string[], targetFolderPath?: string | null) => void
    onImportFiles: (targetFolderPath?: string | null) => void
    onDeleteFile: (path: string) => void
    fileImportBusy: boolean
    currentFolderPath: string | null
    onCurrentFolderPathChange: (path: string | null) => void
    selectedPath: string | null
    secondarySelectedPath: string | null
    suggestedFilePaths?: string[]
    dimmedFilePaths?: string[]
  }
}
