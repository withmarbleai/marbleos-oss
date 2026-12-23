import type { ComposioConnectionActions } from '../use-composio-connection-actions'
import { Plus } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'
import { changeCustomWidgetRefreshInterval, createCustomWidgetRefreshState } from '../../../../shared/custom-widget-refresh.js'
import { createCustomWidgetRefreshQueue } from './custom-widget-refresh-queue'
import {
  SHARED_CURATED_APIFY_SERVER_NAME,
  listCuratedApifyApps,
} from '../../../lib/curated-apify-apps'
import type { ToolGroup } from '../../apps-panel-model'
import { COMPOSIO_TOOL_GROUP_PREFIX } from '../integration-picker-model'
import {
  type CustomFeedWidgetEditorMode,
} from './custom-feed-widget-editor'
import { TalkCustomFeedWidgetWorkshop } from './custom-feed-widget-workshop'
import { createWidgetRecommendationHandoff, type CustomWidgetRecommendationHandoff } from './custom-widget-workshop-prompts'
import {
  clampTalkCustomFeedWidgetPosition,
  getNewTalkCustomFeedWidgetPosition,
  getTalkCustomFeedWidgetWidth,
  TALK_CUSTOM_FEED_WIDGET_INSET_PX,
} from './custom-feed-widget-layout'
import {
  clearTalkCustomFeedWidgetLocalStorage,
  createTalkBlankCustomFeedWidget,
  createTalkCustomFeedWidgetFromRecommendation,
  createTalkCustomFeedWidgetFromTemplate,
  loadTalkCustomFeedWidgets,
  removeTalkHardcodedWidgets,
  sameCustomWidgetDataRequest,
} from './custom-feed-widget-model'
import { TalkCustomFeedWidget } from './custom-feed-widget'
import {
  TalkCustomFeedWidgetLibrary,
  type CustomWidgetLibraryView,
} from './custom-feed-widget-library'
import type { TalkConversationTurnState } from '../conversation-ui'
import { appendAgentStreamEvent } from '../../../lib/agent-event-processing'
import {
  TALK_CUSTOM_WIDGET_TEMPLATES,
  getTalkCustomWidgetTemplate,
  type TalkCustomWidgetTemplate,
} from './custom-feed-widget-templates'
import { getWidgetProviderSetupMessage } from './custom-widget-connection-model'
import { buildUnavailableCustomWidgetConnectionMessage } from './custom-widget-connection-errors'
import type { CustomWidgetTaskPromotionInput } from './custom-widget-task-promotion'
import {
  beginCustomWidgetRun,
  cancelCustomWidgetRun,
  finishCustomWidgetRun,
  isCurrentCustomWidgetRun,
} from './custom-widget-run-ids'
import {
  INITIAL_RECOMMENDATION_STATE,
  recommendationReducer,
} from './custom-widget-recommendation-state'

type CustomFeedWidgetDisplayState = {
  expanded: boolean
}

type CustomFeedWidgetDragState = {
  widgetId: string
  pointerId: number
  originX: number
  originY: number
  startClientX: number
  startClientY: number
  width: number
  height: number
}

type CustomFeedWidgetEditorState = {
  mode: CustomFeedWidgetEditorMode
  widgetId: string
  draft: CustomFeedWidgetConfig
  draftPosition: CustomFeedWidgetPosition | null
  recommendationHandoff?: CustomWidgetRecommendationHandoff
}

type RemovedCustomFeedWidget = {
  instance: CustomFeedWidgetInstance
  index: number
}

const DEFAULT_DISPLAY_STATE: CustomFeedWidgetDisplayState = {
  expanded: false,
}

const REMOVED_WIDGET_NOTICE_DURATION_MS = 15_000
const REMOVED_WIDGET_NOTICE_FADE_MS = 220

const CURATED_APIFY_CONNECTION_IDS = new Set(
  listCuratedApifyApps().map((app) => app.groupId),
)

function getCustomWidgetMcpServerName(connection: ToolGroup) {
  if (connection.mcpServerName) {
    return connection.mcpServerName
  }

  if (connection.id.startsWith(COMPOSIO_TOOL_GROUP_PREFIX)) {
    return 'marble_managed_composio'
  }

  if (CURATED_APIFY_CONNECTION_IDS.has(connection.id)) {
    return SHARED_CURATED_APIFY_SERVER_NAME
  }

  return null
}

function getCustomWidgetTemplateRecommendationSource(
  requirement: TalkCustomWidgetTemplate['connections'][number],
  availableConnections: ToolGroup[],
): CustomWidgetRecommendationSource {
  const connection = availableConnections.find((candidate) =>
    requirement.candidateIds.includes(candidate.id),
  )
  if (connection) {
    return { kind: 'connection', connectionId: connection.id }
  }

  if (requirement.id.startsWith(COMPOSIO_TOOL_GROUP_PREFIX)) {
    return {
      kind: 'composio',
      toolkitSlug: requirement.id.slice(
        COMPOSIO_TOOL_GROUP_PREFIX.length,
      ),
    }
  }

  return {
    kind: 'connection',
    connectionId: requirement.id,
  }
}

function resolveCustomWidgetConnections(
  config: CustomFeedWidgetConfig,
  availableConnections: ToolGroup[],
  knownConnectionNames: ReadonlyMap<string, string>,
) {
  const availableConnectionsById = new Map(
    availableConnections.map((connection) => [connection.id, connection]),
  )
  const unavailableConnectionIds = config.connectionIds.filter(
    (connectionId) => !availableConnectionsById.has(connectionId),
  )
  const unavailableConnectionMessage =
    getWidgetProviderSetupMessage(unavailableConnectionIds, availableConnections) ??
    buildUnavailableCustomWidgetConnectionMessage(
      unavailableConnectionIds,
      knownConnectionNames,
    )
  if (unavailableConnectionMessage) {
    throw new Error(unavailableConnectionMessage)
  }

  return config.connectionIds.map((connectionId) => {
    const connection = availableConnectionsById.get(connectionId) as ToolGroup

    return {
      id: connection.id,
      name: connection.name,
      mcpServerName: getCustomWidgetMcpServerName(connection),
    }
  })
}

function getDisplayState(
  states: Record<string, CustomFeedWidgetDisplayState>,
  widgetId: string,
) {
  return states[widgetId] ?? DEFAULT_DISPLAY_STATE
}

