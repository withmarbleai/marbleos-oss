import { useCallback, useEffect, useRef, useState } from 'react'
import {
  attachTalkTaskDiscussion,
  createTalkTaskContext,
  extendTalkTaskContext,
  hydrateTalkTaskDiscussion,
} from '../../prompts/talk-task-context'
import { cancelHallwayGeneration } from './cancel-generation'
import {
  INITIAL_HALLWAY_INTENTIONS,
  type HallwayActionPanelState,
  type HallwayTaskDraft,
  hallwayDocumentToIntentions,
  hallwayIntentionsToDocument,
  type HallwayIntentionItem,
  type HallwayIntentionsDocument,
} from './model'

type HallwayHistoryTurn = {
  id: string
  role: 'user' | 'marble'
  text: string
}

type HallwayFocusedPanelContext = NonNullable<
  GenerateHallwayReplyInput['focusedPanel']
>

type OpenActionPanelOptions = {
  taskContext?: TalkTaskContext
}

type UseHallwayControllerOptions = {
  workspaceRoot: string | null
  workspaceContext: GenerateAppWorkflowInput['workspaceContext']
  memoryContext: MarbleMemoryContext
  availableTools: TalkModeAmbientAvailableTool[]
  onSubmitStart: () => void
  onReply: (
    reply: string,
    options?: { keepCaptionVisible?: boolean },
  ) => void
  onError: (error: unknown) => void
  onRestoreInput: (input: string) => void
  onFinish: () => void
  onFocusIntention?: (
    intention: HallwayIntentionItem,
    options: OpenActionPanelOptions,
  ) => boolean
}

function buildFocusedPanelContext(
  actionPanel: HallwayActionPanelState | null,
): HallwayFocusedPanelContext | undefined {
  if (!actionPanel) {
    return undefined
  }

  const panel =
    actionPanel.status === 'ready' || actionPanel.status === 'running'
      ? actionPanel.panel
      : null

  return {
    focusedIntentionId: actionPanel.intention.id,
    ...(panel
      ? {
          panelTitle: panel.panelTitle,
          ...(panel.timingLine ? { timingLine: panel.timingLine } : {}),
          holdingLine: panel.holdingLine,
          firstStep: panel.firstStep,
          doingSummary: panel.doingSummary,
        }
      : {}),
  }
}

function replaceIntentionTaskDraft(
  intentions: HallwayIntentionItem[],
  intentionId: string,
  taskDraft: HallwayTaskDraft,
  taskContext?: TalkTaskContext,
) {
  return intentions.map((intention) =>
    intention.id === intentionId
      ? {
          ...intention,
          taskDraft,
          ...(taskContext ? { taskContext } : {}),
        }
      : intention,
  )
}

function getAddedIntentionIds(
  previousDocument: HallwayIntentionsDocument,
  nextDocument: HallwayIntentionsDocument,
) {
  const previousIds = new Set(previousDocument.intentionOrder)
  return nextDocument.intentionOrder.filter((id) => !previousIds.has(id))
}

