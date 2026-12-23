import { ComposioIntegrationDefinitionSchema, ComposioIntegrationDetailSchema, ComposioToolkitSlugSchema } from '../shared/composio-integration.js'
import { z } from 'zod'
import { RELEASE_CHANNELS } from '../shared/release-channels.js'
import { CODEX_REASONING_EFFORTS } from '../shared/codex-reasoning-effort.js'
import {
  HallwayIntentionSchema,
  HallwayIntentionsDocumentSchema,
  HallwayJsonPatchOperationSchema,
  HallwayMoveSchema,
  HallwayTaskDraftSchema,
} from './hallway/contract.mjs'
import { HALLWAY_REPLY_ACTIONS } from './hallway/reply-action.mjs'
import { TalkTaskContextSchema } from './task-context-contract.mjs'
import {
  TalkModeAttachedFileSchema,
  TalkModeAttachmentSchema,
  TalkModeTaskSchema,
  TalkModeTaskToolSchema,
} from './talk-task-contract.mjs'
import {
  CustomFeedWidgetInstanceSchema,
  CustomFeedWidgetRefreshInputSchema,
  CustomFeedWidgetResultSchema,
  CustomWidgetQuestionInputSchema,
  CustomWidgetQuestionResultSchema,
  CustomWidgetRecommendationInputSchema,
  CustomWidgetConversationTurnResultSchema,
} from './custom-feed-widget.mjs'

const EmptyObjectSchema = z.object({})
const ChatGptModelSchema = z.string().min(1)
const WidgetDemoStatusSchema = z.object({
  enabled: z.boolean(), revision: z.number().int().nonnegative(),
  builder: z.string(), investigation: z.string(),
})
const WidgetDemoInstructionsSchema = z.object({
  builder: z.string().max(16000), investigation: z.string().max(16000),
}).strict()
const LooseObjectSchema = z.object({}).catchall(z.unknown())
const TalkModeAvailableToolSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  mcpServer: z
    .object({
      name: z.string(),
      tools: z.array(
        z.object({
          name: z.string(),
          title: z.string().optional(),
          description: z.string().optional(),
          inputSchema: LooseObjectSchema.optional(),
        }),
      ),
    })
    .optional(),
})
const TalkModeExecutionToolSchema = z.object({
  serverName: z.string(),
  serverTitle: z.string().optional(),
  name: z.string(),
  title: z.string().optional(),
  description: z.string().optional(),
  inputSchema: LooseObjectSchema.optional(),
  requiresSignIn: z.boolean().optional(),
})
const TalkModeSuggestedToolSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  setupDescription: z.string(),
})
const SandboxModeSchema = z.enum(['read-only', 'workspace-write', 'danger-full-access'])
const CodexReasoningEffortSchema = z.enum(CODEX_REASONING_EFFORTS)
const MarbleExperienceModeSchema = z.enum(['classic', 'talk-beta'])
const TalkSurfaceSchema = z.enum(['home', 'hallway'])
const TalkThemeSchema = z.enum(['original', 'aqua', 'pink'])
const AppearanceModeSchema = z.enum(['light', 'dark'])
const CodexRunModeSchema = z.enum(['chat', 'workflow_manual'])
const CodexRunImageContextSchema = z.object({
  dataUrl: z.string(),
  displayName: z.string().optional(),
  mimeType: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  byteSize: z.number().optional(),
  capturedAt: z.string().optional(),
  source: z.string().optional(),
  path: z.string().optional(),
})
const DynamicToolContentItemSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('inputText'), text: z.string() }).strict(),
  z.object({ type: z.literal('inputImage'), imageUrl: z.string() }).strict(),
  z.object({ type: z.literal('inputAudio'), audioUrl: z.string() }).strict(),
])
const CustomWidgetExecutionResultSchema = z
  .object({
    cancelled: z.boolean().optional(),
    result: CustomFeedWidgetResultSchema.nullable(),
    assistantMessage: z.string(),
  })
  .strict()
const CustomWidgetBuilderTurnInputSchema = z
  .object({
    runId: z.uuid(),
    threadId: z.string().trim().min(1).nullable(),
    message: z.string().trim().min(1).max(2_000),
    fileContext: z.string().nullable(),
    attachments: z.array(TalkModeAttachmentSchema).max(8),
  })
  .strict()
const CustomWidgetRendererToolCallResponseSchema = z
  .object({
    requestId: z.uuid(),
    success: z.boolean(),
    contentItems: z.array(DynamicToolContentItemSchema),
  })
  .strict()
const CustomWidgetPreviewCaptureInputSchema = z
  .object({
    runId: z.uuid(),
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().positive(),
    height: z.number().finite().positive(),
  })
  .strict()
const StopCodexRunOptionsSchema = z.object({
  message: z.string().optional(),
  completeSilently: z.boolean().optional(),
  finalizeImmediately: z.boolean().optional(),
})
const ReleaseChannelSchema = z.enum(RELEASE_CHANNELS)
const AppUpdateStatusSchema = z.object({
  status: z.enum(['idle', 'checking', 'downloaded', 'error']),
  version: z.string().nullable(),
  downloadedAt: z.string().nullable(),
  error: z.string().nullable(),
})
const WorkspaceEntrySchema = z.object({
  name: z.string(),
  relativePath: z.string(),
  absolutePath: z.string(),
  type: z.enum(['file', 'directory']),
  size: z.number(),
  modifiedAt: z.string(),
})
const TalkModeCurrentTaskSchema = z.object({
  label: z.string(),
  summary: z.string(),
  prompt: z.string(),
  tools: z.array(TalkModeTaskToolSchema).optional(),
  attachedFiles: z.array(TalkModeAttachedFileSchema).optional(),
  attachments: z.array(TalkModeAttachmentSchema).optional(),
})
const TalkModeCardUpdateSchema = z.object({
  cardId: z.string(),
  prompt: z.string(),
  attachedFiles: z.array(TalkModeAttachedFileSchema),
})
const TalkModeActiveHoldingContextSchema = z.object({
  intentionId: z.string(),
  question: z.string().optional(),
  draftOpen: z.boolean().optional(),
})
const HallwayReplyActionSchema = z.enum(HALLWAY_REPLY_ACTIONS)
const HallwayDiscussionSchema = z.object({
  id: z.string(),
  intentionId: z.string().optional(),
  status: z.enum(['active', 'completed']),
  taskCardId: z.string().optional(),
  threadRootId: z.string().optional(),
  action: HallwayReplyActionSchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().optional(),
  turns: z.array(
    z.object({
      role: z.enum(['user', 'marble']),
      text: z.string(),
      action: HallwayReplyActionSchema.nullable(),
      createdAt: z.string(),
    }),
  ),
})
const TalkModeSelectedChatSchema = z.object({
  id: z.string(),
  label: z.string(),
  summary: z.string().optional(),
  status: z.enum(['running', 'completed', 'failed']),
  startedAgo: z.string().optional(),
  lastUpdatedAgo: z.string().optional(),
  latestAssistantOutput: z.string().optional(),
  artifactPreviews: z
    .array(
      z.object({
        path: z.string(),
        preview: z.string(),
      }),
    )
    .optional(),
})
const TalkModeReplyActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('none') }),
  z.object({ type: z.literal('task'), task: TalkModeTaskSchema }),
  z.object({
    type: z.literal('card_update'),
    cardUpdate: TalkModeCardUpdateSchema,
  }),
  z.object({
    type: z.literal('holding_open'),
    intentionId: z.string(),
  }),
  z.object({
    type: z.literal('holding_continue'),
    intentionId: z.string(),
  }),
  z.object({
    type: z.literal('holding_patch'),
    patch: z.array(HallwayJsonPatchOperationSchema),
    focusIntentionId: z.string(),
    currentIntentionId: z.string().nullable(),
    document: HallwayIntentionsDocumentSchema,
  }),
])
const TalkModeSaveTaskTurnSchema = z.object({
  prompt: z.string().optional(),
  status: z.enum(['running', 'completed', 'failed']).optional(),
  assistantText: z.string().optional(),
})
const GenerateTalkSavedTaskInputSchema = z.object({
  label: z.string(),
  summary: z.string().optional(),
  prompt: z.string(),
  turns: z.array(TalkModeSaveTaskTurnSchema).optional(),
})
const GenerateTalkSavedTaskResultSchema = z.object({
  source: z.literal('ai'),
  title: z.string(),
  description: z.string(),
  prompt: z.string(),
})
const GenerateTalkTaskGroupLabelInputSchema = z.object({
  cards: z
    .array(
      z.object({
        label: z.string(),
        summary: z.string().optional(),
      }),
    )
    .min(1),
})
const GenerateTalkTaskGroupLabelResultSchema = z.object({
  source: z.literal('ai'),
  label: z.string().min(1),
})
const GenerateTalkModeDirectRunMetadataInputSchema = z
  .object({
    message: z.string().min(1),
    taskContext: TalkTaskContextSchema.optional(),
  })
  .strict()
const GenerateTalkModeDirectRunMetadataResultSchema = z
  .object({
    source: z.literal('ai'),
    requestId: z.string().min(1),
    label: z.string().min(1),
    summary: z.string().min(1),
  })
  .strict()
const WorkspaceSnapshotSchema = z.object({
  root: z.string(),
  files: z.array(WorkspaceEntrySchema),
})
const ArtifactRevisionDirectionSchema = z.enum(['previous', 'next'])
const ArtifactRevisionSummarySchema = z.object({
  id: z.string(),
  operation: z.string(),
  path: z.string().nullable().optional(),
  workspacePath: z.string().nullable().optional(),
  maskPath: z.string().nullable().optional(),
  maskWorkspacePath: z.string().nullable().optional(),
  parentRevisionId: z.string().nullable().optional(),
  createdAt: z.string().optional(),
  prompt: z.string().nullable().optional(),
  referencePaths: z.array(z.string()).optional(),
})
const ArtifactRevisionStateSchema = z.object({
  artifactPath: z.string(),
  manifestPath: z.string().nullable(),
  hasRevisions: z.boolean(),
  revisionCount: z.number(),
  currentRevisionId: z.string().nullable(),
  currentRevisionIndex: z.number(),
  canUndo: z.boolean(),
  canRedo: z.boolean(),
  revisions: z.array(ArtifactRevisionSummarySchema),
})
const WorkspaceListItemSchema = z.object({
  name: z.string(),
  root: z.string(),
  modifiedAt: z.string(),
})
const WorkspaceDeleteResultSchema = z.object({
  root: z.string(),
  currentWorkspaceRoot: z.string().nullable(),
})
const OpenWorkspaceDefaultLocationSchema = z.enum([
  'current',
  'documents',
  'managedWorkspaces',
])
const WorkflowDeleteFileConfidenceSchema = z.enum(['high', 'medium', 'low'])
const WorkflowDeleteFileCandidateSchema = z.object({
  relativePath: z.string(),
  confidence: WorkflowDeleteFileConfidenceSchema,
  reason: z.string(),
})
const WorkflowDeleteKeepCandidateFileSchema = z.object({
  relativePath: z.string(),
  name: z.string().optional(),
  size: z.number().optional(),
  modifiedAt: z.string().optional(),
  reason: z.string().optional(),
})
const WorkflowDeleteKeepFileRecommendationSchema = z.object({
  relativePath: z.string(),
  reason: z.string(),
})
const IdentifyWorkflowDeleteFilesTurnSchema = z.object({
  id: z.string().optional(),
  prompt: z.string().optional(),
  createdAt: z.string().optional(),
  status: z.enum(['running', 'completed', 'failed']).optional(),
  events: z.array(LooseObjectSchema).optional(),
})
const IdentifyWorkflowDeleteFilesInputSchema = z.object({
  label: z.string().optional(),
  turns: z.array(IdentifyWorkflowDeleteFilesTurnSchema).optional(),
  workspaceFiles: z.array(WorkspaceEntrySchema).optional(),
})
const IdentifyWorkflowDeleteFilesResultSchema = z.object({
  source: z.enum(['ai', 'fallback']),
  files: z.array(WorkflowDeleteFileCandidateSchema),
  model: z.string().nullable().optional(),
  requestId: z.string().nullable().optional(),
  error: z.string().optional(),
})
const RecommendWorkflowDeleteKeptFilesInputSchema = z.object({
  label: z.string().optional(),
  turns: z.array(IdentifyWorkflowDeleteFilesTurnSchema).optional(),
  workspaceMemory: LooseObjectSchema.nullable().optional(),
  candidateFiles: z.array(WorkflowDeleteKeepCandidateFileSchema).optional(),
})
const RecommendWorkflowDeleteKeptFilesResultSchema = z.object({
  source: z.literal('ai'),
  keepFiles: z.array(WorkflowDeleteKeepFileRecommendationSchema),
  model: z.string().nullable().optional(),
  requestId: z.string().nullable().optional(),
})

const ScheduledTaskSourceSchema = z.enum(['talk-save-task'])

const ScheduledTaskConnectorSchema = z.object({
  id: z.string(),
  name: z.string(),
  iconUrl: z.string(),
  iconName: z.string().optional(),
  color: z.string(),
})

const ScheduledTaskSimpleViewSlotSchema = z.object({
  id: z.string(),
  label: z.string(),
  text: z.string(),
})

const ScheduledTaskSimpleViewSchema = z.object({
  summary: z.string(),
  slots: z.array(ScheduledTaskSimpleViewSlotSchema),
})

const SaveScheduledTaskInputSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  description: z.string(),
  prompt: z.string(),
  outputFolderName: z.string().optional(),
  outputDirectoryRelativePath: z.string().optional(),
  connectors: z.array(ScheduledTaskConnectorSchema).optional(),
  source: ScheduledTaskSourceSchema.optional(),
  simpleView: ScheduledTaskSimpleViewSchema.optional(),
  workspaceRoot: z.string(),
})

const AddCodexMcpServerInputSchema = z.union([
  z.object({
    name: z.string(),
    originalName: z.string().optional(),
    transport: z.literal('streamable_http'),
    url: z.string(),
    authMode: z.enum(['none', 'oauth', 'auto', 'bearer_token']),
    bearerToken: z.string().optional(),
    startupTimeoutSec: z.number().optional(),
    toolTimeoutSec: z.number().optional(),
    displayName: z.string().optional(),
    description: z.string().optional(),
    sourceUrl: z.string().optional(),
    brandDomain: z.string().optional(),
  }),
  z.object({
    name: z.string(),
    originalName: z.string().optional(),
    transport: z.literal('stdio'),
    command: z.string(),
    args: z.array(z.string()).optional(),
    env: z.record(z.string(), z.string()).optional(),
    startupTimeoutSec: z.number().optional(),
    toolTimeoutSec: z.number().optional(),
    displayName: z.string().optional(),
    description: z.string().optional(),
    sourceUrl: z.string().optional(),
    brandDomain: z.string().optional(),
  }),
])

const AutomaticCustomMcpCredentialSchema = z
  .object({
    kind: z.enum(['env', 'bearer_token', 'http_header']),
    name: z.string(),
    label: z.string(),
    requirement: z.enum(['required', 'optional']),
    description: z.string(),
    helpUrl: z.string().url().nullable(),
  })
  .strict()

const AutomaticCustomMcpUnavailableAnalysisSchema = z
  .object({
    status: z.literal('insufficient'),
    sourceUrl: z.string().url(),
    message: z.string(),
  })
  .strict()

const AutomaticCustomMcpReadyAnalysisSchema = z
  .object({
    status: z.literal('ready'),
    sourceUrl: z.string().url(),
    message: z.string(),
    displayName: z.string(),
    description: z.string(),
    name: z.string(),
    brandDomain: z.string().optional(),
    options: z.array(
      z
        .object({
          id: z.string(),
          label: z.string(),
          description: z.string(),
          supported: z.boolean(),
          unsupportedReason: z.string().nullable(),
          credentials: z.array(AutomaticCustomMcpCredentialSchema),
          config: z.union([
            z
              .object({
                transport: z.enum(['streamable_http', 'sse']),
                url: z.string().url(),
                authMode: z.enum([
                  'none',
                  'oauth',
                  'bearer_token',
                  'custom_header',
                ]),
                accessLevel: z.enum([
                  'tool_calls',
                  'discovery_only',
                  'unknown',
                ]),
                headerName: z.string().nullable(),
              })
              .strict(),
            z
              .object({
                transport: z.literal('stdio'),
                command: z.string(),
                args: z.array(z.string()),
                env: z.record(z.string(), z.string()),
              })
              .strict(),
            z
              .object({
                transport: z.literal('unknown'),
                address: z.string().nullable(),
              })
              .strict(),
          ]),
        })
        .strict(),
    ),
    recommendedOptionId: z.string().nullable(),
  })
  .strict()

const AutomaticCustomMcpAnalysisSchema = z.union([
  AutomaticCustomMcpUnavailableAnalysisSchema,
  AutomaticCustomMcpReadyAnalysisSchema,
])

const McpOauthLoginStartedEventSchema = z.object({
  name: z.string().trim().min(1),
  authorizationUrl: z.string().url(),
})

const CodexAuthStatusSchema = z.object({
  authMethod: z.enum(['apikey', 'chatgpt', 'chatgptAuthTokens']).nullable(),
  accountType: z.string().nullable(),
  requiresOpenaiAuth: z.boolean().nullable(),
  email: z.string().nullable(),
  planType: z.string().nullable(),
  lastChatGptLoginId: z.string().nullable(),
  lastChatGptLoginSucceeded: z.boolean().nullable(),
  lastChatGptLoginError: z.string().nullable(),
  chatGptAccounts: z.array(z.object({
    clientId: z.string().min(1),
    label: z.string(),
    active: z.boolean(),
  })),
})

const CodexChatGptLoginStartResultSchema = z.object({
  loginId: z.string().trim().min(1),
})
const CodexAppServerRestartResultSchema = z.object({
  restarted: z.boolean(),
})
const CodexInstructionSchema = z
  .object({
    skillName: z.string(),
    name: z.string(),
    description: z.string(),
    playbook: z.string(),
  })
  .strict()
const CodexSkillSummarySchema = z
  .object({
    name: z.string(),
    displayName: z.string(),
    description: z.string(),
  })
  .strict()
const CreateCodexInstructionInputSchema = z
  .object({
    name: z.string(),
    description: z.string(),
    playbook: z.string(),
  })
  .strict()
const UpdateCodexInstructionInputSchema = CreateCodexInstructionInputSchema.extend({
  skillName: z.string(),
}).strict()
const DeleteCodexInstructionResultSchema = z
  .object({
    skillName: z.string(),
    deleted: z.literal(true),
  })
  .strict()
const CodexStatusSchema = z.object({
  available: z.boolean(),
  path: z.string().nullable(),
  source: z.enum(['env', 'bundled', 'missing']),
  version: z.string().nullable(),
  bundledNodePath: z.string(),
  bundledNodeAvailable: z.boolean(),
})
const SystemInfoSchema = z.object({
  platform: z.string(),
  arch: z.string(),
})
const ComposioConnectionStatusSchema = z.enum([
  'connected',
  'connecting',
  'expired',
  'not_connected',
])
const ComposioConnectionStateSchema = z
  .object({
    toolkitSlug: z.string().min(1),
    connectionStatus: ComposioConnectionStatusSchema,
  })
  .strict()
const ComposioIntegrationPageSchema = z
  .object({
    integrations: z.array(ComposioIntegrationDefinitionSchema),
    nextCursor: z.string().min(1).nullable(),
  })
  .strict()
const ComposioSessionSyncResultSchema = z
  .object({
    configured: z.boolean(),
    mcpPath: z.literal('/composio/mcp').nullable(),
    toolkitSlugs: z.array(z.string().min(1)),
    connections: z.array(ComposioConnectionStateSchema),
  })
  .strict()
const ComposioDisconnectResultSchema = ComposioSessionSyncResultSchema.extend({
  toolkitSlug: z.string().min(1),
  connectionStatus: z.literal('not_connected'),
}).strict()
const ComposioStartupSyncEventSchema = z
  .object({
    configured: z.boolean(),
    toolkitSlugs: z.array(z.string().min(1)),
    connections: z.array(ComposioConnectionStateSchema),
    error: z.string().nullable(),
  })
  .strict()
const ApifyStoreActorSchema = z
  .object({
    id: z.string().min(1),
    actorId: z.string().min(3),
    name: z.string().min(1),
    username: z.string().min(1),
    title: z.string().min(1),
    description: z.string(),
    pictureUrl: z.string().url().nullable(),
    pricingModel: z.string().nullable(),
  })
  .strict()
const ConnectedApifyActorSchema = ApifyStoreActorSchema.extend({
  inputSchema: LooseObjectSchema,
}).strict()
const ProviderKeyIdSchema = z.enum(['apify', 'composio', 'openai', 'claude'])
const AiProviderIdSchema = z.enum(['marble', 'openai', 'claude'])
const AiConnectionSummarySchema = z.object({
  configured: z.boolean(),
  source: z.enum(['settings', 'env', 'none']),
  providerId: AiProviderIdSchema.nullable(),
  authMethod: z.enum(['managed', 'api_key']).nullable(),
  providerMode: z.literal('openai'),
  label: z.string().nullable(),
  hasOpenAiApiKey: z.boolean(),
  hasClaudeApiKey: z.boolean(),
  proxyEnabled: z.boolean(),
  proxyModel: z.string().nullable(),
  proxyProviderId: z.string().nullable(),
  proxyProviderName: z.string().nullable(),
  proxyBaseUrl: z.string().nullable(),
})
const MarbleMemoryNoteSchema = z.object({
  text: z.string(),
  updatedAt: z.string(),
  source: z.literal('manual'),
})
const MarbleMemorySchema = z.object({
  version: z.literal(2),
  global: MarbleMemoryNoteSchema.nullable(),
  byWorkspace: z.record(z.string(), MarbleMemoryNoteSchema),
  talkTranscriptGlobal: MarbleMemoryNoteSchema.nullable().optional(),
  talkTranscriptsByWorkspace: z.record(z.string(), MarbleMemoryNoteSchema).optional(),
})
const TalkInstructionSkillSchema = z
  .object({
    name: z.string().min(1),
    displayName: z.string().min(1),
  })
  .strict()
const TalkModeTaskCardStateSchema = z
  .object({
    cardId: z.string(),
    threadRootId: z.string(),
    boardId: z.string().min(1).optional(),
    label: z.string(),
    summary: z.string(),
    prompt: z.string(),
    toolIds: z.array(z.string()).optional(),
    instructionSkills: z.array(TalkInstructionSkillSchema).optional(),
    x: z.number(),
    y: z.number(),
    createdAtMs: z.number(),
    updatedAtMs: z.number(),
    minimized: z.boolean().optional(),
    displayAttachments: z.array(TalkModeAttachmentSchema).optional(),
    attachments: z.array(TalkModeAttachmentSchema).optional(),
  })
  .strict()
const TalkModeTaskCardCreateSchema = TalkModeTaskCardStateSchema.omit({
  cardId: true,
  attachments: true,
}).extend({ boardId: z.string().min(1) })
const TalkModeTaskCardGroupStateSchema = z
  .object({
    groupId: z.string().min(1),
    boardId: z.string().min(1).optional(),
    label: z.string().min(1),
    x: z.number(),
    y: z.number(),
    cardIds: z.array(z.string().min(1)).min(1),
    createdAtMs: z.number(),
    updatedAtMs: z.number(),
  })
  .strict()
const TalkModeBoardStateSchema = z
  .object({
    boardId: z.string().min(1),
    sortIndex: z.number().int().nonnegative(),
    createdAtMs: z.number(),
    updatedAtMs: z.number(),
  })
  .strict()
const TalkModeRunStateSchema = z
  .object({
    id: z.string(),
    threadRootId: z.string(),
    workflowLabel: z.string().nullable(),
    appId: z.string().nullable(),
    filePath: z.string().nullable(),
    secondaryFilePath: z.string().nullable(),
    fileContextKey: z.string().nullable(),
    outputDirectoryRelativePath: z.string().nullable(),
    prompt: z.string(),
    selectedToolIds: z.array(z.string().min(1)).optional(),
    displayAttachments: z.array(TalkModeAttachmentSchema).optional(),
    instructionSkills: z.array(TalkInstructionSkillSchema).optional(),
    taskContext: TalkTaskContextSchema.optional(),
    promptEdits: z
      .array(
        z
          .object({
            id: z.string(),
            label: z.string(),
            originalText: z.string(),
            value: z.string(),
          })
          .strict(),
      )
      .optional(),
    createdAt: z.string(),
    status: z.enum(['running', 'completed', 'failed']),
    exitCode: z.number().optional(),
    events: z.array(LooseObjectSchema),
  })
  .strict()
const TalkModeStateSchema = z
  .object({
    version: z.literal(1),
    boards: z.array(TalkModeBoardStateSchema).optional(),
    activeBoardId: z.string().min(1).optional(),
    runs: z.array(TalkModeRunStateSchema),
    taskCards: z.array(TalkModeTaskCardStateSchema),
    taskCardGroups: z.array(TalkModeTaskCardGroupStateSchema).optional(),
    updatedAt: z.string(),
  })
  .strict()
const BootstrapPayloadSchema = z.object({
  appVersion: z.string(),
  previousAppVersion: z.string().nullable(),
  releaseChannel: ReleaseChannelSchema,
  experienceMode: MarbleExperienceModeSchema,
  talkSurface: TalkSurfaceSchema,
  talkTheme: TalkThemeSchema,
  appearanceMode: AppearanceModeSchema,
  talkShowIntroMessage: z.boolean(),
  talkShowSuggestionPills: z.boolean(),
  talkShowHoldingWidget: z.boolean(),
  talkShowMarbleOutputFiles: z.boolean(),
  workspaceRoot: z.string().nullable(),
  workspaceName: z.string().nullable(),
  codexStatus: CodexStatusSchema,
  sandboxMode: SandboxModeSchema,
  reasoningEffort: CodexReasoningEffortSchema,
  chatGptModel: ChatGptModelSchema.nullable(),
  chatGptModels: z.object({
    choices: z.array(z.object({ slug: ChatGptModelSchema, displayName: z.string().min(1) })),
    error: z.string().nullable(),
  }),
  systemInfo: SystemInfoSchema,
  providerKeys: z.record(ProviderKeyIdSchema, z.boolean()),
  aiConnection: AiConnectionSummarySchema,
  marbleMemory: MarbleMemorySchema,
  installedCuratedAppIds: z.array(z.string()),
  connectedApifyActors: z.array(ConnectedApifyActorSchema),
})

