import { buildTalkAvailableToolsForGroups } from '../../../../shared/talk-tool-capabilities.js'
import { ComposioIntegrationDetailSchema } from '../../../../shared/composio-integration.js'
import { ArrowLeft, Pencil, X } from 'lucide-react'
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
} from 'react'
import { appendAgentStreamEvent } from '../../../lib/agent-event-processing'
import {
  buildTalkAttachedFileFromWorkspaceEntry,
  buildTalkAttachedFileHiddenContext,
  dataTransferHasWorkspaceFile,
  mergeTalkAttachedFiles,
  parseDroppedWorkspaceFilePath,
  removeTalkAttachedFilesByPath,
} from '../../../lib/talk-mode-file-attachments'
import type { ToolGroup } from '../../apps-panel-model'
import { ModalLayer } from '../../modal-layer'
import {
  extractPastedTalkImageFiles,
  TALK_PASTED_IMAGE_LIMIT,
  toTalkModeAttachment,
} from '../conversation-input'
import {
  TalkComposerTextInput,
  TalkConversationTurn,
  type TalkConversationTurnState,
  type TalkComposerTextControl,
} from '../conversation-ui'
import type { ComposioConnectionActions } from '../use-composio-connection-actions'
import { TALK_CARD_FOREGROUND_STYLE } from '../theme'
import {
  CustomWidgetConnectionPicker,
  CustomWidgetLayoutPicker,
  type CustomFeedWidgetEditorMode,
} from './custom-feed-widget-editor'
import { sameCustomWidgetDataRequest } from './custom-feed-widget-model'
import { TalkCustomFeedWidget } from './custom-feed-widget'
import { CustomWidgetSamplePreview } from './custom-widget-sample-preview'
import {
  buildWidgetRecommendationHandoffContext,
  RECOMMENDED_WIDGET_BUILD_REQUEST,
  WIDGET_WORKSHOP_WELCOME,
  type CustomWidgetRecommendationHandoff,
} from './custom-widget-workshop-prompts'
import type { CustomWidgetLoadingField } from './custom-widget-loading'
import { getTalkCustomFeedWidgetWidth } from './custom-feed-widget-layout'
import { getCustomWidgetLayoutOptions } from './custom-widget-layouts'
import { getWidgetProviderSetupMessage } from './custom-widget-connection-model'
import { CustomWidgetChatConnection } from './custom-widget-chat-connection'
import {
  buildActiveWidgetPreviewToolResponse,
  getEditableWidgetDefinition,
  getVisibleWidgetCaptureRect,
  replaceActiveWidgetDefinition,
  readWidgetPreviewFields,
} from './custom-widget-builder-tools'

type ComposerAttachedImage = TalkModeAttachment & {
  previewUrl: string
}

type WidgetBuilderConversationTurn = TalkConversationTurnState & {
  connectionRequests?: ComposioIntegrationDetail[]
}

function getBuilderConnections(availableConnections: ToolGroup[]) {
  return buildTalkAvailableToolsForGroups(availableConnections).map((connection) => ({
    id: connection.id,
    name: connection.name,
    mcpServerName: connection.mcpServer?.name ?? null,
    description: connection.description ?? '',
  }))
}

function waitForNextPaint() {
  return new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => resolve())
  })
}

