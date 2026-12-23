import {
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  FileEdit,
  FolderOpen,
  Info,
  LoaderCircle,
  PencilLine,
  Redo2,
  TerminalSquare,
  TriangleAlert,
  Undo2,
  Users,
} from 'lucide-react'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import googleSearchIcon from '/icons/apps/google-search.webp?url&inline'

import {
  getMarkdownAnchorHref,
  getReactNodeText,
  inferWorkspaceHrefFromText,
  isExternalHref,
  resolveAssistantWorkspaceHref,
} from './markdown-preview-utils'
import {
  WorkspaceFilePreviewPane,
} from './workspace-file-preview'
import { GeneratedImageRefinementPreview } from './generated-image-refinement-preview'
import {
  isDocumentSidePreviewFile,
  isDelimitedSpreadsheetFile,
  isHtmlFile,
  isImageFile,
  isInlineVisualPreviewFile,
  isMarkdownFile,
  isOfficeDocumentFile,
  isPdfPreviewContent,
  isSpreadsheetFile,
  isSupportedImageRefinementFile,
  isSvgFile,
  getWorkspaceFileDisplayTitle,
  getWorkspaceFileExtensionLabel,
  getWorkspaceFileLocationActionLabel,
  type WorkspaceFileViewMode,
} from './workspace-file-preview-utils'
import { WorkspaceFileIcon } from './workspace-file-icon'
import {
  type ArtifactImageRefinementRequest,
} from '../lib/artifact-image-refinement-prompt'
import { isArtifactRevisionPath } from '../../shared/artifact-revision-paths.js'
import {
  buildClipboardTextFromAssistantMessages,
  normalizeAssistantMarkdown,
  splitResultOutputChunks,
} from '../../shared/result-output.js'
import { isUserStoppedCodexRunMessage } from '../../shared/codex-run-events.js'
import { formatBoundedStructuredValue } from '../lib/bounded-structured-value'
import type { ProcessedItem } from '../lib/agent-event-processing'
import type { ToolGroup as ToolCatalogGroup } from './apps-panel-model'
import { getMcpToolCallPresentation } from '../lib/tool-call-presentation'
import { MessageCopyButton } from './message-copy-button'

export type { ProcessedItem } from '../lib/agent-event-processing'

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

