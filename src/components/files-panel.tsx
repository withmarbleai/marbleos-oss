import {
  ChevronRight,
  FolderOpen,
} from 'lucide-react'
import { type RefObject, useMemo, useState } from 'react'

import { WorkspaceFileIcon } from './workspace-file-icon'
import { WorkspaceFileDeleteButton } from './workspace-file-delete-button'
import { useExternalFileDrop } from './use-external-file-drop'
import { AddWorkspaceFilesButton } from './add-workspace-files-button'

import {
  FilePreviewPanel,
  type FileConversationThreadViewModel,
} from './file-preview-panel'
import { type SpreadsheetSelection } from './spreadsheet-viewer'
import {
  buildVisibleBreadcrumbs,
  getVisibleChildrenAtPath,
  type TreeNode,
} from './files-panel-tree'
import {
  MARBLE_OUTPUT_DIRECTORY,
  isDirectMarbleOutputChildPath,
  isTaskOutputNestedPath,
} from '../../shared/marble-output-paths.js'

function FileIconGrid({
  tree,
  selectedPath,
  secondarySelectedPath,
  suggestedFilePaths,
  onSelect,
  onMergeFiles,
  onDropExternalFiles,
  onImportFiles,
  onDoubleClick,
  onNavigateToFolder,
  onDeleteFile,
  browsingPath,
  importBusy,
}: {
  tree: TreeNode[]
  selectedPath: string | null
  secondarySelectedPath: string | null
  suggestedFilePaths?: string[]
  onSelect: (path: string) => void
  onMergeFiles: (sourcePath: string, targetPath: string) => void
  onDropExternalFiles: (paths: string[], targetFolderPath?: string | null) => void
  onImportFiles: (targetFolderPath?: string | null) => void
  onDoubleClick?: (path: string) => void
  onNavigateToFolder: (path: string | null) => void
  onDeleteFile: (path: string) => void
  browsingPath: string | null
  importBusy: boolean
}) {
  const { dragActive: externalDragActive, dropTargetProps } =
    useExternalFileDrop((paths) => onDropExternalFiles(paths, browsingPath))
  const items = useMemo(
    () => getVisibleChildrenAtPath(tree, browsingPath),
    [tree, browsingPath],
  )
  const suggestedFilePathSet = useMemo(
    () => new Set(suggestedFilePaths ?? []),
    [suggestedFilePaths],
  )
  const [dragOverPath, setDragOverPath] = useState<string | null>(null)

  if (items.length === 0) {
    return (
      <div
        {...dropTargetProps}
        className={`min-h-full rounded-lg px-2 py-6 transition ${
          externalDragActive
            ? 'bg-[rgba(122,172,202,0.08)] ring-1 ring-[#7aacca]/35'
            : ''
        }`}
      >
        <AddWorkspaceFilesButton
          busy={importBusy}
          onClick={() => onImportFiles(browsingPath)}
        />
      </div>
    )
  }

  return (
    <div
      {...dropTargetProps}
      className={`min-h-full rounded-lg transition ${
        externalDragActive
          ? 'bg-[rgba(122,172,202,0.08)] ring-1 ring-[#7aacca]/35'
          : ''
      }`}
    >
      <div className="flex flex-wrap gap-3">
        {items.map((node) => {
          const isDir = node.type === 'directory'
          const isPrimarySelected = selectedPath === node.path
          const isSecondarySelected = secondarySelectedPath === node.path
          const isSuggested = !isDir && suggestedFilePathSet.has(node.path)

          return (
            <div
              key={node.path}
              className="group/file-tile relative w-[100px]"
            >
              <button
                type="button"
                data-file-tree-item="true"
                draggable
                onDragStart={
                  (e) => {
                    e.dataTransfer.effectAllowed = 'copy'
                    e.dataTransfer.setData(
                      'application/x-marble-file',
                      JSON.stringify({
                        fileName: node.name,
                        relativePath: node.path,
                        type: node.type,
                      }),
                    )
                  }
                }
                onDragOver={
                  isDir
                    ? undefined
                    : (event) => {
                        if (!event.dataTransfer.types.includes('application/x-marble-file')) {
                          return
                        }

                        event.preventDefault()
                        event.dataTransfer.dropEffect = 'copy'
                        setDragOverPath(node.path)
                      }
                }
                onDragLeave={
                  isDir
                    ? undefined
                    : () => {
                        setDragOverPath((current) =>
                          current === node.path ? null : current,
                        )
                      }
                }
                onDrop={
                  isDir
                    ? undefined
                    : (event) => {
                        const fileData = event.dataTransfer.getData('application/x-marble-file')
                        setDragOverPath(null)
                        if (!fileData) {
                          return
                        }

                        try {
                          const parsed = JSON.parse(fileData) as { relativePath?: string }
                          if (typeof parsed.relativePath === 'string') {
                            onMergeFiles(parsed.relativePath, node.path)
                          }
                        } catch {
                          // Ignore malformed drag payloads.
                        }
                      }
                }
                onClick={() => {
                  if (isDir) {
                    onNavigateToFolder(node.path)
                  } else {
                    onSelect(node.path)
                  }
                }}
                onClickCapture={
                  isDir || !onDoubleClick
                    ? undefined
                    : (event) => {
                        if (event.detail === 2) {
                          onDoubleClick(node.path)
                        }
                      }
                }
                onContextMenu={(e) => {
                  e.preventDefault()
                  onDeleteFile(node.path)
                }}
                className={`flex w-full flex-col items-center gap-1.5 rounded-xl p-2 transition ${
                  isPrimarySelected && !isDir
                    ? 'bg-[#2f4554] ring-1 ring-white/15'
                    : isSecondarySelected && !isDir
                      ? 'bg-[rgba(47,69,84,0.42)] ring-1 ring-white/10'
                      : isSuggested
                        ? 'bg-[rgba(122,172,202,0.08)] ring-1 ring-[#7aacca]/22 shadow-[0_0_16px_rgba(122,172,202,0.1)] hover:bg-[rgba(122,172,202,0.12)]'
                      : dragOverPath === node.path && !isDir
                        ? 'bg-[rgba(122,172,202,0.12)] ring-1 ring-[#7aacca]/40'
                        : 'hover:bg-white/6'
                }`}
              >
                {isDir ? (
                  <div className="relative">
                    <FolderOpen className="size-9 text-[#7aacca]" strokeWidth={1.25} />
                  </div>
                ) : (
                  <div className="relative">
                    <WorkspaceFileIcon
                      path={node.path}
                      modifiedAt={node.modifiedAt}
                      className="size-9"
                    />
                  </div>
                )}
                <span className="line-clamp-2 w-full break-all text-center text-[11px] leading-tight text-[#c4d0da]">
                  {node.name}
                </span>
              </button>
              <WorkspaceFileDeleteButton
                relativePath={node.path}
                fileName={node.name}
                onDelete={onDeleteFile}
                className="right-1 top-1"
              />
            </div>
          )
        })}
        <AddWorkspaceFilesButton
          busy={importBusy}
          onClick={() => onImportFiles(browsingPath)}
        />
      </div>
    </div>
  )
}