export function TalkCustomFeedWidgetWorkshop({
  mode,
  draft,
  recommendationHandoff,
  appearanceMode,
  availableConnections,
  connectionActions,
  workspaceFiles,
  previewedConfig,
  previewResult,
  savedConfig,
  savedResult,
  previewing,
  error,
  onChange,
  onPreview,
  onSave,
  onBack,
  onCancel,
}: {
  mode: CustomFeedWidgetEditorMode
  draft: CustomFeedWidgetConfig
  recommendationHandoff?: CustomWidgetRecommendationHandoff
  appearanceMode: AppearanceMode
  availableConnections: ToolGroup[]
  connectionActions: ComposioConnectionActions
  workspaceFiles: WorkspaceEntry[]
  previewedConfig: CustomFeedWidgetConfig | null
  previewResult: CustomWidgetResult | null
  savedConfig: CustomFeedWidgetConfig | null
  savedResult: CustomWidgetResult | null
  previewing: boolean
  error: string
  onChange: (config: CustomFeedWidgetConfig) => void
  onPreview: (
    config: CustomFeedWidgetConfig,
    runId: string,
  ) => Promise<CustomWidgetExecutionResult>
  onSave: () => void
  onBack: (() => void) | null
  onCancel: () => void
}) {
  const initialDraftRef = useRef(draft)
  const handoffStartedRef = useRef(false)
  const builderThreadIdRef = useRef<string | null>(null)
  const [builderBusy, setBuilderBusy] = useState(false)
  const [stopBusy, setStopBusy] = useState(false)
  const [turns, setTurns] = useState<WidgetBuilderConversationTurn[]>([])
  const [attachedImages, setAttachedImages] = useState<ComposerAttachedImage[]>([])
  const [attachedFiles, setAttachedFiles] = useState<TalkModeAttachedFile[]>([])
  const [attachmentBusy, setAttachmentBusy] = useState(false)
  const [composerError, setComposerError] = useState('')
  const composerControlRef = useRef<TalkComposerTextControl | null>(null)
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const conversationEndRef = useRef<HTMLDivElement | null>(null)
  const previewElementRef = useRef<HTMLDivElement | null>(null)
  const activeBuilderRunIdRef = useRef<string | null>(null)
  const activePreviewRunIdRef = useRef<string | null>(null)
  const activeTurnIdRef = useRef<string | null>(null)
  const draftRef = useRef(draft)
  const previewedConfigRef = useRef(previewedConfig)
  const previewResultRef = useRef(previewResult)
  const attachedImagesRef = useRef(attachedImages)
  const busy = builderBusy || previewing
  const latestConnectionRequestTurnId = turns.findLast(
    (turn) => turn.connectionRequests?.length,
  )?.id
  const layoutOptions = getCustomWidgetLayoutOptions(draft.display)
  const providerSetupMessage = getWidgetProviderSetupMessage(draft.connectionIds, availableConnections)
  const canPreview = Boolean(
    !providerSetupMessage &&
    draft.name.trim() &&
    draft.instructions.trim() &&
    draft.connectionIds.length > 0,
  )
  const previewCurrent = sameCustomWidgetDataRequest(draft, previewedConfig)
  const savedCurrent = sameCustomWidgetDataRequest(draft, savedConfig)
  const visibleResultCurrent = previewResult
    ? previewCurrent
    : Boolean(savedResult && savedCurrent)
  const canSave = Boolean(
    canPreview && !busy && (mode === 'edit' || previewCurrent),
  )
  const [loadingFields, setLoadingFields] = useState<CustomWidgetLoadingField[]>([])
  const sampleResult = !previewResult && !savedResult &&
    sameCustomWidgetDataRequest(draft, initialDraftRef.current)
      ? recommendationHandoff?.recommendation.sampleResult ?? null
      : null
  const showingSample = Boolean(sampleResult) && !previewing
  const visibleResult = previewResult ?? savedResult
  const resultConfig =
    previewResult && previewedConfig
      ? previewedConfig
      : savedResult && savedConfig
        ? savedConfig
        : draft
  const displayedConfig =
    visibleResult?.display === draft.display
      ? { ...resultConfig, name: draft.name, layout: draft.layout }
      : resultConfig
  const primaryConnection =
    displayedConfig.connectionIds.length === 1
      ? (availableConnections.find(
          (connection) => connection.id === displayedConfig.connectionIds[0],
        ) ?? null)
      : null
  const welcomeMessage = recommendationHandoff
    ? WIDGET_WORKSHOP_WELCOME.recommendation
    : mode === 'create'
      ? draft.instructions.trim() ? WIDGET_WORKSHOP_WELCOME.template : WIDGET_WORKSHOP_WELCOME.blank
      : WIDGET_WORKSHOP_WELCOME.edit

  draftRef.current = draft
  previewedConfigRef.current = previewedConfig
  previewResultRef.current = previewResult
  attachedImagesRef.current = attachedImages

  function updateTurn(turnId: string, update: Partial<WidgetBuilderConversationTurn>) {
    setTurns((current) =>
      current.map((turn) =>
        turn.id === turnId ? { ...turn, ...update } : turn,
      ),
    )
  }

  async function stopRun(runId: string | null) {
    if (!runId) {
      return
    }
    await window.marble.stopCodexRun(runId, {
      completeSilently: true,
      finalizeImmediately: true,
    })
  }

  function stopActiveRuns() {
    const builderRunId = activeBuilderRunIdRef.current
    const previewRunId = activePreviewRunIdRef.current
    const threadId = builderThreadIdRef.current
    activeBuilderRunIdRef.current = null
    activePreviewRunIdRef.current = null
    builderThreadIdRef.current = null
    void stopRun(previewRunId)
    void (async () => {
      await stopRun(builderRunId)
      if (threadId) await window.marble.releaseTalkCustomWidgetBuilderThread({ threadId })
    })().catch((error) => console.error('Unable to release the closed widget builder.', error))
  }

  async function runPreview(
    config: CustomFeedWidgetConfig,
  ) {
    const previousRunId = activePreviewRunIdRef.current
    if (previousRunId) {
      await stopRun(previousRunId)
    }

    const runId = crypto.randomUUID()
    activePreviewRunIdRef.current = runId
    try {
      const execution = await onPreview(
        config,
        runId,
      )
      if (activePreviewRunIdRef.current === runId && execution.result) {
        previewedConfigRef.current = config
        previewResultRef.current = execution.result
      }
      return execution
    } finally {
      if (activePreviewRunIdRef.current === runId) {
        activePreviewRunIdRef.current = null
      }
    }
  }

  async function handleBuilderToolCall(payload: CustomWidgetRendererToolCall) {
    if (payload.runId !== activeBuilderRunIdRef.current) {
      return
    }

    let success = true
    let contentItems: DynamicToolContentItem[] = []
    try {
      if (payload.tool === 'get_active_widget') {
        contentItems = [
          {
            type: 'inputText',
            text: JSON.stringify({
              widget: getEditableWidgetDefinition(draftRef.current),
              availableConnections: getBuilderConnections(availableConnections),
              preview: {
                current: sameCustomWidgetDataRequest(
                  draftRef.current,
                  previewedConfigRef.current,
                ),
                result: previewResultRef.current,
              },
            }),
          },
        ]
      } else if (payload.tool === 'offer_widget_connection') {
        const { integration } = payload.arguments as { integration: unknown }
        const suggestion = ComposioIntegrationDetailSchema.parse(integration)
        const activeTurnId = activeTurnIdRef.current
        setTurns((current) => current.map((turn) => {
          if (
            turn.id !== activeTurnId ||
            turn.connectionRequests?.some(
              (request) => request.toolkitSlug === suggestion.toolkitSlug,
            )
          ) {
            return turn
          }
          return {
            ...turn,
            connectionRequests: [...(turn.connectionRequests ?? []), suggestion],
          }
        }))
        contentItems = [{ type: 'inputText', text: JSON.stringify({
          integration: suggestion,
          connectButtonVisible: true,
        }) }]
      } else if (payload.tool === 'replace_active_widget') {
        const nextConfig = replaceActiveWidgetDefinition(
          draftRef.current,
          payload.arguments,
          availableConnections,
        )
        draftRef.current = nextConfig
        setLoadingFields([])
        onChange(nextConfig)
        contentItems = [
          {
            type: 'inputText',
            text: JSON.stringify({
              widget: getEditableWidgetDefinition(nextConfig),
            }),
          },
        ]
      } else if (payload.tool === 'run_active_widget_preview') {
        setLoadingFields(readWidgetPreviewFields(payload.arguments, draftRef.current.display))
        const execution = await runPreview(
          draftRef.current,
        )
        const response = buildActiveWidgetPreviewToolResponse(execution)
        success = response.success
        contentItems = response.contentItems
      } else if (payload.tool === 'view_active_widget') {
        await waitForNextPaint()
        const element = previewElementRef.current
        if (!element) {
          throw new Error('The widget preview is not mounted.')
        }
        const captureRect = getVisibleWidgetCaptureRect(
          element.getBoundingClientRect(),
          { width: window.innerWidth, height: window.innerHeight },
        )
        const capture = await window.marble.captureTalkCustomWidgetPreview(
          { runId: payload.runId, ...captureRect },
        )
        contentItems = [
          {
            type: 'inputText',
            text: `Saved the visible widget at ${capture.filePath} (${capture.width} by ${capture.height} pixels). Open this exact path with view_image before evaluating the preview.`,
          },
        ]
      } else {
        throw new Error(`Unsupported widget builder tool: ${payload.tool}`)
      }
    } catch (toolError) {
      success = false
      contentItems = [
        {
          type: 'inputText',
          text:
            toolError instanceof Error
              ? toolError.message
              : 'The widget builder tool failed.',
        },
      ]
    }

    await window.marble.respondTalkCustomWidgetToolCall({
      requestId: payload.requestId,
      success,
      contentItems,
    })
  }

  const onBuilderToolCall = useEffectEvent(handleBuilderToolCall)

  useEffect(() => {
    const unsubscribe = window.marble.onCodexEvent((payload) => {
      if (
        (payload.runId !== activeBuilderRunIdRef.current &&
          payload.runId !== activePreviewRunIdRef.current) ||
        !activeTurnIdRef.current
      ) {
        return
      }
      if (payload.runId === activeBuilderRunIdRef.current && payload.event.type === 'session.started' && payload.event.threadId) {
        builderThreadIdRef.current = payload.event.threadId
      }
      const isPreview = payload.runId === activePreviewRunIdRef.current
      if (isPreview && payload.event.type !== 'agent.output') {
        return
      }
      const activeTurnId = activeTurnIdRef.current
      setTurns((current) =>
        current.map((turn) => {
          if (turn.id !== activeTurnId) {
            return turn
          }
          const items = appendAgentStreamEvent(
            turn.items,
            payload.event,
            turn.eventCount,
          )
          if (isPreview) {
            // Later message deltas retain the flag set on the first event.
            for (let index = turn.items.length; index < items.length; index += 1) {
              const item = items[index]
              if (item.kind === 'assistant-message') {
                items[index] = { ...item, highlightResultOutput: false }
              }
            }
          }
          return { ...turn, items, eventCount: turn.eventCount + 1 }
        }),
      )
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    const unsubscribe = window.marble.onTalkCustomWidgetToolCall((payload) => {
      void onBuilderToolCall(payload)
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({ block: 'nearest' })
  }, [turns])

  const disposeWorkshop = useEffectEvent(stopActiveRuns)

  useEffect(() => {
    return () => {
      disposeWorkshop()
      for (const attachment of attachedImagesRef.current) {
        URL.revokeObjectURL(attachment.previewUrl)
      }
    }
  }, [])

  async function addPastedImages(files: File[]) {
    if (files.length === 0 || busy) {
      return
    }
    const remainingSlots = TALK_PASTED_IMAGE_LIMIT - attachedImages.length
    if (remainingSlots <= 0) {
      setComposerError(
        `Attach up to ${TALK_PASTED_IMAGE_LIMIT} pasted images per message.`,
      )
      return
    }

    const filesToAttach = files.slice(0, remainingSlots)
    const nextImages: ComposerAttachedImage[] = []
    setAttachmentBusy(true)
    setComposerError('')
    try {
      for (const file of filesToAttach) {
        const attachment = await window.marble.saveTalkAttachmentImage({
          data: await file.arrayBuffer(),
          name: file.name || undefined,
          mimeType: file.type,
        })
        nextImages.push({
          ...attachment,
          previewUrl: URL.createObjectURL(file),
        })
      }
      setAttachedImages((current) => [...current, ...nextImages])
      if (files.length > filesToAttach.length) {
        setComposerError(
          `Attach up to ${TALK_PASTED_IMAGE_LIMIT} pasted images per message.`,
        )
      }
    } catch (attachmentError) {
      for (const attachment of nextImages) {
        URL.revokeObjectURL(attachment.previewUrl)
      }
      setComposerError(
        attachmentError instanceof Error
          ? attachmentError.message
          : 'Could not attach the pasted image.',
      )
    } finally {
      setAttachmentBusy(false)
    }
  }

  function handlePaste(event: ReactClipboardEvent<HTMLTextAreaElement>) {
    const files = extractPastedTalkImageFiles(event)
    if (files.length === 0) {
      return
    }
    event.preventDefault()
    void addPastedImages(files)
  }

  function handleFileDrop(event: ReactDragEvent<HTMLFormElement>) {
    if (!dataTransferHasWorkspaceFile(event.dataTransfer)) {
      return
    }
    event.preventDefault()
    const path = parseDroppedWorkspaceFilePath(event.dataTransfer)
    const entry = workspaceFiles.find((candidate) => candidate.relativePath === path)
    if (!entry) {
      setComposerError('The dropped workspace file is no longer available.')
      return
    }
    setAttachedFiles((current) =>
      mergeTalkAttachedFiles(current, [
        buildTalkAttachedFileFromWorkspaceEntry(entry, workspaceFiles),
      ]),
    )
    setComposerError('')
  }

  async function submitBuilderMessage(
    value: string,
    initial?: { context: string },
  ) {
    const message = value.trim()
    if (!message || busy || activeBuilderRunIdRef.current) {
      return
    }

    const turnId = crypto.randomUUID()
    const runId = crypto.randomUUID()
    const displayAttachments = attachedImages.map(toTalkModeAttachment)
    setTurns((current) => [
      ...current,
      {
        id: turnId,
        prompt: initial ? '' : message,
        displayAttachments,
        status: 'running',
        items: [],
        eventCount: 0,
        error: '',
      },
    ])
    composerControlRef.current?.clear()
    for (const attachment of attachedImages) {
      URL.revokeObjectURL(attachment.previewUrl)
    }
    setAttachedImages([])
    setAttachedFiles([])
    setComposerError('')
    setBuilderBusy(true)
    activeBuilderRunIdRef.current = runId
    activeTurnIdRef.current = turnId

    try {
      const result = await window.marble.runTalkCustomWidgetBuilderTurn({
        runId,
        threadId: builderThreadIdRef.current,
        message,
        fileContext: initial?.context ?? buildTalkAttachedFileHiddenContext(attachedFiles),
        attachments: displayAttachments,
      })
      if (activeBuilderRunIdRef.current !== runId) {
        await window.marble.releaseTalkCustomWidgetBuilderThread({ threadId: result.threadId })
        return
      }
      const previousThreadId = builderThreadIdRef.current
      builderThreadIdRef.current = result.threadId
      if (previousThreadId && previousThreadId !== result.threadId) {
        await window.marble.releaseTalkCustomWidgetBuilderThread({ threadId: previousThreadId })
      }
      updateTurn(turnId, { status: 'completed' })
    } catch (builderError) {
      const message =
        builderError instanceof Error
          ? builderError.message
          : 'Marble could not update this widget.'
      if (activeBuilderRunIdRef.current !== runId) {
        return
      }
      updateTurn(turnId, {
        status: 'failed',
        error: message,
      })
    } finally {
      if (activeBuilderRunIdRef.current === runId) {
        activeBuilderRunIdRef.current = null
        activeTurnIdRef.current = null
        setBuilderBusy(false)
      }
    }
  }


  async function handleStopActiveRun() {
    if (stopBusy) {
      return
    }
    setStopBusy(true)
    try {
      await Promise.all([
        stopRun(activePreviewRunIdRef.current),
        stopRun(activeBuilderRunIdRef.current),
      ])
    } finally {
      setStopBusy(false)
    }
  }

  async function handleManualPreview() {
    if (
      !canPreview ||
      busy ||
      activeBuilderRunIdRef.current ||
      activePreviewRunIdRef.current
    ) {
      return
    }
    setLoadingFields([])
    const turnId = crypto.randomUUID()
    setTurns((current) => [
      ...current,
      {
        id: turnId,
        prompt: 'Preview the current widget settings.',
        displayAttachments: [],
        status: 'running',
        items: [],
        eventCount: 0,
        error: '',
      },
    ])
    activeTurnIdRef.current = turnId
    setBuilderBusy(true)
    try {
      await runPreview(draftRef.current)
      updateTurn(turnId, { status: 'completed' })
    } catch (previewFailure) {
      updateTurn(turnId, {
        status: 'failed',
        error:
          previewFailure instanceof Error
            ? previewFailure.message
            : 'Marble could not preview this widget.',
      })
    } finally {
      activeTurnIdRef.current = null
      setBuilderBusy(false)
    }
  }

  const startRecommendationHandoff = useEffectEvent(() => {
    if (!recommendationHandoff || handoffStartedRef.current) return
    handoffStartedRef.current = true
    void submitBuilderMessage(RECOMMENDED_WIDGET_BUILD_REQUEST, {
      context: buildWidgetRecommendationHandoffContext(recommendationHandoff),
    })
  })

  useEffect(() => {
    if (!recommendationHandoff) return
    let cancelled = false
    // Let effect cleanup cancel a discarded mount before starting a remote turn.
    queueMicrotask(() => {
      if (!cancelled) startRecommendationHandoff()
    })
    return () => { cancelled = true }
  }, [recommendationHandoff])

  function handleClose() {
    stopActiveRuns()
    onCancel()
  }

  function handleDismiss() {
    if (
      document.querySelector(
        '[data-custom-widget-connection-picker-open="true"]',
      )
    ) {
      return
    }
    handleClose()
  }

  function handleBack() {
    stopActiveRuns()
    onBack?.()
  }

  return (
    <ModalLayer
      ariaLabel={mode === 'create' ? 'Build a widget' : 'Edit widget'}
      onDismiss={handleDismiss}
      dismissOnBackdrop={false}
      positionClassName="fixed"
      zIndexClassName="z-[70]"
      paddingClassName="p-4 lg:p-8"
      panelClassName="h-full w-full max-w-[1320px] outline-none"
      className="!bg-[rgba(10,14,18,0.46)] !backdrop-blur-[2px]"
    >
      <section
        className="talk-custom-widget-workshop mx-auto grid h-full max-w-[1320px] grid-cols-[minmax(300px,0.82fr)_minmax(440px,1.18fr)] overflow-hidden rounded-xl border border-[color:var(--talk-foreground-border)] bg-[color:var(--talk-task-panel-background)] text-[color:var(--talk-foreground-text)] shadow-[0_28px_80px_var(--talk-foreground-shadow)] backdrop-blur-2xl"
        style={TALK_CARD_FOREGROUND_STYLE}
        aria-label={mode === 'create' ? 'Build a widget' : 'Edit widget'}
        data-testid="talk-custom-widget-workshop"
      >
        <div className="flex min-h-0 flex-col border-r border-[color:var(--talk-foreground-inner-border)]">
          <header className="flex h-16 shrink-0 items-center justify-between border-b border-[color:var(--talk-foreground-inner-border)] px-5">
            <div className="flex min-w-0 items-center gap-3">
              {onBack ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-[color:var(--talk-foreground-text-muted)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)]"
                  aria-label="Back to browse widgets"
                >
                  <ArrowLeft className="size-4" />
                </button>
              ) : null}
              <h2 className="truncate font-serif text-[20px] leading-tight text-[color:var(--talk-foreground-text)]">
                {mode === 'create' ? 'Build a widget' : 'Edit widget'}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="grid size-8 place-items-center rounded-lg text-[color:var(--talk-foreground-text-muted)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-foreground-text)]"
              aria-label="Close widget builder"
            >
              <X className="size-4" />
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 [scrollbar-color:var(--talk-widget-control-text)_transparent] [scrollbar-width:thin]">
            <p className="whitespace-pre-wrap text-[14px] leading-6 text-[color:var(--talk-foreground-text)]">
              {welcomeMessage}
            </p>
            <div className="mt-6 space-y-6">
              {turns.map(({ connectionRequests, ...turn }) => (
                <div key={turn.id} data-widget-builder-turn={turn.id}>
                  <TalkConversationTurn
                    appearanceMode={appearanceMode}
                    toolGroups={availableConnections}
                    {...turn}
                    workspaceFiles={workspaceFiles}
                  />
                  {connectionRequests?.length ? (
                    <div className="widget-chat-connections">
                      {connectionRequests.map((integration) => (
                        <CustomWidgetChatConnection
                          key={integration.toolkitSlug}
                          integration={integration}
                          actions={connectionActions}
                        />
                      ))}
                      {connectionActions.connectionError &&
                      turn.id === latestConnectionRequestTurnId ? (
                        <p
                          className="widget-chat-connections__error"
                          role="alert"
                        >
                          {connectionActions.connectionError}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
            <div ref={conversationEndRef} />
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault()
              void submitBuilderMessage(
                composerControlRef.current?.getValue() ?? '',
              )
            }}
            onDragOver={(event) => {
              if (dataTransferHasWorkspaceFile(event.dataTransfer)) {
                event.preventDefault()
              }
            }}
            onDrop={handleFileDrop}
            className="shrink-0 border-t border-[color:var(--talk-foreground-inner-border)] p-4"
          >
            {attachedImages.length > 0 || attachedFiles.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-2">
                {attachedImages.map((attachment) => (
                  <span
                    key={attachment.id}
                    className="group relative block h-12 w-16 overflow-hidden rounded-lg border border-[color:var(--talk-foreground-inner-border)]"
                  >
                    <img
                      src={attachment.previewUrl}
                      alt={attachment.displayName}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${attachment.displayName}`}
                      onClick={() => {
                        URL.revokeObjectURL(attachment.previewUrl)
                        setAttachedImages((current) =>
                          current.filter((item) => item.id !== attachment.id),
                        )
                      }}
                      className="absolute right-0 top-0 grid size-5 place-items-center bg-black/70 text-white opacity-0 group-hover:opacity-100 focus:opacity-100"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                {attachedFiles.map((file) => (
                  <span
                    key={file.relativePath}
                    className="inline-flex h-8 items-center gap-2 rounded-lg border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-2.5 text-[11px] text-[color:var(--talk-widget-body-text)]"
                  >
                    <span className="max-w-40 truncate">{file.fileName}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${file.fileName}`}
                      onClick={() =>
                        setAttachedFiles((current) =>
                          removeTalkAttachedFilesByPath(current, [
                            file.relativePath,
                          ]),
                        )
                      }
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            <div className="rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] focus-within:border-[color:var(--talk-accent-border)] focus-within:ring-2 focus-within:ring-[color:var(--talk-accent-shadow)]">
              <TalkComposerTextInput
                ref={composerControlRef}
                inputId="talk-custom-widget-input"
                textareaRef={composerTextareaRef}
                placeholder={
                  turns.length === 0 && mode === 'create'
                    ? 'What should this widget show?'
                    : 'What should change?'
                }
                placeholderClassName="placeholder:text-[color:var(--talk-foreground-text-subtle)]"
                submitAriaLabel="Send widget builder message"
                leadingControl={null}
                composerBusy={builderBusy}
                imageAttachmentBusy={attachmentBusy}
                holdingDiscussionActive={false}
                taskStopVisible={busy}
                taskStopBusy={stopBusy}
                modeSwitchEnabled={false}
                instructionInvocationEnabled={false}
                selectedInstructions={[]}
                onPaste={handlePaste}
                onStopHoldingDiscussion={() => undefined}
                onStopTask={() => void handleStopActiveRun()}
                onSwitchMode={() => undefined}
                onToggleInstruction={() => undefined}
                onRemoveLastInstruction={() => undefined}
                onSubmit={(value) => void submitBuilderMessage(value)}
                onTextChange={() => {
                  setComposerError('')
                }}
                onMultipleVisualRowsChange={() => undefined}
              />
            </div>
            {composerError ? (
              <p className="mt-2 text-[11px] leading-4 text-red-200">
                {composerError}
              </p>
            ) : null}
          </form>
        </div>

        <div className="flex min-h-0 flex-col bg-[color:var(--talk-widget-background)]/25">
          <div className="min-h-0 flex-1 overflow-y-auto px-7 py-6 [scrollbar-color:var(--talk-widget-control-text)_transparent] [scrollbar-width:thin]">
            <label className="block">
              <span className="text-[11px] font-semibold text-[color:var(--talk-widget-secondary-text)]">
                Widget name
              </span>
              <input
                value={draft.name}
                maxLength={48}
                disabled={builderBusy && !previewing}
                onChange={(event) =>
                  onChange({ ...draft, name: event.target.value })
                }
                className="mt-2 h-11 w-full rounded-lg border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3.5 text-[14px] font-semibold text-[color:var(--talk-widget-heading-text)] outline-none transition focus:border-[color:var(--talk-accent-border)] focus:ring-2 focus:ring-[color:var(--talk-accent-shadow)] disabled:opacity-60"
              />
            </label>

            <section className="mt-5">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-[color:var(--talk-widget-secondary-text)]">
                  Connections
                </h3>
                <span className="text-[10px] text-[color:var(--talk-widget-secondary-text)]">
                  Choose at least one
                </span>
              </div>
              {providerSetupMessage ? (
                <p className="mb-3 text-xs text-[color:var(--talk-widget-secondary-text)]">
                  {providerSetupMessage}
                </p>
              ) : null}
              <CustomWidgetConnectionPicker
                connectionIds={draft.connectionIds}
                availableConnections={availableConnections}
                disabled={builderBusy && !previewing}
                onChange={(connectionIds) => {
                  const nextDraft = { ...draft, connectionIds }
                  onChange(nextDraft)
                }}
              />
            </section>

            <section className="mt-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-[color:var(--talk-widget-secondary-text)]">
                  {showingSample ? 'Example preview' : 'Live preview'}
                </h3>
                <span className="text-[10px] text-[color:var(--talk-widget-secondary-text)]">
                  {previewing
                    ? null
                    : showingSample
                      ? 'Sample data'
                    : visibleResultCurrent
                      ? 'Current'
                      : visibleResult
                        ? 'Needs updating'
                        : 'Not built yet'}
                </span>
              </div>
              <div className="flex min-h-[270px] items-center justify-center overflow-hidden rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] p-7">
                <div
                  ref={previewElementRef}
                  className="w-full max-w-full"
                  style={{ width: getTalkCustomFeedWidgetWidth(sampleResult ?? visibleResult, previewing ? loadingFields : []), maxWidth: '100%' }}
                >
                  {showingSample && sampleResult ? (
                    <CustomWidgetSamplePreview
                      name={draft.name}
                      result={sampleResult}
                      showValues={false}
                      layout={draft.layout}
                      sourceIconUrl={primaryConnection?.iconUrl ?? null}
                    />
                  ) : (
                    <TalkCustomFeedWidget
                      config={previewing ? draft : displayedConfig}
                      result={previewing && !visibleResultCurrent ? null : visibleResult}
                      primaryConnection={primaryConnection}
                      minimized={false}
                      expanded
                      preview
                      loading={previewing}
                      loadingFields={loadingFields}
                      error={error}
                      disabled
                      listToggleDisabled
                      dragging={false}
                      onRefresh={() => undefined}
                      onEdit={() => undefined}
                      onToggleExpanded={() => undefined}
                      onToggleMinimized={() => undefined}
                      onRemove={() => undefined}
                      onOpenUrl={() => undefined}
                      onActivate={() => undefined}
                      onAsk={async () => ''}
                      onContinueAsTask={async () => ''}
                      onPointerDown={(event) => event.preventDefault()}
                    />
                  )}
                </div>
              </div>
            </section>

            {layoutOptions.length > 1 ? (
              <section className="mt-6">
                <h3 className="mb-3 text-[11px] font-semibold text-[color:var(--talk-widget-secondary-text)]">
                  Layout
                </h3>
                <CustomWidgetLayoutPicker
                  display={draft.display}
                  layout={draft.layout}
                  disabled={builderBusy && !previewing}
                  onChange={(layout) => {
                    const nextDraft = { ...draft, layout }
                    onChange(nextDraft)
                  }}
                />
              </section>
            ) : null}

            <details className="group/instructions mt-6 rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)]">
              <summary className="flex h-11 cursor-pointer list-none items-center justify-between px-3.5 text-[11px] font-semibold text-[color:var(--talk-widget-body-text)] [&::-webkit-details-marker]:hidden">
                <span>Widget instructions</span>
                <Pencil aria-hidden="true" className="size-3.5 text-[color:var(--talk-widget-secondary-text)]" />
              </summary>
              <div className="border-t border-[color:var(--talk-foreground-inner-border)] p-3">
                <textarea
                  value={draft.instructions}
                  maxLength={8_000}
                  disabled={builderBusy && !previewing}
                  onChange={(event) =>
                    onChange({ ...draft, instructions: event.target.value })
                  }
                  spellCheck
                  placeholder="Complete widget instructions appear here..."
                  className="min-h-[180px] w-full resize-y rounded-lg border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-widget-background)] px-3.5 py-3 text-[12px] leading-5 text-[color:var(--talk-widget-body-text)] outline-none focus:border-[color:var(--talk-accent-border)] disabled:opacity-60"
                />
              </div>
            </details>

            {error ? (
              <p className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 px-3 py-2 text-[11px] leading-4 text-red-200">
                {error}
              </p>
            ) : null}
          </div>

          <footer className="flex min-h-16 shrink-0 items-center justify-end gap-2 border-t border-[color:var(--talk-foreground-inner-border)] px-6 py-3">
            <button
              type="button"
              onClick={handleClose}
              className="h-9 rounded-lg px-4 text-[12px] font-semibold text-[color:var(--talk-widget-secondary-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canPreview || busy}
              onClick={() => void handleManualPreview()}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)] px-4 text-[12px] font-semibold text-[color:var(--talk-widget-heading-text)] transition hover:bg-[color:var(--talk-tool-button-background-hover)] disabled:opacity-45"
            >
              {visibleResultCurrent ? 'Preview again' : 'Update preview'}
            </button>
            <button
              type="button"
              disabled={!canSave}
              onClick={onSave}
              className="h-9 rounded-lg bg-[color:var(--talk-accent-button)] px-4 text-[12px] font-semibold text-white transition hover:bg-[color:var(--talk-accent-button-hover)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              {mode === 'create' ? 'Add to board' : 'Save changes'}
            </button>
          </footer>
        </div>
      </section>
    </ModalLayer>
  )
}