function getNewWidgetPosition(
  widgetCount: number,
  board: HTMLElement,
) {
  return getNewTalkCustomFeedWidgetPosition(
    widgetCount,
    board.clientWidth,
    board.clientHeight,
  )
}

function updateWidgetInstance(
  widgets: CustomFeedWidgetInstance[],
  widgetId: string,
  update: (instance: CustomFeedWidgetInstance) => CustomFeedWidgetInstance,
) {
  return widgets.map((instance) =>
    instance.config.id === widgetId ? update(instance) : instance,
  )
}

export function TalkCustomFeedWidgetsLayer({
  boardRef,
  workspaceRoot,
  workspaceFiles,
  appearanceMode,
  activeBoardId,
  availableConnections,
  connectionsReady,
  knownConnections,
  interactive,
  hidden,
  active,
  surfaceStyle,
  surfaceTransition,
  onActivate,
  onEditorOpenChange,
  connectionActions,
  onBrowseConnections,
  onContinueAsTask,
  onBoardTransferDragMove,
  onBoardTransferDrop,
  onBoardTransferCancel,
  onBoardTransferComplete,
}: {
  boardRef: RefObject<HTMLDivElement | null>
  workspaceRoot: string
  workspaceFiles: WorkspaceEntry[]
  appearanceMode: AppearanceMode
  activeBoardId: string
  availableConnections: ToolGroup[]
  connectionsReady: boolean
  knownConnections: Array<Pick<ToolGroup, 'id' | 'name'>>
  interactive: boolean
  hidden: boolean
  active: boolean
  surfaceStyle: CSSProperties
  surfaceTransition: string
  onActivate: () => void
  onEditorOpenChange: (open: boolean) => void
  connectionActions: ComposioConnectionActions
  onBrowseConnections: () => void
  onContinueAsTask: (
    promotion: CustomWidgetTaskPromotionInput,
    existingTaskCardId: string | null,
  ) => Promise<string>
  onBoardTransferDragMove: (input: {
    itemId: string
    clientX: number
    clientY: number
  }) => void
  onBoardTransferDrop: (clientX: number, clientY: number) => string | null
  onBoardTransferCancel: () => void
  onBoardTransferComplete: (input: {
    destinationBoardId: string
    itemLabel: string
    onUndo: () => void
  }) => void
}) {
  const [widgets, setWidgets] = useState<CustomFeedWidgetInstance[]>([])
  const widgetsRef = useRef(widgets)
  const [loadedWidgetWorkspaceRoot, setLoadedWidgetWorkspaceRoot] =
    useState<string | null>(null)
  const [widgetStorageError, setWidgetStorageError] = useState('')
  const [displayStates, setDisplayStates] = useState<
    Record<string, CustomFeedWidgetDisplayState>
  >({})
  const [activeWidgetId, setActiveWidgetId] = useState(
    widgets[0]?.config.id ?? '',
  )
  const [dragState, setDragState] = useState<CustomFeedWidgetDragState | null>(
    null,
  )
  const [editor, setEditor] = useState<CustomFeedWidgetEditorState | null>(null)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [libraryView, setLibraryView] =
    useState<CustomWidgetLibraryView>('recommended')
  const [recommendationTurns, setRecommendationTurns] = useState<
    TalkConversationTurnState[]
  >([])
  const [recommendationState, dispatchRecommendation] = useReducer(
    recommendationReducer,
    INITIAL_RECOMMENDATION_STATE,
  )
  const recommendations = recommendationState.recommendations
  const [recommendationBusy, setRecommendationBusy] = useState(false)
  const recommendationThreadIdRef = useRef<string | null>(null)
  const [recommendationStopBusy, setRecommendationStopBusy] = useState(false)
  const activeRecommendationRunIdRef = useRef<string | null>(null)
  const activeRecommendationTurnIdRef = useRef<string | null>(null)
  const processedRecommendationRequestIdsRef = useRef(new Set<string>())
  const [previewedConfig, setPreviewedConfig] =
    useState<CustomFeedWidgetConfig | null>(null)
  const [previewResult, setPreviewResult] =
    useState<CustomWidgetResult | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [loadingWidgetIds, setLoadingWidgetIds] = useState<Set<string>>(
    () => new Set(),
  )
  const [errorsByWidgetId, setErrorsByWidgetId] = useState<
    Record<string, string>
  >({})
  const [removedWidget, setRemovedWidget] =
    useState<RemovedCustomFeedWidget | null>(null)
  const [removedWidgetNoticeVisible, setRemovedWidgetNoticeVisible] =
    useState(false)
  const activeRefreshRunIdsRef = useRef(new Map<string, string>())
  const interactingWidgetIdsRef = useRef(new Set<string>())
  const refreshQueueRef = useRef<ReturnType<
    typeof createCustomWidgetRefreshQueue
  > | null>(null)
  const editorOpen = Boolean(editor || libraryOpen)
  const widgetsLoaded = loadedWidgetWorkspaceRoot === workspaceRoot
  const createDraftWidgetId = editor?.mode === 'create' ? editor.widgetId : null
  const savedEditorWidget = editor?.mode === 'edit'
    ? widgets.find((widget) => widget.config.id === editor.widgetId) ?? null
    : null
  const activeWidgets = useMemo(
    () =>
      widgetsLoaded
        ? widgets.filter((widget) => widget.boardId === activeBoardId)
        : [],
    [activeBoardId, widgets, widgetsLoaded],
  )
  const recommendationConnections = useMemo(
    () =>
      availableConnections.map((connection) => ({
        id: connection.id,
        name: connection.name,
        mcpServerName: getCustomWidgetMcpServerName(connection),
        description: connection.tools
          .map((tool) => tool.description.trim())
          .filter(Boolean)
          .join('\n'),
      })),
    [availableConnections],
  )
  const knownConnectionNames = useMemo(() => {
    const namesById = new Map<string, string>()

    for (const template of TALK_CUSTOM_WIDGET_TEMPLATES) {
      for (const requirement of template.connections) {
        for (const connectionId of requirement.candidateIds) {
          namesById.set(connectionId, requirement.name)
        }
      }
    }

    for (const connection of knownConnections) {
      namesById.set(connection.id, connection.name)
    }

    return namesById
  }, [knownConnections])
  const recommendationCatalogTemplates = useMemo(
    () =>
      TALK_CUSTOM_WIDGET_TEMPLATES.map((template) => ({
        id: template.id,
        name: template.name,
        description: template.description,
        connectionNames: template.connections.map((connection) => connection.name),
        featured: template.featured,
        searchTerms: template.searchTerms,
        instructions: template.instructions,
        display: template.display,
        sources: template.connections.map((connection) =>
          getCustomWidgetTemplateRecommendationSource(connection, availableConnections),
        ),
        sampleResult: template.sampleResult,
      })),
    [availableConnections],
  )

  useEffect(() => {
    setActiveWidgetId((current) =>
      activeWidgets.some((widget) => widget.config.id === current)
        ? current
        : (activeWidgets[0]?.config.id ?? ''),
    )
  }, [activeWidgets])

  useEffect(() => {
    let cancelled = false
    widgetsRef.current = []
    setWidgets([])
    setLoadedWidgetWorkspaceRoot(null)
    setWidgetStorageError('')

    void (async () => {
      try {
        const stored = await window.marble.loadTalkCustomWidgets({
          workspaceRoot,
        })
        const nextWidgets = removeTalkHardcodedWidgets(
          stored.initialized
            ? stored.widgets
            : loadTalkCustomFeedWidgets(window.localStorage, workspaceRoot),
        )
        await window.marble.saveTalkCustomWidgets({
          workspaceRoot,
          widgets: nextWidgets,
        })
        if (!stored.initialized) {
          clearTalkCustomFeedWidgetLocalStorage(
            window.localStorage,
            workspaceRoot,
          )
        }
        if (cancelled) {
          return
        }
        widgetsRef.current = nextWidgets
        setWidgets(nextWidgets)
        setLoadedWidgetWorkspaceRoot(workspaceRoot)
      } catch (error) {
        if (!cancelled) {
          setWidgetStorageError(
            error instanceof Error
              ? error.message
              : 'Could not load custom widgets from SQLite.',
          )
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [workspaceRoot])

  function releaseRecommendationConversation() {
    const runId = activeRecommendationRunIdRef.current
    const threadId = recommendationThreadIdRef.current
    activeRecommendationRunIdRef.current = null
    activeRecommendationTurnIdRef.current = null
    recommendationThreadIdRef.current = null
    void (async () => {
      try {
        if (runId) await window.marble.stopCodexRun(runId, {
          completeSilently: true,
          finalizeImmediately: true,
        })
      } finally {
        if (threadId) await window.marble.releaseTalkCustomWidgetBuilderThread({ threadId })
      }
    })().catch((error) => console.error('Unable to release the recommendation conversation.', error))
  }

  function resetRecommendations() {
    setRecommendationTurns([])
    dispatchRecommendation({ type: 'reset' })
    setRecommendationBusy(false)
    setRecommendationStopBusy(false)
  }

  function handleDismissLibrary() {
    setLibraryOpen(false)
    releaseRecommendationConversation()
    resetRecommendations()
  }

  const resetRecommendationState = useEffectEvent(resetRecommendations)
  const disposeRecommendations = useEffectEvent(releaseRecommendationConversation)

  useEffect(() => {
    resetRecommendationState()
    return () => disposeRecommendations()
  }, [workspaceRoot])

  useEffect(() => {
    const unsubscribe = window.marble.onCodexEvent((payload) => {
      if (
        payload.runId !== activeRecommendationRunIdRef.current ||
        !activeRecommendationTurnIdRef.current
      ) {
        return
      }
      if (payload.event.type === 'session.started' && payload.event.threadId) {
        recommendationThreadIdRef.current = payload.event.threadId
      }
      const activeTurnId = activeRecommendationTurnIdRef.current
      setRecommendationTurns((current) =>
        current.map((turn) =>
          turn.id === activeTurnId
            ? {
                ...turn,
                items: appendAgentStreamEvent(turn.items, payload.event, turn.eventCount),
                eventCount: turn.eventCount + 1,
              }
            : turn,
        ),
      )
    })
    return unsubscribe
  }, [])

  useEffect(() => window.marble.onTalkCustomWidgetToolCall((payload) => {
    if (payload.runId !== activeRecommendationRunIdRef.current) return
    // Electron validates and resolves catalog references before forwarding.
    if (payload.tool === 'append_widget_recommendation') {
      const append = payload.arguments as { recommendation: CustomWidgetRecommendation }
      dispatchRecommendation({
        type: 'append',
        requestId: payload.requestId,
        recommendation: append.recommendation,
      })
    } else if (payload.tool === 'update_widget_recommendations') {
      const update = payload.arguments as { recommendations: CustomWidgetRecommendation[] }
      dispatchRecommendation({
        type: 'replace',
        requestId: payload.requestId,
        recommendations: update.recommendations,
      })
    }
  }), [])

  useEffect(() => {
    const mutation = recommendationState.completedMutation
    if (
      !mutation ||
      processedRecommendationRequestIdsRef.current.has(mutation.requestId)
    ) {
      return
    }
    processedRecommendationRequestIdsRef.current.add(mutation.requestId)
    void window.marble.respondTalkCustomWidgetToolCall({
      requestId: mutation.requestId,
      success: mutation.success,
      contentItems: mutation.contentItems,
    })
  }, [recommendationState.completedMutation])

  useEffect(() => {
    onEditorOpenChange(editorOpen)
    return () => onEditorOpenChange(false)
  }, [editorOpen, onEditorOpenChange])

  useEffect(() => {
    const activeRunIds = activeRefreshRunIdsRef.current
    return () => {
      const runIds = Array.from(activeRunIds.values())
      activeRunIds.clear()
      for (const runId of runIds) {
        void window.marble.stopCodexRun(runId, {
          completeSilently: true,
          finalizeImmediately: true,
        })
      }
    }
  }, [])

  useEffect(() => {
    if (!removedWidget) {
      return
    }

    const fadeTimer = window.setTimeout(() => {
      setRemovedWidgetNoticeVisible(false)
    }, REMOVED_WIDGET_NOTICE_DURATION_MS)
    const dismissTimer = window.setTimeout(() => {
      setRemovedWidget(null)
    }, REMOVED_WIDGET_NOTICE_DURATION_MS + REMOVED_WIDGET_NOTICE_FADE_MS)

    return () => {
      window.clearTimeout(fadeTimer)
      window.clearTimeout(dismissTimer)
    }
  }, [removedWidget])

  const persistWidgets = useCallback(
    async (nextWidgets: CustomFeedWidgetInstance[]) => {
      try {
        await window.marble.saveTalkCustomWidgets({
          workspaceRoot,
          widgets: nextWidgets,
        })
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Could not save custom widgets to SQLite.'
        setWidgetStorageError(message)
      }
    },
    [workspaceRoot],
  )

  const commitWidgets = useCallback(
    (nextWidgets: CustomFeedWidgetInstance[]) => {
      widgetsRef.current = nextWidgets
      setWidgets(nextWidgets)
      void persistWidgets(nextWidgets)
    },
    [persistWidgets],
  )

  function activateWidget(widgetId: string) {
    setActiveWidgetId(widgetId)
    onActivate()
  }

  function setWidgetLoading(widgetId: string, loading: boolean) {
    setLoadingWidgetIds((current) => {
      const next = new Set(current)
      if (loading) {
        next.add(widgetId)
      } else {
        next.delete(widgetId)
      }
      return next
    })
  }

  const runRefresh = useCallback(
    async (
      config: CustomFeedWidgetConfig,
      mode: 'saved' | 'preview',
      runId: string = crypto.randomUUID(),
    ) => {
      const previousRunId = beginCustomWidgetRun(
        activeRefreshRunIdsRef.current,
        config.id,
        runId,
      )
      setWidgetLoading(config.id, true)
      if (mode === 'preview') {
        setPreviewing(true)
        setPreviewError('')
      } else {
        setErrorsByWidgetId((current) => ({ ...current, [config.id]: '' }))
      }

      function recordFailure(message: string) {
        if (!isCurrentCustomWidgetRun(activeRefreshRunIdsRef.current, config.id, runId)) return
        if (mode === 'preview') {
          setPreviewError(message)
        } else {
          commitWidgets(
            updateWidgetInstance(
              widgetsRef.current,
              config.id,
              (instance) => ({
                ...instance,
                refreshState: {
                  ...instance.refreshState,
                  pauseReason: message,
                },
              }),
            ),
          )
        }
      }

      try {
        if (previousRunId && previousRunId !== runId) {
          await window.marble.stopCodexRun(previousRunId, {
            completeSilently: true,
            finalizeImmediately: true,
          })
        }
        if (
          !isCurrentCustomWidgetRun(
            activeRefreshRunIdsRef.current,
            config.id,
            runId,
          )
        ) {
          throw new Error('This widget run was replaced by a newer request.')
        }
        const connections = resolveCustomWidgetConnections(
          config,
          availableConnections,
          knownConnectionNames,
        )
        const execution = await window.marble.refreshTalkCustomFeedWidget({
          runId,
          instructions: config.instructions,
          connections,
          display: config.display,
        })
        if (
          !isCurrentCustomWidgetRun(
            activeRefreshRunIdsRef.current,
            config.id,
            runId,
          )
        ) {
          return execution
        }
        if (execution.cancelled) {
          return execution
        }
        if (!execution.result) {
          // Preview prose already appears in the builder conversation and may
          // ask for a missing choice rather than describe an execution error.
          if (mode === 'saved') recordFailure(execution.assistantMessage)
          return execution
        }
        if (mode === 'preview') {
          setPreviewedConfig(config)
          setPreviewResult(execution.result)
        } else {
          const nextWidgets = updateWidgetInstance(
            widgetsRef.current,
            config.id,
            (instance) => ({
              ...instance,
              result: execution.result,
              refreshState: createCustomWidgetRefreshState(new Date().toISOString(), instance.refreshState.intervalMinutes),
            }),
          )
          commitWidgets(nextWidgets)
        }
        return execution
      } catch (refreshError) {
        const message =
          refreshError instanceof Error
            ? refreshError.message
            : 'Could not refresh this widget.'
        recordFailure(message)
        throw refreshError
      } finally {
        if (
          finishCustomWidgetRun(
            activeRefreshRunIdsRef.current,
            config.id,
            runId,
          )
        ) {
          setWidgetLoading(config.id, false)
          if (mode === 'preview') {
            setPreviewing(false)
          }
        }
      }
    },
    [availableConnections, commitWidgets, knownConnectionNames],
  )

  const handleInteractionActiveChange = useCallback((widgetId: string, active: boolean) => {
    if (active) {
      interactingWidgetIdsRef.current.add(widgetId)
    } else {
      interactingWidgetIdsRef.current.delete(widgetId)
    }
    refreshQueueRef.current?.wake()
  }, [])

  useEffect(() => {
    const queue = createCustomWidgetRefreshQueue()
    refreshQueueRef.current = queue
    window.addEventListener('focus', queue.wake)
    return () => {
      queue.dispose()
      refreshQueueRef.current = null
      window.removeEventListener('focus', queue.wake)
    }
  }, [])

  useEffect(() => {
    refreshQueueRef.current?.update({
      getCandidates: () => {
        if (!widgetsLoaded || widgetStorageError) return []
        const availableConnectionIds = new Set(availableConnections.map((connection) => connection.id))
        return widgetsRef.current
          .filter((widget) =>
            !getWidgetProviderSetupMessage(widget.config.connectionIds, availableConnections) &&
            (connectionsReady || widget.config.connectionIds.every((id) => availableConnectionIds.has(id))) &&
            widget.config.id !== editor?.widgetId &&
            !interactingWidgetIdsRef.current.has(widget.config.id) &&
            widget.refreshState.pauseReason === null &&
            !activeRefreshRunIdsRef.current.has(widget.config.id),
          )
          .map((widget) => ({
            id: widget.config.id,
            dueAt: widget.refreshState.nextRefreshAt === null
              ? 0
              : Date.parse(widget.refreshState.nextRefreshAt),
          }))
      },
      run: async (widgetId) => {
        const widget = widgetsRef.current.find((item) => item.config.id === widgetId)
        if (!widget) return
        // Reserve this interval before starting. Cancellation or closing the
        // app mid-run must not repeatedly start the same overdue attempt.
        commitWidgets(
          updateWidgetInstance(widgetsRef.current, widgetId, (instance) => ({
            ...instance,
            refreshState: createCustomWidgetRefreshState(
              new Date().toISOString(),
              instance.refreshState.intervalMinutes,
            ),
          })),
        )
        return runRefresh(widget.config, 'saved')
      },
    })
  }, [
    availableConnections, commitWidgets, connectionsReady, editor, loadingWidgetIds,
    runRefresh, widgets, widgetsLoaded, widgetStorageError,
  ])

  useEffect(() => {
    if (!dragState) {
      return
    }

    const activeDrag = dragState

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerId !== activeDrag.pointerId) {
        return
      }

      const board = boardRef.current
      if (!board) {
        return
      }

      const savedInstance = widgetsRef.current.find(
        (instance) => instance.config.id === activeDrag.widgetId,
      )
      const isCreateDraft = createDraftWidgetId === activeDrag.widgetId
      if (!isCreateDraft && !savedInstance) {
        return
      }
      const moved =
        Math.abs(event.clientX - activeDrag.startClientX) > 4 ||
        Math.abs(event.clientY - activeDrag.startClientY) > 4
      const position = clampTalkCustomFeedWidgetPosition(
        {
          x: activeDrag.originX + (event.clientX - activeDrag.startClientX),
          y: activeDrag.originY + (event.clientY - activeDrag.startClientY),
        },
        board.clientWidth,
        board.clientHeight,
        activeDrag.height,
        activeDrag.width,
      )

      if (isCreateDraft) {
        onBoardTransferCancel()
        setEditor((current) =>
          current?.mode === 'create' && current.widgetId === activeDrag.widgetId
            ? { ...current, draftPosition: position }
            : current,
        )
        return
      }

      if (moved) {
        onBoardTransferDragMove({
          itemId: activeDrag.widgetId,
          clientX: event.clientX,
          clientY: event.clientY,
        })
      } else {
        onBoardTransferCancel()
      }

      const nextWidgets = updateWidgetInstance(
        widgetsRef.current,
        activeDrag.widgetId,
        (instance) => ({ ...instance, position }),
      )
      widgetsRef.current = nextWidgets
      setWidgets(nextWidgets)
    }

    function handlePointerUp(event: PointerEvent) {
      if (event.pointerId !== activeDrag.pointerId) {
        return
      }

      const isCreateDraft = createDraftWidgetId === activeDrag.widgetId
      const moved =
        Math.abs(event.clientX - activeDrag.startClientX) > 4 ||
        Math.abs(event.clientY - activeDrag.startClientY) > 4
      const destinationBoardId =
        event.type === 'pointerup' && moved && !isCreateDraft
          ? onBoardTransferDrop(event.clientX, event.clientY)
          : (onBoardTransferCancel(), null)

      setDragState(null)
      if (isCreateDraft) {
        return
      }

      const movedInstance = widgetsRef.current.find(
        (instance) => instance.config.id === activeDrag.widgetId,
      )
      if (destinationBoardId && movedInstance) {
        const sourceBoardId = movedInstance.boardId
        const originalPosition = {
          x: activeDrag.originX,
          y: activeDrag.originY,
        }
        const moveWidget = (boardId: string) =>
          updateWidgetInstance(
            widgetsRef.current,
            activeDrag.widgetId,
            (instance) => ({
              ...instance,
              boardId,
              position: originalPosition,
            }),
          )
        commitWidgets(moveWidget(destinationBoardId))
        onBoardTransferComplete({
          destinationBoardId,
          itemLabel: movedInstance.config.name,
          onUndo: () => {
            commitWidgets(moveWidget(sourceBoardId))
          },
        })
      } else if (movedInstance && moved) {
        void persistWidgets(widgetsRef.current)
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
    boardRef,
    createDraftWidgetId,
    dragState,
    commitWidgets,
    persistWidgets,
    onBoardTransferCancel,
    onBoardTransferComplete,
    onBoardTransferDragMove,
    onBoardTransferDrop,
  ])

  function handlePointerDown(
    widgetId: string,
    position: CustomFeedWidgetPosition,
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    const widget = event.currentTarget.closest<HTMLElement>('[data-widget-id]')!
    event.currentTarget.setPointerCapture(event.pointerId)
    activateWidget(widgetId)
    setDragState({
      widgetId,
      pointerId: event.pointerId,
      originX: widget.parentElement!.offsetLeft,
      originY: position.y,
      startClientX: event.clientX,
      startClientY: event.clientY,
      width: widget.offsetWidth,
      height: widget.offsetHeight,
    })
  }

  function handleToggleExpanded(widgetId: string) {
    const current = getDisplayState(displayStates, widgetId)
    activateWidget(widgetId)
    setDisplayStates((states) => ({
      ...states,
      [widgetId]: { ...current, expanded: !current.expanded },
    }))
  }

  function handleToggleMinimized(widgetId: string) {
    const instance = widgetsRef.current.find(
      (widget) => widget.config.id === widgetId,
    )
    if (!instance) {
      return
    }

    activateWidget(widgetId)
    commitWidgets(
      updateWidgetInstance(widgetsRef.current, widgetId, (widget) => ({
        ...widget,
        minimized: !widget.minimized,
      })),
    )
    if (!instance.minimized) {
      setDisplayStates((states) => ({
        ...states,
        [widgetId]: { expanded: false },
      }))
    }
  }

  function resetPreview() {
    setPreviewedConfig(null)
    setPreviewResult(null)
    setPreviewError('')
  }

  function openEditor(
    mode: CustomFeedWidgetEditorMode,
    instance: CustomFeedWidgetInstance,
    recommendationHandoff?: CustomWidgetRecommendationHandoff,
  ) {
    activateWidget(instance.config.id)
    setLibraryOpen(false)
    setDisplayStates((states) => ({
      ...states,
      [instance.config.id]: DEFAULT_DISPLAY_STATE,
    }))
    setEditor({
      mode,
      recommendationHandoff,
      widgetId: instance.config.id,
      draft: {
        ...instance.config,
        connectionIds: [...instance.config.connectionIds],
      },
      draftPosition: mode === 'create' ? instance.position : null,
    })
    resetPreview()
  }

  function handleAddWidget() {
    if (editor || libraryOpen) {
      return
    }
    setLibraryOpen(true)
  }

  function beginCreatingWidget(
    template: TalkCustomWidgetTemplate | null,
    connectionIds: string[],
  ) {
    const board = boardRef.current
    if (!board) {
      return
    }

    const id = crypto.randomUUID()
    const position = getNewWidgetPosition(activeWidgets.length, board)
    const draft = template
      ? createTalkCustomFeedWidgetFromTemplate(
          template,
          connectionIds,
          id,
          position,
          activeBoardId,
        )
      : createTalkBlankCustomFeedWidget(id, position, activeBoardId)
    openEditor('create', draft)
  }

  function beginCreatingRecommendedWidget(
    recommendation: CustomWidgetRecommendation,
    connectionIds: string[],
  ) {
    const board = boardRef.current
    if (!board) {
      return
    }

    const id = crypto.randomUUID()
    const position = getNewWidgetPosition(activeWidgets.length, board)
    const template = recommendation.templateId
      ? getTalkCustomWidgetTemplate(recommendation.templateId)
      : null
    if (recommendation.templateId && !template) {
      throw new Error('The recommended widget template is no longer available.')
    }
    const draft = template
      ? createTalkCustomFeedWidgetFromTemplate(
          template,
          connectionIds,
          id,
          position,
          activeBoardId,
        )
      : createTalkCustomFeedWidgetFromRecommendation(
          recommendation,
          connectionIds,
          id,
          position,
          activeBoardId,
        )
    releaseRecommendationConversation()
    setRecommendationBusy(false)
    setRecommendationStopBusy(false)
    openEditor(
      'create',
      draft,
      createWidgetRecommendationHandoff(
        recommendation,
        recommendationTurns,
      ),
    )
  }

  async function handleRecommendationSubmit(
    message: string,
  ) {
    if (recommendationBusy || recommendationStopBusy || activeRecommendationRunIdRef.current) {
      return
    }

    const turnId = crypto.randomUUID()
    const turn: TalkConversationTurnState = {
      id: turnId,
      prompt: message,
      displayAttachments: [],
      status: 'running',
      items: [],
      eventCount: 0,
      error: '',
    }
    setRecommendationTurns((current) => [...current, turn])
    setRecommendationBusy(true)
    const runId = crypto.randomUUID()
    activeRecommendationRunIdRef.current = runId
    activeRecommendationTurnIdRef.current = turnId

    try {
      const result = await window.marble.recommendTalkCustomWidgets({
        runId,
        connectedConnections: recommendationConnections,
        catalogTemplates: recommendationCatalogTemplates,
        threadId: recommendationThreadIdRef.current,
        recommendations,
        message,
      })
      if (activeRecommendationRunIdRef.current !== runId) {
        await window.marble.releaseTalkCustomWidgetBuilderThread({ threadId: result.threadId })
        return
      }
      const previousThreadId = recommendationThreadIdRef.current
      recommendationThreadIdRef.current = result.threadId
      if (previousThreadId && previousThreadId !== result.threadId) {
        await window.marble.releaseTalkCustomWidgetBuilderThread({ threadId: previousThreadId })
      }
      setRecommendationTurns((current) =>
        current.map((currentTurn) =>
          currentTurn.id === turnId
            ? {
                ...currentTurn,
                status: 'completed',
              }
            : currentTurn,
        ),
      )
    } catch (recommendationFailure) {
      const error =
        recommendationFailure instanceof Error
          ? recommendationFailure.message
          : 'Marble could not update these recommendations.'
      if (activeRecommendationRunIdRef.current !== runId) {
        return
      }
      setRecommendationTurns((current) =>
        current.map((currentTurn) =>
          currentTurn.id === turnId
            ? { ...currentTurn, status: 'failed', error }
            : currentTurn,
        ),
      )
    } finally {
      if (activeRecommendationRunIdRef.current === runId) {
        activeRecommendationRunIdRef.current = null
        activeRecommendationTurnIdRef.current = null
        setRecommendationBusy(false)
      }
    }
  }

  async function handleRecommendationStop() {
    const runId = activeRecommendationRunIdRef.current
    if (!runId || recommendationStopBusy) return
    setRecommendationStopBusy(true)
    try {
      await window.marble.stopCodexRun(runId, {
        completeSilently: true,
        finalizeImmediately: true,
      })
    } finally {
      if (!activeRecommendationRunIdRef.current || activeRecommendationRunIdRef.current === runId) {
        setRecommendationStopBusy(false)
      }
    }
  }

  function handleEditWidget(instance: CustomFeedWidgetInstance) {
    openEditor('edit', instance)
  }

  function handleCancelEditor() {
    if (editor) {
      const runId = cancelCustomWidgetRun(
        activeRefreshRunIdsRef.current,
        editor.widgetId,
      )
      if (runId) {
        void window.marble.stopCodexRun(runId, {
          completeSilently: true,
          finalizeImmediately: true,
        })
        setWidgetLoading(editor.widgetId, false)
      }
    }

    setPreviewing(false)
    setEditor(null)
    resetPreview()
  }

  function handleBackToLibrary() {
    handleCancelEditor()
    setLibraryOpen(true)
  }

  function handleBrowseConnections() {
    setLibraryOpen(false)
    onBrowseConnections()
  }

  async function handleWorkshopPreview(
    draft: CustomFeedWidgetConfig,
    runId: string,
  ) {
    const config = {
      ...draft,
      name: draft.name.trim(),
      instructions: draft.instructions.trim(),
      connectionIds: [...draft.connectionIds],
    }
    setEditor((current) =>
      current?.widgetId === config.id ? { ...current, draft: config } : current,
    )
    return runRefresh(config, 'preview', runId)
  }

  function handleSaveEditor() {
    if (!editor) {
      return
    }

    const matchingPreviewResult =
      previewResult &&
      sameCustomWidgetDataRequest(editor.draft, previewedConfig)
        ? previewResult
        : null

    if (editor.mode === 'create') {
      if (!editor.draftPosition || !matchingPreviewResult) {
        return
      }

      commitWidgets([
        ...widgetsRef.current,
        {
          boardId: activeBoardId,
          minimized: false,
          config: editor.draft,
          result: matchingPreviewResult,
          refreshState: createCustomWidgetRefreshState(new Date().toISOString()),
          position: editor.draftPosition,
        },
      ])
    } else {
      commitWidgets(
        updateWidgetInstance(
          widgetsRef.current,
          editor.widgetId,
          (instance) => ({
            ...instance,
            config: editor.draft,
            result: matchingPreviewResult ?? (
              instance.result?.display === editor.draft.display
                ? instance.result
                : null
            ),
            refreshState: matchingPreviewResult
              ? createCustomWidgetRefreshState(new Date().toISOString(), instance.refreshState.intervalMinutes)
              : instance.refreshState,
          }),
        ),
      )
    }

    setEditor(null)
    resetPreview()
  }

  function handleRemoveWidget(instance: CustomFeedWidgetInstance) {
    const index = widgetsRef.current.findIndex(
      (widget) => widget.config.id === instance.config.id,
    )
    if (index < 0) {
      return
    }

    if (editor?.widgetId === instance.config.id) {
      handleCancelEditor()
    }
    const runId = cancelCustomWidgetRun(activeRefreshRunIdsRef.current, instance.config.id)
    if (runId) {
      setWidgetLoading(instance.config.id, false)
      void window.marble.stopCodexRun(runId, { completeSilently: true, finalizeImmediately: true })
    }
    commitWidgets(
      widgetsRef.current.filter(
        (widget) => widget.config.id !== instance.config.id,
      ),
    )
    setRemovedWidget({ instance, index })
    setRemovedWidgetNoticeVisible(true)
  }

  function handleRestoreWidget() {
    if (!removedWidget) {
      return
    }

    const nextWidgets = [...widgetsRef.current]
    nextWidgets.splice(
      Math.min(removedWidget.index, nextWidgets.length),
      0,
      removedWidget.instance,
    )
    commitWidgets(nextWidgets)
    setRemovedWidget(null)
  }

  function handleOpenUrl(widgetId: string, url: string) {
    activateWidget(widgetId)
    void window.marble.openExternalUrl(url).catch((openError) => {
      setErrorsByWidgetId((current) => ({
        ...current,
        [widgetId]:
          openError instanceof Error
            ? openError.message
            : 'Could not open this link.',
      }))
    })
  }

  async function handleAskWidget(
    config: CustomFeedWidgetConfig,
    result: CustomWidgetResult,
    selections: CustomWidgetSelection[],
    question: string,
    history: CustomWidgetQuestionHistoryTurn[],
    runId: string,
  ) {
    const response = await window.marble.askTalkCustomWidget({
      runId,
      widgetName: config.name,
      instructions: config.instructions,
      connections: resolveCustomWidgetConnections(
        config,
        availableConnections,
        knownConnectionNames,
      ),
      result,
      selections,
      history,
      question,
    })
    return response.answer
  }

  async function handleContinueAsTask(
    config: CustomFeedWidgetConfig,
    result: CustomWidgetResult,
    selections: CustomWidgetSelection[],
    history: CustomWidgetQuestionHistoryTurn[],
    existingTaskCardId: string | null,
  ) {
    return onContinueAsTask(
      {
        widgetId: config.id,
        widgetName: config.name,
        instructions: config.instructions,
        connections: resolveCustomWidgetConnections(
          config,
          availableConnections,
          knownConnectionNames,
        ),
        result,
        selections,
        history,
      },
      existingTaskCardId,
    )
  }

  if (widgetStorageError) {
    throw new Error(widgetStorageError)
  }

  const createDraftInstance =
    editor?.mode === 'create' && editor.draftPosition
      ? {
          boardId: activeBoardId,
          minimized: false,
          config: editor.draft,
          result: previewResult,
          refreshState: createCustomWidgetRefreshState(),
          position: editor.draftPosition,
        }
      : null
  const displayedInstances = createDraftInstance
    ? [...activeWidgets, createDraftInstance]
    : activeWidgets

  return (
    <>
      {displayedInstances.map((instance) => {
        const isEditedWidget = editor?.widgetId === instance.config.id
        const displayedResult =
          isEditedWidget && previewResult ? previewResult : instance.result
        const resultConfig =
          isEditedWidget && previewedConfig
            ? previewedConfig
            : instance.config
        const displayedConfig =
          editor?.widgetId === instance.config.id &&
          displayedResult?.display === editor.draft.display
            ? {
                ...resultConfig,
                name: editor.draft.name,
                layout: editor.draft.layout,
              }
            : resultConfig
        const displayState = getDisplayState(displayStates, instance.config.id)
        const widgetWidth = getTalkCustomFeedWidgetWidth(displayedResult)
        const inset = TALK_CUSTOM_FEED_WIDGET_INSET_PX
        const primaryConnection =
          displayedConfig.connectionIds.length === 1
            ? availableConnections.find(
                (connection) =>
                  connection.id === displayedConfig.connectionIds[0],
              ) ?? null
            : null

        return (
          <div
            key={instance.config.id}
            data-talk-board-widget="true"
            className="absolute transition-[left,top] duration-300"
            style={{
              width: widgetWidth,
              maxWidth: `calc(100% - ${inset * 2}px)`,
              left: `max(${inset}px, min(${instance.position.x}px, calc(100% - ${widgetWidth + inset}px)))`,
              top: instance.position.y,
              zIndex:
                active && activeWidgetId === instance.config.id ? 34 : 30,
              ...surfaceStyle,
              opacity: hidden ? 0 : surfaceStyle.opacity,
              pointerEvents: interactive && !hidden ? undefined : 'none',
              transition:
                dragState?.widgetId === instance.config.id
                  ? 'none'
                  : `left 300ms ease, top 300ms ease, ${surfaceTransition}`,
            }}
          >
            <TalkCustomFeedWidget
              config={displayedConfig}
              result={displayedResult}
              primaryConnection={primaryConnection}
              minimized={instance.minimized}
              expanded={displayState.expanded}
              preview={Boolean(isEditedWidget && previewResult)}
              loading={loadingWidgetIds.has(instance.config.id)}
              error={errorsByWidgetId[instance.config.id] ?? ''}
              providerSetupMessage={getWidgetProviderSetupMessage(displayedConfig.connectionIds, availableConnections)}
              refreshPauseReason={instance.refreshState.pauseReason}
              refreshIntervalMinutes={instance.refreshState.intervalMinutes}
              onRefreshIntervalChange={(intervalMinutes) => {
                commitWidgets(
                  updateWidgetInstance(widgetsRef.current, instance.config.id, (widget) => ({
                    ...widget,
                    refreshState: changeCustomWidgetRefreshInterval(
                      widget.refreshState, intervalMinutes, new Date().toISOString(),
                    ),
                  })),
                )
              }}
              disabled={!interactive || Boolean(editor)}
              listToggleDisabled={!interactive}
              dragging={dragState?.widgetId === instance.config.id}
              onRefresh={() => {
                void runRefresh(
                  instance.config,
                  'saved',
                ).catch(() => undefined)
              }}
              onEdit={() => handleEditWidget(instance)}
              onToggleExpanded={() =>
                handleToggleExpanded(instance.config.id)
              }
              onToggleMinimized={() =>
                handleToggleMinimized(instance.config.id)
              }
              onRemove={() => handleRemoveWidget(instance)}
              onOpenUrl={(url) => handleOpenUrl(instance.config.id, url)}
              onActivate={() => activateWidget(instance.config.id)}
              onInteractionActiveChange={handleInteractionActiveChange}
              onAsk={(selections, question, history, runId) =>
                displayedResult
                  ? handleAskWidget(
                      displayedConfig,
                      displayedResult,
                      selections,
                      question,
                      history,
                      runId,
                    )
                  : Promise.reject(
                      new Error('Refresh this widget before asking about it.'),
                    )
              }
              onContinueAsTask={(selections, history, existingTaskCardId) =>
                displayedResult
                  ? handleContinueAsTask(
                      displayedConfig,
                      displayedResult,
                      selections,
                      history,
                      existingTaskCardId,
                    )
                  : Promise.reject(
                      new Error('Refresh this widget before continuing as a task.'),
                    )
              }
              onPointerDown={(event) =>
                handlePointerDown(instance.config.id, instance.position, event)
              }
            />
          </div>
        )
      })}

      {removedWidget ? (
        <div
          className="absolute bottom-24 left-7 z-40 flex items-center gap-3 rounded-2xl border border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)] px-4 py-3 text-[11px] font-medium text-[color:var(--talk-widget-body-text)] shadow-[0_16px_34px_var(--talk-foreground-shadow)] backdrop-blur-2xl"
          style={{
            ...surfaceStyle,
            opacity: removedWidgetNoticeVisible ? surfaceStyle.opacity : 0,
            pointerEvents: removedWidgetNoticeVisible ? undefined : 'none',
          }}
        >
          {removedWidget.instance.config.name} removed
          <button
            type="button"
            onClick={handleRestoreWidget}
            className="rounded-full bg-[color:var(--talk-accent-soft)] px-3 py-1.5 font-semibold text-[color:var(--talk-widget-heading-text)] transition hover:bg-[color:var(--talk-tool-button-background-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)]"
          >
            Undo
          </button>
        </div>
      ) : null}

      {!editor && !libraryOpen ? (
        <button
          type="button"
          disabled={!interactive || hidden}
          onClick={handleAddWidget}
          className="absolute bottom-24 right-7 z-40 inline-flex h-10 items-center gap-2 rounded-full border border-[color:var(--talk-widget-border)] bg-[color:var(--talk-widget-background)] px-4 text-[12px] font-semibold text-[color:var(--talk-widget-heading-text)] shadow-[0_14px_32px_var(--talk-foreground-shadow)] backdrop-blur-2xl transition hover:bg-[color:var(--talk-tool-button-background-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-ring)] disabled:pointer-events-none"
          style={{
            ...surfaceStyle,
            opacity: hidden ? 0 : surfaceStyle.opacity,
          }}
          data-testid="talk-add-widget"
        >
          <Plus className="size-4" />
          Add widget
        </button>
      ) : null}

      {libraryOpen && interactive ? (
        <TalkCustomFeedWidgetLibrary
          view={libraryView}
          recommendationTurns={recommendationTurns}
          recommendations={recommendations}
          recommendationBusy={recommendationBusy}
          availableConnections={availableConnections}
          onViewChange={setLibraryView}
          onRecommendationSubmit={(message) =>
            void handleRecommendationSubmit(message)
          }
          onRecommendationStop={() => void handleRecommendationStop()}
          recommendationStopBusy={recommendationStopBusy}
          appearanceMode={appearanceMode}
          workspaceFiles={workspaceFiles}
          onSelectRecommendation={beginCreatingRecommendedWidget}
          onSelectTemplate={(template, connectionIds) =>
            beginCreatingWidget(template, connectionIds)
          }
          onCreateBlank={() => beginCreatingWidget(null, [])}
          connectionActions={connectionActions}
          onBrowseConnections={handleBrowseConnections}
          onDismiss={handleDismissLibrary}
        />
      ) : null}

      {editor && interactive ? (
        <TalkCustomFeedWidgetWorkshop
          key={editor.widgetId}
          recommendationHandoff={editor.recommendationHandoff}
          mode={editor.mode}
          draft={editor.draft}
          appearanceMode={appearanceMode}
          availableConnections={availableConnections}
          connectionActions={connectionActions}
          workspaceFiles={workspaceFiles}
          previewedConfig={previewedConfig}
          previewResult={previewResult}
          savedConfig={savedEditorWidget?.config ?? null}
          savedResult={savedEditorWidget?.result ?? null}
          previewing={previewing}
          error={previewError}
          onChange={(config) => {
            if (!sameCustomWidgetDataRequest(editor.draft, config)) {
              const runId = cancelCustomWidgetRun(
                activeRefreshRunIdsRef.current,
                editor.widgetId,
              )
              if (runId) {
                void window.marble.stopCodexRun(runId, {
                  completeSilently: true,
                  finalizeImmediately: true,
                })
                setPreviewing(false)
                setWidgetLoading(editor.widgetId, false)
              }
            }
            setEditor({ ...editor, draft: config })
            setPreviewError('')
          }}
          onPreview={handleWorkshopPreview}
          onSave={handleSaveEditor}
          onBack={editor.mode === 'create' ? handleBackToLibrary : null}
          onCancel={handleCancelEditor}
        />
      ) : null}
    </>
  )
}
