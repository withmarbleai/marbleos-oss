import {
  Bookmark,
} from 'lucide-react'
import { useState } from 'react'

function appAsset(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
}

import { WorkflowIdeaCanvas, type WorkflowIdeaCanvasProps } from './apps-panel'
import { FilePreviewPanel } from './file-preview-panel'
import { BrowsePanel, type BrowsePanelProps } from './browse-panel'
import { type FilesPanelProps } from './files-panel'
import {
  ScheduledTasksPanel,
  type ScheduledTasksPanelProps,
} from './scheduled-tasks-panel'

export type RightPanelMode = 'apps' | 'scheduled'

export type HomeTab = 'home' | 'browse' | 'saved'

/* ------------------------------------------------------------------ */
/*  RightPanel                                                         */
/* ------------------------------------------------------------------ */

type RightPanelProps = {
  mode: RightPanelMode
  homeTab: HomeTab
  onModeChange: (mode: RightPanelMode) => void
  appsPanelProps: WorkflowIdeaCanvasProps
  browsePanelProps: BrowsePanelProps
  filesPanelProps: FilesPanelProps
  scheduledTasksPanelProps: ScheduledTasksPanelProps
  workspaceFiles: WorkspaceEntry[]
}

export function RightPanel({
  mode,
  homeTab,
  onModeChange,
  appsPanelProps,
  browsePanelProps,
  filesPanelProps,
  scheduledTasksPanelProps,
  workspaceFiles,
}: RightPanelProps) {
  const [workflowSuggestionSignals, setWorkflowSuggestionSignals] = useState<{
    appIds: string[]
    filePaths: string[]
    selectedFilePaths: string[]
  }>({
    appIds: [],
    filePaths: [],
    selectedFilePaths: [],
  })
  const isPreviewingFile = !!filesPanelProps.selectedPath
  const isPreviewFullscreen = isPreviewingFile && filesPanelProps.viewerIsExpanded
  const canvasVisible = mode === 'apps' && homeTab === 'home' && !isPreviewingFile

  const canvasFiles = canvasVisible
    ? {
        files: workspaceFiles,
        onSelectFile: filesPanelProps.onSelectPath,
        onDoubleClickFile: filesPanelProps.onDoubleClickFile,
        onMergeFiles: filesPanelProps.onMergeFiles,
        onDropExternalFiles: filesPanelProps.onDropExternalFiles,
        onImportFiles: filesPanelProps.onImportFiles,
        onDeleteFile: filesPanelProps.onDeleteFile,
        fileImportBusy: filesPanelProps.fileImportBusy,
        currentFolderPath: filesPanelProps.currentFolderPath,
        onCurrentFolderPathChange: filesPanelProps.onCurrentFolderPathChange,
        selectedPath: filesPanelProps.selectedPath,
        secondarySelectedPath: filesPanelProps.selectedSecondaryPath,
        suggestedFilePaths: workflowSuggestionSignals.filePaths,
        dimmedFilePaths: workflowSuggestionSignals.selectedFilePaths,
      }
    : undefined

  const mainWorkspaceSection = (
    <section
      className={
        isPreviewingFile
          ? 'hidden'
          : 'flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-[rgba(34,39,46,0.9)] backdrop-blur-md'
      }
      aria-hidden={isPreviewingFile ? true : undefined}
    >
      {homeTab === 'home' ? null : (
        <div className="flex shrink-0 items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2">
            <img
              src={appAsset(
                homeTab === 'browse'
                  ? 'icons/nav-discover.svg'
                  : 'icons/nav-saved.svg',
              )}
              alt=""
              aria-hidden="true"
              className="size-3.5 object-contain"
            />
            <h2 className="text-sm font-medium text-[#d0d6dd]">
              {homeTab === 'browse' ? 'Browse' : 'Saved Workflows'}
            </h2>
          </div>
        </div>
      )}

      <div className={homeTab === 'home' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
        <WorkflowIdeaCanvas
          key={appsPanelProps.workspaceRoot ?? 'no-workspace'}
          {...appsPanelProps}
          workspaceFiles={workspaceFiles}
          canvasVisible={canvasVisible}
          onSuggestionSignalsChange={setWorkflowSuggestionSignals}
          canvasFiles={canvasFiles}
        />
      </div>
      {homeTab === 'browse' ? <BrowsePanel {...browsePanelProps} /> : null}
      {homeTab === 'saved' ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ScheduledTasksPanel {...scheduledTasksPanelProps} />
        </div>
      ) : null}
    </section>
  )

  if (isPreviewingFile) {
    return (
      <aside className={`flex min-h-0 flex-col overflow-hidden ${isPreviewFullscreen ? '' : 'gap-3'}`}>
        {mainWorkspaceSection}
        <section
          className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
            isPreviewFullscreen
              ? ''
              : 'rounded-2xl bg-[rgba(34,39,46,0.9)] p-1.5 backdrop-blur-md'
          }`}
        >
          <FilePreviewPanel
            key={`${filesPanelProps.selectedPath ?? 'empty'}::${filesPanelProps.selectedSecondaryPath ?? 'none'}`}
            workspaceFiles={workspaceFiles}
            selectedPath={filesPanelProps.selectedPath}
            selectedSecondaryPath={filesPanelProps.selectedSecondaryPath}
            selectedFile={filesPanelProps.selectedFile}
            selectedSecondaryFile={filesPanelProps.selectedSecondaryFile}
            fileError={filesPanelProps.fileError}
            secondaryFileError={filesPanelProps.secondaryFileError}
            viewerRef={filesPanelProps.viewerRef}
            viewerIsExpanded={filesPanelProps.viewerIsExpanded}
            showExpandToggle
            isSelectedSpreadsheet={filesPanelProps.isSelectedSpreadsheet}
            isSelectedDelimitedSpreadsheet={filesPanelProps.isSelectedDelimitedSpreadsheet}
            isSelectedMarkdown={filesPanelProps.isSelectedMarkdown}
            isSelectedSvg={filesPanelProps.isSelectedSvg}
            isSelectedHtml={filesPanelProps.isSelectedHtml}
            isSelectedPdf={filesPanelProps.isSelectedPdf}
            isSelectedImage={filesPanelProps.isSelectedImage}
            isSelectedSecondarySpreadsheet={filesPanelProps.isSelectedSecondarySpreadsheet}
            isSelectedSecondaryDelimitedSpreadsheet={filesPanelProps.isSelectedSecondaryDelimitedSpreadsheet}
            isSelectedSecondaryMarkdown={filesPanelProps.isSelectedSecondaryMarkdown}
            isSelectedSecondarySvg={filesPanelProps.isSelectedSecondarySvg}
            isSelectedSecondaryHtml={filesPanelProps.isSelectedSecondaryHtml}
            isSelectedSecondaryPdf={filesPanelProps.isSelectedSecondaryPdf}
            isSelectedSecondaryImage={filesPanelProps.isSelectedSecondaryImage}
            fileSuggestions={filesPanelProps.fileSuggestions}
            fileSuggestionsLoading={filesPanelProps.fileSuggestionsLoading}
            fileSuggestionsError={filesPanelProps.fileSuggestionsError}
            fileConversation={filesPanelProps.fileConversation}
            onSelectPath={filesPanelProps.onSelectPath}
            onRequestEscape={filesPanelProps.onRequestEscapePreview}
            onToggleViewerExpanded={filesPanelProps.onToggleViewerExpanded}
            onSpreadsheetSelectionChange={filesPanelProps.onSpreadsheetSelectionChange}
            onSubmitFileAction={filesPanelProps.onSubmitFileAction}
            onResetFileConversation={filesPanelProps.onResetFileConversation}
            onClose={filesPanelProps.onClearSelection}
          />
        </section>
      </aside>
    )
  }

  // Full-screen saved tasks.
  if (mode === 'scheduled') {
    return (
      <aside className="min-h-0 overflow-hidden">
        <section className="flex h-full flex-col overflow-hidden rounded-2xl bg-[rgba(34,39,46,0.9)] backdrop-blur-md">
          <div className="flex shrink-0 items-center justify-between px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Bookmark className="size-3.5 text-[#7aacca]" />
              <h2 className="text-sm font-medium text-[#d0d6dd]">
                Saved Workflows
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onModeChange('apps')}
              className="rounded-full bg-white/6 px-3 py-1.5 text-[11px] text-[#8f9daa] transition hover:bg-white/10 hover:text-white"
            >
              Back
            </button>
          </div>
          <ScheduledTasksPanel {...scheduledTasksPanelProps} />
        </section>
      </aside>
    )
  }

  // ── Default: canvas ──
  return (
    <aside className="flex min-h-0 flex-col overflow-hidden">
      {mainWorkspaceSection}
    </aside>
  )
}
