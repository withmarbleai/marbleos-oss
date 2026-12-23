type SandboxMode = 'read-only' | 'workspace-write' | 'danger-full-access'
type CodexReasoningEffort = import('../shared/codex-reasoning-effort.js').CodexReasoningEffort
type ChatGptModel = import('../shared/chatgpt-model.js').ChatGptModel
type MarbleExperienceMode = 'classic' | 'talk-beta'
type TalkSurface = 'home' | 'hallway'
type TalkTheme = 'original' | 'aqua' | 'pink'
type AppearanceMode = 'light' | 'dark'
type CodexRunMode = 'chat' | 'workflow_manual'
type ReleaseChannel = import('../shared/release-channels.js').ReleaseChannel

type AppUpdateStatus = {
  status: 'idle' | 'checking' | 'downloaded' | 'error'
  version: string | null
  downloadedAt: string | null
  error: string | null
}

type CodexStatus = {
  available: boolean
  path: string | null
  source: 'env' | 'bundled' | 'missing'
  version: string | null
  bundledNodePath: string
  bundledNodeAvailable: boolean
}

type SystemInfo = {
  platform: string
  arch: string
}

type ComposioConnectionStatus =
  | 'connected'
  | 'connecting'
  | 'expired'
  | 'not_connected'

type ComposioIntegrationDefinition = {
  toolkitSlug: string
  name: string
  description: string
  logoUrl: string
}

type ComposioIntegrationDetail = ComposioIntegrationDefinition & {
  auth: { type: 'managed' } | { type: 'credentials'; scheme: 'API_KEY' | 'BASIC' }
}

type ComposioIntegration = ComposioIntegrationDefinition & {
  connectionStatus: ComposioConnectionStatus
}

type ComposioConnectionState = {
  toolkitSlug: string
  connectionStatus: ComposioConnectionStatus
}

type ComposioIntegrationListInput = {
  search?: string
  cursor?: string
}

type ComposioIntegrationPage = {
  integrations: ComposioIntegrationDefinition[]
  nextCursor: string | null
}

type ComposioSessionSyncResult = {
  configured: boolean
  mcpPath: '/composio/mcp' | null
  toolkitSlugs: string[]
  connections: ComposioConnectionState[]
}

type ComposioDisconnectResult = ComposioSessionSyncResult & {
  toolkitSlug: string
  connectionStatus: 'not_connected'
}

type ComposioStartupSyncEvent = {
  configured: boolean
  toolkitSlugs: string[]
  connections: ComposioConnectionState[]
  error: string | null
}

type ApifyStoreActor = {
  id: string
  actorId: string
  name: string
  username: string
  title: string
  description: string
  pictureUrl: string | null
  pricingModel: string | null
}

type ConnectedApifyActor = ApifyStoreActor & {
  inputSchema: Record<string, unknown>
}

type ApifyStoreSearchResult = {
  actors: ApifyStoreActor[]
}

type ProviderKeyId = 'apify' | 'composio' | 'openai' | 'claude'

type AiConnectionSummary = {
  configured: boolean
  source: 'settings' | 'env' | 'none'
  providerId: 'marble' | 'openai' | 'claude' | null
  authMethod: 'managed' | 'api_key' | null
  providerMode: 'openai'
  label: string | null
  hasOpenAiApiKey: boolean
  hasClaudeApiKey: boolean
  proxyEnabled: boolean
  proxyModel: string | null
  proxyProviderId: string | null
  proxyProviderName: string | null
  proxyBaseUrl: string | null
}

type ConfigureAiConnectionInput = {
  providerId: NonNullable<AiConnectionSummary['providerId']>
  apiKey?: string
  model?: string
}

type MarbleMemoryNote = {
  text: string
  updatedAt: string
  source: 'manual'
}

type MarbleMemory = {
  version: 2
  global: MarbleMemoryNote | null
  byWorkspace: Record<string, MarbleMemoryNote>
  talkTranscriptGlobal?: MarbleMemoryNote | null
  talkTranscriptsByWorkspace?: Record<string, MarbleMemoryNote>
}

type MarbleMemoryContext = {
  global?: MarbleMemoryNote | null
  workspace?: MarbleMemoryNote | null
  talkTranscriptGlobal?: MarbleMemoryNote | null
  talkTranscriptWorkspace?: MarbleMemoryNote | null
  effectiveText?: string | null
}

type BootstrapPayload = {
  appVersion: string
  previousAppVersion: string | null
  releaseChannel: ReleaseChannel
  experienceMode: MarbleExperienceMode
  talkSurface: TalkSurface
  talkTheme: TalkTheme
  appearanceMode: AppearanceMode
  talkShowIntroMessage: boolean
  talkShowSuggestionPills: boolean
  talkShowHoldingWidget: boolean
  talkShowMarbleOutputFiles: boolean
  workspaceRoot: string | null
  workspaceName: string | null
  codexStatus: CodexStatus
  sandboxMode: SandboxMode
  reasoningEffort: CodexReasoningEffort
  chatGptModel: ChatGptModel | null
  chatGptModels: import('../shared/chatgpt-model.js').ChatGptModels
  systemInfo: SystemInfo
  providerKeys: Record<ProviderKeyId, boolean>
  aiConnection: AiConnectionSummary
  marbleMemory: MarbleMemory
  installedCuratedAppIds: string[]
  connectedApifyActors: ConnectedApifyActor[]
}

type AiConnectionTestResult = {
  message: string
}

type WorkspaceEntry = {
  name: string
  relativePath: string
  absolutePath: string
  type: 'file' | 'directory'
  size: number
  modifiedAt: string
}

type WorkspaceSnapshot = {
  root: string
  files: WorkspaceEntry[]
}

type WorkspaceListItem = {
  name: string
  root: string
  modifiedAt: string
}

type WorkspaceDeleteResult = {
  root: string
  currentWorkspaceRoot: string | null
}

type FileContents = {
  relativePath: string
  absolutePath: string
  size: number
  isBinary: boolean
  encoding?: 'utf-8' | 'base64'
  mimeType?: string
  sourceMimeType?: string
  previewSource?: 'office-pdf'
  content: string
  truncated: boolean
}

type ArtifactRevisionDirection = 'previous' | 'next'

type ArtifactRevisionSummary = {
  id: string
  operation: string
  path?: string | null
  workspacePath?: string | null
  maskPath?: string | null
  maskWorkspacePath?: string | null
  parentRevisionId?: string | null
  createdAt?: string
  prompt?: string | null
  referencePaths?: string[]
}

type ArtifactRevisionState = {
  artifactPath: string
  manifestPath: string | null
  hasRevisions: boolean
  revisionCount: number
  currentRevisionId: string | null
  currentRevisionIndex: number
  canUndo: boolean
  canRedo: boolean
  revisions: ArtifactRevisionSummary[]
}

