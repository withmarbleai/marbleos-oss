import {
  ALargeSmall,
  ArrowLeft,
  Clock3,
  LoaderCircle,
  Pencil,
  Play,
  Trash2,
  Zap,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { AppGroupIcon } from './app-group-icon'
import { WorkflowPromptEditor } from './workflow-prompt-editor'
import {
  detectPromptKeywordsFallback,
  filterPromptKeywordsForContext,
  sanitizePromptKeywords,
  type PromptKeywordContextGroup,
} from '../lib/workflow-prompt-highlighting'
import {
  applyWorkflowSimpleViewSlotValues,
  resolveWorkflowSimpleViewSlots,
  type ResolvedWorkflowSimpleViewSlot,
} from '../lib/workflow-simple-view'

const DEFAULT_COLOR = '#7aacca'

function blendColors(colors: string[]) {
  if (colors.length === 0) return DEFAULT_COLOR
  if (colors.length === 1) return colors[0]
  let r = 0, g = 0, b = 0
  for (const hex of colors) {
    const clean = hex.replace('#', '')
    r += parseInt(clean.slice(0, 2), 16)
    g += parseInt(clean.slice(2, 4), 16)
    b += parseInt(clean.slice(4, 6), 16)
  }
  const n = colors.length
  const toHex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

function connectorColor(connectors: ScheduledTaskConnector[]) {
  return connectors.length > 0
    ? blendColors(connectors.map((c) => c.color))
    : DEFAULT_COLOR
}

function formatTaskRunStatus(status: ScheduledTaskRunStatus) {
  switch (status) {
    case 'queued':
      return 'Queued'
    case 'running':
      return 'Running'
    case 'completed':
      return 'Done'
    case 'failed':
      return 'Failed'
  }
}

function taskRunStatusColor(status: ScheduledTaskRunStatus) {
  switch (status) {
    case 'queued':
      return 'text-[#bba76d]'
    case 'running':
      return 'text-[#a8c88a]'
    case 'completed':
      return 'text-[#8dadb8]'
    case 'failed':
      return 'text-red-400'
  }
}

function taskRunStatusDot(status: ScheduledTaskRunStatus) {
  switch (status) {
    case 'queued':
      return 'bg-[#bba76d]'
    case 'running':
      return 'bg-[#a8c88a]'
    case 'completed':
      return 'bg-[#8dadb8]'
    case 'failed':
      return 'bg-red-400'
  }
}

function scheduledTaskPromptContext(task: ScheduledTask | null) {
  const connectors = task?.connectors ?? []
  return connectors.map((connector) => ({
    name: connector.name,
    tools: [],
  })) satisfies PromptKeywordContextGroup[]
}

export type ScheduledTasksPanelProps = {
  tasks: ScheduledTask[]
  activeTask: ScheduledTask | null
  activeTaskRuns: ScheduledTaskRun[]
  memoryContext?: MarbleMemoryContext
  loading: boolean
  error: string
  onSelectTask: (taskId: string) => void
  onBack: () => void
  onEditTask: (task: ScheduledTask, promptOverride?: string) => void
  onSaveTaskPrompt: (task: ScheduledTask, prompt: string) => Promise<void> | void
  onDeleteTask: (task: ScheduledTask) => void
  onRunNow: (
    task: ScheduledTask,
    promptOverride?: string,
    promptEdits?: ScheduledTaskPromptEdit[],
  ) => void
  renderRun: (run: ScheduledTaskRun) => ReactNode
}

export function ScheduledTasksPanel({
  tasks,
  activeTask,
  activeTaskRuns,
  memoryContext,
  loading,
  error,
  onSelectTask,
  onBack,
  onEditTask,
  onSaveTaskPrompt,
  onDeleteTask,
  onRunNow,
  renderRun,
}: ScheduledTasksPanelProps) {
  const [detailViewMode, setDetailViewMode] = useState<'full' | 'simple'>('full')
  const [promptKeywords, setPromptKeywords] = useState<string[]>([])
  const [promptKeywordsLoading, setPromptKeywordsLoading] = useState(false)
  const [simpleViewSummary, setSimpleViewSummary] = useState('')
  const [simpleViewSlots, setSimpleViewSlots] = useState<ResolvedWorkflowSimpleViewSlot[]>([])
  const [simpleViewLoading, setSimpleViewLoading] = useState(false)
  const [simpleViewSaving, setSimpleViewSaving] = useState(false)
  const lastTaskSignatureRef = useRef<string | null>(null)
  const activeTaskContext = useMemo(
    () => scheduledTaskPromptContext(activeTask),
    [activeTask],
  )
  const activeTaskServices = useMemo(
    () => (activeTask?.connectors ?? []).map((connector) => connector.name),
    [activeTask],
  )

  useEffect(() => {
    if (!activeTask) {
      return
    }

    const prompt = activeTask.prompt.trim()
    if (!prompt) {
      return
    }

    const taskSignature = `${activeTask.id}:${activeTask.prompt}`
    const isSameTaskPrompt = lastTaskSignatureRef.current === taskSignature
    lastTaskSignatureRef.current = taskSignature

    let cancelled = false
    if (!isSameTaskPrompt) {
      Promise.resolve().then(() => {
        if (cancelled) return
        setPromptKeywords([])
        setPromptKeywordsLoading(true)
        setSimpleViewSummary('')
        setSimpleViewSlots([])
        setSimpleViewLoading(true)
        setSimpleViewSaving(false)
        setDetailViewMode('full')
      })
    } else {
      Promise.resolve().then(() => {
        if (cancelled) return
        setPromptKeywordsLoading(true)
        setSimpleViewLoading(true)
      })
    }

    const keywordFallback = detectPromptKeywordsFallback(
      activeTask.prompt,
      activeTaskContext,
    )
    window.marble
      .detectWorkflowPromptKeywords({
        prompt: activeTask.prompt,
        services: activeTaskServices,
        groups: activeTaskContext.map((group, index) => ({
          id: `connector-${index + 1}`,
          name: group.name,
          tools: [],
        })),
        memoryContext,
      })
      .then((result) => {
        if (cancelled) return
        setPromptKeywords(
          sanitizePromptKeywords(activeTask.prompt, [
            ...filterPromptKeywordsForContext(result.keywords, activeTaskContext),
            ...filterPromptKeywordsForContext(keywordFallback, activeTaskContext),
          ]),
        )
      })
      .catch(() => {
        if (cancelled) return
        setPromptKeywords(
          filterPromptKeywordsForContext(keywordFallback, activeTaskContext),
        )
      })
      .finally(() => {
        if (!cancelled) {
          setPromptKeywordsLoading(false)
        }
      })

    window.marble
      .generateWorkflowSimpleView({
        prompt: activeTask.prompt,
        services: activeTaskServices,
        memoryContext,
      })
      .then((result) => {
        if (cancelled) return
        setSimpleViewSummary(result.summary)
        setSimpleViewSlots((current) => {
          const resolvedSlots = resolveWorkflowSimpleViewSlots(activeTask.prompt, result.slots)
          if (!isSameTaskPrompt) {
            return resolvedSlots
          }

          const currentValueById = new Map(current.map((slot) => [slot.id, slot.value]))
          return resolvedSlots.map((slot) => ({
            ...slot,
            value: currentValueById.get(slot.id) ?? slot.value,
          }))
        })
      })
      .catch(() => {
        if (cancelled) return
        setSimpleViewSummary('')
        setSimpleViewSlots([])
      })
      .finally(() => {
        if (!cancelled) {
          setSimpleViewLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [activeTask, activeTaskContext, activeTaskServices, memoryContext])

  const detailPrompt = useMemo(() => {
    if (!activeTask) {
      return ''
    }

    if (detailViewMode !== 'simple' || simpleViewSlots.length === 0) {
      return activeTask.prompt
    }

    return applyWorkflowSimpleViewSlotValues(activeTask.prompt, simpleViewSlots)
  }, [activeTask, detailViewMode, simpleViewSlots])

  const simpleViewHasChanges = useMemo(
    () => simpleViewSlots.some((slot) => slot.value !== slot.text),
    [simpleViewSlots],
  )
  const simpleViewPromptEdits = useMemo(
    () =>
      simpleViewSlots
        .filter((slot) => slot.value !== slot.text)
        .map((slot) => ({
          id: slot.id,
          label: slot.label,
          originalText: slot.text,
          value: slot.value,
        })),
    [simpleViewSlots],
  )

  /* ------------------------------------------------------------------ */
  /*  Detail view                                                        */
  /* ------------------------------------------------------------------ */
  if (activeTask) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-4">
        {/* Back row */}
        <button
          type="button"
          onClick={onBack}
          className="mb-4 inline-flex items-center gap-1.5 self-start rounded-lg px-1.5 py-1 text-[11px] text-[#788390] transition hover:bg-white/8 hover:text-[#d0d6dd]"
        >
          <ArrowLeft className="size-3" />
          Back to tasks
        </button>

        {/* Task header card */}
        {(() => {
          const color = connectorColor(activeTask.connectors ?? [])
          const hasConnectors = (activeTask.connectors ?? []).length > 0
          return (
        <div
          className="rounded-xl px-4 py-3.5"
          style={{
            background: `linear-gradient(135deg, ${color}10, ${color}05)`,
            border: `1px solid ${color}20`,
          }}
        >
          <div className="flex items-center gap-2.5">
            {hasConnectors ? (
              (activeTask.connectors ?? []).map((c) => (
                <AppGroupIcon
                  key={c.id}
                  name={c.name}
                  iconUrl={c.iconUrl}
                  iconName={c.iconName}
                  className="size-5 rounded-md object-contain"
                />
              ))
            ) : (
              <Zap className="size-4 text-[#7aacca]" />
            )}
            {hasConnectors ? (
              <p className="text-[10px] font-medium uppercase tracking-widest text-[#788390]">
                {(activeTask.connectors ?? []).map((c) => c.name).join(' + ')}
              </p>
            ) : null}
            {activeTask.latestRun ? (
              <span className="flex items-center gap-1.5 text-[10px] font-medium">
                <span className={`size-1.5 rounded-full ${taskRunStatusDot(activeTask.latestRun.status)}`} />
                <span className={taskRunStatusColor(activeTask.latestRun.status)}>
                  {formatTaskRunStatus(activeTask.latestRun.status)}
                </span>
              </span>
            ) : (
              <span className="text-[10px] text-[#6f7a86]">Idle</span>
            )}
          </div>
          <p className="mt-2.5 text-[14px] font-semibold leading-snug text-[#e4e8ed]">
            {activeTask.name}
          </p>
          {activeTask.description ? (
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#8a95a2]">
              {activeTask.description}
            </p>
          ) : null}
        </div>
          )
        })()}

        {/* Prompt */}
        <div className="mt-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#748492]">
                Prompt
              </p>
              {detailViewMode === 'full' && promptKeywordsLoading ? (
                <div className="inline-flex items-center gap-1 text-[10px] text-[#5f7281]">
                  <LoaderCircle className="size-3 animate-spin" />
                  Highlighting key parts...
                </div>
              ) : null}
            </div>
            <div className="inline-flex rounded-xl border border-white/8 bg-white/5 p-1">
              <button
                type="button"
                onClick={() => setDetailViewMode('full')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  detailViewMode === 'full'
                    ? 'bg-[#2f4554] text-[#dce9f2]'
                    : 'text-[#7b8794] hover:text-[#d0d6dd]'
                }`}
              >
                Full view
              </button>
              <button
                type="button"
                onClick={() => setDetailViewMode('simple')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  detailViewMode === 'simple'
                    ? 'bg-[#2f4554] text-[#dce9f2]'
                    : 'text-[#7b8794] hover:text-[#d0d6dd]'
                }`}
              >
                <ALargeSmall className="size-3" />
                Simple view
              </button>
            </div>
          </div>
          {detailViewMode === 'full' ? (
            <>
              <WorkflowPromptEditor
                value={activeTask.prompt}
                keywords={promptKeywords}
                readOnly
                ariaLabel="Saved task prompt"
                editorClassName="min-h-[104px] max-h-[260px] overflow-y-auto whitespace-pre-wrap break-words px-3.5 py-3 text-[16px] leading-relaxed text-[#616E85] outline-none selection:bg-[#7aacca]/25"
              />
            </>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/8 bg-[rgba(18,22,28,0.6)] px-3.5 py-3">
                {simpleViewLoading ? (
                  <div className="flex items-center gap-2 text-[11px] text-[#8192a0]">
                    <LoaderCircle className="size-3.5 animate-spin" />
                    Building simple view...
                  </div>
                ) : (
                  <>
                    <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#748492]">
                      Summary
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-[#c4ccd4]">
                      {simpleViewSummary || 'This task runs the saved prompt with its current values.'}
                    </p>
                  </>
                )}
              </div>
              <div className="rounded-xl border border-white/8 bg-[rgba(18,22,28,0.6)] px-3.5 py-3">
                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#748492]">
                  Editable values
                </p>
                {simpleViewLoading ? null : simpleViewSlots.length > 0 ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {simpleViewSlots.map((slot) => (
                      <label key={slot.id} className="grid gap-1.5">
                        <span className="text-[11px] font-medium text-[#8fa1b0]">
                          {slot.label}
                        </span>
                        <input
                          value={slot.value}
                          onChange={(event) => {
                            const nextValue = event.target.value
                            setSimpleViewSlots((current) =>
                              current.map((currentSlot) =>
                                currentSlot.id === slot.id
                                  ? { ...currentSlot, value: nextValue }
                                  : currentSlot,
                              ),
                            )
                          }}
                          className="w-full rounded-xl border border-white/8 bg-[rgba(12,16,20,0.45)] px-3 py-2.5 text-[13px] text-[#d0d6dd] outline-none transition focus:border-[#7aacca]/40"
                        />
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-[12px] leading-relaxed text-[#7b8794]">
                    No replaceable values were detected for this task yet.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <p className="text-[11px] text-[#788390]">
            {activeTask.runCount} run{activeTask.runCount !== 1 ? 's' : ''}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEditTask(activeTask, detailPrompt)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-[#d0d6dd] transition hover:border-[#7aacca]/40 hover:bg-white/8"
            >
              <Pencil className="size-3" />
              Edit
            </button>
            {detailViewMode === 'simple' && simpleViewHasChanges ? (
              <button
                type="button"
                onClick={() => {
                  const maybePromise = onSaveTaskPrompt(activeTask, detailPrompt)
                  if (maybePromise && typeof maybePromise === 'object' && 'finally' in maybePromise) {
                    setSimpleViewSaving(true)
                    maybePromise.finally(() => setSimpleViewSaving(false))
                  }
                }}
                disabled={simpleViewSaving}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#7aacca]/20 bg-[#7aacca]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#dce9f2] transition hover:bg-[#7aacca]/14 disabled:opacity-40"
              >
                {simpleViewSaving ? <LoaderCircle className="size-3 animate-spin" /> : null}
                Save prompt
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onDeleteTask(activeTask)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/15 bg-red-500/8 px-2.5 py-1.5 text-[11px] font-medium text-red-300 transition hover:border-red-500/25 hover:bg-red-500/12"
            >
              <Trash2 className="size-3" />
              Delete
            </button>
            <button
              type="button"
              onClick={() =>
                onRunNow(
                  activeTask,
                  detailPrompt,
                  detailViewMode === 'simple' ? simpleViewPromptEdits : undefined,
                )
              }
              className="inline-flex items-center gap-2 rounded-xl bg-[#2f4554] px-4 py-2 text-[12px] font-medium text-[#dce9f2] transition hover:bg-[#3a5568]"
            >
              <Play className="size-3.5" />
              Run now
            </button>
          </div>
        </div>

        {/* Past runs */}
        <div className="mt-5">
          <p className="mb-3 text-[10px] font-medium uppercase tracking-[0.18em] text-[#748492]">
            Past Runs
          </p>

          {activeTaskRuns.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/8 bg-white/[0.02] px-4 py-6 text-center">
              <Clock3 className="mx-auto size-5 text-[#5f6b78]" />
              <p className="mt-2.5 text-[12px] text-[#8a95a2]">No runs yet</p>
              <p className="mt-1 text-[11px] leading-5 text-[#6f7a86]">
                Click Run now to execute this task.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeTaskRuns.map((run) => (
                <div
                  key={run.id}
                  className="overflow-hidden rounded-xl border border-white/6 bg-[rgba(18,22,28,0.45)]"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-white/5 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className={`size-1.5 rounded-full ${taskRunStatusDot(run.status)}`} />
                      <p className="text-[12px] font-medium text-[#d0d6dd]">
                        {new Date(run.createdAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-right">
                      <p className={`text-[11px] font-medium ${taskRunStatusColor(run.status)}`}>
                        {formatTaskRunStatus(run.status)}
                      </p>
                      {run.exitCode !== null ? (
                        <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-mono text-[#6f7a86]">
                          exit {run.exitCode}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="px-3.5 py-2.5">
                    {run.promptEdits && run.promptEdits.length > 0 ? (
                      <div className="mb-3 rounded-lg border border-[#7aacca]/16 bg-[#7aacca]/6 px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[12px] text-[#6f8190]">
                            Edited values (not saved):
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {run.promptEdits.map((edit) => (
                            <span
                              key={edit.id}
                              className="inline-flex items-center rounded-full border border-white/8 bg-white/5 px-2.5 py-1 text-[11px] text-[#c8d7e3]"
                            >
                              <span className="mr-1 text-[#8fa1b0]">{edit.label}:</span>
                              <span>{edit.value}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {renderRun(run)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  /* ------------------------------------------------------------------ */
  /*  List view                                                          */
  /* ------------------------------------------------------------------ */
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-4">
      <div className="mb-3">
        <p className="text-[11px] text-[#788390]">
          Saved tasks stay ready to run on demand.
        </p>
      </div>

      {error ? (
        <p className="mb-3 rounded-lg bg-red-900/20 px-3 py-2 text-[12px] text-red-300">
          {error}
        </p>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-[11px] text-[#8192a0]">
            <LoaderCircle className="size-3.5 animate-spin" />
            Loading saved tasks...
          </div>
        ) : tasks.length === 0 ? (
          <div className="flex h-full min-h-[200px] items-center justify-center text-center">
            <div className="max-w-[220px]">
              <Zap className="mx-auto size-6 text-[#5f6b78]" />
              <p className="mt-3 text-sm font-medium text-[#d0d6dd]">
                No saved tasks yet
              </p>
              <p className="mt-2 text-xs leading-5 text-[#788390]">
                Save a task and it will appear here with its own run history.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid gap-2.5">
            {tasks.map((task) => {
              const color = connectorColor(task.connectors ?? [])
              const hasConnectors = (task.connectors ?? []).length > 0
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onSelectTask(task.id)}
                  className="group rounded-xl px-3.5 py-3 text-left transition-all"
                  style={{
                    background: `linear-gradient(135deg, ${color}10, ${color}05)`,
                    border: `1px solid ${color}20`,
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    {hasConnectors ? (
                      <div className="flex -space-x-1">
                        {(task.connectors ?? []).map((c) => (
                          <AppGroupIcon
                            key={c.id}
                            name={c.name}
                            iconUrl={c.iconUrl}
                            iconName={c.iconName}
                            className="size-4 rounded-md object-contain"
                          />
                        ))}
                      </div>
                    ) : (
                      <Zap className="size-3.5 text-[#7aacca]" />
                    )}
                    {hasConnectors ? (
                      <p className="text-[10px] font-medium uppercase tracking-widest text-[#788390]">
                        {(task.connectors ?? []).map((c) => c.name).join(' + ')}
                      </p>
                    ) : null}
                    {task.latestRun ? (
                      <span className="ml-auto flex shrink-0 items-center gap-1">
                        <span className={`size-1.5 rounded-full ${taskRunStatusDot(task.latestRun.status)}`} />
                        <span className={`text-[10px] ${taskRunStatusColor(task.latestRun.status)}`}>
                          {formatTaskRunStatus(task.latestRun.status)}
                        </span>
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-[12px] font-medium leading-snug text-[#d0d6dd] group-hover:text-white">
                    {task.name}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#788390]">
                    {task.description || task.prompt}
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    {task.runCount > 0 ? (
                      <span className="text-[10px] text-[#6f7a86]">
                        {task.runCount} run{task.runCount !== 1 ? 's' : ''}
                      </span>
                    ) : null}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
