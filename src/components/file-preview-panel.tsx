import {
  ArrowUp,
  Code2,
  Download,
  Eye,
  FolderOpen,
  LoaderCircle,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  MoreHorizontal,
  RotateCcw,
  X,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'

import { RunEventStream, type ProcessedItem } from './chat-event-stream'
import { type SpreadsheetSelection } from './spreadsheet-viewer'
import {
  WorkspaceFilePreviewPane,
  WorkspaceFilePreviewTitle,
} from './workspace-file-preview'
import {
  getWorkspaceFileLocationActionLabel,
  isDelimitedSpreadsheetFile,
  isHtmlFile,
  isImageFile,
  isMarkdownFile,
  isPdfPreviewContent,
  isSpreadsheetFile,
  isSvgFile,
} from './workspace-file-preview-utils'

export type FileConversationThreadViewModel = {
  id: string
  status: 'running' | 'completed' | 'failed'
  turns: Array<{
    id: string
    prompt: string
    status: 'running' | 'completed' | 'failed'
    events: ProcessedItem[]
  }>
}

export type FilePreviewPanelProps = {
  workspaceRoot?: string | null
  workspaceFiles?: WorkspaceEntry[]
  selectedPath: string | null
  selectedSecondaryPath: string | null
  selectedFile: FileContents | null
  selectedSecondaryFile: FileContents | null
  fileError: string
  secondaryFileError: string
  viewerRef: RefObject<HTMLElement | null>
  viewerIsExpanded?: boolean
  showExpandToggle?: boolean
  isSelectedSpreadsheet: boolean
  isSelectedDelimitedSpreadsheet: boolean
  isSelectedMarkdown: boolean
  isSelectedSvg: boolean
  isSelectedHtml: boolean
  isSelectedPdf: boolean
  isSelectedImage: boolean
  isSelectedSecondarySpreadsheet: boolean
  isSelectedSecondaryDelimitedSpreadsheet: boolean
  isSelectedSecondaryMarkdown: boolean
  isSelectedSecondarySvg: boolean
  isSelectedSecondaryHtml: boolean
  isSelectedSecondaryPdf: boolean
  isSelectedSecondaryImage: boolean
  fileSuggestions: FileActionSuggestion[]
  fileSuggestionsLoading: boolean
  fileSuggestionsError: string
  fileConversation: FileConversationThreadViewModel | null
  onSelectPath: (path: string) => void
  onRequestEscape?: () => void
  onToggleViewerExpanded?: () => void
  onSpreadsheetSelectionChange: (selection: SpreadsheetSelection | null) => void
  onSubmitFileAction: (prompt: string) => Promise<boolean> | boolean
  onResetFileConversation: () => void
  onClose?: () => void
}

export function StandaloneFileViewer({
  path,
  workspaceRoot,
  onSelectPath,
  onRenamePath,
  onRequestEscape,
  headerLeading,
  headerTrailing,
}: {
  path: string
  workspaceRoot?: string | null
  onSelectPath?: (path: string) => void
  onRenamePath?: (path: string, nextName: string) => Promise<string | null>
  onRequestEscape?: () => void
  headerLeading?: ReactNode
  headerTrailing?: ReactNode
}) {
  const [loaded, setLoaded] = useState<{
    path: string
    file: FileContents | null
    error: string
  } | null>(null)
  const [markdownDraft, setMarkdownDraft] = useState<{
    path: string
    text: string
    savedText: string
    truncated: boolean
  } | null>(null)
  const [markdownSaveStatus, setMarkdownSaveStatus] =
    useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [markdownSaveError, setMarkdownSaveError] = useState('')
  const [markdownViewMode, setMarkdownViewMode] = useState<'preview' | 'raw'>('preview')
  const [spreadsheetViewMode, setSpreadsheetViewMode] = useState<'preview' | 'raw'>('preview')
  const markdownDraftRef = useRef(markdownDraft)
  const markdownSaveSeqRef = useRef(0)

  useEffect(() => {
    markdownDraftRef.current = markdownDraft
  }, [markdownDraft])

  useEffect(() => {
    let cancelled = false

    window.marble
      .readFile(path)
      .then((nextFile) => {
        if (!cancelled) {
          setMarkdownViewMode('preview')
          setSpreadsheetViewMode('preview')
          setLoaded({ path, file: nextFile, error: '' })
          if (isMarkdownFile(path) && !nextFile.isBinary) {
            setMarkdownDraft({
              path,
              text: nextFile.content,
              savedText: nextFile.content,
              truncated: nextFile.truncated,
            })
            setMarkdownSaveStatus('idle')
            setMarkdownSaveError('')
          } else {
            setMarkdownDraft(null)
            setMarkdownSaveStatus('idle')
            setMarkdownSaveError('')
          }
        }
      })
      .catch((readError: unknown) => {
        if (!cancelled) {
          setLoaded({
            path,
            file: null,
            error:
              readError instanceof Error ? readError.message : 'Unable to read file.',
          })
          setMarkdownDraft(null)
          setMarkdownSaveStatus('idle')
          setMarkdownSaveError('')
        }
      })

    return () => {
      cancelled = true
    }
  }, [path])

  const saveMarkdownDraftNow = useCallback(async () => {
    const draft = markdownDraftRef.current
    if (
      !draft ||
      draft.path !== path ||
      draft.truncated ||
      draft.text === draft.savedText
    ) {
      return
    }

    const saveSeq = markdownSaveSeqRef.current + 1
    markdownSaveSeqRef.current = saveSeq
    setMarkdownSaveStatus('saving')
    setMarkdownSaveError('')

    try {
      const nextFile = await window.marble.writeTextFile(draft.path, draft.text)
      if (markdownSaveSeqRef.current !== saveSeq) {
        return
      }

      setLoaded({ path: draft.path, file: nextFile, error: '' })
      setMarkdownDraft((current) => {
        if (!current || current.path !== draft.path) {
          return current
        }

        return {
          ...current,
          savedText: draft.text,
          truncated: nextFile.truncated,
        }
      })
      setMarkdownSaveStatus('saved')
    } catch (saveError) {
      if (markdownSaveSeqRef.current !== saveSeq) {
        return
      }

      setMarkdownSaveStatus('error')
      setMarkdownSaveError(
        saveError instanceof Error ? saveError.message : 'Unable to save file.',
      )
    }
  }, [path])

  useEffect(() => {
    if (
      !markdownDraft ||
      markdownDraft.path !== path ||
      markdownDraft.truncated ||
      markdownDraft.text === markdownDraft.savedText
    ) {
      return
    }

    const timerId = window.setTimeout(() => {
      void saveMarkdownDraftNow()
    }, 700)

    return () => window.clearTimeout(timerId)
  }, [markdownDraft, path, saveMarkdownDraftNow])

  const current = loaded && loaded.path === path ? loaded : null
  const file = current?.file ?? null
  const fileError = current?.error ?? ''
  const editableMarkdownDraft =
    markdownDraft?.path === path && !markdownDraft.truncated ? markdownDraft : null

  return (
    <div className="flex h-full min-h-0 flex-col">
      <WorkspaceFilePreviewPane
        workspaceRoot={workspaceRoot}
        path={path}
        file={file}
        error={fileError}
        loading={!current}
        isSpreadsheet={isSpreadsheetFile(path)}
        isDelimitedSpreadsheet={isDelimitedSpreadsheetFile(path)}
        isMarkdown={isMarkdownFile(path)}
        isSvg={isSvgFile(path)}
        isHtml={isHtmlFile(path)}
        isPdf={isPdfPreviewContent(path, file)}
        isImage={isImageFile(path)}
        markdownViewMode={markdownViewMode}
        spreadsheetViewMode={spreadsheetViewMode}
        onSetMarkdownViewMode={setMarkdownViewMode}
        onSetSpreadsheetViewMode={setSpreadsheetViewMode}
        onSelectPath={(nextPath) => onSelectPath?.(nextPath)}
        onRenamePath={onRenamePath}
        onSpreadsheetSelectionChange={() => {}}
        onRequestEscape={onRequestEscape}
        showHeader
        headerLeading={headerLeading}
        headerTrailing={headerTrailing}
        markdownRawEditable={Boolean(editableMarkdownDraft)}
        markdownDraftContent={editableMarkdownDraft?.text}
        markdownSaveStatus={markdownSaveStatus}
        markdownSaveError={markdownSaveError}
        onMarkdownDraftChange={(content) => {
          setMarkdownDraft((currentDraft) => {
            if (!currentDraft || currentDraft.path !== path) {
              return currentDraft
            }

            return { ...currentDraft, text: content }
          })
          setMarkdownSaveStatus('idle')
          setMarkdownSaveError('')
        }}
        onSaveMarkdownDraftNow={() => void saveMarkdownDraftNow()}
      />
    </div>
  )
}

export function FilePreviewPanel({
  workspaceRoot,
  workspaceFiles,
  selectedPath,
  selectedSecondaryPath,
  selectedFile,
  selectedSecondaryFile,
  fileError,
  secondaryFileError,
  viewerRef,
  viewerIsExpanded = false,
  showExpandToggle = false,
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
  fileSuggestions,
  fileSuggestionsError,
  fileConversation,
  onSelectPath,
  onRequestEscape,
  onToggleViewerExpanded,
  onSpreadsheetSelectionChange,
  onSubmitFileAction,
  onResetFileConversation,
  onClose,
}: FilePreviewPanelProps) {
  const [markdownViewMode, setMarkdownViewMode] = useState<'preview' | 'raw'>('preview')
  const [spreadsheetViewMode, setSpreadsheetViewMode] = useState<'preview' | 'raw'>('preview')
  const [secondaryMarkdownViewMode, setSecondaryMarkdownViewMode] = useState<'preview' | 'raw'>('preview')
  const [secondarySpreadsheetViewMode, setSecondarySpreadsheetViewMode] = useState<'preview' | 'raw'>('preview')
  const [fileActionExpanded, setFileActionExpanded] = useState(false)
  const [fileActionDraft, setFileActionDraft] = useState('')
  const [fileActionSubmitting, setFileActionSubmitting] = useState(false)
  const fileActionInputRef = useRef<HTMLInputElement | null>(null)

  const isSplitView = !!selectedSecondaryPath
  const showConversationPanel = !!selectedPath
  const showPrimaryMarkdownToggle =
    isSelectedMarkdown && !!selectedFile && !selectedFile.isBinary
  const showPrimarySpreadsheetToggle =
    isSelectedDelimitedSpreadsheet && !!selectedFile && !selectedFile.isBinary

  useEffect(() => {
    if (!fileActionExpanded) {
      return
    }

    const frameId = window.requestAnimationFrame(() => {
      fileActionInputRef.current?.focus()
      fileActionInputRef.current?.select()
    })

    return () => window.cancelAnimationFrame(frameId)
  }, [fileActionExpanded])

  async function submitFileAction() {
    const trimmed = fileActionDraft.trim()
    if (!trimmed || fileActionSubmitting) {
      return
    }

    setFileActionSubmitting(true)
    try {
      const submitted = await onSubmitFileAction(trimmed)
      if (submitted === false) {
        return
      }

      setFileActionDraft('')
      setFileActionExpanded(true)
    } finally {
      setFileActionSubmitting(false)
    }
  }

  function primeFileAction(prompt: string) {
    setFileActionDraft(prompt)
    setFileActionExpanded(true)
  }

  const singleSelectionChange = isSplitView
    ? () => {}
    : onSpreadsheetSelectionChange

  return (
    <section
      ref={viewerRef}
      className={`flex min-h-0 flex-1 flex-col overflow-hidden bg-[rgba(18,22,28,0.45)] ${
        viewerIsExpanded ? 'rounded-none' : 'rounded-xl'
      }`}
    >
      <div className="flex shrink-0 items-center justify-between border-b border-white/5 px-3 py-2">
        <div className="flex min-w-0 items-center gap-3">
          {!isSplitView && (showPrimaryMarkdownToggle || showPrimarySpreadsheetToggle) ? (
            <div className="flex shrink-0 items-center rounded-[14px] bg-[rgba(11,14,18,0.65)] p-0.5 ring-1 ring-white/6">
              <button
                type="button"
                onClick={() => {
                  if (showPrimaryMarkdownToggle) {
                    setMarkdownViewMode('preview')
                    return
                  }

                  setSpreadsheetViewMode('preview')
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-[11px] transition ${
                  (showPrimaryMarkdownToggle && markdownViewMode === 'preview') ||
                  (showPrimarySpreadsheetToggle && spreadsheetViewMode === 'preview')
                    ? 'bg-[rgba(255,255,255,0.12)] text-[#eef3f7]'
                    : 'text-[#7f8a98] hover:text-[#d0d6dd]'
                }`}
                title={showPrimaryMarkdownToggle ? 'Preview markdown' : 'Preview spreadsheet'}
                aria-label={showPrimaryMarkdownToggle ? 'Preview markdown' : 'Preview spreadsheet'}
              >
                <Eye className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (showPrimaryMarkdownToggle) {
                    setMarkdownViewMode('raw')
                    return
                  }

                  setSpreadsheetViewMode('raw')
                  onSpreadsheetSelectionChange(null)
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-[11px] transition ${
                  (showPrimaryMarkdownToggle && markdownViewMode === 'raw') ||
                  (showPrimarySpreadsheetToggle && spreadsheetViewMode === 'raw')
                    ? 'bg-[rgba(255,255,255,0.12)] text-[#eef3f7]'
                    : 'text-[#7f8a98] hover:text-[#d0d6dd]'
                }`}
                title={showPrimaryMarkdownToggle ? 'Show raw markdown' : 'Show raw CSV'}
                aria-label={showPrimaryMarkdownToggle ? 'Show raw markdown' : 'Show raw CSV'}
              >
                <Code2 className="size-4" />
              </button>
            </div>
          ) : null}
          {!isSplitView ? (
            <WorkspaceFilePreviewTitle path={selectedPath} />
          ) : null}
        </div>
        <div className="ml-3 flex items-center gap-2">
          <PreviewFileOptionsMenu path={selectedPath} />
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1 text-[#788390] transition hover:bg-white/10 hover:text-white"
              title="Close preview"
              aria-label="Close preview"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
          {showExpandToggle && onToggleViewerExpanded ? (
            <button
              type="button"
              onClick={onToggleViewerExpanded}
              className="rounded-md p-1 text-[#788390] transition hover:bg-white/10 hover:text-white"
              title={viewerIsExpanded ? 'Collapse viewer' : 'Expand viewer'}
              aria-label={viewerIsExpanded ? 'Collapse viewer' : 'Expand viewer'}
            >
              {viewerIsExpanded ? (
                <Minimize2 className="size-3.5" />
              ) : (
                <Maximize2 className="size-3.5" />
              )}
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {isSplitView ? (
          <div className="grid min-h-0 flex-1 gap-px bg-white/5 md:grid-cols-2">
            <WorkspaceFilePreviewPane
              workspaceRoot={workspaceRoot}
              path={selectedPath}
              file={selectedFile}
              error={fileError}
              isSpreadsheet={isSelectedSpreadsheet}
              isDelimitedSpreadsheet={isSelectedDelimitedSpreadsheet}
              isMarkdown={isSelectedMarkdown}
              isSvg={isSelectedSvg}
              isHtml={isSelectedHtml}
              isPdf={isSelectedPdf}
              isImage={isSelectedImage}
              markdownViewMode={markdownViewMode}
              spreadsheetViewMode={spreadsheetViewMode}
              onSetMarkdownViewMode={setMarkdownViewMode}
              onSetSpreadsheetViewMode={setSpreadsheetViewMode}
              onSelectPath={onSelectPath}
              onSpreadsheetSelectionChange={() => {}}
              onRequestEscape={onRequestEscape}
              showHeader
            />
            <WorkspaceFilePreviewPane
              workspaceRoot={workspaceRoot}
              path={selectedSecondaryPath}
              file={selectedSecondaryFile}
              error={secondaryFileError}
              isSpreadsheet={isSelectedSecondarySpreadsheet}
              isDelimitedSpreadsheet={isSelectedSecondaryDelimitedSpreadsheet}
              isMarkdown={isSelectedSecondaryMarkdown}
              isSvg={isSelectedSecondarySvg}
              isHtml={isSelectedSecondaryHtml}
              isPdf={isSelectedSecondaryPdf}
              isImage={isSelectedSecondaryImage}
              markdownViewMode={secondaryMarkdownViewMode}
              spreadsheetViewMode={secondarySpreadsheetViewMode}
              onSetMarkdownViewMode={setSecondaryMarkdownViewMode}
              onSetSpreadsheetViewMode={setSecondarySpreadsheetViewMode}
              onSelectPath={onSelectPath}
              onSpreadsheetSelectionChange={() => {}}
              onRequestEscape={onRequestEscape}
              showHeader
            />
          </div>
        ) : (
          <WorkspaceFilePreviewPane
            workspaceRoot={workspaceRoot}
            path={selectedPath}
            file={selectedFile}
            error={fileError}
            isSpreadsheet={isSelectedSpreadsheet}
            isDelimitedSpreadsheet={isSelectedDelimitedSpreadsheet}
            isMarkdown={isSelectedMarkdown}
            isSvg={isSelectedSvg}
            isHtml={isSelectedHtml}
            isPdf={isSelectedPdf}
            isImage={isSelectedImage}
            markdownViewMode={markdownViewMode}
            spreadsheetViewMode={spreadsheetViewMode}
            onSetMarkdownViewMode={setMarkdownViewMode}
            onSetSpreadsheetViewMode={setSpreadsheetViewMode}
            onSelectPath={onSelectPath}
            onSpreadsheetSelectionChange={singleSelectionChange}
            onRequestEscape={onRequestEscape}
            showHeader={false}
          />
        )}

        {showConversationPanel ? (
          <div className="shrink-0 border-t border-white/5 px-3 py-3">
            <div className="flex flex-wrap items-center gap-2">
              {fileSuggestions.length > 0
                ? fileSuggestions.slice(0, 2).map((suggestion) => (
                    <button
                      key={`${selectedPath ?? 'none'}::${selectedSecondaryPath ?? 'none'}:${suggestion.label}`}
                      type="button"
                      onClick={() => primeFileAction(suggestion.prompt)}
                      className="shrink-0 rounded-lg border border-white/8 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-[#d0d6dd] transition hover:border-[#7aacca]/40 hover:bg-white/8"
                    >
                      {suggestion.label}
                    </button>
                  ))
                : !fileSuggestionsError
                  ? Array.from({ length: 2 }, (_, i) => (
                      <span
                        key={`skeleton-${i}`}
                        className="inline-block h-[30px] w-[140px] shrink-0 rounded-lg border border-white/6 bg-white/4 animate-[skeleton-breathe_1.8s_ease-in-out_infinite]"
                      />
                    ))
                  : null}

              <form
                className={`flex min-w-[220px] flex-1 items-center rounded-full transition-all duration-200 ${
                  fileActionExpanded || fileConversation
                    ? 'gap-2 border border-white/10 bg-[rgba(18,22,28,0.65)] px-3 py-2'
                    : 'w-fit border border-white/6 bg-[rgba(18,22,28,0.45)] px-0 py-0 hover:border-white/12 hover:bg-[rgba(18,22,28,0.65)]'
                }`}
                onSubmit={(event) => {
                  event.preventDefault()
                  void submitFileAction()
                }}
              >
                {fileActionExpanded || fileConversation ? (
                  <>
                    <input
                      ref={fileActionInputRef}
                      value={fileActionDraft}
                      onChange={(event) => setFileActionDraft(event.target.value)}
                      placeholder={
                        fileConversation
                          ? isSplitView
                            ? 'Follow up on these files...'
                            : 'Follow up on this file...'
                          : isSplitView
                            ? 'Ask these files to compare, align, or edit...'
                            : 'Ask this file to explain, edit, or create...'
                      }
                      className="min-w-0 flex-1 bg-transparent text-[12px] text-[#d0d6dd] placeholder:text-[#788390] outline-none"
                      disabled={fileActionSubmitting}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape' && !fileActionDraft.trim() && !fileConversation) {
                          event.preventDefault()
                          setFileActionExpanded(false)
                        }
                      }}
                    />
                    <button
                      type="submit"
                      disabled={!fileActionDraft.trim() || fileActionSubmitting}
                      className={`inline-flex h-6 shrink-0 items-center justify-center rounded-full bg-[#2f4554] px-2.5 text-[10px] font-medium text-[#dce9f2] transition hover:bg-[#3a5568] disabled:opacity-40 ${
                        fileActionDraft.trim() || fileActionSubmitting ? 'visible' : 'invisible'
                      }`}
                    >
                      {fileActionSubmitting ? (
                        <LoaderCircle className="size-3 animate-spin" />
                      ) : (
                        <ArrowUp className="size-3" />
                      )}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setFileActionExpanded(true)}
                    className="inline-flex h-8 items-center gap-2 px-3.5 py-1.5 text-[11px] font-medium text-[#d0d6dd]"
                  >
                    <MessageSquarePlus className="size-3.5 text-[#7aacca]" />
                    {isSplitView ? 'Ask these files' : 'Ask this file'}
                  </button>
                )}
              </form>

              {fileConversation ? (
                <button
                  type="button"
                  onClick={onResetFileConversation}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/8 bg-white/5 px-2.5 py-1.5 text-[11px] text-[#9aa7b3] transition hover:border-white/12 hover:text-[#d0d6dd]"
                >
                  <RotateCcw className="size-3" />
                  Reset
                </button>
              ) : null}
            </div>

            {fileSuggestionsError ? (
              <div className="mt-2 text-[11px] text-red-300">
                {fileSuggestionsError}
              </div>
            ) : null}

            {fileConversation ? (
              <div className="mt-3 max-h-[280px] space-y-3 overflow-y-auto pr-1">
                {fileConversation.turns.map((turn) => (
                  <div
                    key={turn.id}
                    className="rounded-xl border border-white/6 bg-[rgba(12,16,20,0.42)] p-3"
                  >
                    <p className="mb-2 text-[11px] font-medium leading-relaxed text-[#d0d6dd]">
                      {turn.prompt}
                    </p>
                    <RunEventStream
                      appearance="classic"
                      items={turn.events}
                      status={turn.status}
                      workspaceRoot={workspaceRoot}
                      workspaceFiles={workspaceFiles}
                      onOpenPath={onSelectPath}
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  )
}

function PreviewFileOptionsMenu({ path }: { path: string | null }) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const locationActionLabel = getWorkspaceFileLocationActionLabel()
  const canDownload =
    Boolean(path) && typeof window.marble?.downloadWorkspaceFile === 'function'
  const canShowInFolder =
    Boolean(path) && typeof window.marble?.showWorkspacePathInFolder === 'function'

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

  if (!path) {
    return null
  }

  function downloadFile() {
    if (!path || !canDownload) {
      return
    }

    void window.marble.downloadWorkspaceFile(path).catch((error) => {
      console.warn('Unable to download preview file.', {
        path,
        message: error instanceof Error ? error.message : String(error),
      })
    })
  }

  function showFileInFolder() {
    if (!path || !canShowInFolder) {
      return
    }

    void window.marble
      .showWorkspacePathInFolder(path)
      .catch((error) => {
        console.warn('Unable to reveal preview file in file manager.', {
          path,
          message: error instanceof Error ? error.message : String(error),
        })
      })
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={`rounded-md p-1 text-[#788390] transition hover:bg-white/10 hover:text-white ${
          open ? 'bg-white/10 text-white' : ''
        }`}
        title="File options"
        aria-label="File options"
        aria-expanded={open}
      >
        <MoreHorizontal className="size-3.5" />
      </button>

      {open ? (
        <div className="absolute right-0 top-8 z-30 min-w-44 rounded-xl border border-white/10 bg-[rgba(18,22,28,0.96)] p-1.5 shadow-[0_16px_34px_rgba(0,0,0,0.28)]">
          <button
            type="button"
            disabled={!canDownload}
            onClick={() => {
              setOpen(false)
              downloadFile()
            }}
            className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[12px] font-medium text-[#c9ccd2] transition hover:bg-white/[0.065] hover:text-[#eef3f7] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="size-3.5 shrink-0" />
            Download
          </button>
          <button
            type="button"
            disabled={!canShowInFolder}
            onClick={() => {
              setOpen(false)
              showFileInFolder()
            }}
            className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[12px] font-medium text-[#c9ccd2] transition hover:bg-white/[0.065] hover:text-[#eef3f7] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <FolderOpen className="size-3.5 shrink-0" />
            {locationActionLabel}
          </button>
        </div>
      ) : null}
    </div>
  )
}