type FileActionSuggestion = {
  label: string
  prompt: string
}

type GenerateFileActionSuggestionsInput = {
  path: string
  content?: string
  mimeType?: string
  isBinary?: boolean
  size?: number
  secondaryPath?: string
  secondaryContent?: string
  secondaryMimeType?: string
  secondaryIsBinary?: boolean
  secondarySize?: number
  lastAction?: string
  selectionContext?: string
}

type GenerateFileActionSuggestionsResult = {
  source: 'ai' | 'fallback'
  suggestions: FileActionSuggestion[]
}

type TalkModeAttachment = {
  id: string
  displayName: string
  mimeType: string
  byteSize: number
  createdAt: string
  source: 'pasted-chat-image'
}

type TalkModeAttachmentImageInput = {
  data: ArrayBuffer
  name?: string
  mimeType: string
}

type ReadTalkAttachmentImagesInput = {
  attachments: TalkModeAttachment[]
}

type TalkModeTask = {
  label: string
  summary: string
  prompt: string
  tools: TalkModeTaskTool[]
  attachedFiles: TalkModeAttachedFile[]
  attachments?: TalkModeAttachment[]
  requestedSkillNames?: string[]
}

type CodexSkillSummary = {
  name: string
  displayName: string
  description: string
}

type TalkModeTaskTool = {
  id: string
  name: string
}

type TalkModeAttachedFile = {
  fileName: string
  relativePath: string
  type?: 'file' | 'directory'
  mimeType?: string
  size?: number
}

type TalkModeHistoryTurn = {
  role: 'user' | 'marble'
  text: string
}

type TalkModeActiveCard = {
  id: string
  label: string
  summary?: string
  status: 'running' | 'completed' | 'failed'
  startedAgo?: string
  lastUpdatedAgo?: string
  attachments?: TalkModeAttachment[]
  latestAssistantOutput?: string
  artifactPreviews?: Array<{
    path: string
    preview: string
  }>
}

type TalkModeSelectedChat = {
  id: string
  label: string
  summary?: string
  status: 'running' | 'completed' | 'failed'
  startedAgo?: string
  lastUpdatedAgo?: string
  latestAssistantOutput?: string
  artifactPreviews?: Array<{
    path: string
    preview: string
  }>
}

type CustomFeedMetricKind =
  | 'score'
  | 'comments'
  | 'likes'
  | 'replies'
  | 'views'
  | 'other'

type CustomFeedMetric = {
  kind: CustomFeedMetricKind
  label: string
  value: number
}

type CustomFeedItem = {
  source: string
  title: string
  summary: string | null
  url: string | null
  publishedAt: string | null
  metrics: CustomFeedMetric[]
  actions: string[]
}

type CustomFeedWidgetResult = {
  display: 'feed'
  updatedAt: string
  items: CustomFeedItem[]
}

type CustomNumbersValue = {
  label: string
  value: string
  actions: string[]
}

type CustomNumbersGroup = {
  title: string | null
  values: CustomNumbersValue[]
}

type CustomNumbersWidgetResult = {
  display: 'numbers'
  updatedAt: string
  groups: CustomNumbersGroup[]
}

type CustomScalarMetricValue = {
  label: string
  value: string
  detail: string | null
  actions: string[]
}

type CustomMetricHistory = {
  aggregation: 'sum'
  periodLabel: string
  currency: string | null
  comparison: { value: number; periodLabel: string } | null
  points: Array<{ date: string; value: number; actions: string[] }>
}

type CustomHistoryMetricValue = {
  label: string
  actions: string[]
  history: CustomMetricHistory
  presentation: { chart: 'line' } | { chart: 'bar'; highlight: 'highest' | 'clicked' | 'latest' }
}

type CustomMetricValue = CustomScalarMetricValue | CustomHistoryMetricValue

type CustomMetricGroup = {
  title?: string
  columns: 1 | 2 | 3 | 4
  metrics: CustomMetricValue[]
}

type CustomMetricsWidgetResult = {
  display: 'metrics'
  updatedAt: string
  groups: CustomMetricGroup[]
}

type CustomChartSeries = Omit<CustomMetricHistory, 'aggregation' | 'comparison'> & {
  label: string
  actions: string[]
}
type CustomNumbersGridWidgetResult = { display: 'numbers-grid'; updatedAt: string; values: CustomScalarMetricValue[] }
type CustomBarChartWidgetResult = { display: 'bar-chart'; updatedAt: string; series: CustomChartSeries }
type CustomLineChartsWidgetResult = { display: 'line-charts'; updatedAt: string; series: CustomChartSeries[] }

type CustomCalendarEvent = {
  title: string
  startsAt: string
  endsAt: string | null
  allDay: boolean
  location: string | null
  description: string | null
  url: string | null
  actions: string[]
}

type CustomCalendarWidgetResult = {
  display: 'calendar'
  updatedAt: string
  events: CustomCalendarEvent[]
}

type CustomWidgetResult =
  | CustomFeedWidgetResult
  | CustomNumbersWidgetResult
  | CustomMetricsWidgetResult
  | CustomNumbersGridWidgetResult
  | CustomBarChartWidgetResult
  | CustomLineChartsWidgetResult
  | CustomCalendarWidgetResult

type CustomWidgetDisplay = CustomWidgetResult['display']

type CustomWidgetLayout =
  | 'feed-list'
  | 'numbers-highlight'
  | 'metrics-grid'
  | 'numbers-grid'
  | 'bar-chart'
  | 'line-charts'
  | 'calendar-agenda'
  | 'calendar-itinerary'
  | 'calendar-days'

type CustomFeedWidgetConfig = {
  id: string
  templateId: string | null
  name: string
  instructions: string
  connectionIds: string[]
  display: CustomWidgetDisplay
  layout: CustomWidgetLayout
}

type CustomFeedWidgetPosition = {
  x: number
  y: number
}

type CustomFeedWidgetInstance = {
  refreshState: import('../shared/custom-widget-refresh.js').CustomWidgetRefreshState
  boardId: string
  minimized: boolean
  config: CustomFeedWidgetConfig
  result: CustomWidgetResult | null
  position: CustomFeedWidgetPosition
}

type LoadTalkCustomWidgetsInput = {
  workspaceRoot: string
}

type LoadTalkCustomWidgetsResult = {
  initialized: boolean
  widgets: CustomFeedWidgetInstance[]
}

type SaveTalkCustomWidgetsInput = {
  workspaceRoot: string
  widgets: CustomFeedWidgetInstance[]
}

type CustomFeedWidgetConnection = {
  id: string
  name: string
  mcpServerName: string | null
}

type CustomFeedWidgetRefreshInput = Pick<
  CustomFeedWidgetConfig,
  'instructions' | 'display'
