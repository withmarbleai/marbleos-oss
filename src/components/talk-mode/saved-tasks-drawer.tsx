import {
  ArrowLeft,
  Bookmark,
  ChevronDown,
  LoaderCircle,
  Play,
  X,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import { SavedTaskPreviewEditor } from './saved-task-preview'
import { StageOptionsMenu } from './task-panel'

export type SavedTask = {
  id: string
  title: string
  description?: string
  prompt: string
  simpleView?: ScheduledTaskSimpleView
}

// Centered shortcut library. The trigger can live outside this component;
// clicking a card switches the same panel into editable values and a Run now
// action. The component owns only presentation state; persistence and execution
// are delegated to the caller.
export function SavedTasksDrawer({
  tasks,
  open,
  showTrigger = true,
  stagePanelWidth,
  stageBottomOffset,
  loading = false,
  runningTaskId = null,
  openTaskId = null,
  revealTaskId = null,
  onRunTask,
  onDeleteTask,
  onOpenTaskHandled,
  onRevealTaskHandled,
  onOpenChange,
}: {
  tasks: SavedTask[]
  open: boolean
  showTrigger?: boolean
  stagePanelWidth: number
  stageBottomOffset: number
  loading?: boolean
  runningTaskId?: string | null
  openTaskId?: string | null
  revealTaskId?: string | null
  onRunTask: (task: SavedTask) => void
  onDeleteTask: (task: SavedTask) => Promise<void> | void
  onOpenTaskHandled?: (taskId: string) => void
  onRevealTaskHandled?: (taskId: string) => void
  onOpenChange?: (open: boolean) => void
}) {
  const [activeTask, setActiveTask] = useState<SavedTask | null>(null)
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null)
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null)
  const [deleteMessage, setDeleteMessage] = useState('')

  const updateOpen = useCallback((nextOpen: boolean) => {
    onOpenChange?.(nextOpen)
  }, [onOpenChange])

  useEffect(() => {
    if (!openTaskId) {
      return
    }

    const taskToOpen = tasks.find((task) => task.id === openTaskId)
    if (!taskToOpen) {
      return
    }

    setDeleteMessage('')
    setActiveTask(taskToOpen)
    updateOpen(true)
    onOpenTaskHandled?.(taskToOpen.id)
  }, [onOpenTaskHandled, openTaskId, tasks, updateOpen])

  useEffect(() => {
    if (!revealTaskId) {
      return
    }

    const taskToReveal = tasks.find((task) => task.id === revealTaskId)
    if (!taskToReveal) {
      return
    }

    updateOpen(true)
    setActiveTask(null)
    setHighlightedTaskId(taskToReveal.id)
    onRevealTaskHandled?.(taskToReveal.id)
  }, [onRevealTaskHandled, revealTaskId, tasks, updateOpen])

  useEffect(() => {
    if (!highlightedTaskId) {
      return
    }

    const timeoutId = window.setTimeout(() => {
      setHighlightedTaskId(null)
    }, 2200)

    return () => window.clearTimeout(timeoutId)
  }, [highlightedTaskId])

  useEffect(() => {
    if (!activeTask) {
      return
    }

    const latestTask = tasks.find((task) => task.id === activeTask.id) ?? null
    if (!latestTask) {
      setActiveTask(null)
      return
    }

    if (latestTask !== activeTask) {
      setActiveTask(latestTask)
    }
  }, [activeTask, tasks])

  function handleRunPrompt(task: SavedTask, prompt: string) {
    onRunTask({ ...task, prompt })
    setActiveTask(null)
    updateOpen(false)
  }

  async function handleDelete(task: SavedTask) {
    if (deletingTaskId) {
      return
    }

    const confirmed = window.confirm(`Delete shortcut "${task.title}"?`)
    if (!confirmed) {
      return
    }

    setDeletingTaskId(task.id)
    setDeleteMessage('')

    try {
      await onDeleteTask(task)
      setActiveTask((current) => (current?.id === task.id ? null : current))
    } catch (deleteError) {
      setDeleteMessage(
        deleteError instanceof Error
          ? deleteError.message
          : 'Marble could not delete this shortcut.',
      )
    } finally {
      setDeletingTaskId(null)
    }
  }

  return (
    <>
      {showTrigger ? (
        <div className="pointer-events-none absolute left-1/2 top-3 z-[70] flex -translate-x-1/2 flex-col items-center">
          <button
            type="button"
            onClick={() => {
              if (open) {
                setDeleteMessage('')
                setActiveTask(null)
              }
              updateOpen(!open)
            }}
            aria-expanded={open}
            aria-label={open ? 'Hide shortcuts' : 'Show shortcuts'}
            className="no-drag-region group pointer-events-auto flex min-h-10 min-w-24 items-center justify-center gap-2 rounded-[12px] px-4 py-2 text-[#9fb0bd] transition hover:bg-white/[0.045] hover:text-[#e8edf2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7aacca]/55"
          >
            <span className="text-[11px] font-medium uppercase tracking-[0.18em]">
              Shortcuts
            </span>
            <ChevronDown
              className={`size-3.5 opacity-70 transition-transform duration-300 group-hover:opacity-100 ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      ) : null}

      {open ? (
        <ShortcutsPanel
          tasks={tasks}
          stagePanelWidth={stagePanelWidth}
          stageBottomOffset={stageBottomOffset}
          loading={loading}
          activeTask={activeTask}
          highlightedTaskId={highlightedTaskId}
          runningTaskId={runningTaskId}
          deletingTaskId={deletingTaskId}
          deleteMessage={deleteMessage}
          onDismiss={() => {
            setDeleteMessage('')
            setActiveTask(null)
            updateOpen(false)
          }}
          onBackToList={() => {
            setDeleteMessage('')
            setActiveTask(null)
          }}
          onOpenTask={(task) => {
            setDeleteMessage('')
            setActiveTask(task)
          }}
          onRunPrompt={handleRunPrompt}
          onDelete={(task) => void handleDelete(task)}
        />
      ) : null}
    </>
  )
}

function ShortcutsPanel({
  tasks,
  stagePanelWidth,
  stageBottomOffset,
  loading,
  activeTask,
  highlightedTaskId,
  runningTaskId,
  deletingTaskId,
  deleteMessage,
  onDismiss,
  onBackToList,
  onOpenTask,
  onRunPrompt,
  onDelete,
}: {
  tasks: SavedTask[]
  stagePanelWidth: number
  stageBottomOffset: number
  loading: boolean
  activeTask: SavedTask | null
  highlightedTaskId: string | null
  runningTaskId: string | null
  deletingTaskId: string | null
  deleteMessage: string
  onDismiss: () => void
  onBackToList: () => void
  onOpenTask: (task: SavedTask) => void
  onRunPrompt: (task: SavedTask, prompt: string) => void
  onDelete: (task: SavedTask) => void
}) {
  const panelTitleId = activeTask ? 'saved-task-panel-title' : 'shortcuts-panel-title'

  return (
    <aside
      aria-labelledby={panelTitleId}
      className="pointer-events-auto absolute z-[45] flex flex-col overflow-hidden rounded-[32px] border border-white/12 bg-[rgba(17,21,27,0.86)] shadow-[0_28px_80px_rgba(0,0,0,0.34)] backdrop-blur-2xl transition-[bottom,opacity,top,transform,width] duration-300"
      style={{
        left: '50%',
        top: 56,
        bottom: stageBottomOffset,
        width: stagePanelWidth,
        transform: 'translateX(-50%) translateY(0) scale(1)',
      }}
      onWheel={(event) => event.stopPropagation()}
    >
      {activeTask ? (
        <SavedTaskDetailView
          key={`${activeTask.id}:${activeTask.prompt}`}
          task={activeTask}
          running={runningTaskId === activeTask.id}
          deleting={deletingTaskId === activeTask.id}
          deleteMessage={deleteMessage}
          onBack={onBackToList}
          onDismiss={onDismiss}
          onRun={(prompt) => onRunPrompt(activeTask, prompt)}
          onDelete={() => onDelete(activeTask)}
        />
      ) : (
        <SavedTaskListView
          tasks={tasks}
          loading={loading}
          highlightedTaskId={highlightedTaskId}
          onDismiss={onDismiss}
          onOpenTask={onOpenTask}
        />
      )}
    </aside>
  )
}

function SavedTaskListView({
  tasks,
  loading,
  highlightedTaskId,
  onDismiss,
  onOpenTask,
}: {
  tasks: SavedTask[]
  loading: boolean
  highlightedTaskId: string | null
  onDismiss: () => void
  onOpenTask: (task: SavedTask) => void
}) {
  return (
    <>
      <div className="flex items-start justify-between gap-4 border-b border-white/8 px-7 py-5">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.32em] text-[#86bde0]">
            Shortcuts
          </p>
          <h2
            id="shortcuts-panel-title"
            className="mt-1 font-serif text-2xl leading-tight tracking-[-0.02em] text-[#f1efe6]"
          >
            Saved shortcuts
          </h2>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close shortcuts"
          className="grid size-8 shrink-0 place-items-center rounded-full text-[#8fa1b0] transition hover:bg-white/8 hover:text-[#eef3f7]"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-7 py-6">
        {tasks.length > 0 ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3.5">
            {tasks.map((task) => (
              <SavedTaskCard
                key={task.id}
                task={task}
                highlighted={highlightedTaskId === task.id}
                onOpen={() => onOpenTask(task)}
              />
            ))}
          </div>
        ) : (
          <p className="px-2 py-12 text-center text-[12px] text-[#788390]">
            {loading ? 'Loading shortcuts...' : 'No shortcuts yet.'}
          </p>
        )}
      </div>
    </>
  )
}

function SavedTaskCard({
  task,
  highlighted,
  onOpen,
}: {
  task: SavedTask
  highlighted: boolean
  onOpen: () => void
}) {
  const previewText = task.description?.trim() || task.prompt

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpen()
        }
      }}
      className={`group/card relative flex min-h-[150px] cursor-pointer flex-col overflow-hidden rounded-[16px] border px-4 py-3.5 text-left outline-none transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-[rgba(24,29,36,0.92)] focus-visible:ring-2 focus-visible:ring-[#7aacca]/55 ${
        highlighted
          ? 'border-[#7aacca]/70 bg-[rgba(39,61,73,0.72)] shadow-[0_0_0_1px_rgba(122,172,202,0.24),0_14px_36px_rgba(122,172,202,0.18)]'
          : 'border-white/12 bg-[rgba(16,20,25,0.88)]'
      }`}
    >
      <div className="flex items-center gap-2">
        <Bookmark className="size-3.5 shrink-0 text-[#8fa1b0]" />
        <p className="min-w-0 flex-1 truncate text-[13px] font-semibold leading-5 text-[#e8edf2]">
          {task.title}
        </p>
      </div>
      <p className="mt-2 line-clamp-3 text-[11px] leading-4 text-[#9fb0bd]">
        {previewText}
      </p>
    </div>
  )
}

function SavedTaskDetailView({
  task,
  running,
  deleting,
  deleteMessage,
  onBack,
  onDismiss,
  onRun,
  onDelete,
}: {
  task: SavedTask
  running: boolean
  deleting: boolean
  deleteMessage: string
  onBack: () => void
  onDismiss: () => void
  onRun: (prompt: string) => void
  onDelete: () => void
}) {
  const [runPrompt, setRunPrompt] = useState(task.prompt)

  return (
    <>
      <div className="absolute right-4 top-4 flex items-center gap-2">
        <StageOptionsMenu
          label="Shortcut options"
          actions={[
            {
              label: deleting ? 'Deleting...' : 'Delete',
              disabled: deleting,
              tone: 'danger',
              onSelect: onDelete,
            },
          ]}
        />
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close shortcut"
          className="grid size-8 place-items-center rounded-full border border-white/10 bg-[rgba(10,13,17,0.58)] text-[#9fb0bd] transition hover:bg-white/10 hover:text-[#eef3f7]"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="flex items-start gap-3 border-b border-white/8 px-7 py-5 pr-36">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to shortcuts"
          className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full text-[#8fa1b0] transition hover:bg-white/8 hover:text-[#eef3f7]"
        >
          <ArrowLeft className="size-4" />
        </button>
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.32em] text-[#86bde0]">
            Shortcut
          </p>
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <Bookmark className="size-4 shrink-0 text-[#8fa1b0]" />
            <h2
              id="saved-task-panel-title"
              className="min-w-0 truncate font-serif text-2xl leading-tight tracking-[-0.02em] text-[#f1efe6]"
            >
              {task.title}
            </h2>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-7 py-6">
        {deleteMessage ? (
          <p className="mb-4 text-[12px] leading-5 text-[#ff7b7b]">
            {deleteMessage}
          </p>
        ) : null}
        {task.description ? (
          <p className="mb-5 text-[13px] leading-6 text-[#9fb0bd]">
            {task.description}
          </p>
        ) : null}
        <SavedTaskPreviewEditor
          task={task}
          hideSummary={Boolean(task.description?.trim())}
          onChange={(change) => setRunPrompt(change.prompt)}
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-white/8 px-7 py-4">
        <RunButton
          running={running}
          label="Run now"
          onClick={() => onRun(runPrompt)}
        />
      </div>
    </>
  )
}

function RunButton({
  running = false,
  onClick,
  label = 'Run',
  className = '',
}: {
  running?: boolean
  onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void
  label?: string
  className?: string
}) {
  return (
    <button
      type="button"
      disabled={running}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full border border-[#7aacca]/45 bg-[#7aacca]/16 px-3 py-1.5 text-[11px] font-semibold text-[#d7edf8] transition hover:border-[#7aacca]/70 hover:bg-[#7aacca]/26 disabled:cursor-not-allowed disabled:opacity-65 ${className}`.trim()}
    >
      {running ? (
        <LoaderCircle className="size-3 animate-spin" />
      ) : (
        <Play className="size-3 fill-current" />
      )}
      {label}
    </button>
  )
}