export type FilesPanelProps = {
  workspace: WorkspaceSnapshot
  workspaceRoot: string
  tree: TreeNode[]
  selectedPath: string | null
  selectedSecondaryPath: string | null
  selectedFile: FileContents | null
  selectedSecondaryFile: FileContents | null
  fileError: string
  secondaryFileError: string
  viewerVisible: boolean
  viewerIsExpanded: boolean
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
  spreadsheetSelection: SpreadsheetSelection | null
  fileSuggestions: FileActionSuggestion[]
  fileSuggestionsLoading: boolean
  fileSuggestionsError: string
  fileConversation: FileConversationThreadViewModel | null
  suggestedFilePaths?: string[]
  viewerRef: RefObject<HTMLElement | null>
  currentFolderPath: string | null
  onSelectPath: (path: string) => void
  onRequestEscapePreview: () => void
  onMergeFiles: (sourcePath: string, targetPath: string) => void
  onDropExternalFiles: (paths: string[], targetFolderPath?: string | null) => void
  onImportFiles: (targetFolderPath?: string | null) => void
  onDeleteFile: (path: string) => void
  fileImportBusy: boolean
  onCurrentFolderPathChange: (path: string | null) => void
  onClearSelection: () => void
  onDoubleClickFile: (path: string) => void
  onToggleViewerExpanded: () => void
  onSpreadsheetSelectionChange: (selection: SpreadsheetSelection | null) => void
  onSubmitFileAction: (prompt: string) => Promise<boolean> | boolean
  onResetFileConversation: () => void
}