> & {
  runId: string
  connections: CustomFeedWidgetConnection[]
}

type CustomWidgetExecutionResult = {
  cancelled?: boolean
  result: CustomWidgetResult | null
  assistantMessage: string
}

type CustomWidgetBuilderTurnInput = {
  runId: string
  threadId: string | null
  message: string
  fileContext: string | null
  attachments: TalkModeAttachment[]
}

type CustomWidgetConversationTurnResult = {
  runId: string
  threadId: string
  assistantMessage: string
}

type CustomWidgetBuilderTurnResult = CustomWidgetConversationTurnResult

type DynamicToolContentItem =
  | { type: 'inputText'; text: string }
  | { type: 'inputImage'; imageUrl: string }
  | { type: 'inputAudio'; audioUrl: string }

type CustomWidgetRendererToolCall = {
  requestId: string
  runId: string
  tool: string
  arguments: unknown
}

type CustomWidgetRendererToolCallResponse = {
  requestId: string
  success: boolean
  contentItems: DynamicToolContentItem[]
}

type CustomWidgetPreviewCaptureInput = {
  runId: string
  x: number
  y: number
  width: number
  height: number
}

type CustomWidgetPreviewCaptureResult = {
  filePath: string
  width: number
  height: number
}

type CustomWidgetRecommendationConnectedConnection =
  CustomFeedWidgetConnection & {
    description: string
  }

type CustomWidgetRecommendationSource =
  | {
      kind: 'connection'
      connectionId: string
    }
  | {
      kind: 'composio'
      toolkitSlug: string
    }

type CustomWidgetRecommendationCatalogTemplate = {
  id: string
  name: string
  description: string
  connectionNames: string[]
  featured: boolean
  searchTerms: string[]
  instructions: string
  display: CustomWidgetDisplay
  sources: CustomWidgetRecommendationSource[]
  sampleResult: CustomWidgetResult
}

type CustomWidgetRecommendation = {
  integrations?: ComposioIntegrationDetail[]
  id: string
  templateId: string | null
  name: string
  description: string
  instructions: string
  display: CustomWidgetDisplay
  sources: CustomWidgetRecommendationSource[]
  sampleResult: CustomWidgetResult
}

type CustomWidgetRecommendationInput = {
  runId: string
  connectedConnections: CustomWidgetRecommendationConnectedConnection[]
  catalogTemplates: CustomWidgetRecommendationCatalogTemplate[]
  threadId: string | null
  recommendations: CustomWidgetRecommendation[]
  message: string
}

type CustomWidgetRecommendationResult = CustomWidgetConversationTurnResult

type CustomWidgetFeedItemSelection = {
  kind: 'feed-item'
  itemIndex: number
}

type WidgetDemoInstructions = { builder: string; investigation: string }
type WidgetDemoStatus = WidgetDemoInstructions & { enabled: boolean; revision: number }

type CustomWidgetNumbersValueSelection = {
  kind: 'numbers-value'
  groupIndex: number
  valueIndex: number
}

type CustomWidgetMetricValueSelection = {
  kind: 'metric-value'
  groupIndex: number
  metricIndex: number
}

type CustomWidgetMetricPointSelection = {
  kind: 'metric-point'
  groupIndex: number
  metricIndex: number
  pointIndex: number
}

type CustomWidgetCalendarEventSelection = {
  kind: 'calendar-event'
  eventIndex: number
}

type CustomWidgetSelection =
  | CustomWidgetFeedItemSelection
  | CustomWidgetNumbersValueSelection
  | CustomWidgetMetricValueSelection
  | CustomWidgetMetricPointSelection
  | CustomWidgetCalendarEventSelection

type CustomWidgetQuestionInput = {
  runId?: string
  widgetName: string
  instructions: string
  connections: CustomFeedWidgetConnection[]
  result: CustomWidgetResult
  selections: CustomWidgetSelection[]
  history: CustomWidgetQuestionHistoryTurn[]
  question: string
}

type CustomWidgetQuestionHistoryTurn = {
  question: string
  answer: string
}

type CustomWidgetQuestionResult = {
  answer: string
}

type TalkTaskContextTurn = {
  id?: string
  role: 'user' | 'marble'
  text: string
}

type TalkTaskContext = {
  version: 1
  capturedAt: string
  source: 'talk' | 'holding' | 'custom_widget'
  turns: TalkTaskContextTurn[]
  files: TalkModeAttachedFile[]
  tools: TalkModeSelectedTool[]
  images: TalkModeAttachment[]
  selectedTasks: TalkModeSelectedChat[]
  holdingIntentionId?: string
  holdingDiscussionId?: string
  customWidget?: {
    widgetId: string
    widgetName: string
    instructions: string
    connections: CustomFeedWidgetConnection[]
    result: CustomWidgetResult
    selections: CustomWidgetSelection[]
  }
}

type TalkModeCardUpdate = {
  cardId: string
  prompt: string
  attachedFiles: TalkModeAttachedFile[]
}

type TalkModeSelectedTool = {
  id: string
  name: string
}

type TalkModeActiveHoldingContext = {
  intentionId: string
  question?: string
  draftOpen?: boolean
}

type TalkModeAmbientAvailableTool = {
  id: string
  name: string
  description?: string
  mcpServer?: {
    name: string
    tools: Array<{
      name: string
      title?: string
      description?: string
      inputSchema?: Record<string, unknown>
    }>
  }
}

type TalkModeExecutionTool = {
  serverName: string
  serverTitle?: string
  name: string
  title?: string
  description?: string
  inputSchema?: Record<string, unknown>
  requiresSignIn?: boolean
}

type TalkModeSuggestedTool = {
  id: string
  name: string
  description: string
  setupDescription: string
}

type GenerateTalkModeReplyInput = {
  message: string
  history?: TalkModeHistoryTurn[]
  memoryContext?: MarbleMemoryContext | null
  currentTask?: TalkModeTask | null
  activeCards?: TalkModeActiveCard[]
  holdingEnabled?: boolean
  composerMode: 'now' | 'later'
  holdingDocument: HallwayIntentionsDocument
  activeHoldingContext?: TalkModeActiveHoldingContext | null
  selectedChats?: TalkModeSelectedChat[]
  selectedTools?: TalkModeSelectedTool[]
  availableTools?: TalkModeAmbientAvailableTool[]
  executionTools?: TalkModeExecutionTool[]
  suggestedTools?: TalkModeSuggestedTool[]
  attachedFiles?: TalkModeAttachedFile[]
  workspaceContext?: GenerateAppWorkflowInput['workspaceContext']
  currentTurnImageAttachments?: TalkModeAttachment[]
  taskContext?: TalkTaskContext
}