function defineSendContract(contract) {
  return {
    kind: 'send',
    ...contract,
  }
}

function defineInvokeContract(contract) {
  return {
    kind: 'invoke',
    inputSchema: EmptyObjectSchema,
    outputSchema: z.unknown(),
    mcp: { enabled: false },
    ...contract,
  }
}

function defineEventContract(contract) {
  return {
    kind: 'event',
    payloadSchema: z.unknown(),
    ...contract,
  }
}

export const marbleSendContracts = [
  defineSendContract({
    channel: 'app:window-ready',
    description: 'Notify the main process that the window is ready to be shown.',
    renderer: {
      method: 'notifyWindowReady',
      args: [],
      returnType: 'void',
    },
  }),
  defineSendContract({
    channel: 'renderer:log',
    description: 'Append a structured renderer log entry to the main-process log file.',
    renderer: {
      method: 'logRendererEvent',
      args: [{ name: 'payload', type: "{ level?: 'debug' | 'info' | 'warn' | 'error'; message: string; context?: unknown; href?: string; timestamp?: string }", passThrough: true }],
      returnType: 'void',
    },
  }),
]

export const marbleInvokeContracts = [
  defineInvokeContract({
    channel: 'app:get-bootstrap',
    description: 'Read the current app bootstrap payload.',
    outputSchema: BootstrapPayloadSchema,
    renderer: { method: 'getBootstrap', args: [], returnType: 'Promise<BootstrapPayload>' },
    mcp: { enabled: true, toolName: 'app_get_bootstrap' },
  }),
  defineInvokeContract({
    channel: 'app:set-provider-key',
    description: 'Save a provider key locally or remove it with an empty string.',
    inputSchema: z.object({
      provider: ProviderKeyIdSchema,
      apiKey: z.string(),
    }).strict(),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'setProviderKey',
      args: [{ name: 'input', type: '{ provider: ProviderKeyId; apiKey: string }', passThrough: true }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'composio:list-integrations',
    description: 'Search or page through the Composio integration catalog.',
    inputSchema: z
      .object({
        search: z.string().trim().max(120).optional(),
        cursor: z.string().min(1).max(2048).optional(),
      })
      .strict(),
    outputSchema: ComposioIntegrationPageSchema,
    renderer: {
      method: 'listComposioIntegrations',
      args: [{ name: 'input', type: 'ComposioIntegrationListInput', passThrough: true }],
      returnType: 'Promise<ComposioIntegrationPage>',
    },
  }),
  defineInvokeContract({
    channel: 'composio:read-integration',
    description: 'Read current display and setup requirements for a discovered Composio app.',
    inputSchema: z.object({ toolkitSlug: ComposioToolkitSlugSchema }).strict(),
    outputSchema: ComposioIntegrationDetailSchema,
    renderer: {
      method: 'readComposioIntegration',
      args: [{ name: 'toolkitSlug', type: 'string', field: 'toolkitSlug' }],
      returnType: 'Promise<ComposioIntegrationDetail>',
    },
  }),
  defineInvokeContract({
    channel: 'composio:read-connection-state',
    description: 'Read one Marble-managed integration connection state.',
    inputSchema: z.object({ toolkitSlug: z.string().min(1) }).strict(),
    outputSchema: ComposioConnectionStateSchema,
    renderer: {
      method: 'readComposioConnectionState',
      args: [{ name: 'toolkitSlug', type: 'string', field: 'toolkitSlug' }],
      returnType: 'Promise<ComposioConnectionState>',
    },
  }),
  defineInvokeContract({
    channel: 'composio:connect',
    description: 'Start one Marble-managed integration connection in the system browser.',
    inputSchema: z.object({ toolkitSlug: z.string().trim().min(1) }).strict(),
    outputSchema: z.object({ toolkitSlug: z.string().min(1) }).strict(),
    renderer: {
      method: 'connectComposioIntegration',
      args: [{ name: 'toolkitSlug', type: 'string', field: 'toolkitSlug' }],
      returnType: 'Promise<{ toolkitSlug: string }>',
    },
  }),
  defineInvokeContract({
    channel: 'composio:copy-link',
    description: 'Copy the newest Marble-managed integration connection link.',
    inputSchema: z.object({ toolkitSlug: z.string().trim().min(1) }).strict(),
    outputSchema: z
      .object({
        toolkitSlug: z.string().min(1),
        createdNewLink: z.boolean(),
      })
      .strict(),
    renderer: {
      method: 'copyComposioConnectionLink',
      args: [{ name: 'toolkitSlug', type: 'string', field: 'toolkitSlug' }],
      returnType: 'Promise<{ toolkitSlug: string; createdNewLink: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'composio:disconnect',
    description: 'Disconnect one Marble-managed integration and update the turn context.',
    inputSchema: z.object({ toolkitSlug: z.string().trim().min(1) }).strict(),
    outputSchema: ComposioDisconnectResultSchema,
    renderer: {
      method: 'disconnectComposioIntegration',
      args: [{ name: 'toolkitSlug', type: 'string', field: 'toolkitSlug' }],
      returnType: 'Promise<ComposioDisconnectResult>',
    },
  }),
  defineInvokeContract({
    channel: 'composio:sync-session',
    description: 'Refresh the connected integrations used for new Codex turns.',
    outputSchema: ComposioSessionSyncResultSchema,
    renderer: {
      method: 'syncManagedComposioSession',
      args: [],
      returnType: 'Promise<ComposioSessionSyncResult>',
    },
  }),
  defineInvokeContract({
    channel: 'apify:search-store',
    description: 'Search public Apify Store Actors that Marble can connect.',
    inputSchema: z.object({ search: z.string().optional() }).strict(),
    outputSchema: z.object({ actors: z.array(ApifyStoreActorSchema) }).strict(),
    renderer: {
      method: 'searchApifyStore',
      args: [{ name: 'search', type: 'string', field: 'search' }],
      returnType: 'Promise<ApifyStoreSearchResult>',
    },
  }),
  defineInvokeContract({
    channel: 'apify:connect-store-actor',
    description: 'Save one Apify Store Actor and its input schema.',
    inputSchema: ApifyStoreActorSchema,
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'connectApifyStoreActor',
      args: [{ name: 'actor', type: 'ApifyStoreActor', passThrough: true }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'apify:disconnect-store-actor',
    description: 'Remove one connected Apify Store Actor.',
    inputSchema: z.object({ actorId: z.string().min(3) }).strict(),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'disconnectApifyStoreActor',
      args: [{ name: 'actorId', type: 'string', field: 'actorId' }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'composio:read-startup-sync',
    description: 'Read the latest startup synchronization for managed integrations.',
    outputSchema: ComposioStartupSyncEventSchema,
    renderer: {
      method: 'readComposioStartupSync',
      args: [],
      returnType: 'Promise<ComposioStartupSyncEvent>',
    },
  }),
  defineInvokeContract({
    channel: 'app:mark-version-seen',
    description: 'Persist the app version whose changelog the user has already seen.',
    inputSchema: z.object({ version: z.string() }),
    outputSchema: z.void(),
    renderer: {
      method: 'markAppVersionSeen',
      args: [{ name: 'version', type: 'string', field: 'version' }],
      returnType: 'Promise<void>',
    },
  }),
  defineInvokeContract({
    channel: 'app:get-update-status',
    description: 'Read the current app update status.',
    outputSchema: AppUpdateStatusSchema,
    renderer: {
      method: 'getAppUpdateStatus',
      args: [],
      returnType: 'Promise<AppUpdateStatus>',
    },
  }),
  defineInvokeContract({
    channel: 'app:install-update',
    description: 'Quit and install the downloaded app update.',
    outputSchema: z.object({ installing: z.boolean() }),
    renderer: {
      method: 'installAppUpdate',
      args: [],
      returnType: 'Promise<{ installing: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:write-clipboard-text',
    description: 'Write plain text to the operating system clipboard.',
    inputSchema: z.object({ text: z.string() }),
    outputSchema: z.void(),
    renderer: {
      method: 'writeClipboardText',
      args: [{ name: 'text', type: 'string', field: 'text' }],
      returnType: 'Promise<void>',
    },
  }),
  defineInvokeContract({
    channel: 'app:configure-ai-connection',
    description: 'Configure the active AI connection.',
    inputSchema: z.object({
      providerId: AiProviderIdSchema,
      apiKey: z.string().optional(),
      model: z.string().optional(),
    }),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'configureAiConnection',
      args: [{ name: 'input', type: 'ConfigureAiConnectionInput', passThrough: true }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'app:test-openai-api-connection',
    description: 'Test an OpenAI API key against the OpenAI API.',
    inputSchema: z.object({
      apiKey: z.string().optional(),
      useStoredKey: z.boolean().optional(),
    }),
    outputSchema: z.object({
      message: z.string(),
    }),
    renderer: {
      method: 'testOpenAiApiConnection',
      args: [
        {
          name: 'input',
          type: '{ apiKey?: string; useStoredKey?: boolean }',
          passThrough: true,
        },
      ],
      returnType: 'Promise<AiConnectionTestResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:set-sandbox-mode',
    description: 'Set the default sandbox mode for Codex runs.',
    inputSchema: z.object({ mode: SandboxModeSchema }),
    outputSchema: z.void(),
    renderer: {
      method: 'setSandboxMode',
      args: [{ name: 'mode', type: 'SandboxMode', field: 'mode' }],
      returnType: 'Promise<void>',
    },
    mcp: { enabled: true, toolName: 'app_set_sandbox_mode' },
  }),
  defineInvokeContract({
    channel: 'app:set-reasoning-effort',
    description: 'Set the default reasoning effort for GPT runs.',
    inputSchema: z.object({ effort: CodexReasoningEffortSchema }),
    outputSchema: z.void(),
    renderer: {
      method: 'setReasoningEffort',
      args: [{ name: 'effort', type: 'CodexReasoningEffort', field: 'effort' }],
      returnType: 'Promise<void>',
    },
  }),
  defineInvokeContract({
    channel: 'app:refresh-chatgpt-models',
    description: 'Refresh the models offered to the signed-in ChatGPT account.',
    outputSchema: BootstrapPayloadSchema,
    renderer: { method: 'refreshChatGptModels', args: [], returnType: 'Promise<BootstrapPayload>' },
  }),
  defineInvokeContract({
    channel: 'app:set-chatgpt-model',
    description: 'Set the model used for ChatGPT-account tasks.',
    inputSchema: z.object({ model: ChatGptModelSchema }),
    outputSchema: z.void(),
    renderer: {
      method: 'setChatGptModel',
      args: [{ name: 'model', type: 'ChatGptModel', field: 'model' }],
      returnType: 'Promise<void>',
    },
  }),
  defineInvokeContract({
    channel: 'app:set-experience-mode',
    description: 'Persist the active Marble experience mode.',
    inputSchema: z.object({ mode: MarbleExperienceModeSchema }),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'setExperienceMode',
      args: [{ name: 'mode', type: 'MarbleExperienceMode', field: 'mode' }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'app:set-talk-theme',
    description: 'Persist the active Marble Talk accent theme.',
    inputSchema: z.object({ theme: TalkThemeSchema }),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'setTalkTheme',
      args: [{ name: 'theme', type: 'TalkTheme', field: 'theme' }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'app:set-appearance-mode',
    description: 'Persist the light or dark Marble appearance.',
    inputSchema: z.object({ mode: AppearanceModeSchema }),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'setAppearanceMode',
      args: [{ name: 'mode', type: 'AppearanceMode', field: 'mode' }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'app:set-talk-surface',
    description: 'Persist the active Marble Talk surface.',
    inputSchema: z.object({ surface: TalkSurfaceSchema }),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'setTalkSurface',
      args: [{ name: 'surface', type: 'TalkSurface', field: 'surface' }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'app:set-talk-show-intro-message',
    description: 'Persist whether Talk mode shows the startup intro message.',
    inputSchema: z.object({ show: z.boolean() }),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'setTalkShowIntroMessage',
      args: [{ name: 'show', type: 'boolean', field: 'show' }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'app:set-talk-show-suggestion-pills',
    description: 'Persist whether Talk mode shows suggestion pills under the input bar.',
    inputSchema: z.object({ show: z.boolean() }),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'setTalkShowSuggestionPills',
      args: [{ name: 'show', type: 'boolean', field: 'show' }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'app:set-talk-show-holding-widget',
    description: 'Persist whether Talk mode shows the Holding widget and Later capture controls.',
    inputSchema: z.object({ show: z.boolean() }),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'setTalkShowHoldingWidget',
      args: [{ name: 'show', type: 'boolean', field: 'show' }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'app:set-talk-show-marble-output-files',
    description: 'Persist whether Talk mode shows Marble-created output files in the Files widget.',
    inputSchema: z.object({ show: z.boolean() }),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'setTalkShowMarbleOutputFiles',
      args: [{ name: 'show', type: 'boolean', field: 'show' }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'app:update-marble-memory',
    description: 'Persist Marble memory profile text globally or for a workspace.',
    inputSchema: z.object({
      text: z.string(),
      source: z.literal('manual').optional(),
      workspaceRoot: z.string().nullable().optional(),
    }),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'updateMarbleMemory',
      args: [{ name: 'input', type: 'UpdateMarbleMemoryInput', passThrough: true }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'app:append-marble-memory',
    description: 'Append text to Marble memory globally or for a workspace.',
    inputSchema: z.object({
      text: z.string(),
      workspaceRoot: z.string().nullable().optional(),
    }),
    outputSchema: BootstrapPayloadSchema,
    renderer: {
      method: 'appendMarbleMemory',
      args: [{ name: 'input', type: 'AppendMarbleMemoryInput', passThrough: true }],
      returnType: 'Promise<BootstrapPayload>',
    },
  }),
  defineInvokeContract({
    channel: 'app:open-external-url',
    description: 'Open a safe external URL in the system browser.',
    inputSchema: z.object({ url: z.string() }),
    outputSchema: z.object({ opened: z.boolean() }),
    renderer: {
      method: 'openExternalUrl',
      args: [{ name: 'url', type: 'string', field: 'url' }],
      returnType: 'Promise<{ opened: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:open-auth-url-in-browser',
    description: 'Attempt to open a safe auth URL in the user default web browser.',
    inputSchema: z.object({ url: z.string() }),
    outputSchema: z.object({ opened: z.boolean() }),
    renderer: {
      method: 'openAuthUrlInBrowser',
      args: [{ name: 'url', type: 'string', field: 'url' }],
      returnType: 'Promise<{ opened: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:focus-main-window',
    description: 'Bring the MarbleOS main window to the foreground.',
    outputSchema: z.object({ focused: z.boolean() }),
    renderer: {
      method: 'focusMainWindow',
      args: [],
      returnType: 'Promise<{ focused: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:get-main-window-focus-state',
    description: 'Read whether the MarbleOS main window is currently focused.',
    outputSchema: z.object({ focused: z.boolean() }),
    renderer: {
      method: 'getMainWindowFocusState',
      args: [],
      returnType: 'Promise<{ focused: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-workflow-suggestions',
    description: 'Generate task suggestions from app/tool context.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'generateAppWorkflowSuggestions',
      args: [{ name: 'input', type: 'GenerateAppWorkflowInput', passThrough: true }],
      returnType: 'Promise<GenerateAppWorkflowResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:load-talk-custom-widgets',
    description: 'Load persisted Talk custom widgets for a workspace.',
    inputSchema: z.object({ workspaceRoot: z.string().min(1) }).strict(),
    outputSchema: z
      .object({
        initialized: z.boolean(),
        widgets: z.array(CustomFeedWidgetInstanceSchema),
      })
      .strict(),
    renderer: {
      method: 'loadTalkCustomWidgets',
      args: [
        {
          name: 'input',
          type: 'LoadTalkCustomWidgetsInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<LoadTalkCustomWidgetsResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:save-talk-custom-widgets',
    description: 'Persist Talk custom widgets for a workspace.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        widgets: z.array(CustomFeedWidgetInstanceSchema),
      })
      .strict(),
    outputSchema: z.object({ saved: z.boolean() }).strict(),
    renderer: {
      method: 'saveTalkCustomWidgets',
      args: [
        {
          name: 'input',
          type: 'SaveTalkCustomWidgetsInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ saved: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:load-talk-mode-state',
    description: 'Load persisted Talk mode task state for a workspace.',
    inputSchema: z.object({ workspaceRoot: z.string().min(1) }).strict(),
    outputSchema: z.object({ state: TalkModeStateSchema.nullable() }).strict(),
    renderer: {
      method: 'loadTalkModeState',
      args: [{ name: 'input', type: 'LoadTalkModeStateInput', passThrough: true }],
      returnType: 'Promise<LoadTalkModeStateResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:upsert-classic-task-run',
    description: 'Upsert one SQLite-backed Classic task run for a workspace.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        run: TalkModeRunStateSchema,
      })
      .strict(),
    outputSchema: z.object({ saved: z.boolean() }).strict(),
    renderer: {
      method: 'upsertClassicTaskRun',
      args: [
        {
          name: 'input',
          type: 'UpsertClassicTaskRunInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ saved: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:delete-task-thread-runs',
    description: 'Delete persisted task run rows for one thread root.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        threadRootId: z.string().min(1),
      })
      .strict(),
    outputSchema: z.object({ deleted: z.boolean() }).strict(),
    renderer: {
      method: 'deleteTaskThreadRuns',
      args: [
        {
          name: 'input',
          type: 'DeleteTaskThreadRunsInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ deleted: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:save-talk-mode-state',
    description: 'Persist Talk mode task state for a workspace.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        state: TalkModeStateSchema,
      })
      .strict(),
    outputSchema: z.object({ saved: z.boolean() }).strict(),
    renderer: {
      method: 'saveTalkModeState',
      args: [{ name: 'input', type: 'SaveTalkModeStateInput', passThrough: true }],
      returnType: 'Promise<{ saved: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:create-talk-mode-run',
    description: 'Persist a new Talk mode run row for a workspace.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        run: TalkModeRunStateSchema,
      })
      .strict(),
    outputSchema: z.object({ saved: z.boolean() }).strict(),
    renderer: {
      method: 'createTalkModeRun',
      args: [{ name: 'input', type: 'CreateTalkModeRunInput', passThrough: true }],
      returnType: 'Promise<{ saved: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:create-talk-mode-board',
    description: 'Create and activate a new Talk board for a workspace.',
    inputSchema: z.object({ workspaceRoot: z.string().min(1) }).strict(),
    outputSchema: z.object({ board: TalkModeBoardStateSchema }).strict(),
    renderer: {
      method: 'createTalkModeBoard',
      args: [
        {
          name: 'input',
          type: 'CreateTalkModeBoardInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ board: TalkModeBoardState }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:set-active-talk-mode-board',
    description: 'Persist the active Talk board for a workspace.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        boardId: z.string().min(1),
      })
      .strict(),
    outputSchema: z.object({ updated: z.boolean() }).strict(),
    renderer: {
      method: 'setActiveTalkModeBoard',
      args: [
        {
          name: 'input',
          type: 'SetActiveTalkModeBoardInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ updated: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:create-talk-mode-task-snapshot',
    description: 'Create completed Talk runs and their task card in one transaction.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        runs: z.array(TalkModeRunStateSchema).min(1).max(6),
        card: TalkModeTaskCardCreateSchema,
      })
      .strict()
      .superRefine((input, context) => {
        input.runs.forEach((run, index) => {
          if (run.threadRootId !== input.card.threadRootId) {
            context.addIssue({
              code: 'custom',
              path: ['runs', index, 'threadRootId'],
              message: 'Every task snapshot run must belong to its task card thread.',
            })
          }
          if (run.status !== 'completed') {
            context.addIssue({
              code: 'custom',
              path: ['runs', index, 'status'],
              message: 'Task snapshot runs must already be completed.',
            })
          }
        })
      }),
    outputSchema: z.object({ card: TalkModeTaskCardStateSchema }).strict(),
    renderer: {
      method: 'createTalkModeTaskSnapshot',
      args: [
        {
          name: 'input',
          type: 'CreateTalkModeTaskSnapshotInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ card: TalkModeTaskCardState }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:append-talk-mode-run-event',
    description: 'Append one persisted event row to a Talk mode run.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        runId: z.string().min(1),
        event: LooseObjectSchema,
      })
      .strict(),
    outputSchema: z
      .object({
        appended: z.boolean(),
        eventIndex: z.number().nullable(),
      })
      .strict(),
    renderer: {
      method: 'appendTalkModeRunEvent',
      args: [
        { name: 'input', type: 'AppendTalkModeRunEventInput', passThrough: true },
      ],
      returnType: 'Promise<{ appended: boolean; eventIndex: number | null }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:create-talk-mode-task-card',
    description: 'Create a Talk task card row and return its SQL-generated id.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        card: TalkModeTaskCardCreateSchema,
      })
      .strict(),
    outputSchema: z.object({ card: TalkModeTaskCardStateSchema }).strict(),
    renderer: {
      method: 'createTalkModeTaskCard',
      args: [
        { name: 'input', type: 'CreateTalkModeTaskCardInput', passThrough: true },
      ],
      returnType: 'Promise<{ card: TalkModeTaskCardState }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:update-talk-mode-task-card-metadata',
    description: 'Persist a generated Talk task card title and description.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        cardId: z.string().min(1),
        label: z.string().min(1),
        summary: z.string().min(1),
      })
      .strict(),
    outputSchema: z.object({ updated: z.boolean() }).strict(),
    renderer: {
      method: 'updateTalkModeTaskCardMetadata',
      args: [
        {
          name: 'input',
          type: 'UpdateTalkModeTaskCardMetadataInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ updated: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:update-talk-mode-task-card-layout',
    description: 'Persist a Talk task card position/minimized state change.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        cardId: z.string().min(1),
        x: z.number(),
        y: z.number(),
        minimized: z.boolean(),
        boardId: z.string().min(1).optional(),
      })
      .strict(),
    outputSchema: z.object({ updated: z.boolean() }).strict(),
    renderer: {
      method: 'updateTalkModeTaskCardLayout',
      args: [
        {
          name: 'input',
          type: 'UpdateTalkModeTaskCardLayoutInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ updated: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:update-talk-mode-task-card-activity',
    description: 'Persist a Talk task card activity timestamp change.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        cardId: z.string().min(1),
        updatedAtMs: z.number(),
      })
      .strict(),
    outputSchema: z.object({ updated: z.boolean() }).strict(),
    renderer: {
      method: 'updateTalkModeTaskCardActivity',
      args: [
        {
          name: 'input',
          type: 'UpdateTalkModeTaskCardActivityInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ updated: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:delete-talk-mode-task-card',
    description: 'Delete one Talk task card row.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        cardId: z.string().min(1),
      })
      .strict(),
    outputSchema: z.object({ deleted: z.boolean() }).strict(),
    renderer: {
      method: 'deleteTalkModeTaskCard',
      args: [
        { name: 'input', type: 'DeleteTalkModeTaskCardInput', passThrough: true },
      ],
      returnType: 'Promise<{ deleted: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:upsert-talk-mode-task-card-group',
    description: 'Create or update one Talk task card group.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        group: TalkModeTaskCardGroupStateSchema,
      })
      .strict(),
    outputSchema: z.object({ group: TalkModeTaskCardGroupStateSchema }).strict(),
    renderer: {
      method: 'upsertTalkModeTaskCardGroup',
      args: [
        {
          name: 'input',
          type: 'UpsertTalkModeTaskCardGroupInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ group: TalkModeTaskCardGroupState }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:delete-talk-mode-task-card-group',
    description: 'Delete one Talk task card group.',
    inputSchema: z
      .object({
        workspaceRoot: z.string().min(1),
        groupId: z.string().min(1),
      })
      .strict(),
    outputSchema: z.object({ deleted: z.boolean() }).strict(),
    renderer: {
      method: 'deleteTalkModeTaskCardGroup',
      args: [
        {
          name: 'input',
          type: 'DeleteTalkModeTaskCardGroupInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ deleted: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:clear-talk-mode-state',
    description: 'Delete persisted Talk mode task state for a workspace.',
    inputSchema: z.object({ workspaceRoot: z.string().min(1) }).strict(),
    outputSchema: z.object({ cleared: z.boolean() }).strict(),
    renderer: {
      method: 'clearTalkModeState',
      args: [{ name: 'workspaceRoot', type: 'string', field: 'workspaceRoot' }],
      returnType: 'Promise<{ cleared: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:save-talk-attachment-image',
    description: 'Save pasted Talk image bytes under app-owned user data.',
    inputSchema: z
      .object({
        data: z.instanceof(ArrayBuffer),
        name: z.string().optional(),
        mimeType: z.string(),
      })
      .strict(),
    outputSchema: TalkModeAttachmentSchema,
    renderer: {
      method: 'saveTalkAttachmentImage',
      args: [{ name: 'input', type: 'TalkModeAttachmentImageInput', passThrough: true }],
      returnType: 'Promise<TalkModeAttachment>',
    },
  }),
  defineInvokeContract({
    channel: 'app:read-talk-attachment-images',
    description: 'Read saved Talk image attachments as Codex hidden image inputs.',
    inputSchema: z
      .object({
        attachments: z.array(TalkModeAttachmentSchema).default([]),
      })
      .strict(),
    outputSchema: z.array(CodexRunImageContextSchema),
    renderer: {
      method: 'readTalkAttachmentImages',
      args: [{ name: 'input', type: 'ReadTalkAttachmentImagesInput', passThrough: true }],
      returnType: 'Promise<CodexRunImageContext[]>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-workflow-ambient-suggestions',
    description: 'Generate ambient prompt suggestions around workspace and applied canvas context.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'generateWorkflowAmbientSuggestions',
      args: [
        {
          name: 'input',
          type: 'GenerateWorkflowAmbientSuggestionsInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateWorkflowAmbientSuggestionsResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-workflow-toolbar-tooltips',
    description: 'Generate contextual toolbar descriptions around the current canvas cards.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'generateWorkflowToolbarTooltips',
      args: [
        {
          name: 'input',
          type: 'GenerateWorkflowToolbarTooltipsInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateWorkflowToolbarTooltipsResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:detect-workflow-inputs',
    description: 'Detect workflow inputs from a prompt and connector set.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'detectWorkflowInputs',
      args: [{ name: 'input', type: 'DetectWorkflowInputsInput', passThrough: true }],
      returnType: 'Promise<DetectWorkflowInputsResult>',
    },
    mcp: { enabled: true, toolName: 'app_detect_workflow_inputs' },
  }),
  defineInvokeContract({
    channel: 'app:detect-workflow-prompt-keywords',
    description: 'Detect important prompt substrings for workflow editing.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'detectWorkflowPromptKeywords',
      args: [{ name: 'input', type: 'DetectWorkflowPromptKeywordsInput', passThrough: true }],
      returnType: 'Promise<DetectWorkflowPromptKeywordsResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-workflow-simple-view',
    description: 'Generate a simplified editable view of a task prompt.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'generateWorkflowSimpleView',
      args: [{ name: 'input', type: 'GenerateWorkflowSimpleViewInput', passThrough: true }],
      returnType: 'Promise<GenerateWorkflowSimpleViewResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-workflow-prompt-template',
    description: 'Generate an inline prompt-template editor model from a task prompt.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'generateWorkflowPromptTemplate',
      args: [{ name: 'input', type: 'GenerateWorkflowPromptTemplateInput', passThrough: true }],
      returnType: 'Promise<GenerateWorkflowPromptTemplateResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-workflow-prompt-template-suggestions',
    description: 'Generate prompt-template extension suggestions from a task prompt.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'generateWorkflowPromptTemplateSuggestions',
      args: [
        {
          name: 'input',
          type: 'GenerateWorkflowPromptTemplateSuggestionsInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateWorkflowPromptTemplateSuggestionsResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:apply-workflow-prompt-template-suggestion',
    description: 'Apply a prompt-template suggestion to a task prompt.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'applyWorkflowPromptTemplateSuggestion',
      args: [
        {
          name: 'input',
          type: 'ApplyWorkflowPromptTemplateSuggestionInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<ApplyWorkflowPromptTemplateSuggestionResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:identify-workflow-delete-files',
    description: 'Identify files likely created by a task thread before deletion.',
    inputSchema: IdentifyWorkflowDeleteFilesInputSchema,
    outputSchema: IdentifyWorkflowDeleteFilesResultSchema,
    renderer: {
      method: 'identifyWorkflowDeleteFiles',
      args: [
        {
          name: 'input',
          type: 'IdentifyWorkflowDeleteFilesInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<IdentifyWorkflowDeleteFilesResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:recommend-workflow-delete-kept-files',
    description: 'Recommend which task output files should be kept before deletion.',
    inputSchema: RecommendWorkflowDeleteKeptFilesInputSchema,
    outputSchema: RecommendWorkflowDeleteKeptFilesResultSchema,
    renderer: {
      method: 'recommendWorkflowDeleteKeptFiles',
      args: [
        {
          name: 'input',
          type: 'RecommendWorkflowDeleteKeptFilesInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<RecommendWorkflowDeleteKeptFilesResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-talk-reply',
    description: 'Generate a Marble Talk mode reply and optional runnable task from the latest user message.',
    inputSchema: z.object({
      message: z.string(),
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'marble']),
            text: z.string(),
          }),
        )
        .optional(),
      memoryContext: LooseObjectSchema.nullable().optional(),
      currentTask: TalkModeCurrentTaskSchema.nullable().optional(),
      activeCards: z
        .array(
          z.object({
            id: z.string(),
            label: z.string(),
            summary: z.string().optional(),
            status: z.enum(['running', 'completed', 'failed']),
            startedAgo: z.string().optional(),
            lastUpdatedAgo: z.string().optional(),
            attachments: z.array(TalkModeAttachmentSchema).optional(),
            latestAssistantOutput: z.string().optional(),
            artifactPreviews: z
              .array(
                z.object({
                  path: z.string(),
                  preview: z.string(),
                }),
              )
              .optional(),
          }),
        )
        .optional(),
      holdingEnabled: z.boolean().optional(),
      composerMode: z.enum(['now', 'later']),
      holdingDocument: HallwayIntentionsDocumentSchema,
      activeHoldingContext: TalkModeActiveHoldingContextSchema.nullable().optional(),
      selectedTools: z
        .array(TalkModeTaskToolSchema)
        .optional(),
      selectedChats: z.array(TalkModeSelectedChatSchema).optional(),
      availableTools: z
        .array(TalkModeAvailableToolSchema)
        .optional(),
      executionTools: z
        .array(TalkModeExecutionToolSchema)
        .optional(),
      suggestedTools: z
        .array(TalkModeSuggestedToolSchema)
        .optional(),
      attachedFiles: z.array(TalkModeAttachedFileSchema).optional(),
      workspaceContext: LooseObjectSchema.optional(),
      currentTurnImageAttachments: z.array(TalkModeAttachmentSchema).optional(),
      taskContext: TalkTaskContextSchema.optional(),
      attachments: z.array(TalkModeAttachmentSchema).optional(),
    }),
    outputSchema: z.object({
      source: z.literal('ai'),
      requestId: z.string(),
      reply: z.string(),
      action: TalkModeReplyActionSchema,
    }),
    renderer: {
      method: 'generateTalkModeReply',
      args: [
        {
          name: 'input',
          type: 'GenerateTalkModeReplyInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateTalkModeReplyResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:enable-widget-demo-mode',
    description: 'Enable temporary widget demo instructions in development and staging apps.',
    outputSchema: WidgetDemoStatusSchema,
    renderer: { method: 'enableWidgetDemoMode', args: [], returnType: 'Promise<WidgetDemoStatus>' },
  }),
  defineInvokeContract({
    channel: 'app:disable-widget-demo-mode',
    description: 'Disable widget demo mode and erase its instructions.',
    outputSchema: WidgetDemoStatusSchema,
    renderer: { method: 'disableWidgetDemoMode', args: [], returnType: 'Promise<WidgetDemoStatus>' },
  }),
  defineInvokeContract({
    channel: 'app:get-widget-demo-mode',
    description: 'Read temporary widget demo mode status.',
    outputSchema: WidgetDemoStatusSchema,
    renderer: { method: 'getWidgetDemoMode', args: [], returnType: 'Promise<WidgetDemoStatus>' },
  }),
  defineInvokeContract({
    channel: 'app:set-widget-demo-instructions',
    description: 'Replace both demo instruction sets while demo mode is enabled.',
    inputSchema: WidgetDemoInstructionsSchema,
    outputSchema: WidgetDemoStatusSchema,
    renderer: {
      method: 'setWidgetDemoInstructions',
      args: [{ name: 'instructions', type: 'WidgetDemoInstructions', passThrough: true }],
      returnType: 'Promise<WidgetDemoStatus>',
    },
  }),
  defineInvokeContract({
    channel: 'app:refresh-talk-custom-feed-widget',
    description: 'Execute a Talk custom widget in a fresh private Codex thread.',
    inputSchema: CustomFeedWidgetRefreshInputSchema,
    outputSchema: CustomWidgetExecutionResultSchema,
    renderer: {
      method: 'refreshTalkCustomFeedWidget',
      args: [
        {
          name: 'input',
          type: 'CustomFeedWidgetRefreshInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<CustomWidgetExecutionResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:run-talk-custom-widget-builder-turn',
    description: 'Run one turn in the temporary widget builder thread.',
    inputSchema: CustomWidgetBuilderTurnInputSchema,
    outputSchema: CustomWidgetConversationTurnResultSchema,
    renderer: {
      method: 'runTalkCustomWidgetBuilderTurn',
      args: [
        {
          name: 'input',
          type: 'CustomWidgetBuilderTurnInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<CustomWidgetBuilderTurnResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:release-talk-custom-widget-builder-thread',
    description: 'Release a temporary builder thread when its workshop closes.',
    inputSchema: z.object({ threadId: z.string().trim().min(1) }).strict(),
    outputSchema: z.object({ released: z.boolean() }).strict(),
    renderer: {
      method: 'releaseTalkCustomWidgetBuilderThread',
      args: [{ name: 'input', type: '{ threadId: string }', passThrough: true }],
      returnType: 'Promise<{ released: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:respond-talk-custom-widget-tool-call',
    description: 'Return an open workshop tool result to its owning Codex run.',
    inputSchema: CustomWidgetRendererToolCallResponseSchema,
    outputSchema: z.object({ accepted: z.boolean() }).strict(),
    renderer: {
      method: 'respondTalkCustomWidgetToolCall',
      args: [
        {
          name: 'input',
          type: 'CustomWidgetRendererToolCallResponse',
          passThrough: true,
        },
      ],
      returnType: 'Promise<{ accepted: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'app:capture-talk-custom-widget-preview',
    description: 'Capture the exact custom widget rectangle visible in Talk.',
    inputSchema: CustomWidgetPreviewCaptureInputSchema,
    outputSchema: z
      .object({
        filePath: z.string().trim().min(1),
        width: z.number().int().positive(),
        height: z.number().int().positive(),
      })
      .strict(),
    renderer: {
      method: 'captureTalkCustomWidgetPreview',
      args: [
        {
          name: 'input',
          type: 'CustomWidgetPreviewCaptureInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<CustomWidgetPreviewCaptureResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:recommend-talk-custom-widgets',
    description: 'Recommend sample Talk widgets without retrieving live data.',
    inputSchema: CustomWidgetRecommendationInputSchema,
    outputSchema: CustomWidgetConversationTurnResultSchema,
    renderer: {
      method: 'recommendTalkCustomWidgets',
      args: [
        {
          name: 'input',
          type: 'CustomWidgetRecommendationInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<CustomWidgetRecommendationResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:ask-talk-custom-widget',
    description: 'Answer a question about the visible result of a Talk custom widget.',
    inputSchema: CustomWidgetQuestionInputSchema,
    outputSchema: CustomWidgetQuestionResultSchema,
    renderer: {
      method: 'askTalkCustomWidget',
      args: [
        {
          name: 'input',
          type: 'CustomWidgetQuestionInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<CustomWidgetQuestionResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-talk-direct-run-metadata',
    description: 'Generate the title and description for an already-started Talk task.',
    inputSchema: GenerateTalkModeDirectRunMetadataInputSchema,
    outputSchema: GenerateTalkModeDirectRunMetadataResultSchema,
    renderer: {
      method: 'generateTalkModeDirectRunMetadata',
      args: [
        {
          name: 'input',
          type: 'GenerateTalkModeDirectRunMetadataInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateTalkModeDirectRunMetadataResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-talk-saved-task',
    description: 'Generate a reusable saved task from a Talk task prompt and task chat context.',
    inputSchema: GenerateTalkSavedTaskInputSchema,
    outputSchema: GenerateTalkSavedTaskResultSchema,
    renderer: {
      method: 'generateTalkSavedTask',
      args: [
        {
          name: 'input',
          type: 'GenerateTalkSavedTaskInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateTalkSavedTaskResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-talk-task-group-label',
    description: 'Generate a short label for a Talk task card group.',
    inputSchema: GenerateTalkTaskGroupLabelInputSchema,
    outputSchema: GenerateTalkTaskGroupLabelResultSchema,
    renderer: {
      method: 'generateTalkTaskGroupLabel',
      args: [
        {
          name: 'input',
          type: 'GenerateTalkTaskGroupLabelInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateTalkTaskGroupLabelResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-hallway-reply',
    description: 'Generate a Hallway reply and JSON Patch for the intentions document.',
    inputSchema: z.object({
      message: z.string(),
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'marble']),
            text: z.string(),
          }),
        )
        .optional(),
      memoryContext: LooseObjectSchema.nullable().optional(),
      attachedFiles: z.array(TalkModeAttachedFileSchema).optional(),
      workspaceContext: LooseObjectSchema.optional(),
      currentTurnImageAttachments: z.array(TalkModeAttachmentSchema).optional(),
      focusedPanel: z
        .object({
          focusedIntentionId: z.string(),
          panelTitle: z.string().optional(),
          timingLine: z.string().optional(),
          holdingLine: z.string().optional(),
          firstStep: z.string().optional(),
          doingSummary: z.string().optional(),
        })
        .optional(),
      document: HallwayIntentionsDocumentSchema,
    }),
    outputSchema: z.object({
      source: z.literal('ai'),
      requestId: z.string(),
      reply: z.string(),
      patch: z.array(HallwayJsonPatchOperationSchema),
      focusIntentionId: z.string(),
      currentIntentionId: z.string().nullable(),
      document: HallwayIntentionsDocumentSchema,
    }),
    renderer: {
      method: 'generateHallwayReply',
      args: [
        {
          name: 'input',
          type: 'GenerateHallwayReplyInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateHallwayReplyResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:cancel-hallway-generation',
    description: 'Cancel the current Holding action-panel or discussion generation.',
    renderer: {
      method: 'cancelHallwayGeneration',
      args: [],
      returnType: 'Promise<CancelHallwayGenerationResult>',
    },
    outputSchema: z.object({
      cancelled: z.boolean(),
    }),
  }),
  defineInvokeContract({
    channel: 'app:generate-hallway-discussion-turn',
    description: 'Continue a durable conversation about one visible held-task draft.',
    inputSchema: z.object({
      discussionId: z.string().optional(),
      intention: HallwayIntentionSchema,
      task: HallwayTaskDraftSchema,
      message: z.string(),
      memoryContext: LooseObjectSchema.nullable().optional(),
      workspaceContext: LooseObjectSchema.optional(),
      currentTurnImageAttachments: z.array(TalkModeAttachmentSchema).optional(),
    }),
    outputSchema: z.object({
      source: z.literal('ai'),
      requestId: z.string(),
      discussion: HallwayDiscussionSchema,
      reply: z.string(),
      action: HallwayReplyActionSchema,
      task: HallwayTaskDraftSchema,
      taskContext: TalkTaskContextSchema,
    }),
    renderer: {
      method: 'generateHallwayDiscussionTurn',
      args: [
        {
          name: 'input',
          type: 'GenerateHallwayDiscussionTurnInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateHallwayDiscussionTurnResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:commit-hallway-discussion-turn',
    description: 'Atomically save a Hallway document, exchange, and complete runnable task state.',
    inputSchema: z.object({
      workspaceRoot: z.string(),
      discussionId: z.string().optional(),
      intentionId: z.string().optional(),
      priorTurns: z
        .array(
          z.object({
            role: z.enum(['user', 'marble']),
            text: z.string(),
          }),
        )
        .optional(),
      userMessage: z.string(),
      assistantReply: z.string(),
      action: HallwayReplyActionSchema.nullable(),
      taskDraft: HallwayTaskDraftSchema.nullable(),
      taskContext: TalkTaskContextSchema.nullable(),
      document: HallwayIntentionsDocumentSchema.nullable().optional(),
    }),
    outputSchema: z.object({
      discussion: HallwayDiscussionSchema,
      taskDraft: HallwayTaskDraftSchema.nullable(),
      taskContext: TalkTaskContextSchema.nullable(),
      document: HallwayIntentionsDocumentSchema,
    }),
    renderer: {
      method: 'commitHallwayDiscussionTurn',
      args: [
        {
          name: 'input',
          type: 'CommitHallwayDiscussionTurnInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<CommitHallwayDiscussionTurnResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:get-hallway-discussion-run-context',
    description: 'Load durable held-task discussion context for the first Codex turn.',
    inputSchema: z.object({
      discussionId: z.string().optional(),
      intentionId: z.string().optional(),
    }),
    outputSchema: z
      .object({
        discussionId: z.string(),
        action: HallwayReplyActionSchema.nullable(),
        turnCount: z.number(),
        turns: z.array(
          z.object({
            role: z.enum(['user', 'marble']),
            text: z.string(),
          }),
        ),
      })
      .nullable(),
    renderer: {
      method: 'getHallwayDiscussionRunContext',
      args: [
        {
          name: 'input',
          type: 'GetHallwayDiscussionRunContextInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GetHallwayDiscussionRunContextResult | null>',
    },
  }),
  defineInvokeContract({
    channel: 'app:link-hallway-discussion-task',
    description: 'Link a durable held-task discussion to its Talk card and Codex thread.',
    inputSchema: z.object({
      discussionId: z.string(),
      intentionId: z.string().optional(),
      taskCardId: z.string(),
      threadRootId: z.string(),
    }),
    outputSchema: z.object({
      linked: z.boolean(),
    }),
    renderer: {
      method: 'linkHallwayDiscussionTask',
      args: [
        {
          name: 'input',
          type: 'LinkHallwayDiscussionTaskInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<LinkHallwayDiscussionTaskResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-hallway-action-panel',
    description: 'Generate a runnable first-step action panel for one Hallway intention.',
    inputSchema: z.object({
      intention: HallwayIntentionSchema,
      memoryContext: LooseObjectSchema.nullable().optional(),
      availableTools: z.array(TalkModeAvailableToolSchema).optional(),
      taskContext: TalkTaskContextSchema,
      workspaceContext: LooseObjectSchema.optional(),
    }),
    outputSchema: z.object({
      source: z.literal('ai'),
      panel: z.object({
        panelTitle: z.string(),
        timingLine: z.string().nullable(),
        holdingLine: z.string(),
        firstStep: z.string(),
        doingSummary: z.string(),
        task: TalkModeTaskSchema,
        taskContext: TalkTaskContextSchema,
      }),
      reply: z.string(),
      action: HallwayReplyActionSchema,
      discussion: HallwayDiscussionSchema,
      task: HallwayTaskDraftSchema,
      taskContext: TalkTaskContextSchema,
    }),
    renderer: {
      method: 'generateHallwayActionPanel',
      args: [
        {
          name: 'input',
          type: 'GenerateHallwayActionPanelInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateHallwayActionPanelResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-hallway-next-move',
    description: 'Generate the next Hallway move from a completed move result.',
    inputSchema: z.object({
      intention: HallwayIntentionSchema,
      completedMove: HallwayMoveSchema,
      resultSummary: z.string(),
      resultText: z.string().optional(),
      memoryContext: LooseObjectSchema.nullable().optional(),
    }),
    outputSchema: z.object({
      source: z.literal('ai'),
      move: z.object({
        label: z.string(),
      }),
    }),
    renderer: {
      method: 'generateHallwayNextMove',
      args: [
        {
          name: 'input',
          type: 'GenerateHallwayNextMoveInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateHallwayNextMoveResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:load-hallway-intentions',
    description: 'Load the saved Hallway intentions document for a workspace.',
    inputSchema: z.object({
      workspaceRoot: z.string(),
    }),
    outputSchema: z.object({
      document: HallwayIntentionsDocumentSchema.nullable(),
    }),
    renderer: {
      method: 'loadHallwayIntentions',
      args: [
        {
          name: 'input',
          type: 'LoadHallwayIntentionsInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<LoadHallwayIntentionsResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:save-hallway-intentions',
    description: 'Save the Hallway intentions document for a workspace.',
    inputSchema: z.object({
      workspaceRoot: z.string(),
      document: HallwayIntentionsDocumentSchema,
    }),
    outputSchema: z.object({
      saved: z.boolean(),
      document: HallwayIntentionsDocumentSchema,
    }),
    renderer: {
      method: 'saveHallwayIntentions',
      args: [
        {
          name: 'input',
          type: 'SaveHallwayIntentionsInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<SaveHallwayIntentionsResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-talk-bubble-questions',
    description: 'Generate action-seeded floating questions for Marble Talk mode.',
    inputSchema: z.object({
      intent: z.string(),
      previousQuestions: z.array(z.string()).optional(),
    }),
    outputSchema: z.object({
      source: z.literal('ai'),
      questions: z.array(z.string()),
    }),
    renderer: {
      method: 'generateTalkModeBubbleQuestions',
      args: [
        {
          name: 'input',
          type: '{ intent: string; previousQuestions?: string[] }',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateTalkModeBubbleQuestionsResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-talk-ambient-ui',
    description: 'Generate ambient Talk mode UI module updates from recent conversation context.',
    inputSchema: z.object({
      message: z.string(),
      marbleReply: z.string(),
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'marble']),
            text: z.string(),
          }),
        )
        .optional(),
      memoryContext: LooseObjectSchema.nullable().optional(),
      currentTask: TalkModeCurrentTaskSchema.nullable().optional(),
      activeCards: z
        .array(
          z.object({
            id: z.string(),
            label: z.string(),
            summary: z.string().optional(),
            status: z.enum(['running', 'completed', 'failed']),
            startedAgo: z.string().optional(),
            lastUpdatedAgo: z.string().optional(),
            latestAssistantOutput: z.string().optional(),
            artifactPreviews: z
              .array(
                z.object({
                  path: z.string(),
                  preview: z.string(),
                }),
              )
              .optional(),
          }),
        )
        .optional(),
      selectedTools: z
        .array(TalkModeTaskToolSchema)
        .optional(),
      availableTools: z.array(TalkModeAvailableToolSchema),
    }),
    outputSchema: z.object({
      source: z.literal('ai'),
      modules: z.object({
        tools: z.object({
          shouldUpdate: z.boolean(),
          orderedIds: z.array(z.string()),
        }),
        suggestions: z.object({
          shouldUpdate: z.boolean(),
          items: z.array(
            z.object({
              text: z.string(),
              toolId: z.string().optional(),
            }),
          ),
        }),
        files: z.object({
          shouldUpdate: z.boolean(),
          items: z.array(z.string()),
        }),
      }),
    }),
    renderer: {
      method: 'generateTalkModeAmbientUi',
      args: [
        {
          name: 'input',
          type: 'GenerateTalkModeAmbientUiInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<GenerateTalkModeAmbientUiResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:generate-workflow-preview-html',
    description: 'Generate a cinematic HTML preview for a task card.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'generateWorkflowPreviewHtml',
      args: [{ name: 'input', type: 'GenerateWorkflowPreviewHtmlInput', passThrough: true }],
      returnType: 'Promise<GenerateWorkflowPreviewHtmlResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:capture-workflow-preview-image',
    description: 'Render current task preview HTML to a PNG image for Codex context.',
    inputSchema: z.object({
      previewHtml: z.string(),
      width: z.number().optional(),
      height: z.number().optional(),
    }),
    renderer: {
      method: 'captureWorkflowPreviewImage',
      args: [{ name: 'input', type: 'CaptureWorkflowPreviewImageInput', passThrough: true }],
      returnType: 'Promise<CaptureWorkflowPreviewImageResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:suggest-workflow-preview-actions',
    description: 'Suggest contextual quick actions for a selected task preview element.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'suggestWorkflowPreviewActions',
      args: [{ name: 'input', type: 'SuggestWorkflowPreviewActionsInput', passThrough: true }],
      returnType: 'Promise<SuggestWorkflowPreviewActionsResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:edit-workflow-preview-element',
    description: 'Edit a selected DOM element inside a task preview.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'editWorkflowPreviewElement',
      args: [{ name: 'input', type: 'EditWorkflowPreviewElementInput', passThrough: true }],
      returnType: 'Promise<EditWorkflowPreviewElementResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:sync-workflow-preview-prompt',
    description: 'Synthesize a new runnable task prompt from preview edits.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'syncWorkflowPreviewPrompt',
      args: [{ name: 'input', type: 'SyncWorkflowPreviewPromptInput', passThrough: true }],
      returnType: 'Promise<SyncWorkflowPreviewPromptResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:refine-workflow-suggestions',
    description: 'Refine task suggestions after user feedback.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'refineAppWorkflowSuggestions',
      args: [{ name: 'input', type: 'RefineAppWorkflowInput', passThrough: true }],
      returnType: 'Promise<RefineAppWorkflowResult>',
    },
  }),
  defineInvokeContract({
    channel: 'app:draft-workflow-thread-app-extension',
    description: 'Draft a task thread follow-up for selected apps.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'draftWorkflowThreadAppExtension',
      args: [
        {
          name: 'input',
          type: 'DraftWorkflowThreadAppExtensionInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<DraftWorkflowThreadAppExtensionResult>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:get-snapshot',
    description: 'Read the current workspace snapshot.',
    renderer: {
      method: 'getWorkspaceSnapshot',
      args: [],
      returnType: 'Promise<WorkspaceSnapshot | null>',
    },
    mcp: { enabled: true, toolName: 'workspace_get_snapshot' },
  }),
  defineInvokeContract({
    channel: 'workspace:list',
    description: 'List remembered workspaces sorted by recent activity.',
    outputSchema: z.array(WorkspaceListItemSchema),
    renderer: {
      method: 'listWorkspaces',
      args: [],
      returnType: 'Promise<WorkspaceListItem[]>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:select',
    description: 'Open a workspace selected from the workspace list.',
    inputSchema: z.object({
      workspaceRoot: z.string(),
    }),
    outputSchema: WorkspaceSnapshotSchema,
    renderer: {
      method: 'selectWorkspace',
      args: [{ name: 'workspaceRoot', type: 'string', field: 'workspaceRoot' }],
      returnType: 'Promise<WorkspaceSnapshot>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:open',
    description: 'Open a workspace via the system directory picker.',
    inputSchema: z.object({
      defaultLocation: OpenWorkspaceDefaultLocationSchema.optional(),
    }),
    renderer: {
      method: 'openWorkspace',
      args: [
        {
          name: 'defaultLocation',
          type: "'current' | 'documents' | 'managedWorkspaces'",
          field: 'defaultLocation',
          optional: true,
        },
      ],
      returnType: 'Promise<WorkspaceSnapshot | null>',
    },
    mcp: { enabled: true, toolName: 'workspace_open' },
  }),
  defineInvokeContract({
    channel: 'workspace:create-fresh',
    description: 'Create a new Marble-managed workspace and open it.',
    inputSchema: z.object({
      suggestedName: z.string().optional(),
      deferWatcher: z.boolean().optional(),
    }),
    outputSchema: WorkspaceSnapshotSchema,
    renderer: {
      method: 'createFreshWorkspace',
      args: [
        { name: 'suggestedName', type: 'string', field: 'suggestedName', optional: true },
        { name: 'deferWatcher', type: 'boolean', field: 'deferWatcher', optional: true },
      ],
      returnType: 'Promise<WorkspaceSnapshot>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:start-watching-current',
    description: 'Start the file watcher for the active workspace and return a fresh snapshot.',
    outputSchema: WorkspaceSnapshotSchema,
    renderer: {
      method: 'startWatchingCurrentWorkspace',
      args: [],
      returnType: 'Promise<WorkspaceSnapshot>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:duplicate',
    description: 'Copy an existing folder into a new Marble-managed workspace and open the copy.',
    inputSchema: z.object({
      sourceWorkspaceRoot: z.string(),
      suggestedName: z.string().optional(),
    }),
    outputSchema: WorkspaceSnapshotSchema,
    renderer: {
      method: 'duplicateWorkspace',
      args: [
        { name: 'sourceWorkspaceRoot', type: 'string', field: 'sourceWorkspaceRoot' },
        { name: 'suggestedName', type: 'string', field: 'suggestedName', optional: true },
      ],
      returnType: 'Promise<WorkspaceSnapshot>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:rename-current',
    description: 'Rename the active Marble-managed workspace folder.',
    inputSchema: z.object({
      suggestedName: z.string(),
    }),
    outputSchema: WorkspaceSnapshotSchema,
    renderer: {
      method: 'renameCurrentWorkspace',
      args: [{ name: 'suggestedName', type: 'string', field: 'suggestedName' }],
      returnType: 'Promise<WorkspaceSnapshot>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:rename',
    description: 'Rename a Marble-managed workspace display label.',
    inputSchema: z.object({
      workspaceRoot: z.string(),
      displayName: z.string(),
    }),
    outputSchema: WorkspaceListItemSchema,
    renderer: {
      method: 'renameWorkspace',
      args: [
        { name: 'workspaceRoot', type: 'string', field: 'workspaceRoot' },
        { name: 'displayName', type: 'string', field: 'displayName' },
      ],
      returnType: 'Promise<WorkspaceListItem>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:delete',
    description: 'Move a Marble-managed workspace folder to Trash.',
    inputSchema: z.object({
      workspaceRoot: z.string(),
    }),
    outputSchema: WorkspaceDeleteResultSchema,
    renderer: {
      method: 'deleteWorkspace',
      args: [{ name: 'workspaceRoot', type: 'string', field: 'workspaceRoot' }],
      returnType: 'Promise<WorkspaceDeleteResult>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:read-file',
    description: 'Read a file from the active workspace.',
    inputSchema: z.object({ relativePath: z.string() }),
    renderer: {
      method: 'readFile',
      args: [{ name: 'relativePath', type: 'string', field: 'relativePath' }],
      returnType: 'Promise<FileContents>',
    },
    mcp: { enabled: true, toolName: 'workspace_read_file' },
  }),
  defineInvokeContract({
    channel: 'workspace:read-file-if-present',
    description: 'Read a workspace file when it still exists.',
    inputSchema: z.object({ relativePath: z.string() }),
    renderer: {
      method: 'readFileIfPresent',
      args: [{ name: 'relativePath', type: 'string', field: 'relativePath' }],
      returnType: 'Promise<FileContents | null>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:read-file-context-preview',
    description: 'Read contextual preview text for a workspace file.',
    inputSchema: z.object({ relativePath: z.string() }),
    renderer: {
      method: 'readFileContextPreview',
      args: [{ name: 'relativePath', type: 'string', field: 'relativePath' }],
      returnType:
        'Promise<{ relativePath: string; mimeType?: string; contentPreview: string; truncated: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:create-markdown-file',
    description: 'Create an empty Markdown file in the active workspace.',
    inputSchema: z.object({
      targetDirectory: z.string().optional().nullable(),
    }),
    renderer: {
      method: 'createMarkdownFile',
      args: [
        {
          name: 'targetDirectory',
          type: 'string | null',
          field: 'targetDirectory',
          optional: true,
        },
      ],
      returnType: 'Promise<FileContents>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:write-text-file',
    description: 'Write UTF-8 text to an existing file in the active workspace.',
    inputSchema: z.object({
      relativePath: z.string(),
      content: z.string(),
    }),
    renderer: {
      method: 'writeTextFile',
      args: [
        { name: 'relativePath', type: 'string', field: 'relativePath' },
        { name: 'content', type: 'string', field: 'content' },
      ],
      returnType: 'Promise<FileContents>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:get-artifact-revisions',
    description: 'Read hidden revision state for a workspace artifact.',
    inputSchema: z.object({ relativePath: z.string() }),
    outputSchema: ArtifactRevisionStateSchema,
    renderer: {
      method: 'getArtifactRevisions',
      args: [{ name: 'relativePath', type: 'string', field: 'relativePath' }],
      returnType: 'Promise<ArtifactRevisionState>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:switch-artifact-revision',
    description: 'Switch a workspace artifact to its previous or next revision.',
    inputSchema: z.object({
      relativePath: z.string(),
      direction: ArtifactRevisionDirectionSchema,
    }),
    outputSchema: ArtifactRevisionStateSchema,
    renderer: {
      method: 'switchArtifactRevision',
      args: [
        { name: 'relativePath', type: 'string', field: 'relativePath' },
        {
          name: 'direction',
          type: 'ArtifactRevisionDirection',
          field: 'direction',
        },
      ],
      returnType: 'Promise<ArtifactRevisionState>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:delete-artifact-revisions-under-directory',
    description: 'Delete hidden artifact revision state under a workspace directory.',
    inputSchema: z.object({ relativePath: z.string() }),
    outputSchema: z.object({ removedCount: z.number() }),
    renderer: {
      method: 'deleteArtifactRevisionsUnderDirectory',
      args: [{ name: 'relativePath', type: 'string', field: 'relativePath' }],
      returnType: 'Promise<{ removedCount: number }>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:import-files',
    description: 'Import one or more files into the active workspace.',
    inputSchema: z.object({
      targetDirectory: z.string().optional().nullable(),
    }),
    outputSchema: z.array(z.string()),
    renderer: {
      method: 'importFiles',
      args: [
        {
          name: 'targetDirectory',
          type: 'string | null',
          field: 'targetDirectory',
          optional: true,
        },
      ],
      returnType: 'Promise<string[]>',
    },
    mcp: { enabled: true, toolName: 'workspace_import_file' },
  }),
  defineInvokeContract({
    channel: 'workspace:import-external-files',
    description: 'Import external file paths into the active workspace.',
    inputSchema: z.object({
      paths: z.array(z.string()).default([]),
      targetDirectory: z.string().optional().nullable(),
    }),
    outputSchema: z.array(z.string()),
    renderer: {
      method: 'importExternalFiles',
      args: [
        { name: 'paths', type: 'string[]', field: 'paths' },
        {
          name: 'targetDirectory',
          type: 'string | null',
          field: 'targetDirectory',
          optional: true,
        },
      ],
      returnType: 'Promise<string[]>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:delete-file',
    description: 'Delete a file or folder from the active workspace (moves to trash).',
    inputSchema: z.object({ relativePath: z.string() }),
    renderer: {
      method: 'deleteWorkspaceFile',
      args: [{ name: 'relativePath', type: 'string', field: 'relativePath' }],
      returnType: 'Promise<{ relativePath: string }>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:rename-file',
    description: 'Rename a file or folder inside the active workspace.',
    inputSchema: z.object({
      relativePath: z.string(),
      nextName: z.string(),
    }),
    outputSchema: z.object({
      oldRelativePath: z.string(),
      relativePath: z.string(),
    }),
    renderer: {
      method: 'renameWorkspaceFile',
      args: [
        { name: 'relativePath', type: 'string', field: 'relativePath' },
        { name: 'nextName', type: 'string', field: 'nextName' },
      ],
      returnType:
        'Promise<{ oldRelativePath: string; relativePath: string }>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:show-item-in-folder',
    description: 'Reveal a workspace file or folder in the system file manager.',
    inputSchema: z.object({ relativePath: z.string() }),
    renderer: {
      method: 'showWorkspacePathInFolder',
      args: [{ name: 'relativePath', type: 'string', field: 'relativePath' }],
      returnType: 'Promise<{ relativePath: string }>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:download-file',
    description: 'Copy a workspace file to a user-selected destination.',
    inputSchema: z.object({ relativePath: z.string() }),
    outputSchema: z.object({
      relativePath: z.string(),
      savedPath: z.string().nullable(),
      canceled: z.boolean(),
    }),
    renderer: {
      method: 'downloadWorkspaceFile',
      args: [{ name: 'relativePath', type: 'string', field: 'relativePath' }],
      returnType:
        'Promise<{ relativePath: string; savedPath: string | null; canceled: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'workspace:generate-file-actions',
    description: 'Generate file action suggestions for a workspace file.',
    inputSchema: LooseObjectSchema,
    renderer: {
      method: 'generateFileActionSuggestions',
      args: [{ name: 'input', type: 'GenerateFileActionSuggestionsInput', passThrough: true }],
      returnType: 'Promise<GenerateFileActionSuggestionsResult>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:start-run',
    description: 'Start a Codex run in the current workspace.',
    inputSchema: z.object({
      prompt: z.string(),
      requestedRunId: z.string().optional(),
      sandboxMode: SandboxModeSchema.optional(),
      runMode: CodexRunModeSchema.optional(),
      laneId: z.string().optional(),
      builtinGroupIds: z.array(z.string()).optional(),
      hiddenContext: z.string().optional(),
      hiddenImages: z.array(CodexRunImageContextSchema).optional(),
      outputDirectoryRelativePath: z.string().optional(),
      requestedSkillNames: z.array(z.string()).optional(),
    }).strict(),
    outputSchema: z.object({ runId: z.string() }),
    renderer: {
      method: 'startCodexRun',
      args: [
        { name: 'prompt', type: 'string', field: 'prompt' },
        { name: 'requestedRunId', type: 'string', field: 'requestedRunId', optional: true },
        { name: 'sandboxMode', type: 'SandboxMode', field: 'sandboxMode', optional: true },
        { name: 'runMode', type: 'CodexRunMode', field: 'runMode', optional: true },
        { name: 'laneId', type: 'string', field: 'laneId', optional: true },
        { name: 'builtinGroupIds', type: 'string[]', field: 'builtinGroupIds', optional: true },
        { name: 'hiddenContext', type: 'string', field: 'hiddenContext', optional: true },
        { name: 'hiddenImages', type: 'CodexRunImageContext[]', field: 'hiddenImages', optional: true },
        { name: 'outputDirectoryRelativePath', type: 'string', field: 'outputDirectoryRelativePath', optional: true },
        { name: 'requestedSkillNames', type: 'string[]', field: 'requestedSkillNames', optional: true },
      ],
      returnType: 'Promise<{ runId: string }>',
    },
    mcp: { enabled: true, toolName: 'codex_start_run' },
  }),
  defineInvokeContract({
    channel: 'codex:stop-run',
    description: 'Stop an active Codex run.',
    inputSchema: z.object({
      id: z.string(),
      options: StopCodexRunOptionsSchema.optional(),
    }),
    outputSchema: z.object({ stoppedCount: z.number() }),
    renderer: {
      method: 'stopCodexRun',
      args: [
        { name: 'id', type: 'string', field: 'id' },
        {
          name: 'options',
          type: '{ message?: string; completeSilently?: boolean; finalizeImmediately?: boolean }',
          field: 'options',
          optional: true,
        },
      ],
      returnType: 'Promise<{ stoppedCount: number }>',
    },
    mcp: { enabled: true, toolName: 'codex_stop_run' },
  }),
  defineInvokeContract({
    channel: 'codex:reset-session',
    description: 'Reset the stored Codex session for the active workspace.',
    outputSchema: z.void(),
    renderer: {
      method: 'resetCodexSession',
      args: [],
      returnType: 'Promise<void>',
    },
    mcp: { enabled: true, toolName: 'codex_reset_session' },
  }),
  defineInvokeContract({
    channel: 'codex:delete-thread-session',
    description: 'Delete the stored Codex session for a task thread.',
    inputSchema: z.object({ threadId: z.string().trim().min(1) }),
    outputSchema: z.void(),
    renderer: {
      method: 'deleteCodexThreadSession',
      args: [{ name: 'threadId', type: 'string', field: 'threadId' }],
      returnType: 'Promise<void>',
    },
    mcp: { enabled: true, toolName: 'codex_delete_thread_session' },
  }),
  defineInvokeContract({
    channel: 'codex:list-instructions',
    description: 'List user instructions installed in the Marble Codex home.',
    outputSchema: z.array(CodexInstructionSchema),
    renderer: {
      method: 'listInstructions',
      args: [],
      returnType: 'Promise<CodexInstruction[]>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:list-skills',
    description: 'List enabled Codex skills for the current workspace.',
    outputSchema: z.array(CodexSkillSummarySchema),
    renderer: {
      method: 'listCodexSkills',
      args: [],
      returnType: 'Promise<CodexSkillSummary[]>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:create-instruction',
    description: 'Create user instructions and reload the Codex skill list.',
    inputSchema: CreateCodexInstructionInputSchema,
    outputSchema: CodexInstructionSchema,
    renderer: {
      method: 'createInstruction',
      args: [
        {
          name: 'input',
          type: 'CreateCodexInstructionInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<CodexInstruction>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:update-instruction',
    description: 'Update user instructions and reload the Codex skill list.',
    inputSchema: UpdateCodexInstructionInputSchema,
    outputSchema: CodexInstructionSchema,
    renderer: {
      method: 'updateInstruction',
      args: [
        {
          name: 'input',
          type: 'UpdateCodexInstructionInput',
          passThrough: true,
        },
      ],
      returnType: 'Promise<CodexInstruction>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:delete-instruction',
    description: 'Delete user instructions and reload the Codex skill list.',
    inputSchema: z.object({ skillName: z.string() }).strict(),
    outputSchema: DeleteCodexInstructionResultSchema,
    renderer: {
      method: 'deleteInstruction',
      args: [{ name: 'skillName', type: 'string', field: 'skillName' }],
      returnType: 'Promise<{ skillName: string; deleted: true }>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:list-mcp-servers',
    description: 'List configured MCP servers for Codex.',
    renderer: {
      method: 'listMcpServers',
      args: [],
      returnType: 'Promise<CodexMcpServerSummary[]>',
    },
    mcp: { enabled: true, toolName: 'codex_list_mcp_servers' },
  }),
  defineInvokeContract({
    channel: 'codex:list-mcp-server-statuses',
    description: 'List resolved MCP server tool statuses.',
    renderer: {
      method: 'listMcpServerStatuses',
      args: [],
      returnType: 'Promise<CodexMcpServerStatus[]>',
    },
    mcp: { enabled: true, toolName: 'codex_list_mcp_server_statuses' },
  }),
  defineInvokeContract({
    channel: 'codex:get-auth-status',
    description: 'Read the current Codex account auth status.',
    outputSchema: CodexAuthStatusSchema,
    renderer: {
      method: 'getCodexAuthStatus',
      args: [],
      returnType: 'Promise<CodexAuthStatus>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:sign-out-chatgpt',
    description: 'Sign out of the selected ChatGPT account and revoke access.',
    outputSchema: z.object({ revoked: z.boolean() }),
    renderer: {
      method: 'signOutChatGpt',
      args: [],
      returnType: 'Promise<{ revoked: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:start-chatgpt-login',
    description: 'Open ChatGPT sign-in in the system browser.',
    inputSchema: z.object({ clientId: z.string().min(1).optional() }).strict().optional(),
    outputSchema: CodexChatGptLoginStartResultSchema,
    renderer: {
      method: 'startCodexChatGptLogin',
      args: [{ name: 'input', type: '{ clientId?: string }', optional: true, passThrough: true }],
      returnType: 'Promise<CodexChatGptLoginStartResult>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:retry-chatgpt-login',
    description: 'Cancel the pending Codex ChatGPT login and start a new browser login.',
    outputSchema: CodexChatGptLoginStartResultSchema,
    renderer: {
      method: 'retryCodexChatGptLogin',
      args: [],
      returnType: 'Promise<CodexChatGptLoginStartResult>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:restart-app-server',
    description: 'Restart the Codex app-server process and reinitialize transport state.',
    outputSchema: CodexAppServerRestartResultSchema,
    renderer: {
      method: 'restartCodexAppServer',
      args: [],
      returnType: 'Promise<{ restarted: boolean }>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:get-mcp-server',
    description: 'Read one MCP server configuration.',
    inputSchema: z.object({ name: z.string() }),
    renderer: {
      method: 'getMcpServer',
      args: [{ name: 'name', type: 'string', field: 'name' }],
      returnType: 'Promise<CodexMcpServerConfig>',
    },
    mcp: { enabled: true, toolName: 'codex_get_mcp_server' },
  }),
  defineInvokeContract({
    channel: 'codex:add-mcp-server',
    description: 'Add or update an MCP server configuration.',
    inputSchema: AddCodexMcpServerInputSchema,
    renderer: {
      method: 'addMcpServer',
      args: [{ name: 'input', type: 'AddCodexMcpServerInput', passThrough: true }],
      returnType:
        'Promise<{ server: CodexMcpServerConfig; commandResult: CodexCommandResult }>',
    },
    mcp: { enabled: true, toolName: 'codex_add_mcp_server' },
  }),
  defineInvokeContract({
    channel: 'codex:analyze-custom-mcp-url',
    description: 'Read MCP documentation and propose a supported custom server setup.',
    inputSchema: z.object({ url: z.string() }),
    outputSchema: AutomaticCustomMcpAnalysisSchema,
    renderer: {
      method: 'analyzeCustomMcpUrl',
      args: [{ name: 'url', type: 'string', field: 'url' }],
      returnType: 'Promise<AutomaticCustomMcpAnalysis>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:install-curated-app',
    description: 'Install a curated app-backed MCP server.',
    inputSchema: z.object({ appId: z.string() }),
    renderer: {
      method: 'installCuratedApp',
      args: [{ name: 'appId', type: 'string', field: 'appId' }],
      returnType:
        'Promise<{ server: CodexMcpServerConfig; commandResult: CodexCommandResult }>',
    },
    mcp: { enabled: true, toolName: 'codex_install_curated_app' },
  }),
  defineInvokeContract({
    channel: 'codex:remove-mcp-server',
    description: 'Remove an MCP server configuration.',
    inputSchema: z.object({ name: z.string() }),
    renderer: {
      method: 'removeMcpServer',
      args: [{ name: 'name', type: 'string', field: 'name' }],
      returnType: 'Promise<{ name: string; commandResult: CodexCommandResult }>',
    },
    mcp: { enabled: true, toolName: 'codex_remove_mcp_server' },
  }),
  defineInvokeContract({
    channel: 'codex:login-mcp-server',
    description: 'Authenticate an MCP server that supports login.',
    inputSchema: z.object({
      name: z.string(),
      scopes: z.array(z.string()).optional(),
    }),
    renderer: {
      method: 'loginMcpServer',
      args: [
        { name: 'name', type: 'string', field: 'name' },
        { name: 'scopes', type: 'string[]', field: 'scopes', optional: true },
      ],
      returnType: 'Promise<{ name: string; commandResult: CodexCommandResult }>',
    },
    mcp: { enabled: true, toolName: 'codex_login_mcp_server' },
  }),
  defineInvokeContract({
    channel: 'codex:cancel-mcp-server-login',
    description: 'Cancel a pending MCP server login.',
    inputSchema: z.object({
      name: z.string(),
      removeServer: z.boolean().optional(),
    }),
    renderer: {
      method: 'cancelMcpServerLogin',
      args: [
        { name: 'name', type: 'string', field: 'name' },
        {
          name: 'removeServer',
          type: 'boolean',
          field: 'removeServer',
          optional: true,
        },
      ],
      returnType: 'Promise<{ name: string; commandResult: CodexCommandResult }>',
    },
  }),
  defineInvokeContract({
    channel: 'codex:logout-mcp-server',
    description: 'Remove auth state for an MCP server.',
    inputSchema: z.object({ name: z.string() }),
    renderer: {
      method: 'logoutMcpServer',
      args: [{ name: 'name', type: 'string', field: 'name' }],
      returnType: 'Promise<{ name: string; commandResult: CodexCommandResult }>',
    },
    mcp: { enabled: true, toolName: 'codex_logout_mcp_server' },
  }),
  defineInvokeContract({
    channel: 'saved-tasks:list',
    description: 'List saved tasks for a workspace.',
    inputSchema: z.object({ workspaceRoot: z.string().nullable().optional() }),
    renderer: {
      method: 'listSavedTasks',
      args: [{ name: 'workspaceRoot', type: 'string | null', field: 'workspaceRoot', optional: true }],
      returnType: 'Promise<ScheduledTask[]>',
    },
    mcp: { enabled: true, toolName: 'saved_tasks_list' },
  }),
  defineInvokeContract({
    channel: 'saved-tasks:get',
    description: 'Get one saved task and its run history.',
    inputSchema: z.object({ taskId: z.string() }),
    renderer: {
      method: 'getSavedTask',
      args: [{ name: 'taskId', type: 'string', field: 'taskId' }],
      returnType: 'Promise<ScheduledTaskWithRuns>',
    },
    mcp: { enabled: true, toolName: 'saved_tasks_get' },
  }),
  defineInvokeContract({
    channel: 'saved-tasks:create',
    description: 'Create a saved task.',
    inputSchema: SaveScheduledTaskInputSchema,
    renderer: {
      method: 'createSavedTask',
      args: [{ name: 'input', type: 'SaveScheduledTaskInput', passThrough: true }],
      returnType: 'Promise<ScheduledTask>',
    },
    mcp: { enabled: true, toolName: 'saved_tasks_create' },
  }),
  defineInvokeContract({
    channel: 'saved-tasks:update',
    description: 'Update a saved task.',
    inputSchema: SaveScheduledTaskInputSchema.extend({ id: z.string() }),
    renderer: {
      method: 'updateSavedTask',
      args: [{ name: 'input', type: 'SaveScheduledTaskInput & { id: string }', passThrough: true }],
      returnType: 'Promise<ScheduledTask>',
    },
    mcp: { enabled: true, toolName: 'saved_tasks_update' },
  }),
  defineInvokeContract({
    channel: 'saved-tasks:delete',
    description: 'Delete a saved task.',
    inputSchema: z.object({ taskId: z.string() }),
    outputSchema: z.object({ id: z.string() }),
    renderer: {
      method: 'deleteSavedTask',
      args: [{ name: 'taskId', type: 'string', field: 'taskId' }],
      returnType: 'Promise<{ id: string }>',
    },
    mcp: { enabled: true, toolName: 'saved_tasks_delete' },
  }),
  defineInvokeContract({
    channel: 'saved-tasks:run-now',
    description: 'Run a saved task immediately.',
    inputSchema: z.object({
      taskId: z.string(),
      sandboxMode: SandboxModeSchema.optional(),
      prompt: z.string().optional(),
      promptEdits: z
        .array(
          z.object({
            id: z.string(),
            label: z.string(),
            originalText: z.string(),
            value: z.string(),
          }),
        )
        .optional(),
    }),
    renderer: {
      method: 'runSavedTaskNow',
      args: [
        { name: 'taskId', type: 'string', field: 'taskId' },
        { name: 'sandboxMode', type: 'SandboxMode', field: 'sandboxMode', optional: true },
        { name: 'prompt', type: 'string', field: 'prompt', optional: true },
        {
          name: 'promptEdits',
          type: 'ScheduledTaskPromptEdit[]',
          field: 'promptEdits',
          optional: true,
        },
      ],
      returnType: 'Promise<{ task: ScheduledTask; run: ScheduledTaskRun }>',
    },
    mcp: { enabled: true, toolName: 'saved_tasks_run_now' },
  }),
]

export const marbleEventContracts = [
  defineEventContract({
    channel: 'codex:mcp-oauth-login-started',
    description: 'An MCP browser sign-in URL is ready for the user.',
    payloadSchema: McpOauthLoginStartedEventSchema,
    renderer: {
      method: 'onMcpOauthLoginStarted',
      listenerType:
        '(payload: { name: string; authorizationUrl: string }) => void',
      returnType: 'Unsubscribe',
    },
  }),
  defineEventContract({
    channel: 'app:composio-startup-sync-finished',
    description: 'The one-time startup synchronization for managed integrations finished.',
    payloadSchema: ComposioStartupSyncEventSchema,
    renderer: {
      method: 'onComposioStartupSyncFinished',
      listenerType: '(payload: ComposioStartupSyncEvent) => void',
      returnType: 'Unsubscribe',
    },
  }),
  defineEventContract({
    channel: 'workspace:changed',
    description: 'Workspace root changed.',
    renderer: {
      method: 'onWorkspaceChanged',
      listenerType: '() => void',
      returnType: 'Unsubscribe',
    },
  }),
  defineEventContract({
    channel: 'workspace:watch',
    description: 'Workspace file watcher event.',
    renderer: {
      method: 'onWorkspaceWatch',
      listenerType: "(payload: { eventName: string; relativePath: string }) => void",
      returnType: 'Unsubscribe',
    },
  }),
  defineEventContract({
    channel: 'codex:event',
    description: 'Codex event stream item.',
    renderer: {
      method: 'onCodexEvent',
      listenerType: '(payload: { runId: string; event: AgentStreamEvent }) => void',
      returnType: 'Unsubscribe',
    },
  }),
  defineEventContract({
    channel: 'app:talk-custom-widget-tool-call',
    description: 'A builder dynamic tool is waiting on the open widget workshop.',
    payloadSchema: z
      .object({
        requestId: z.uuid(),
        runId: z.string().trim().min(1),
        tool: z.string().trim().min(1),
        arguments: z.unknown(),
      })
      .strict(),
    renderer: {
      method: 'onTalkCustomWidgetToolCall',
      listenerType: '(payload: CustomWidgetRendererToolCall) => void',
      returnType: 'Unsubscribe',
    },
  }),
  defineEventContract({
    channel: 'app:update-status',
    description: 'App update status event.',
    payloadSchema: AppUpdateStatusSchema,
    renderer: {
      method: 'onAppUpdateStatus',
      listenerType: '(payload: AppUpdateStatus) => void',
      returnType: 'Unsubscribe',
    },
  }),
  defineEventContract({
    channel: 'app:main-window-focus-changed',
    description: 'Main BrowserWindow focus changed.',
    payloadSchema: z.object({ focused: z.boolean() }),
    renderer: {
      method: 'onMainWindowFocusChanged',
      listenerType: '(payload: { focused: boolean }) => void',
      returnType: 'Unsubscribe',
    },
  }),
]

export function buildInvokePayload(contract, args) {
  if (!contract.renderer || contract.renderer.args.length === 0) {
    return undefined
  }

  const [firstArg] = contract.renderer.args
  if (contract.renderer.args.length === 1 && firstArg.passThrough) {
    return args[0]
  }

  const payload = {}

  contract.renderer.args.forEach((arg, index) => {
    const value = args[index]
    if (typeof arg.field !== 'string') {
      return
    }

    if (typeof value === 'undefined' && arg.optional) {
      return
    }

    payload[arg.field] = value
  })

  return payload
}
