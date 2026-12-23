import {
  ChevronDown,
  ChevronLeft,
  EllipsisVertical,
  Folder,
  GripHorizontal,
  Plus,
} from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { WorkspaceFileIcon } from '../../workspace-file-icon'
import { useExternalFileDrop } from '../../use-external-file-drop'
import { MARBLE_WORKSPACE_FILE_DRAG_MIME } from '../../../lib/talk-mode-file-attachments'
import {
  TALK_FILES_WIDGET_COLLAPSED_COUNT,
  TALK_FILES_WIDGET_EXPANDED_MAX_HEIGHT_PX,
} from './files-widget-layout'

const FILES_WIDGET_MENU_ITEM_CLASS_NAME =
  'flex h-8 w-full items-center rounded-xl px-2.5 text-left text-[12px] font-medium text-[color:var(--talk-widget-body-text)] transition hover:bg-[color:var(--talk-tool-button-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:cursor-not-allowed disabled:opacity-45'
const FILES_WIDGET_ROW_CLASS_NAME =
  'group/file-row flex h-[38px] min-w-0 items-center gap-2.5 rounded-[11px] border px-2.5 text-left transition hover:border-[color:var(--talk-widget-border)] hover:bg-[color:var(--talk-tool-button-background-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:opacity-45'