type GenerateTalkModeReplyResult = {
  source: 'ai'
  requestId: string
  reply: string
  action:
    | { type: 'none' }
    | { type: 'task'; task: TalkModeTask }
    | { type: 'card_update'; cardUpdate: TalkModeCardUpdate }
    | { type: 'holding_open'; intentionId: string }
    | { type: 'holding_continue'; intentionId: string }
    | {
        type: 'holding_patch'
        patch: HallwayJsonPatchOperation[]
        focusIntentionId: string
        currentIntentionId: string | null
        document: HallwayIntentionsDocument
      }
}

type GenerateTalkModeDirectRunMetadataInput = {
  message: string
  taskContext?: TalkTaskContext
}

type GenerateTalkModeDirectRunMetadataResult = {
  source: 'ai'
  requestId: string
  label: string
  summary: string
}

type HallwayIntentionStatus = 'held' | 'done'

type HallwayMove = {
  id: string
  label: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  taskCardId?: string
  threadRootId?: string
  doingSummary?: string
  resultSummary?: string
  resultText?: string
  completedAt?: string
  resultViewedAt?: string
}

type HallwayIntention = {
  id: string
  title: string
  dueText: string
  firstMove: string
  holdingNote: string
  details: string[]
  status: HallwayIntentionStatus
  moves: HallwayMove[]
  taskDraft?: HallwayTaskDraft
  taskContext?: TalkTaskContext
}

type HallwayTaskDraft = TalkModeTask

type HallwayIntentionsDocument = {
  intentionsById: Record<string, HallwayIntention>
  intentionOrder: string[]
}

type HallwayJsonPatchOperation =
  | { op: 'add'; path: string; value: unknown }
  | { op: 'replace'; path: string; value: unknown }
  | { op: 'remove'; path: string }

type GenerateHallwayReplyInput = {
  message: string
  history?: TalkModeHistoryTurn[]
  memoryContext?: MarbleMemoryContext | null
  attachedFiles?: TalkModeAttachedFile[]
  workspaceContext?: GenerateAppWorkflowInput['workspaceContext']
  currentTurnImageAttachments?: TalkModeAttachment[]
  focusedPanel?: {
    focusedIntentionId: string
    panelTitle?: string
    timingLine?: string
    holdingLine?: string
    firstStep?: string
    doingSummary?: string
  }
  document: HallwayIntentionsDocument
}

type GenerateHallwayReplyResult = {
  source: 'ai'
  requestId: string
  reply: string
  patch: HallwayJsonPatchOperation[]
  focusIntentionId: string
  currentIntentionId: string | null
  document: HallwayIntentionsDocument
}

type HallwayActionPanelContent = {
  panelTitle: string
  timingLine: string | null
  holdingLine: string
  firstStep: string
  doingSummary: string
  task: TalkModeTask
  taskContext: TalkTaskContext
}

type HallwayReplyAction = 'ask_question' | 'show_draft'

type CancelHallwayGenerationResult = {
  cancelled: boolean
}

type GenerateHallwayActionPanelInput = {
  intention: HallwayIntention
  memoryContext?: MarbleMemoryContext | null
  availableTools?: TalkModeAmbientAvailableTool[]
  taskContext: TalkTaskContext
  workspaceContext?: GenerateAppWorkflowInput['workspaceContext']
}

type GenerateHallwayActionPanelResult = {
  source: 'ai'
  panel: HallwayActionPanelContent
  reply: string
  action: HallwayReplyAction
  discussion: HallwayDiscussion
  task: HallwayTaskDraft
  taskContext: TalkTaskContext
}

type HallwayDiscussionTurn = {
  role: 'user' | 'marble'
  text: string
  action: HallwayReplyAction | null
  createdAt: string
}

type HallwayDiscussion = {
  id: string
  intentionId?: string
  status: 'active' | 'completed'
  taskCardId?: string
  threadRootId?: string
  action: HallwayReplyAction | null
  createdAt: string
  updatedAt: string
  completedAt?: string
  turns: HallwayDiscussionTurn[]
}

type CommitHallwayDiscussionTurnInput = {
  workspaceRoot: string
  discussionId?: string
  intentionId?: string
  priorTurns?: TalkTaskContextTurn[]
  userMessage: string
  assistantReply: string
  action: HallwayReplyAction | null
  taskDraft: HallwayTaskDraft | null
  taskContext: TalkTaskContext | null
  document?: HallwayIntentionsDocument | null
}

type CommitHallwayDiscussionTurnResult = {
  discussion: HallwayDiscussion
  taskDraft: HallwayTaskDraft | null
  taskContext: TalkTaskContext | null
  document: HallwayIntentionsDocument
}

type GenerateHallwayDiscussionTurnInput = {
  discussionId?: string
  intention: HallwayIntention
  task: HallwayTaskDraft
  message: string
  memoryContext?: MarbleMemoryContext | null
  workspaceContext?: GenerateAppWorkflowInput['workspaceContext']
  currentTurnImageAttachments?: TalkModeAttachment[]
}

type GenerateHallwayDiscussionTurnResult = {
  source: 'ai'
  requestId: string
  discussion: HallwayDiscussion
  reply: string
  action: HallwayReplyAction
  task: HallwayTaskDraft
  taskContext: TalkTaskContext
}

type GetHallwayDiscussionRunContextInput = {
  discussionId?: string
  intentionId?: string
}

type GetHallwayDiscussionRunContextResult = {
  discussionId: string
  action: HallwayReplyAction | null
  turnCount: number
  turns: TalkTaskContextTurn[]
}

type LinkHallwayDiscussionTaskInput = {
  discussionId: string
  intentionId?: string
  taskCardId: string
  threadRootId: string
}

type LinkHallwayDiscussionTaskResult = {
  linked: boolean
}

type GenerateHallwayNextMoveInput = {
  intention: HallwayIntention
  completedMove: HallwayMove
  resultSummary: string
  resultText?: string
  memoryContext?: MarbleMemoryContext | null
}

type GenerateHallwayNextMoveResult = {
  source: 'ai'
  move: {
    label: string
  }
}

type LoadHallwayIntentionsInput = {
  workspaceRoot: string
}

type LoadHallwayIntentionsResult = {
  document: HallwayIntentionsDocument | null
}

type SaveHallwayIntentionsInput = {
  workspaceRoot: string
  document: HallwayIntentionsDocument
}

type SaveHallwayIntentionsResult = {
  saved: boolean
  document: HallwayIntentionsDocument
}

type GenerateTalkSavedTaskTurn = {
  prompt?: string
  status?: 'running' | 'completed' | 'failed'
  assistantText?: string
}

type GenerateTalkSavedTaskInput = {
  label: string
  summary?: string
  prompt: string
  turns?: GenerateTalkSavedTaskTurn[]
}

type GenerateTalkSavedTaskResult = {
  source: 'ai'
  title: string
  description: string
  prompt: string
}