type ParsedFileChange = {
  path: string
  name: string
  type: 'add' | 'update' | 'delete' | 'unknown'
  content: string | null
  diff: string | null
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function SteppedSpinner({ className }: { className: string }) {
  return (
    <span className={`block ${className}`} aria-hidden="true">
      <span className="marble-stepped-spinner block size-full will-change-transform">
        <LoaderCircle className="size-full" />
      </span>
    </span>
  )
}

function parseFileChanges(changes: unknown): ParsedFileChange[] {
  if (Array.isArray(changes)) {
    return changes.map((change) => {
      const data = isRecord(change) ? change : {}
      const filePath = typeof data.path === 'string' ? data.path : 'unknown'
      const rawKind = isRecord(data.kind)
        ? (typeof data.kind.type === 'string' ? data.kind.type : 'unknown')
        : data.kind
      const kind =
        rawKind === 'add' || rawKind === 'update' || rawKind === 'delete'
          ? rawKind
          : 'unknown'

      return {
        path: filePath,
        name: filePath.split('/').pop() ?? filePath,
        type: kind,
        content: null,
        diff: typeof data.diff === 'string' ? data.diff : null,
      }
    })
  }

  if (!isRecord(changes)) {
    return []
  }

  return Object.entries(changes).map(([filePath, changeData]) => {
    const data = isRecord(changeData) ? changeData : {}
    const add = isRecord(data.add) ? data.add : undefined
    const update = isRecord(data.update) ? data.update : undefined

    return {
      path: filePath,
      name: filePath.split('/').pop() ?? filePath,
      type: add ? 'add' : update ? 'update' : 'unknown',
      content: add && typeof add.content === 'string' ? add.content : null,
      diff:
        update && typeof update.unified_diff === 'string'
          ? update.unified_diff
          : null,
    }
  })
}

function formatCommandLabel(command: string) {
  const trimmed = command.trim()
  if (!trimmed) return 'Command'

  // For bash -lc wrapped commands, extract the inner command
  const bashMatch = trimmed.match(/^(?:\/bin\/)?(?:ba)?sh\s+-lc\s+['"]?(.+?)['"]?$/)
  if (bashMatch) {
    return truncateLabel(bashMatch[1])
  }

  return truncateLabel(trimmed)
}

function truncateLabel(text: string) {
  const firstLine = text.split('\n')[0]
  if (firstLine.length > 80) {
    return firstLine.slice(0, 77) + '...'
  }
  return firstLine
}

function isToolItem(item: ProcessedItem) {
  return (
    item.kind === 'command' ||
    item.kind === 'mcp-tool-call' ||
    item.kind === 'view-image-call' ||
    item.kind === 'web-search-call' ||
    item.kind === 'collab-tool-call' ||
    item.kind === 'file-operation'
  )
}

function readRenderedPageNumberFromPath(imagePath: string) {
  const fileName = imagePath.split('/').pop() ?? imagePath
  const match = fileName.match(/^page-(\d+)\b/i)
  return match ? Number(match[1]) : null
}

function getViewImageVisualInspectionPreview(
  item: Extract<ProcessedItem, { kind: 'view-image-call' }>,
  workspaceRoot?: string | null,
): VisualInspectionPreview | null {
  const imagePath = normalizeWorkspacePreviewPath(item.path, workspaceRoot)
  if (!imagePath || isAbsoluteWorkspacePreviewPath(imagePath)) {
    return null
  }

  const pageNumber = readRenderedPageNumberFromPath(imagePath)
  return {
    title: item.running
      ? 'Marble is looking at an image'
      : 'Marble looked at an image',
    images: [
      {
        path: imagePath,
        dataUrl: null,
        pageNumber,
        width: null,
        height: null,
        mimeType: null,
        byteSize: null,
      },
    ],
  }
}

function getVisualInspectionPreview(
  item: Extract<ProcessedItem, { kind: 'view-image-call' }>,
  workspaceRoot?: string | null,
): VisualInspectionPreview | null {
  return getViewImageVisualInspectionPreview(item, workspaceRoot)
}

function getVisualInspectionTitle(
  item: Extract<ProcessedItem, { kind: 'view-image-call' }>,
  preview: VisualInspectionPreview | null,
) {
  if (preview) {
    return preview.title
  }

  return item.running
    ? 'Marble is looking at an image'
    : 'Marble looked at an image'
}

type ToolItem = Extract<
  ProcessedItem,
  | { kind: 'command' }
  | { kind: 'mcp-tool-call' }
  | { kind: 'view-image-call' }
  | { kind: 'web-search-call' }
  | { kind: 'collab-tool-call' }
  | { kind: 'file-operation' }
>

type VisualInspectionImage = {
  path: string
  dataUrl: string | null
  pageNumber: number | null
  width: number | null
  height: number | null
  mimeType: string | null
  byteSize: number | null
}

type VisualInspectionPreview = {
  title: string
  images: VisualInspectionImage[]
}

/* ------------------------------------------------------------------ */
/*  Group consecutive tool items for collapsed rendering               */
/* ------------------------------------------------------------------ */

type TraceItem = ToolItem | Extract<ProcessedItem, { kind: 'reasoning-summary' }>

type StreamSegment =
  | { type: 'trace'; items: TraceItem[]; running: boolean }
  | { type: 'item'; item: ProcessedItem }

type CompletedTurnCollapse = {
  firstCollapsedSegmentIndex: number
  finalVisibleSegmentIndex: number
  finalVisibleContent: 'result-output' | 'all'
}

function findLastResultOutputSegmentIndex(segments: StreamSegment[]) {
  return segments.findLastIndex(
    (segment) =>
      segment.type === 'item' &&
      segment.item.kind === 'assistant-message' &&
      segment.item.highlightResultOutput !== false &&
      splitResultOutputChunks(normalizeAssistantMarkdown(segment.item.message)).some(
        (chunk) => chunk.kind === 'result_output',
      ),
  )
}

function normalizeWorkspacePreviewPath(
  rawPath: string | null,
  workspaceRoot?: string | null,
) {
  if (!rawPath) {
    return null
  }

  let normalized = rawPath.trim().replaceAll('\\', '/')
  if (!normalized) {
    return null
  }

  const normalizedRoot = workspaceRoot?.trim().replaceAll('\\', '/').replace(/\/+$/, '')
  if (normalizedRoot && normalized.startsWith(`${normalizedRoot}/`)) {
    normalized = normalized.slice(normalizedRoot.length + 1)
  }

  return normalized.replace(/^\.\//, '')
}

function isAbsoluteWorkspacePreviewPath(path: string) {
  return path.startsWith('/') || /^[A-Za-z]:\//.test(path)
}

function normalizeGeneratedPreviewPath(
  rawPath: string | null,
  workspaceRoot?: string | null,
) {
  const normalizedPath = normalizeWorkspacePreviewPath(rawPath, workspaceRoot)
  if (!normalizedPath || isAbsoluteWorkspacePreviewPath(normalizedPath)) {
    return null
  }

  return normalizedPath
}

function isTraceItem(item: ProcessedItem): item is TraceItem {
  return item.kind === 'reasoning-summary' || isToolItem(item)
}

function isRunningTraceItem(item: TraceItem) {
  if (item.kind === 'file-operation') return item.success === null
  return item.running
}

function hasVisibleText(item: ProcessedItem) {
  if (item.kind === 'assistant-message') {
    return Boolean(item.message.trim())
  }
  if (item.kind === 'reasoning-summary') {
    return item.summary.some((summary) => summary.trim())
  }
  return false
}

function getCompletionOutlinedCallIds(items: ProcessedItem[]) {
  let latestTextIndex = -1
  for (let index = 0; index < items.length; index += 1) {
    if (hasVisibleText(items[index])) {
      latestTextIndex = index
    }
  }

  const callIds = new Set<string>()
  for (let index = latestTextIndex + 1; index < items.length; index += 1) {
    const item = items[index]
    if (
      item.kind === 'mcp-tool-call' &&
      !item.running &&
      !item.failed
    ) {
      callIds.add(item.callId)
    }
  }
  return callIds
}

function segmentItems(items: ProcessedItem[]): StreamSegment[] {
  const segments: StreamSegment[] = []
  let currentTrace: TraceItem[] = []

  function flushTrace() {
    if (currentTrace.length === 0) return
    segments.push({
      type: 'trace',
      items: [...currentTrace],
      running: currentTrace.some(isRunningTraceItem),
    })
    currentTrace = []
  }

  for (const item of items) {
    // Skip lifecycle and artifact items here. Lifecycle is represented by run status,
    // while artifacts are pinned to the bottom as soon as show_file emits them.
    if (
      item.kind === 'session-started' ||
      item.kind === 'session-complete' ||
      item.kind === 'artifact'
    ) {
      continue
    }

    if (isTraceItem(item)) {
      if (
        item.kind === 'reasoning-summary' &&
        !item.summary.some((summary) => summary.trim())
      ) {
        continue
      }
      currentTrace.push(item)
    } else {
      flushTrace()
      segments.push({ type: 'item', item })
    }
  }

  flushTrace()
  return segments
}

function findFirstAssistantTextSegmentIndex(segments: StreamSegment[]) {
  return segments.findIndex(
    (segment) =>
      segment.type === 'item' &&
      segment.item.kind === 'assistant-message' &&
      Boolean(normalizeAssistantMarkdown(segment.item.message).trim()),
  )
}

function findLastAssistantSegmentIndex(segments: StreamSegment[]) {
  return segments.findLastIndex(
    (segment) =>
      segment.type === 'item' &&
      segment.item.kind === 'assistant-message' &&
      Boolean(normalizeAssistantMarkdown(segment.item.message).trim()),
  )
}

function findLastSessionErrorSegmentIndex(segments: StreamSegment[]) {
  return segments.findLastIndex(
    (segment) =>
      segment.type === 'item' && segment.item.kind === 'session-error',
  )
}

function getCompletedTurnCollapse(
  segments: StreamSegment[],
  status: 'running' | 'completed' | 'failed',
): CompletedTurnCollapse | null {
  if (status === 'running') {
    return null
  }

  const firstAssistantTextSegmentIndex =
    findFirstAssistantTextSegmentIndex(segments)
  if (firstAssistantTextSegmentIndex < 0) {
    return null
  }

  const resultSegmentIndex = findLastResultOutputSegmentIndex(segments)
  const failedTurnErrorSegmentIndex =
    status === 'failed' ? findLastSessionErrorSegmentIndex(segments) : -1
  const finalVisibleSegmentIndex =
    failedTurnErrorSegmentIndex > firstAssistantTextSegmentIndex
      ? failedTurnErrorSegmentIndex
      : resultSegmentIndex >= 0
        ? resultSegmentIndex
        : findLastAssistantSegmentIndex(segments)

  if (finalVisibleSegmentIndex <= firstAssistantTextSegmentIndex) {
    return null
  }

  const firstCollapsedSegmentIndex = firstAssistantTextSegmentIndex + 1
  const finalVisibleContent =
    resultSegmentIndex === finalVisibleSegmentIndex
      ? 'result-output'
      : 'all'
  const hasCollapsedSegment =
    firstCollapsedSegmentIndex < finalVisibleSegmentIndex
  const hasCollapsedFinalText =
    finalVisibleContent === 'result-output' &&
    segments[finalVisibleSegmentIndex]?.type === 'item' &&
    segments[finalVisibleSegmentIndex].item.kind === 'assistant-message' &&
    splitResultOutputChunks(
      normalizeAssistantMarkdown(segments[finalVisibleSegmentIndex].item.message),
    ).some((chunk) => chunk.kind === 'text' && chunk.text.trim())

  if (!hasCollapsedSegment && !hasCollapsedFinalText) {
    return null
  }

  return {
    firstCollapsedSegmentIndex,
    finalVisibleSegmentIndex,
    finalVisibleContent,
  }
}

type ArtifactPreviewItem = {
  label: string
  relativePath: string
}

type ArtifactImageRefinementHandler = (
  request: ArtifactImageRefinementRequest,
) => Promise<boolean> | boolean

type RunEventStreamAppearance = 'classic' | 'talk'

type ArtifactPreviewLoadState =
  {
    artifactPath: string
    fileVersion: string | null
  } & (
  | {
      status: 'idle'
      file: null
      error: ''
    }
  | {
      status: 'loading'
      file: FileContents | null
      error: ''
    }
  | {
      status: 'loaded'
      file: FileContents
      error: ''
    }
  | {
      status: 'missing'
      file: null
      error: ''
    }
  | {
      status: 'error'
      file: null
      error: string
    }
  )

function buildIdlePreviewLoadState(
  artifactPath: string,
  fileVersion: string | null,
): ArtifactPreviewLoadState {
  return {
    artifactPath,
    fileVersion,
    status: 'idle',
    file: null,
    error: '',
  }
}

function buildPreviewRefreshLoadState(
  currentState: ArtifactPreviewLoadState,
  artifactPath: string,
  fileVersion: string | null,
): ArtifactPreviewLoadState {
  if (currentState.artifactPath === artifactPath && currentState.file) {
    return {
      artifactPath,
      fileVersion,
      status: 'loading',
      file: currentState.file,
      error: '',
    }
  }

  return buildIdlePreviewLoadState(artifactPath, fileVersion)
}

function getCurrentPreviewLoadState(
  currentState: ArtifactPreviewLoadState,
  artifactPath: string,
  fileVersion: string | null,
): ArtifactPreviewLoadState {
  if (
    currentState.artifactPath === artifactPath &&
    currentState.fileVersion === fileVersion
  ) {
    return currentState
  }

  return buildPreviewRefreshLoadState(currentState, artifactPath, fileVersion)
}

function buildImageArtifactDataUrl(file: FileContents | null) {
  if (
    !file ||
    file.encoding !== 'base64' ||
    !file.content.trim() ||
    !file.mimeType?.startsWith('image/')
  ) {
    return ''
  }

  return `data:${file.mimeType};base64,${file.content}`
}

function hasUsablePreviewPath(path: string) {
  return (
    path.trim().length > 0 &&
    path !== 'unknown' &&
    !isArtifactRevisionPath(path)
  )
}

function isGeneratedPreviewAvailable(
  preview: ArtifactPreviewItem,
  workspaceFilePaths: Set<string> | null,
) {
  return (
    workspaceFilePaths === null ||
    workspaceFilePaths.has(preview.relativePath)
  )
}

function getGeneratedPreviewAliasKey(preview: ArtifactPreviewItem) {
  const title = getWorkspaceFileDisplayTitle(preview.relativePath, preview.label)
    .trim()
    .toLowerCase()
  const extension = getWorkspaceFileExtensionLabel(preview.relativePath).toLowerCase()
  const kind = getArtifactDisplayKind(
    preview.relativePath,
    preview.label,
  ).toLowerCase()

  return `${title}::${extension || kind}`
}

function filterUnavailableGeneratedPreviewAliases(
  previews: ArtifactPreviewItem[],
  workspaceFilePaths: Set<string> | null,
) {
  if (workspaceFilePaths === null) {
    return previews
  }

  const availableAliasKeys = new Set<string>()
  for (const preview of previews) {
    if (isGeneratedPreviewAvailable(preview, workspaceFilePaths)) {
      availableAliasKeys.add(getGeneratedPreviewAliasKey(preview))
    }
  }

  return previews.filter(
    (preview) =>
      isGeneratedPreviewAvailable(preview, workspaceFilePaths) ||
      !availableAliasKeys.has(getGeneratedPreviewAliasKey(preview)),
  )
}

function collectGeneratedFilePreviewItems(
  items: ProcessedItem[],
  workspaceFilePaths: Set<string> | null,
  workspaceRoot?: string | null,
) {
  const previews: ArtifactPreviewItem[] = []
  const previewByPath = new Map<string, ArtifactPreviewItem>()

  function addPreview(nextPreview: ArtifactPreviewItem) {
    const relativePath = normalizeGeneratedPreviewPath(
      nextPreview.relativePath,
      workspaceRoot,
    )
    if (!relativePath || !hasUsablePreviewPath(relativePath)) {
      return
    }

    const existingPreview = previewByPath.get(relativePath)
    if (existingPreview) {
      existingPreview.label = nextPreview.label
      return
    }

    const normalizedPreview = {
      ...nextPreview,
      relativePath,
    }
    previewByPath.set(relativePath, normalizedPreview)
    previews.push(normalizedPreview)
  }

  for (const item of items) {
    if (item.kind === 'artifact') {
      addPreview({
        label: item.label,
        relativePath: item.relativePath,
      })
    }
  }

  return filterUnavailableGeneratedPreviewAliases(previews, workspaceFilePaths)
}

function ToolRailMarker({
  children,
  failed,
  running,
  showCompletionOutline,
}: {
  children: ReactNode
  failed: boolean
  running: boolean
  showCompletionOutline: boolean
}) {
  const [lastRunning, setLastRunning] = useState(running)
  const [finishMotion, setFinishMotion] = useState<'idle' | 'settling'>(
    'idle',
  )
  const [showCompletionPulse, setShowCompletionPulse] = useState(false)
  const [prefersReducedMotion] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const motionRef = useRef<HTMLSpanElement>(null)

  if (lastRunning !== running) {
    setLastRunning(running)
    setFinishMotion(
      running || prefersReducedMotion ? 'idle' : 'settling',
    )
    setShowCompletionPulse(!running && !failed && !prefersReducedMotion)
  }

  useLayoutEffect(() => {
    if (finishMotion !== 'settling') {
      return
    }

    const motionElement = motionRef.current
    if (!motionElement) {
      return
    }

    const currentTransform = getComputedStyle(motionElement).transform
    motionElement.style.animation = 'none'
    motionElement.style.transform = currentTransform

    const settleAnimation = motionElement.animate(
      [
        { transform: currentTransform },
        { transform: 'rotate(0deg)' },
      ],
      {
        duration: 130,
        easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)',
        fill: 'forwards',
      },
    )
    settleAnimation.onfinish = () => setFinishMotion('idle')

    return () => {
      settleAnimation.cancel()
      motionElement.style.animation = ''
      motionElement.style.transform = ''
    }
  }, [finishMotion])

  const motion = running ? 'running' : finishMotion
  const outlineStatus = motion !== 'idle'
    ? 'hidden'
    : failed
      ? 'error'
      : showCompletionOutline
        ? 'completion'
        : 'hidden'

  return (
    <span className="relative grid size-[19px] shrink-0 place-items-center text-[#7aacca]">
      <span
        ref={motionRef}
        className={`relative grid size-full origin-center place-items-center ${
          motion === 'running' || motion === 'settling'
            ? 'marble-tool-wiggle'
            : ''
        }`}
      >
        <span className="absolute left-1/2 top-1/2 grid size-[22px] -translate-x-1/2 -translate-y-1/2 place-items-center">
          {children}
        </span>
      </span>
      {showCompletionPulse && !failed ? (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 size-[27px] -translate-x-1/2 -translate-y-1/2 overflow-visible"
          viewBox="0 0 28 28"
        >
          <rect
            className="marble-tool-completion-pulse"
            x="1"
            y="1"
            width="26"
            height="26"
            rx="9"
            onAnimationEnd={() => setShowCompletionPulse(false)}
          />
        </svg>
      ) : null}
      <span
        data-tool-status-outline={outlineStatus}
        className={`pointer-events-none absolute -inset-[4px] rounded-[7px] border-[1.5px] transition-opacity duration-150 ${
          outlineStatus === 'error' ? 'border-[#c98b76]' : 'border-[#79b86a]'
        } ${
          outlineStatus === 'hidden' ? 'opacity-0' : 'opacity-100'
        }`}
        aria-hidden="true"
      />
    </span>
  )
}

function ToolRailRow({
  children,
  expandedContent,
  failed,
  icon,
  label,
  resultSummary,
  running,
  showCompletionOutline = false,
}: {
  children?: ReactNode
  expandedContent?: ReactNode
  failed: boolean
  icon: ReactNode
  label: string
  resultSummary?: string | null
  running: boolean
  showCompletionOutline?: boolean
}) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div>
      <button
        type="button"
        className="flex w-full min-w-0 items-center gap-[11px] py-[7px] text-left"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
      >
        <ToolRailMarker
          failed={failed}
          running={running}
          showCompletionOutline={showCompletionOutline}
        >
          {icon}
        </ToolRailMarker>
        <span
          className={`flex min-w-0 flex-1 items-center gap-[10px] text-[12.5px] leading-5 ${
            running ? 'marble-active-trace-row' : ''
          }`}
        >
          <span className="min-w-0 truncate text-[#a8b8c8]">{label}</span>
          {resultSummary && !running && !failed ? (
            <span className="flex min-w-0 shrink items-center gap-[10px] text-[#748593]">
              <span
                aria-hidden="true"
                className="size-[3px] shrink-0 rounded-full bg-[#667785]"
              />
              <span className="truncate">{resultSummary}</span>
            </span>
          ) : null}
        </span>
      </button>
      {expanded ? (
        <div className="ml-[30px] mt-1">
          {expandedContent ?? children}
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Individual command row                                            */
/* ------------------------------------------------------------------ */

function CommandDetail({ item }: { item: Extract<ProcessedItem, { kind: 'command' }> }) {
  return (
    <ToolRailRow
      label={formatCommandLabel(item.command)}
      icon={<TerminalSquare className="size-[13px]" />}
      running={item.running}
      failed={!item.running && item.exitCode !== 0}
    >
        <div className="mt-1 overflow-hidden rounded-md border border-white/8">
          <div className="bg-[rgba(18,22,28,0.6)] px-3 py-2">
            <code className="block whitespace-pre-wrap font-mono text-[11px] leading-4 text-[#a8b8c8]">
              {item.command}
            </code>
          </div>
          {item.output && (
            <div className="border-t border-white/5 bg-[rgba(18,22,28,0.4)] px-3 py-2">
              <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-4 text-[#8a95a2]">
                {item.output}
              </pre>
            </div>
          )}
        </div>
    </ToolRailRow>
  )
}

function compactThreadId(threadId: string) {
  if (threadId.length <= 14) {
    return threadId
  }
  return `${threadId.slice(0, 8)}...${threadId.slice(-4)}`
}

function formatCollabToolLabel(tool: string) {
  switch (tool) {
    case 'spawn_agent':
    case 'spawnAgent':
      return 'Spawn subagent'
    case 'send_input':
    case 'sendInput':
      return 'Message subagent'
    case 'resume_agent':
    case 'resumeAgent':
      return 'Resume subagent'
    case 'wait':
      return 'Wait for subagent'
    case 'close_agent':
    case 'closeAgent':
      return 'Close subagent'
    default:
      return tool ? `Subagent: ${tool}` : 'Subagent'
  }
}

function formatAgentStatus(status: string) {
  const normalized = status.trim()
  if (!normalized) {
    return 'unknown'
  }
  return normalized.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
}

function CollabToolCallDetail({
  item,
}: {
  item: Extract<ProcessedItem, { kind: 'collab-tool-call' }>
}) {
  const label = formatCollabToolLabel(item.tool)
  const targets =
    item.receiverThreadIds.length > 0
      ? item.receiverThreadIds
      : item.agentsStates.map((state) => state.threadId)
  const stateByThreadId = new Map(
    item.agentsStates.map((state) => [state.threadId, state] as const),
  )
  const hasFailure =
    item.status === 'failed' ||
    item.agentsStates.some((state) => state.status === 'failed')
  const statusLabel = item.status ? formatAgentStatus(item.status) : null

  return (
    <ToolRailRow
      label={`${targets.length > 0 ? `${label} (${targets.length})` : label}${
        statusLabel ? ` - ${statusLabel}` : ''
      }`}
      icon={<Users className="size-[13px] text-[#8f9bc9]" />}
      running={item.running}
      failed={hasFailure}
    >
        <div className="mt-1 overflow-hidden rounded-md border border-white/8">
          {(item.senderThreadId || item.model || item.reasoningEffort) && (
            <div className="bg-[rgba(18,22,28,0.6)] px-3 py-2">
              <p className="mb-1 text-[10px] uppercase tracking-wide text-[#6b7d8a]">
                Call details
              </p>
              {item.senderThreadId && (
                <p className="text-[11px] leading-4 text-[#8a95a2]">
                  Sender: <span className="font-mono">{compactThreadId(item.senderThreadId)}</span>
                </p>
              )}
              {item.model && (
                <p className="text-[11px] leading-4 text-[#8a95a2]">
                  Model: <span className="font-mono">{item.model}</span>
                </p>
              )}
              {item.reasoningEffort && (
                <p className="text-[11px] leading-4 text-[#8a95a2]">
                  Reasoning: <span className="font-mono">{item.reasoningEffort}</span>
                </p>
              )}
            </div>
          )}
          {item.prompt ? (
            <div className="border-t border-white/5 bg-[rgba(18,22,28,0.4)] px-3 py-2">
              <p className="mb-1 text-[10px] uppercase tracking-wide text-[#6b7d8a]">
                Prompt
              </p>
              <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-4 text-[#8a95a2]">
                {item.prompt}
              </pre>
            </div>
          ) : null}
          <div className="border-t border-white/5 bg-[rgba(18,22,28,0.35)] px-3 py-2">
            <p className="mb-1 text-[10px] uppercase tracking-wide text-[#6b7d8a]">
              Subagents
            </p>
            {targets.length === 0 ? (
              <p className="text-[11px] leading-4 text-[#8a95a2]">
                No target subagent yet.
              </p>
            ) : (
              <div className="space-y-1">
                {targets.map((threadId) => {
                  const state = stateByThreadId.get(threadId)
                  return (
                    <div key={threadId} className="rounded border border-white/8 px-2 py-1.5">
                      <p className="font-mono text-[11px] leading-4 text-[#a8b8c8]">
                        {compactThreadId(threadId)}
                      </p>
                      <p className="text-[11px] leading-4 text-[#8a95a2]">
                        {formatAgentStatus(state?.status ?? 'unknown')}
                      </p>
                      {state?.message && (
                        <pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap font-mono text-[10px] leading-4 text-[#8a95a2]">
                          {state.message}
                        </pre>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
    </ToolRailRow>
  )
}

function McpToolCallDetail({
  item,
  showCompletionOutline,
  toolGroups,
}: {
  item: Extract<ProcessedItem, { kind: 'mcp-tool-call' }>
  showCompletionOutline: boolean
  toolGroups: ToolCatalogGroup[]
}) {
  const presentation = getMcpToolCallPresentation(item, toolGroups)
  const displayedValues = {
    argumentsText: formatBoundedStructuredValue(item.arguments),
    resultText: formatBoundedStructuredValue(item.result),
    errorText: formatBoundedStructuredValue(item.error),
  }
  return (
    <ToolRailRow
      label={presentation.label}
      resultSummary={item.resultSummary}
      icon={
        presentation.iconUrl ? (
          <img
            src={presentation.iconUrl}
            alt=""
            className="size-full rounded-[4px] object-contain"
          />
        ) : (
          <TerminalSquare className="size-[13px]" />
        )
      }
      running={item.running}
      failed={item.failed}
      showCompletionOutline={showCompletionOutline}
    >
        <div className="mt-1 overflow-hidden rounded-md border border-[color:var(--talk-mcp-call-border,rgba(255,255,255,0.08))]">
          <div className="bg-[color:var(--talk-mcp-call-background,rgba(18,22,28,0.6))] px-3 py-2">
            <p className="mb-1 text-[10px] uppercase tracking-wide text-[color:var(--talk-mcp-call-label-text,#6b7d8a)]">
              Tool
            </p>
            <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-4 text-[color:var(--talk-mcp-call-text,#a8b8c8)]">
              {item.server}/{item.tool}
            </pre>
          </div>
          {displayedValues?.argumentsText ? (
            <div className="border-t border-[color:var(--talk-mcp-call-border,rgba(255,255,255,0.08))] bg-[color:var(--talk-mcp-call-background,rgba(18,22,28,0.6))] px-3 py-2">
              <p className="mb-1 text-[10px] uppercase tracking-wide text-[color:var(--talk-mcp-call-label-text,#6b7d8a)]">
                Arguments
              </p>
              <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-4 text-[color:var(--talk-mcp-call-text,#a8b8c8)]">
                {displayedValues.argumentsText}
              </pre>
            </div>
          ) : null}
          {displayedValues?.resultText ? (
            <div className="border-t border-[color:var(--talk-mcp-call-border,rgba(255,255,255,0.08))] bg-[color:var(--talk-mcp-call-secondary-background,rgba(18,22,28,0.4))] px-3 py-2">
              <p className="mb-1 text-[10px] uppercase tracking-wide text-[color:var(--talk-mcp-call-label-text,#6b7d8a)]">
                Result
              </p>
              <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-4 text-[color:var(--talk-mcp-call-muted-text,#8a95a2)]">
                {displayedValues.resultText}
              </pre>
            </div>
          ) : null}
          {displayedValues?.errorText ? (
            <div className="border-t border-white/5 bg-[rgba(52,20,20,0.35)] px-3 py-2">
              <p className="mb-1 text-[10px] uppercase tracking-wide text-[#b38b8b]">
                Error
              </p>
              <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-4 text-[#e0b4b4]">
                {displayedValues.errorText}
              </pre>
            </div>
          ) : null}
        </div>
    </ToolRailRow>
  )
}

function getVisualInspectionImageKey(
  image: VisualInspectionImage,
  index: number,
) {
  if (image.path) {
    return image.path
  }

  return [
    'inline',
    image.mimeType ?? 'image',
    image.byteSize ?? image.dataUrl?.length ?? 0,
    image.width ?? 0,
    image.height ?? 0,
    index,
  ].join(':')
}

function VisualInspectionDetail({
  item,
  workspaceRoot,
}: {
  item: Extract<ProcessedItem, { kind: 'view-image-call' }>
  workspaceRoot?: string | null
}) {
  const preview = getVisualInspectionPreview(item, workspaceRoot)
  const title = getVisualInspectionTitle(item, preview)
  const previewImages = preview?.images.slice(0, 3) ?? []
  const imagePaths = previewImages
    .map((image) => image.path)
    .filter((path) => path.trim().length > 0)
  const imagePathsKey = imagePaths.join('\n')
  const [imageDataUrlState, setImageDataUrlState] = useState<{
    key: string
    urls: Record<string, string>
  }>({ key: '', urls: {} })
  const [unavailablePreviewKey, setUnavailablePreviewKey] = useState('')
  const imageDataUrls =
    imageDataUrlState.key === imagePathsKey ? imageDataUrlState.urls : {}
  const previewUnavailable =
    Boolean(imagePathsKey) && unavailablePreviewKey === imagePathsKey

  useEffect(() => {
    let canceled = false
    const nextImagePaths = imagePathsKey ? imagePathsKey.split('\n') : []

    if (
      nextImagePaths.length === 0 ||
      typeof window === 'undefined' ||
      typeof window.marble?.readFileIfPresent !== 'function'
    ) {
      return () => {
        canceled = true
      }
    }

    void Promise.all(
      nextImagePaths.map(async (imagePath) => {
        const file = await window.marble.readFileIfPresent(imagePath)
        return [imagePath, buildImageArtifactDataUrl(file)] as const
      }),
    )
      .then((entries) => {
        if (canceled) {
          return
        }

        const urls = Object.fromEntries(entries.filter(([, url]) => url))
        if (Object.keys(urls).length === 0) {
          setUnavailablePreviewKey(imagePathsKey)
          return
        }

        setUnavailablePreviewKey('')
        setImageDataUrlState({
          key: imagePathsKey,
          urls,
        })
      })
      .catch(() => {
        if (!canceled) {
          setUnavailablePreviewKey(imagePathsKey)
        }
      })

    return () => {
      canceled = true
    }
  }, [imagePathsKey])

  const hiddenPageCount = Math.max(
    0,
    (preview?.images.length ?? 0) - imagePaths.length,
  )

  return (
    <ToolRailRow
      label={title}
      icon={<Eye className="size-[13px]" />}
      running={item.running}
      failed={false}
    >
      <div className="overflow-hidden rounded-md border border-white/8 bg-[rgba(18,22,28,0.5)] px-3 py-2">
        <p className="text-[10px] uppercase tracking-wide text-[#6b7d8a]">
          Image path
        </p>
        <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-4 text-[#8a95a2]">
          {item.path}
        </pre>
        {preview && !previewUnavailable ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {previewImages.map((image, index) => {
              const src = image.dataUrl ?? imageDataUrls[image.path]
              return (
                <div
                  key={getVisualInspectionImageKey(image, index)}
                  className="h-14 w-20 shrink-0 overflow-hidden rounded border border-white/8 bg-[rgba(8,11,15,0.6)]"
                >
                  {src ? (
                    <img
                      src={src}
                      alt={
                        image.pageNumber
                          ? `Rendered page ${image.pageNumber}`
                          : 'Rendered visual preview'
                      }
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <SteppedSpinner className="size-3 text-[#6b7d8a]" />
                    </div>
                  )}
                </div>
              )
            })}
            {hiddenPageCount > 0 ? (
              <span className="text-[11px] text-[#6b7d8a]">
                +{hiddenPageCount} more
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </ToolRailRow>
  )
}

function formatWebSearchCallLabel(
  item: Extract<ProcessedItem, { kind: 'web-search-call' }>,
) {
  const actionType = item.actionType ?? ''
  const queryText =
    item.query || (item.queries.length > 0 ? item.queries.join(', ') : null)

  if (actionType === 'findInPage' || actionType === 'find_in_page') {
    if (item.pattern && item.url) {
      return `Find ${item.pattern} on ${item.url}`
    }
    if (item.pattern) {
      return `Find ${item.pattern} on the page`
    }
  }

  if (actionType === 'openPage' || actionType === 'open_page') {
    if (item.urls.length > 0) {
      return `Open ${item.urls.length} web pages`
    }
    return item.url ? `Open ${item.url}` : 'Open a web page'
  }

  if (queryText) {
    return `Search the web for ${queryText}`
  }

  if (item.url) {
    return `Search the web for ${item.url}`
  }

  return 'Search the web'
}

function formatWebSearchActionDetail(actionType: string | null) {
  if (actionType === 'search') {
    return 'Search'
  }

  if (actionType === 'openPage' || actionType === 'open_page') {
    return 'Open page'
  }

  if (actionType === 'findInPage' || actionType === 'find_in_page') {
    return 'Find in page'
  }

  return null
}

function WebSearchCallDetail({
  item,
}: {
  item: Extract<ProcessedItem, { kind: 'web-search-call' }>
}) {
  const detailRows = [
    ['Action', formatWebSearchActionDetail(item.actionType)],
    ['Query', item.query],
    ['Queries', item.queries.length > 0 ? item.queries.join('\n') : null],
    ['URL', item.url],
    ['URLs', item.urls.length > 0 ? item.urls.join('\n') : null],
    ['Pattern', item.pattern],
    ['Error', item.error],
  ].filter((row): row is [string, string] => Boolean(row[1]))

  return (
    <ToolRailRow
      label={formatWebSearchCallLabel(item)}
      icon={
        <img
          src={googleSearchIcon}
          alt=""
          className="size-[18px] object-contain"
        />
      }
      running={item.running}
      failed={item.success === false}
    >
      {detailRows.length > 0 ? (
        <div className="mt-1 overflow-hidden rounded-md border border-white/8 bg-[rgba(18,22,28,0.5)] px-3 py-2">
          <div className="space-y-1">
            {detailRows.map(([label, value]) => (
              <div key={label}>
                <p className="text-[10px] uppercase tracking-wide text-[#6b7d8a]">
                  {label}
                </p>
                <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-4 text-[#8a95a2]">
                  {value}
                </pre>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </ToolRailRow>
  )
}

/* ------------------------------------------------------------------ */
/*  Individual collapsed file operation card                           */
/* ------------------------------------------------------------------ */

function FileOperationDetail({
  item,
}: {
  item: Extract<ProcessedItem, { kind: 'file-operation' }>
}) {
  const files = parseFileChanges(item.changes)
  const label =
    files.length === 1
      ? `Update ${files[0].name}`
      : files.length > 1
        ? `Update ${files.length} files`
        : 'Update files'

  return (
    <ToolRailRow
      label={label}
      icon={<FileEdit className="size-[13px]" />}
      running={item.success === null}
      failed={item.success === false}
    >
        <div className="mt-1 overflow-hidden rounded-md border border-white/8 bg-[rgba(18,22,28,0.5)]">
          {files.map((file) => (
            <div
              key={file.path}
              className="border-b border-white/5 px-3 py-2 last:border-b-0"
            >
              <div className="flex items-center gap-1.5 text-xs text-[#a8b8c8]">
                <span className="font-mono">{file.name}</span>
                <span className="text-[10px] text-[#6b7d8a]">{file.type}</span>
              </div>
              {(file.diff || file.content) && (
                <pre className="mt-1 overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-4 text-[#8a95a2]">
                  {file.diff || file.content}
                </pre>
              )}
            </div>
          ))}
        </div>
    </ToolRailRow>
  )
}

function ReasoningRailRow({
  active,
  callId,
  summary,
}: {
  active: boolean
  callId: string
  summary: string
}) {
  const [expanded, setExpanded] = useState(false)
  const [headline, ...supportingParts] = summary.trim().split(/\n\s*\n/)
  const supportingText = supportingParts.join('\n\n').trim()
  const hasSupportingText = Boolean(supportingText)

  return (
    <div
      data-chat-event-call-id={callId}
      aria-label="Reasoning summary"
    >
      <button
        type="button"
        className="flex w-full min-w-0 items-start gap-[11px] py-[9px] text-left"
        onClick={() => {
          if (hasSupportingText) {
            setExpanded((value) => !value)
          }
        }}
        aria-expanded={hasSupportingText ? expanded : undefined}
      >
        <span className="grid size-[19px] shrink-0 place-items-center">
          <span className="size-[7px] rounded-full bg-white/30" />
        </span>
        <span
          className={`agent-markdown min-w-0 flex-1 text-[13px] font-semibold leading-5 text-[#c6d0da] [&_p]:m-0 ${
            active ? 'marble-active-trace-row' : ''
          }`}
        >
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ children }) => <span>{children}</span>,
            }}
          >
            {headline}
          </ReactMarkdown>
        </span>
      </button>
      {expanded && hasSupportingText ? (
        <div className="agent-markdown ml-[30px] min-w-0 pb-[9px] text-[13px] leading-5 text-[#9aa5af] [&_p]:m-0 [&_p+p]:mt-2">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ children }) => <span>{children}</span>,
            }}
          >
            {supportingText}
          </ReactMarkdown>
        </div>
      ) : null}
    </div>
  )
}

function PendingReasoningRailRow() {
  return (
    <div
      data-chat-event-pending="true"
      role="status"
      aria-label="Waiting for the next step"
      className="flex min-w-0 items-center gap-[11px] py-[9px]"
    >
      <span className="grid size-[19px] shrink-0 place-items-center">
        <span className="marble-reasoning-pending-marker size-[7px] rounded-full bg-white/35" />
      </span>
      <span
        className="flex h-5 shrink-0 items-center gap-[9px]"
        aria-hidden="true"
      >
        <span className="marble-reasoning-pending-activity-dot size-[9px] rounded-full bg-[#7aacca]" />
        <span className="marble-reasoning-pending-activity-dot size-[9px] rounded-full bg-[#7aacca]" />
        <span className="marble-reasoning-pending-activity-dot size-[9px] rounded-full bg-[#7aacca]" />
      </span>
    </div>
  )
}

function TraceRail({
  completionOutlinedCallIds,
  segment,
  toolGroups,
  workspaceRoot,
  showPending = false,
}: {
  completionOutlinedCallIds: Set<string>
  segment: Extract<StreamSegment, { type: 'trace' }>
  toolGroups: ToolCatalogGroup[]
  workspaceRoot?: string | null
  showPending?: boolean
}) {
  const rows: Array<{
    content: ReactNode
    key: string
    markerCenterPx: number
    markerRadiusPx: number
  }> = segment.items.flatMap((item, index) => {
    if (item.kind === 'reasoning-summary') {
      const visibleSummaries = item.summary.filter((summary) => summary.trim())
      return visibleSummaries
        .map((summary, summaryIndex) => ({
          content: (
            <ReasoningRailRow
              active={item.running && summaryIndex === visibleSummaries.length - 1}
              callId={item.callId}
              summary={summary}
            />
          ),
          key: `${item.callId}-${summaryIndex}`,
          markerCenterPx: 18.5,
          markerRadiusPx: 3.5,
        }))
    }

    const key = item.callId || `${item.kind}-${index}`
    const showCompletionOutline = completionOutlinedCallIds.has(item.callId)
    let content: ReactNode
    if (item.kind === 'command') {
      content = <CommandDetail item={item} />
    } else if (item.kind === 'view-image-call') {
      content = (
        <VisualInspectionDetail item={item} workspaceRoot={workspaceRoot} />
      )
    } else if (item.kind === 'mcp-tool-call') {
      content = (
        <McpToolCallDetail
          item={item}
          showCompletionOutline={showCompletionOutline}
          toolGroups={toolGroups}
        />
      )
    } else if (item.kind === 'web-search-call') {
      content = <WebSearchCallDetail item={item} />
    } else if (item.kind === 'collab-tool-call') {
      content = <CollabToolCallDetail item={item} />
    } else {
      content = <FileOperationDetail item={item} />
    }

    return [{
      content,
      key,
      markerCenterPx: 16.5,
      markerRadiusPx: isRunningTraceItem(item) ? 14 : 13.5,
    }]
  })

  if (showPending) {
    rows.push({
      content: <PendingReasoningRailRow />,
      key: 'pending-reasoning',
      markerCenterPx: 18.5,
      markerRadiusPx: 3.5,
    })
  }

  const markerClearancePx = 3

  return (
    <div className="relative my-1 flex flex-col">
      {rows.map((row, index) => (
        <div
          key={row.key}
          className="relative"
          style={{
            '--marble-tool-wiggle-delay': `${index * -164}ms`,
          } as CSSProperties}
        >
          {index > 0 ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-[9px] w-px bg-white/10"
              style={{
                top: 0,
                height:
                  row.markerCenterPx -
                  row.markerRadiusPx -
                  markerClearancePx,
              }}
            />
          ) : null}
          {index < rows.length - 1 ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-[9px] w-px bg-white/10"
              style={{
                top:
                  row.markerCenterPx +
                  row.markerRadiusPx +
                  markerClearancePx,
              }}
            />
          ) : null}
          {row.content}
        </div>
      ))}
    </div>
  )
}

function CompletedWorkDisclosure({
  expanded,
  onToggle,
}: {
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <div className="my-2">
      <button
        type="button"
        className="flex items-center gap-1.5 rounded-md py-1 text-[14px] font-medium text-[color:var(--talk-foreground-text-subtle,#7f8993)] transition hover:text-[color:var(--talk-foreground-text-muted,#aab4bd)]"
        aria-expanded={expanded}
        aria-label={expanded ? 'Hide completed work' : 'Show completed work'}
        onClick={onToggle}
      >
        <span>Show work</span>
        <ChevronRight
          className={`size-4 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
            expanded ? 'rotate-90' : 'rotate-0'
          }`}
          aria-hidden="true"
        />
      </button>
    </div>
  )
}

function CompletedWorkCurtain({
  children,
  expanded,
}: {
  children: ReactNode
  expanded: boolean
}) {
  return (
    <div
      aria-hidden={!expanded}
      inert={!expanded}
      className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
        expanded
          ? 'grid-rows-[1fr] opacity-100'
          : 'pointer-events-none grid-rows-[0fr] opacity-0'
      }`}
      style={{ overflowAnchor: 'none' }}
    >
      <div className="min-h-0 overflow-hidden">
        <div
          className={`space-y-1 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
            expanded ? 'translate-y-0' : '-translate-y-2'
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Workspace diff (collapsed by default)                              */
/* ------------------------------------------------------------------ */

function WorkspaceDiffCard({
  item,
}: {
  item: Extract<ProcessedItem, { kind: 'workspace-diff' }>
}) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="my-1">
      <button
        type="button"
        className="flex items-center gap-1.5 py-1 text-xs text-[#7aacca] transition hover:text-[#a8c8e0]"
        onClick={() => setExpanded(!expanded)}
      >
        <span>Git diff</span>
        {expanded ? (
          <ChevronDown className="size-3" />
        ) : (
          <ChevronRight className="size-3" />
        )}
      </button>
      {expanded && (
        <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-md border border-white/8 bg-[rgba(18,22,28,0.5)] px-3 py-2 font-mono text-[11px] leading-4 text-[#a8b8c8]">
          {item.diff}
        </pre>
      )}
    </div>
  )
}

function getArtifactDisplayKind(relativePath: string, label: string) {
  const extension = getWorkspaceFileExtensionLabel(relativePath).toLowerCase()

  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'tiff'].includes(extension)) {
    return 'Image'
  }

  if (extension === 'svg') {
    return 'Graphic'
  }

  if (extension === 'pdf') {
    return 'Document'
  }

  if (['doc', 'docm', 'docx', 'dot', 'dotm', 'dotx'].includes(extension)) {
    return 'Document'
  }

  if (['csv', 'tsv', 'xls', 'xlsx'].includes(extension)) {
    return 'Spreadsheet'
  }

  if (['ppt', 'pptx', 'key', 'odp'].includes(extension)) {
    return 'Presentation'
  }

  if (['html', 'htm'].includes(extension)) {
    return 'Web page'
  }

  if (['md', 'markdown', 'mkd'].includes(extension)) {
    return label === 'Slides' ? 'Presentation' : 'Markdown'
  }

  return label || 'File'
}

function getArtifactSubtitle(relativePath: string, label: string) {
  const extension = getWorkspaceFileExtensionLabel(relativePath)
  const kind = getArtifactDisplayKind(relativePath, label)
  return extension ? `${kind} - ${extension}` : kind
}

function buildWorkspaceFilePathSet(workspaceFiles?: WorkspaceEntry[] | null) {
  if (!Array.isArray(workspaceFiles)) {
    return null
  }

  const filePaths = new Set<string>()
  for (const entry of workspaceFiles) {
    if (entry.type === 'file') {
      filePaths.add(entry.relativePath)
    }
  }

  return filePaths
}

function buildWorkspaceFileVersionMap(workspaceFiles?: WorkspaceEntry[] | null) {
  if (!Array.isArray(workspaceFiles)) {
    return null
  }

  const fileVersions = new Map<string, string>()
  for (const entry of workspaceFiles) {
    if (entry.type === 'file') {
      fileVersions.set(entry.relativePath, `${entry.modifiedAt}:${entry.size}`)
    }
  }

  return fileVersions
}

function GeneratedFilePreviewCard({
  appearance,
  item,
  onOpenPath,
  onSubmitImageRefinement,
  fileAvailable,
  workspaceRoot,
  fileVersion,
}: {
  appearance: RunEventStreamAppearance
  item: ArtifactPreviewItem
  onOpenPath?: (path: string) => void
  onSubmitImageRefinement?: ArtifactImageRefinementHandler
  fileAvailable: boolean
  workspaceRoot?: string | null
  fileVersion: string | null
}) {
  const title = getWorkspaceFileDisplayTitle(item.relativePath, item.label)
  const previewSurface = isDocumentSidePreviewFile(item.relativePath)
    ? 'document'
    : isInlineVisualPreviewFile(item.relativePath)
      ? 'inline'
      : 'compact'
  const canReadPreviewFile =
    typeof window !== 'undefined' &&
    typeof window.marble?.readFileIfPresent === 'function'
  const [previewLoadState, setPreviewLoadState] =
    useState<ArtifactPreviewLoadState>(() =>
      buildIdlePreviewLoadState(item.relativePath, fileVersion),
    )
  const [markdownViewMode, setMarkdownViewMode] =
    useState<WorkspaceFileViewMode>('preview')
  const [spreadsheetViewMode, setSpreadsheetViewMode] =
    useState<WorkspaceFileViewMode>('preview')
  const [previewExpanded, setPreviewExpanded] = useState(true)
  const [imageRefinementActive, setImageRefinementActive] = useState(false)
  const [revisionState, setRevisionState] =
    useState<ArtifactRevisionState | null>(null)
  const [revisionBusyDirection, setRevisionBusyDirection] =
    useState<ArtifactRevisionDirection | null>(null)
  const currentPreviewLoadState = getCurrentPreviewLoadState(
    previewLoadState,
    item.relativePath,
    fileVersion,
  )
  const fileDeleted =
    !fileAvailable || currentPreviewLoadState.status === 'missing'
  const subtitle = fileDeleted
    ? 'Deleted'
    : getArtifactSubtitle(item.relativePath, item.label)
  const shouldReadPreviewFile =
    !fileDeleted &&
    canReadPreviewFile &&
    previewSurface === 'inline'
  const file = currentPreviewLoadState.file
  const fileError =
    currentPreviewLoadState.status === 'error'
      ? currentPreviewLoadState.error
      : !canReadPreviewFile && previewSurface === 'inline'
        ? 'Preview is unavailable in this app build.'
        : ''
  const fileLoading =
    shouldReadPreviewFile && currentPreviewLoadState.status === 'idle'
  const canOpen = Boolean(onOpenPath) && !fileDeleted
  const locationActionLabel = getWorkspaceFileLocationActionLabel()
  const canShowInFolder =
    !fileDeleted &&
    typeof window !== 'undefined' &&
    typeof window.marble?.showWorkspacePathInFolder === 'function'
  const canDownload =
    !fileDeleted &&
    typeof window !== 'undefined' &&
    typeof window.marble?.downloadWorkspaceFile === 'function'
  const isSpreadsheet = isSpreadsheetFile(item.relativePath)
  const isDelimitedSpreadsheet = isDelimitedSpreadsheetFile(item.relativePath)
  const isMarkdown = isMarkdownFile(item.relativePath)
  const isSvg = isSvgFile(item.relativePath)
  const isHtml = isHtmlFile(item.relativePath)
  const isPdf =
    isPdfPreviewContent(item.relativePath, file) ||
    isOfficeDocumentFile(item.relativePath)
  const isImage = isImageFile(item.relativePath)
  const isRefinableImage = isSupportedImageRefinementFile(item.relativePath)
  const showInlinePreview = previewSurface === 'inline' && previewExpanded
  const showHeaderActions = !fileDeleted && previewSurface !== 'document'
  const cardOpensFileStage = previewSurface === 'document' && canOpen
  const imageArtifactDataUrl = buildImageArtifactDataUrl(file)
  const canRefineImage =
    isRefinableImage &&
    previewSurface === 'inline' &&
    !fileDeleted &&
    Boolean(onSubmitImageRefinement)
  const imageRefinementIsActive =
    imageRefinementActive && showInlinePreview && canRefineImage
  const canReadRevisionState =
    isRefinableImage &&
    previewSurface === 'inline' &&
    !fileDeleted &&
    typeof window !== 'undefined' &&
    typeof window.marble?.getArtifactRevisions === 'function'
  const activeRevisionState =
    revisionState?.artifactPath === item.relativePath ? revisionState : null
  const showRevisionControls =
    showInlinePreview &&
    isImage &&
    !fileDeleted &&
    Boolean(activeRevisionState && activeRevisionState.revisionCount > 1)

  useEffect(() => {
    let canceled = false

    if (
      !shouldReadPreviewFile ||
      (currentPreviewLoadState.status !== 'idle' &&
        currentPreviewLoadState.status !== 'loading') ||
      typeof window === 'undefined' ||
      typeof window.marble?.readFileIfPresent !== 'function'
    ) {
      return () => {
        canceled = true
      }
    }

    void window.marble
      .readFileIfPresent(item.relativePath)
      .then((nextFile) => {
        if (canceled) {
          return
        }

        if (!nextFile) {
          setPreviewLoadState({
            artifactPath: item.relativePath,
            fileVersion,
            status: 'missing',
            file: null,
            error: '',
          })
          return
        }

        setPreviewLoadState({
          artifactPath: item.relativePath,
          fileVersion,
          status: 'loaded',
          file: nextFile,
          error: '',
        })
      })
      .catch((error) => {
        if (canceled) {
          return
        }

        setPreviewLoadState({
          artifactPath: item.relativePath,
          fileVersion,
          status: 'error',
          file: null,
          error: error instanceof Error ? error.message : 'Unable to load this preview.',
        })
      })

    return () => {
      canceled = true
    }
  }, [
    currentPreviewLoadState.status,
    fileVersion,
    item.relativePath,
    shouldReadPreviewFile,
  ])

  useEffect(() => {
    let canceled = false

    if (!canReadRevisionState) {
      return () => {
        canceled = true
      }
    }

    void window.marble
      .getArtifactRevisions(item.relativePath)
      .then((state) => {
        if (!canceled) {
          setRevisionState(state)
        }
      })
      .catch((error) => {
        console.warn('Unable to read artifact revision state.', {
          path: item.relativePath,
          message: error instanceof Error ? error.message : String(error),
        })
      })

    return () => {
      canceled = true
    }
  }, [canReadRevisionState, item.relativePath, fileVersion])

  const openArtifact = () => {
    onOpenPath?.(item.relativePath)
  }

  const showArtifactInFolder = () => {
    if (!canShowInFolder) {
      return
    }

    void window.marble
      .showWorkspacePathInFolder(item.relativePath)
      .catch((error) => {
        console.warn('Unable to reveal workspace artifact in file manager.', {
          path: item.relativePath,
          message: error instanceof Error ? error.message : String(error),
        })
      })
  }

  const downloadArtifact = () => {
    if (!canDownload) {
      return
    }

    void window.marble.downloadWorkspaceFile(item.relativePath).catch((error) => {
      console.warn('Unable to download workspace artifact.', {
        path: item.relativePath,
        message: error instanceof Error ? error.message : String(error),
      })
    })
  }

  const activateImageRefinement = () => {
    if (!canRefineImage) {
      return
    }

    setPreviewExpanded(true)
    setImageRefinementActive((active) => !active)
  }

  const switchImageRevision = (direction: ArtifactRevisionDirection) => {
    if (
      revisionBusyDirection ||
      !activeRevisionState ||
      (direction === 'previous' && !activeRevisionState.canUndo) ||
      (direction === 'next' && !activeRevisionState.canRedo) ||
      typeof window === 'undefined' ||
      typeof window.marble?.switchArtifactRevision !== 'function'
    ) {
      return
    }

    setRevisionBusyDirection(direction)
    setImageRefinementActive(false)

    void window.marble
      .switchArtifactRevision(item.relativePath, direction)
      .then((state) => {
        setRevisionState(state)
        setPreviewLoadState((currentState) =>
          buildPreviewRefreshLoadState(
            currentState,
            item.relativePath,
            fileVersion,
          ),
        )
      })
      .catch((error) => {
        console.warn('Unable to switch artifact revision.', {
          path: item.relativePath,
          direction,
          message: error instanceof Error ? error.message : String(error),
        })
      })
      .finally(() => {
        setRevisionBusyDirection(null)
      })
  }

  const previewBody = fileLoading ? (
    <div className="flex h-full items-center justify-center gap-2 text-xs text-[#8e9ba7]">
      <LoaderCircle className="size-4 animate-spin" />
      Loading preview...
    </div>
  ) : isImage && previewSurface === 'inline' ? (
    <GeneratedImageRefinementPreview
      imageSrc={imageArtifactDataUrl}
      fileName={title}
      artifactPath={item.relativePath}
      artifactTitle={title}
      revisionState={activeRevisionState}
      active={imageRefinementIsActive}
      onActiveChange={setImageRefinementActive}
      onSubmit={canRefineImage ? onSubmitImageRefinement : undefined}
    />
  ) : (
    <WorkspaceFilePreviewPane
      workspaceRoot={workspaceRoot}
      path={item.relativePath}
      file={file}
      error={fileError}
      isSpreadsheet={isSpreadsheet}
      isDelimitedSpreadsheet={isDelimitedSpreadsheet}
      isMarkdown={isMarkdown}
      isSvg={isSvg}
      isHtml={isHtml}
      isPdf={isPdf}
      isImage={isImage}
      markdownViewMode={markdownViewMode}
      spreadsheetViewMode={spreadsheetViewMode}
      onSetMarkdownViewMode={setMarkdownViewMode}
      onSetSpreadsheetViewMode={setSpreadsheetViewMode}
      onSelectPath={onOpenPath ?? (() => {})}
      onSpreadsheetSelectionChange={() => {}}
      showHeader={false}
    />
  )

  return (
    <div
      role={cardOpensFileStage ? 'button' : undefined}
      tabIndex={cardOpensFileStage ? 0 : undefined}
      onClick={cardOpensFileStage ? openArtifact : undefined}
      onKeyDown={(event) => {
        if (!cardOpensFileStage) {
          return
        }

        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          openArtifact()
        }
      }}
      className={`relative my-3 overflow-hidden rounded-lg bg-[color:var(--talk-card-inner-background)] shadow-[0_12px_36px_rgba(0,0,0,0.18)] transition ${
        appearance === 'talk'
          ? 'border border-[color:var(--talk-card-inner-border)]'
          : ''
      } ${fileDeleted ? 'opacity-60' : ''} ${
        cardOpensFileStage
          ? 'cursor-pointer hover:bg-[color:var(--talk-card-inner-background-hover)]'
          : ''
      } ${
        imageRefinementIsActive
          ? `${appearance === 'talk' ? 'border-[#7aacca]/45' : ''} ring-1 ring-[#7aacca]/45`
          : ''
      }`}
    >
      <div className="relative z-10 flex items-center gap-3 px-4 py-3.5">
        {previewSurface === 'inline' ? (
          <button
            type="button"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-[color:var(--talk-card-text-muted)] transition hover:bg-[color:var(--talk-card-inner-background-hover)] hover:text-[color:var(--talk-card-text)]"
            onClick={() => {
              setPreviewExpanded((expanded) => {
                const nextExpanded = !expanded
                if (!nextExpanded) {
                  setImageRefinementActive(false)
                }
                return nextExpanded
              })
            }}
            title={
              previewExpanded
                ? `Collapse preview: ${item.relativePath}`
                : `Expand preview: ${item.relativePath}`
            }
            aria-label={previewExpanded ? 'Collapse preview' : 'Expand preview'}
          >
            {previewExpanded ? (
              <ChevronDown className="size-4" />
            ) : (
              <ChevronRight className="size-4" />
            )}
          </button>
        ) : null}

        <div className="relative flex size-10 shrink-0 items-center justify-center">
          <WorkspaceFileIcon
            path={item.relativePath}
            className={`size-7 ${fileDeleted ? 'opacity-45 grayscale' : ''}`}
            strokeWidth={1.6}
          />
          {fileDeleted ? (
            <span
              aria-hidden="true"
              className="absolute h-px w-8 -rotate-45 rounded-full bg-[#8e9ba7]/65"
            />
          ) : null}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p
              className={`truncate text-sm font-medium ${
                fileDeleted ? 'text-[color:var(--talk-card-text-subtle)]' : 'text-[color:var(--talk-card-text)]'
              }`}
            >
              {title}
            </p>
            <p
              className={`mt-0.5 truncate text-xs ${
                fileDeleted ? 'text-[color:var(--talk-card-text-subtle)]' : 'text-[color:var(--talk-card-text-muted)]'
              }`}
            >
              {subtitle}
            </p>
          </div>

          {previewSurface === 'document' && !fileDeleted ? (
            <button
              type="button"
              className={`inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-[color:var(--talk-card-inner-background)] text-[color:var(--talk-card-text-muted)] transition hover:bg-[color:var(--talk-card-inner-background-hover)] hover:text-[color:var(--talk-card-text)] ${
                appearance === 'talk'
                  ? 'border border-[color:var(--talk-card-inner-border)]'
                  : ''
              }`}
              onClick={(event) => {
                event.stopPropagation()
                openArtifact()
              }}
              onKeyDown={(event) => event.stopPropagation()}
              disabled={!canOpen}
              title={canOpen ? `Open ${item.relativePath}` : item.relativePath}
              aria-label="Open file"
            >
              <ChevronRight className="size-4" />
            </button>
          ) : showHeaderActions ? (
            <div className="flex shrink-0 items-center gap-1.5 sm:justify-end">
              <button
                type="button"
                className="inline-flex shrink-0 items-center gap-2 rounded-md bg-white/10 px-3 py-2 text-xs font-medium text-[#edf3f7] transition hover:bg-white/15 disabled:cursor-default disabled:opacity-45"
                onClick={openArtifact}
                disabled={!canOpen}
                title={canOpen ? `Open ${title}` : item.relativePath}
              >
                <Eye className="size-3.5" />
                Open
              </button>
              <button
                type="button"
                className="inline-flex shrink-0 items-center gap-2 rounded-md bg-white/10 px-3 py-2 text-xs font-medium text-[#edf3f7] transition hover:bg-white/15 disabled:cursor-default disabled:opacity-45"
                onClick={downloadArtifact}
                disabled={!canDownload}
                title={
                  canDownload
                    ? `Download ${item.relativePath}`
                    : item.relativePath
                }
              >
                <Download className="size-3.5" />
                Download
              </button>
              {canRefineImage ? (
                <button
                  type="button"
                  className={`inline-flex size-8 shrink-0 items-center justify-center rounded-md text-[#8e9ba7] transition hover:bg-white/8 hover:text-[#d7e1e9] disabled:cursor-default disabled:opacity-45 ${
                    imageRefinementIsActive
                      ? 'bg-[#7aacca]/16 text-[#dce9f2] ring-1 ring-[#7aacca]/35'
                      : ''
                  }`}
                  onClick={activateImageRefinement}
                  onPointerDown={(event) => event.stopPropagation()}
                  disabled={!imageArtifactDataUrl}
                  title={
                    imageArtifactDataUrl
                      ? `Refine ${item.relativePath}`
                      : item.relativePath
                  }
                  aria-label="Refine image artifact"
                >
                  <PencilLine className="size-4" />
                </button>
              ) : null}
              <button
                type="button"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-[#8e9ba7] transition hover:bg-white/8 hover:text-[#d7e1e9] disabled:cursor-default disabled:opacity-45"
                onClick={showArtifactInFolder}
                disabled={!canShowInFolder}
                title={
                  canShowInFolder
                    ? `${locationActionLabel}: ${item.relativePath}`
                    : item.relativePath
                }
                aria-label={locationActionLabel}
              >
                <FolderOpen className="size-4" />
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {showInlinePreview && fileDeleted ? (
        <div className="border-t border-[color:var(--talk-card-inner-border)] px-4 py-4 text-xs text-[color:var(--talk-card-text-subtle)]">
          This file is no longer in the workspace.
        </div>
      ) : showInlinePreview ? (
        <div className="relative flex h-[360px] min-h-[220px] flex-col border-t border-[color:var(--talk-card-inner-border)] bg-[color:var(--talk-card-inner-background)] md:h-[420px]">
          {previewBody}
          {showRevisionControls ? (
            <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2">
              <button
                type="button"
                className="inline-flex size-9 items-center justify-center rounded-md border border-white/18 bg-[#11171d]/88 text-[#d7e1e9] shadow-[0_8px_22px_rgba(0,0,0,0.26)] transition hover:bg-[#17212a] disabled:cursor-default disabled:opacity-45"
                onClick={(event) => {
                  event.stopPropagation()
                  switchImageRevision('previous')
                }}
                disabled={
                  !activeRevisionState?.canUndo || Boolean(revisionBusyDirection)
                }
                title="Previous image revision"
                aria-label="Previous image revision"
              >
                {revisionBusyDirection === 'previous' ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Undo2 className="size-4" />
                )}
              </button>
              <button
                type="button"
                className="inline-flex size-9 items-center justify-center rounded-md border border-white/18 bg-[#11171d]/88 text-[#d7e1e9] shadow-[0_8px_22px_rgba(0,0,0,0.26)] transition hover:bg-[#17212a] disabled:cursor-default disabled:opacity-45"
                onClick={(event) => {
                  event.stopPropagation()
                  switchImageRevision('next')
                }}
                disabled={
                  !activeRevisionState?.canRedo || Boolean(revisionBusyDirection)
                }
                title="Next image revision"
                aria-label="Next image revision"
              >
                {revisionBusyDirection === 'next' ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Redo2 className="size-4" />
                )}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

    </div>
  )
}

function getArtifactPreviewCardKey(
  item: ArtifactPreviewItem,
  fileAvailable: boolean,
) {
  const availability = fileAvailable ? 'available' : 'deleted'
  return `${item.label}:${item.relativePath}:${availability}`
}

function ArtifactInlinePreviews({
  appearance,
  items,
  onOpenPath,
  onSubmitImageRefinement,
  workspaceRoot,
  workspaceFilePaths,
  workspaceFileVersions,
}: {
  appearance: RunEventStreamAppearance
  items: ArtifactPreviewItem[]
  onOpenPath?: (path: string) => void
  onSubmitImageRefinement?: ArtifactImageRefinementHandler
  workspaceRoot?: string | null
  workspaceFilePaths: Set<string> | null
  workspaceFileVersions: Map<string, string> | null
}) {
  const isFileAvailable = (relativePath: string) =>
    workspaceFilePaths === null || workspaceFilePaths.has(relativePath)
  const getFileVersion = (relativePath: string) =>
    workspaceFileVersions?.get(relativePath) ?? null

  if (items.length === 1) {
    const fileAvailable = isFileAvailable(items[0].relativePath)
    const fileVersion = getFileVersion(items[0].relativePath)
    return (
      <GeneratedFilePreviewCard
        appearance={appearance}
        key={getArtifactPreviewCardKey(items[0], fileAvailable)}
        item={items[0]}
        onOpenPath={onOpenPath}
        onSubmitImageRefinement={onSubmitImageRefinement}
        workspaceRoot={workspaceRoot}
        fileAvailable={fileAvailable}
        fileVersion={fileVersion}
      />
    )
  }

  return (
    <div className="my-3 space-y-2.5">
      {items.map((item) => {
        const fileAvailable = isFileAvailable(item.relativePath)
        const fileVersion = getFileVersion(item.relativePath)
        return (
          <GeneratedFilePreviewCard
            appearance={appearance}
            key={getArtifactPreviewCardKey(item, fileAvailable)}
            item={item}
            onOpenPath={onOpenPath}
            onSubmitImageRefinement={onSubmitImageRefinement}
            workspaceRoot={workspaceRoot}
            fileAvailable={fileAvailable}
            fileVersion={fileVersion}
          />
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  RunEventStream — the main exported component                       */
/* ------------------------------------------------------------------ */

export function RunEventStream({
  appearance,
  items,
  status,
  workspaceRoot,
  workspaceFiles,
  toolGroups = [],
  showResponseActions = true,
  highlightResultOutput = true,
  onOpenPath,
  onSubmitImageRefinement,
}: {
  appearance: RunEventStreamAppearance
  items: ProcessedItem[]
  status: 'running' | 'completed' | 'failed'
  workspaceRoot?: string | null
  workspaceFiles?: WorkspaceEntry[] | null
  toolGroups?: ToolCatalogGroup[]
  showResponseActions?: boolean
  highlightResultOutput?: boolean
  onOpenPath?: (path: string) => void
  onSubmitImageRefinement?: ArtifactImageRefinementHandler
}) {
  const segments = segmentItems(items)
  const completedTurnCollapse = getCompletedTurnCollapse(segments, status)
  const completionOutlinedCallIds = getCompletionOutlinedCallIds(items)
  const workspaceFilePaths = useMemo(
    () => buildWorkspaceFilePathSet(workspaceFiles),
    [workspaceFiles],
  )
  const workspaceFileVersions = useMemo(
    () => buildWorkspaceFileVersionMap(workspaceFiles),
    [workspaceFiles],
  )
  const generatedFilePreviewItems = collectGeneratedFilePreviewItems(
    items,
    workspaceFilePaths,
    workspaceRoot,
  )
  const artifactRelativePaths = generatedFilePreviewItems.map(
    (item) => item.relativePath,
  )
  const shouldShowGeneratedFilePreviews = generatedFilePreviewItems.length > 0
  const hasContent = segments.length > 0
  const [completedWorkExpanded, setCompletedWorkExpanded] = useState(false)
  const assistantMessages = useMemo(
    () =>
      items
        .filter((item): item is Extract<ProcessedItem, { kind: 'assistant-message' }> =>
          item.kind === 'assistant-message',
        )
        .map((item) => ({
          message: item.message,
          running: item.running,
        })),
    [items],
  )
  const clipboardText = useMemo(
    () => buildClipboardTextFromAssistantMessages(assistantMessages),
    [assistantMessages],
  )
  const canCopyAssistantMessage =
    showResponseActions && status !== 'running' && Boolean(clipboardText.trim())
  const showTrailingPending =
    status === 'running' && hasContent && !hasTrailingRunningContent(segments)
  const trailingSegment = segments.at(-1)

  if (status === 'running' && !hasContent) {
    return <PendingReasoningRailRow />
  }

  const renderSegment = (
    segment: StreamSegment,
    index: number,
    messageChunkVisibility: 'all' | 'result-output' | 'work' = 'all',
  ) => {
    if (segment.type === 'trace') {
      return (
        <TraceRail
          key={index}
          completionOutlinedCallIds={completionOutlinedCallIds}
          segment={segment}
          toolGroups={toolGroups}
          workspaceRoot={workspaceRoot}
          showPending={showTrailingPending && index === segments.length - 1}
        />
      )
    }

    const { item } = segment

    if (item.kind === 'assistant-message') {
      const normalizedMessage = normalizeAssistantMarkdown(item.message)
      const messageChunks = splitResultOutputChunks(normalizedMessage)
        .map((chunk, originalChunkIndex) => ({ chunk, originalChunkIndex }))
        .filter(({ chunk }) => {
          if (messageChunkVisibility === 'result-output') {
            return chunk.kind === 'result_output'
          }
          if (messageChunkVisibility === 'work') {
            return chunk.kind !== 'result_output'
          }
          return true
        })

      if (messageChunks.length === 0) {
        return null
      }

      return (
        <div
          key={index}
          data-chat-event-call-id={item.callId}
          className="space-y-2 text-[16px] leading-7 text-[color:var(--talk-foreground-text,#d0d8e0)]"
        >
          {messageChunks.map(({ chunk, originalChunkIndex }) => {
            return (
              <div
                key={originalChunkIndex}
                className={`agent-markdown ${
                  highlightResultOutput && chunk.kind === 'result_output' && item.highlightResultOutput !== false
                    ? 'agent-result-output'
                    : ''
                }`}
              >
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    a: ({ href, node, children, ...props }) => {
                      const explicitHref = getMarkdownAnchorHref(href, node)
                      const childrenText = getReactNodeText(children)
                      const normalizedHref =
                        explicitHref || inferWorkspaceHrefFromText(childrenText)
                      const openTarget =
                        normalizedHref.length > 0
                          ? resolveAssistantWorkspaceHref(
                              normalizedHref,
                              childrenText,
                              artifactRelativePaths,
                              workspaceRoot,
                            )
                          : null

                      if (openTarget !== null && onOpenPath) {
                        return (
                          <button
                            type="button"
                            className="workspace-link-button"
                            onClick={() => onOpenPath(openTarget)}
                          >
                            {children}
                          </button>
                        )
                      }

                      return (
                        <a
                          {...props}
                          href={normalizedHref || undefined}
                          onClick={(event) => {
                            if (!normalizedHref) {
                              event.preventDefault()
                              return
                            }

                            if (isExternalHref(normalizedHref)) {
                              event.preventDefault()
                              void window.marble.openExternalUrl(normalizedHref)
                              return
                            }

                            // Keep assistant links from navigating the SPA away from the workspace.
                            event.preventDefault()
                          }}
                        >
                          {children}
                        </a>
                      )
                    },
                  }}
                >
                  {chunk.text}
                </ReactMarkdown>
              </div>
            )
          })}
        </div>
      )
    }

    if (item.kind === 'workspace-diff') {
      return <WorkspaceDiffCard key={index} item={item} />
    }

    if (item.kind === 'session-error') {
      if (isUserStoppedCodexRunMessage(item.message)) {
        return (
          <div
            key={index}
            className="flex items-center gap-3 rounded-xl border border-[color:var(--talk-foreground-inner-border,rgba(255,255,255,0.08))] bg-[color:var(--talk-foreground-inner-background,rgba(255,255,255,0.035))] px-4 py-3 text-[13px] text-[color:var(--talk-foreground-text-muted,#c8d1d9)]"
          >
            <Info className="size-4 shrink-0 text-[color:var(--talk-foreground-text-subtle,#8d98a3)]" />
            <span className="min-w-0 flex-1">This task was interrupted.</span>
          </div>
        )
      }

      return (
        <div
          key={index}
          className="flex items-center gap-1.5 py-1 text-[13px] text-red-400"
        >
          <TriangleAlert className="size-3.5" />
          {item.message}
        </div>
      )
    }

    return null
  }

  const renderedSegments = completedTurnCollapse ? (
    <>
      {segments
        .slice(0, completedTurnCollapse.firstCollapsedSegmentIndex)
        .map((segment, index) => renderSegment(segment, index))}
      <CompletedWorkDisclosure
        expanded={completedWorkExpanded}
        onToggle={() => setCompletedWorkExpanded((current) => !current)}
      />
      <CompletedWorkCurtain expanded={completedWorkExpanded}>
        {segments
          .slice(
            completedTurnCollapse.firstCollapsedSegmentIndex,
            completedTurnCollapse.finalVisibleSegmentIndex +
              (completedTurnCollapse.finalVisibleContent === 'result-output'
                ? 1
                : 0),
          )
          .map((segment, collapsedIndex) => {
            const index =
              completedTurnCollapse.firstCollapsedSegmentIndex + collapsedIndex
            const messageChunkVisibility =
              index === completedTurnCollapse.finalVisibleSegmentIndex
                ? 'work'
                : 'all'
            return renderSegment(segment, index, messageChunkVisibility)
          })}
      </CompletedWorkCurtain>
      {renderSegment(
        segments[completedTurnCollapse.finalVisibleSegmentIndex],
        completedTurnCollapse.finalVisibleSegmentIndex,
        completedTurnCollapse.finalVisibleContent === 'result-output'
          ? 'result-output'
          : 'all',
      )}
      {segments
        .slice(completedTurnCollapse.finalVisibleSegmentIndex + 1)
        .map((segment, trailingIndex) => {
          const index =
            completedTurnCollapse.finalVisibleSegmentIndex + trailingIndex + 1
          return renderSegment(segment, index)
        })}
    </>
  ) : (
    segments.map((segment, index) => renderSegment(segment, index))
  )

  return (
    <div className="group/assistant-response space-y-1">
      {renderedSegments}

      {canCopyAssistantMessage ? (
        <div className="pointer-events-none flex pt-1 opacity-0 transition-opacity group-hover/assistant-response:pointer-events-auto group-hover/assistant-response:opacity-100 group-focus-within/assistant-response:pointer-events-auto group-focus-within/assistant-response:opacity-100">
          <MessageCopyButton text={clipboardText} />
        </div>
      ) : null}

      {showTrailingPending && trailingSegment?.type !== 'trace' ? (
        <PendingReasoningRailRow />
      ) : null}

      {shouldShowGeneratedFilePreviews ? (
        <ArtifactInlinePreviews
          appearance={appearance}
          items={generatedFilePreviewItems}
          onOpenPath={onOpenPath}
          onSubmitImageRefinement={onSubmitImageRefinement}
          workspaceRoot={workspaceRoot}
          workspaceFilePaths={workspaceFilePaths}
          workspaceFileVersions={workspaceFileVersions}
        />
      ) : null}
    </div>
  )
}

function hasTrailingRunningContent(segments: StreamSegment[]) {
  if (segments.length === 0) return false
  const last = segments[segments.length - 1]
  if (last.type === 'trace') return last.running
  return last.item.kind === 'assistant-message' && last.item.running
}
