import { Code2, Eye, LoaderCircle, ZoomIn, ZoomOut } from 'lucide-react'
import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'

import { HtmlViewer } from './html-viewer'
import { ImageViewer } from './image-viewer'
import { MarkdownViewer } from './markdown-viewer'
import {
  SpreadsheetViewer,
  type SpreadsheetSelection,
} from './spreadsheet-viewer'
import { SvgViewer } from './svg-viewer'
import {
  getWorkspaceFileBaseName,
  getWorkspaceFileDisplayTitle,
  getWorkspaceFileExtensionLabel,
  type WorkspaceFileViewMode,
} from './workspace-file-preview-utils'

const PdfViewer = lazy(() =>
  import('./pdf-viewer').then((module) => ({ default: module.PdfViewer })),
)

export type WorkspaceFilePreviewPaneProps = {
  workspaceRoot?: string | null
  path: string | null
  file: FileContents | null
  error: string
  isSpreadsheet: boolean
  isDelimitedSpreadsheet: boolean
  isMarkdown: boolean
  isSvg: boolean
  isHtml: boolean
  isPdf: boolean
  isImage: boolean
  markdownViewMode: WorkspaceFileViewMode
  spreadsheetViewMode: WorkspaceFileViewMode
  onSetMarkdownViewMode: (mode: WorkspaceFileViewMode) => void
  onSetSpreadsheetViewMode: (mode: WorkspaceFileViewMode) => void
  onSelectPath: (path: string) => void
  onRenamePath?: (path: string, nextName: string) => Promise<string | null>
  onSpreadsheetSelectionChange: (selection: SpreadsheetSelection | null) => void
  onRequestEscape?: () => void
  showHeader: boolean
  loading?: boolean
  headerLeading?: ReactNode
  headerTrailing?: ReactNode
  markdownRawEditable?: boolean
  markdownDraftContent?: string
  markdownSaveStatus?: 'idle' | 'saving' | 'saved' | 'error'
  markdownSaveError?: string
  onMarkdownDraftChange?: (content: string) => void
  onSaveMarkdownDraftNow?: () => void
}

export function WorkspaceFilePreviewTitle({
  path,
  onRenamePath,
}: {
  path: string | null
  onRenamePath?: (path: string, nextName: string) => Promise<string | null>
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const renameCommitRef = useRef(false)
  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [renameError, setRenameError] = useState('')
  const fileName = getWorkspaceFileBaseName(path)
  const displayTitle = getWorkspaceFileDisplayTitle(path)
  const extensionLabel = getWorkspaceFileExtensionLabel(path)

  useEffect(() => {
    if (!editing) {
      return
    }

    const frameId = window.requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })

    return () => window.cancelAnimationFrame(frameId)
  }, [editing])

  useEffect(() => {
    if (editing) {
      return
    }

    setDraftName(fileName)
  }, [editing, fileName])

  function startEditing() {
    if (!path || !onRenamePath || renaming || renameCommitRef.current) {
      return
    }

    setDraftName(fileName)
    setRenameError('')
    setEditing(true)
  }

  function cancelEditing() {
    setEditing(false)
    setDraftName(fileName)
    setRenameError('')
  }

  async function commitEditing() {
    if (!path || !onRenamePath || renaming) {
      return
    }

    const trimmedName = draftName.trim()
    if (!trimmedName || trimmedName === fileName) {
      cancelEditing()
      return
    }

    renameCommitRef.current = true
    setRenaming(true)
    setRenameError('')
    try {
      const nextPath = await onRenamePath(path, trimmedName)
      if (!nextPath) {
        setRenameError('Could not rename file.')
        return
      }

      setEditing(false)
    } catch (error) {
      setRenameError(error instanceof Error ? error.message : 'Could not rename file.')
    } finally {
      renameCommitRef.current = false
      setRenaming(false)
    }
  }

  function handleInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      void commitEditing()
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      cancelEditing()
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-2" title={renameError || path || undefined}>
      {editing ? (
        <input
          ref={inputRef}
          value={draftName}
          disabled={renaming}
          onChange={(event) => {
            setDraftName(event.target.value)
            setRenameError('')
          }}
          onBlur={() => void commitEditing()}
          onKeyDown={handleInputKeyDown}
          className="min-w-0 flex-1 rounded-md border border-[#7aacca]/35 bg-[color:var(--talk-foreground-inner-background,rgba(11,14,18,0.78))] px-1.5 py-0.5 text-[13px] font-medium text-[color:var(--talk-foreground-text,#dce6ef)] outline-none transition focus:border-[#7aacca]/70"
          aria-label="Rename file"
        />
      ) : (
        <button
          type="button"
          disabled={!path || !onRenamePath}
          onClick={startEditing}
          className="flex min-w-0 items-baseline gap-1.5 rounded-md text-left text-[13px] font-medium text-[color:var(--talk-foreground-text,#c8d0d8)] transition hover:opacity-80 disabled:pointer-events-none"
        >
          <span className="min-w-0 truncate">{displayTitle}</span>
          {extensionLabel ? (
            <>
              <span
                aria-hidden="true"
                className="shrink-0 text-[color:var(--talk-foreground-text-subtle,#6f7d89)]"
              >
                &middot;
              </span>
              <span className="shrink-0 text-[11px] font-medium text-[color:var(--talk-foreground-text-subtle,#6f7d89)]">
                {extensionLabel}
              </span>
            </>
          ) : null}
        </button>
      )}
    </div>
  )
}