type TalkModeAmbientUiModule<TItemKey extends string> = {
  shouldUpdate: boolean
} & Record<TItemKey, string[]>

type TalkModeAmbientSuggestion = {
  text: string
  toolId?: string
}

type GenerateTalkModeAmbientUiInput = {
  message: string
  marbleReply: string
  history?: TalkModeHistoryTurn[]
  memoryContext?: MarbleMemoryContext | null
  currentTask?: TalkModeTask | null
  activeCards?: TalkModeActiveCard[]
  selectedTools?: TalkModeSelectedTool[]
  availableTools: TalkModeAmbientAvailableTool[]
}

type GenerateTalkModeAmbientUiResult = {
  source: 'ai'
  modules: {
    tools: TalkModeAmbientUiModule<'orderedIds'>
    suggestions: {
      shouldUpdate: boolean
      items: TalkModeAmbientSuggestion[]
    }
    files: TalkModeAmbientUiModule<'items'>
  }
}

type GenerateTalkModeBubbleQuestionsResult = {
  source: 'ai'
  questions: string[]
}

type AppWorkflowSuggestion = {
  label: string
  summary?: string
  outputFolderName?: string
  prompt: string
  appIds?: string[]
  filePaths?: string[]
}

type WorkflowAmbientSuggestion = {
  text: string
  kind?: 'prompt' | 'tool' | 'file' | 'idea'
  appIds?: string[]
  filePaths?: string[]
}

type WorkflowGuidanceEntry = {
  source: 'text' | 'ambient'
  text: string
}

type TalkModeTaskCardState = {
  cardId: string
  threadRootId: string
  boardId?: string
  label: string
  summary: string
  prompt: string
  toolIds?: string[]
  instructionSkills?: Array<{
    name: string
    displayName: string
  }>
  x: number
  y: number
  createdAtMs: number
  updatedAtMs: number
  minimized?: boolean
  displayAttachments?: TalkModeAttachment[]
  /** Legacy Talk card rows saved this field before display attachments were named. */
  attachments?: TalkModeAttachment[]
}

type TalkModeTaskCardGroupState = {
  groupId: string
  boardId?: string
  label: string
  x: number
  y: number
  cardIds: string[]
  createdAtMs: number
  updatedAtMs: number
}

type TalkModeBoardState = {
  boardId: string
  sortIndex: number
  createdAtMs: number
  updatedAtMs: number
}

type TalkModeRunState = {
  id: string
  threadRootId: string
  workflowLabel: string | null
  appId: string | null
  filePath: string | null
  secondaryFilePath: string | null
  fileContextKey: string | null
  outputDirectoryRelativePath: string | null
  prompt: string
  selectedToolIds?: string[]
  displayAttachments?: TalkModeAttachment[]
  instructionSkills?: Array<{
    name: string
    displayName: string
  }>
  taskContext?: TalkTaskContext
  promptEdits?: ScheduledTaskPromptEdit[]
  createdAt: string
  status: 'running' | 'completed' | 'failed'
  exitCode?: number
  events: AgentStreamEvent[]
}

type TalkModeState = {
  version: 1
  boards?: TalkModeBoardState[]
  activeBoardId?: string
  runs: TalkModeRunState[]
  taskCards: TalkModeTaskCardState[]
  taskCardGroups: TalkModeTaskCardGroupState[]
  updatedAt: string
}

type CreateTalkModeBoardInput = {
  workspaceRoot: string
}

type SetActiveTalkModeBoardInput = {
  workspaceRoot: string
  boardId: string
}

type LoadTalkModeStateInput = {
  workspaceRoot: string
}

type LoadTalkModeStateResult = {
  state: TalkModeState | null
}

type UpsertClassicTaskRunInput = {
  workspaceRoot: string
  run: TalkModeRunState
}

type DeleteTaskThreadRunsInput = {
  workspaceRoot: string
  threadRootId: string
}

type SaveTalkModeStateInput = {
  workspaceRoot: string
  state: TalkModeState
}

type CreateTalkModeRunInput = {
  workspaceRoot: string
  run: TalkModeRunState
}

type AppendTalkModeRunEventInput = {
  workspaceRoot: string
  runId: string
  event: AgentStreamEvent
}

type CreateTalkModeTaskCardInput = {
  workspaceRoot: string
  card: Omit<TalkModeTaskCardState, 'cardId' | 'attachments'>
}

type CreateTalkModeTaskSnapshotInput = {
  workspaceRoot: string
  runs: TalkModeRunState[]
  card: Omit<TalkModeTaskCardState, 'cardId' | 'attachments'>
}

type UpdateTalkModeTaskCardMetadataInput = Pick<TalkModeTaskCardState, 'cardId' | 'label' | 'summary'> & {
  workspaceRoot: string
}

type UpdateTalkModeTaskCardLayoutInput = {
  workspaceRoot: string
  cardId: string
  x: number
  y: number
  minimized: boolean
  boardId?: string
}

type UpdateTalkModeTaskCardActivityInput = {
  workspaceRoot: string
  cardId: string
  updatedAtMs: number
}

type DeleteTalkModeTaskCardInput = {
  workspaceRoot: string
  cardId: string
}

type UpsertTalkModeTaskCardGroupInput = {
  workspaceRoot: string
  group: TalkModeTaskCardGroupState
}

type DeleteTalkModeTaskCardGroupInput = {
  workspaceRoot: string
  groupId: string
}

type GenerateTalkTaskGroupLabelInput = {
  cards: Array<{
    label: string
    summary?: string
  }>
}

type GenerateTalkTaskGroupLabelResult = {
  source: 'ai'
  label: string
}

type ScheduledTaskSource = 'talk-save-task'

type AppIconName = 'image' | 'file-code'

type ScheduledTaskConnector = {
  id: string
  name: string
  iconUrl: string
  iconName?: AppIconName
  color: string
}

type ScheduledTaskInput = {
  key: string
  label: string
  required: boolean
  defaultValue: string
  example?: string
}

type ScheduledTaskSimpleView = {
  summary: string
  slots: WorkflowSimpleViewSlot[]
}

type ScheduledTask = {
  id: string
  name: string
  description: string
  prompt: string
  source?: ScheduledTaskSource
  simpleView?: ScheduledTaskSimpleView
  outputFolderName?: string
  outputDirectoryRelativePath?: string
  connectors: ScheduledTaskConnector[]
  workspaceRoot: string
  createdAt: string
  updatedAt: string
  lastRunAt: string | null
  lastRunStatus: ScheduledTaskRunStatus | null
  runCount: number
  latestRun: {
    id: string
    status: ScheduledTaskRunStatus
    createdAt: string
    startedAt: string | null
    completedAt: string | null
    exitCode: number | null
    error: string | null
  } | null
}

type ScheduledTaskRunStatus = 'queued' | 'running' | 'completed' | 'failed'