export function FilesPanel({
  workspace,
  workspaceRoot,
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
  fileSuggestions,
  fileSuggestionsLoading,
  fileSuggestionsError,
  fileConversation,
  suggestedFilePaths,
  viewerRef,
  currentFolderPath,
  onSelectPath,
  onRequestEscapePreview,
  onMergeFiles,
  onDropExternalFiles,
  onImportFiles,
  onDeleteFile,
  fileImportBusy,
  onCurrentFolderPathChange,
  onDoubleClickFile,
  onToggleViewerExpanded,
  onSpreadsheetSelectionChange,
  onSubmitFileAction,
  onResetFileConversation,
}: FilesPanelProps) {
  const browsingPath =
    isDirectMarbleOutputChildPath(currentFolderPath) ||
    isTaskOutputNestedPath(currentFolderPath)
    ? MARBLE_OUTPUT_DIRECTORY
    : currentFolderPath
  const {
    dragActive: emptyWorkspaceDropActive,
    dropTargetProps: emptyWorkspaceDropTargetProps,
  } = useExternalFileDrop((paths) => onDropExternalFiles(paths, browsingPath))
  const breadcrumbs = useMemo(
    () => buildVisibleBreadcrumbs('Root', browsingPath),
    [browsingPath],
  )

  return (
    <>
      {viewerIsExpanded ? null : (
        <div className="shrink-0 px-4 pb-3">
          <div className="rounded-lg bg-[rgba(22,27,34,0.6)] px-3 py-2">
            <p className="text-[10px] uppercase tracking-widest text-[#788390]">Path</p>
            <p className="mt-0.5 font-mono text-xs text-[#b0b8c2]">
              {workspaceRoot}
            </p>
          </div>
        </div>
      )}

      <div
        className={`grid min-h-0 flex-1 gap-3 p-4 ${
          viewerIsExpanded
            ? ''
            : viewerVisible
              ? 'lg:grid-rows-[minmax(0,0.9fr)_minmax(0,1.1fr)]'
              : 'grid-rows-[minmax(0,1fr)]'
        }`}
      >
        {viewerIsExpanded ? null : (
          <section className="flex min-h-0 flex-col overflow-hidden rounded-xl bg-[rgba(18,22,28,0.45)]">
            <div className="flex shrink-0 items-center justify-between border-b border-white/5 px-3 py-2">
              <div className="flex min-w-0 items-center gap-0.5">
                {breadcrumbs.map((crumb, i) => {
                  const isLast = i === breadcrumbs.length - 1
                  return (
                    <div key={crumb.path ?? '__root'} className="flex items-center gap-0.5">
                      {i > 0 ? (
                        <ChevronRight className="size-3 shrink-0 text-[#5a6575]" />
                      ) : null}
                      {isLast ? (
                        <span className="truncate text-xs font-medium text-[#d0d6dd]">
                          {crumb.label}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onCurrentFolderPathChange(crumb.path)}
                          className="truncate text-xs text-[#788390] transition hover:text-[#d0d6dd]"
                        >
                          {crumb.label}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
              <p className="shrink-0 text-[11px] text-[#788390]">
                {workspace.files.length} items
              </p>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {tree.length === 0 ? (
                <div
                  {...emptyWorkspaceDropTargetProps}
                  className={`min-h-full rounded-lg px-2 py-6 text-center text-xs text-[#788390] transition ${
                    emptyWorkspaceDropActive
                      ? 'bg-[rgba(122,172,202,0.08)] ring-1 ring-[#7aacca]/35'
                      : ''
                  }`}
                >
                  <AddWorkspaceFilesButton
                    busy={fileImportBusy}
                    onClick={() => onImportFiles(browsingPath)}
                  />
                </div>
              ) : (
                <FileIconGrid
                  tree={tree}
                  selectedPath={selectedPath}
                  secondarySelectedPath={selectedSecondaryPath}
                  suggestedFilePaths={suggestedFilePaths}
                  onSelect={onSelectPath}
                  onMergeFiles={onMergeFiles}
                  onDropExternalFiles={onDropExternalFiles}
                  onImportFiles={onImportFiles}
                  onDoubleClick={onDoubleClickFile}
                  onNavigateToFolder={onCurrentFolderPathChange}
                  onDeleteFile={onDeleteFile}
                  browsingPath={browsingPath}
                  importBusy={fileImportBusy}
                />
              )}
            </div>
          </section>
        )}

        {viewerVisible ? (
          <FilePreviewPanel
            key={`${selectedPath ?? 'empty'}::${selectedSecondaryPath ?? 'none'}`}
            workspaceRoot={workspaceRoot}
            selectedPath={selectedPath}
            selectedSecondaryPath={selectedSecondaryPath}
            selectedFile={selectedFile}
            selectedSecondaryFile={selectedSecondaryFile}
            fileError={fileError}
            secondaryFileError={secondaryFileError}
            viewerRef={viewerRef}
            viewerIsExpanded={viewerIsExpanded}
            showExpandToggle
            isSelectedSpreadsheet={isSelectedSpreadsheet}
            isSelectedDelimitedSpreadsheet={isSelectedDelimitedSpreadsheet}
            isSelectedMarkdown={isSelectedMarkdown}
            isSelectedSvg={isSelectedSvg}
            isSelectedHtml={isSelectedHtml}
            isSelectedPdf={isSelectedPdf}
            isSelectedImage={isSelectedImage}
            isSelectedSecondarySpreadsheet={isSelectedSecondarySpreadsheet}
            isSelectedSecondaryDelimitedSpreadsheet={isSelectedSecondaryDelimitedSpreadsheet}
            isSelectedSecondaryMarkdown={isSelectedSecondaryMarkdown}
            isSelectedSecondarySvg={isSelectedSecondarySvg}
            isSelectedSecondaryHtml={isSelectedSecondaryHtml}
            isSelectedSecondaryPdf={isSelectedSecondaryPdf}
            isSelectedSecondaryImage={isSelectedSecondaryImage}
            fileSuggestions={fileSuggestions}
            fileSuggestionsLoading={fileSuggestionsLoading}
            fileSuggestionsError={fileSuggestionsError}
            fileConversation={fileConversation}
            onSelectPath={onSelectPath}
            onRequestEscape={onRequestEscapePreview}
            onToggleViewerExpanded={onToggleViewerExpanded}
            onSpreadsheetSelectionChange={onSpreadsheetSelectionChange}
            onSubmitFileAction={onSubmitFileAction}
            onResetFileConversation={onResetFileConversation}
          />
        ) : null}
      </div>
    </>
  )
}