export function useHallwayController({
  workspaceRoot,
  workspaceContext,
  memoryContext,
  availableTools,
  onSubmitStart,
  onReply,
  onError,
  onRestoreInput,
  onFinish,
  onFocusIntention,
}: UseHallwayControllerOptions) {
  const historyRef = useRef<HallwayHistoryTurn[]>([])
  const actionPanelRequestIdRef = useRef(0)
  const [intentions, setIntentions] = useState<HallwayIntentionItem[]>(
    INITIAL_HALLWAY_INTENTIONS,
  )
  const [actionPanel, setActionPanel] =
    useState<HallwayActionPanelState | null>(null)
  const [persistenceError, setPersistenceError] = useState('')

  useEffect(() => {
    historyRef.current = []
    actionPanelRequestIdRef.current += 1
    cancelHallwayGeneration()
    setActionPanel(null)

    if (!workspaceRoot) {
      setIntentions(INITIAL_HALLWAY_INTENTIONS)
      setPersistenceError('')
      return
    }

    let cancelled = false
    setIntentions(INITIAL_HALLWAY_INTENTIONS)
    setPersistenceError('')

    window.marble
      .loadHallwayIntentions({ workspaceRoot })
      .then(({ document }) => {
        if (cancelled) {
          return
        }

        if (document) {
          setIntentions(hallwayDocumentToIntentions(document))
        }
        setPersistenceError('')
      })
      .catch((error) => {
        if (cancelled) {
          return
        }

        setIntentions(INITIAL_HALLWAY_INTENTIONS)
        setPersistenceError(
          'Marble could not load saved Hallway intentions for this workspace.',
        )
        console.warn('Unable to load Hallway intentions.', {
          workspaceRoot,
          message: error instanceof Error ? error.message : String(error),
        })
      })

    return () => {
      cancelled = true
      actionPanelRequestIdRef.current += 1
      cancelHallwayGeneration()
    }
  }, [workspaceRoot])

  const saveIntentions = useCallback(
    async (nextIntentions: HallwayIntentionItem[]) => {
      let nextDocument = hallwayIntentionsToDocument(nextIntentions)

      if (workspaceRoot) {
        try {
          const saveResult = await window.marble.saveHallwayIntentions({
            workspaceRoot,
            document: nextDocument,
          })
          nextDocument = saveResult.document
          setPersistenceError('')
        } catch (saveError) {
          setPersistenceError(
            'Marble could not save Hallway intentions. Current changes may not reopen after restart.',
          )
          console.warn('Unable to save Hallway intentions.', {
            workspaceRoot,
            message:
              saveError instanceof Error ? saveError.message : String(saveError),
          })
          throw saveError
        }
      }

      const normalizedIntentions = hallwayDocumentToIntentions(nextDocument)
      setIntentions(normalizedIntentions)
      return normalizedIntentions
    },
    [workspaceRoot],
  )

  const removeIntention = useCallback(
    async (intentionId: string) => {
      const nextIntentions = intentions.filter(
        (intention) => intention.id !== intentionId,
      )
      if (nextIntentions.length === intentions.length) {
        return false
      }

      const savedIntentions = await saveIntentions(nextIntentions)
      const removed = !savedIntentions.some(
        (intention) => intention.id === intentionId,
      )
      if (removed) {
        console.info('[hallway-mode] Removed task-converted Holding intention.', {
          intentionId,
          remainingIntentionCount: savedIntentions.length,
        })
      }
      return removed
    },
    [intentions, saveIntentions],
  )

  const prepareIntentionActionPanel = useCallback(
    async (intention: HallwayIntentionItem, options?: OpenActionPanelOptions) => {
      const requestId = actionPanelRequestIdRef.current + 1
      actionPanelRequestIdRef.current = requestId
      cancelHallwayGeneration()
      setActionPanel({ status: 'loading', intention })

      try {
        const savedDiscussion = await window.marble.getHallwayDiscussionRunContext({
          intentionId: intention.id,
        })
        if (actionPanelRequestIdRef.current !== requestId) {
          return null
        }
        let taskContext = extendTalkTaskContext(
          intention.taskContext,
          options?.taskContext ??
            createTalkTaskContext({
              source: 'holding',
              turns: [],
              holdingIntentionId: intention.id,
            }),
        )
        if (savedDiscussion) {
          taskContext = attachTalkTaskDiscussion(
            taskContext,
            {
              discussionId: savedDiscussion.discussionId,
              intentionId: intention.id,
            },
          )
        }
        taskContext = {
          ...taskContext,
          source: 'holding',
          holdingIntentionId: intention.id,
        }
        const promptTaskContext = savedDiscussion
          ? hydrateTalkTaskDiscussion(taskContext, savedDiscussion.turns)
          : taskContext
        const result = await window.marble.generateHallwayActionPanel({
          intention,
          memoryContext,
          availableTools,
          taskContext: promptTaskContext,
          workspaceContext,
        })

        if (actionPanelRequestIdRef.current !== requestId) {
          return null
        }

        const normalizedResult = {
          ...result,
          panel: { ...result.panel, taskContext: result.taskContext },
        }
        setIntentions((current) =>
          replaceIntentionTaskDraft(
            current,
            intention.id,
            result.panel.task,
            result.taskContext,
          ),
        )
        onReply(result.reply, {
          keepCaptionVisible: result.action === 'ask_question',
        })

        setActionPanel({
          status: 'ready',
          intention,
          panel: normalizedResult.panel,
        })
        return normalizedResult
      } catch (error) {
        if (actionPanelRequestIdRef.current !== requestId) {
          return null
        }

        setActionPanel({
          status: 'error',
          intention,
          message:
            error instanceof Error
              ? error.message
              : 'Marble could not prepare that action.',
        })
        throw error
      }
    },
    [availableTools, memoryContext, onReply, workspaceContext],
  )

  const openIntentionActionPanel = useCallback(
    (
      intention: HallwayIntentionItem,
      options?: OpenActionPanelOptions,
    ) => {
      void prepareIntentionActionPanel(intention, options)
    },
    [prepareIntentionActionPanel],
  )

  const dismissActionPanel = useCallback(() => {
    actionPanelRequestIdRef.current += 1
    cancelHallwayGeneration()
    setActionPanel(null)
  }, [])

  const setActionPanelRunning = useCallback(() => {
    setActionPanel((current) =>
      current?.status === 'ready'
        ? {
            status: 'running',
            intention: current.intention,
            panel: current.panel,
          }
        : current,
    )
  }, [])

  const setActionPanelRunError = useCallback((message: string) => {
    setActionPanel((current) =>
      current?.status === 'running'
        ? {
            status: 'error',
            intention: current.intention,
            message,
          }
        : current,
    )
  }, [])

  const applyHallwayReplyResult = useCallback(
    async ({
      message,
      result,
      previousDocument,
      taskContext,
      priorTurns,
      presentReply = true,
    }: {
      message: string
      result: Pick<
        GenerateHallwayReplyResult,
        | 'reply'
        | 'patch'
        | 'focusIntentionId'
        | 'currentIntentionId'
        | 'document'
      >
      previousDocument: HallwayIntentionsDocument
      taskContext?: TalkTaskContext
      priorTurns?: TalkTaskContextTurn[]
      presentReply?: boolean
    }) => {
      const userTurn: HallwayHistoryTurn = {
        id: crypto.randomUUID(),
        role: 'user',
        text: message,
      }
      const marbleTurn: HallwayHistoryTurn = {
        id: crypto.randomUUID(),
        role: 'marble',
        text: result.reply,
      }

      let nextDocument = result.document
      const addedIntentionIds = getAddedIntentionIds(
        previousDocument,
        nextDocument,
      )
      if (addedIntentionIds.length > 0) {
        const addedIdSet = new Set(addedIntentionIds)
        nextDocument = {
          ...nextDocument,
          intentionOrder: [
            ...addedIntentionIds,
            ...nextDocument.intentionOrder.filter(
              (id) => !addedIdSet.has(id),
            ),
          ],
        }
      }
      if (result.currentIntentionId) {
        const currentIntention =
          nextDocument.intentionsById[result.currentIntentionId]
        const currentTurnContext = createTalkTaskContext({
          source: 'holding',
          turns: [],
          files: taskContext?.files,
          tools: taskContext?.tools,
          images: taskContext?.images,
          selectedTasks: taskContext?.selectedTasks,
          holdingIntentionId: result.currentIntentionId,
        })
        nextDocument = {
          ...nextDocument,
          intentionsById: {
            ...nextDocument.intentionsById,
            [result.currentIntentionId]: {
              ...currentIntention,
              taskContext: extendTalkTaskContext(
                currentIntention.taskContext,
                currentTurnContext,
              ),
            },
          },
        }
      }
      try {
        if (workspaceRoot && result.currentIntentionId) {
          const currentIntention =
            nextDocument.intentionsById[result.currentIntentionId]
          const committed = await window.marble.commitHallwayDiscussionTurn({
            workspaceRoot,
            discussionId: currentIntention.taskContext?.holdingDiscussionId,
            intentionId: result.currentIntentionId,
            priorTurns,
            userMessage: message,
            assistantReply: result.reply,
            action: null,
            taskDraft: currentIntention.taskDraft ?? null,
            taskContext:
              currentIntention.taskContext ??
              createTalkTaskContext({
                source: 'holding',
                turns: [],
                holdingIntentionId: result.currentIntentionId,
              }),
            document: nextDocument,
          })
          if (!committed.document) {
            throw new Error('Marble did not save the updated Holding document.')
          }
          nextDocument = committed.document
          setPersistenceError('')
        } else if (workspaceRoot) {
          const saveResult = await window.marble.saveHallwayIntentions({
            workspaceRoot,
            document: nextDocument,
          })
          nextDocument = saveResult.document
          setPersistenceError('')
        }
      } catch (saveError) {
        setPersistenceError(
          'Marble could not save Hallway intentions. Current changes may not reopen after restart.',
        )
        console.warn('Unable to save Hallway intentions.', {
          workspaceRoot,
          message:
            saveError instanceof Error
              ? saveError.message
              : String(saveError),
        })
        throw saveError
      }

      historyRef.current = [...historyRef.current, userTurn, marbleTurn]
      const nextIntentions = hallwayDocumentToIntentions(nextDocument)
      console.info('[hallway-mode] Hallway patch applied', {
        reply: result.reply,
        patch: result.patch,
        currentIntentionId: result.currentIntentionId,
        persistedExchange: Boolean(result.currentIntentionId),
        addedIntentionIds,
        previousDocument,
        nextDocument,
      })
      setIntentions(nextIntentions)
      if (presentReply) {
        onReply(result.reply)
      }
      if (result.focusIntentionId) {
        const focusedIntention = nextIntentions.find(
          (intention) => intention.id === result.focusIntentionId,
        )
        if (focusedIntention) {
          const openOptions = {
            taskContext: focusedIntention.taskContext,
          }
          const handledByParent =
            onFocusIntention?.(focusedIntention, openOptions) === true
          if (!handledByParent) {
            openIntentionActionPanel(focusedIntention, openOptions)
          }
        }
      }

      return { nextDocument, nextIntentions }
    },
    [onFocusIntention, onReply, openIntentionActionPanel, workspaceRoot],
  )

  const submitHallwayMessage = useCallback(
    async (
      message: string,
      options?: {
        focusedPanel?: HallwayFocusedPanelContext
        taskContext?: TalkTaskContext
        includeOpenActionPanelContext?: boolean
        currentTurnImageAttachments?: TalkModeAttachment[]
      },
    ) => {
      const trimmedMessage = message.trim()
      if (!trimmedMessage) {
        return false
      }

      const historySnapshot = historyRef.current
      const focusedPanel =
        options?.focusedPanel ??
        (options?.includeOpenActionPanelContext
          ? buildFocusedPanelContext(actionPanel)
          : undefined)

      onSubmitStart()

      try {
        const previousDocument = hallwayIntentionsToDocument(intentions)
        const result = await window.marble.generateHallwayReply({
          message: trimmedMessage,
          history: historySnapshot,
          memoryContext,
          attachedFiles: options?.taskContext?.files,
          workspaceContext,
          currentTurnImageAttachments:
            options?.currentTurnImageAttachments,
          focusedPanel,
          document: previousDocument,
        })
        await applyHallwayReplyResult({
          message: trimmedMessage,
          result,
          previousDocument,
          taskContext: options?.taskContext,
          priorTurns: historySnapshot,
        })
        return result
      } catch (error) {
        onError(error)
        onRestoreInput(trimmedMessage)
        return false
      } finally {
        onFinish()
      }
    },
    [
      actionPanel,
      applyHallwayReplyResult,
      intentions,
      memoryContext,
      onError,
      onFinish,
      onRestoreInput,
      onSubmitStart,
      workspaceContext,
    ],
  )

  const applyCommittedIntentionTask = useCallback(
    (
      intentionId: string,
      taskDraft: HallwayTaskDraft,
      taskContext: TalkTaskContext,
    ) => {
      setIntentions((current) =>
        replaceIntentionTaskDraft(
          current,
          intentionId,
          taskDraft,
          taskContext,
        ),
      )
    },
    [],
  )

  return {
    intentions,
    intentionCount: intentions.length,
    actionPanel,
    persistenceError,
    submitHallwayMessage,
    applyHallwayReplyResult,
    prepareIntentionActionPanel,
    openIntentionActionPanel,
    dismissActionPanel,
    setActionPanelRunning,
    setActionPanelRunError,
    removeIntention,
    applyCommittedIntentionTask,
  }
}