type ScheduledTaskPromptEdit = {
  id: string
  label: string
  originalText: string
  value: string
}

type ScheduledTaskRun = {
  id: string
  taskId: string
  prompt: string
  outputDirectoryRelativePath?: string
  promptEdits?: ScheduledTaskPromptEdit[]
  createdAt: string
  startedAt: string | null
  completedAt: string | null
  status: ScheduledTaskRunStatus
  exitCode: number | null
  error: string | null
  events: AgentStreamEvent[]
}

type ScheduledTaskWithRuns = {
  task: ScheduledTask
  runs: ScheduledTaskRun[]
}

type SaveScheduledTaskInput = {
  id?: string
  name: string
  description: string
  prompt: string
  source?: ScheduledTaskSource
  simpleView?: ScheduledTaskSimpleView
  outputFolderName?: string
  outputDirectoryRelativePath?: string
  connectors?: ScheduledTaskConnector[]
  workspaceRoot: string
}

type WorkflowCapabilityDescriptor = {
  name?: string
  displayName?: string
  description?: string | null
}

type WorkflowCapabilityGroup = {
  id: string
  name: string
  tools: WorkflowCapabilityDescriptor[]
}

type GenerateAppWorkflowInput = {
  groups: WorkflowCapabilityGroup[]
  availableGroups?: WorkflowCapabilityGroup[]
  fileContexts?: Array<{
    fileName: string
    relativePath: string
    type?: 'file' | 'directory'
    mimeType?: string
    size?: number
    attachmentMode?: 'full' | 'filename-only'
    attachmentSkipReasons?: string[]
    recursiveItemCount?: number
    contentPreview?: string
  }>
  fileContext?: {
    fileName: string
    relativePath: string
    type?: 'file' | 'directory'
    mimeType?: string
    size?: number
    attachmentMode?: 'full' | 'filename-only'
    attachmentSkipReasons?: string[]
    recursiveItemCount?: number
    contentPreview?: string
  }
  workspaceContext?: {
    tree?: string
    files?: Array<{
      fileName: string
      relativePath: string
      type?: 'file' | 'directory'
      mimeType?: string
      size?: number
      attachmentMode?: 'full' | 'filename-only'
      attachmentSkipReasons?: string[]
      recursiveItemCount?: number
      contentPreview?: string
    }>
  }
  memoryContext?: MarbleMemoryContext
  guidanceHistory?: WorkflowGuidanceEntry[]
}

type GenerateAppWorkflowResult = {
  source: 'static' | 'ai'
  suggestions: AppWorkflowSuggestion[]
}

type GenerateWorkflowAmbientSuggestionsInput = {
  groups?: GenerateAppWorkflowInput['groups']
  availableGroups?: GenerateAppWorkflowInput['availableGroups']
  fileContexts?: GenerateAppWorkflowInput['fileContexts']
  workspaceContext?: GenerateAppWorkflowInput['workspaceContext']
  memoryContext?: GenerateAppWorkflowInput['memoryContext']
  current?: AppWorkflowSuggestion[]
  discarded?: AppWorkflowSuggestion[]
  guidanceHistory?: WorkflowGuidanceEntry[]
  count?: number
}

type GenerateWorkflowAmbientSuggestionsResult = {
  source: 'ai' | 'fallback'
  suggestions: WorkflowAmbientSuggestion[]
}

type GenerateWorkflowToolbarTooltipsInput = {
  groups: GenerateAppWorkflowInput['groups']
  current?: AppWorkflowSuggestion[]
  guidanceHistory?: WorkflowGuidanceEntry[]
}

type GenerateWorkflowToolbarTooltipsResult = {
  source: 'ai' | 'fallback'
  descriptions: Record<string, string>
}

type DetectWorkflowInputsInput = {
  prompt: string
  services?: string[]
  groups?: WorkflowCapabilityGroup[]
  memoryContext?: GenerateAppWorkflowInput['memoryContext']
}

type DetectWorkflowInputsResult = {
  source: 'ai' | 'fallback'
  inputs: ScheduledTaskInput[]
}

type DetectWorkflowPromptKeywordsInput = {
  prompt: string
  services?: string[]
  groups?: WorkflowCapabilityGroup[]
  memoryContext?: GenerateAppWorkflowInput['memoryContext']
}

type DetectWorkflowPromptKeywordsResult = {
  source: 'ai' | 'fallback'
  keywords: string[]
}

type WorkflowSimpleViewSlot = {
  id: string
  label: string
  text: string
}

type GenerateWorkflowSimpleViewInput = {
  prompt: string
  services?: string[]
  memoryContext?: GenerateAppWorkflowInput['memoryContext']
}

type GenerateWorkflowSimpleViewResult = {
  source: 'ai' | 'fallback'
  summary: string
  slots: WorkflowSimpleViewSlot[]
}

type WorkflowPromptTemplateControl =
  | {
      id: string
      type: 'editable'
      label: string
      value: string
      options: []
      selected: []
      addable: false
    }
  | {
      id: string
      type: 'multi-select'
      label: string
      value: ''
      options: string[]
      selected: string[]
      addable: boolean
    }
  | {
      id: string
      type: 'single-select'
      label: string
      value: ''
      options: string[]
      selected: string[]
      addable: false
    }

type GenerateWorkflowPromptTemplateInput = {
  prompt: string
  attachedToolNames?: string[]
  memoryContext?: GenerateAppWorkflowInput['memoryContext']
}

type GenerateWorkflowPromptTemplateResult = {
  source: 'ai' | 'fallback'
  template: string
  controls: WorkflowPromptTemplateControl[]
}

type WorkflowPromptTemplateSuggestion = {
  id: string
  label: string
  instruction: string
}

type GenerateWorkflowPromptTemplateSuggestionsInput = {
  prompt: string
  services?: string[]
  memoryContext?: GenerateAppWorkflowInput['memoryContext']
}

type GenerateWorkflowPromptTemplateSuggestionsResult = {
  source: 'ai' | 'fallback'
  suggestions: WorkflowPromptTemplateSuggestion[]
}

type ApplyWorkflowPromptTemplateSuggestionInput = {
  prompt: string
  suggestion: string
  instruction: string
  services?: string[]
  targetServices?: string[]
  targetFiles?: GenerateAppWorkflowInput['fileContexts']
  memoryContext?: GenerateAppWorkflowInput['memoryContext']
}

type ApplyWorkflowPromptTemplateSuggestionResult = {
  source: 'ai' | 'fallback'
  prompt: string
  label?: string
  summary?: string
  outputFolderName?: string
}

type GenerateWorkflowPreviewHtmlInput = {
  workflow: AppWorkflowSuggestion
  groups?: GenerateAppWorkflowInput['groups']
  fileContexts?: GenerateAppWorkflowInput['fileContexts']
  workspaceContext?: GenerateAppWorkflowInput['workspaceContext']
  memoryContext?: GenerateAppWorkflowInput['memoryContext']
}