export function WorkspaceFilePreviewPane({
  workspaceRoot,
  path,
  file,
  error,
  isSpreadsheet,
  isDelimitedSpreadsheet,
  isMarkdown,
  isSvg,
  isHtml,
  isPdf,
  isImage,
  markdownViewMode,
  spreadsheetViewMode,
  onSetMarkdownViewMode,
  onSetSpreadsheetViewMode,
  onSelectPath,
  onRenamePath,
  onSpreadsheetSelectionChange,
  onRequestEscape,
  showHeader,
  loading = false,
  headerLeading,
  headerTrailing,
  markdownRawEditable = false,
  markdownDraftContent,
  markdownSaveStatus = 'idle',
  markdownSaveError = '',
  onMarkdownDraftChange,
  onSaveMarkdownDraftNow,
}: WorkspaceFilePreviewPaneProps) {
  const [visualPreviewZoom, setVisualPreviewZoom] = useState<{
    path: string | null
    zoomed: boolean
  }>({ path: null, zoomed: false })
  const showMarkdownToggle = isMarkdown && !!file && !file.isBinary
  const showSpreadsheetToggle = isDelimitedSpreadsheet && !!file && !file.isBinary
  const showVisualZoomToggle = (isSvg || isImage) && !!file && !error
  const visualPreviewZoomed =
    visualPreviewZoom.path === path && visualPreviewZoom.zoomed
  const usesCustomViewer =
    ((isSpreadsheet && (!isDelimitedSpreadsheet || spreadsheetViewMode === 'preview')) ||
      (isMarkdown && markdownViewMode === 'preview') ||
      (isMarkdown && markdownViewMode === 'raw' && markdownRawEditable) ||
      isSvg ||
      isHtml ||
      isPdf ||
      isImage) &&
    !!file &&
    (!file.isBinary || isPdf || isImage)
  const toggleVisualPreviewZoom = () => {
    setVisualPreviewZoom((currentZoom) => ({
      path,
      zoomed: currentZoom.path === path ? !currentZoom.zoomed : true,
    }))
  }
  const markdownContent =
    isMarkdown && typeof markdownDraftContent === 'string'
      ? markdownDraftContent
      : file?.content || ''
  const showMarkdownSaveStatus =
    showMarkdownToggle &&
    markdownRawEditable &&
    markdownSaveStatus !== 'idle'
  const hasIntegratedHeader = Boolean(headerLeading || headerTrailing)
  const viewModeControls =
    showMarkdownToggle || showSpreadsheetToggle ? (
      <div className="ml-3 flex shrink-0 items-center gap-2">
        {showMarkdownSaveStatus ? (
          <p
            className={`max-w-[180px] truncate text-[10px] font-medium ${
              markdownSaveStatus === 'error'
                ? 'text-[#ff9b9b]'
                : 'text-[#8fa1b0]'
            }`}
            title={markdownSaveStatus === 'error' ? markdownSaveError : undefined}
          >
            {markdownSaveStatus === 'saving'
              ? 'Saving...'
              : markdownSaveStatus === 'saved'
                ? 'Saved'
                : markdownSaveError || 'Could not save'}
          </p>
        ) : null}
        <div className="flex items-center rounded-[14px] bg-[color:var(--talk-active-card-background,rgba(11,14,18,0.65))] p-0.5 ring-1 ring-[color:var(--talk-foreground-inner-border,rgba(255,255,255,0.06))]">
          <button
            type="button"
            onClick={() => {
              if (showMarkdownToggle) {
                onSetMarkdownViewMode('preview')
                return
              }

              onSetSpreadsheetViewMode('preview')
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-[11px] transition ${
              (showMarkdownToggle && markdownViewMode === 'preview') ||
              (showSpreadsheetToggle && spreadsheetViewMode === 'preview')
                ? 'bg-[color:var(--talk-foreground-inner-background-hover,rgba(255,255,255,0.12))] text-[color:var(--talk-foreground-text,#eef3f7)]'
                : 'text-[color:var(--talk-foreground-text-subtle,#7f8a98)] hover:text-[color:var(--talk-foreground-text,#d0d6dd)]'
            }`}
            title={showMarkdownToggle ? 'Preview markdown' : 'Preview spreadsheet'}
            aria-label={showMarkdownToggle ? 'Preview markdown' : 'Preview spreadsheet'}
          >
            <Eye className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (showMarkdownToggle) {
                onSetMarkdownViewMode('raw')
                return
              }

              onSetSpreadsheetViewMode('raw')
              onSpreadsheetSelectionChange(null)
            }}
            className={`flex h-8 w-8 items-center justify-center rounded-[11px] transition ${
              (showMarkdownToggle && markdownViewMode === 'raw') ||
              (showSpreadsheetToggle && spreadsheetViewMode === 'raw')
                ? 'bg-[color:var(--talk-foreground-inner-background-hover,rgba(255,255,255,0.12))] text-[color:var(--talk-foreground-text,#eef3f7)]'
                : 'text-[color:var(--talk-foreground-text-subtle,#7f8a98)] hover:text-[color:var(--talk-foreground-text,#d0d6dd)]'
            }`}
            title={showMarkdownToggle ? 'Show raw markdown' : 'Show raw CSV'}
            aria-label={showMarkdownToggle ? 'Show raw markdown' : 'Show raw CSV'}
          >
            <Code2 className="size-4" />
          </button>
        </div>
      </div>
    ) : null

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {showHeader ? (
        <div
          className={`no-drag-region flex shrink-0 items-center justify-between border-b border-[color:var(--talk-foreground-inner-border,rgba(255,255,255,0.05))] ${
            hasIntegratedHeader ? 'gap-3 px-5 py-3' : 'px-3 py-2'
          }`}
        >
          {hasIntegratedHeader ? (
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {headerLeading}
              <WorkspaceFilePreviewTitle path={path} onRenamePath={onRenamePath} />
              {viewModeControls}
            </div>
          ) : (
            <WorkspaceFilePreviewTitle path={path} onRenamePath={onRenamePath} />
          )}
          {hasIntegratedHeader ? headerTrailing : viewModeControls}
        </div>
      ) : null}

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {showVisualZoomToggle ? (
          <button
            type="button"
            onClick={toggleVisualPreviewZoom}
            className={`absolute right-3 top-3 z-20 inline-flex size-8 items-center justify-center rounded-md border transition ${
              visualPreviewZoomed
                ? 'border-[#7aacca]/40 bg-[#2f4554] text-[#e5f3fb] shadow-[0_8px_24px_rgba(0,0,0,0.22)]'
                : 'border-white/10 bg-[rgba(12,16,20,0.72)] text-[#c8d0d8] shadow-[0_8px_24px_rgba(0,0,0,0.18)] hover:border-white/18 hover:bg-[rgba(24,30,37,0.88)] hover:text-white'
            }`}
            title={
              visualPreviewZoomed
                ? `Zoom out: ${getWorkspaceFileBaseName(path)}`
                : `Zoom in: ${getWorkspaceFileBaseName(path)}`
            }
            aria-label={visualPreviewZoomed ? 'Zoom out preview' : 'Zoom in preview'}
            aria-pressed={visualPreviewZoomed}
          >
            {visualPreviewZoomed ? (
              <ZoomOut className="size-4" />
            ) : (
              <ZoomIn className="size-4" />
            )}
          </button>
        ) : null}
        <div
          className={`file-preview-scroll-area h-full min-h-0 overflow-auto${usesCustomViewer ? '' : ' px-3 py-3'}`}
        >
        {loading ? (
          <div className="flex h-full min-h-[180px] items-center justify-center gap-2 text-xs text-[#788390]">
            <LoaderCircle className="size-3.5 animate-spin" />
            Opening {getWorkspaceFileBaseName(path)}...
          </div>
        ) : !path ? (
          <div className="flex h-full min-h-[180px] items-center justify-center text-center text-xs text-[#788390]">
            Click a file to open it here.
          </div>
        ) : error ? (
          <div className="rounded-lg bg-red-900/20 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        ) : isSpreadsheet &&
          file &&
          (!isDelimitedSpreadsheet || spreadsheetViewMode === 'preview') ? (
          <SpreadsheetViewer
            key={path}
            content={file.content}
            fileName={getWorkspaceFileBaseName(path)}
            encoding={file.encoding}
            onSelectionChange={onSpreadsheetSelectionChange}
          />
        ) : isMarkdown && file && markdownViewMode === 'preview' ? (
          <MarkdownViewer
            content={markdownContent}
            filePath={path}
            workspaceRoot={workspaceRoot}
            truncated={file.truncated}
            onOpenPath={onSelectPath}
            onRequestEscape={onRequestEscape}
          />
        ) : isSvg && file ? (
          <SvgViewer
            content={file.content}
            fileName={getWorkspaceFileBaseName(path)}
            zoomed={visualPreviewZoomed}
            onToggleZoom={toggleVisualPreviewZoom}
          />
        ) : isHtml && file ? (
          <HtmlViewer
            content={file.content}
            filePath={path ?? ''}
            fileName={getWorkspaceFileBaseName(path)}
            onRequestEscape={onRequestEscape}
          />
        ) : isPdf && file ? (
          <Suspense
            fallback={
              <div className="flex h-full min-h-[220px] items-center justify-center text-xs text-[#788390]">
                Loading PDF preview...
              </div>
            }
          >
            <PdfViewer
              key={path}
              content={file.content}
              encoding={file.encoding}
              fileName={getWorkspaceFileBaseName(path)}
            />
          </Suspense>
        ) : isImage && file ? (
          <ImageViewer
            content={file.content}
            encoding={file.encoding}
            fileName={getWorkspaceFileBaseName(path)}
            mimeType={file.mimeType}
            zoomed={visualPreviewZoomed}
            onToggleZoom={toggleVisualPreviewZoom}
          />
        ) : file?.isBinary ? (
          <div className="rounded-lg bg-[rgba(22,27,34,0.6)] px-3 py-2 text-xs text-[#9aa7b3]">
            Binary preview is not available for this file.
          </div>
        ) : isMarkdown && file && markdownViewMode === 'raw' && markdownRawEditable ? (
          <textarea
            value={markdownContent}
            onChange={(event) => onMarkdownDraftChange?.(event.target.value)}
            onBlur={() => onSaveMarkdownDraftNow?.()}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
                event.preventDefault()
                onSaveMarkdownDraftNow?.()
              }
            }}
            spellCheck
            className="h-full min-h-[220px] w-full resize-none border-0 bg-transparent px-3 py-3 font-mono text-[12px] leading-5 text-[color:var(--talk-foreground-text,#d9e2ea)] outline-none placeholder:text-[color:var(--talk-foreground-text-subtle,#6f7d89)]"
            aria-label="Edit raw markdown"
          />
        ) : (
          <pre className="whitespace-pre-wrap break-words font-mono text-[12px] leading-5 text-[color:var(--talk-foreground-text,#d9e2ea)]">
            {markdownContent}
          </pre>
        )}
        </div>
      </div>
    </div>
  )
}