export function TalkFilesWidget({
  files,
  expanded,
  currentFolderPath,
  selectedFilePaths,
  canAddFiles,
  disabled,
  dragging,
  onToggleExpanded,
  onFileClick,
  onFolderClick,
  onBackFolder,
  onAddFiles,
  onShowInFolder,
  onCreateTextFile,
  onDropExternalFiles,
  onPointerDown,
}: {
  files: WorkspaceEntry[]
  expanded: boolean
  currentFolderPath: string | null
  selectedFilePaths: Set<string>
  canAddFiles: boolean
  disabled: boolean
  dragging: boolean
  onToggleExpanded: () => void
  onFileClick: (
    file: WorkspaceEntry,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void
  onFolderClick: (
    folder: WorkspaceEntry,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void
  onBackFolder: () => void
  onAddFiles: () => void
  onShowInFolder: () => void
  onCreateTextFile: () => void
  onDropExternalFiles: (paths: string[]) => void
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
}) {
  const [optionsMenuOpen, setOptionsMenuOpen] = useState(false)
  const optionsMenuRootRef = useRef<HTMLDivElement | null>(null)
  const canDropExternalFiles = canAddFiles && !disabled
  const { dragActive: externalFileDragActive, dropTargetProps } =
    useExternalFileDrop(onDropExternalFiles)
  const visibleFiles = expanded
    ? files
    : files.slice(0, TALK_FILES_WIDGET_COLLAPSED_COUNT)
  const showAddFilesRow =
    canAddFiles &&
    (expanded || visibleFiles.length < TALK_FILES_WIDGET_COLLAPSED_COUNT)
  const hasOverflow =
    files.length + (canAddFiles ? 1 : 0) > TALK_FILES_WIDGET_COLLAPSED_COUNT

  useEffect(() => {
    if (!optionsMenuOpen) {
      return
    }

    function handleDocumentPointerDown(event: PointerEvent) {
      const target = event.target
      if (
        target instanceof Node &&
        optionsMenuRootRef.current?.contains(target)
      ) {
        return
      }

      setOptionsMenuOpen(false)
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown, true)

    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
    }
  }, [optionsMenuOpen])

  return (
    <section
      className={`group/files-widget relative w-full overflow-hidden rounded-[26px] border bg-[color:var(--talk-widget-background)] shadow-[0_18px_48px_var(--talk-foreground-shadow)] backdrop-blur-2xl transition ${
        externalFileDragActive && canDropExternalFiles
          ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)] shadow-[0_0_24px_var(--talk-accent-shadow)]'
          : 'border-[color:var(--talk-widget-border)]'
      } ${
        dragging ? 'brightness-[1.06]' : ''
      }`}
      data-testid="talk-files-widget"
      {...(canDropExternalFiles ? dropTargetProps : {})}
    >
      {externalFileDragActive && canDropExternalFiles ? (
        <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-[color:var(--talk-foreground-background-hover)] text-[12px] font-semibold text-[color:var(--talk-foreground-text)] backdrop-blur-sm">
          Drop to add files
        </div>
      ) : null}
      <div
        className={`flex h-11 touch-none items-center justify-between gap-2 border-b border-[color:var(--talk-foreground-inner-border)] px-3.5 ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        onPointerDown={onPointerDown}
      >
        <div className="flex min-w-0 items-center gap-2">
          <GripHorizontal className="size-3.5 shrink-0 text-[color:var(--talk-widget-control-text)]" />
          {currentFolderPath ? (
            <button
              type="button"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={onBackFolder}
              className="grid size-6 shrink-0 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-widget-header-control-hover)] hover:text-[color:var(--talk-foreground-text)]"
              aria-label="Back to parent folder"
              title="Back to parent folder"
            >
              <ChevronLeft className="size-4" />
            </button>
          ) : null}
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.2em] text-[color:var(--talk-widget-heading-text)]">
              Files
            </p>
          </div>
        </div>
        <div
          ref={optionsMenuRootRef}
          className="relative flex shrink-0 items-center gap-1"
        >
          <button
            type="button"
            disabled={disabled}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation()
              setOptionsMenuOpen((current) => !current)
            }}
            className={`grid size-7 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] opacity-0 transition hover:bg-[color:var(--talk-widget-header-control-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:opacity-30 group-hover/files-widget:opacity-100 group-focus-within/files-widget:opacity-100 ${
              optionsMenuOpen ? 'bg-[color:var(--talk-widget-header-control-hover)] text-[color:var(--talk-widget-heading-text)] opacity-100' : ''
            }`}
            aria-label="File options"
            title="File options"
            aria-expanded={optionsMenuOpen}
          >
            <EllipsisVertical className="size-4" />
          </button>
          {hasOverflow ? (
            <button
              type="button"
              data-focus-composer-on-type="true"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={onToggleExpanded}
              className="grid size-7 shrink-0 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-widget-header-control-hover)] hover:text-[color:var(--talk-foreground-text)]"
              aria-label={expanded ? 'Show fewer files' : 'Show all files'}
              title={expanded ? 'Show fewer files' : 'Show all files'}
            >
              <ChevronDown
                className={`size-4 transition-transform ${expanded ? 'rotate-180' : ''}`}
              />
            </button>
          ) : null}
          {!disabled && optionsMenuOpen ? (
            <div className="absolute right-0 top-8 z-10 w-32 rounded-2xl border border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)] p-1.5 shadow-[0_16px_34px_var(--talk-foreground-shadow)]">
              <button
                type="button"
                disabled={!canAddFiles}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => {
                  setOptionsMenuOpen(false)
                  onAddFiles()
                }}
                className={FILES_WIDGET_MENU_ITEM_CLASS_NAME}
              >
                Add files
              </button>
              <button
                type="button"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => {
                  setOptionsMenuOpen(false)
                  onShowInFolder()
                }}
                className={FILES_WIDGET_MENU_ITEM_CLASS_NAME}
              >
                Show in folder
              </button>
              <button
                type="button"
                disabled={!canAddFiles}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => {
                  setOptionsMenuOpen(false)
                  onCreateTextFile()
                }}
                className={FILES_WIDGET_MENU_ITEM_CLASS_NAME}
              >
                Create text file
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div
        className="overflow-y-auto px-3.5 py-3"
        style={{
          maxHeight: expanded ? TALK_FILES_WIDGET_EXPANDED_MAX_HEIGHT_PX : undefined,
        }}
      >
        <div className="flex flex-col gap-1">
          {visibleFiles.map((file) => (
            <TalkFilesWidgetRow
              key={file.relativePath}
              file={file}
              selected={selectedFilePaths.has(file.relativePath)}
              disabled={disabled}
              onFileClick={onFileClick}
              onFolderClick={onFolderClick}
            />
          ))}
          {showAddFilesRow ? (
            <button
              type="button"
              disabled={disabled}
              onClick={onAddFiles}
              className={`${FILES_WIDGET_ROW_CLASS_NAME} border-transparent`}
            >
              <span className="grid size-5 shrink-0 place-items-center">
                <Plus className="size-4 text-[color:var(--talk-widget-file-icon)]" />
              </span>
              <span className="min-w-0 flex-1 truncate text-[12px] font-medium leading-5 text-[color:var(--talk-widget-body-text)] transition group-hover/file-row:text-[color:var(--talk-widget-heading-text)]">
                Add files
              </span>
            </button>
          ) : visibleFiles.length === 0 ? (
            <div className="flex h-[38px] items-center px-2.5 text-[12px] text-[color:var(--talk-widget-secondary-text)]">
              No files here
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}

function TalkFilesWidgetRow({
  file,
  selected,
  disabled,
  onFileClick,
  onFolderClick,
}: {
  file: WorkspaceEntry
  selected: boolean
  disabled: boolean
  onFileClick: (
    file: WorkspaceEntry,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void
  onFolderClick: (
    folder: WorkspaceEntry,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void
}) {
  return (
    <button
      type="button"
      draggable={!disabled}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'copy'
        event.dataTransfer.setData(
          MARBLE_WORKSPACE_FILE_DRAG_MIME,
          JSON.stringify({
            fileName: file.name,
            relativePath: file.relativePath,
            type: file.type,
            size: file.size,
          }),
        )
        event.dataTransfer.setData('text/plain', file.relativePath)
      }}
      disabled={disabled}
      onClick={(event) => {
        if (file.type === 'directory') {
          onFolderClick(file, event)
          return
        }

        onFileClick(file, event)
      }}
      className={`${FILES_WIDGET_ROW_CLASS_NAME} ${
        selected
          ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)] shadow-[0_0_18px_var(--talk-accent-shadow)]'
          : 'border-transparent'
      }`}
      title={file.relativePath}
      data-testid="talk-files-widget-file"
    >
      {file.type === 'directory' ? (
        <Folder
          className="size-[18px] shrink-0 text-[color:var(--talk-widget-file-icon)]"
          fill="currentColor"
          strokeWidth={1.5}
        />
      ) : (
        <WorkspaceFileIcon
          path={file.relativePath}
          modifiedAt={file.modifiedAt}
          className="size-[18px] shrink-0"
          fallbackIconClassName="text-[color:var(--talk-widget-file-icon)]"
        />
      )}
      <span className="min-w-0 flex-1 truncate text-[12px] font-medium leading-5 text-[color:var(--talk-widget-body-text)] transition group-hover/file-row:text-[color:var(--talk-widget-heading-text)]">
        {file.name}
      </span>
    </button>
  )
}