type GenerateWorkflowPreviewHtmlResult = {
  source: 'ai' | 'fallback'
  html: string
}

type CaptureWorkflowPreviewImageInput = {
  previewHtml: string
  width?: number
  height?: number
}

type CaptureWorkflowPreviewImageResult = {
  dataUrl: string
  mimeType: 'image/png'
  width: number
  height: number
  byteSize: number
  capturedAt: string
}

type CodexRunImageContext = {
  dataUrl: string
  displayName?: string
  mimeType?: string
  width?: number
  height?: number
  byteSize?: number
  capturedAt?: string
  source?: string
  path?: string
}

type WorkflowPreviewQuickAction = {
  label: string
  prompt: string
  type: 'quick' | 'custom'
}

type SuggestWorkflowPreviewActionsInput = {
  workflow: AppWorkflowSuggestion
  target: {
    tagName: string
    textContent?: string
    outerHTML: string
  }
  groups?: GenerateAppWorkflowInput['groups']
  fileContexts?: GenerateAppWorkflowInput['fileContexts']
  workspaceContext?: GenerateAppWorkflowInput['workspaceContext']
}

type SuggestWorkflowPreviewActionsResult = {
  source: 'ai' | 'fallback'
  actions: WorkflowPreviewQuickAction[]
}

type EditWorkflowPreviewElementInput = {
  workflow: AppWorkflowSuggestion
  instruction: string
  currentHtml: string
  forceScope?: 'preview'
  target: {
    tagName: string
    textContent?: string
    outerHTML: string
  }
  groups?: GenerateAppWorkflowInput['groups']
  fileContexts?: GenerateAppWorkflowInput['fileContexts']
  workspaceContext?: GenerateAppWorkflowInput['workspaceContext']
}

type EditWorkflowPreviewElementResult = {
  source: 'ai' | 'fallback'
  scope: 'element' | 'preview' | 'remove'
  html: string
}

type WorkflowPreviewPromptEditHistoryItem = {
  instruction: string
  scope: 'element' | 'preview' | 'remove'
  targetTag: string
  targetText?: string
  appliedAt?: string
}

type SyncWorkflowPreviewPromptInput = {
  workflow: AppWorkflowSuggestion
  currentPrompt: string
  previewHtml: string
  editHistory: WorkflowPreviewPromptEditHistoryItem[]
  groups?: GenerateAppWorkflowInput['groups']
  fileContexts?: GenerateAppWorkflowInput['fileContexts']
  workspaceContext?: GenerateAppWorkflowInput['workspaceContext']
  memoryContext?: GenerateAppWorkflowInput['memoryContext']
}

type SyncWorkflowPreviewPromptResult = {
  source: 'ai' | 'fallback'
  prompt: string
}

type RefineAppWorkflowInput = {
  groups: GenerateAppWorkflowInput['groups']
  availableGroups?: GenerateAppWorkflowInput['availableGroups']
  fileContexts?: GenerateAppWorkflowInput['fileContexts']
  workspaceContext?: GenerateAppWorkflowInput['workspaceContext']
  memoryContext?: GenerateAppWorkflowInput['memoryContext']
  current: AppWorkflowSuggestion[]
  discarded: AppWorkflowSuggestion[]
  count: number
  guidance?: string
  guidanceHistory?: WorkflowGuidanceEntry[]
}

type UpdateMarbleMemoryInput = {
  text: string
  source?: MarbleMemoryNote['source']
  workspaceRoot?: string | null
}

type AppendMarbleMemoryInput = {
  text: string
  workspaceRoot?: string | null
}

type RefineAppWorkflowResult = {
  source: 'ai'
  suggestions: AppWorkflowSuggestion[]
}

type DraftWorkflowThreadAppExtensionInput = {
  label?: string
  initialPrompt: string
  currentPrompt?: string
  turns: Array<{
    prompt: string
    assistantResponse?: string
  }>
  selectedApps?: Array<{
    id: string
    name: string
  }>
  draftInstruction?: string
  services?: string[]
  groups?: DetectWorkflowInputsInput['groups']
  memoryContext?: GenerateAppWorkflowInput['memoryContext']
}

type DraftWorkflowThreadAppExtensionResult = {
  source: 'llm' | 'fallback'
  prompt: string
}

type WorkflowDeleteFileConfidence = 'high' | 'medium' | 'low'

type WorkflowDeleteFileCandidate = {
  relativePath: string
  confidence: WorkflowDeleteFileConfidence
  reason: string
}

type IdentifyWorkflowDeleteFilesTurn = {
  id?: string
  prompt?: string
  createdAt?: string
  status?: 'running' | 'completed' | 'failed'
  events?: AgentStreamEvent[]
}

type IdentifyWorkflowDeleteFilesInput = {
  label?: string
  turns?: IdentifyWorkflowDeleteFilesTurn[]
  workspaceFiles?: WorkspaceEntry[]
}

type IdentifyWorkflowDeleteFilesResult = {
  source: 'ai' | 'fallback'
  files: WorkflowDeleteFileCandidate[]
  model?: string | null
  requestId?: string | null
  error?: string
}

type WorkflowDeleteKeepCandidateFile = {
  relativePath: string
  name?: string
  size?: number
  modifiedAt?: string
  reason?: string
}

type WorkflowDeleteKeepFileRecommendation = {
  relativePath: string
  reason: string
}

type RecommendWorkflowDeleteKeptFilesInput = {
  label?: string
  turns?: IdentifyWorkflowDeleteFilesTurn[]
  workspaceMemory?: MarbleMemoryContext | null
  candidateFiles?: WorkflowDeleteKeepCandidateFile[]
}

type RecommendWorkflowDeleteKeptFilesResult = {
  source: 'ai'
  keepFiles: WorkflowDeleteKeepFileRecommendation[]
  model?: string | null
  requestId?: string | null
}

type CodexAuthDiagnostic = {
  authMethod: 'apikey' | 'chatgpt' | 'chatgptAuthTokens' | null
  accountType: string | null
  authenticatedWithChatGpt: boolean
  requiresOpenaiAuth: boolean | null
  planType: string | null
}

type CodexRunAuthDiagnostic = {
  providerId: AiConnectionSummary['providerId']
  providerMode: 'openai'
  aiAuthMethod: 'managed' | 'api_key' | null
  codexAccount: CodexAuthDiagnostic | null
}

type AgentStreamEvent =
  | {
      type: 'session.started'
      threadId?: string
      prompt: string
      command: string
      projectPath: string
      mode: 'new' | 'resume'
      providerId?: AiConnectionSummary['providerId']
      model?: string | null
      isDemo?: boolean
      providerMode?: 'openai'
      aiAuthMethod?: 'managed' | 'api_key' | null
      codexAuth?: CodexRunAuthDiagnostic
      timestamp: string
    }
  | {
      type: 'agent.output'
      stream: 'stdout' | 'stderr'
      raw?: string
      parsed?: unknown
      timestamp: string
    }
  | {
      type: 'workspace.diff'
      diff: string
      timestamp: string
    }
  | {
      type: 'session.artifact'
      groupId: string
      label: string
      relativePath: string
      timestamp: string
    }
  | {
      type: 'session.complete'
      exitCode: number
      success: boolean
      timestamp: string
    }
  | {
      type: 'session.error'
      message: string
      timestamp: string
    }

type CodexMcpTransport =
  | {
      type: 'streamable_http'
      url: string
      bearer_token_env_var: string | null
      http_headers: Record<string, string> | null
      env_http_headers: Record<string, string> | null
    }
  | {
      type: 'stdio'
      command: string
      args: string[] | null
      env: Record<string, string> | null
      env_vars: string[] | null
      cwd: string | null
    }

type CodexMcpServerSummary = {
  name: string
  enabled: boolean
  disabled_reason: string | null
  transport: CodexMcpTransport
  startup_timeout_sec: number | null
  tool_timeout_sec: number | null
  auth_status?: string | null
  displayMetadata?: CustomMcpDisplayMetadata | null
}

type CodexMcpServerConfig = CodexMcpServerSummary & {
  enabled_tools?: string[] | null
  disabled_tools?: string[] | null
}

type CodexMcpIcon = {
  src: string
  mimeType?: string | null
  sizes?: string[] | null
}

type CodexMcpToolStatus = {
  name: string
  title?: string | null
  description?: string | null
  icons?: CodexMcpIcon[] | null
  inputSchema?: Record<string, unknown> | null
  annotations?: {
    title?: string | null
    readOnlyHint?: boolean | null
    destructiveHint?: boolean | null
    idempotentHint?: boolean | null
    openWorldHint?: boolean | null
    [key: string]: unknown
  } | null
}

type CodexMcpServerStatus = {
  name: string
  serverInfo?: {
    name?: string | null
    title?: string | null
    description?: string | null
    websiteUrl?: string | null
    icons?: CodexMcpIcon[] | null
  } | null
  tools: Record<string, CodexMcpToolStatus>
  resources: unknown[]
  resourceTemplates: unknown[]
  authStatus?: string | null
  transportError?: string | null
  displayMetadata?: CustomMcpDisplayMetadata | null
}

type CustomMcpDisplayMetadata = {
  displayName: string
  description: string
  brandDomain: string | null
  sourceUrl: string | null
  iconSource: 'favicon' | null
  iconUrl: string | null
}

type CodexCommandResult = {
  command: string
  exitCode: number
  stdout: string
  stderr: string
}

type CodexAuthStatus = {
  authMethod: 'apikey' | 'chatgpt' | 'chatgptAuthTokens' | null
  accountType: string | null
  requiresOpenaiAuth: boolean | null
  email: string | null
  planType: string | null
  lastChatGptLoginId: string | null
  lastChatGptLoginSucceeded: boolean | null
  lastChatGptLoginError: string | null
  chatGptAccounts: Array<{ clientId: string; label: string; active: boolean }>
}

type CodexChatGptLoginStartResult = {
  loginId: string
}

type CodexInstruction = {
  skillName: string
  name: string
  description: string
  playbook: string
}

type CreateCodexInstructionInput = {
  name: string
  description: string
  playbook: string
}

type UpdateCodexInstructionInput = CreateCodexInstructionInput & {
  skillName: string
}

type AddCodexMcpServerInput =
  | {
      name: string
      originalName?: string
      transport: 'streamable_http'
      url: string
      authMode: 'none' | 'oauth' | 'auto' | 'bearer_token'
      bearerToken?: string
      startupTimeoutSec?: number
      toolTimeoutSec?: number
      displayName?: string
      description?: string
      sourceUrl?: string
      brandDomain?: string
    }
  | {
      name: string
      originalName?: string
      transport: 'stdio'
      command: string
      args?: string[]
      env?: Record<string, string>
      startupTimeoutSec?: number
      toolTimeoutSec?: number
      displayName?: string
      description?: string
      sourceUrl?: string
      brandDomain?: string
    }

type AutomaticCustomMcpCredential = {
  kind: 'env' | 'bearer_token' | 'http_header'
  name: string
  label: string
  requirement: 'required' | 'optional'
  description: string
  helpUrl: string | null
}

type AutomaticCustomMcpAnalysis =
  | {
      status: 'insufficient'
      sourceUrl: string
      message: string
    }
  | {
      status: 'ready'
      sourceUrl: string
      message: string
      displayName: string
      description: string
      name: string
      brandDomain?: string
      options: AutomaticCustomMcpConnectionOption[]
      recommendedOptionId: string | null
    }

type AutomaticCustomMcpConnectionOption = {
  id: string
  label: string
  description: string
  supported: boolean
  unsupportedReason: string | null
  credentials: AutomaticCustomMcpCredential[]
  config:
    | {
        transport: 'streamable_http' | 'sse'
        url: string
        authMode:
          | 'none'
          | 'oauth'
          | 'bearer_token'
          | 'custom_header'
        accessLevel: 'tool_calls' | 'discovery_only' | 'unknown'
        headerName: string | null
      }
    | {
        transport: 'stdio'
        command: string
        args: string[]
        env: Record<string, string>
      }
    | {
        transport: 'unknown'
        address: string | null
      }
}

type Unsubscribe = () => void

type MarbleAgentWorkflowPromptInput = {
  prompt: string
  label?: string | null
  appId?: string | null
  outputFolderName?: string | null
  outputDirectoryRelativePath?: string | null
  sandboxMode?: SandboxMode | null
  hiddenContext?: string | null
  hiddenImages?: CodexRunImageContext[] | null
}

type MarbleAgentWorkflowPromptResult = {
  runId: string
  threadRootId: string
  appId: string | null
  label: string | null
}

type MarbleAgentWorkflowRunState = {
  runId: string
  threadRootId: string
  appId: string | null
  label: string | null
  prompt: string
  status: 'running' | 'completed' | 'failed'
  eventCount: number
  exitCode?: number
} | null

interface Window {
  marble: MarbleRendererApi & {
    getPathForFile: (file: File) => string
  }
  __marbleAgent?: {
    runWorkflowPrompt?: (
      input: MarbleAgentWorkflowPromptInput,
    ) => Promise<MarbleAgentWorkflowPromptResult>
    getWorkflowRun?: (runId: string) => MarbleAgentWorkflowRunState
  }
}

interface ImportMetaEnv {
  readonly VITE_MARBLEOS_E2E_TEST_HOOKS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
