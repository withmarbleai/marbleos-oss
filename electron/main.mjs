import {
  composioClient,
  configureComposio,
  handleComposioMcp,
  hasComposioKey,
  readComposioIntegration,
  resetComposioSession,
  syncComposioConnections,
} from './composio-local.mjs'
import {
  CHATGPT_APP_NAME,
  OPENAI_RESOURCE,
  cancelChatGptLogin,
  endChatGptInferenceSession,
  getChatGptInferenceSession,
  getChatGptModelAccessToken,
  getChatGptStatus,
  isChatGptConnected,
  recordChatGptUsageLimit,
  signOutChatGpt,
  startChatGptLogin,
} from './chatgpt-plan.mjs'
import { getChatGptResponsesProxy } from './chatgpt-responses.mjs'
import { createWidgetDemoMode, WIDGET_DEMO_SURFACES } from './widget-demo-mode.mjs'
import { buildWidgetDemoDeveloperInstructions } from './prompts/widget-demo-prompts.mjs'
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  net as electronNet,
  protocol,
  safeStorage,
  shell,
} from 'electron'
import pkg from 'electron-updater'
const { autoUpdater } = pkg
import chokidar from 'chokidar'
import { createHash, randomUUID } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import {
  codexAppServerEntryForDisk,
  codexRunEventForDisk,
} from './codex-event-log-policy.mjs'
import {
  CODEX_RUNTIME_READINESS_AUTH,
  CODEX_RUNTIME_READINESS_COMMANDS,
  createCodexAppServerEnsureCoordinator,
  createCodexAppServerTerminationController,
} from './codex-app-server-lifecycle.mjs'
import {
  buildAppServerThreadRuntimeParams,
  buildDynamicToolErrorResponse,
  findDynamicToolCallOwner,
  normalizeDynamicToolCallResponse,
  resolveAppServerThreadId,
  shouldRequestAppServerThreadResume,
} from './codex-app-server-dynamic-tools.mjs'
import { marbleInvokeContracts } from './ipc-contracts.mjs'
import {
  buildTextContextMenuTemplate,
  parseContextMenuSpellingSuggestions,
} from './text-context-menu.mjs'
import {
  createManagedComposioOperationQueue,
} from './managed-composio-operation-queue.mjs'
import {
  MANAGED_COMPOSIO_MCP_PATH,
  buildManagedComposioMcpConfigEdit,
} from './managed-composio-mcp-config.mjs'
import {
  createManagedComposioTurnContext,
} from './prompts/managed-composio-turn-context.mjs'
import {
  buildConnectedApifyActorsPrompt,
} from './prompts/connected-apify-actors-prompt.mjs'
import {
  buildCustomFeedWidgetRefreshPrompt,
  buildCustomWidgetBuilderDeveloperInstructions,
  buildCustomWidgetBuilderDynamicTools,
  buildCustomWidgetExecutionDynamicTools,
  buildCustomWidgetQuestionPrompt,
  buildCustomWidgetRecommendationContext,
  buildCustomWidgetRecommendationDeveloperInstructions,
  buildCustomWidgetRecommendationDynamicTools,
} from './prompts/custom-feed-widget-prompts.mjs'
import {
  didCustomFeedWidgetUseSelectedConnection,
  getCustomFeedWidgetSelectedConnectionToolOutcome,
  getCustomFeedWidgetAssistantText,
  parseCustomFeedWidgetSubmittedResult,
  parseCustomWidgetQuestionAssistantResponse,
  parseCustomWidgetRecommendationAppendSubmission,
  parseCustomWidgetRecommendationSubmission,
  resolveCustomWidgetRecommendationIntegration,
  resolveCustomWidgetRecommendationIntegrations,
} from './custom-feed-widget.mjs'
import {
  connectApifyStoreActor,
  normalizeConnectedApifyActors,
  searchApifyStore,
} from './apify-store.mjs'
import {
  detectAppWorkflowInputs,
  detectAppWorkflowPromptKeywords,
  applyWorkflowPromptTemplateSuggestion,
  generateWorkflowPromptTemplate,
  generateWorkflowPromptTemplateSuggestions,
  generateWorkflowSimpleView,
  generateWorkflowAmbientSuggestions,
  generateWorkflowToolbarTooltips,
  generateAppWorkflowSuggestions,
  refineAppWorkflowSuggestions,
  draftWorkflowThreadAppExtension,
} from './app-workflow-suggestions.mjs'
import {
  buildMemoryHiddenRunContext,
} from './marble-memory-prompt.mjs'
import {
  insertBusinessGoalJudgmentPrompt,
} from './prompts/business-goal-judgment-prompt.mjs'
import { buildUserTimeContext } from './prompts/user-time-context.mjs'
import {
  buildMarbleMemoryForWorkspace,
  createEmptyMarbleMemory,
  sanitizeMarbleMemory,
  sanitizeMarbleMemoryContextInput,
  sanitizeMarbleMemoryNote,
} from './marble-memory-store.mjs'
import {
  buildBuiltinCapabilityPromptContext,
  normalizeBuiltinPromptGroupIds,
  normalizeBuiltinPromptGroupIdsForPrompt,
  rewriteKnownBuiltinToolNamesInPrompt,
} from './workflow-builtins.mjs'
import {
  editWorkflowPreviewElement,
  generateWorkflowPreviewHtml,
  suggestWorkflowPreviewActions,
} from './workflow-preview-html.mjs'
import {
  destroyHtmlCssPageRenderer,
  renderHtmlCssPages,
} from './html-css-page-renderer.mjs'
import {
  buildDirectoryFileBaseHref,
  injectBaseHrefIntoHtmlDocument,
} from './html-base-href.mjs'
import { renderPdfPages } from './pdf-page-renderer.mjs'
import { runBrowserScript } from './browser-script-runner.mjs'
import { analyzeAutomaticCustomMcp } from './automatic-custom-mcp.mjs'
import {
  cacheCustomMcpFavicon,
  isNpxCommand,
  normalizeCustomMcpDisplayMetadataMap,
  resolveCustomMcpDisplayMetadata,
} from './custom-mcp-display.mjs'
import { isUserConfiguredCustomMcpServerName } from './custom-mcp-server-policy.mjs'
import { ensureBundledCodexSkills } from './codex-bundled-skills.mjs'
import {
  createCodexUserInstruction,
  deleteCodexUserInstruction,
  isDirectCodexUserInstructionSkill,
  listCodexUserInstructions,
  updateCodexUserInstruction,
} from './codex-user-instructions.mjs'
import { syncWorkflowPreviewPrompt } from './workflow-preview-prompt-sync.mjs'
import {
  AVAILABLE_CURATED_APIFY_APP_IDS,
  SHARED_CURATED_APIFY_SERVER_NAME,
} from './curated-apify-apps.mjs'
import {
  CONNECTED_APIFY_SETTINGS_PATH_ENV_VAR,
} from './apify-curated-app-mcp.mjs'
import {
  MARBLEOS_MCP_RESULT_IMAGES_ROOT_ENV_VAR,
  MARBLEOS_TALK_ATTACHMENTS_ROOT_ENV_VAR,
  getCodexWorkspaceHash,
} from './codex-mcp-image-storage.mjs'
import {
  buildMarbleApiUrl,
  ENABLE_GRAPHIC_ARG,
  getMarbleApiBaseUrl,
  MARBLE_LOCAL_GATEWAY_BASE_URL_ENV_VAR,
} from './marble-api-config.mjs'
import { configureHelperProvider } from './helper-provider.mjs'
import { availableProviderTools, handleToolRequest } from './local-tool-providers.mjs'
import { getProviderKey, initializeProviderCredentials, setProviderKey } from './provider-credentials.mjs'
import {
  buildCustomMcpServerConfigEdit,
  buildCustomMcpServerSummary,
  buildRemoveMcpServerConfigEdit,
  buildUpsertCustomMcpServerConfigEdits,
  requireValidMcpServerName,
} from './custom-mcp-config.mjs'
import {
  buildManagedPlaywrightMcpConfigInput,
  buildManagedPlaywrightMcpSummary,
  createManagedPlaywrightMcpProcessManager,
  createManagedPlaywrightMcpRecord,
  normalizeManagedPlaywrightMcpServers,
  readManagedPlaywrightMcpRecordFromServer,
} from './managed-playwright-mcp.mjs'
import { startMarbleApiGateway } from './marble-api-gateway.mjs'
import { generateFileActionSuggestions } from './file-action-suggestions.mjs'
import { readPdfText } from './read-pdf-text.mjs'
import { appendBoundedLogLine, scheduleLogCleanup } from './log-cleanup.mjs'
import {
  buildCodexSessionFileName,
  buildCodexSessionFilePrefix,
  buildCodexSessionNamespace,
  buildCodexSessionWorkspacePrefix,
  buildLegacyProviderScopedCodexSessionNamespace,
} from './codex-session-store.mjs'
import {
  buildCodexRuntimeStatus,
  buildCodexSpawnPathEntries as buildCodexRuntimeSpawnPathEntries,
  detectCodexBinaryCandidate,
} from './codex-runtime-detection.mjs'
import {
  CHATGPT_USAGE_LIMIT_MESSAGE,
  isChatGptUsageLimitTurnError,
  USER_STOPPED_CODEX_RUN_MESSAGE,
} from '../shared/codex-run-events.js'
import {
  DEFAULT_CODEX_REASONING_EFFORT,
  normalizeCodexReasoningEffort,
} from '../shared/codex-reasoning-effort.js'
import {
  loadChatGptModels,
  selectChatGptModel,
} from '../shared/chatgpt-model.js'
import {
  compareAppUpdateVersions,
  getAppUpdateFeedFileName,
  getMacUpdateChannel,
  normalizeAppUpdateVersion,
  normalizeAppUpdateUrl,
  parseAppUpdateConfigUrl,
  parseAppUpdateFeedVersion,
  resolveActionableAppUpdateVersion,
  resolveDownloadedAppUpdateCacheAction,
} from './app-update-state.mjs'
import { buildHermeticCodexSpawnEnv } from './codex-spawn-env.mjs'
import { buildCodexRuntimeFeatureArgs } from './codex-runtime-feature-args.mjs'
import {
  getWorkflowLlmAuditRootPath,
  getWorkflowLlmLogPath,
} from './workflow-llm-logging.mjs'
import {
  generateTalkModeAmbientUi,
  generateTalkModeBubbleQuestions,
  generateTalkModeDirectRunMetadata,
  generateTalkModeReply,
  generateTalkModeSavedTask,
  generateTalkModeTaskGroupLabel,
} from './talk-mode.mjs'
import { buildTalkAttachedFileContext } from './talk-file-context.mjs'
import { generateHallwayActionPanel } from './hallway/action-panel.mjs'
import {
  generateHallwayDiscussionTurn,
  getHallwayDiscussionRunContext,
} from './hallway/discussion.mjs'
import { generateHallwayNextMove } from './hallway/next-move.mjs'
import { generateHallwayReply } from './hallway/reply.mjs'
import {
  commitHallwayDiscussionTurn,
  linkHallwayDiscussionToTask,
  loadHallwayIntentionsDocument,
  saveHallwayIntentionsDocument,
} from './hallway/store.mjs'
import {
  buildGenerateTalkModeReplyInput,
  getGenerateTalkModeReplyCurrentTask,
} from './talk-mode-reply-input.mjs'
import {
  buildWorkspaceContext,
  convertOfficeDocumentToPdfBuffer,
} from './workspace-context.mjs'
import {
  WORKSPACE_IMPORT_DIRECTORY_SIZE_LIMIT_BYTES,
  ensureInsideWorkspace,
  formatByteSize,
  getExtension,
  inferMimeType,
  isIgnoredName,
  isIgnoredWorkspacePath,
  isMissingFileErrorForPath,
} from './workspace-file-utils.mjs'
import { extractShowFileArtifactFromParsedEvent } from './show-file-artifacts.mjs'
import {
  readArtifactRevisionState,
  removeArtifactRevisionStateForPath,
  removeArtifactRevisionStatesUnderDirectory,
  switchArtifactRevision,
} from './artifact-revisions.mjs'
import {
  identifyWorkflowDeleteFiles,
  recommendWorkflowDeleteKeptFiles,
} from './workflow-delete-files.mjs'
import {
  resolveDevelopmentUserDataPath,
  resolveUserDataPathOverride,
} from './channel-user-data.mjs'
import { createTalkModeStateStore } from './talk-mode-state-store.mjs'
import {
  buildBundledNpxLaunch,
  MARBLEOS_BUNDLED_PDFCPU_PATH_ENV_VAR,
  MARBLEOS_BUNDLED_PNPM_PATH_ENV_VAR,
  MARBLEOS_NODE_MODULES_PATH_ENV_VAR,
  MARBLEOS_NODE_PACKAGE_CACHE_DIR_ENV_VAR,
  MARBLEOS_NODE_REQUIRE_FROM_ENV_VAR,
} from './node-package-runtime.mjs'
import {
  APP_SERVER_INVALID_ENCRYPTED_CONTENT_UI_MESSAGE,
  getAppServerErrorDisplayMessage,
  isCloudflareChallengeErrorMessage,
  isInvalidEncryptedContentAppServerError,
} from './app-server-error-messages.mjs'
import {
  CHATGPT_REAUTH_REQUIRED_ERROR,
  isAuthUnauthorizedMessage,
  isChatGptUrlErrorMessage,
} from '../shared/codex-auth-errors.js'
import {
  buildTaskOutputDirectoryRelativePath,
  buildTaskOutputFolderName,
  buildTaskTmpDirectoryRelativePath,
  normalizeTaskOutputDirectoryRelativePath,
} from '../shared/marble-output-paths.js'
import { isArtifactRevisionPath } from '../shared/artifact-revision-paths.js'
import {
  buildWorkspaceAssetBaseHref,
  decodeWorkspaceAssetUrl,
  WORKSPACE_ASSET_PROTOCOL,
} from '../shared/workspace-assets.js'
import { resolveDevelopmentProductName } from '../shared/app-identity.js'
import {
  assertNativeWebSearchSupported,
  getCodexWebSearchMode,
  NATIVE_WEB_SEARCH_BUILTIN_ID,
  normalizeNativeWebSearchGroupId,
} from '../shared/native-web-search.js'
import runtimeVersions from '../shared/runtime-versions.cjs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const APP_ROOT = path.resolve(__dirname, '..')
const APP_LAUNCH_MODE = app.isPackaged ? 'packaged' : 'development'

if (APP_LAUNCH_MODE === 'development') {
  app.setName(resolveDevelopmentProductName(app.getName()))
}

const APP_SPAWN_CWD = app.isPackaged ? process.resourcesPath : APP_ROOT
const execFileAsync = promisify(execFile)
const MAX_MAC_SPELLING_CACHE_ENTRIES = 256
const MAC_SPELLING_SUGGESTIONS_TIMEOUT_MS = 1500
const MAC_SPELLING_SUGGESTIONS_SCRIPT = `
ObjC.import('Cocoa')

function run(argv) {
  const word = String(argv[0] || '')
  if (!word) {
    return '[]'
  }

  const checker = $.NSSpellChecker.sharedSpellChecker
  const language = checker.language || 'en'
  const range = $.NSMakeRange(0, word.length)
  const guesses = checker['guessesForWordRange:inString:language:inSpellDocumentWithTag:'](
    range,
    word,
    language,
    0,
  )
  const output = []

  for (let index = 0; index < guesses.count; index += 1) {
    output.push(ObjC.unwrap(guesses.objectAtIndex(index)))
  }

  return JSON.stringify(output)
}
`
const macSpellingSuggestionCache = new Map()
let talkModeStateStore = null
const OFFICE_PDF_PREVIEW_EXTENSIONS = new Set([
  'doc',
  'docm',
  'docx',
  'dot',
  'dotm',
  'dotx',
  'pot',
  'potm',
  'potx',
  'pps',
  'ppsm',
  'ppsx',
  'ppt',
  'pptm',
  'pptx',
])

function getTalkModeStateStore() {
  if (!talkModeStateStore) {
    talkModeStateStore = createTalkModeStateStore(app.getPath('userData'))
  }

  return talkModeStateStore
}

const AGENT_MODE = process.argv.includes('--agent-mode')

function buildBackgroundSpawnOptions(options = {}) {
  return {
    ...options,
    windowsHide: true,
  }
}

const MARBLE_SYSTEM_PROMPT_PATH = path.join(APP_ROOT, 'prompts', 'codex-system.md')

protocol.registerSchemesAsPrivileged([
  {
    scheme: WORKSPACE_ASSET_PROTOCOL,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
])

const ORIGINAL_CONSOLE = {
  debug: console.debug.bind(console),
  log: console.log.bind(console),
  info: console.info.bind(console),
  warn: console.warn.bind(console),
  error: console.error.bind(console),
}
const MAIN_LOG_ONLY_INFO_MESSAGES = new Set([
  'Talk mode SQLite card layout update completed.',
])

let loggingInitialized = false
let logWriteQueue = Promise.resolve()
const protectedRunLogPaths = new Set()
const REDACTED_AUTH_EMAIL_LOG_VALUE = '[redacted-email]'
const REDACTED_AUTH_URL_LOG_VALUE = '[redacted-auth-url]'
const REDACTED_AUTH_HEADER_LOG_VALUE = '[redacted-authorization]'

function isSensitiveAuthUrl(rawValue) {
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    return false
  }

  try {
    const parsed = new URL(rawValue)
    if (parsed.hostname === 'auth.openai.com' && parsed.pathname.startsWith('/oauth/')) {
      return true
    }

    if (
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
      parsed.pathname === '/auth/callback'
    ) {
      return true
    }
  } catch {
    return false
  }

  return false
}

function redactSensitiveAuthUrlOccurrences(rawValue) {
  if (typeof rawValue !== 'string') {
    return rawValue
  }

  return rawValue
    .replace(/https:\/\/auth\.openai\.com\/oauth\/[^\s"']+/g, REDACTED_AUTH_URL_LOG_VALUE)
    .replace(
      /http:\/\/(?:localhost|127\.0\.0\.1):\d+\/auth\/callback[^\s"']*/g,
      REDACTED_AUTH_URL_LOG_VALUE,
    )
}

function redactCodexAppServerRawLogLine(rawValue) {
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    return rawValue
  }

  const parsed = parseJsonLine(rawValue)
  if (parsed && typeof parsed === 'object') {
    return JSON.stringify(redactSensitiveAuthLogValue(parsed))
  }

  return redactSensitiveAuthUrlOccurrences(rawValue)
}

function redactSensitiveAuthLogValue(value, key = null) {
  if (typeof key === 'string') {
    if (key.toLowerCase() === 'authorization') {
      return REDACTED_AUTH_HEADER_LOG_VALUE
    }

    if (key === 'email') {
      return REDACTED_AUTH_EMAIL_LOG_VALUE
    }

    if (key === 'authUrl') {
      return REDACTED_AUTH_URL_LOG_VALUE
    }

    if (key === 'raw') {
      return redactCodexAppServerRawLogLine(value)
    }
  }

  if (typeof value === 'string') {
    if (isSensitiveAuthUrl(value)) {
      return REDACTED_AUTH_URL_LOG_VALUE
    }

    return redactSensitiveAuthUrlOccurrences(value)
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveAuthLogValue(item))
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([entryKey, entryValue]) => [
        entryKey,
        redactSensitiveAuthLogValue(entryValue, entryKey),
      ]),
    )
  }

  return value
}

function serializeLogValue(value, seen = new WeakSet()) {
  if (value === null || value === undefined) {
    return value
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }

  if (typeof value === 'bigint') {
    return value.toString()
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
    }
  }

  if (Array.isArray(value)) {
    return value.map((item) => serializeLogValue(item, seen))
  }

  if (typeof value === 'object') {
    if (seen.has(value)) {
      return '[Circular]'
    }

    seen.add(value)

    const entries = Object.entries(value).map(([key, entryValue]) => [
      key,
      serializeLogValue(entryValue, seen),
    ])

    seen.delete(value)
    return Object.fromEntries(entries)
  }

  return String(value)
}

function formatLogArgs(args) {
  return args
    .map((arg) => {
      if (typeof arg === 'string') {
        return arg
      }

      try {
        return JSON.stringify(serializeLogValue(arg))
      } catch {
        return String(arg)
      }
    })
    .join(' ')
}

function getLogsDirectoryPath() {
  return path.join(app.getPath('userData'), 'logs')
}

function getMainLogPath() {
  return path.join(getLogsDirectoryPath(), 'main.log')
}

function getRendererLogPath() {
  return path.join(getLogsDirectoryPath(), 'renderer.log')
}

function getCodexRunLogsDirectoryPath() {
  return path.join(getLogsDirectoryPath(), 'codex-runs')
}

function getOfficePdfCacheDirectoryPath() {
  return path.join(app.getPath('userData'), 'cache', 'office-pdf')
}

function getCodexRunLogPath(runId) {
  return path.join(getCodexRunLogsDirectoryPath(), `${runId}.jsonl`)
}

function getCodexAppServerLogPath() {
  return path.join(getLogsDirectoryPath(), 'codex-app-server.log')
}

function getCodexClaudeProxyLogPath() {
  return path.join(getLogsDirectoryPath(), 'codex-claude-proxy.log')
}

function appendLogLine(filePath, line, options) {
  logWriteQueue = logWriteQueue
    .then(async () => {
      await appendBoundedLogLine(filePath, line, options)
      void scheduleLogCleanup(getLogsDirectoryPath(), { protectedPaths: protectedRunLogPaths })
    })
    .catch((error) => {
      ORIGINAL_CONSOLE.error('Failed to write MarbleOS log file:', error)
    })
}

function appendStructuredLog(filePath, entry, options) {
  appendLogLine(filePath, `${JSON.stringify(entry)}\n`, options)
}

function appendRendererQueryParams(rawUrl) {
  if (!AGENT_MODE) {
    return rawUrl
  }

  try {
    const parsed = new URL(rawUrl)
    parsed.searchParams.set('marbleAgentMode', '1')
    return parsed.toString()
  } catch {
    return rawUrl
  }
}

function setMacSpellingSuggestionCache(word, suggestions) {
  if (macSpellingSuggestionCache.size >= MAX_MAC_SPELLING_CACHE_ENTRIES) {
    const oldestKey = macSpellingSuggestionCache.keys().next().value
    if (oldestKey) {
      macSpellingSuggestionCache.delete(oldestKey)
    }
  }

  macSpellingSuggestionCache.set(word, suggestions)
}

async function getMacSpellingSuggestions(word) {
  if (process.platform !== 'darwin' || !word) {
    return []
  }

  const cachedSuggestions = macSpellingSuggestionCache.get(word)
  if (cachedSuggestions) {
    return cachedSuggestions
  }

  try {
    const { stdout } = await execFileAsync(
      '/usr/bin/osascript',
      ['-l', 'JavaScript', '-e', MAC_SPELLING_SUGGESTIONS_SCRIPT, '--', word],
      {
        timeout: MAC_SPELLING_SUGGESTIONS_TIMEOUT_MS,
        maxBuffer: 8192,
        windowsHide: true,
      },
    )
    const parsed = JSON.parse(stdout.trim() || '[]')
    const suggestions = parseContextMenuSpellingSuggestions(parsed)
    setMacSpellingSuggestionCache(word, suggestions)
    return suggestions
  } catch (error) {
    console.warn('[spellcheck] macOS spelling suggestions failed.', {
      error: error instanceof Error ? error.message : String(error),
    })
    setMacSpellingSuggestionCache(word, [])
    return []
  }
}

async function getContextMenuSpellingSuggestions(params) {
  const electronSuggestions = parseContextMenuSpellingSuggestions(
    params.dictionarySuggestions,
  )
  if (electronSuggestions.length > 0) {
    return electronSuggestions
  }

  const misspelledWord =
    typeof params.misspelledWord === 'string' ? params.misspelledWord : ''
  return getMacSpellingSuggestions(misspelledWord)
}

function installTextContextMenu(window) {
  window.webContents.on('context-menu', async (_event, params) => {
    const spellingSuggestions = params.isEditable
      ? await getContextMenuSpellingSuggestions(params)
      : []
    if (window.isDestroyed() || window.webContents.isDestroyed()) {
      return
    }

    const menuTemplate = buildTextContextMenuTemplate({
      params,
      spellingSuggestions,
      replaceMisspelling: (suggestion) =>
        window.webContents.replaceMisspelling(suggestion),
      addWordToDictionary: (word) =>
        window.webContents.session.addWordToSpellCheckerDictionary(word),
      copyText: (text) => clipboard.writeText(text),
    })
    if (menuTemplate.length === 0) {
      return
    }

    Menu.buildFromTemplate(menuTemplate).popup({ window })
  })
}

function mirrorConsoleToMainLog(level, args) {
  appendStructuredLog(getMainLogPath(), {
    timestamp: new Date().toISOString(),
    process: 'electron-main',
    level,
    message: formatLogArgs(args),
    args: args.map((arg) => serializeLogValue(arg)),
  })
}

function shouldWriteInfoToDevTerminal(args) {
  const firstArg = args[0]
  return (
    typeof firstArg !== 'string' ||
    !MAIN_LOG_ONLY_INFO_MESSAGES.has(firstArg)
  )
}

function logCodexAppServer(entry) {
  appendStructuredLog(getCodexAppServerLogPath(), {
    timestamp: new Date().toISOString(),
    process: 'codex-app-server',
    ...redactSensitiveAuthLogValue(entry),
  })
}

function summarizeMcpServerStatus(status) {
  const tools = status?.tools && typeof status.tools === 'object' ? status.tools : {}
  const toolNames = Object.keys(tools)

  return {
    name: typeof status?.name === 'string' ? status.name : null,
    authStatus: typeof status?.authStatus === 'string' ? status.authStatus : null,
    toolCount: toolNames.length,
    toolNameSample: toolNames.slice(0, 12),
    resourceCount: Array.isArray(status?.resources) ? status.resources.length : 0,
    resourceTemplateCount: Array.isArray(status?.resourceTemplates)
      ? status.resourceTemplates.length
      : 0,
    transportError:
      typeof status?.transportError === 'string' && status.transportError.trim()
        ? status.transportError.trim()
        : null,
  }
}

function logMcpServerStatusSnapshot(statuses, metadata = {}) {
  logCodexAppServer({
    direction: 'diagnostic',
    event: 'mcp-status-snapshot',
    ...metadata,
    serverCount: statuses.length,
    servers: statuses.map((status) => summarizeMcpServerStatus(status)),
  })
}

function logCodexClaudeProxy(entry) {
  appendStructuredLog(getCodexClaudeProxyLogPath(), {
    timestamp: new Date().toISOString(),
    process: 'codex-claude-proxy',
    ...entry,
  })
}

function logMainError(error, { message, ...context } = {}) {
  const normalizedError = error instanceof Error ? error : new Error(String(error))
  const logMessage = typeof message === 'string' && message.trim()
    ? message.trim()
    : '[main] error'
  const logContext = {
    ...context,
    message: normalizedError.message,
  }

  console.error(logMessage, logContext)
}

function isCodexBusyGuardError(error) {
  return (
    error instanceof Error &&
    error.message.endsWith(' is unavailable while a Codex run is in progress.')
  )
}

function isExpectedHallwayGenerationAbort(channel, error) {
  return (
    error instanceof Error &&
    error.name === 'AbortError' &&
    (channel === 'app:generate-hallway-action-panel' ||
      channel === 'app:generate-hallway-discussion-turn')
  )
}

function shouldLogIpcHandlerError(channel, error) {
  return (
    !isCodexBusyGuardError(error) &&
    !isExpectedHallwayGenerationAbort(channel, error)
  )
}

function logIpcHandlerError(channel, error) {
  if (!shouldLogIpcHandlerError(channel, error)) {
    return
  }

  const channelName = typeof channel === 'string' && channel.trim()
    ? channel.trim()
    : 'unknown-ipc-channel'

  logMainError(error, {
    source: channelName,
    message: `Error occurred in handler for '${channelName}'`,
    ipcBoundary: 'renderer-invoke',
    ipcChannel: channelName,
  })
}

function initializeLocalLogging() {
  if (loggingInitialized) {
    return
  }

  loggingInitialized = true

  console.log = (...args) => {
    mirrorConsoleToMainLog('log', args)
    ORIGINAL_CONSOLE.log(...args)
  }

  console.debug = (...args) => {
    mirrorConsoleToMainLog('debug', args)
    ORIGINAL_CONSOLE.debug(...args)
  }

  console.info = (...args) => {
    mirrorConsoleToMainLog('info', args)
    if (shouldWriteInfoToDevTerminal(args)) {
      ORIGINAL_CONSOLE.info(...args)
    }
  }

  console.warn = (...args) => {
    mirrorConsoleToMainLog('warn', args)
    ORIGINAL_CONSOLE.warn(...args)
  }

  console.error = (...args) => {
    mirrorConsoleToMainLog('error', args)
    ORIGINAL_CONSOLE.error(...args)
  }

  process.on('uncaughtException', (error) => {
    mirrorConsoleToMainLog('fatal', ['Uncaught exception', error])
    ORIGINAL_CONSOLE.error(error)
  })

  process.on('unhandledRejection', (reason) => {
    mirrorConsoleToMainLog('fatal', ['Unhandled rejection', reason])
    ORIGINAL_CONSOLE.error(reason)
  })

  console.info('Local logging initialized.', {
    logsDirectory: getLogsDirectoryPath(),
    mainLogPath: getMainLogPath(),
    rendererLogPath: getRendererLogPath(),
    codexRunLogsDirectory: getCodexRunLogsDirectoryPath(),
    codexAppServerLogPath: getCodexAppServerLogPath(),
    codexClaudeProxyLogPath: getCodexClaudeProxyLogPath(),
    workflowLlmLogPath: getWorkflowLlmLogPath(),
    workflowLlmAuditRootPath: getWorkflowLlmAuditRootPath(),
  })
  void scheduleLogCleanup(getLogsDirectoryPath(), { force: true })
}

function isExplicitExecutablePath(command) {
  if (typeof command !== 'string') {
    return false
  }

  return (
    path.isAbsolute(command) ||
    command.startsWith(`.${path.sep}`) ||
    command.startsWith(`..${path.sep}`) ||
    command.includes(path.sep) ||
    (path.sep !== '/' && command.includes('/'))
  )
}

function canExecutePath(candidatePath) {
  if (!candidatePath) {
    return false
  }

  try {
    const stat = fs.statSync(candidatePath)
    if (!stat.isFile()) {
      return false
    }

    fs.accessSync(
      candidatePath,
      process.platform === 'win32' ? fs.constants.F_OK : fs.constants.X_OK,
    )
    return true
  } catch {
    return false
  }
}

function resolveExecutableOnPath(command) {
  if (typeof command !== 'string') {
    return ''
  }

  const normalized = command.trim()
  if (!normalized) {
    return ''
  }

  if (isExplicitExecutablePath(normalized)) {
    return normalized
  }

  const pathValue = typeof process.env.PATH === 'string' ? process.env.PATH : ''
  if (!pathValue) {
    return ''
  }

  const extensions =
    process.platform === 'win32'
      ? (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD')
          .split(';')
          .map((entry) => entry.trim())
          .filter(Boolean)
      : ['']
  const needsWindowsExtension =
    process.platform === 'win32' && path.extname(normalized).length === 0

  for (const directory of pathValue.split(path.delimiter)) {
    const trimmedDirectory = directory.trim()
    if (!trimmedDirectory) {
      continue
    }

    const candidatePaths = needsWindowsExtension
      ? extensions.map((extension) => path.join(trimmedDirectory, `${normalized}${extension}`))
      : [path.join(trimmedDirectory, normalized)]

    for (const candidatePath of candidatePaths) {
      if (canExecutePath(candidatePath)) {
        return candidatePath
      }
    }
  }

  return ''
}

function resolveExecutableWithFallbacks(command) {
  const normalized = typeof command === 'string' ? command.trim() : ''
  if (!normalized) {
    return ''
  }

  const fromPath = resolveExecutableOnPath(normalized)
  if (fromPath) {
    return fromPath
  }

  return ''
}

function resolveStdioMcpCommand(command) {
  const normalized = typeof command === 'string' ? command.trim() : ''
  if (!normalized) {
    return ''
  }

  if (isNpxCommand(normalized)) {
    const bundledNodePath = getBundledNodePath()
    const bundledNpxPath = getBundledNpxPath()
    const bundledNpxCliPath = getBundledNpxCliPath()
    const requiredPaths = process.platform === 'win32'
      ? [bundledNodePath, bundledNpxCliPath]
      : [bundledNpxPath]
    if (requiredPaths.some((requiredPath) => !fileExists(requiredPath))) {
      throw new Error('MarbleOS bundled Node or npx CLI is not available.')
    }
    return buildBundledNpxLaunch({
      platform: process.platform,
      nodePath: bundledNodePath,
      npxPath: bundledNpxPath,
      npxCliPath: bundledNpxCliPath,
    })
  }

  if (isExplicitExecutablePath(normalized)) {
    return { command: normalized, argsPrefix: [] }
  }

  const resolved = resolveExecutableWithFallbacks(normalized)
  if (resolved) {
    return { command: resolved, argsPrefix: [] }
  }

  throw new Error(
    `STDIO MCP command "${normalized}" was not found on PATH. MarbleOS launches custom stdio servers directly, so use an absolute path for user-managed MCP servers.`,
  )
}

const { CODEX_RUNTIME_VERSION } = runtimeVersions
const CLAUDE_PROXY_CODEX_PROVIDER_ID = 'anthropic_proxy'
const CHATGPT_PLAN_PROVIDER_ID = 'openai_chatgpt_plan'
const OPENAI_KEY_PROVIDER_ID = 'openai_api_key'
const GRAPHIC_TOOL_TIMEOUT_SEC = 300
const DEFAULT_CLAUDE_PROXY_MODEL =
  process.env.MARBLEOS_CODEX_CLAUDE_MODEL || 'claude-sonnet-4-6'
const DEFAULT_OPENAI_CODEX_MODEL = process.env.MARBLEOS_CODEX_MODEL || 'gpt-5.4'
const DEFAULT_CODEX_MODEL_VERBOSITY = 'low'
const CODEX_APP_SERVER_APPROVAL_PARAMS = Object.freeze({
  approvalPolicy: 'never',
  approvalsReviewer: 'user',
})
const CLAUDE_PROXY_STARTUP_TIMEOUT_MS = 10_000
const PREVIEW_CHAR_LIMIT = 120_000
const PDF_WORKFLOW_CONTEXT_CHAR_LIMIT = 10_000
const MAX_SCHEDULED_TASK_RUNS_PER_TASK = 20
const PDF_RENDERER_BRIDGE_HOST = '127.0.0.1'
const PDF_RENDERER_BRIDGE_MAX_REQUEST_BYTES = 20_000_000
const PDF_RENDERER_BRIDGE_MAX_HTML_FILE_BYTES = 50_000_000
const CODEX_NETWORK_PROXY_HOST = '127.0.0.1'
const CODEX_NETWORK_PROXY_NO_PROXY = 'localhost,127.0.0.1,::1'
const DEBUG_FILE_ACTIONS = process.env.MARBLE_DEBUG_FILE_ACTIONS === '1'
const FORCE_THREAD_RESUME_REAUTH_ENV_VAR = 'MARBLEOS_FORCE_THREAD_RESUME_REAUTH'
const FORCE_THREAD_RESUME_REAUTH =
  process.env[FORCE_THREAD_RESUME_REAUTH_ENV_VAR] === '1'
const CODEX_SESSION_STORE_SCHEMA_VERSION = 2
const CODEX_SESSION_TRANSPORT_APP_SERVER = 'app-server'
const CODEX_SESSION_TRANSPORT_EXEC = 'exec'
const CODEX_HOME_OVERRIDE = app.isPackaged ? null : process.env.MARBLEOS_CODEX_HOME || null
const CODEX_PROFILE_OVERRIDE = app.isPackaged ? null : process.env.MARBLEOS_CODEX_PROFILE || null
const AGENT_TOKEN_FILE_PATH = path.join(os.homedir(), '.marbleos', 'agent-token')
const MARBLE_NODE_BINARY_OVERRIDE = app.isPackaged
  ? ''
  : process.env.MARBLEOS_NODE_BINARY?.trim() || ''
function getCommandLineArg(name) {
  const prefix = `--${name}=`
  const arg = process.argv.find((value) => value.startsWith(prefix))
  return arg ? arg.slice(prefix.length) : null
}

const AGENT_SOCKET_PATH =
  getCommandLineArg('agent-socket') ||
  (process.platform === 'win32'
    ? `\\\\.\\pipe\\marbleos-agent-${process.pid}`
    : path.join(os.tmpdir(), `marbleos-agent-${process.pid}.sock`))
const AGENT_TOKEN = getCommandLineArg('agent-token') || randomUUID()

const VALID_SANDBOX_MODES = ['read-only', 'workspace-write', 'danger-full-access']
const VALID_EXPERIENCE_MODES = ['classic', 'talk-beta']
const VALID_TALK_SURFACES = ['home', 'hallway']
const VALID_TALK_THEMES = ['original', 'aqua', 'pink']
const VALID_APPEARANCE_MODES = ['light', 'dark']
const DEFAULT_SANDBOX_MODE = 'danger-full-access'
const DEFAULT_EXPERIENCE_MODE = 'talk-beta'
const DEFAULT_TALK_SURFACE = 'home'
const DEFAULT_TALK_THEME = 'original'
const DEFAULT_APPEARANCE_MODE = 'dark'
const VALID_CODEX_RUN_MODES = ['chat', 'workflow_manual']
const BUNDLED_CODEX_SKILLS_DIR_NAME = 'codex-skills'
const BUNDLED_CODEX_SKILL_NAMES = ['visual-brand-qa']
const CURATED_APP_DEFAULTS_VERSION = 4
const DEFAULT_INSTALLED_CURATED_APP_IDS = AVAILABLE_CURATED_APIFY_APP_IDS
const settings = {
  currentWorkspaceRoot: null,
  workspaceDisplayNames: {},
  workspaceHistory: [],
  sandboxMode: DEFAULT_SANDBOX_MODE,
  reasoningEffort: DEFAULT_CODEX_REASONING_EFFORT,
  chatGptModelByAccount: {},
  installedCuratedAppIds: [...DEFAULT_INSTALLED_CURATED_APP_IDS],
  connectedApifyActors: [],
  customMcpDisplayMetadata: {},
  managedPlaywrightMcpServers: {},
  curatedAppDefaultsVersion: CURATED_APP_DEFAULTS_VERSION,
  lastSeenAppVersion: null,
  lastLaunchMode: null,
  experienceMode: DEFAULT_EXPERIENCE_MODE,
  talkSurface: DEFAULT_TALK_SURFACE,
  talkTheme: DEFAULT_TALK_THEME,
  appearanceMode: DEFAULT_APPEARANCE_MODE,
  talkShowIntroMessage: true,
  talkShowSuggestionPills: true,
  talkShowHoldingWidget: false,
  talkShowMarbleOutputFiles: true,
  marbleMemory: {
    version: 2,
    global: null,
    byWorkspace: {},
    talkTranscriptGlobal: null,
    talkTranscriptsByWorkspace: {},
  },
  aiConnection: {
    providerId: null,
    claudeModel: DEFAULT_CLAUDE_PROXY_MODEL,
  },
}

const CURATED_APP_REGISTRY = Object.fromEntries(
  AVAILABLE_CURATED_APIFY_APP_IDS.map((appId) => [
    appId,
    {
      serverName: SHARED_CURATED_APIFY_SERVER_NAME,
      runtime: 'apify',
      toolTimeoutSec: 180,
    },
  ]),
)

let mainWindow = null
let mainWindowHasShown = false
let mainWindowRendererReady = false
let workspaceWatcher = null
const DEFAULT_APP_UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000
const APP_UPDATE_ALLOW_DOWNGRADE = process.env.MARBLEOS_ALLOW_UPDATE_DOWNGRADE === '1'
let appUpdateCheckTimer = null
let appUpdateCheckInFlight = false
let appUpdateDownloadInProgress = false
let appUpdateE2EAutoInstallTriggered = false
let appUpdateStatus = {
  status: 'idle',
  version: null,
  downloadedAt: null,
  error: null,
}
// App-server runs are multiplexed in one persistent app-server process.
const activeAppServerRunsByThreadId = new Map()
const activeAppServerRunsByRunId = new Map()
const activeAppServerRunsByLaneId = new Map()
const pendingAppServerRunStarts = new Map()
const pendingCustomWidgetRendererToolCalls = new Map()
const customWidgetBuilderThreads = new Map()
// Saved-task runs keep isolated exec workers so they do not block foreground lanes.
let isolatedCodexRuns = new Map()
const pendingLaneSessionResets = new Set()
let codexAppServerClient = null
let codexAppServerClosingClient = null
const codexAppServerEnsureCoordinator = createCodexAppServerEnsureCoordinator()
const CODEX_RUNTIME_READINESS_LOG_MESSAGE = '[codex] runtime readiness diagnostic.'
const codexRuntimeReadinessByKey = new Map()
const CODEX_APP_SERVER_DISCONNECTED_MESSAGE = 'Codex app-server disconnected.'
const WORKSPACE_CHANGED_CODEX_RUN_STOP_MESSAGE =
  'Codex run stopped because the workspace changed.'
const CODEX_THREAD_RESUME_FAILED_UI_MESSAGE =
  'Resuming this session was unsuccessful. Please try starting a new task with the same prompt.'
const MCP_SERVER_STATUS_REQUEST_LIMIT = 100
const MCP_SERVER_STATUS_DISCONNECT_RETRY_DELAY_MS = 500
const MCP_OAUTH_LOGIN_TIMEOUT_SECONDS = 180
const codexPendingMcpOauthLogins = new Map()
let managedPlaywrightMcpManager = null
let managedPlaywrightMcpShutdownComplete = false
let managedPlaywrightMcpShutdownPromise = null
let codexClaudeProxyClient = null
let codexNetworkProxy = null
let codexNetworkProxyStartPromise = null
let marbleApiGateway = null
const managedComposioOperations = createManagedComposioOperationQueue()
const managedComposioTurnContext = createManagedComposioTurnContext()
const composioConnectionLinks = new Map()
let managedComposioStartupSyncEvent = null
let managedComposioRegistrationUrl = null
let managedComposioRegistrationPromise = null
let savedTasksState = {
  tasks: [],
  runsByTaskId: {},
}
let cachedMarbleSystemPrompt = null
let suppressStartupWorkspaceRestore = false
let pdfRendererBridgeServer = null
let pdfRendererBridgeUrl = ''
const pdfRendererBridgeToken = randomUUID()
let agentServer = null
let agentOpenDialogResponse = null
function readAppUpdateCheckIntervalMs() {
  if (process.env.MARBLEOS_E2E_UPDATER_HARNESS !== '1') {
    return DEFAULT_APP_UPDATE_CHECK_INTERVAL_MS
  }

  const rawValue = process.env.MARBLEOS_UPDATE_CHECK_INTERVAL_MS
  const trimmedValue = typeof rawValue === 'string' ? rawValue.trim() : ''
  if (!trimmedValue || !/^\d+$/.test(trimmedValue)) {
    return DEFAULT_APP_UPDATE_CHECK_INTERVAL_MS
  }

  const parsedValue = Number.parseInt(trimmedValue, 10)
  if (parsedValue < 1_000) {
    return DEFAULT_APP_UPDATE_CHECK_INTERVAL_MS
  }

  return parsedValue
}

function isPackagedUpdaterE2EHarnessEnabled() {
  return (
    process.env.MARBLEOS_E2E_UPDATER_HARNESS === '1' &&
    (
      app.getName() === 'MarbleOS Updater E2E' ||
      getAppBundleName() === 'MarbleOS Updater E2E.app'
    )
  )
}

const USER_DATA_DIR_OVERRIDE = resolveUserDataPathOverride(
  process.env.MARBLEOS_USER_DATA_DIR,
)
let userDataPathSource = 'packaged-default'

if (USER_DATA_DIR_OVERRIDE) {
  app.setPath('userData', USER_DATA_DIR_OVERRIDE)
  userDataPathSource = 'environment-override'
} else if (!app.isPackaged) {
  app.setPath('userData', resolveDevelopmentUserDataPath({
    appDataPath: app.getPath('appData'),
  }))
  userDataPathSource = 'development'
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()
if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => focusMainWindow())
}

initializeLocalLogging()
console.info('Electron user data path selected.', {
  appName: app.getName(),
  releaseChannel: getReleaseChannel(),
  source: userDataPathSource,
  userDataPath: app.getPath('userData'),
})
getMarbleSystemPrompt()
function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json')
}

function normalizeTalkTheme(value) {
  return VALID_TALK_THEMES.includes(value) ? value : DEFAULT_TALK_THEME
}

function normalizeTalkSurface(value) {
  return VALID_TALK_SURFACES.includes(value) ? value : DEFAULT_TALK_SURFACE
}

function normalizeInstalledCuratedAppIds(value) {
  if (!Array.isArray(value)) {
    return []
  }

  return Array.from(
    new Set(
      value
        .filter((item) => typeof item === 'string')
        .map((item) => item.trim().toLowerCase())
        .filter((item) => Object.prototype.hasOwnProperty.call(CURATED_APP_REGISTRY, item)),
    ),
  )
}

async function connectStoreActor(actor) {
  const connectedActor = await connectApifyStoreActor(actor)
  settings.connectedApifyActors = [
    ...settings.connectedApifyActors.filter(
      (item) => item.actorId !== connectedActor.actorId,
    ),
    connectedActor,
  ]
  await saveSettings()
  await syncMarbleOwnedMcpConfigViaAppServer()
  console.info('[apify-store] Actor connected.', {
    actorId: connectedActor.actorId,
    title: connectedActor.title,
  })
  return getBootstrapPayload()
}

async function disconnectStoreActor(actorId) {
  const nextActors = settings.connectedApifyActors.filter(
    (actor) => actor.actorId !== actorId,
  )
  if (nextActors.length === settings.connectedApifyActors.length) {
    throw new Error('That Apify Actor is not connected.')
  }
  settings.connectedApifyActors = nextActors
  await saveSettings()
  await syncMarbleOwnedMcpConfigViaAppServer()
  console.info('[apify-store] Actor disconnected.', { actorId })
  return getBootstrapPayload()
}

function getDefaultInstalledCuratedAppIds() {
  return normalizeInstalledCuratedAppIds(DEFAULT_INSTALLED_CURATED_APP_IDS)
}

function mergeInstalledCuratedAppIds(...groups) {
  return Array.from(new Set(groups.flat())).sort((left, right) =>
    left.localeCompare(right),
  )
}

function getDefaultCodexHomePath() {
  if (CODEX_HOME_OVERRIDE) {
    return CODEX_HOME_OVERRIDE
  }

  return path.join(app.getPath('userData'), 'codex-home')
}

function getCodexHomePath() {
  return getDefaultCodexHomePath()
}

function getCodexConfigPath() {
  return path.join(getCodexHomePath(), 'config.toml')
}

function getPackagedAppBundleRoot() {
  if (!app.isPackaged) {
    return null
  }

  const bundleRoot = path.resolve(process.execPath, '..', '..', '..')
  return path.extname(bundleRoot).toLowerCase() === '.app' ? bundleRoot : null
}

function getSavedTasksPath() {
  return path.join(app.getPath('userData'), 'scheduled-tasks.json')
}

function getSystemInfo() {
  return {
    platform: process.platform,
    arch: process.arch,
  }
}

function getReleaseChannel() {
  return app.isPackaged ? 'prod' : 'development'
}

function getStoredClaudeModel() {
  return typeof settings.aiConnection.claudeModel === 'string' &&
    settings.aiConnection.claudeModel.trim()
    ? settings.aiConnection.claudeModel.trim()
    : DEFAULT_CLAUDE_PROXY_MODEL
}

let chatGptCatalog = null
let startupChatGptModels = null

function activeChatGptClientId() {
  return getChatGptStatus().chatGptAccounts.find(account => account.active)?.clientId
}

async function refreshChatGptModels() {
  const clientId = activeChatGptClientId()
  if (!clientId || !isChatGptConnected()) throw new Error(CHATGPT_REAUTH_REQUIRED_ERROR)
  const choices = chatGptCatalog?.clientId === clientId ? chatGptCatalog.choices : []
  const request = { clientId, choices, error: null }
  chatGptCatalog = request
  try {
    const token = await getChatGptModelAccessToken()
    request.choices = await loadChatGptModels(OPENAI_RESOURCE, token)
  } catch (error) {
    request.error = error instanceof Error ? error.message : 'Unable to load ChatGPT models.'
  }
}

function getChatGptSelection() {
  const clientId = activeChatGptClientId()
  const catalog = chatGptCatalog
  if (!clientId || catalog?.clientId !== clientId) {
    return { model: null, choices: [], error: null }
  }
  const { choices, error } = catalog
  const preferred = settings.chatGptModelByAccount[clientId]
  const model = selectChatGptModel(choices, preferred)
  if (!model && choices.length) {
    return { model, choices, error: 'Your saved ChatGPT model is unavailable. Choose another model.' }
  }
  return { model, choices, error }
}

function resolveChatGptCodexModel() {
  const { model, error } = getChatGptSelection()
  if (!model) throw new Error(error || 'No ChatGPT model is available. Refresh models in Settings.')
  return model
}

function applyManagedComposioSessionResult(result) {
  managedComposioTurnContext.setToolkitSlugs(result.toolkitSlugs)
  console.info('[composio] Applied managed integration session.', {
    toolkitCount: result.toolkitSlugs.length,
  })
  return result
}

async function refreshComposioAfterKeyChange() {
  await resetComposioSession()
  await managedComposioOperations.mutate(() => {
    composioConnectionLinks.clear()
    managedComposioTurnContext.clear()
    cacheManagedComposioSessionResult({ configured: false, toolkitSlugs: [], connections: [] })
    sendManagedComposioStartupSyncEvent()
  })
  void runManagedComposioStartupSync()
  // Reload Codex on key replacement even when the local server URL is unchanged.
  managedComposioRegistrationUrl = undefined
  if (isCodexRuntimeReady(getCodexStatus())) {
    await ensureManagedComposioMcpRegistration()
  }
}

function getManagedComposioMcpUrl() {
  if (!hasComposioKey()) return null
  if (!marbleApiGateway) {
    throw new Error('The local tool server is not ready.')
  }
  return buildMarbleApiUrl(MANAGED_COMPOSIO_MCP_PATH)
}

async function ensureManagedComposioMcpRegistration() {
  if (managedComposioRegistrationPromise) {
    await managedComposioRegistrationPromise
    return ensureManagedComposioMcpRegistration()
  }

  const desiredUrl = getManagedComposioMcpUrl()
  if (managedComposioRegistrationUrl === desiredUrl) return false

  const registrationPromise = (async () => {
    await writeMcpConfigEditsViaAppServer('codex:register-managed-composio', [
      buildManagedComposioMcpConfigEdit(desiredUrl),
    ])
    managedComposioRegistrationUrl = desiredUrl
    console.info('[mcp-config] Updated Composio registration.', { enabled: Boolean(desiredUrl) })
    return true
  })()
  managedComposioRegistrationPromise = registrationPromise

  try {
    return await registrationPromise
  } finally {
    if (managedComposioRegistrationPromise === registrationPromise) {
      managedComposioRegistrationPromise = null
    }
  }
}

async function readComposioConnectionState(toolkitSlug) {
  const connection = await composioClient().readConnectionState(toolkitSlug)
  if (connection.connectionStatus === 'connected' || connection.connectionStatus === 'expired') {
    composioConnectionLinks.delete(toolkitSlug)
  }
  return connection
}

async function createComposioConnectionLink(toolkitSlug) {
  const link = await composioClient().connect(toolkitSlug)
  composioConnectionLinks.set(toolkitSlug, link)
  return link
}

async function connectComposioIntegration(toolkitSlug) {
  return managedComposioOperations.mutate(async () => {
    const redirectUrl = await createComposioConnectionLink(toolkitSlug)
    await openUrlInDefaultBrowser(redirectUrl)
    return { toolkitSlug }
  })
}

async function copyComposioConnectionLink(toolkitSlug) {
  return managedComposioOperations.mutate(async () => {
    const existingLink = composioConnectionLinks.get(toolkitSlug)
    const redirectUrl = existingLink ?? await createComposioConnectionLink(toolkitSlug)
    clipboard.writeText(redirectUrl)
    return { toolkitSlug, createdNewLink: !existingLink }
  })
}

async function disconnectComposioIntegration(toolkitSlug) {
  return managedComposioOperations.mutate(async () => {
    const result = await composioClient().disconnect(toolkitSlug)
    composioConnectionLinks.delete(toolkitSlug)
    applyManagedComposioSessionResult(result)
    cacheManagedComposioSessionResult(result)
    return {
      ...result,
      toolkitSlug,
      connectionStatus: 'not_connected',
    }
  })
}

function cacheManagedComposioSessionResult(result) {
  managedComposioStartupSyncEvent = {
    configured: result.configured,
    toolkitSlugs: result.toolkitSlugs,
    connections: result.connections,
    error: null,
  }
}

function cacheManagedComposioSessionError(error) {
  managedComposioStartupSyncEvent = {
    configured: false,
    toolkitSlugs: [],
    connections: [],
    error: error instanceof Error
      ? error.message
      : 'Unable to synchronize integrations.',
  }
}

async function syncManagedComposioSession() {
  try {
    const result = await managedComposioOperations.sync(async () =>
      applyManagedComposioSessionResult(await syncComposioConnections()),
    )
    cacheManagedComposioSessionResult(result)
    return result
  } catch (error) {
    cacheManagedComposioSessionError(error)
    throw error
  }
}

function sendManagedComposioStartupSyncEvent() {
  if (
    !managedComposioStartupSyncEvent ||
    !mainWindow ||
    mainWindow.isDestroyed() ||
    mainWindow.webContents.isDestroyed()
  ) {
    return
  }
  mainWindow.webContents.send(
    'app:composio-startup-sync-finished',
    managedComposioStartupSyncEvent,
  )
}

async function runManagedComposioStartupSync() {
  try {
    await syncManagedComposioSession()
  } catch (error) {
    console.error('[composio] Startup synchronization failed.', {
      message: managedComposioStartupSyncEvent.error,
    })
  }
  sendManagedComposioStartupSyncEvent()
}

async function readManagedComposioStartupSyncEvent() {
  if (!managedComposioStartupSyncEvent || managedComposioStartupSyncEvent.error) {
    await runManagedComposioStartupSync()
  }
  return managedComposioStartupSyncEvent
}

function buildCodexRunAuthDiagnostic(aiConnection = getAiConnectionSummary()) {
  return {
    providerId: aiConnection.providerId,
    providerMode: aiConnection.providerMode,
    aiAuthMethod: aiConnection.authMethod,
    codexAccount: aiConnection.providerId === 'marble' && isChatGptConnected()
      ? {
          authMethod: 'chatgpt',
          accountType: 'chatgpt',
          authenticatedWithChatGpt: true,
          requiresOpenaiAuth: false,
          planType: null,
        }
      : null,
  }
}

function getEffectiveWorkspaceRoot() {
  return suppressStartupWorkspaceRestore ? null : settings.currentWorkspaceRoot
}

function getCodexWorkingDirectory() {
  return settings.currentWorkspaceRoot || APP_SPAWN_CWD
}

function getAiConnectionSummary(providerId = settings.aiConnection.providerId) {
  const chatGpt = providerId === 'marble'
  const claude = providerId === 'claude'
  const hasOpenAiApiKey = Boolean(getProviderKey('openai'))
  const hasClaudeApiKey = Boolean(getProviderKey('claude'))
  return {
    configured: chatGpt ? isChatGptConnected() : claude ? hasClaudeApiKey :
      providerId === 'openai' && hasOpenAiApiKey,
    source: providerId ? 'settings' : 'none',
    providerId,
    authMethod: chatGpt ? 'managed' : providerId ? 'api_key' : null,
    providerMode: 'openai',
    label: chatGpt ? 'ChatGPT account' : claude ? 'Claude via local proxy' :
      providerId === 'openai' ? 'OpenAI API key' : null,
    hasOpenAiApiKey,
    hasClaudeApiKey,
    proxyEnabled: claude,
    proxyModel: claude ? getStoredClaudeModel() : null,
    proxyProviderId: claude ? 'anthropic' : null,
    proxyProviderName: claude ? 'Anthropic Claude' : null,
    proxyBaseUrl: null,
  }
}

function getSessionNamespace(options = {}) {
  const codexTransport =
    typeof options?.codexTransport === 'string' && options.codexTransport.trim()
      ? options.codexTransport.trim()
      : CODEX_SESSION_TRANSPORT_APP_SERVER

  return buildCodexSessionNamespace({
    codexHome: getCodexHomePath(),
    codexProfile: CODEX_PROFILE_OVERRIDE || '',
    codexTransport,
  })
}

function getLegacyProviderScopedSessionNamespace(
  aiConnection = getAiConnectionSummary(),
  options = {},
) {
  const codexTransport =
    typeof options?.codexTransport === 'string' && options.codexTransport.trim()
      ? options.codexTransport.trim()
      : CODEX_SESSION_TRANSPORT_APP_SERVER

  return buildLegacyProviderScopedCodexSessionNamespace({
    codexHome: getCodexHomePath(),
    codexProfile: CODEX_PROFILE_OVERRIDE || '',
    codexTransport,
    aiConnection,
  })
}

function getWorkspaceScopedSessionPath(workspaceRoot, sessionKey = null, options = {}) {
  const namespace =
    typeof options?.namespace === 'string' && options.namespace.trim()
      ? options.namespace.trim()
      : getSessionNamespace()

  return path.join(
    app.getPath('userData'),
    'codex-sessions',
    buildCodexSessionFileName({
      workspaceRoot,
      namespace,
      sessionKey,
    }),
  )
}

function getWorkspaceScopedSessionPrefix(workspaceRoot, namespace = getSessionNamespace()) {
  return buildCodexSessionFilePrefix({
    workspaceRoot,
    namespace,
  })
}

function getLaneSessionResetKey(workspaceRoot, sessionKey) {
  return `${workspaceRoot}::${sessionKey.trim()}`
}

function normalizeWorkspaceDisplayNames(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }

  const displayNames = {}
  for (const [workspaceRoot, displayName] of Object.entries(value)) {
    if (
      typeof workspaceRoot !== 'string' ||
      !workspaceRoot.trim() ||
      typeof displayName !== 'string'
    ) {
      continue
    }

    const normalizedDisplayName = displayName.trim()
    if (!normalizedDisplayName) {
      continue
    }

    displayNames[path.resolve(workspaceRoot.trim())] = normalizedDisplayName
  }

  return displayNames
}

function normalizeWorkspaceRoot(value) {
  return typeof value === 'string' && value.trim() ? path.resolve(value.trim()) : ''
}

function normalizeWorkspaceHistory(value) {
  if (!Array.isArray(value)) {
    return []
  }

  const historyByRoot = new Map()
  for (const entry of value) {
    const root = normalizeWorkspaceRoot(
      typeof entry === 'string' ? entry : entry?.root,
    )
    if (!root) {
      continue
    }

    const lastOpenedAt =
      typeof entry?.lastOpenedAt === 'string' &&
      !Number.isNaN(Date.parse(entry.lastOpenedAt))
        ? entry.lastOpenedAt
        : new Date(0).toISOString()
    const existing = historyByRoot.get(root)
    if (!existing || Date.parse(lastOpenedAt) > Date.parse(existing.lastOpenedAt)) {
      historyByRoot.set(root, { root, lastOpenedAt })
    }
  }

  return [...historyByRoot.values()].sort(
    (left, right) => Date.parse(right.lastOpenedAt) - Date.parse(left.lastOpenedAt),
  )
}

function ensureWorkspaceHistoryRoot(workspaceRoot) {
  const root = normalizeWorkspaceRoot(workspaceRoot)
  if (!root || settings.workspaceHistory.some((entry) => entry.root === root)) {
    return false
  }

  settings.workspaceHistory = normalizeWorkspaceHistory([
    ...settings.workspaceHistory,
    { root, lastOpenedAt: new Date(0).toISOString() },
  ])
  return true
}

function recordWorkspaceOpened(workspaceRoot) {
  const root = normalizeWorkspaceRoot(workspaceRoot)
  if (!root) {
    return false
  }

  const lastOpenedAt = new Date().toISOString()
  settings.workspaceHistory = normalizeWorkspaceHistory([
    ...settings.workspaceHistory.filter((entry) => entry.root !== root),
    { root, lastOpenedAt },
  ])
  return true
}

function getWorkspaceDisplayName(workspaceRoot, fallbackName) {
  const normalizedRoot = normalizeWorkspaceRoot(workspaceRoot)
  if (!normalizedRoot) {
    return fallbackName
  }

  return settings.workspaceDisplayNames[normalizedRoot] ?? fallbackName
}

function getActiveWorkspaceDisplayName() {
  const workspaceRoot = getEffectiveWorkspaceRoot()
  if (!workspaceRoot) {
    return null
  }

  return getWorkspaceDisplayName(workspaceRoot, path.basename(workspaceRoot))
}

function removeWorkspaceScopedSettings(workspaceRoot) {
  const normalizedRoot = path.resolve(workspaceRoot)
  delete settings.workspaceDisplayNames[normalizedRoot]
  settings.workspaceHistory = settings.workspaceHistory.filter(
    (entry) => entry.root !== normalizedRoot,
  )

  const marbleMemory = sanitizeMarbleMemory(settings.marbleMemory)
  let memoryChanged = false
  for (const existingWorkspaceRoot of Object.keys(marbleMemory.byWorkspace)) {
    if (path.resolve(existingWorkspaceRoot) === normalizedRoot) {
      delete marbleMemory.byWorkspace[existingWorkspaceRoot]
      memoryChanged = true
    }
  }
  for (const existingWorkspaceRoot of Object.keys(marbleMemory.talkTranscriptsByWorkspace)) {
    if (path.resolve(existingWorkspaceRoot) === normalizedRoot) {
      delete marbleMemory.talkTranscriptsByWorkspace[existingWorkspaceRoot]
      memoryChanged = true
    }
  }

  if (memoryChanged) {
    settings.marbleMemory = marbleMemory
  }
}

async function loadSettings() {
  let shouldSaveSettings = false

  try {
    const raw = await fsp.readFile(getSettingsPath(), 'utf8')
    const parsed = JSON.parse(raw)

    const parsedCurrentWorkspaceRoot =
      typeof parsed.currentWorkspaceRoot === 'string'
        ? normalizeWorkspaceRoot(parsed.currentWorkspaceRoot)
        : ''
    settings.currentWorkspaceRoot = parsedCurrentWorkspaceRoot || null
    settings.workspaceDisplayNames = normalizeWorkspaceDisplayNames(parsed.workspaceDisplayNames)
    settings.workspaceHistory = normalizeWorkspaceHistory(parsed.workspaceHistory)
    settings.sandboxMode = DEFAULT_SANDBOX_MODE
    settings.reasoningEffort = normalizeCodexReasoningEffort(parsed.reasoningEffort)
    settings.chatGptModelByAccount = parsed.chatGptModelByAccount ?? {}
    settings.installedCuratedAppIds = normalizeInstalledCuratedAppIds(parsed.installedCuratedAppIds)
    settings.connectedApifyActors = normalizeConnectedApifyActors(parsed.connectedApifyActors)
    settings.customMcpDisplayMetadata = normalizeCustomMcpDisplayMetadataMap(
      parsed.customMcpDisplayMetadata,
    )
    settings.managedPlaywrightMcpServers = normalizeManagedPlaywrightMcpServers(
      parsed.managedPlaywrightMcpServers,
    )
    settings.curatedAppDefaultsVersion =
      typeof parsed.curatedAppDefaultsVersion === 'number'
        ? parsed.curatedAppDefaultsVersion
        : 0
    settings.experienceMode = VALID_EXPERIENCE_MODES.includes(parsed.experienceMode)
      ? parsed.experienceMode
      : DEFAULT_EXPERIENCE_MODE
    settings.talkSurface = normalizeTalkSurface(parsed.talkSurface)
    settings.talkTheme = normalizeTalkTheme(parsed.talkTheme)
    settings.appearanceMode = VALID_APPEARANCE_MODES.includes(parsed.appearanceMode)
      ? parsed.appearanceMode
      : DEFAULT_APPEARANCE_MODE
    settings.talkShowIntroMessage = parsed.talkShowIntroMessage !== false
    settings.talkShowSuggestionPills = parsed.talkShowSuggestionPills !== false
    settings.talkShowHoldingWidget = parsed.talkShowHoldingWidget === true
    settings.talkShowMarbleOutputFiles = parsed.talkShowMarbleOutputFiles !== false
    shouldSaveSettings =
      parsed.sandboxMode !== DEFAULT_SANDBOX_MODE ||
      settings.reasoningEffort !== parsed.reasoningEffort ||
      settings.experienceMode !== parsed.experienceMode ||
      settings.talkSurface !== parsed.talkSurface ||
      settings.talkTheme !== parsed.talkTheme ||
      settings.appearanceMode !== parsed.appearanceMode ||
      settings.talkShowIntroMessage !== parsed.talkShowIntroMessage ||
      settings.talkShowSuggestionPills !== parsed.talkShowSuggestionPills ||
      settings.talkShowHoldingWidget !== parsed.talkShowHoldingWidget ||
      settings.talkShowMarbleOutputFiles !== parsed.talkShowMarbleOutputFiles
    settings.lastSeenAppVersion =
      typeof parsed.lastSeenAppVersion === 'string' && parsed.lastSeenAppVersion.trim()
        ? parsed.lastSeenAppVersion.trim()
        : null
    settings.lastLaunchMode =
      parsed.lastLaunchMode === 'development' || parsed.lastLaunchMode === 'packaged'
        ? parsed.lastLaunchMode
        : null
    settings.marbleMemory = sanitizeMarbleMemory(parsed.marbleMemory)
    if (JSON.stringify(settings.marbleMemory) !== JSON.stringify(parsed.marbleMemory)) {
      shouldSaveSettings = true
    }
    if (settings.currentWorkspaceRoot) {
      shouldSaveSettings =
        ensureWorkspaceHistoryRoot(settings.currentWorkspaceRoot) || shouldSaveSettings
    }
    for (const workspaceRoot of [
      ...Object.keys(settings.workspaceDisplayNames),
      ...Object.keys(settings.marbleMemory.byWorkspace),
      ...Object.keys(settings.marbleMemory.talkTranscriptsByWorkspace),
    ]) {
      shouldSaveSettings =
        ensureWorkspaceHistoryRoot(workspaceRoot) || shouldSaveSettings
    }
    const savedProvider = parsed.aiConnection?.providerId
    settings.aiConnection = {
      providerId: ['marble', 'claude', 'openai'].includes(savedProvider) ? savedProvider : null,
      claudeModel: typeof parsed.aiConnection?.claudeModel === 'string' &&
        parsed.aiConnection.claudeModel.trim()
        ? parsed.aiConnection.claudeModel.trim()
        : DEFAULT_CLAUDE_PROXY_MODEL,
    }
  } catch (error) {
    settings.currentWorkspaceRoot = null
    settings.workspaceDisplayNames = {}
    settings.workspaceHistory = []
    settings.sandboxMode = DEFAULT_SANDBOX_MODE
    settings.reasoningEffort = DEFAULT_CODEX_REASONING_EFFORT
    settings.chatGptModelByAccount = {}
    settings.installedCuratedAppIds = getDefaultInstalledCuratedAppIds()
    settings.connectedApifyActors = []
    settings.customMcpDisplayMetadata = {}
    settings.managedPlaywrightMcpServers = {}
    settings.curatedAppDefaultsVersion = CURATED_APP_DEFAULTS_VERSION
    settings.lastSeenAppVersion = null
    settings.lastLaunchMode = null
    settings.experienceMode = DEFAULT_EXPERIENCE_MODE
    settings.talkSurface = DEFAULT_TALK_SURFACE
    settings.talkTheme = DEFAULT_TALK_THEME
    settings.appearanceMode = DEFAULT_APPEARANCE_MODE
    settings.talkShowIntroMessage = true
    settings.talkShowSuggestionPills = true
    settings.talkShowHoldingWidget = false
    settings.talkShowMarbleOutputFiles = true
    settings.marbleMemory = createEmptyMarbleMemory()
    settings.aiConnection = {
      providerId: null,
      claudeModel: DEFAULT_CLAUDE_PROXY_MODEL,
    }
    shouldSaveSettings = true
  }

  if (shouldSaveSettings) {
    await saveSettings()
  }
}

// Background icon downloads can finish during a foreground settings edit.
let settingsWrites = Promise.resolve()
function saveSettings() {
  const write = settingsWrites.then(() => writeLocalState(getSettingsPath(), settings))
  settingsWrites = write.catch(() => {})
  return write
}

async function seedDefaultCuratedApps() {
  if (settings.curatedAppDefaultsVersion >= CURATED_APP_DEFAULTS_VERSION) {
    return
  }

  settings.installedCuratedAppIds = mergeInstalledCuratedAppIds(
    settings.installedCuratedAppIds,
    getDefaultInstalledCuratedAppIds(),
  )
  settings.curatedAppDefaultsVersion = CURATED_APP_DEFAULTS_VERSION
  await saveSettings()
}

function sortSavedTasks(tasks) {
  return [...tasks].sort((left, right) => {
    const leftTime = Date.parse(left.updatedAt || left.createdAt || 0)
    const rightTime = Date.parse(right.updatedAt || right.createdAt || 0)
    return rightTime - leftTime
  })
}

function isScheduledTaskRunStatus(value) {
  return (
    value === 'queued' ||
    value === 'running' ||
    value === 'completed' ||
    value === 'failed'
  )
}

function normalizeAppIconName(value) {
  return value === 'image' || value === 'file-code' ? value : null
}

function normalizeScheduledTaskConnectors(connectors) {
  if (!Array.isArray(connectors)) {
    return []
  }

  return connectors
    .filter(
      (connector) =>
        connector &&
        typeof connector === 'object' &&
        typeof connector.id === 'string' &&
        typeof connector.name === 'string' &&
        typeof connector.iconUrl === 'string' &&
        typeof connector.color === 'string',
    )
    .map((connector) => ({
      id: normalizeNativeWebSearchGroupId(connector.id),
      name: connector.name,
      iconUrl: connector.iconUrl,
      iconName: normalizeAppIconName(connector.iconName) ?? undefined,
      color: connector.color,
    }))
}

function normalizeScheduledTaskSimpleView(simpleView) {
  if (!simpleView || typeof simpleView !== 'object') {
    return null
  }

  const summary =
    typeof simpleView.summary === 'string' ? simpleView.summary.trim().slice(0, 600) : ''
  const slots = Array.isArray(simpleView.slots)
    ? simpleView.slots
        .filter(
          (slot) =>
            slot &&
            typeof slot === 'object' &&
            typeof slot.id === 'string' &&
            typeof slot.label === 'string' &&
            typeof slot.text === 'string',
        )
        .map((slot) => ({
          id: slot.id.trim().slice(0, 80),
          label: slot.label.trim().slice(0, 120),
          text: slot.text.slice(0, 600),
        }))
        .filter((slot) => slot.id && slot.label && slot.text)
        .slice(0, 12)
    : []

  if (!summary && slots.length === 0) {
    return null
  }

  return { summary, slots }
}

function normalizeAgentStreamEvent(event) {
  if (!event || typeof event !== 'object' || typeof event.type !== 'string') {
    return null
  }

  const timestamp =
    typeof event.timestamp === 'string' ? event.timestamp : new Date().toISOString()

  switch (event.type) {
    case 'session.started':
      if (
        typeof event.prompt === 'string' &&
        typeof event.command === 'string' &&
        typeof event.projectPath === 'string'
      ) {
        return {
          type: event.type,
          prompt: event.prompt,
          command: event.command,
          projectPath: event.projectPath,
          mode: event.mode === 'resume' ? 'resume' : 'new',
          providerMode: 'openai',
          timestamp,
        }
      }
      return null

    case 'agent.output':
      if (typeof event.stream === 'string' && typeof event.raw === 'string') {
        return {
          type: event.type,
          stream: event.stream === 'stderr' ? 'stderr' : 'stdout',
          raw: event.raw,
          parsed: event.parsed,
          timestamp,
        }
      }
      return null

    case 'workspace.diff':
      if (typeof event.diff === 'string') {
        return {
          type: event.type,
          diff: event.diff,
          timestamp,
        }
      }
      return null

    case 'session.complete':
      if (typeof event.exitCode === 'number' && typeof event.success === 'boolean') {
        return {
          type: event.type,
          exitCode: event.exitCode,
          success: event.success,
          timestamp,
        }
      }
      return null

    case 'session.error':
      if (typeof event.message === 'string') {
        return {
          type: event.type,
          message: event.message,
          timestamp,
        }
      }
      return null

    default:
      return null
  }
}

function normalizeSavedTask(task) {
  if (!task || typeof task !== 'object' || typeof task.id !== 'string') {
    return null
  }

  if (
    typeof task.name !== 'string' ||
    typeof task.description !== 'string' ||
    typeof task.prompt !== 'string' ||
    typeof task.workspaceRoot !== 'string' ||
    typeof task.createdAt !== 'string' ||
    typeof task.updatedAt !== 'string'
  ) {
    return null
  }

  const simpleView = normalizeScheduledTaskSimpleView(task.simpleView)

  return {
    id: task.id,
    name: task.name,
    description: task.description,
    prompt: task.prompt,
    ...(task.source === 'talk-save-task' ? { source: 'talk-save-task' } : {}),
    ...(simpleView ? { simpleView } : {}),
    outputFolderName: buildTaskOutputFolderName({
      outputFolderName: task.outputFolderName,
      label: task.name,
      prompt: task.prompt,
      id: task.id,
    }),
    outputDirectoryRelativePath:
      normalizeTaskOutputDirectoryRelativePath(task.outputDirectoryRelativePath) ||
      buildTaskOutputDirectoryRelativePath({
        outputFolderName: task.outputFolderName,
        label: task.name,
        prompt: task.prompt,
        id: task.id,
      }),
    connectors: normalizeScheduledTaskConnectors(task.connectors),
    workspaceRoot: task.workspaceRoot,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    lastRunAt: typeof task.lastRunAt === 'string' ? task.lastRunAt : null,
    lastRunStatus: isScheduledTaskRunStatus(task.lastRunStatus) ? task.lastRunStatus : null,
  }
}

function normalizeSavedTaskRun(run) {
  if (!run || typeof run !== 'object' || typeof run.id !== 'string') {
    return null
  }

  if (
    typeof run.taskId !== 'string' ||
    typeof run.prompt !== 'string' ||
    typeof run.createdAt !== 'string' ||
    !isScheduledTaskRunStatus(run.status)
  ) {
    return null
  }

  const outputDirectoryRelativePath = normalizeTaskOutputDirectoryRelativePath(
    run.outputDirectoryRelativePath,
  )

  return {
    id: run.id,
    taskId: run.taskId,
    prompt: run.prompt,
    ...(outputDirectoryRelativePath ? { outputDirectoryRelativePath } : {}),
    promptEdits: Array.isArray(run.promptEdits)
      ? run.promptEdits
          .filter(
            (edit) =>
              edit &&
              typeof edit === 'object' &&
              typeof edit.id === 'string' &&
              typeof edit.label === 'string' &&
              typeof edit.originalText === 'string' &&
              typeof edit.value === 'string',
          )
          .map((edit) => ({
            id: edit.id,
            label: edit.label,
            originalText: edit.originalText,
            value: edit.value,
          }))
      : [],
    createdAt: run.createdAt,
    startedAt: typeof run.startedAt === 'string' ? run.startedAt : null,
    completedAt: typeof run.completedAt === 'string' ? run.completedAt : null,
    status: run.status,
    exitCode: typeof run.exitCode === 'number' ? run.exitCode : null,
    error: typeof run.error === 'string' ? run.error : null,
    events: Array.isArray(run.events)
      ? run.events
          .map((event) => normalizeAgentStreamEvent(event))
          .filter((event) => event !== null)
      : [],
  }
}

async function loadSavedTasksState() {
  try {
    const raw = await fsp.readFile(getSavedTasksPath(), 'utf8')
    const parsed = JSON.parse(raw)
    const tasks = Array.isArray(parsed.tasks)
      ? parsed.tasks
          .map((task) => normalizeSavedTask(task))
          .filter((task) => task !== null)
      : []

    const runsByTaskId = {}
    if (parsed.runsByTaskId && typeof parsed.runsByTaskId === 'object') {
      for (const [taskId, runs] of Object.entries(parsed.runsByTaskId)) {
        if (!Array.isArray(runs)) {
          continue
        }

        runsByTaskId[taskId] = runs
          .map((run) => normalizeSavedTaskRun(run))
          .filter((run) => run !== null)
          .slice(0, MAX_SCHEDULED_TASK_RUNS_PER_TASK)
      }
    }

    savedTasksState = {
      tasks: sortSavedTasks(tasks),
      runsByTaskId,
    }
  } catch {
    savedTasksState = {
      tasks: [],
      runsByTaskId: {},
    }
  }
}

async function saveSavedTasksState(state = savedTasksState) {
  await writeLocalState(getSavedTasksPath(), state)
}

async function writeLocalState(file, state) {
  const tempPath = `${file}.${randomUUID()}.tmp`
  await fsp.mkdir(path.dirname(file), { recursive: true })
  try {
    await fsp.writeFile(tempPath, JSON.stringify(state, null, 2), 'utf8')
    await fsp.rename(tempPath, file)
  } catch (error) {
    await fsp.rm(tempPath, { force: true }).catch(() => {})
    throw error
  }
}

async function deleteSavedTasksForWorkspace(workspaceRoot) {
  const normalizedRoot = path.resolve(workspaceRoot)
  const removedTaskIds = savedTasksState.tasks
    .filter((task) => path.resolve(task.workspaceRoot) === normalizedRoot)
    .map((task) => task.id)

  if (removedTaskIds.length === 0) {
    return
  }

  savedTasksState.tasks = savedTasksState.tasks.filter(
    (task) => path.resolve(task.workspaceRoot) !== normalizedRoot,
  )
  for (const taskId of removedTaskIds) {
    delete savedTasksState.runsByTaskId[taskId]
  }

  await saveSavedTasksState()
}

function getLatestSavedTaskRun(taskId) {
  return savedTasksState.runsByTaskId[taskId]?.[0] ?? null
}

function getSavedTaskSummary(task) {
  const runs = savedTasksState.runsByTaskId[task.id] ?? []
  const latestRun = runs[0] ?? null

  return {
    ...task,
    runCount: runs.length,
    latestRun: latestRun
      ? {
          id: latestRun.id,
          status: latestRun.status,
          createdAt: latestRun.createdAt,
          startedAt: latestRun.startedAt,
          completedAt: latestRun.completedAt,
          exitCode: latestRun.exitCode,
          error: latestRun.error,
        }
      : null,
  }
}

function listSavedTasks(workspaceRoot) {
  const tasks = savedTasksState.tasks.filter((task) =>
    workspaceRoot ? task.workspaceRoot === workspaceRoot : true,
  )
  return tasks.map((task) => getSavedTaskSummary(task))
}

function getSavedTaskWithRuns(taskId) {
  const task = savedTasksState.tasks.find((item) => item.id === taskId)
  if (!task) {
    throw new Error('Saved task not found.')
  }

  return {
    task: getSavedTaskSummary(task),
    runs: [...(savedTasksState.runsByTaskId[task.id] ?? [])],
  }
}

function sanitizeSavedTaskInput(payload, workspaceRootFallback) {
  const workspaceRoot =
    typeof payload?.workspaceRoot === 'string' && payload.workspaceRoot.trim()
      ? payload.workspaceRoot.trim()
      : workspaceRootFallback

  if (!workspaceRoot) {
    throw new Error('A workspace is required to save a task.')
  }

  const name = typeof payload?.name === 'string' ? payload.name.trim() : ''
  const description =
    typeof payload?.description === 'string' ? payload.description.trim() : ''
  const prompt = typeof payload?.prompt === 'string' ? payload.prompt.trim() : ''
  const source = payload?.source === 'talk-save-task' ? 'talk-save-task' : null
  const simpleView = normalizeScheduledTaskSimpleView(payload?.simpleView)

  if (!name) {
    throw new Error('Saved tasks require a name.')
  }

  if (!prompt) {
    throw new Error('Saved tasks require a prompt.')
  }

  const connectors = Array.isArray(payload?.connectors)
    ? payload.connectors
        .filter(
          (c) =>
            typeof c?.id === 'string' &&
            typeof c?.name === 'string' &&
            typeof c?.iconUrl === 'string' &&
            typeof c?.color === 'string',
        )
        .map((c) => ({
          id: c.id,
          name: c.name,
          iconUrl: c.iconUrl,
          iconName: normalizeAppIconName(c.iconName) ?? undefined,
          color: c.color,
        }))
    : []
  const outputFolderName = buildTaskOutputFolderName({
    outputFolderName: payload?.outputFolderName,
    label: name,
    prompt,
    id: payload?.id,
  })
  const outputDirectoryRelativePath =
    normalizeTaskOutputDirectoryRelativePath(payload?.outputDirectoryRelativePath) ||
    buildTaskOutputDirectoryRelativePath({
      outputFolderName,
    })

  return {
    name,
    description,
    prompt,
    ...(source ? { source } : {}),
    ...(simpleView ? { simpleView } : {}),
    outputFolderName,
    outputDirectoryRelativePath,
    connectors,
    workspaceRoot,
  }
}

async function createSavedTask(payload) {
  const now = new Date().toISOString()
  const task = {
    id: randomUUID(),
    ...sanitizeSavedTaskInput(payload, settings.currentWorkspaceRoot),
    createdAt: now,
    updatedAt: now,
    lastRunAt: null,
    lastRunStatus: null,
  }

  savedTasksState.tasks = sortSavedTasks([task, ...savedTasksState.tasks])
  savedTasksState.runsByTaskId[task.id] = []
  await saveSavedTasksState()

  return getSavedTaskSummary(task)
}

async function updateSavedTask(payload) {
  const taskId = typeof payload?.id === 'string' ? payload.id : ''
  const existingIndex = savedTasksState.tasks.findIndex((task) => task.id === taskId)
  if (existingIndex === -1) {
    throw new Error('Saved task not found.')
  }

  const existingTask = savedTasksState.tasks[existingIndex]
  const updatedTask = {
    ...existingTask,
    ...sanitizeSavedTaskInput(
      {
        ...payload,
        source: payload?.source ?? existingTask.source,
        simpleView: payload?.simpleView ?? existingTask.simpleView,
        outputFolderName: payload?.outputFolderName ?? existingTask.outputFolderName,
        outputDirectoryRelativePath:
          payload?.outputDirectoryRelativePath ?? existingTask.outputDirectoryRelativePath,
      },
      existingTask.workspaceRoot,
    ),
    updatedAt: new Date().toISOString(),
  }

  savedTasksState.tasks = sortSavedTasks(
    savedTasksState.tasks.map((task) =>
      task.id === taskId ? updatedTask : task,
    ),
  )
  await saveSavedTasksState()

  return getSavedTaskSummary(updatedTask)
}

async function deleteSavedTask(taskId) {
  const existing = savedTasksState.tasks.find((task) => task.id === taskId)
  if (!existing) {
    throw new Error('Saved task not found.')
  }

  savedTasksState.tasks = savedTasksState.tasks.filter((task) => task.id !== taskId)
  delete savedTasksState.runsByTaskId[taskId]
  await saveSavedTasksState()

  return { id: taskId }
}

function updateSavedTaskRun(taskId, runId, updater) {
  const runs = savedTasksState.runsByTaskId[taskId] ?? []
  savedTasksState.runsByTaskId[taskId] = runs.map((run) =>
    run.id === runId ? updater(run) : run,
  )
}

function appendSavedTaskRunEvent(taskId, runId, event) {
  updateSavedTaskRun(taskId, runId, (run) => ({
    ...run,
    events: [...run.events, event],
  }))
}

function sendToRenderer(channel, payload) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return
  }

  mainWindow.webContents.send(channel, payload)
}

function getAppUpdateStatus() {
  return { ...appUpdateStatus }
}

function normalizeAppUpdateVersionForDiagnostics(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function getRawUpdaterFeedUrl() {
  const updaterFeedUrl = getRawUpdaterFeedUrlFromAutoUpdater()
  if (updaterFeedUrl) {
    return updaterFeedUrl
  }

  return getRawUpdaterFeedUrlFromConfig()
}

function getRawUpdaterFeedUrlFromAutoUpdater() {
  try {
    if (typeof autoUpdater.getFeedURL !== 'function') {
      return null
    }

    const feedUrl = normalizeAppUpdateUrl(autoUpdater.getFeedURL())
    return feedUrl || null
  } catch {
    return null
  }
}

function getRawUpdaterFeedUrlFromConfig() {
  if (!app.isPackaged) {
    return null
  }

  try {
    const configPath = path.join(process.resourcesPath, 'app-update.yml')
    const feedUrl = parseAppUpdateConfigUrl(fs.readFileSync(configPath, 'utf8'))
    return feedUrl || null
  } catch {
    return null
  }
}

function sanitizeUpdateArtifactName(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return null
  }

  try {
    const url = new URL(value.trim())
    return path.basename(url.pathname) || url.pathname || url.origin
  } catch {
    return path.basename(value.trim().replaceAll('\\', '/')) || value.trim().slice(0, 160)
  }
}

function summarizeAppUpdateInfo(info) {
  if (!info || typeof info !== 'object') {
    return null
  }

  const files = Array.isArray(info.files) ? info.files : []
  return {
    version: normalizeAppUpdateVersionForDiagnostics(info.version) || null,
    releaseDate: typeof info.releaseDate === 'string' ? info.releaseDate : null,
    path: sanitizeUpdateArtifactName(info.path),
    fileCount: files.length,
    fileNames: files
      .map((file) => sanitizeUpdateArtifactName(file?.url || file?.path))
      .filter(Boolean)
      .slice(0, 5),
  }
}

function summarizeDownloadPromiseResult(result) {
  if (Array.isArray(result)) {
    return {
      type: 'array',
      count: result.length,
      fileNames: result
        .map((entry) => sanitizeUpdateArtifactName(entry))
        .filter(Boolean)
        .slice(0, 5),
    }
  }

  if (result && typeof result === 'object') {
    return {
      type: 'object',
      updateInfo: summarizeAppUpdateInfo(result),
    }
  }

  return {
    type: typeof result,
  }
}

function buildAppUpdateDiagnosticContext(data = {}) {
  return {
    appVersion: app.getVersion(),
    releaseChannel: getReleaseChannel(),
    appName: app.getName(),
    appBundle: getAppBundleName(),
    feedUrl: getUpdaterFeedUrl(),
    updateStatus: appUpdateStatus.status,
    statusVersion: appUpdateStatus.version,
    statusDownloadedAt: appUpdateStatus.downloadedAt,
    statusHasError: Boolean(appUpdateStatus.error),
    packaged: app.isPackaged,
    platform: process.platform,
    arch: process.arch,
    isOnline: electronNet.isOnline(),
    checkInFlight: appUpdateCheckInFlight,
    downloadInProgress: appUpdateDownloadInProgress,
    autoDownload: autoUpdater.autoDownload,
    autoInstallOnAppQuit: autoUpdater.autoInstallOnAppQuit,
    allowDowngrade: autoUpdater.allowDowngrade,
    execPath: process.execPath,
    appPath: app.getAppPath(),
    userDataPath: app.getPath('userData'),
    resourcesPath: process.resourcesPath,
    ...data,
  }
}

function logUpdaterDiagnostic(message, data = {}) {
  console.info(`[updater] ${message}`, buildAppUpdateDiagnosticContext(data))
}

function observeAppUpdateDownloadPromise(downloadPromise) {
  if (!downloadPromise || typeof downloadPromise.catch !== 'function') {
    return
  }

  logUpdaterDiagnostic('download-promise-observed')
  void downloadPromise.then((result) => {
    logUpdaterDiagnostic('download-promise-resolved', {
      result: summarizeDownloadPromiseResult(result),
    })
  }).catch((error) => {
    const message = error instanceof Error ? error.message : String(error)
    logUpdaterDiagnostic('download-promise-rejected', { error: message })

    if (appUpdateStatus.status !== 'downloaded' && appUpdateDownloadInProgress) {
      appUpdateDownloadInProgress = false
      publishAppUpdateStatus({
        status: 'error',
        version: null,
        downloadedAt: null,
        error: message,
      })
    }
  })
}

function getUpdaterFeedUrl() {
  const feedUrl = getRawUpdaterFeedUrl()
  return feedUrl ? sanitizeUpdaterFeedUrl(feedUrl) : null
}

function sanitizeUpdaterFeedUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return null
  }

  try {
    const url = new URL(value.trim())
    return `${url.origin}${url.pathname}`
  } catch {
    return value.trim().slice(0, 300)
  }
}

function getAppBundleName() {
  return (
    getBundleNameFromPath(process.execPath) ||
    getBundleNameFromPath(app.getAppPath()) ||
    path.basename(app.getAppPath())
  )
}

function getBundleNameFromPath(value) {
  if (typeof value !== 'string') {
    return ''
  }

  const normalizedPath = value.replaceAll('\\', '/')
  const match = normalizedPath.match(/(^|\/)([^/]+\.app)(?:\/|$)/)
  return match?.[2] || ''
}

function publishAppUpdateStatus(nextStatus) {
  const previousStatus = appUpdateStatus
  appUpdateStatus = {
    status: nextStatus.status,
    version: nextStatus.version ?? null,
    downloadedAt: nextStatus.downloadedAt ?? null,
    error: nextStatus.error ?? null,
  }
  logUpdaterDiagnostic('status-published', {
    previousStatus: previousStatus.status,
    previousVersion: previousStatus.version,
    previousDownloadedAt: previousStatus.downloadedAt,
    previousHasError: Boolean(previousStatus.error),
    nextStatus: appUpdateStatus.status,
    nextVersion: appUpdateStatus.version,
    nextDownloadedAt: appUpdateStatus.downloadedAt,
    nextHasError: Boolean(appUpdateStatus.error),
    nextError: appUpdateStatus.error,
  })
  sendToRenderer('app:update-status', getAppUpdateStatus())
  maybeRunAppUpdateE2EAutoInstall()
}

function maybeRunAppUpdateE2EAutoInstall() {
  if (appUpdateE2EAutoInstallTriggered) {
    return
  }

  if (!isPackagedUpdaterE2EHarnessEnabled()) {
    return
  }

  const targetVersion =
    typeof process.env.MARBLEOS_E2E_AUTO_INSTALL_UPDATE_VERSION === 'string'
      ? process.env.MARBLEOS_E2E_AUTO_INSTALL_UPDATE_VERSION.trim()
      : ''
  if (
    !targetVersion ||
    appUpdateStatus.status !== 'downloaded' ||
    appUpdateStatus.version !== targetVersion
  ) {
    return
  }

  appUpdateE2EAutoInstallTriggered = true
  console.info('[updater-e2e] auto-installing downloaded update.', {
    targetVersion,
  })
  setTimeout(() => {
    void installAppUpdate().catch((error) => {
      console.warn('[updater-e2e] auto-install failed.', {
        message: error instanceof Error ? error.message : String(error),
      })
    })
  }, 250)
}

function createAppUpdaterLogger() {
  return {
    debug: (...args) => console.debug('[updater]', ...args),
    info: (...args) => console.info('[updater]', ...args),
    warn: (...args) => console.warn('[updater]', ...args),
    error: (...args) => console.warn('[updater]', ...args),
  }
}

function resetAppUpdateStatusForSkippedNetworkCheck() {
  if (appUpdateStatus.status === 'downloaded') {
    return
  }

  publishAppUpdateStatus({
    status: 'idle',
    version: null,
    downloadedAt: null,
    error: null,
  })
}

function isSameAsRunningAppUpdateVersion(version) {
  const runningVersion = normalizeAppUpdateVersion(app.getVersion())
  const reportedVersion = normalizeAppUpdateVersion(version)
  return Boolean(reportedVersion && runningVersion && reportedVersion === runningVersion)
}

function getIgnoredAppUpdateVersionReason(reportedVersion) {
  if (!reportedVersion) {
    return 'missing-version'
  }

  if (isSameAsRunningAppUpdateVersion(reportedVersion)) {
    return 'already-running-version'
  }

  const comparison = compareAppUpdateVersions(reportedVersion, app.getVersion())
  if (comparison !== null && comparison < 0 && !APP_UPDATE_ALLOW_DOWNGRADE) {
    return 'older-than-running-version'
  }

  return 'not-newer-than-running-version'
}

async function clearDownloadedAppUpdateCache(reason, data = {}) {
  let downloadedUpdateHelper = autoUpdater.downloadedUpdateHelper
  if (
    (!downloadedUpdateHelper || typeof downloadedUpdateHelper.clear !== 'function') &&
    typeof autoUpdater.getOrCreateDownloadHelper === 'function'
  ) {
    try {
      downloadedUpdateHelper = await autoUpdater.getOrCreateDownloadHelper()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      logUpdaterDiagnostic('downloaded-cache-helper-create-failed', {
        reason,
        error: message,
        ...data,
      })
    }
  }

  if (!downloadedUpdateHelper || typeof downloadedUpdateHelper.clear !== 'function') {
    logUpdaterDiagnostic('downloaded-cache-clear-skipped', {
      reason,
      detail: 'download-helper-unavailable',
      ...data,
    })
    return
  }

  try {
    await downloadedUpdateHelper.clear()
    logUpdaterDiagnostic('downloaded-cache-cleared', {
      reason,
      ...data,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logUpdaterDiagnostic('downloaded-cache-clear-failed', {
      reason,
      error: message,
      ...data,
    })
    console.warn('[updater] unable to clear downloaded update cache.', {
      reason,
      message,
    })
  }
}

async function reconcileDownloadedAppUpdateWithFeed(downloadedStatus) {
  const downloadedVersion = normalizeAppUpdateVersion(downloadedStatus.version)
  if (!downloadedVersion) {
    await clearDownloadedAppUpdateCache('downloaded-status-missing-version')
    publishAppUpdateStatus({
      status: 'idle',
      version: null,
      downloadedAt: null,
      error: null,
    })
    return { type: 'handled' }
  }

  const feedVersion = await readLatestAppUpdateFeedVersion()
  const targetVersion = resolveActionableAppUpdateVersion(
    { version: feedVersion },
    app.getVersion(),
    { allowDowngrade: APP_UPDATE_ALLOW_DOWNGRADE },
  )

  if (feedVersion === normalizeAppUpdateVersion(app.getVersion())) {
    logUpdaterDiagnostic('downloaded-cache-clearing-current-feed', {
      downloadedVersion,
      feedVersion,
    })
    await clearDownloadedAppUpdateCache('feed-version-is-running-version', {
      downloadedVersion,
      feedVersion,
    })
    publishAppUpdateStatus({
      status: 'idle',
      version: null,
      downloadedAt: null,
      error: null,
    })
    return { type: 'handled' }
  }

  if (!targetVersion) {
    const downloadedComparison = compareAppUpdateVersions(
      downloadedVersion,
      app.getVersion(),
    )
    if (
      downloadedComparison !== null &&
      downloadedComparison <= 0 &&
      !APP_UPDATE_ALLOW_DOWNGRADE
    ) {
      logUpdaterDiagnostic('downloaded-cache-clearing-non-upgrade', {
        downloadedVersion,
        feedVersion,
      })
      await clearDownloadedAppUpdateCache('downloaded-version-is-not-newer', {
        downloadedVersion,
        feedVersion,
      })
      publishAppUpdateStatus({
        status: 'idle',
        version: null,
        downloadedAt: null,
        error: null,
      })
      return { type: 'handled' }
    }

    logUpdaterDiagnostic('downloaded-cache-kept-after-non-upgrade-feed', {
      downloadedVersion,
      feedVersion,
    })
    publishAppUpdateStatus({
      status: 'downloaded',
      version: downloadedStatus.version,
      downloadedAt: downloadedStatus.downloadedAt,
      error: null,
    })
    return { type: 'handled' }
  }

  const action = resolveDownloadedAppUpdateCacheAction({
    downloadedVersion,
    targetVersion,
  })

  if (action.type === 'keep') {
    logUpdaterDiagnostic('downloaded-cache-current', {
      downloadedVersion,
      feedVersion,
      targetVersion,
    })
    publishAppUpdateStatus({
      status: 'downloaded',
      version: downloadedStatus.version,
      downloadedAt: downloadedStatus.downloadedAt,
      error: null,
    })
    return { type: 'handled' }
  }

  if (action.type === 'refresh') {
    logUpdaterDiagnostic('downloaded-cache-refreshing-stale-target', {
      downloadedVersion,
      feedVersion,
      targetVersion,
    })
    await clearDownloadedAppUpdateCache('feed-target-changed', {
      downloadedVersion,
      feedVersion,
      targetVersion,
    })
    return { type: 'refresh' }
  }

  return { type: 'handled' }
}

async function clearDownloadedAppUpdateCacheForNonUpgradeCheck(updateInfo) {
  const reportedVersion = normalizeAppUpdateVersion(updateInfo?.version)
  if (!reportedVersion) {
    return
  }

  const targetVersion = resolveActionableAppUpdateVersion(
    updateInfo,
    app.getVersion(),
    { allowDowngrade: APP_UPDATE_ALLOW_DOWNGRADE },
  )
  if (targetVersion) {
    return
  }

  const comparison = compareAppUpdateVersions(reportedVersion, app.getVersion())
  if (comparison === null || comparison > 0 || APP_UPDATE_ALLOW_DOWNGRADE) {
    return
  }

  logUpdaterDiagnostic('downloaded-cache-clearing-after-non-upgrade-check', {
    reportedVersion,
  })
  await clearDownloadedAppUpdateCache('server-version-is-not-newer', {
    reportedVersion,
  })
}

async function checkForAppUpdate() {
  const skipReasons = []
  if (!app.isPackaged) {
    skipReasons.push('not-packaged')
  }
  if (appUpdateCheckInFlight) {
    skipReasons.push('check-in-flight')
  }
  if (appUpdateDownloadInProgress) {
    skipReasons.push('download-in-progress')
  }

  if (
    skipReasons.length > 0
  ) {
    logUpdaterDiagnostic('check-skipped', { skipReasons })
    return getAppUpdateStatus()
  }

  if (!electronNet.isOnline()) {
    logUpdaterDiagnostic('check-skipped-offline')
    resetAppUpdateStatusForSkippedNetworkCheck()
    return getAppUpdateStatus()
  }

  appUpdateCheckInFlight = true
  const downloadedStatusBeforeCheck =
    appUpdateStatus.status === 'downloaded'
      ? { ...appUpdateStatus }
      : null
  let downloadedStatusToRestore = downloadedStatusBeforeCheck
  logUpdaterDiagnostic('check-started', {
    downloadedVersion: downloadedStatusBeforeCheck?.version ?? null,
  })

  try {
    if (downloadedStatusBeforeCheck) {
      publishAppUpdateStatus({
        status: 'checking',
        version: downloadedStatusBeforeCheck.version,
        downloadedAt: downloadedStatusBeforeCheck.downloadedAt,
        error: null,
      })
      const reconciliation = await reconcileDownloadedAppUpdateWithFeed(
        downloadedStatusBeforeCheck,
      )
      if (reconciliation.type !== 'refresh') {
        return getAppUpdateStatus()
      }
      downloadedStatusToRestore = null
    }

    publishAppUpdateStatus({
      status: 'checking',
      version: null,
      downloadedAt: null,
      error: null,
    })

    const updateCheckResult = await autoUpdater.checkForUpdates()
    observeAppUpdateDownloadPromise(updateCheckResult?.downloadPromise)
    await clearDownloadedAppUpdateCacheForNonUpgradeCheck(updateCheckResult?.updateInfo)
    logUpdaterDiagnostic('check-finished', {
      updateInfo: summarizeAppUpdateInfo(updateCheckResult?.updateInfo),
      hasDownloadPromise: Boolean(updateCheckResult?.downloadPromise),
    })
    if (appUpdateStatus.status === 'checking' && !appUpdateDownloadInProgress) {
      publishAppUpdateStatus({
        status: 'idle',
        version: null,
        downloadedAt: null,
        error: null,
      })
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    appUpdateDownloadInProgress = false
    console.warn('[updater] check failed; continuing without auto-update.', {
      message,
    })
    logUpdaterDiagnostic('check-failed', { error: message })

    if (downloadedStatusToRestore) {
      publishAppUpdateStatus({
        status: 'downloaded',
        version: downloadedStatusToRestore.version,
        downloadedAt: downloadedStatusToRestore.downloadedAt,
        error: null,
      })
    } else if (appUpdateStatus.status !== 'downloaded') {
      publishAppUpdateStatus({
        status: 'error',
        version: null,
        downloadedAt: null,
        error: message,
      })
    }
  } finally {
    appUpdateCheckInFlight = false
  }

  return getAppUpdateStatus()
}

function getAppUpdateFeedUrl() {
  const feedUrl = getRawUpdaterFeedUrl()
  if (!feedUrl) {
    throw new Error('App updater feed URL is unavailable.')
  }

  const feedFileName = getAppUpdateFeedFileName(process.platform, process.arch)
  if (!feedFileName) {
    throw new Error(`App updater feed is not supported on ${process.platform}.`)
  }

  const baseUrl = feedUrl.endsWith('/') ? feedUrl : `${feedUrl}/`
  return new URL(feedFileName, baseUrl).toString()
}

async function readLatestAppUpdateFeedVersion() {
  const feedUrl = getAppUpdateFeedUrl()
  const response = await fetch(feedUrl, { cache: 'no-store' })
  if (!response.ok) {
    throw new Error(`App updater feed request failed with HTTP ${response.status}.`)
  }

  const version = parseAppUpdateFeedVersion(await response.text())
  if (!version) {
    throw new Error('App updater feed did not include a version.')
  }

  return version
}

async function installAppUpdate() {
  if (!app.isPackaged || appUpdateStatus.status !== 'downloaded') {
    logUpdaterDiagnostic('install-ignored', {
      reason: !app.isPackaged ? 'not-packaged' : 'status-not-downloaded',
      targetVersion: appUpdateStatus.version,
    })
    return { installing: false }
  }

  if (appUpdateCheckInFlight || appUpdateDownloadInProgress) {
    logUpdaterDiagnostic('install-skipped-updater-busy', {
      targetVersion: normalizeAppUpdateVersion(appUpdateStatus.version) || null,
      checkInFlight: appUpdateCheckInFlight,
      downloadInProgress: appUpdateDownloadInProgress,
    })
    logUpdaterDiagnostic('install-ignored', {
      reason: 'updater-busy',
      targetVersion: appUpdateStatus.version,
      checkInFlight: appUpdateCheckInFlight,
      downloadInProgress: appUpdateDownloadInProgress,
    })
    return { installing: false }
  }

  const targetVersion = normalizeAppUpdateVersion(appUpdateStatus.version) || null
  logUpdaterDiagnostic('install-requested', { targetVersion })
  setTimeout(() => {
    logUpdaterDiagnostic('quit-and-install', { targetVersion })
    autoUpdater.quitAndInstall(false, true)
  }, 50)

  return { installing: true }
}

function startAppUpdateChecks() {
  if (!app.isPackaged || appUpdateCheckTimer) {
    logUpdaterDiagnostic('checks-not-started', {
      skipReasons: [
        ...(!app.isPackaged ? ['not-packaged'] : []),
        ...(appUpdateCheckTimer ? ['timer-already-running'] : []),
      ],
    })
    return
  }

  autoUpdater.logger = createAppUpdaterLogger()
  if (process.platform === 'darwin') {
    autoUpdater.channel = getMacUpdateChannel(process.arch)
  }
  autoUpdater.allowDowngrade = APP_UPDATE_ALLOW_DOWNGRADE
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = false
  const appUpdateCheckIntervalMs = readAppUpdateCheckIntervalMs()
  logUpdaterDiagnostic('checks-started', {
    checkIntervalMs: appUpdateCheckIntervalMs,
    allowDowngrade: APP_UPDATE_ALLOW_DOWNGRADE,
  })

  autoUpdater.on('update-available', (info) => {
    const reportedVersion = normalizeAppUpdateVersion(info?.version) || null
    const targetVersion = resolveActionableAppUpdateVersion(
      info,
      app.getVersion(),
      { allowDowngrade: APP_UPDATE_ALLOW_DOWNGRADE },
    )
    const sameAsRunningVersion = isSameAsRunningAppUpdateVersion(reportedVersion)
    if (!targetVersion) {
      appUpdateDownloadInProgress = false
      const reason = getIgnoredAppUpdateVersionReason(reportedVersion)
      logUpdaterDiagnostic('event:update-available-ignored', {
        targetVersion: reportedVersion,
        sameAsRunningVersion,
        reason,
        updateInfo: summarizeAppUpdateInfo(info),
      })
      if (appUpdateStatus.status === 'checking') {
        publishAppUpdateStatus({
          status: 'idle',
          version: null,
          downloadedAt: null,
          error: null,
        })
      }
      return
    }

    appUpdateDownloadInProgress = true
    logUpdaterDiagnostic('event:update-available', {
      targetVersion,
      reportedVersion,
      sameAsRunningVersion,
      updateInfo: summarizeAppUpdateInfo(info),
    })
    publishAppUpdateStatus({
      status: 'checking',
      version: targetVersion,
      downloadedAt: null,
      error: null,
    })
  })

  autoUpdater.on('update-downloaded', async (info) => {
    const reportedVersion = normalizeAppUpdateVersion(info?.version) || null
    const targetVersion = resolveActionableAppUpdateVersion(
      info,
      app.getVersion(),
      { allowDowngrade: APP_UPDATE_ALLOW_DOWNGRADE },
    )
    const sameAsRunningVersion = isSameAsRunningAppUpdateVersion(reportedVersion)
    appUpdateDownloadInProgress = false
    if (!targetVersion) {
      const reason = getIgnoredAppUpdateVersionReason(reportedVersion)
      logUpdaterDiagnostic('event:update-downloaded-ignored', {
        targetVersion: reportedVersion,
        sameAsRunningVersion,
        reason,
        updateInfo: summarizeAppUpdateInfo(info),
      })
      if (reportedVersion) {
        await clearDownloadedAppUpdateCache('downloaded-version-is-not-newer', {
          downloadedVersion: reportedVersion,
          reason,
        })
      }
      publishAppUpdateStatus({
        status: 'idle',
        version: null,
        downloadedAt: null,
        error: null,
      })
      return
    }

    logUpdaterDiagnostic('event:update-downloaded', {
      targetVersion,
      reportedVersion,
      sameAsRunningVersion,
      updateInfo: summarizeAppUpdateInfo(info),
    })
    publishAppUpdateStatus({
      status: 'downloaded',
      version: targetVersion,
      downloadedAt: new Date().toISOString(),
      error: null,
    })
  })

  autoUpdater.on('update-not-available', () => {
    appUpdateDownloadInProgress = false
    logUpdaterDiagnostic('event:update-not-available')
    if (appUpdateStatus.status === 'checking') {
      publishAppUpdateStatus({
        status: 'idle',
        version: null,
        downloadedAt: null,
        error: null,
      })
    }
  })

  autoUpdater.on('error', (error) => {
    const message = error instanceof Error ? error.message : String(error)
    appUpdateDownloadInProgress = false
    console.warn('[updater] updater error.', { message })
    logUpdaterDiagnostic('event:error', { error: message })

    if (appUpdateStatus.status !== 'downloaded') {
      publishAppUpdateStatus({
        status: 'error',
        version: null,
        downloadedAt: null,
        error: message,
      })
    }
  })

  void checkForAppUpdate()
  appUpdateCheckTimer = setInterval(() => {
    void checkForAppUpdate()
  }, appUpdateCheckIntervalMs)
}

function consumeAgentOpenDialogResponse() {
  if (!agentOpenDialogResponse) {
    return null
  }

  const response = agentOpenDialogResponse
  agentOpenDialogResponse = null
  return {
    canceled: response.canceled,
    filePaths: [...response.filePaths],
  }
}

async function showOpenDialogWithAgentOverrides(browserWindow, options) {
  if (AGENT_MODE) {
    const nextResponse = consumeAgentOpenDialogResponse()
    if (nextResponse) {
      return nextResponse
    }
  }

  return dialog.showOpenDialog(browserWindow, options)
}

function isPermissionDeniedFilesystemError(error) {
  if (!error || typeof error !== 'object') {
    return false
  }

  return error.code === 'EPERM' || error.code === 'EACCES'
}

function createWorkspacePermissionError(workspaceRoot) {
  return new Error(
    `MarbleOS does not have permission to read "${workspaceRoot}". Choose the folder again and allow access in the macOS prompt, or pick a different workspace.`,
  )
}

async function assertWorkspaceRootReadable(workspaceRoot) {
  try {
    await fsp.readdir(workspaceRoot)
  } catch (error) {
    if (isPermissionDeniedFilesystemError(error)) {
      throw createWorkspacePermissionError(workspaceRoot)
    }

    throw error
  }
}

async function listWorkspaceEntries(workspaceRoot) {
  const entries = []

  async function walk(currentDirectory, relativePrefix = '') {
    let directoryEntries = []
    try {
      directoryEntries = await fsp.readdir(currentDirectory, {
        withFileTypes: true,
      })
    } catch (error) {
      if (isPermissionDeniedFilesystemError(error)) {
        if (currentDirectory === workspaceRoot) {
          throw createWorkspacePermissionError(workspaceRoot)
        }

        console.warn('[workspace] skipping inaccessible directory.', {
          workspaceRoot,
          currentDirectory,
          message: error instanceof Error ? error.message : String(error),
        })
        return
      }

      throw error
    }

    directoryEntries.sort((left, right) => {
      if (left.isDirectory() && !right.isDirectory()) {
        return -1
      }

      if (!left.isDirectory() && right.isDirectory()) {
        return 1
      }

      return left.name.localeCompare(right.name)
    })

    for (const entry of directoryEntries) {
      if (isIgnoredName(entry.name, entry.isDirectory())) {
        continue
      }

      const absolutePath = path.join(currentDirectory, entry.name)
      const relativePath = relativePrefix
        ? `${relativePrefix}/${entry.name}`
        : entry.name
      if (isArtifactRevisionPath(relativePath)) {
        continue
      }

      let stats = null
      try {
        stats = await fsp.stat(absolutePath)
      } catch (error) {
        if (isPermissionDeniedFilesystemError(error)) {
          console.warn('[workspace] skipping inaccessible path.', {
            workspaceRoot,
            absolutePath,
            message: error instanceof Error ? error.message : String(error),
          })
          continue
        }

        throw error
      }

      if (entry.isDirectory()) {
        entries.push({
          name: entry.name,
          relativePath,
          absolutePath,
          type: 'directory',
          size: 0,
          modifiedAt: stats.mtime.toISOString(),
        })
        await walk(absolutePath, relativePath)
        continue
      }

      if (!entry.isFile()) {
        continue
      }

      entries.push({
        name: entry.name,
        relativePath,
        absolutePath,
        type: 'file',
        size: stats.size,
        modifiedAt: stats.mtime.toISOString(),
      })
    }
  }

  await walk(workspaceRoot)
  return entries
}

async function getWorkspaceSnapshot() {
  if (!settings.currentWorkspaceRoot) {
    return null
  }

  const files = await listWorkspaceEntries(settings.currentWorkspaceRoot)
  return {
    root: settings.currentWorkspaceRoot,
    files,
  }
}

async function getWorkspaceArtifactRevisionState(relativePath) {
  const workspaceRoot = getEffectiveWorkspaceRoot()
  return readArtifactRevisionState({
    workspaceRoot,
    artifactPath: relativePath,
  })
}

async function switchWorkspaceArtifactRevision(relativePath, direction) {
  const workspaceRoot = getEffectiveWorkspaceRoot()
  return switchArtifactRevision({
    workspaceRoot,
    artifactPath: relativePath,
    direction,
  })
}

async function deleteArtifactRevisionsUnderDirectory(relativePath) {
  const workspaceRoot = getEffectiveWorkspaceRoot()
  return removeArtifactRevisionStatesUnderDirectory({
    workspaceRoot,
    directoryPath: relativePath,
  })
}

function looksBinary(buffer) {
  const sample = buffer.subarray(0, 512)
  for (const byte of sample) {
    if (byte === 0) {
      return true
    }
  }
  return false
}

function isSafeExternalUrl(rawValue) {
  if (typeof rawValue !== 'string') {
    return false
  }

  try {
    const parsed = new URL(rawValue)
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)
  } catch {
    return false
  }
}

function shouldReadAsBase64(filePath) {
  const extension = getExtension(filePath)
  return (
    extension === 'xlsx' ||
    extension === 'xls' ||
    extension === 'pdf' ||
    ['avif', 'bmp', 'gif', 'ico', 'jpeg', 'jpg', 'png', 'tif', 'tiff', 'webp'].includes(extension)
  )
}

function shouldPreviewOfficeAsPdf(filePath) {
  return OFFICE_PDF_PREVIEW_EXTENSIONS.has(getExtension(filePath))
}

function decodeWorkspaceAssetPath(rawUrl) {
  return decodeWorkspaceAssetUrl(rawUrl)
}

function registerWorkspaceAssetProtocol() {
  protocol.handle(WORKSPACE_ASSET_PROTOCOL, async (request) => {
    if (!settings.currentWorkspaceRoot) {
      return new Response('Workspace not open.', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
        },
      })
    }

    const relativePath = decodeWorkspaceAssetPath(request.url)
    if (!relativePath) {
      return new Response('File not found.', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
        },
      })
    }

    try {
      const absolutePath = ensureInsideWorkspace(
        settings.currentWorkspaceRoot,
        relativePath,
      )
      const buffer = await fsp.readFile(absolutePath)

      return new Response(buffer, {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
          'Content-Type': inferMimeType(relativePath) ?? 'application/octet-stream',
        },
      })
    } catch {
      return new Response('File not found.', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
        },
      })
    }
  })
}

async function readWorkspaceFile(relativePath) {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  const absolutePath = ensureInsideWorkspace(
    settings.currentWorkspaceRoot,
    relativePath,
  )
  const mimeType = inferMimeType(relativePath)

  if (shouldPreviewOfficeAsPdf(relativePath)) {
    const stats = await fsp.stat(absolutePath)
    const conversion = await convertOfficeDocumentToPdfBuffer(
      absolutePath,
      {
        name: path.basename(relativePath),
        relativePath,
        size: stats.size,
        modifiedAt: stats.mtime.toISOString(),
      },
      {
        officePdfCacheDirectory: getOfficePdfCacheDirectoryPath(),
      },
    )

    return {
      relativePath,
      absolutePath,
      size: stats.size,
      isBinary: true,
      encoding: 'base64',
      mimeType: 'application/pdf',
      sourceMimeType: mimeType,
      previewSource: 'office-pdf',
      content: conversion.buffer.toString('base64'),
      truncated: false,
    }
  }

  const buffer = await fsp.readFile(absolutePath)
  const encodedAsBase64 = shouldReadAsBase64(relativePath)
  const isBinary = encodedAsBase64 || looksBinary(buffer)
  const content = encodedAsBase64
    ? buffer.toString('base64')
    : isBinary
      ? ''
      : buffer.toString('utf8')
  const truncated = !encodedAsBase64 && !isBinary && content.length > PREVIEW_CHAR_LIMIT

  return {
    relativePath,
    absolutePath,
    size: buffer.byteLength,
    isBinary,
    encoding: encodedAsBase64 ? 'base64' : 'utf-8',
    mimeType,
    content: truncated ? content.slice(0, PREVIEW_CHAR_LIMIT) : content,
    truncated,
  }
}

async function readWorkspaceFileIfPresent(relativePath) {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  const absolutePath = ensureInsideWorkspace(
    settings.currentWorkspaceRoot,
    relativePath,
  )

  try {
    return await readWorkspaceFile(relativePath)
  } catch (error) {
    if (isMissingFileErrorForPath(error, absolutePath)) {
      return null
    }

    throw error
  }
}

async function getUniqueWorkspaceFilePath(directoryPath, baseName, extension) {
  let index = 0

  while (true) {
    const fileName =
      index === 0 ? `${baseName}${extension}` : `${baseName}-${index + 1}${extension}`
    const absolutePath = path.join(directoryPath, fileName)

    try {
      await fsp.access(absolutePath)
      index += 1
    } catch {
      return absolutePath
    }
  }
}

async function createWorkspaceMarkdownFile(targetDirectory = '') {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  const normalizedTargetDirectory =
    typeof targetDirectory === 'string' ? targetDirectory : ''
  const directoryPath = ensureInsideWorkspace(
    settings.currentWorkspaceRoot,
    normalizedTargetDirectory,
  )
  const directoryStats = await fsp.stat(directoryPath)

  if (!directoryStats.isDirectory()) {
    throw new Error('Choose a folder before creating a text file.')
  }

  const absolutePath = await getUniqueWorkspaceFilePath(
    directoryPath,
    'untitled',
    '.md',
  )
  await fsp.writeFile(absolutePath, '', 'utf8')

  const relativePath = path
    .relative(settings.currentWorkspaceRoot, absolutePath)
    .split(path.sep)
    .join('/')

  return readWorkspaceFile(relativePath)
}

async function writeWorkspaceTextFile(relativePath, content) {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  const normalizedRelativePath =
    typeof relativePath === 'string' ? relativePath : ''
  if (!normalizedRelativePath) {
    throw new Error('File path is required.')
  }

  const absolutePath = ensureInsideWorkspace(
    settings.currentWorkspaceRoot,
    normalizedRelativePath,
  )
  const stats = await fsp.stat(absolutePath)
  if (!stats.isFile()) {
    throw new Error('Choose a file before saving text.')
  }

  await fsp.writeFile(absolutePath, String(content ?? ''), 'utf8')
  return readWorkspaceFile(normalizedRelativePath)
}

async function readWorkspaceFileContextPreview(relativePath) {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  const absolutePath = ensureInsideWorkspace(
    settings.currentWorkspaceRoot,
    relativePath,
  )
  const mimeType = inferMimeType(relativePath)
  const isPdf = getExtension(relativePath) === 'pdf' || mimeType === 'application/pdf'

  if (!isPdf) {
    const file = await readWorkspaceFile(relativePath)
    return {
      relativePath,
      mimeType: file.mimeType,
      contentPreview: file.content,
      truncated: file.truncated,
    }
  }

  const contentPreview = await readPdfText(absolutePath, {
    maxChars: PDF_WORKFLOW_CONTEXT_CHAR_LIMIT,
    appendTruncationNotice: false,
    asciiOnly: true,
  })
  return {
    relativePath,
    mimeType: mimeType || 'application/pdf',
    contentPreview,
    truncated: contentPreview.length >= PDF_WORKFLOW_CONTEXT_CHAR_LIMIT,
  }
}

async function ensureUniqueImportPath(workspaceRoot, fileName) {
  const extension = path.extname(fileName)
  const baseName = path.basename(fileName, extension)
  let candidate = fileName
  let index = 1

  while (true) {
    const fullPath = path.join(workspaceRoot, candidate)
    try {
      await fsp.access(fullPath)
      candidate = `${baseName}-${index}${extension}`
      index += 1
    } catch {
      return candidate
    }
  }
}

const MAX_IMPORTED_DIRECTORY_BYTES = WORKSPACE_IMPORT_DIRECTORY_SIZE_LIMIT_BYTES

async function assertDirectoryImportWithinSizeLimit(sourcePath) {
  let totalBytes = 0
  const directories = [sourcePath]

  while (directories.length > 0) {
    const currentDirectory = directories.pop()
    const entries = await fsp.readdir(currentDirectory, { withFileTypes: true })

    for (const entry of entries) {
      const entryPath = path.join(currentDirectory, entry.name)
      const stats = await fsp.lstat(entryPath)

      if (entry.isDirectory()) {
        directories.push(entryPath)
      } else {
        totalBytes += stats.size
      }

      if (totalBytes > MAX_IMPORTED_DIRECTORY_BYTES) {
        throw new Error(
          `Folder "${path.basename(sourcePath)}" is too large to import (${formatByteSize(totalBytes)}). The folder limit is ${formatByteSize(MAX_IMPORTED_DIRECTORY_BYTES)}.`,
        )
      }
    }
  }
}

function sanitizeWorkspaceDirectoryName(rawValue) {
  const cleaned = String(rawValue || '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()

  if (!cleaned) {
    return 'Untitled Workspace'
  }

  return cleaned.slice(0, 60)
}

function getManagedWorkspaceParentDirectory() {
  return path.join(app.getPath('userData'), 'Workspaces')
}

function getLegacyManagedWorkspaceParentDirectory() {
  return path.join(app.getPath('documents'), 'MarbleOS', 'Workspaces')
}

function isPathInsideOrEqualDirectory(parentDirectory, targetPath) {
  const relativePath = path.relative(
    path.resolve(parentDirectory),
    path.resolve(targetPath),
  )

  return (
    relativePath === '' ||
    (relativePath && !relativePath.startsWith('..') && !path.isAbsolute(relativePath))
  )
}

function isLegacyManagedWorkspacePath(workspacePath) {
  return isPathInsideOrEqualDirectory(
    getLegacyManagedWorkspaceParentDirectory(),
    workspacePath,
  )
}

function isManagedWorkspaceParentDirectory(parentDirectory) {
  const resolvedParentDirectory = path.resolve(parentDirectory)
  return [
    getManagedWorkspaceParentDirectory(),
    getLegacyManagedWorkspaceParentDirectory(),
  ].some((candidate) => path.resolve(candidate) === resolvedParentDirectory)
}

function getWorkspaceDirectoryRecencyMs(stats) {
  return Math.max(stats.mtimeMs || 0, stats.ctimeMs || 0, stats.birthtimeMs || 0)
}

async function listManagedWorkspaceParentDirectory(parentDirectory) {
  let entries = []
  try {
    entries = await fsp.readdir(parentDirectory, { withFileTypes: true })
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return []
    }
    throw error
  }

  const workspaces = []
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue
    }

    const workspaceRoot = path.join(parentDirectory, entry.name)
    try {
      const stats = await fsp.stat(workspaceRoot)
      if (!stats.isDirectory()) {
        continue
      }
      workspaces.push({
        name: entry.name,
        root: workspaceRoot,
        modifiedAt: stats.mtime.toISOString(),
        recencyMs: getWorkspaceDirectoryRecencyMs(stats),
      })
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        continue
      }
      throw error
    }
  }

  return workspaces
}

async function listManagedWorkspaces() {
  const workspacesByRoot = new Map()
  const parentDirectories = [
    getManagedWorkspaceParentDirectory(),
    getLegacyManagedWorkspaceParentDirectory(),
  ]

  for (const parentDirectory of parentDirectories) {
    const workspaces = await listManagedWorkspaceParentDirectory(parentDirectory)
    for (const workspace of workspaces) {
      workspacesByRoot.set(path.resolve(workspace.root), workspace)
    }
  }

  return [...workspacesByRoot.values()]
    .sort((left, right) => {
      if (right.recencyMs !== left.recencyMs) {
        return right.recencyMs - left.recencyMs
      }
      return left.name.localeCompare(right.name)
    })
    .map((workspace) => ({
      name: getWorkspaceDisplayName(workspace.root, workspace.name),
      root: workspace.root,
      modifiedAt: workspace.modifiedAt,
    }))
}

function getWorkspaceHistoryRecencyMs(workspaceRoot) {
  const normalizedRoot = normalizeWorkspaceRoot(workspaceRoot)
  const historyEntry = settings.workspaceHistory.find((entry) => entry.root === normalizedRoot)
  return historyEntry ? Date.parse(historyEntry.lastOpenedAt) || 0 : 0
}

function collectRememberedWorkspaceRoots() {
  const roots = new Set()
  for (const workspaceRoot of [
    settings.currentWorkspaceRoot,
    ...settings.workspaceHistory.map((entry) => entry.root),
    ...Object.keys(settings.workspaceDisplayNames),
    ...Object.keys(settings.marbleMemory.byWorkspace ?? {}),
    ...Object.keys(settings.marbleMemory.talkTranscriptsByWorkspace ?? {}),
    ...savedTasksState.tasks.map((task) => task.workspaceRoot),
  ]) {
    const normalizedRoot = normalizeWorkspaceRoot(workspaceRoot)
    if (normalizedRoot) {
      roots.add(normalizedRoot)
    }
  }

  return roots
}

async function listRememberedWorkspaces() {
  const workspacesByRoot = new Map()

  for (const workspaceRoot of collectRememberedWorkspaceRoots()) {
    try {
      const stats = await fsp.stat(workspaceRoot)
      if (!stats.isDirectory()) {
        continue
      }
      const recencyMs = Math.max(
        getWorkspaceHistoryRecencyMs(workspaceRoot),
        getWorkspaceDirectoryRecencyMs(stats),
      )
      workspacesByRoot.set(workspaceRoot, {
        name: getWorkspaceDisplayName(workspaceRoot, path.basename(workspaceRoot)),
        root: workspaceRoot,
        modifiedAt: stats.mtime.toISOString(),
        recencyMs,
      })
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        continue
      }
      throw error
    }
  }

  return [...workspacesByRoot.values()]
}

async function listWorkspaces() {
  const workspacesByRoot = new Map()
  const managedWorkspaces = await listManagedWorkspaces()
  const rememberedWorkspaces = await listRememberedWorkspaces()
  for (const workspace of [...managedWorkspaces, ...rememberedWorkspaces]) {
    const normalizedRoot = normalizeWorkspaceRoot(workspace.root)
    if (!normalizedRoot) {
      continue
    }
    let stats = null
    try {
      stats = await fsp.stat(normalizedRoot)
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        continue
      }
      throw error
    }
    if (!stats.isDirectory()) {
      continue
    }
    const recencyMs = Math.max(
      getWorkspaceHistoryRecencyMs(normalizedRoot),
      getWorkspaceDirectoryRecencyMs(stats),
    )
    const existing = workspacesByRoot.get(normalizedRoot)
    if (!existing || recencyMs > existing.recencyMs) {
      workspacesByRoot.set(normalizedRoot, {
        name: getWorkspaceDisplayName(normalizedRoot, workspace.name),
        root: normalizedRoot,
        modifiedAt: stats.mtime.toISOString(),
        recencyMs,
      })
    }
  }

  const workspaces = [...workspacesByRoot.values()]
    .sort((left, right) => {
      if (right.recencyMs !== left.recencyMs) {
        return right.recencyMs - left.recencyMs
      }
      return left.name.localeCompare(right.name)
    })
    .map(({ recencyMs, ...workspace }) => workspace)

  console.info('[workspace] listed picker workspaces.', {
    managedCount: managedWorkspaces.length,
    rememberedCount: rememberedWorkspaces.length,
    returnedCount: workspaces.length,
  })

  return workspaces
}

async function selectWorkspaceFromList(workspaceRoot) {
  const requestedWorkspaceRoot =
    typeof workspaceRoot === 'string' && workspaceRoot.trim()
      ? path.resolve(workspaceRoot.trim())
      : ''

  if (!requestedWorkspaceRoot) {
    throw new Error('Choose a workspace first.')
  }

  const workspaces = await listWorkspaces()
  const selectedWorkspace = workspaces.find(
    (workspace) => path.resolve(workspace.root) === requestedWorkspaceRoot,
  )

  if (!selectedWorkspace) {
    throw new Error('Choose a workspace from the workspace picker.')
  }

  await setWorkspaceRoot(selectedWorkspace.root)
  return getWorkspaceSnapshot()
}

async function renameWorkspaceDisplayName(workspaceRoot, displayName) {
  const requestedWorkspaceRoot =
    typeof workspaceRoot === 'string' && workspaceRoot.trim()
      ? path.resolve(workspaceRoot.trim())
      : ''
  const nextDisplayName =
    typeof displayName === 'string' ? displayName.trim() : ''

  if (!requestedWorkspaceRoot) {
    throw new Error('Choose a workspace first.')
  }

  if (!nextDisplayName) {
    throw new Error('Workspace name is required.')
  }

  const workspaces = await listWorkspaces()
  const selectedWorkspace = workspaces.find(
    (workspace) => path.resolve(workspace.root) === requestedWorkspaceRoot,
  )

  if (!selectedWorkspace) {
    throw new Error('Choose a workspace from the workspace picker.')
  }

  settings.workspaceDisplayNames[requestedWorkspaceRoot] = nextDisplayName
  await saveSettings()

  return {
    ...selectedWorkspace,
    name: nextDisplayName,
  }
}

async function deleteManagedWorkspace(workspaceRoot) {
  const requestedWorkspaceRoot =
    typeof workspaceRoot === 'string' && workspaceRoot.trim()
      ? path.resolve(workspaceRoot.trim())
      : ''

  if (!requestedWorkspaceRoot) {
    throw new Error('Choose a workspace first.')
  }

  const workspaces = await listManagedWorkspaces()
  const selectedWorkspace = workspaces.find(
    (workspace) => path.resolve(workspace.root) === requestedWorkspaceRoot,
  )

  if (!selectedWorkspace) {
    throw new Error('Choose a Marble-managed workspace from the workspace picker.')
  }

  const activeWorkspaceRoot =
    typeof settings.currentWorkspaceRoot === 'string' && settings.currentWorkspaceRoot.trim()
      ? path.resolve(settings.currentWorkspaceRoot.trim())
      : ''
  const deletingActiveWorkspace = activeWorkspaceRoot === requestedWorkspaceRoot

  if (deletingActiveWorkspace) {
    await stopActiveCodexRunsForWorkspaceChange()
    await stopWorkspaceWatcher()
  }

  try {
    await shell.trashItem(selectedWorkspace.root)
  } catch (error) {
    if (deletingActiveWorkspace) {
      restartWorkspaceWatcher()
    }
    throw error
  }

  removeWorkspaceScopedSettings(selectedWorkspace.root)
  getTalkModeStateStore().clear(selectedWorkspace.root)
  await resetStoredSessionIdsForWorkspace(selectedWorkspace.root)
  await deleteSavedTasksForWorkspace(selectedWorkspace.root)

  if (deletingActiveWorkspace) {
    settings.currentWorkspaceRoot = null
    suppressStartupWorkspaceRestore = false
  }

  await saveSettings()
  if (deletingActiveWorkspace) {
    teardownCodexAppServer(WORKSPACE_CHANGED_CODEX_RUN_STOP_MESSAGE)
    sendToRenderer('workspace:changed')
  }

  return {
    root: selectedWorkspace.root,
    currentWorkspaceRoot: settings.currentWorkspaceRoot,
  }
}

async function ensureUniqueWorkspaceDirectory(parentDirectory, preferredName) {
  const baseName = sanitizeWorkspaceDirectoryName(preferredName)
  let candidate = baseName
  let index = 1

  while (true) {
    const candidatePath = path.join(parentDirectory, candidate)
    try {
      await fsp.access(candidatePath)
      candidate = `${baseName} ${index}`
      index += 1
    } catch {
      return candidatePath
    }
  }
}

async function resolveWorkspaceImportTargetDirectory(targetDirectory) {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  const relativeTargetDirectory =
    typeof targetDirectory === 'string' ? targetDirectory.trim() : ''
  const targetDirectoryPath = ensureInsideWorkspace(
    settings.currentWorkspaceRoot,
    relativeTargetDirectory,
  )
  const stats = await fsp.stat(targetDirectoryPath)
  if (!stats.isDirectory()) {
    throw new Error('Import target must be a workspace folder.')
  }

  return {
    relativeTargetDirectory,
    targetDirectoryPath,
  }
}

async function importFilesIntoWorkspaceFromPaths(sourcePaths, targetDirectory = '') {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  const uniquePaths = [...new Set(sourcePaths.filter((item) => typeof item === 'string' && item.trim()))]
  if (uniquePaths.length === 0) {
    return []
  }
  const { relativeTargetDirectory, targetDirectoryPath } =
    await resolveWorkspaceImportTargetDirectory(targetDirectory)

  const importedNames = []
  for (const sourcePath of uniquePaths) {
    const stats = await fsp.stat(sourcePath)
    if (!stats.isFile() && !stats.isDirectory()) {
      continue
    }

    const targetName = await ensureUniqueImportPath(
      targetDirectoryPath,
      path.basename(sourcePath),
    )
    const targetRelativePath = relativeTargetDirectory
      ? `${relativeTargetDirectory}/${targetName}`
      : targetName
    const targetPath = path.join(targetDirectoryPath, targetName)

    if (stats.isDirectory()) {
      await assertDirectoryImportWithinSizeLimit(sourcePath)
      await fsp.cp(sourcePath, targetPath, { recursive: true })
    } else {
      await fsp.copyFile(sourcePath, targetPath)
    }
    importedNames.push(targetRelativePath)
  }

  return importedNames
}

async function importFilesIntoWorkspace(targetDirectory = '') {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  const result = await showOpenDialogWithAgentOverrides(mainWindow, {
    properties: ['openFile', 'multiSelections'],
  })

  if (result.canceled || result.filePaths.length === 0) {
    return []
  }

  return importFilesIntoWorkspaceFromPaths(result.filePaths, targetDirectory)
}

async function importExternalFilesIntoWorkspace(sourcePaths, targetDirectory = '') {
  return importFilesIntoWorkspaceFromPaths(sourcePaths, targetDirectory)
}

const TALK_ATTACHMENT_IMAGE_EXTENSIONS_BY_MIME_TYPE = new Map([
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
])
const PASTED_CHAT_IMAGE_SOURCE = 'pasted-chat-image'

function getTalkAttachmentImageExtension(mimeType) {
  const extension = TALK_ATTACHMENT_IMAGE_EXTENSIONS_BY_MIME_TYPE.get(
    String(mimeType || '').trim().toLowerCase(),
  )

  if (!extension) {
    throw new Error('Paste a PNG, JPEG, or WebP image.')
  }

  return extension
}

function getTalkAttachmentWorkspaceHash() {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  return getCodexWorkspaceHash(settings.currentWorkspaceRoot)
}

function getTalkAttachmentRootDirectory() {
  return path.join(app.getPath('userData'), 'talk-attachments')
}

function getMcpResultImageRootDirectory() {
  return path.join(app.getPath('userData'), 'mcp-result-images')
}

function getTalkAttachmentDirectory() {
  return path.join(getTalkAttachmentRootDirectory(), getTalkAttachmentWorkspaceHash())
}

function getTalkAttachmentDisplayName(rawName, extension) {
  const candidate = path.basename(String(rawName || '').trim())
  if (candidate && candidate !== '.' && candidate !== '..') {
    return candidate
  }

  return `Pasted image.${extension}`
}

function assertTalkAttachmentId(value) {
  const id = typeof value === 'string' ? value.trim() : ''
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('Invalid Talk attachment id.')
  }

  return id
}

async function saveTalkAttachmentImage(input) {
  const extension = getTalkAttachmentImageExtension(input?.mimeType)
  const buffer = Buffer.from(input.data)
  if (buffer.byteLength === 0) {
    throw new Error('Pasted image is empty.')
  }

  const id = randomUUID()
  const directory = getTalkAttachmentDirectory()
  const filePath = path.join(directory, `${id}.${extension}`)
  const createdAt = new Date().toISOString()
  const displayName = getTalkAttachmentDisplayName(input?.name, extension)
  const mimeType = String(input?.mimeType || '').trim().toLowerCase()

  await fsp.mkdir(directory, { recursive: true })
  await fsp.writeFile(filePath, buffer)

  console.info('[talk-mode] saved pasted image attachment.', {
    attachmentId: id,
    workspaceHash: getTalkAttachmentWorkspaceHash(),
    displayName,
    byteSize: buffer.byteLength,
    mimeType,
  })

  return {
    id,
    displayName,
    mimeType,
    byteSize: buffer.byteLength,
    createdAt,
    source: 'pasted-chat-image',
  }
}

async function readTalkAttachmentImageFiles(input) {
  const attachments = Array.isArray(input?.attachments) ? input.attachments : []
  const directory = getTalkAttachmentDirectory()
  const files = []

  for (const attachment of attachments) {
    if (!attachment || typeof attachment !== 'object') {
      continue
    }

    const id = assertTalkAttachmentId(attachment.id)
    const mimeType = String(attachment.mimeType || '').trim().toLowerCase()
    const extension = getTalkAttachmentImageExtension(mimeType)
    const filePath = path.join(directory, `${id}.${extension}`)
    const buffer = await fsp.readFile(filePath)
    const displayName = getTalkAttachmentDisplayName(
      attachment.displayName,
      extension,
    )

    files.push({
      id,
      displayName,
      mimeType,
      extension,
      filePath,
      buffer,
      createdAt:
        typeof attachment.createdAt === 'string' && attachment.createdAt.trim()
          ? attachment.createdAt.trim()
          : undefined,
    })
  }

  return files
}

async function readTalkAttachmentImagesForCodex(input) {
  const files = await readTalkAttachmentImageFiles(input)
  const images = []

  for (const file of files) {
    const image = nativeImage.createFromBuffer(file.buffer)
    const size = image && !image.isEmpty() ? image.getSize() : null
    images.push({
      dataUrl: `data:${file.mimeType};base64,${file.buffer.toString('base64')}`,
      displayName: file.displayName,
      mimeType: file.mimeType,
      width: size?.width,
      height: size?.height,
      byteSize: file.buffer.byteLength,
      capturedAt: file.createdAt,
      source: PASTED_CHAT_IMAGE_SOURCE,
      path: file.filePath,
    })
  }

  console.info('[talk-mode] resolved attachment images for Codex.', {
    attachmentCount: images.length,
    attachmentIds: files.map((file) => file.id),
    workspaceHash: getTalkAttachmentWorkspaceHash(),
  })

  return images
}

async function readTalkAttachmentImagesForContext(input) {
  const files = await readTalkAttachmentImageFiles(input)
  const contextFiles = files.map((file) => ({
    fileName: file.displayName,
    relativePath: `talk-pasted-images/${file.id}.${file.extension}`,
    mimeType: normalizeCodexHiddenImageMimeType(file.mimeType),
    data: file.buffer.toString('base64'),
    size: file.buffer.byteLength,
    sourceMimeType: file.mimeType,
  }))

  console.info('[talk-mode] resolved attachment images for AI reply.', {
    attachmentCount: contextFiles.length,
    attachmentIds: files.map((file) => file.id),
    workspaceHash: getTalkAttachmentWorkspaceHash(),
  })

  return contextFiles
}

function mergeTalkAttachedFilesForContext(...fileLists) {
  const filesByPath = new Map()

  for (const files of fileLists) {
    if (!Array.isArray(files)) {
      continue
    }
    for (const file of files) {
      const relativePath =
        typeof file?.relativePath === 'string' ? file.relativePath.trim() : ''
      if (!relativePath || filesByPath.has(relativePath)) {
        continue
      }
      filesByPath.set(relativePath, file)
    }
  }

  return Array.from(filesByPath.values())
}

function mergeTalkImageAttachmentsForContext(...attachmentLists) {
  const attachmentsById = new Map()

  for (const attachments of attachmentLists) {
    if (!Array.isArray(attachments)) {
      continue
    }
    for (const attachment of attachments) {
      const id = typeof attachment?.id === 'string' ? attachment.id.trim() : ''
      if (!id || attachmentsById.has(id)) {
        continue
      }
      attachmentsById.set(id, attachment)
    }
  }

  return Array.from(attachmentsById.values())
}

async function buildHallwayContext({
  taskContext,
  attachedFiles,
  currentTurnImageAttachments,
}) {
  const workspaceFiles = mergeTalkAttachedFilesForContext(
    taskContext?.files,
    attachedFiles,
  )
  const imageAttachments = mergeTalkImageAttachmentsForContext(
    taskContext?.images,
    currentTurnImageAttachments,
  )
  const [fileContext, imageContextFiles] = await Promise.all([
    buildTalkAttachedFileContext({
      workspaceRoot: settings.currentWorkspaceRoot || '',
      attachedFiles: workspaceFiles,
      officePdfCacheDirectory: getOfficePdfCacheDirectoryPath(),
    }),
    imageAttachments.length > 0
      ? readTalkAttachmentImagesForContext({
          attachments: imageAttachments,
        })
      : [],
  ])

  return {
    contextFiles: [
      ...fileContext.contextFiles,
      ...imageContextFiles,
    ],
    attachedWorkspaceContext: fileContext.workspaceContext,
    workspaceFileCount: fileContext.contextFiles.length,
    imageAttachmentCount: imageContextFiles.length,
    workspaceSummary: fileContext.summary,
    workspaceTiming: fileContext.timing,
  }
}

function collectTalkReplyCurrentTurnImageAttachments(input) {
  return mergeTalkImageAttachmentsForContext(
    input?.currentTask?.attachments,
    input?.currentTurnImageAttachments,
    input?.attachments,
  )
}

async function deleteWorkspaceFile(relativePath) {
  const workspaceRoot = getEffectiveWorkspaceRoot()
  const absolutePath = path.resolve(workspaceRoot, relativePath)
  if (!absolutePath.startsWith(workspaceRoot + path.sep) && absolutePath !== workspaceRoot) {
    throw new Error('Path is outside the workspace.')
  }
  const stats = await fsp.stat(absolutePath).catch(() => null)
  await shell.trashItem(absolutePath)
  if (stats?.isFile()) {
    try {
      removeArtifactRevisionStateForPath({ workspaceRoot, artifactPath: relativePath })
    } catch (error) {
      console.warn('Unable to remove artifact revision state for deleted file.', {
        relativePath,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return { relativePath }
}

async function renameWorkspaceFile(relativePath, nextName) {
  const workspaceRoot = getEffectiveWorkspaceRoot()
  if (!workspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  const normalizedRelativePath =
    typeof relativePath === 'string' ? relativePath.trim() : ''
  const normalizedNextName = typeof nextName === 'string' ? nextName.trim() : ''
  if (!normalizedRelativePath || !normalizedNextName) {
    throw new Error('File name is required.')
  }
  if (
    normalizedNextName === '.' ||
    normalizedNextName === '..' ||
    normalizedNextName.includes('/') ||
    normalizedNextName.includes('\\')
  ) {
    throw new Error('File name cannot include folders.')
  }

  const sourcePath = ensureInsideWorkspace(workspaceRoot, normalizedRelativePath)
  const parentRelativePath = path.posix.dirname(
    normalizedRelativePath.replaceAll('\\', '/'),
  )
  const destinationRelativePath =
    parentRelativePath === '.'
      ? normalizedNextName
      : `${parentRelativePath}/${normalizedNextName}`

  if (destinationRelativePath === normalizedRelativePath) {
    return {
      oldRelativePath: normalizedRelativePath,
      relativePath: normalizedRelativePath,
    }
  }

  const destinationPath = ensureInsideWorkspace(workspaceRoot, destinationRelativePath)
  const destinationStats = await fsp.stat(destinationPath).catch((error) => {
    if (error && error.code === 'ENOENT') {
      return null
    }
    throw error
  })
  if (destinationStats) {
    throw new Error('A file with that name already exists.')
  }
  await fsp.rename(sourcePath, destinationPath)

  try {
    removeArtifactRevisionStateForPath({
      workspaceRoot,
      artifactPath: normalizedRelativePath,
    })
  } catch (error) {
    console.warn('Unable to remove artifact revision state for renamed file.', {
      relativePath: normalizedRelativePath,
      message: error instanceof Error ? error.message : String(error),
    })
  }

  return {
    oldRelativePath: normalizedRelativePath,
    relativePath: destinationRelativePath,
  }
}

async function showWorkspacePathInFolder(relativePath) {
  const workspaceRoot = getEffectiveWorkspaceRoot()
  if (!workspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  if (!relativePath) {
    throw new Error('File path is required.')
  }

  const absolutePath = ensureInsideWorkspace(workspaceRoot, relativePath)
  await fsp.stat(absolutePath)
  shell.showItemInFolder(absolutePath)

  return { relativePath }
}

function buildWorkspaceDownloadDefaultPath(relativePath) {
  const fileName = path.basename(relativePath) || 'download'

  try {
    return path.join(app.getPath('downloads'), fileName)
  } catch {
    return fileName
  }
}

async function downloadWorkspaceFile(relativePath, browserWindow) {
  const workspaceRoot = getEffectiveWorkspaceRoot()
  if (!workspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  if (!relativePath) {
    throw new Error('File path is required.')
  }

  const sourcePath = ensureInsideWorkspace(workspaceRoot, relativePath)
  const stats = await fsp.stat(sourcePath)
  if (!stats.isFile()) {
    throw new Error('Only files can be downloaded.')
  }

  const options = {
    title: 'Download artifact',
    buttonLabel: 'Download',
    defaultPath: buildWorkspaceDownloadDefaultPath(relativePath),
    properties: ['createDirectory', 'showOverwriteConfirmation'],
  }
  const result = browserWindow
    ? await dialog.showSaveDialog(browserWindow, options)
    : await dialog.showSaveDialog(options)

  if (result.canceled || !result.filePath) {
    return { relativePath, savedPath: null, canceled: true }
  }

  const destinationPath = path.resolve(result.filePath)
  if (destinationPath !== sourcePath) {
    await fsp.copyFile(sourcePath, destinationPath)
  }

  return { relativePath, savedPath: destinationPath, canceled: false }
}

async function stopWorkspaceWatcher() {
  if (workspaceWatcher) {
    const watcher = workspaceWatcher
    workspaceWatcher = null
    await watcher.close().catch(() => {})
  }
}

function restartWorkspaceWatcher() {
  if (workspaceWatcher) {
    workspaceWatcher.close().catch(() => {})
    workspaceWatcher = null
  }

  if (!settings.currentWorkspaceRoot) {
    return
  }

  const workspaceRoot = settings.currentWorkspaceRoot
  workspaceWatcher = chokidar.watch(workspaceRoot, {
    ignored: (watchedPath, stats) => {
      return isIgnoredWorkspacePath(
        workspaceRoot,
        watchedPath,
        stats?.isDirectory() === true,
      )
    },
    ignoreInitial: true,
    persistent: true,
  })

  workspaceWatcher.on('all', (eventName, changedPath) => {
    sendToRenderer('workspace:watch', {
      eventName,
      relativePath: path.relative(settings.currentWorkspaceRoot, changedPath),
    })
  })

  workspaceWatcher.on('error', (error) => {
    logMainError(error, {
      source: 'workspace-watcher-error',
      message: '[workspace] watcher error.',
      workspaceRoot: settings.currentWorkspaceRoot,
    })
  })
}

function isDifferentWorkspaceRoot(nextWorkspaceRoot) {
  const currentWorkspaceRoot =
    typeof settings.currentWorkspaceRoot === 'string'
      ? settings.currentWorkspaceRoot.trim()
      : ''

  if (!currentWorkspaceRoot) {
    return true
  }

  return path.resolve(currentWorkspaceRoot) !== path.resolve(nextWorkspaceRoot)
}

async function setWorkspaceRoot(workspaceRoot, options = {}) {
  const normalizedWorkspaceRoot = normalizeWorkspaceRoot(workspaceRoot)
  if (!normalizedWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }
  await assertWorkspaceRootReadable(normalizedWorkspaceRoot)
  const workspaceChanged = isDifferentWorkspaceRoot(normalizedWorkspaceRoot)
  if (workspaceChanged) {
    await stopActiveCodexRunsForWorkspaceChange()
  }

  const shouldStartWorkspaceWatcher = options.startWorkspaceWatcher !== false

  suppressStartupWorkspaceRestore = false
  settings.currentWorkspaceRoot = normalizedWorkspaceRoot
  const recordedWorkspace = recordWorkspaceOpened(normalizedWorkspaceRoot)
  console.info('[workspace] opened workspace root.', {
    workspaceRoot: normalizedWorkspaceRoot,
    recordedWorkspace,
    historyCount: settings.workspaceHistory.length,
  })
  await saveSettings()
  if (shouldStartWorkspaceWatcher) {
    restartWorkspaceWatcher()
  } else {
    await stopWorkspaceWatcher()
  }
  if (workspaceChanged) {
    teardownCodexAppServer(WORKSPACE_CHANGED_CODEX_RUN_STOP_MESSAGE)
  }
  sendToRenderer('workspace:changed')
  warmCodexSkillsForCurrentWorkspace('workspace:set-root')
}

async function startWatchingCurrentWorkspace() {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  if (!workspaceWatcher) {
    restartWorkspaceWatcher()
  }

  return getWorkspaceSnapshot()
}

async function renameActiveWorkspaceDirectory(nextWorkspaceRoot, options = {}) {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  const currentWorkspaceRoot = settings.currentWorkspaceRoot
  await stopWorkspaceWatcher()

  try {
    await fsp.rename(currentWorkspaceRoot, nextWorkspaceRoot)
  } catch (error) {
    restartWorkspaceWatcher()
    throw error
  }

  let afterRenameError = null
  if (typeof options.afterRename === 'function') {
    try {
      await options.afterRename({
        previousWorkspaceRoot: currentWorkspaceRoot,
        nextWorkspaceRoot,
      })
    } catch (error) {
      afterRenameError = error
    }
  }

  await setWorkspaceRoot(nextWorkspaceRoot)
  if (afterRenameError) {
    throw afterRenameError
  }
  return getWorkspaceSnapshot()
}

function resolveOpenWorkspaceDefaultPath(defaultLocation = 'current') {
  if (defaultLocation === 'documents') {
    return app.getPath('documents')
  }

  if (defaultLocation === 'managedWorkspaces') {
    return getManagedWorkspaceParentDirectory()
  }

  const currentWorkspaceRoot =
    typeof settings.currentWorkspaceRoot === 'string'
      ? settings.currentWorkspaceRoot.trim()
      : ''

  if (!currentWorkspaceRoot) {
    return undefined
  }

  if (isLegacyManagedWorkspacePath(currentWorkspaceRoot)) {
    return getManagedWorkspaceParentDirectory()
  }

  return currentWorkspaceRoot
}

async function openWorkspace(defaultLocation = 'current') {
  const defaultPath = resolveOpenWorkspaceDefaultPath(defaultLocation)
  if (defaultPath === getManagedWorkspaceParentDirectory()) {
    await fsp.mkdir(defaultPath, { recursive: true })
  }

  const result = await showOpenDialogWithAgentOverrides(mainWindow, {
    title: 'Open Folder',
    buttonLabel: 'Open',
    defaultPath,
    properties: ['openDirectory'],
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  await setWorkspaceRoot(result.filePaths[0])
  return getWorkspaceSnapshot()
}

async function createFreshWorkspace(suggestedName = '', options = {}) {
  const parentDirectory = getManagedWorkspaceParentDirectory()
  await fsp.mkdir(parentDirectory, { recursive: true })
  const workspaceDirectory = await ensureUniqueWorkspaceDirectory(
    parentDirectory,
    suggestedName,
  )
  await fsp.mkdir(workspaceDirectory, { recursive: true })
  await setWorkspaceRoot(workspaceDirectory, {
    startWorkspaceWatcher: options.startWorkspaceWatcher !== false,
  })
  return getWorkspaceSnapshot()
}

async function duplicateWorkspace(sourceWorkspaceRoot, suggestedName = '') {
  const sourceRoot =
    typeof sourceWorkspaceRoot === 'string' && sourceWorkspaceRoot.trim()
      ? path.resolve(sourceWorkspaceRoot.trim())
      : ''
  if (!sourceRoot) {
    throw new Error('Choose a folder to copy first.')
  }

  await assertWorkspaceRootReadable(sourceRoot)
  const parentDirectory = getManagedWorkspaceParentDirectory()
  await fsp.mkdir(parentDirectory, { recursive: true })
  const baseName =
    typeof suggestedName === 'string' && suggestedName.trim()
      ? suggestedName
      : `${path.basename(sourceRoot)} Copy`
  const workspaceDirectory = await ensureUniqueWorkspaceDirectory(
    parentDirectory,
    baseName,
  )

  await fsp.cp(sourceRoot, workspaceDirectory, {
    recursive: true,
    errorOnExist: true,
  })
  await setWorkspaceRoot(workspaceDirectory)
  return getWorkspaceSnapshot()
}

async function renameCurrentManagedWorkspace(suggestedName = '') {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace first.')
  }

  const currentWorkspaceRootSetting = settings.currentWorkspaceRoot
  const currentWorkspaceRoot = path.resolve(currentWorkspaceRootSetting)
  const parentDirectory = path.dirname(currentWorkspaceRoot)
  if (!isManagedWorkspaceParentDirectory(parentDirectory)) {
    throw new Error('Only Marble-managed workspaces can be renamed.')
  }

  const baseName = sanitizeWorkspaceDirectoryName(suggestedName)
  if (baseName === path.basename(currentWorkspaceRoot)) {
    return getWorkspaceSnapshot()
  }

  const nextWorkspaceRoot = await ensureUniqueWorkspaceDirectory(
    parentDirectory,
    baseName,
  )

  return renameActiveWorkspaceDirectory(nextWorkspaceRoot, {
    afterRename: () => {
      const previousDisplayName =
        settings.workspaceDisplayNames[path.resolve(currentWorkspaceRootSetting)]
      if (previousDisplayName) {
        settings.workspaceDisplayNames[path.resolve(nextWorkspaceRoot)] = previousDisplayName
        delete settings.workspaceDisplayNames[path.resolve(currentWorkspaceRootSetting)]
      }
      settings.workspaceHistory = settings.workspaceHistory.filter(
        (entry) => entry.root !== path.resolve(currentWorkspaceRootSetting),
      )
      ensureWorkspaceHistoryRoot(nextWorkspaceRoot)

      const marbleMemory = sanitizeMarbleMemory(settings.marbleMemory)
      let memoryChanged = false
      if (marbleMemory.byWorkspace[currentWorkspaceRootSetting]) {
        marbleMemory.byWorkspace[nextWorkspaceRoot] =
          marbleMemory.byWorkspace[nextWorkspaceRoot] ??
          marbleMemory.byWorkspace[currentWorkspaceRootSetting]
        delete marbleMemory.byWorkspace[currentWorkspaceRootSetting]
        memoryChanged = true
      }
      if (marbleMemory.talkTranscriptsByWorkspace[currentWorkspaceRootSetting]) {
        marbleMemory.talkTranscriptsByWorkspace[nextWorkspaceRoot] =
          marbleMemory.talkTranscriptsByWorkspace[nextWorkspaceRoot] ??
          marbleMemory.talkTranscriptsByWorkspace[currentWorkspaceRootSetting]
        delete marbleMemory.talkTranscriptsByWorkspace[currentWorkspaceRootSetting]
        memoryChanged = true
      }
      if (memoryChanged) {
        settings.marbleMemory = marbleMemory
      }
    },
  })
}

function getBundledCodexPath() {
  const binaryName = process.platform === 'win32' ? 'codex.exe' : 'codex'
  return app.isPackaged
    ? path.join(process.resourcesPath, 'bin', binaryName)
    : path.join(APP_ROOT, 'resources', 'bin', binaryName)
}

function getBundledPdfcpuPath() {
  const binaryName = process.platform === 'win32' ? 'pdfcpu.exe' : 'pdfcpu'
  return app.isPackaged
    ? path.join(process.resourcesPath, 'bin', binaryName)
    : path.join(APP_ROOT, 'resources', 'bin', binaryName)
}

function getBundledToolchainBinPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'toolchain', 'bin')
    : path.join(APP_ROOT, 'resources', 'toolchain', 'bin')
}

function getBundledCodexSkillsPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, BUNDLED_CODEX_SKILLS_DIR_NAME)
    : path.join(APP_ROOT, 'resources', BUNDLED_CODEX_SKILLS_DIR_NAME)
}

function getBundledToolchainRootPath() {
  return path.dirname(getBundledToolchainBinPath())
}

function getBundledNodePath() {
  return path.join(
    getBundledToolchainBinPath(),
    process.platform === 'win32' ? 'node.exe' : 'node',
  )
}

function getBundledNpxPath() {
  return path.join(
    getBundledToolchainBinPath(),
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
  )
}

function getBundledNpxCliPath() {
  return path.join(
    getBundledToolchainRootPath(),
    'lib',
    'node_modules',
    'npm',
    'bin',
    'npx-cli.js',
  )
}

function getBundledPnpmCliPath() {
  return path.join(
    getBundledToolchainRootPath(),
    'lib',
    'node_modules',
    'pnpm',
    'bin',
    'pnpm.cjs',
  )
}

function getCodexNodePackageCacheDirectory() {
  return path.join(app.getPath('userData'), 'codex-node-packages')
}

function getCodexNodeModulesPath() {
  return path.join(getCodexNodePackageCacheDirectory(), 'node_modules')
}

function getCodexNodeRequireFromPath() {
  return path.join(getCodexNodePackageCacheDirectory(), 'package.json')
}

function fileExists(filePath) {
  if (!filePath) {
    return false
  }

  try {
    fs.accessSync(filePath, process.platform === 'win32' ? fs.constants.F_OK : fs.constants.X_OK)
    return true
  } catch {
    return false
  }
}

function isBundledNodeAvailable() {
  return fileExists(getBundledNodePath())
}

function getMarbleMcpNodeCommand() {
  if (MARBLE_NODE_BINARY_OVERRIDE) {
    if (!fileExists(MARBLE_NODE_BINARY_OVERRIDE)) {
      throw new Error(
        `MARBLEOS_NODE_BINARY does not point to an executable: ${MARBLE_NODE_BINARY_OVERRIDE}`,
      )
    }

    return {
      command: MARBLE_NODE_BINARY_OVERRIDE,
      env: {},
    }
  }

  return {
    command: process.execPath,
    env: { ELECTRON_RUN_AS_NODE: '1' },
  }
}

function getCodexClaudeProxyBinaryName() {
  return process.platform === 'win32' ? 'codex-claude-proxy.exe' : 'codex-claude-proxy'
}

function resolveCodexClaudeProxyPath() {
  const override =
    !app.isPackaged && typeof process.env.MARBLEOS_CODEX_CLAUDE_PROXY_PATH === 'string'
      ? process.env.MARBLEOS_CODEX_CLAUDE_PROXY_PATH.trim()
      : ''

  if (override) {
    if (isExplicitExecutablePath(override)) {
      if (fileExists(override)) {
        return override
      }
    } else {
      const resolved = resolveExecutableWithFallbacks(override)
      if (resolved) {
        return resolved
      }
    }

    throw new Error(
      `Claude proxy binary not found at "${override}". Set MARBLEOS_CODEX_CLAUDE_PROXY_PATH to an executable, or run npm run build:codex-claude-proxy.`,
    )
  }

  const binaryName = getCodexClaudeProxyBinaryName()
  const candidatePaths = [
    app.isPackaged ? path.join(process.resourcesPath, 'bin', binaryName) : null,
    path.join(APP_ROOT, 'resources', 'bin', binaryName),
  ].filter(Boolean)

  for (const candidatePath of candidatePaths) {
    if (fileExists(candidatePath)) {
      return candidatePath
    }
  }

  throw new Error(
    'Claude proxy binary not found. Run npm run build:codex-claude-proxy, or set MARBLEOS_CODEX_CLAUDE_PROXY_PATH or MARBLEOS_CODEX_CLAUDE_PROXY_BASE_URL.',
  )
}

function detectCodexBinary() {
  return detectCodexBinaryCandidate({
    isPackaged: app.isPackaged,
    allowDevelopmentOverride: true,
    env: process.env,
    bundledPath: getBundledCodexPath(),
    fileExists,
  })
}

function getCodexStatus() {
  const detectedBinary = detectCodexBinary()
  const bundledNodePath = getBundledNodePath()
  const bundledNodeAvailable = isBundledNodeAvailable()

  return buildCodexRuntimeStatus({
    detectedBinary,
    bundledVersion: CODEX_RUNTIME_VERSION,
    bundledNodePath,
    bundledNodeAvailable,
  })
}

function isCodexRuntimeReady(codexStatus) {
  const requiresBundledNode = app.isPackaged || codexStatus?.source === 'bundled'
  return Boolean(
    codexStatus?.available &&
      codexStatus.path &&
      (!requiresBundledNode || codexStatus.bundledNodeAvailable),
  )
}

function buildCodexRuntimeUnavailableMessage(codexStatus) {
  if (codexStatus?.available && codexStatus.source === 'bundled' && !codexStatus.bundledNodeAvailable) {
    if (!app.isPackaged) {
      return 'Marble could not find its bundled Node runtime. Run npm run ensure:codex-runtime.'
    }

    return 'Marble could not find its bundled Node runtime. Reinstall or update Marble.'
  }

  if (!app.isPackaged) {
    return 'Marble could not find its bundled Codex runtime. Run npm run ensure:codex-runtime.'
  }

  return 'Marble could not find its bundled Codex runtime. Reinstall or update Marble.'
}

async function ensureCodexRuntimeInstalled() {
  const codexStatus = getCodexStatus()
  if (isCodexRuntimeReady(codexStatus)) {
    return codexStatus
  }

  throw new Error(buildCodexRuntimeUnavailableMessage(codexStatus))
}

function getMarbleMemoryForWorkspace(workspaceRoot = getEffectiveWorkspaceRoot()) {
  return buildMarbleMemoryForWorkspace(settings.marbleMemory, workspaceRoot)
}

async function getBootstrapPayload() {
  await startupChatGptModels
  const { model: chatGptModel, ...chatGptModels } = getChatGptSelection()
  const codexStatus = getCodexStatus()

  const aiConnection = getAiConnectionSummary()
  const marbleMemory = getMarbleMemoryForWorkspace()
  return {
    appVersion: app.getVersion(),
    previousAppVersion: settings.lastSeenAppVersion,
    releaseChannel: getReleaseChannel(),
    experienceMode: settings.experienceMode,
    talkSurface: settings.talkSurface,
    talkTheme: settings.talkTheme,
    appearanceMode: settings.appearanceMode,
    talkShowIntroMessage: settings.talkShowIntroMessage,
    talkShowSuggestionPills: settings.talkShowSuggestionPills,
    talkShowHoldingWidget: settings.talkShowHoldingWidget,
    talkShowMarbleOutputFiles: settings.talkShowMarbleOutputFiles,
    workspaceRoot: getEffectiveWorkspaceRoot(),
    workspaceName: getActiveWorkspaceDisplayName(),
    codexStatus,
    sandboxMode: settings.sandboxMode,
    reasoningEffort: settings.reasoningEffort,
    chatGptModel,
    chatGptModels,
    systemInfo: getSystemInfo(),
    providerKeys: {
      apify: Boolean(getProviderKey('apify')),
      composio: Boolean(getProviderKey('composio')),
      openai: Boolean(getProviderKey('openai')),
      claude: Boolean(getProviderKey('claude')),
    },
    aiConnection,
    marbleMemory: {
      version: marbleMemory.version,
      global: marbleMemory.global,
      byWorkspace: marbleMemory.byWorkspace,
      talkTranscriptGlobal: marbleMemory.talkTranscriptGlobal,
      talkTranscriptsByWorkspace: marbleMemory.talkTranscriptsByWorkspace,
    },
    installedCuratedAppIds: settings.installedCuratedAppIds,
    connectedApifyActors: settings.connectedApifyActors,
  }
}

async function setExperienceMode(mode) {
  if (!VALID_EXPERIENCE_MODES.includes(mode)) {
    throw new Error('Invalid Marble experience mode.')
  }

  settings.experienceMode = mode
  await saveSettings()
  return await getBootstrapPayload()
}

async function setReasoningEffort(effort) {
  const previousEffort = settings.reasoningEffort
  settings.reasoningEffort = effort
  try {
    await saveSettings()
  } catch (error) {
    if (settings.reasoningEffort === effort) {
      settings.reasoningEffort = previousEffort
    }
    throw error
  }
  console.info('[codex] default reasoning effort saved.', {
    effort: settings.reasoningEffort,
  })
}

async function setChatGptModel(model) {
  if (
    settings.aiConnection.providerId !== 'marble' ||
    !isChatGptConnected()
  ) {
    throw new Error('Sign in with ChatGPT before choosing a ChatGPT model.')
  }

  const clientId = activeChatGptClientId()
  if (!clientId || !selectChatGptModel(getChatGptSelection().choices, model)) {
    throw new Error('This model is unavailable for the active ChatGPT account.')
  }
  const previous = settings.chatGptModelByAccount
  const next = { ...previous, [clientId]: model }
  settings.chatGptModelByAccount = next
  try {
    await saveSettings()
  } catch (error) {
    if (settings.chatGptModelByAccount === next) settings.chatGptModelByAccount = previous
    throw error
  }
}

async function setTalkTheme(theme) {
  settings.talkTheme = normalizeTalkTheme(theme)
  await saveSettings()
  return await getBootstrapPayload()
}

async function setAppearanceMode(mode) {
  if (!VALID_APPEARANCE_MODES.includes(mode)) {
    throw new Error('Invalid appearance mode.')
  }

  settings.appearanceMode = mode
  await saveSettings()
  return await getBootstrapPayload()
}

async function setTalkSurface(surface) {
  settings.talkSurface = normalizeTalkSurface(surface)
  await saveSettings()
  return await getBootstrapPayload()
}

async function setTalkShowIntroMessage(show) {
  settings.talkShowIntroMessage = show === true
  await saveSettings()
  return await getBootstrapPayload()
}

async function setTalkShowSuggestionPills(show) {
  settings.talkShowSuggestionPills = show === true
  await saveSettings()
  return await getBootstrapPayload()
}

async function setTalkShowHoldingWidget(show) {
  settings.talkShowHoldingWidget = show === true
  await saveSettings()
  return await getBootstrapPayload()
}

async function setTalkShowMarbleOutputFiles(show) {
  settings.talkShowMarbleOutputFiles = show === true
  await saveSettings()
  return await getBootstrapPayload()
}

async function updateMarbleMemory(payload) {
  const text = typeof payload?.text === 'string' ? payload.text.trim() : ''
  const workspaceRoot =
    typeof payload?.workspaceRoot === 'string' && payload.workspaceRoot.trim()
      ? payload.workspaceRoot.trim()
      : null
  const currentMemory = sanitizeMarbleMemory(settings.marbleMemory)
  const note = sanitizeMarbleMemoryNote({ text })

  if (workspaceRoot) {
    const byWorkspace = { ...currentMemory.byWorkspace }
    if (note) {
      byWorkspace[workspaceRoot] = note
    } else {
      delete byWorkspace[workspaceRoot]
    }

    settings.marbleMemory = {
      ...currentMemory,
      byWorkspace,
    }
  } else {
    settings.marbleMemory = {
      ...currentMemory,
      global: note,
    }
  }

  await saveSettings()
  console.info('[memory] updated Marble memory.', {
    scope: workspaceRoot ? 'workspace' : 'global',
    textLength: note?.text.length ?? 0,
  })
  return await getBootstrapPayload()
}

async function appendMarbleMemory(payload) {
  const appendText = typeof payload?.text === 'string' ? payload.text.trim() : ''
  if (!appendText) {
    throw new Error('Marble memory text is required.')
  }
  const workspaceRoot =
    typeof payload?.workspaceRoot === 'string' && payload.workspaceRoot.trim()
      ? payload.workspaceRoot.trim()
      : null
  const currentMemory = sanitizeMarbleMemory(settings.marbleMemory)
  const currentTranscript = workspaceRoot
    ? currentMemory.talkTranscriptsByWorkspace[workspaceRoot] ?? null
    : currentMemory.talkTranscriptGlobal
  const nextText = [currentTranscript?.text?.trim(), appendText]
    .filter(Boolean)
    .join('\n\n')
  const note = sanitizeMarbleMemoryNote({
    text: nextText,
    updatedAt: new Date().toISOString(),
    source: 'manual',
  })

  if (!note) {
    throw new Error('Marble memory text is required.')
  }

  if (workspaceRoot) {
    settings.marbleMemory = {
      ...currentMemory,
      talkTranscriptsByWorkspace: {
        ...currentMemory.talkTranscriptsByWorkspace,
        [workspaceRoot]: note,
      },
    }
  } else {
    settings.marbleMemory = {
      ...currentMemory,
      talkTranscriptGlobal: note,
    }
  }

  await saveSettings()
  console.info('[memory] appended Marble memory.', {
    scope: workspaceRoot ? 'workspace' : 'global',
    textLength: appendText.length,
    totalTextLength: note.text.length,
  })
  return await getBootstrapPayload()
}

const WORKFLOW_PREVIEW_CAPTURE_DEFAULT_WIDTH = 1280
const WORKFLOW_PREVIEW_CAPTURE_DEFAULT_HEIGHT = 900
const WORKFLOW_PREVIEW_CAPTURE_MIN_SIZE = 320
const WORKFLOW_PREVIEW_CAPTURE_MAX_SIZE = 2400

function normalizeWorkflowPreviewCaptureSize(value, fallback) {
  const numericValue = Number(value)
  if (!Number.isFinite(numericValue)) {
    return fallback
  }

  return Math.round(
    Math.min(
      Math.max(numericValue, WORKFLOW_PREVIEW_CAPTURE_MIN_SIZE),
      WORKFLOW_PREVIEW_CAPTURE_MAX_SIZE,
    ),
  )
}

function getRendererAssetBaseHref() {
  const rendererUrl = process.env.ELECTRON_RENDERER_URL
  if (typeof rendererUrl === 'string' && rendererUrl.trim()) {
    try {
      return new URL('/', rendererUrl.trim()).toString()
    } catch {
      // Fall through to packaged file assets.
    }
  }

  return `${pathToFileURL(path.join(APP_ROOT, 'dist')).toString()}/`
}

function encodeWorkflowPreviewImageForCodexContext(image) {
  if (!image || image.isEmpty()) {
    throw new Error('Codex context image is empty.')
  }

  const finalSize = image.getSize()
  const buffer = image.toPNG()
  if (!buffer.length) {
    throw new Error('Codex context image encoding produced empty bytes.')
  }

  return {
    buffer,
    dataUrl: `data:image/png;base64,${buffer.toString('base64')}`,
    mimeType: 'image/png',
    width: finalSize.width,
    height: finalSize.height,
    byteSize: buffer.byteLength,
  }
}

async function captureWorkflowPreviewImage(input = {}) {
  const previewHtml = typeof input?.previewHtml === 'string' ? input.previewHtml.trim() : ''
  if (!previewHtml) {
    throw new Error('Task preview image capture requires preview HTML.')
  }

  const width = normalizeWorkflowPreviewCaptureSize(
    input?.width,
    WORKFLOW_PREVIEW_CAPTURE_DEFAULT_WIDTH,
  )
  const height = normalizeWorkflowPreviewCaptureSize(
    input?.height,
    WORKFLOW_PREVIEW_CAPTURE_DEFAULT_HEIGHT,
  )
  const captureHtml = injectBaseHrefIntoHtmlDocument(previewHtml, getRendererAssetBaseHref())
  const captureHtmlPath = path.join(
    os.tmpdir(),
    `marbleos-workflow-preview-${randomUUID()}.html`,
  )
  const previewWindow = new BrowserWindow({
    show: false,
    width,
    height,
    backgroundColor: '#ffffff',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      offscreen: true,
    },
  })

  try {
    previewWindow.webContents.setAudioMuted(true)
    await fsp.writeFile(captureHtmlPath, captureHtml, 'utf8')
    await previewWindow.loadURL(pathToFileURL(captureHtmlPath).toString())
    await waitForPdfDocumentToSettle(previewWindow.webContents)
    const image = await previewWindow.webContents.capturePage({ x: 0, y: 0, width, height })
    if (image.isEmpty()) {
      throw new Error('Captured task preview image was empty.')
    }

    const encoded = encodeWorkflowPreviewImageForCodexContext(image)
    return {
      dataUrl: encoded.dataUrl,
      mimeType: encoded.mimeType,
      width: encoded.width,
      height: encoded.height,
      byteSize: encoded.byteSize,
      capturedAt: new Date().toISOString(),
    }
  } finally {
    await fsp.unlink(captureHtmlPath).catch(() => {})
    if (!previewWindow.isDestroyed()) {
      previewWindow.destroy()
    }
  }
}

async function resetAiRuntime() {
  endChatGptInferenceSession()
  await stopActiveCodexRunsForAiConnectionChange()
  clearCodexRuntimeReadiness('ai-connection-changed')
  teardownCodexClaudeProxy()
  teardownCodexAppServer()
}

async function refreshAiAfterKeyChange(provider) {
  if (settings.aiConnection.providerId === provider) await resetAiRuntime()
}

async function configureAiConnection(payload) {
  const providerId = payload?.providerId
  if (!['marble', 'openai', 'claude'].includes(providerId)) {
    throw new Error('Choose ChatGPT, an OpenAI API key, or a Claude API key.')
  }
  const previousNamespace = getLegacyProviderScopedSessionNamespace(getAiConnectionSummary())
  if (providerId === 'marble') {
    if (!isChatGptConnected()) throw new Error(CHATGPT_REAUTH_REQUIRED_ERROR)
    await refreshChatGptModels()
  } else {
    cancelChatGptLogin()
    const key = payload.apiKey?.trim()
    if (key) await setProviderKey(providerId, key)
    if (!getProviderKey(providerId)) throw new Error('An API key is required.')
  }

  await resetAiRuntime()
  settings.aiConnection.providerId = providerId
  if (providerId === 'claude' && payload.model?.trim()) {
    settings.aiConnection.claudeModel = payload.model.trim()
  }
  await saveSettings()
  if (providerId === 'openai') {
    await syncMarbleOwnedMcpConfigViaAppServer()
  }
  await copyStoredSessionIdsIntoCurrentNamespace(settings.currentWorkspaceRoot, [previousNamespace])
  return getBootstrapPayload()
}

function extractOpenAiApiErrorMessage(payload) {
  if (
    payload &&
    typeof payload === 'object' &&
    payload.error &&
    typeof payload.error === 'object' &&
    typeof payload.error.message === 'string'
  ) {
    const message = payload.error.message.trim()
    if (message) {
      return message
    }
  }

  return null
}

async function testOpenAiApiConnection(payload) {
  const apiKey =
    typeof payload?.apiKey === 'string' && payload.apiKey.trim()
      ? payload.apiKey.trim()
      : payload?.useStoredKey
        ? getProviderKey('openai') || ''
        : ''

  if (!apiKey) {
    throw new Error('OpenAI API key is required.')
  }

  if (/\s/.test(apiKey)) {
    throw new Error('OpenAI API key must not contain spaces.')
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 10000)

  let response

  try {
    response = await fetch(OPENAI_RESOURCE + '/models', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('OpenAI API connection test timed out.')
    }

    throw new Error(
      error instanceof Error ? error.message : 'Unable to reach the OpenAI API.',
    )
  } finally {
    clearTimeout(timeoutId)
  }

  let responseJson = null
  let responseText = ''
  const contentType = response.headers.get('content-type') || ''

  if (contentType.includes('application/json')) {
    try {
      responseJson = await response.json()
    } catch {
      responseJson = null
    }
  } else {
    try {
      responseText = (await response.text()).trim()
    } catch {
      responseText = ''
    }
  }

  if (!response.ok) {
    const apiMessage =
      extractOpenAiApiErrorMessage(responseJson) ||
      responseText ||
      response.statusText ||
      'Unknown OpenAI API error.'

    throw new Error(`OpenAI API request failed (${response.status}): ${apiMessage}`)
  }

  return {
    message: 'OpenAI API key is working.',
  }
}

function normalizeStoredSessionTransport(value) {
  if (value === CODEX_SESSION_TRANSPORT_APP_SERVER || value === CODEX_SESSION_TRANSPORT_EXEC) {
    return value
  }

  return null
}

function buildStoredSessionPayload(sessionId, options = {}) {
  const transport = normalizeStoredSessionTransport(options.transport)
  return {
    schemaVersion: CODEX_SESSION_STORE_SCHEMA_VERSION,
    sessionId,
    ...(transport ? { transport } : {}),
  }
}

async function readStoredSessionRecordFromNamespace(workspaceRoot, sessionKey, namespace) {
  try {
    const raw = await fsp.readFile(
      getWorkspaceScopedSessionPath(workspaceRoot, sessionKey, { namespace }),
      'utf8',
    )
    const parsed = JSON.parse(raw)
    const sessionId =
      typeof parsed.sessionId === 'string' && parsed.sessionId.trim()
        ? parsed.sessionId.trim()
        : null
    if (!sessionId) {
      return null
    }

    const transport = normalizeStoredSessionTransport(parsed.transport)
    return {
      sessionId,
      transport,
      namespace,
      schemaVersion: Number.isInteger(parsed.schemaVersion) ? parsed.schemaVersion : null,
      legacyFormat: !transport,
    }
  } catch {
    return null
  }
}

async function copyStoredSessionIdsIntoCurrentNamespace(workspaceRoot, sourceNamespaces) {
  if (!workspaceRoot) {
    return 0
  }

  const targetNamespace = getSessionNamespace()
  const targetPrefix = getWorkspaceScopedSessionPrefix(workspaceRoot, targetNamespace)
  const sessionsDirectory = path.join(app.getPath('userData'), 'codex-sessions')
  const entries = await fsp.readdir(sessionsDirectory, { withFileTypes: true }).catch(() => [])
  const uniqueSourceNamespaces = [
    ...new Set(
      sourceNamespaces.filter(
        (namespace) => typeof namespace === 'string' && namespace.trim(),
      ),
    ),
  ]

  let copiedCount = 0
  for (const sourceNamespace of uniqueSourceNamespaces) {
    if (sourceNamespace === targetNamespace) {
      continue
    }

    const sourcePrefix = getWorkspaceScopedSessionPrefix(workspaceRoot, sourceNamespace)
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.startsWith(sourcePrefix)) {
        continue
      }

      const targetName = `${targetPrefix}${entry.name.slice(sourcePrefix.length)}`
      const sourcePath = path.join(sessionsDirectory, entry.name)
      const targetPath = path.join(sessionsDirectory, targetName)
      const targetExists = await fsp.stat(targetPath).then(() => true, () => false)
      if (targetExists) {
        continue
      }

      await fsp.copyFile(sourcePath, targetPath)
      copiedCount += 1
    }
  }

  if (copiedCount > 0) {
    console.info('[codex] copied legacy session ids into current namespace.', {
      workspaceRoot,
      copiedCount,
    })
  }

  return copiedCount
}

async function readStoredSessionRecord(workspaceRoot, sessionKey = null) {
  const currentNamespace = getSessionNamespace()
  const currentSessionRecord = await readStoredSessionRecordFromNamespace(
    workspaceRoot,
    sessionKey,
    currentNamespace,
  )
  if (currentSessionRecord) {
    return currentSessionRecord
  }

  await copyStoredSessionIdsIntoCurrentNamespace(workspaceRoot, [
    getLegacyProviderScopedSessionNamespace(),
  ])

  return await readStoredSessionRecordFromNamespace(workspaceRoot, sessionKey, currentNamespace)
}

async function readStoredSessionId(workspaceRoot, sessionKey = null) {
  const sessionRecord = await readStoredSessionRecord(workspaceRoot, sessionKey)
  return sessionRecord?.sessionId || null
}

function extractAppServerThreadIdFromRunLogEntry(entry) {
  if (!entry || typeof entry !== 'object') {
    return ''
  }

  const event = entry.event && typeof entry.event === 'object' ? entry.event : null
  const parsed = event?.parsed && typeof event.parsed === 'object' ? event.parsed : null
  const params = parsed?.params && typeof parsed.params === 'object' ? parsed.params : null
  const threadId = params && typeof params.threadId === 'string' ? params.threadId.trim() : ''

  return parsed?.method === 'turn/started' ? threadId : ''
}

async function readAppServerThreadIdFromRunLogFile(logPath, options = {}) {
  const raw = await fsp.readFile(logPath, 'utf8').catch(() => '')
  if (!raw) {
    return null
  }

  const expectedWorkspaceRoot =
    typeof options.workspaceRoot === 'string' ? options.workspaceRoot : ''
  const expectedLaneId = typeof options.laneId === 'string' ? options.laneId : ''
  const requireLaneMatch = options.requireLaneMatch === true

  for (const line of raw.split(/\r?\n/)) {
    const entry = parseJsonLine(line)
    if (!entry || typeof entry !== 'object') {
      continue
    }

    if (expectedWorkspaceRoot && entry.workspaceRoot !== expectedWorkspaceRoot) {
      continue
    }

    if (requireLaneMatch && expectedLaneId && entry.laneId !== expectedLaneId) {
      continue
    }

    const threadId = extractAppServerThreadIdFromRunLogEntry(entry)
    if (threadId) {
      return threadId
    }
  }

  return null
}

async function recoverAppServerThreadIdFromRunLogs(workspaceRoot, laneId) {
  const normalizedLaneId = typeof laneId === 'string' ? laneId.trim() : ''
  if (!workspaceRoot || !normalizedLaneId) {
    return null
  }

  const directThreadId = await readAppServerThreadIdFromRunLogFile(
    getCodexRunLogPath(normalizedLaneId),
    {
      workspaceRoot,
    },
  )
  if (directThreadId) {
    return directThreadId
  }

  const directBackupThreadId = await readAppServerThreadIdFromRunLogFile(
    `${getCodexRunLogPath(normalizedLaneId)}.1`,
    {
      workspaceRoot,
    },
  )
  if (directBackupThreadId) {
    return directBackupThreadId
  }

  const logsDirectory = getCodexRunLogsDirectoryPath()
  const entries = await fsp.readdir(logsDirectory, { withFileTypes: true }).catch(() => [])
  const filesWithStats = await Promise.all(
    entries
      .filter(
        (entry) =>
          entry.isFile() && (entry.name.endsWith('.jsonl') || entry.name.endsWith('.jsonl.1')),
      )
      .map(async (entry) => {
        const filePath = path.join(logsDirectory, entry.name)
        const stat = await fsp.stat(filePath).catch(() => null)
        return stat ? { filePath, mtimeMs: stat.mtimeMs } : null
      }),
  )

  const candidateFiles = filesWithStats
    .filter((entry) => entry !== null)
    .sort((left, right) => right.mtimeMs - left.mtimeMs)
    .slice(0, 250)

  for (const candidate of candidateFiles) {
    const threadId = await readAppServerThreadIdFromRunLogFile(candidate.filePath, {
      workspaceRoot,
      laneId: normalizedLaneId,
      requireLaneMatch: true,
    })
    if (threadId) {
      return threadId
    }
  }

  return null
}

async function writeStoredSessionId(workspaceRoot, sessionId, sessionKey = null, options = {}) {
  const sessionPath = getWorkspaceScopedSessionPath(workspaceRoot, sessionKey)
  await fsp.mkdir(path.dirname(sessionPath), { recursive: true })
  await fsp.writeFile(
    sessionPath,
    JSON.stringify(buildStoredSessionPayload(sessionId, options), null, 2),
    'utf8',
  )
}

async function persistRunSessionBeforeStop(runContext, workspaceRoot, sessionKey = null) {
  const sessionId =
    typeof runContext?.threadId === 'string' && runContext.threadId.trim()
      ? runContext.threadId.trim()
      : ''

  if (!workspaceRoot || !sessionId) {
    return
  }

  try {
    await runContext.sessionPersistPromise
  } catch {
    // The direct write below makes the next run independent of an earlier async write.
  }

  await writeStoredSessionId(workspaceRoot, sessionId, sessionKey, {
    transport: runContext?.codexTransport,
  })
}

async function persistActiveLaneSessionBeforeStop(runContext, workspaceRoot, laneId) {
  if (!laneId) {
    return
  }

  await persistRunSessionBeforeStop(runContext, workspaceRoot, laneId)
}

async function persistActiveRunSessionBeforeStop(runContext) {
  const sessionKey =
    typeof runContext?.laneId === 'string' && runContext.laneId.trim()
      ? runContext.laneId.trim()
      : null

  await persistRunSessionBeforeStop(runContext, runContext?.workspaceRoot, sessionKey)
}

async function resetStoredSessionId(workspaceRoot, sessionKey = null) {
  try {
    await fsp.unlink(getWorkspaceScopedSessionPath(workspaceRoot, sessionKey))
  } catch {
    // Ignore missing session files.
  }
}

async function resetStoredSessionIdsForWorkspace(workspaceRoot) {
  const sessionsDirectory = path.join(app.getPath('userData'), 'codex-sessions')
  const sessionPrefix = buildCodexSessionWorkspacePrefix(workspaceRoot)
  const entries = await fsp.readdir(sessionsDirectory, { withFileTypes: true }).catch(() => [])

  await Promise.all(
    entries
      .filter((entry) => entry.isFile() && entry.name.startsWith(sessionPrefix))
      .map((entry) => fsp.unlink(path.join(sessionsDirectory, entry.name)).catch(() => {})),
  )
}

async function deleteStoredThreadSession(workspaceRoot, threadId) {
  const normalizedThreadId = typeof threadId === 'string' ? threadId.trim() : ''
  if (!normalizedThreadId) {
    throw new Error('Thread identifier is required.')
  }

  const activeIsolatedLaneRun = Array.from(isolatedCodexRuns.values()).find(
    (runContext) =>
      runContext.workspaceRoot === workspaceRoot && runContext.laneId === normalizedThreadId,
  )
  const activeAppServerLaneRun = activeAppServerRunsByLaneId.get(normalizedThreadId) || null
  const pendingResetKey = getLaneSessionResetKey(workspaceRoot, normalizedThreadId)

  if (activeIsolatedLaneRun) {
    pendingLaneSessionResets.add(pendingResetKey)
  }

  if (activeIsolatedLaneRun || activeAppServerLaneRun) {
    await stopCodexRun(normalizedThreadId)
  }

  try {
    await resetStoredSessionId(workspaceRoot, normalizedThreadId)
  } finally {
    if (!activeIsolatedLaneRun) {
      pendingLaneSessionResets.delete(pendingResetKey)
    }
  }
}

async function collectSessionFiles(directory) {
  const collected = []

  async function walk(currentDirectory) {
    const entries = await fsp
      .readdir(currentDirectory, { withFileTypes: true })
      .catch(() => [])

    for (const entry of entries) {
      const fullPath = path.join(currentDirectory, entry.name)

      if (entry.isDirectory()) {
        await walk(fullPath)
        continue
      }

      if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        collected.push(fullPath)
      }
    }
  }

  await walk(directory)
  return collected
}

async function captureLatestCodexSessionId() {
  const sessionsDirectory = path.join(getCodexHomePath(), 'sessions')
  const files = await collectSessionFiles(sessionsDirectory)

  if (files.length === 0) {
    return null
  }

  const withStats = await Promise.all(
    files.map(async (filePath) => ({
      filePath,
      stats: await fsp.stat(filePath),
    })),
  )

  withStats.sort((left, right) => right.stats.mtimeMs - left.stats.mtimeMs)
  const latest = withStats[0]?.filePath

  if (!latest) {
    return null
  }

  const match = latest.match(/([0-9a-fA-F-]{36})\.jsonl$/)
  return match ? match[1] : null
}

function parseJsonLine(line) {
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}

function formatCodexCommandPreviewArg(value, index, args) {
  if (
    typeof value === 'string' &&
    (args[index - 1] === '-c' || args[index - 1] === '--config')
  ) {
    const separatorIndex = value.indexOf('=')
    const configKey = separatorIndex >= 0 ? value.slice(0, separatorIndex) : ''
    if (configKey === 'developer_instructions') {
      return JSON.stringify('developer_instructions=<instructions omitted>')
    }
  }

  if (
    typeof value === 'string' &&
    marbleApiGateway?.baseUrl &&
    value.includes(marbleApiGateway.baseUrl)
  ) {
    return JSON.stringify(
      value.replaceAll(marbleApiGateway.baseUrl, 'http://127.0.0.1:<marble-api-gateway>'),
    )
  }

  return JSON.stringify(value)
}

function buildCodexCommandPreview(binaryPath, args) {
  return [
    binaryPath,
    ...args.map((value, index) => formatCodexCommandPreviewArg(value, index, args)),
  ].join(' ')
}

function getMarbleSystemPrompt() {
  if (cachedMarbleSystemPrompt !== null) {
    return cachedMarbleSystemPrompt
  }

  let promptTemplate
  try {
    promptTemplate = fs.readFileSync(MARBLE_SYSTEM_PROMPT_PATH, 'utf8').trim()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`Failed to read Marble system prompt at ${MARBLE_SYSTEM_PROMPT_PATH}: ${message}`)
  }

  if (!promptTemplate) {
    throw new Error(`Marble system prompt is empty: ${MARBLE_SYSTEM_PROMPT_PATH}`)
  }

  const prompt = insertBusinessGoalJudgmentPrompt(promptTemplate)

  cachedMarbleSystemPrompt = prompt
  console.info('[codex] System prompt loaded from file.', {
    path: MARBLE_SYSTEM_PROMPT_PATH,
    length: prompt.length,
  })

  return cachedMarbleSystemPrompt
}

function normalizeCodexRunMode(runMode) {
  return VALID_CODEX_RUN_MODES.includes(runMode) ? runMode : 'chat'
}

function buildCodexDeveloperInstructions() {
  return `${getMarbleSystemPrompt()}\n\n${buildUserTimeContext()}`
}

function buildCodexTomlString(value) {
  return JSON.stringify(String(value))
}

function buildCodexDeveloperInstructionArgs() {
  return [
    '-c',
    `developer_instructions=${buildCodexTomlString(buildCodexDeveloperInstructions())}`,
  ]
}

function normalizeHiddenRunContext(hiddenContext) {
  return typeof hiddenContext === 'string' ? hiddenContext.trim() : ''
}

const CODEX_HIDDEN_IMAGE_LIMIT = 16
const CODEX_HIDDEN_IMAGE_DATA_URL_PATTERN = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i

function normalizeCodexHiddenImageMimeType(value) {
  const mimeType = typeof value === 'string' ? value.toLowerCase() : ''
  return mimeType === 'image/jpg' ? 'image/jpeg' : mimeType
}

function getBase64ByteSize(value) {
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((value.length * 3) / 4) - padding)
}

function normalizeOptionalPositiveNumber(value) {
  return Number.isFinite(value) && value > 0 ? value : undefined
}

function normalizeOptionalImageString(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function normalizeHiddenRunImages(hiddenImages) {
  if (!Array.isArray(hiddenImages)) {
    return []
  }

  const images = []
  for (const image of hiddenImages) {
    if (images.length >= CODEX_HIDDEN_IMAGE_LIMIT) {
      break
    }

    const dataUrl = typeof image?.dataUrl === 'string' ? image.dataUrl.trim() : ''
    const match = dataUrl.match(CODEX_HIDDEN_IMAGE_DATA_URL_PATTERN)
    if (!match) {
      continue
    }

    const mimeType = normalizeCodexHiddenImageMimeType(match[1])
    images.push({
      attachmentIndex: images.length + 1,
      dataUrl,
      displayName: normalizeOptionalImageString(image?.displayName),
      mimeType,
      width: normalizeOptionalPositiveNumber(image?.width),
      height: normalizeOptionalPositiveNumber(image?.height),
      byteSize: getBase64ByteSize(match[2]),
      capturedAt: typeof image?.capturedAt === 'string' ? image.capturedAt : undefined,
      source: normalizeOptionalImageString(image?.source),
      path: normalizeOptionalImageString(image?.path),
    })
  }

  return images
}

function getCodexInputImageExtension(mimeType) {
  switch (mimeType) {
    case 'image/png':
      return 'png'
    case 'image/webp':
      return 'webp'
    default:
      return 'jpg'
  }
}

async function writeCodexInputImagesToTempFiles(runId, images) {
  const imagePaths = []

  for (let index = 0; index < images.length; index += 1) {
    const image = images[index]
    const match = image.dataUrl.match(CODEX_HIDDEN_IMAGE_DATA_URL_PATTERN)
    if (!match) {
      continue
    }

    const extension = getCodexInputImageExtension(image.mimeType)
    const imagePath = path.join(os.tmpdir(), `marbleos-codex-input-${runId}-${index}.${extension}`)
    await fsp.writeFile(imagePath, Buffer.from(match[2], 'base64'))
    imagePaths.push(imagePath)
  }

  return imagePaths
}

function isPastedCodexRunImage(image) {
  return (
    image &&
    image.source === PASTED_CHAT_IMAGE_SOURCE &&
    typeof image.path === 'string' &&
    image.path.trim()
  )
}

function formatCodexPastedImageDetails(image) {
  const details = [
    image.displayName ? `name: ${image.displayName}` : null,
    image.mimeType ? `mime_type: ${image.mimeType}` : null,
    image.width && image.height ? `size: ${image.width}x${image.height}` : null,
    image.byteSize ? `bytes: ${image.byteSize}` : null,
  ].filter(Boolean)

  return details.length > 0 ? details.join(', ') : ''
}

function buildCodexPastedImageCaption(image) {
  const attachmentIndex = Number.isFinite(image?.attachmentIndex)
    ? image.attachmentIndex
    : 1
  const details = formatCodexPastedImageDetails(image)
  return [
    `Pasted image ${attachmentIndex}:`,
    ...(details ? [details] : []),
    `path: ${image.path}`,
  ].join('\n')
}

function buildCodexPastedImageExecManifest(images) {
  const pastedImages = Array.isArray(images)
    ? images.filter((image) => isPastedCodexRunImage(image))
    : []

  if (pastedImages.length === 0) {
    return ''
  }

  return [
    'Pasted image attachments:',
    'Each numbered pasted image below maps to the attached image input with the same number.',
    ...pastedImages.map((image) => buildCodexPastedImageCaption(image)),
  ].join('\n')
}

function buildCodexRunHiddenContext(hiddenContext, indexedImages, options = {}) {
  return [
    normalizeHiddenRunContext(hiddenContext),
    options.includePastedImageManifest === true
      ? normalizeHiddenRunContext(buildCodexPastedImageExecManifest(indexedImages))
      : '',
    options.includeGlobalConnectionContext === false || !hasComposioKey()
      ? ''
      : managedComposioTurnContext.build(),
    options.includeGlobalConnectionContext === false || !getProviderKey('apify')
      ? ''
      : buildConnectedApifyActorsPrompt(settings.connectedApifyActors),
  ]
    .filter(Boolean)
    .join('\n\n')
}

function buildCodexExecImageArgs(imagePaths) {
  return (Array.isArray(imagePaths) ? imagePaths : []).flatMap((imagePath) => [
    '--image',
    imagePath,
  ])
}

function buildCodexExecPromptArgs({ existingSessionId, imageArgs, prompt }) {
  const hasImages = Array.isArray(imageArgs) && imageArgs.length > 0

  if (existingSessionId) {
    return hasImages
      ? ['resume', ...imageArgs, '--', existingSessionId, prompt]
      : ['resume', existingSessionId, prompt]
  }

  return hasImages ? [...imageArgs, '--', prompt] : [prompt]
}

async function cleanupTempFiles(filePaths) {
  await Promise.all(
    (Array.isArray(filePaths) ? filePaths : []).map((filePath) =>
      fsp.unlink(filePath).catch(() => {}),
    ),
  )
}

function buildCodexTurnPromptParts(prompt, options = {}) {
  const trimmedPrompt = rewriteKnownBuiltinToolNamesInPrompt(prompt)
  const memoryRunContext = options.includeWorkspaceMemory === false
    ? ''
    : buildMemoryHiddenRunContext(
        getMarbleMemoryForWorkspace(options.workspaceRoot).context,
      )
  const hiddenRunContext = [
    memoryRunContext,
    normalizeHiddenRunContext(options.hiddenContext),
  ]
    .filter(Boolean)
    .join('\n\n')
  const runMode = normalizeCodexRunMode(options.runMode)
  const sandboxMode = VALID_SANDBOX_MODES.includes(options.sandboxMode)
    ? options.sandboxMode
    : DEFAULT_SANDBOX_MODE
  const builtinGroupIds = options.useExactBuiltinGroupIds === true
    ? normalizeBuiltinPromptGroupIds(options.builtinGroupIds)
    : normalizeBuiltinPromptGroupIdsForPrompt(
        options.builtinGroupIds,
        trimmedPrompt,
      )
  const outputDirectoryRelativePath = normalizeTaskOutputDirectoryRelativePath(
    options.outputDirectoryRelativePath,
  )
  const tmpDirectoryRelativePath = outputDirectoryRelativePath
    ? buildTaskTmpDirectoryRelativePath(outputDirectoryRelativePath)
    : ''
  const builtinCapabilityContext = buildBuiltinCapabilityPromptContext({
    groupIds: availableProviderTools(builtinGroupIds),
    sandboxMode,
  })

  const contextText = [
    'Run context:',
    `- sandbox_mode: ${sandboxMode}`,
    ...(outputDirectoryRelativePath
      ? [`- output_directory: ${outputDirectoryRelativePath}`]
      : []),
    ...(tmpDirectoryRelativePath
      ? [`- tmp_directory: ${tmpDirectoryRelativePath}`]
      : []),
    '',
    ...(builtinCapabilityContext ? [builtinCapabilityContext, ''] : []),
    ...(hiddenRunContext
      ? [
          'Hidden context:',
          'This context is not visible or editable in the Marble UI. Use it only to execute the user request more accurately.',
          hiddenRunContext,
          '',
        ]
      : []),
  ].join('\n')

  return {
    contextText,
    userRequestText: ['User request:', trimmedPrompt].join('\n'),
  }
}

function buildCodexTurnTextPrompt(prompt, options = {}) {
  const parts = buildCodexTurnPromptParts(prompt, options)
  return [parts.contextText, parts.userRequestText].join('\n')
}

async function prepareCodexTaskDirectories({
  workspaceRoot,
  outputDirectoryRelativePath,
  runId,
  runMode,
}) {
  const normalizedOutputDirectory = normalizeTaskOutputDirectoryRelativePath(
    outputDirectoryRelativePath,
  )
  if (!workspaceRoot || !normalizedOutputDirectory) {
    return {
      outputDirectoryRelativePath: null,
      tmpDirectoryRelativePath: null,
    }
  }

  const tmpDirectoryRelativePath = buildTaskTmpDirectoryRelativePath(
    normalizedOutputDirectory,
  )
  const outputDirectoryAbsolutePath = ensureInsideWorkspace(
    workspaceRoot,
    normalizedOutputDirectory,
  )
  const tmpDirectoryAbsolutePath = ensureInsideWorkspace(
    workspaceRoot,
    tmpDirectoryRelativePath,
  )

  await fsp.mkdir(outputDirectoryAbsolutePath, { recursive: true })
  await fsp.mkdir(tmpDirectoryAbsolutePath, { recursive: true })
  console.info('[codex] prepared task directories.', {
    runId,
    runMode,
    outputDirectoryRelativePath: normalizedOutputDirectory,
    tmpDirectoryRelativePath,
  })

  return {
    outputDirectoryRelativePath: normalizedOutputDirectory,
    tmpDirectoryRelativePath,
  }
}

function buildCodexExecCommandPreview(binaryPath, args) {
  return buildCodexCommandPreview(binaryPath, args)
}

function buildCodexProfileArgs() {
  if (!CODEX_PROFILE_OVERRIDE) {
    return []
  }

  return ['--profile', CODEX_PROFILE_OVERRIDE]
}

function buildCodexModelArgs(aiConnection = getAiConnectionSummary()) {
  const model = resolveCodexAppServerModel(aiConnection)
  return model ? ['-m', model] : []
}

function isGptAiConnection(aiConnection = getAiConnectionSummary()) {
  return (
    aiConnection.providerId === 'marble' ||
    aiConnection.providerId === 'openai'
  )
}

function buildCodexReasoningEffortArgs(aiConnection = getAiConnectionSummary()) {
  if (!isGptAiConnection(aiConnection)) {
    return []
  }

  return [
    '-c',
    `model_reasoning_effort=${buildCodexTomlString(settings.reasoningEffort)}`,
  ]
}

function resolveCodexAppServerModel(aiConnection = getAiConnectionSummary()) {
  if (aiConnection.providerId === 'marble') {
    return resolveChatGptCodexModel()
  }

  if (aiConnection.providerId === 'openai') {
    return DEFAULT_OPENAI_CODEX_MODEL
  }

  if (aiConnection.providerId === 'claude') {
    return resolveCodexClaudeModel(aiConnection)
  }

  return null
}

function resolveCodexAppServerModelProvider(aiConnection = getAiConnectionSummary()) {
  if (aiConnection.providerId === 'marble') return CHATGPT_PLAN_PROVIDER_ID
  if (aiConnection.providerId === 'openai') return OPENAI_KEY_PROVIDER_ID
  if (aiConnection.providerId === 'claude') return CLAUDE_PROXY_CODEX_PROVIDER_ID
  return null
}

function buildCodexGlobalArgs() {
  return [
    ...buildCodexProfileArgs(),
    '-c', 'mcp_oauth_credentials_store="file"',
    '-c', 'shell_environment_policy.exclude=["MARBLE_CHATGPT_PROXY_TOKEN","OPENAI_API_KEY","ANTHROPIC_API_KEY"]',
  ]
}

function resolveCodexClaudeModel(aiConnection = getAiConnectionSummary()) {
  if (aiConnection.providerId === 'claude') {
    return getStoredClaudeModel()
  }

  return DEFAULT_CLAUDE_PROXY_MODEL
}

function normalizeCodexOpenAiCompatibleBaseUrl(rawValue, label = 'Provider URL') {
  const trimmed = typeof rawValue === 'string' ? rawValue.trim() : ''
  if (!trimmed) {
    return null
  }

  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`${label} is invalid: ${trimmed}`)
  }

  parsed.hash = ''
  parsed.search = ''
  const normalizedPath = parsed.pathname.replace(/\/+$/, '')
  parsed.pathname = normalizedPath.endsWith('/v1') ? normalizedPath || '/v1' : `${normalizedPath}/v1`

  return parsed.toString().replace(/\/$/, '')
}

function normalizeCodexClaudeProxyBaseUrl(rawValue) {
  return normalizeCodexOpenAiCompatibleBaseUrl(rawValue, 'Claude proxy URL')
}

function getCodexAuthFingerprint(aiConnection) {
  if (!aiConnection.providerId || aiConnection.providerId === 'marble') return ''
  const key = getProviderKey(aiConnection.providerId)
  return key ? createHash('sha256').update(key).digest('hex') : ''
}

function buildCodexNetworkProxyAuthHeader(token) {
  return `Basic ${Buffer.from(`marbleos:${token}`, 'utf8').toString('base64')}`
}

function isCodexNetworkProxyAuthorized(state, req) {
  return req.headers['proxy-authorization'] === state.authHeader
}

function getCodexNetworkProxyStatusText(statusCode) {
  switch (statusCode) {
    case 400:
      return 'Bad Request'
    case 407:
      return 'Proxy Authentication Required'
    case 502:
      return 'Bad Gateway'
    default:
      return 'Proxy Error'
  }
}

function sendCodexNetworkProxyHttpError(res, statusCode, message, headers = {}) {
  res.writeHead(statusCode, {
    'content-type': 'text/plain; charset=utf-8',
    ...headers,
  })
  res.end(`${message}\n`)
}

function writeCodexNetworkProxySocketError(socket, statusCode, message, headers = {}) {
  if (socket.destroyed) {
    return
  }

  const statusText = getCodexNetworkProxyStatusText(statusCode)
  const headerLines = Object.entries({
    Connection: 'close',
    ...headers,
  }).map(([key, value]) => `${key}: ${value}`)
  socket.write(
    `HTTP/1.1 ${statusCode} ${statusText}\r\n${headerLines.join('\r\n')}\r\n\r\n${message}\n`,
    () => {
      socket.destroy()
    },
  )
}

function parseCodexNetworkProxyConnectTarget(rawTarget) {
  const normalizedTarget = typeof rawTarget === 'string' ? rawTarget.trim() : ''
  if (!normalizedTarget) {
    throw new Error('CONNECT target is required.')
  }

  const targetUrl = new URL(`http://${normalizedTarget}`)
  const port = Number(targetUrl.port)
  if (!targetUrl.hostname || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('CONNECT target must include a valid host and port.')
  }

  return {
    host: targetUrl.hostname.replace(/^\[(.*)\]$/, '$1'),
    port,
  }
}

function buildCodexNetworkProxyForwardHeaders(headers) {
  const forwardedHeaders = { ...headers }
  delete forwardedHeaders['proxy-authorization']
  delete forwardedHeaders['proxy-connection']
  delete forwardedHeaders.connection
  delete forwardedHeaders['keep-alive']
  delete forwardedHeaders.te
  delete forwardedHeaders.trailer
  delete forwardedHeaders['transfer-encoding']
  delete forwardedHeaders.upgrade
  return forwardedHeaders
}

function handleCodexNetworkProxyHttpRequest(state, req, res) {
  if (!isCodexNetworkProxyAuthorized(state, req)) {
    sendCodexNetworkProxyHttpError(
      res,
      407,
      'Proxy authentication is required.',
      {
        'Proxy-Authenticate': 'Basic realm="MarbleOS Codex"',
      },
    )
    return
  }

  let targetUrl
  try {
    targetUrl = new URL(req.url || '')
  } catch {
    sendCodexNetworkProxyHttpError(res, 400, 'Proxy request URL must be absolute.')
    return
  }

  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
    sendCodexNetworkProxyHttpError(res, 400, 'Proxy request URL must use http or https.')
    return
  }

  const upstreamClient = targetUrl.protocol === 'https:' ? https : http
  const upstreamReq = upstreamClient.request(
    {
      protocol: targetUrl.protocol,
      hostname: targetUrl.hostname,
      port: targetUrl.port || (targetUrl.protocol === 'https:' ? 443 : 80),
      method: req.method,
      path: `${targetUrl.pathname}${targetUrl.search}`,
      headers: buildCodexNetworkProxyForwardHeaders(req.headers),
    },
    (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers)
      upstreamRes.pipe(res)
    },
  )

  upstreamReq.on('error', (error) => {
    if (res.headersSent) {
      res.destroy(error)
      return
    }

    sendCodexNetworkProxyHttpError(res, 502, 'Upstream request failed.')
  })

  req.pipe(upstreamReq)
}

function handleCodexNetworkProxyConnectRequest(state, req, clientSocket, head) {
  if (!isCodexNetworkProxyAuthorized(state, req)) {
    writeCodexNetworkProxySocketError(
      clientSocket,
      407,
      'Proxy authentication is required.',
      {
        'Proxy-Authenticate': 'Basic realm="MarbleOS Codex"',
      },
    )
    return
  }

  let target
  try {
    target = parseCodexNetworkProxyConnectTarget(req.url)
  } catch {
    writeCodexNetworkProxySocketError(
      clientSocket,
      400,
      'CONNECT target must include a valid host and port.',
    )
    return
  }

  const upstreamSocket = net.connect({
    host: target.host,
    port: target.port,
  })
  let connected = false

  upstreamSocket.on('connect', () => {
    connected = true
    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    if (head?.length) {
      upstreamSocket.write(head)
    }
    upstreamSocket.pipe(clientSocket)
    clientSocket.pipe(upstreamSocket)
  })

  upstreamSocket.on('error', () => {
    if (!connected) {
      writeCodexNetworkProxySocketError(
        clientSocket,
        502,
        'Unable to connect to upstream host.',
      )
      return
    }
    clientSocket.destroy()
  })

  clientSocket.on('error', () => {
    upstreamSocket.destroy()
  })
  clientSocket.on('close', () => {
    upstreamSocket.destroy()
  })
}

function clearCodexNetworkProxyState(state) {
  if (codexNetworkProxy !== state) {
    return false
  }

  codexNetworkProxy = null
  codexNetworkProxyStartPromise = null
  return true
}

function closeCodexNetworkProxyServerAfterError(state) {
  if (!state.server?.listening) {
    return
  }

  state.server.close((error) => {
    if (!error) {
      return
    }

    logMainError(error, {
      source: 'codex-network-proxy-close-error',
      message: '[codex-network-proxy] failed to close after server error',
      host: state.host,
      port: state.port,
    })
  })
}

async function startCodexNetworkProxy() {
  const token = randomUUID()
  const state = {
    server: null,
    host: CODEX_NETWORK_PROXY_HOST,
    port: null,
    proxyUrl: null,
    authHeader: buildCodexNetworkProxyAuthHeader(token),
  }

  const server = http.createServer((req, res) => {
    handleCodexNetworkProxyHttpRequest(state, req, res)
  })
  state.server = server

  server.on('connect', (req, clientSocket, head) => {
    handleCodexNetworkProxyConnectRequest(state, req, clientSocket, head)
  })
  server.on('clientError', (_error, socket) => {
    socket.destroy()
  })
  server.on('close', () => {
    if (!clearCodexNetworkProxyState(state)) {
      return
    }

    console.warn('[codex-network-proxy] closed unexpectedly; clearing state.', {
      host: state.host,
      port: state.port,
    })
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, CODEX_NETWORK_PROXY_HOST, () => {
      server.off('error', reject)
      server.on('error', (error) => {
        logMainError(error, {
          source: 'codex-network-proxy-error',
          message: '[codex-network-proxy] server error',
          host: state.host,
          port: state.port,
        })
        clearCodexNetworkProxyState(state)
        closeCodexNetworkProxyServerAfterError(state)
      })
      resolve()
    })
  })

  const address = server.address()
  if (!address || typeof address === 'string') {
    await new Promise((resolve) => {
      server.close(() => resolve())
    })
    throw new Error('Codex network proxy did not return a TCP address.')
  }

  state.port = address.port
  state.proxyUrl =
    `http://marbleos:${encodeURIComponent(token)}@${CODEX_NETWORK_PROXY_HOST}:${address.port}`
  codexNetworkProxy = state
  console.info('[codex-network-proxy] started.', {
    host: state.host,
    port: state.port,
  })
  return state
}

async function ensureCodexNetworkProxy() {
  if (codexNetworkProxy?.proxyUrl) {
    return codexNetworkProxy
  }

  if (codexNetworkProxyStartPromise) {
    return await codexNetworkProxyStartPromise
  }

  codexNetworkProxyStartPromise = startCodexNetworkProxy()
  try {
    return await codexNetworkProxyStartPromise
  } finally {
    codexNetworkProxyStartPromise = null
  }
}

async function stopCodexNetworkProxy() {
  const state = codexNetworkProxy
  codexNetworkProxy = null
  codexNetworkProxyStartPromise = null

  if (!state?.server) {
    return
  }

  await new Promise((resolve) => {
    state.server.close(() => resolve())
  })
}

function getCodexNetworkProxyUrlForSpawn() {
  if (!codexNetworkProxy?.proxyUrl) {
    throw new Error('Codex network proxy is not ready.')
  }

  return codexNetworkProxy.proxyUrl
}

function getWindowsSystemRoot() {
  return (
    process.env.SystemRoot ||
    process.env.SYSTEMROOT ||
    process.env.windir ||
    process.env.WINDIR ||
    'C:\\Windows'
  )
}

function getCodexSpawnPathEntries() {
  const codexStatus = getCodexStatus()
  const usesDevelopmentOverride = !app.isPackaged && codexStatus.source === 'env'
  return buildCodexRuntimeSpawnPathEntries({
    isPackaged: app.isPackaged,
    platform: process.platform,
    systemRoot: getWindowsSystemRoot(),
    bundledToolchainBinPath: getBundledToolchainBinPath(),
    bundledCodexPath: getBundledCodexPath(),
    codexPath: usesDevelopmentOverride ? codexStatus.path : '',
    nodePath: usesDevelopmentOverride ? resolveExecutableWithFallbacks('node') : '',
    dirname: path.dirname,
  })
}

const widgetDemoMode = createWidgetDemoMode({ isPackaged: () => app.isPackaged, releaseChannel: getReleaseChannel() })

async function changeWidgetDemoMode(action, input) {
  const status = action === 'setInstructions'
    ? widgetDemoMode.setInstructions(input)
    : widgetDemoMode[action]()
  const runs = [...activeAppServerRunsByRunId.values()]
    .filter(run => WIDGET_DEMO_SURFACES.has(run.widgetSurface))
  await Promise.all(runs.map(run => stopCodexRun(run.runId, {
    completeSilently: true, finalizeImmediately: true,
  })))
  return status
}

function buildCodexSpawnEnv(aiConnection, chatGptProxyToken) {
  const openAiApiKey = aiConnection?.providerId === 'openai' ? getProviderKey('openai') : null
  const claudeApiKey = aiConnection?.providerId === 'claude' ? getProviderKey('claude') : null
  const proxyUrl = getCodexNetworkProxyUrlForSpawn()

  return buildHermeticCodexSpawnEnv({
    platform: process.platform,
    pathDelimiter: path.delimiter,
    hostEnv: process.env,
    homeDirectory: os.homedir(),
    tempDirectory: os.tmpdir(),
    systemRoot: getWindowsSystemRoot(),
    pathEntries: getCodexSpawnPathEntries(),
    codexHome: getCodexHomePath(),
    proxyUrl,
    noProxy: CODEX_NETWORK_PROXY_NO_PROXY,
    bundledNodePath: getBundledNodePath(),
    bundledPnpmPath: getBundledPnpmCliPath(),
    bundledPdfcpuPath: getBundledPdfcpuPath(),
    nodePackageCacheDir: getCodexNodePackageCacheDirectory(),
    nodeModulesPath: getCodexNodeModulesPath(),
    nodeRequireFrom: getCodexNodeRequireFromPath(),
    openAiApiKey,
    claudeApiKey,
    chatGptProxyToken,
  })
}

function spawnCodexProcess(codexPath, args, aiConnection, chatGptProxy, cwd, stdin) {
  const auth = chatGptProxy?.authorizeChild()
  try {
    const child = spawn(codexPath, args, buildBackgroundSpawnOptions({
      cwd,
      env: buildCodexSpawnEnv(aiConnection, auth?.capability),
      stdio: [stdin, 'pipe', 'pipe'],
    }))
    if (auth) child.once('close', auth.revoke)
    return child
  } catch (error) {
    auth?.revoke()
    throw error
  }
}

function shouldManagePackagedCodexAuth() {
  return !CODEX_HOME_OVERRIDE
}

function summarizeCodexRuntimeReadinessError(error) {
  if (!(error instanceof Error)) {
    return { message: String(error) }
  }

  return {
    name: error.name,
    message: error.message,
    code: typeof error.code === 'string' ? error.code : null,
    errno: typeof error.errno === 'number' ? error.errno : null,
    syscall: typeof error.syscall === 'string' ? error.syscall : null,
    path: typeof error.path === 'string' ? error.path : null,
    dest: typeof error.dest === 'string' ? error.dest : null,
  }
}

function normalizeCodexRuntimeReadinessMode(value) {
  return value === CODEX_RUNTIME_READINESS_COMMANDS
    ? CODEX_RUNTIME_READINESS_COMMANDS
    : CODEX_RUNTIME_READINESS_AUTH
}

function getCodexRuntimeWorkspaceRoot() {
  return typeof settings.currentWorkspaceRoot === 'string' &&
    settings.currentWorkspaceRoot.trim()
    ? path.resolve(settings.currentWorkspaceRoot.trim())
    : null
}

function buildCodexRuntimeReadinessKey() {
  return JSON.stringify({
    appVersion: app.getVersion(),
    codexHomePath: path.resolve(getCodexHomePath()),
    workspaceRoot: getCodexRuntimeWorkspaceRoot(),
  })
}

function getCodexRuntimeReadiness() {
  const key = buildCodexRuntimeReadinessKey()
  let readiness = codexRuntimeReadinessByKey.get(key)
  if (!readiness) {
    readiness = {
      key,
      workspaceRoot: getCodexRuntimeWorkspaceRoot(),
      codexHomePath: path.resolve(getCodexHomePath()),
      authReady: false,
      commandsReady: false,
      authPromise: null,
      commandsPromise: null,
      authError: null,
      commandsError: null,
    }
    codexRuntimeReadinessByKey.set(key, readiness)
  }
  return readiness
}

function logCodexRuntimeReadinessDiagnostic(event, payload = {}) {
  console.info(CODEX_RUNTIME_READINESS_LOG_MESSAGE, {
    event,
    ...payload,
  })
}

function buildCodexRuntimeReadinessDiagnosticBase(readiness, caller, mode) {
  return {
    readinessKey: readiness.key,
    workspaceRoot: readiness.workspaceRoot,
    codexHomePath: readiness.codexHomePath,
    caller,
    mode,
    pid: process.pid,
    platform: process.platform,
  }
}

function clearCodexRuntimeReadiness(reason) {
  if (codexRuntimeReadinessByKey.size === 0) {
    return
  }

  logCodexRuntimeReadinessDiagnostic('cleared', {
    reason,
    entryCount: codexRuntimeReadinessByKey.size,
  })
  codexRuntimeReadinessByKey.clear()
}

function logBundledCodexSkillSyncDiagnostic(entry) {
  console.info('[codex] bundled skill sync diagnostic.', entry)
}

async function ensureCodexRuntimeAuthReady(caller = 'codex-auth') {
  const readiness = getCodexRuntimeReadiness()
  const mode = CODEX_RUNTIME_READINESS_AUTH
  const diagnosticBase = buildCodexRuntimeReadinessDiagnosticBase(
    readiness,
    caller,
    mode,
  )

  if (readiness.authReady || readiness.commandsReady) {
    logCodexRuntimeReadinessDiagnostic('ready-reused', diagnosticBase)
    return readiness.authReady ? readiness.authResult : readiness.commandsResult
  }

  if (readiness.authPromise) {
    logCodexRuntimeReadinessDiagnostic('wait-existing', diagnosticBase)
    return await readiness.authPromise
  }

  const startedAt = Date.now()
  const setupPromise = (async () => {
    logCodexRuntimeReadinessDiagnostic('started', diagnosticBase)
    const codexHomePath = getCodexHomePath()
    await fsp.mkdir(codexHomePath, { recursive: true })

    if (shouldManagePackagedCodexAuth()) {
      await ensureManagedCodexCredentialStoreConfig(getCodexConfigPath())
    }

    const codexStatus = await ensureCodexRuntimeInstalled()
    const result = { codexStatus }
    readiness.authReady = true
    readiness.authResult = result
    readiness.authError = null
    logCodexRuntimeReadinessDiagnostic('ready', {
      ...diagnosticBase,
      durationMs: Date.now() - startedAt,
    })
    return result
  })()

  readiness.authPromise = setupPromise

  try {
    return await setupPromise
  } catch (error) {
    readiness.authReady = false
    readiness.authResult = null
    readiness.authError = summarizeCodexRuntimeReadinessError(error)
    logCodexRuntimeReadinessDiagnostic('failed', {
      ...diagnosticBase,
      durationMs: Date.now() - startedAt,
      error: readiness.authError,
    })
    throw error
  } finally {
    if (readiness.authPromise === setupPromise) {
      readiness.authPromise = null
    }
  }
}

async function ensureCodexRuntimeReadyForCommands(caller = 'codex-command') {
  const readiness = getCodexRuntimeReadiness()
  const mode = CODEX_RUNTIME_READINESS_COMMANDS
  const diagnosticBase = buildCodexRuntimeReadinessDiagnosticBase(
    readiness,
    caller,
    mode,
  )

  if (readiness.commandsReady) {
    logCodexRuntimeReadinessDiagnostic('ready-reused', diagnosticBase)
    return readiness.commandsResult
  }

  if (readiness.commandsPromise) {
    logCodexRuntimeReadinessDiagnostic('wait-existing', diagnosticBase)
    return await readiness.commandsPromise
  }

  const startedAt = Date.now()
  const setupPromise = (async () => {
    logCodexRuntimeReadinessDiagnostic('started', diagnosticBase)
    const authResult = await ensureCodexRuntimeAuthReady(caller)
    await ensureManagedCodexAuthState()
    await ensureBundledCodexSkillsReady(caller)
    await removeCodexPluginConfigSections()
    readiness.commandsReady = true
    readiness.commandsResult = authResult
    readiness.commandsError = null
    logCodexRuntimeReadinessDiagnostic('ready', {
      ...diagnosticBase,
      durationMs: Date.now() - startedAt,
    })
    return authResult
  })()

  readiness.commandsPromise = setupPromise

  try {
    return await setupPromise
  } catch (error) {
    readiness.commandsReady = false
    readiness.commandsResult = null
    readiness.commandsError = summarizeCodexRuntimeReadinessError(error)
    logCodexRuntimeReadinessDiagnostic('failed', {
      ...diagnosticBase,
      durationMs: Date.now() - startedAt,
      error: readiness.commandsError,
    })
    throw error
  } finally {
    if (readiness.commandsPromise === setupPromise) {
      readiness.commandsPromise = null
    }
  }
}

async function ensureCodexRuntimeReady(caller = 'codex-command', options = {}) {
  const mode = normalizeCodexRuntimeReadinessMode(options.mode)
  if (mode === CODEX_RUNTIME_READINESS_COMMANDS) {
    return await ensureCodexRuntimeReadyForCommands(caller)
  }
  return await ensureCodexRuntimeAuthReady(caller)
}

function warmCodexSkillsForCurrentWorkspace(caller = 'codex-skills-warmup') {
  const workspaceRoot = getEffectiveWorkspaceRoot()
  if (!workspaceRoot) {
    return
  }

  void (async () => {
    await ensureCodexAppServer(caller, {
      readinessMode: CODEX_RUNTIME_READINESS_COMMANDS,
    })
    const result = await requestCodexSkillsList(workspaceRoot)
    const entry = getSkillsListEntry(result, workspaceRoot)
    console.info('[codex] warmed skill list for workspace.', {
      caller,
      workspaceRoot,
      skillCount: getSkillsFromListEntry(entry).length,
      errorCount: getSkillListErrorMessages(entry).length,
    })
  })().catch((error) => {
    console.warn('[codex] skill list warmup failed.', {
      caller,
      workspaceRoot,
      message: error instanceof Error ? error.message : String(error),
    })
  })
}

async function ensureBundledCodexSkillsReady(caller = 'unknown') {
  const codexHomePath = getCodexHomePath()
  const sourceRoot = getBundledCodexSkillsPath()
  const skillNames = BUNDLED_CODEX_SKILL_NAMES
  await fsp.mkdir(codexHomePath, { recursive: true })
  await ensureBundledCodexSkills({
    codexHomePath,
    sourceRoot,
    skillNames,
    caller,
    logDiagnostic: logBundledCodexSkillSyncDiagnostic,
  })
}

function getProtectedCodexInstructionNames() {
  return new Set(BUNDLED_CODEX_SKILL_NAMES)
}

function logCodexUserInstructionWarning(entry) {
  console.warn('[codex] instruction discovery warning.', entry)
}

async function listUserInstructions() {
  const instructions = await listCodexUserInstructions({
    codexHomePath: getCodexHomePath(),
    protectedNames: getProtectedCodexInstructionNames(),
    logWarning: logCodexUserInstructionWarning,
  })

  console.info('[codex] instructions listed.', {
    count: instructions.length,
    skillNames: instructions.map((instruction) => instruction.skillName),
  })

  return instructions
}

function getSkillsListEntry(result, cwd) {
  const entries = Array.isArray(result?.data) ? result.data : []
  const cwdEntry = entries.find((entry) => entry?.cwd === cwd)
  if (!cwdEntry) {
    throw new Error('Codex did not return a skill list for the current workspace.')
  }
  return cwdEntry
}

function getSkillsFromListEntry(entry) {
  return Array.isArray(entry?.skills) ? entry.skills : []
}

function getSkillListErrorMessages(entry) {
  const errors = Array.isArray(entry?.errors) ? entry.errors : []
  return errors.map((error) => {
    if (typeof error?.message === 'string' && error.message) {
      return error.message
    }
    if (typeof error?.path === 'string' && error.path) {
      return `Codex could not read ${error.path}.`
    }
    return 'Codex could not read one skill.'
  })
}

function getCodexSkillDisplayName(skill) {
  const interfaceDisplayName = skill?.interface?.displayName
  if (typeof interfaceDisplayName === 'string' && interfaceDisplayName.trim()) {
    return interfaceDisplayName.trim()
  }

  const name = typeof skill?.name === 'string' ? skill.name : ''
  const spacedName = name.replaceAll('-', ' ').replaceAll('_', ' ')
  return spacedName ? spacedName[0].toUpperCase() + spacedName.slice(1) : name
}

function requestCodexSkillsList(cwd, forceReload = false) {
  return sendAppServerRequest('skills/list', {
    cwds: [cwd],
    forceReload,
  })
}

async function listCodexSkillsForCurrentWorkspace() {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace before listing instructions.')
  }

  await ensureCodexAppServer('codex:list-skills', {
    readinessMode: CODEX_RUNTIME_READINESS_COMMANDS,
  })
  const cwd = settings.currentWorkspaceRoot
  const result = await requestCodexSkillsList(cwd)
  const entry = getSkillsListEntry(result, cwd)
  const errors = getSkillListErrorMessages(entry)
  if (errors.length > 0) {
    console.warn('[codex] skill list contains errors.', {
      cwd,
      errors,
    })
  }

  const codexHomePath = getCodexHomePath()
  const protectedNames = getProtectedCodexInstructionNames()
  return getSkillsFromListEntry(entry)
    .filter(
      (skill) =>
        skill?.enabled === true &&
        isDirectCodexUserInstructionSkill(
          skill,
          codexHomePath,
          protectedNames,
        ),
    )
    .map((skill) => ({
      name: skill.name,
      displayName: getCodexSkillDisplayName(skill),
      description:
        typeof skill.description === 'string' ? skill.description : '',
    }))
    .sort((left, right) => left.displayName.localeCompare(right.displayName))
}

async function resolveCodexSkillInputItems(cwd, requestedSkillNames) {
  const names = Array.isArray(requestedSkillNames) ? requestedSkillNames : []
  if (names.length === 0) {
    return []
  }

  const result = await requestCodexSkillsList(cwd)
  const entry = getSkillsListEntry(result, cwd)
  const codexHomePath = getCodexHomePath()
  const protectedNames = getProtectedCodexInstructionNames()
  const userInstructionSkills = getSkillsFromListEntry(entry).filter((skill) =>
    isDirectCodexUserInstructionSkill(
      skill,
      codexHomePath,
      protectedNames,
    ),
  )
  const seenNames = new Set()

  return names.map((name) => {
    if (typeof name !== 'string' || name.length === 0) {
      throw new Error('A selected instruction has no Codex skill name.')
    }
    if (seenNames.has(name)) {
      throw new Error(`The instruction "${name}" was selected more than once.`)
    }
    seenNames.add(name)

    const matches = userInstructionSkills.filter((skill) => skill.name === name)
    if (matches.length === 0) {
      const skillListErrors = getSkillListErrorMessages(entry)
      const errorSuffix = skillListErrors.length > 0
        ? ` Codex also reported: ${skillListErrors.join(' ')}`
        : ''
      throw new Error(
        `The selected instruction "${name}" is not available in this workspace.${errorSuffix}`,
      )
    }
    if (matches.length > 1) {
      throw new Error(
        `More than one Codex skill is named "${name}". Rename one before using this instruction.`,
      )
    }

    const skill = matches[0]
    if (skill.enabled !== true) {
      throw new Error(`The selected instruction "${name}" is disabled.`)
    }
    if (typeof skill.path !== 'string' || skill.path.length === 0) {
      throw new Error(`Codex did not return a path for the instruction "${name}".`)
    }

    return {
      type: 'skill',
      name: skill.name,
      path: skill.path,
    }
  })
}

async function reloadCodexInstructions(reason, skillName) {
  await ensureCodexAppServer(`codex:instructions:${reason}`, {
    readinessMode: CODEX_RUNTIME_READINESS_AUTH,
  })

  const cwd = getCodexWorkingDirectory()
  const result = await requestCodexSkillsList(cwd, true)
  const skillNames = getSkillsFromListEntry(getSkillsListEntry(result, cwd))
    .map((skill) => (typeof skill?.name === 'string' ? skill.name : ''))
    .filter(Boolean)
  const visible = skillNames.includes(skillName)

  console.info('[codex] instruction skill list reloaded.', {
    reason,
    skillName,
    cwd,
    visible,
    skillCount: skillNames.length,
  })

  if ((reason === 'created' || reason === 'updated') && !visible) {
    throw new Error('Codex did not find the saved instructions after reloading its skill list.')
  }
}

async function createUserInstruction(payload) {
  const instruction = await createCodexUserInstruction({
    codexHomePath: getCodexHomePath(),
    instruction: payload,
    protectedNames: getProtectedCodexInstructionNames(),
  })

  console.info('[codex] instruction created.', { skillName: instruction.skillName })

  try {
    await reloadCodexInstructions('created', instruction.skillName)
  } catch (error) {
    throw new Error(
      `Instructions were created, but Codex could not reload them. ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
  }

  return instruction
}

async function updateUserInstruction(payload) {
  const instruction = await updateCodexUserInstruction({
    codexHomePath: getCodexHomePath(),
    skillName: payload?.skillName,
    instruction: payload,
    protectedNames: getProtectedCodexInstructionNames(),
  })

  console.info('[codex] instruction updated.', {
    previousSkillName: payload?.skillName,
    skillName: instruction.skillName,
  })

  try {
    await reloadCodexInstructions('updated', instruction.skillName)
  } catch (error) {
    throw new Error(
      `Instructions were updated, but Codex could not reload them. ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
  }

  return instruction
}

async function deleteUserInstruction(skillName) {
  const result = await deleteCodexUserInstruction({
    codexHomePath: getCodexHomePath(),
    skillName,
    protectedNames: getProtectedCodexInstructionNames(),
  })

  console.info('[codex] instruction deleted.', { skillName: result.skillName })

  try {
    await reloadCodexInstructions('deleted', result.skillName)
  } catch (error) {
    throw new Error(
      `Instructions were deleted, but Codex could not reload its skill list. ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
  }

  return result
}

async function ensureManagedCodexAuthState(aiConnection = getAiConnectionSummary()) {
  if (!shouldManagePackagedCodexAuth()) return false
  return ensureManagedCodexCredentialStoreConfig(getCodexConfigPath(), aiConnection)
}

async function ensureManagedCodexCredentialStoreConfig(
  configPath,
  aiConnection = getAiConnectionSummary(),
) {
  const managedSettings = new Map([
    [
      'model_verbosity',
      `model_verbosity = ${JSON.stringify(DEFAULT_CODEX_MODEL_VERBOSITY)}`,
    ],
    [
      'web_search',
      `web_search = ${JSON.stringify(getCodexWebSearchMode(aiConnection.providerId))}`,
    ],
  ])
  managedSettings.set(
    'mcp_oauth_credentials_store',
    'mcp_oauth_credentials_store = "file"',
  )
  let raw = ''

  try {
    raw = await fsp.readFile(configPath, 'utf8')
  } catch {
    raw = ''
  }

  const lines = raw ? raw.split(/\r?\n/) : []
  let changed = false

  for (const [key, line] of managedSettings.entries()) {
    const settingIndex = lines.findIndex((candidate) =>
      candidate.trim().startsWith(`${key} =`),
    )

    if (settingIndex !== -1) {
      if (lines[settingIndex].trim() === line) {
        continue
      }

      lines[settingIndex] = line
      changed = true
      continue
    }

    if (lines.length === 0 || (lines.length === 1 && lines[0] === '')) {
      lines.splice(0, lines.length, line, '')
    } else {
      lines.unshift(line, '')
    }
    changed = true
  }

  if (!changed) {
    return false
  }

  await fsp.mkdir(path.dirname(configPath), { recursive: true })
  await fsp.writeFile(configPath, `${lines.join('\n').replace(/\n*$/, '\n')}`, 'utf8')
  return true
}

function buildCodexClaudeProxyRuntimeKey(proxyPath, aiConnection = getAiConnectionSummary()) {
  return JSON.stringify({
    proxyPath,
    proxyModel: resolveCodexClaudeModel(aiConnection),
  })
}

function teardownCodexClaudeProxy(errorMessage) {
  if (!codexClaudeProxyClient) {
    return
  }

  const client = codexClaudeProxyClient
  codexClaudeProxyClient = null

  if (!client.readySettled && typeof client.rejectReady === 'function') {
    client.readySettled = true
    client.rejectReady(new Error(errorMessage || 'Codex Claude proxy disconnected.'))
  }

  logCodexClaudeProxy({
    direction: 'lifecycle',
    event: 'teardown',
    error: errorMessage || null,
  })

  if (!client.child.killed) {
    client.child.kill('SIGTERM')
  }
}

async function ensureCodexClaudeProxy(aiConnection = getAiConnectionSummary()) {
  if (aiConnection.providerId !== 'claude') {
    return null
  }

  const proxyPath = resolveCodexClaudeProxyPath()
  const runtimeKey = buildCodexClaudeProxyRuntimeKey(proxyPath, aiConnection)

  if (codexClaudeProxyClient && codexClaudeProxyClient.runtimeKey === runtimeKey) {
    await codexClaudeProxyClient.ready
    return {
      baseUrl: codexClaudeProxyClient.baseUrl,
      commandArgs: codexClaudeProxyClient.commandArgs,
      external: false,
    }
  }

  teardownCodexClaudeProxy()
  await ensureCodexNetworkProxy()

  const commandArgs = ['--listen', '127.0.0.1:0', '--default-model', resolveCodexClaudeModel(aiConnection)]
  const child = spawn(
    proxyPath,
    commandArgs,
    buildBackgroundSpawnOptions({
      cwd: getCodexWorkingDirectory(),
      env: buildCodexSpawnEnv(),
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  )

  logCodexClaudeProxy({
    direction: 'lifecycle',
    event: 'spawn',
    command: buildCodexCommandPreview(proxyPath, commandArgs),
    cwd: getCodexWorkingDirectory(),
  })

  const client = {
    child,
    runtimeKey,
    commandArgs,
    baseUrl: null,
    ready: null,
    resolveReady: null,
    rejectReady: null,
    readySettled: false,
    stdoutBuffer: '',
  }

  client.ready = new Promise((resolve, reject) => {
    client.resolveReady = resolve
    client.rejectReady = reject
  })

  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')

  codexClaudeProxyClient = client

  const startupTimeoutId = setTimeout(() => {
    if (client.readySettled) {
      return
    }

    teardownCodexClaudeProxy('Codex Claude proxy startup timed out.')
  }, CLAUDE_PROXY_STARTUP_TIMEOUT_MS)

  const markReady = (baseUrl) => {
    if (client.readySettled) {
      return
    }

    client.readySettled = true
    client.baseUrl = baseUrl
    clearTimeout(startupTimeoutId)
    client.resolveReady?.(baseUrl)
  }

  const markFailed = (errorMessage) => {
    if (client.readySettled) {
      return
    }

    client.readySettled = true
    clearTimeout(startupTimeoutId)
    client.rejectReady?.(new Error(errorMessage))
  }

  child.stdout.on('data', (chunk) => {
    client.stdoutBuffer += chunk

    while (true) {
      const boundary = client.stdoutBuffer.indexOf('\n')
      if (boundary === -1) {
        break
      }

      const line = client.stdoutBuffer.slice(0, boundary).replace(/\r$/, '')
      client.stdoutBuffer = client.stdoutBuffer.slice(boundary + 1)

      if (!line.trim()) {
        continue
      }

      logCodexClaudeProxy({
        direction: 'stdout',
        raw: line,
      })

      if (!line.startsWith('listening_url=')) {
        continue
      }

      try {
        markReady(normalizeCodexClaudeProxyBaseUrl(line.slice('listening_url='.length)))
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Codex Claude proxy returned an invalid listen URL.'
        markFailed(message)
        teardownCodexClaudeProxy(message)
      }
    }
  })

  child.stderr.on('data', (chunk) => {
    const trimmed = chunk.trim()
    if (!trimmed) {
      return
    }

    logCodexClaudeProxy({
      direction: 'stderr',
      raw: trimmed,
    })
  })

  child.on('error', (error) => {
    logCodexClaudeProxy({
      direction: 'lifecycle',
      event: 'error',
      error: serializeLogValue(error),
    })
    markFailed(error.message)
    teardownCodexClaudeProxy(error.message)
  })

  child.on('close', (exitCode, signal) => {
    const message =
      `Codex Claude proxy stopped (exitCode=${exitCode ?? 'null'}, signal=${signal ?? 'null'}).`

    logCodexClaudeProxy({
      direction: 'lifecycle',
      event: 'close',
      exitCode,
      signal,
    })
    markFailed(message)
    teardownCodexClaudeProxy(message)
  })

  await client.ready

  return {
    baseUrl: client.baseUrl,
    commandArgs,
    external: false,
  }
}

function buildCodexProviderArgs(aiConnection = getAiConnectionSummary(), proxyBaseUrl = null) {
  const id = resolveCodexAppServerModelProvider(aiConnection)
  if (!id) return []
  const chatGpt = aiConnection.providerId === 'marble'
  const claude = aiConnection.providerId === 'claude'
  const name = chatGpt ? 'ChatGPT plan' : claude ? 'Claude' : 'OpenAI API key'
  const key = chatGpt ? 'MARBLE_CHATGPT_PROXY_TOKEN' : claude ? 'ANTHROPIC_API_KEY' : 'OPENAI_API_KEY'
  const baseUrl = chatGpt ? proxyBaseUrl :
    claude ? normalizeCodexClaudeProxyBaseUrl(proxyBaseUrl) : OPENAI_RESOURCE
  if (!baseUrl) throw new Error(name + ' proxy base URL is required.')
  return [
    '-c', `model_provider=${JSON.stringify(id)}`,
    '-c', `model_providers.${id}.name=${JSON.stringify(name)}`,
    '-c', `model_providers.${id}.base_url=${JSON.stringify(baseUrl)}`,
    '-c', `model_providers.${id}.env_key=${JSON.stringify(key)}`,
    '-c', `model_providers.${id}.wire_api="responses"`,
    '-c', `model_providers.${id}.requires_openai_auth=false`,
    '-c', `model_providers.${id}.supports_websockets=false`,
  ]
}

function buildCodexAppServerArgs(aiConnection = getAiConnectionSummary(), proxyBaseUrl = null) {
  return [
    ...buildCodexGlobalArgs(),
    ...buildCodexModelArgs(aiConnection),
    ...buildCodexProviderArgs(aiConnection, proxyBaseUrl),
    ...buildCodexRuntimeFeatureArgs(getCodexHomePath()),
    'app-server',
  ]
}

function buildCodexAppServerRuntimeKey(codexPath, proxyBaseUrl, aiConnection) {
  return JSON.stringify({
    codexPath,
    codexHome: getCodexHomePath(),
    codexProfile: CODEX_PROFILE_OVERRIDE || '',
    commandLineModel: aiConnection.providerId === 'openai' ? DEFAULT_OPENAI_CODEX_MODEL : '',
    providerId: aiConnection.providerId,
    authFingerprint: getCodexAuthFingerprint(aiConnection),
    proxyBaseUrl,
  })
}

function buildAppServerSandboxPolicy(sandboxMode, workspaceRoot) {
  switch (sandboxMode) {
    case 'read-only':
      return {
        type: 'readOnly',
        networkAccess: false,
      }

    case 'workspace-write':
      return {
        type: 'workspaceWrite',
        writableRoots: [workspaceRoot],
        networkAccess: false,
        excludeTmpdirEnvVar: false,
        excludeSlashTmp: false,
      }

    case 'danger-full-access':
      return {
        type: 'dangerFullAccess',
      }

    default:
      throw new Error('Unsupported sandbox mode.')
  }
}

function buildAppServerTextInput(text) {
  return {
    type: 'text',
    text,
    text_elements: [],
  }
}

function buildAppServerThreadModelOverrides(aiConnection = getAiConnectionSummary()) {
  const model = resolveCodexAppServerModel(aiConnection)
  const modelProvider = resolveCodexAppServerModelProvider(aiConnection)
  const overrides = {}

  if (model) {
    overrides.model = model
  }

  if (modelProvider) {
    overrides.modelProvider = modelProvider
  }

  return overrides
}

function buildAppServerThreadStartParams(
  workspaceRoot,
  sandboxMode,
  aiConnection,
  options = {},
) {
  return {
    cwd: workspaceRoot,
    ...CODEX_APP_SERVER_APPROVAL_PARAMS,
    sandbox: sandboxMode,
    developerInstructions:
      typeof options.developerInstructions === 'string'
        ? options.developerInstructions
        : buildCodexDeveloperInstructions(),
    ...buildAppServerThreadRuntimeParams(options),
    ...buildAppServerThreadModelOverrides(aiConnection),
  }
}

function buildAppServerThreadResumeParams(threadId, aiConnection, options = {}) {
  return {
    threadId,
    ...CODEX_APP_SERVER_APPROVAL_PARAMS,
    developerInstructions:
      typeof options.developerInstructions === 'string'
        ? options.developerInstructions
        : buildCodexDeveloperInstructions(),
    ...buildAppServerThreadModelOverrides(aiConnection),
  }
}

function buildAppServerTurnModelOverrides(aiConnection = getAiConnectionSummary()) {
  const model = resolveCodexAppServerModel(aiConnection)

  if (!model) {
    return {}
  }

  return { model }
}

function buildAppServerTurnStartParams(
  threadId,
  prompt,
  workspaceRoot,
  runId,
  sandboxMode,
  runMode,
  builtinGroupIds,
  hiddenContext,
  inputImages,
  outputDirectoryRelativePath,
  aiConnection,
  skillInputItems,
  options = {},
) {
  const requestedSkills = Array.isArray(skillInputItems) ? skillInputItems : []
  const promptTokens = new Set(prompt.split(/\s+/))
  const skillMarkers = requestedSkills
    .map((skill) => `$${skill.name}`)
    .filter((marker) => !promptTokens.has(marker))
  const promptWithSkillMarkers = skillMarkers.length > 0
    ? `${skillMarkers.join(' ')}\n\n${prompt}`
    : prompt
  const hasPastedImages = inputImages.some((image) => isPastedCodexRunImage(image))
  let input

  if (hasPastedImages) {
    const turnPromptParts = buildCodexTurnPromptParts(promptWithSkillMarkers, {
      workspaceRoot,
      runId,
      sandboxMode,
      runMode,
      builtinGroupIds,
      hiddenContext,
      outputDirectoryRelativePath,
      includeWorkspaceMemory: options.includeWorkspaceMemory,
      useExactBuiltinGroupIds: options.useExactBuiltinGroupIds,
    })
    input = [buildAppServerTextInput(turnPromptParts.contextText)]
    for (const image of inputImages) {
      if (isPastedCodexRunImage(image)) {
        input.push(buildAppServerTextInput(buildCodexPastedImageCaption(image)))
      }
      input.push({
        type: 'image',
        url: image.dataUrl,
      })
    }
    input.push(buildAppServerTextInput(turnPromptParts.userRequestText))
  } else {
    const turnTextPrompt = buildCodexTurnTextPrompt(promptWithSkillMarkers, {
      workspaceRoot,
      runId,
      sandboxMode,
      runMode,
      builtinGroupIds,
      hiddenContext,
      outputDirectoryRelativePath,
      includeWorkspaceMemory: options.includeWorkspaceMemory,
      useExactBuiltinGroupIds: options.useExactBuiltinGroupIds,
    })
    input = [
      buildAppServerTextInput(turnTextPrompt),
      ...inputImages.map((image) => ({
        type: 'image',
        url: image.dataUrl,
      })),
    ]
  }
  input.push(...requestedSkills)

  return {
    threadId,
    input,
    cwd: workspaceRoot,
    ...CODEX_APP_SERVER_APPROVAL_PARAMS,
    sandboxPolicy: buildAppServerSandboxPolicy(sandboxMode, workspaceRoot),
    ...(isGptAiConnection(aiConnection)
      ? { effort: settings.reasoningEffort }
      : {}),
    summary: 'detailed',
    ...buildAppServerTurnModelOverrides(aiConnection),
  }
}

function recordRunEvent(runContext, event) {
  if (!runContext?.runId || runContext.lifecycleFinalized) return
  const diskEvent = codexRunEventForDisk(event)
  if (diskEvent === null) return
  protectedRunLogPaths.add(getCodexRunLogPath(runContext.runId))
  appendStructuredLog(getCodexRunLogPath(runContext.runId), {
    timestamp: new Date().toISOString(),
    runId: runContext.runId,
    workspaceRoot: runContext.workspaceRoot || null,
    laneId: runContext.laneId || null,
    event: serializeLogValue(diskEvent),
  }, { maxBytes: Infinity })
}

function emitRunEvent(runContext, event, { record = true } = {}) {
  rememberRunStderrEvent(runContext, event)
  if (record) recordRunEvent(runContext, event)

  if (runContext?.sender && !runContext.sender.isDestroyed?.()) {
    runContext.sender.send('codex:event', {
      runId: runContext.runId,
      event,
    })
  }

  if (typeof runContext.onEvent === 'function') {
    runContext.onEvent(event)
  }
}

function rememberRunStderrEvent(runContext, event) {
  if (
    !runContext ||
    !event ||
    typeof event !== 'object' ||
    event.type !== 'agent.output' ||
    event.stream !== 'stderr' ||
    typeof event.raw !== 'string' ||
    !event.raw.trim()
  ) {
    return
  }

  if (!runContext.stderrTailRecorder) {
    runContext.stderrTailRecorder = createStderrTailRecorder()
  }
  runContext.stderrTailRecorder.push(event.raw)
}

function getRunStderrTail(runContext, fallback = '') {
  const recorded = runContext?.stderrTailRecorder?.getTail?.()
  return typeof recorded === 'string' && recorded.trim() ? recorded : fallback
}

function isChatGptManagedRunContext(runContext) {
  return runContext?.aiProviderId === 'marble' && runContext?.aiAuthMethod === 'managed'
}

function isChatGptReauthTriggerMessage(message) {
  return (
    isAuthUnauthorizedMessage(message) ||
    isChatGptUrlErrorMessage(message)
  )
}

function getChatGptReauthErrorForRun(runContext, ...messages) {
  if (!isChatGptManagedRunContext(runContext)) {
    return null
  }

  if (messages.some((message) => isChatGptReauthTriggerMessage(message))) {
    return CHATGPT_REAUTH_REQUIRED_ERROR
  }

  return null
}

function emitChatGptReauthErrorIfNeeded(runContext, ...messages) {
  const errorMessage = getChatGptReauthErrorForRun(runContext, ...messages)
  if (!errorMessage) {
    return false
  }

  emitRunEvent(runContext, {
    type: 'session.error',
    message: errorMessage,
    timestamp: new Date().toISOString(),
  })
  return true
}

function emitShowFileArtifactEvent(runContext, artifact) {
  if (!runContext || !artifact?.relativePath) {
    return
  }

  if (!runContext.showFileArtifactPaths) {
    runContext.showFileArtifactPaths = new Set()
  }

  if (runContext.showFileArtifactPaths.has(artifact.relativePath)) {
    return
  }

  runContext.showFileArtifactPaths.add(artifact.relativePath)
  emitRunEvent(runContext, {
    type: 'session.artifact',
    groupId: artifact.groupId,
    label: artifact.label,
    relativePath: artifact.relativePath,
    timestamp: new Date().toISOString(),
  })
}

function emitShowFileArtifactFromParsedEvent(runContext, parsed) {
  const artifact = extractShowFileArtifactFromParsedEvent(
    parsed,
    runContext?.workspaceRoot || '',
  )
  if (artifact) {
    emitShowFileArtifactEvent(runContext, artifact)
  }
}

function injectWorkspaceBaseHrefIntoHtmlDocument(htmlDocument) {
  return injectBaseHrefIntoHtmlDocument(htmlDocument, buildWorkspaceAssetBaseHref('index.html'))
}

async function waitForPdfDocumentToSettle(webContents) {
  await webContents.executeJavaScript(
    `new Promise((resolve) => {
      const settle = async () => {
        const imagePromises = Array.from(document.images || []).map((image) => {
          if (image.complete) {
            return Promise.resolve()
          }

          return new Promise((done) => {
            image.addEventListener('load', done, { once: true })
            image.addEventListener('error', done, { once: true })
          })
        })

        await Promise.all(imagePromises)

        if (document.fonts && document.fonts.ready) {
          try {
            await document.fonts.ready
          } catch {
            // Ignore font readiness failures and print what we have.
          }
        }

        requestAnimationFrame(() => requestAnimationFrame(resolve))
      }

      void settle()
    })`,
    true,
  )
}

function createHiddenPdfPrintWindow() {
  return new BrowserWindow({
    show: false,
    width: 1280,
    height: 1660,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
}

async function printLoadedPdfWindowToPath(printWindow, outputPdfPath) {
  await waitForPdfDocumentToSettle(printWindow.webContents)
  const pdfBuffer = await printWindow.webContents.printToPDF({
    printBackground: true,
    preferCSSPageSize: true,
  })
  await fsp.mkdir(path.dirname(outputPdfPath), { recursive: true })
  await fsp.writeFile(outputPdfPath, pdfBuffer)
}

async function renderHtmlDocumentToPdf(htmlDocument, outputPdfPath) {
  const printableHtml = injectWorkspaceBaseHrefIntoHtmlDocument(htmlDocument)
  const printWindow = createHiddenPdfPrintWindow()

  try {
    printWindow.webContents.setAudioMuted(true)
    await printWindow.loadURL(
      `data:text/html;charset=utf-8,${encodeURIComponent(printableHtml)}`,
    )
    await printLoadedPdfWindowToPath(printWindow, outputPdfPath)
  } finally {
    if (!printWindow.isDestroyed()) {
      printWindow.destroy()
    }
  }
}

async function renderHtmlFileToPdf(htmlFilePath, outputPdfPath) {
  const printWindow = createHiddenPdfPrintWindow()

  try {
    printWindow.webContents.setAudioMuted(true)
    await printWindow.loadURL(pathToFileURL(htmlFilePath).toString())
    await printLoadedPdfWindowToPath(printWindow, outputPdfPath)
  } finally {
    if (!printWindow.isDestroyed()) {
      printWindow.destroy()
    }
  }
}

function sendPdfRendererBridgeJson(res, statusCode, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readPdfRendererBridgeRequestBody(req, options = {}) {
  const chunks = []
  let totalBytes = 0
  const maxBytes =
    options.maxBytes === null
      ? null
      : Number.isFinite(options.maxBytes) && options.maxBytes > 0
        ? options.maxBytes
        : PDF_RENDERER_BRIDGE_MAX_REQUEST_BYTES

  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    totalBytes += buffer.byteLength
    if (maxBytes !== null && totalBytes > maxBytes) {
      throw new Error('Renderer bridge request is too large.')
    }
    chunks.push(buffer)
  }

  if (chunks.length === 0) {
    throw new Error('Renderer bridge request body is required.')
  }

  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function normalizePdfBridgeWorkspaceRoot(value) {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed) {
    throw new Error('workspaceRoot is required.')
  }
  return path.resolve(trimmed)
}

function resolvePdfBridgeOutputPath(workspaceRoot, outputPath) {
  if (typeof outputPath !== 'string' || !outputPath.trim()) {
    throw new Error('outputPath is required.')
  }

  if (outputPath.includes('\0')) {
    throw new Error('outputPath must not contain null bytes.')
  }

  const resolvedOutputPath = ensureInsideWorkspace(workspaceRoot, outputPath)
  if (path.extname(resolvedOutputPath).toLowerCase() !== '.pdf') {
    throw new Error('outputPath must end with .pdf.')
  }

  return resolvedOutputPath
}

function resolvePdfBridgeHtmlPath(workspaceRoot, htmlPath) {
  if (typeof htmlPath !== 'string' || !htmlPath.trim()) {
    throw new Error('htmlPath is required.')
  }

  if (htmlPath.includes('\0')) {
    throw new Error('htmlPath must not contain null bytes.')
  }

  const resolvedHtmlPath = ensureInsideWorkspace(workspaceRoot, htmlPath)
  const extension = path.extname(resolvedHtmlPath).toLowerCase()
  if (extension !== '.html' && extension !== '.htm') {
    throw new Error('htmlPath must end with .html or .htm.')
  }

  return resolvedHtmlPath
}

function resolveHtmlCssPagesBridgeCssPath(workspaceRoot, cssPath) {
  if (typeof cssPath !== 'string' || !cssPath.trim()) {
    throw new Error('cssPath is required.')
  }

  if (cssPath.includes('\0')) {
    throw new Error('cssPath must not contain null bytes.')
  }

  const resolvedCssPath = ensureInsideWorkspace(workspaceRoot, cssPath)
  if (path.extname(resolvedCssPath).toLowerCase() !== '.css') {
    throw new Error('cssPath must end with .css.')
  }

  return resolvedCssPath
}

async function readOptionalHtmlCssPagesBridgeCssInput({ workspaceRoot, payload }) {
  const css = typeof payload?.css === 'string' ? payload.css : ''
  const cssPath = typeof payload?.cssPath === 'string' ? payload.cssPath.trim() : ''

  if (css.trim() && cssPath) {
    throw new Error('Provide either css or cssPath, not both.')
  }

  if (cssPath) {
    const inputPath = resolveHtmlCssPagesBridgeCssPath(workspaceRoot, cssPath)
    const stat = await fsp.stat(inputPath)
    if (!stat.isFile()) {
      throw new Error('cssPath must point to a file.')
    }

    return {
      text: await fsp.readFile(inputPath, 'utf8'),
      path: inputPath,
      href: pathToFileURL(inputPath).toString(),
    }
  }

  return { text: css }
}

function resolveHtmlCssPagesBridgeOutDir(workspaceRoot, outDir) {
  const requestedOutDir =
    typeof outDir === 'string' && outDir.trim()
      ? outDir.trim()
      : 'exports/html-css-pages'

  if (requestedOutDir.includes('\0')) {
    throw new Error('outDir must not contain null bytes.')
  }

  return ensureInsideWorkspace(workspaceRoot, requestedOutDir)
}

function resolvePdfPagesBridgePdfPath(workspaceRoot, pdfPath) {
  if (typeof pdfPath !== 'string' || !pdfPath.trim()) {
    throw new Error('pdfPath is required.')
  }

  if (pdfPath.includes('\0')) {
    throw new Error('pdfPath must not contain null bytes.')
  }

  const resolvedPdfPath = ensureInsideWorkspace(workspaceRoot, pdfPath)
  if (path.extname(resolvedPdfPath).toLowerCase() !== '.pdf') {
    throw new Error('pdfPath must end with .pdf.')
  }

  return resolvedPdfPath
}

function resolvePdfPagesBridgeOutDir(workspaceRoot, outDir) {
  const requestedOutDir =
    typeof outDir === 'string' && outDir.trim()
      ? outDir.trim()
      : 'exports/pdf-pages'

  if (requestedOutDir.includes('\0')) {
    throw new Error('outDir must not contain null bytes.')
  }

  return ensureInsideWorkspace(workspaceRoot, requestedOutDir)
}

function getRendererBridgeRelativePath(workspaceRoot, targetPath) {
  return path.relative(workspaceRoot, targetPath).split(path.sep).join(path.posix.sep)
}

function logRendererBridgeStage(renderId, stage, details = {}) {
  console.log('[renderer-bridge]', {
    renderId,
    stage,
    ...details,
  })
}

async function readHtmlCssPagesBridgeTextInput({
  workspaceRoot,
  inlineValue,
  pathValue,
  inlineName,
  pathName,
  resolvePath,
}) {
  const normalizedInlineValue = typeof inlineValue === 'string' ? inlineValue : ''
  const normalizedPathValue = typeof pathValue === 'string' ? pathValue.trim() : ''

  if (normalizedInlineValue.trim() && normalizedPathValue) {
    throw new Error(`Provide either ${inlineName} or ${pathName}, not both.`)
  }

  if (normalizedPathValue) {
    const inputPath = resolvePath(workspaceRoot, normalizedPathValue)
    const stat = await fsp.stat(inputPath)
    if (!stat.isFile()) {
      throw new Error(`${pathName} must point to a file.`)
    }

    return {
      text: await fsp.readFile(inputPath, 'utf8'),
      path: inputPath,
    }
  }

  if (!normalizedInlineValue.trim()) {
    throw new Error(`Provide either ${inlineName} or ${pathName}.`)
  }

  return { text: normalizedInlineValue }
}

async function resolveHtmlCssPagesBridgeSourceInput(workspaceRoot, payload) {
  const htmlInput = await readHtmlCssPagesBridgeTextInput({
    workspaceRoot,
    inlineValue: payload?.html,
    pathValue: payload?.htmlPath,
    inlineName: 'html',
    pathName: 'htmlPath',
    resolvePath: resolvePdfBridgeHtmlPath,
  })
  const cssInput = await readOptionalHtmlCssPagesBridgeCssInput({
    workspaceRoot,
    payload,
  })

  return {
    html: htmlInput.text,
    css: cssInput.text,
    baseHref: htmlInput.path ? buildDirectoryFileBaseHref(htmlInput.path) : undefined,
    cssHref: cssInput.href,
  }
}

async function handleHtmlCssPagesRendererBridgePayload(payload, renderId) {
  const startedAt = Date.now()
  logRendererBridgeStage(renderId, 'html-css-payload-start', {
    hasInlineHtml: typeof payload?.html === 'string' && payload.html.trim().length > 0,
    hasHtmlPath: typeof payload?.htmlPath === 'string' && payload.htmlPath.trim().length > 0,
    hasInlineCss: typeof payload?.css === 'string' && payload.css.trim().length > 0,
    hasCssPath: typeof payload?.cssPath === 'string' && payload.cssPath.trim().length > 0,
    width: payload?.width,
    height: payload?.height,
    mode: payload?.mode,
    format: payload?.format,
    scale: payload?.scale,
    writeSource: payload?.writeSource === true,
  })
  const workspaceRoot = normalizePdfBridgeWorkspaceRoot(payload?.workspaceRoot)
  const outDir = resolveHtmlCssPagesBridgeOutDir(workspaceRoot, payload?.outDir)
  logRendererBridgeStage(renderId, 'html-css-paths-resolved', {
    workspaceRoot,
    outDir: getRendererBridgeRelativePath(workspaceRoot, outDir),
  })
  const sourceInput = await resolveHtmlCssPagesBridgeSourceInput(workspaceRoot, payload)
  logRendererBridgeStage(renderId, 'html-css-source-resolved', {
    htmlChars: sourceInput.html.length,
    cssChars: sourceInput.css.length,
    hasBaseHref: Boolean(sourceInput.baseHref),
    hasCssHref: Boolean(sourceInput.cssHref),
  })
  const result = await renderHtmlCssPages({
    renderId,
    html: sourceInput.html,
    css: sourceInput.css,
    width: payload?.width,
    height: payload?.height,
    mode: payload?.mode,
    format: payload?.format,
    outDir,
    baseHref: sourceInput.baseHref,
    cssHref: sourceInput.cssHref,
    writeSource: payload?.writeSource === true,
    scale: payload?.scale,
  })

  const response = {
    pages: result.pages,
    files: result.files.map((filePath) =>
      getRendererBridgeRelativePath(workspaceRoot, filePath),
    ),
    width: result.width,
    height: result.height,
    mode: result.mode,
    format: result.format,
    scale: result.scale,
  }

  if (Array.isArray(result.pageSizes) && result.pageSizes.length > 0) {
    response.pageSizes = result.pageSizes
  }

  if (Array.isArray(result.sourceFiles) && result.sourceFiles.length > 0) {
    response.sourceFiles = result.sourceFiles.map((filePath) =>
      getRendererBridgeRelativePath(workspaceRoot, filePath),
    )
  }

  console.log('[html-css-pages] render-complete', {
    renderId,
    workspaceRoot,
    outDir: getRendererBridgeRelativePath(workspaceRoot, outDir),
    pages: response.pages,
    mode: response.mode,
    files: response.files,
    pageSizes: response.pageSizes ?? [],
    sourceFiles: response.sourceFiles ?? [],
    durationMs: Date.now() - startedAt,
  })

  return response
}

async function handleRenderPdfPagesBridgePayload(payload) {
  const workspaceRoot = normalizePdfBridgeWorkspaceRoot(payload?.workspaceRoot)
  const pdfPath = resolvePdfPagesBridgePdfPath(workspaceRoot, payload?.pdfPath)
  const outDir = resolvePdfPagesBridgeOutDir(workspaceRoot, payload?.outDir)
  const result = await renderPdfPages({
    pdfPath,
    outDir,
    scale: payload?.scale,
  })

  const response = {
    pages: result.pages,
    files: result.files.map((filePath) =>
      getRendererBridgeRelativePath(workspaceRoot, filePath),
    ),
    pageImages: result.pageImages.map((pageImage) => ({
      ...pageImage,
      path: getRendererBridgeRelativePath(workspaceRoot, pageImage.path),
    })),
    overviewImage: result.overviewImage
      ? {
          ...result.overviewImage,
          path: getRendererBridgeRelativePath(
            workspaceRoot,
            result.overviewImage.path,
          ),
        }
      : null,
    scale: result.scale,
  }

  console.log('[pdf-pages] render-complete', {
    workspaceRoot,
    pdfPath: getRendererBridgeRelativePath(workspaceRoot, pdfPath),
    outDir: getRendererBridgeRelativePath(workspaceRoot, outDir),
    pages: response.pages,
    files: response.files,
  })

  return response
}

async function handleRunBrowserScriptBridgePayload(payload) {
  const result = await runBrowserScript({
    url: payload?.url,
    script: payload?.script,
    waitUntil: payload?.waitUntil,
    waitMs: payload?.waitMs,
    timeoutMs: payload?.timeoutMs,
    networkIdleQuietMs: payload?.networkIdleQuietMs,
    viewport: payload?.viewport,
  })

  console.log('[browser-script] run-complete', {
    url: result.url,
    finalUrl: result.finalUrl,
    networkRequests: result.network.length,
    consoleMessages: result.console.length,
    durationMs: result.durationMs,
  })

  return result
}

async function assertReadablePdfBridgeHtmlFile(htmlPath) {
  const stat = await fsp.stat(htmlPath)
  if (!stat.isFile()) {
    throw new Error('htmlPath must point to a file.')
  }

  if (stat.size > PDF_RENDERER_BRIDGE_MAX_HTML_FILE_BYTES) {
    throw new Error(
      `htmlPath file is too large (${formatByteSize(stat.size)}). The limit is ${formatByteSize(PDF_RENDERER_BRIDGE_MAX_HTML_FILE_BYTES)}.`,
    )
  }
}

async function handlePdfRendererBridgeRequest(req, res) {
  const renderId = randomUUID()
  const startedAt = Date.now()
  let requestPathname = ''
  try {
    const requestUrl = new URL(req.url || '/', `http://${PDF_RENDERER_BRIDGE_HOST}`)
    requestPathname = requestUrl.pathname
    logRendererBridgeStage(renderId, 'request-start', {
      method: req.method,
      pathname: requestPathname,
      contentLength: req.headers['content-length'] ?? null,
    })
    const validPath =
      requestUrl.pathname === '/render-pdf' ||
      requestUrl.pathname === '/render-html-css-pages' ||
      requestUrl.pathname === '/render-pdf-pages' ||
      requestUrl.pathname === '/run-browser-script'
    if (req.method !== 'POST' || !validPath) {
      sendPdfRendererBridgeJson(res, 404, { error: 'Not found.' })
      logRendererBridgeStage(renderId, 'request-complete', {
        pathname: requestPathname,
        statusCode: 404,
        durationMs: Date.now() - startedAt,
      })
      return
    }

    const authorization = typeof req.headers.authorization === 'string'
      ? req.headers.authorization
      : ''
    if (authorization !== `Bearer ${pdfRendererBridgeToken}`) {
      sendPdfRendererBridgeJson(res, 401, { error: 'Unauthorized.' })
      logRendererBridgeStage(renderId, 'request-complete', {
        pathname: requestPathname,
        statusCode: 401,
        durationMs: Date.now() - startedAt,
      })
      return
    }

    const payload = await readPdfRendererBridgeRequestBody(req)
    logRendererBridgeStage(renderId, 'request-body-read', {
      pathname: requestPathname,
      durationMs: Date.now() - startedAt,
    })
    if (requestUrl.pathname === '/render-html-css-pages') {
      const response = await handleHtmlCssPagesRendererBridgePayload(payload, renderId)
      sendPdfRendererBridgeJson(res, 200, response)
      logRendererBridgeStage(renderId, 'request-complete', {
        pathname: requestPathname,
        statusCode: 200,
        durationMs: Date.now() - startedAt,
      })
      return
    }
    if (requestUrl.pathname === '/render-pdf-pages') {
      const response = await handleRenderPdfPagesBridgePayload(payload)
      sendPdfRendererBridgeJson(res, 200, response)
      logRendererBridgeStage(renderId, 'request-complete', {
        pathname: requestPathname,
        statusCode: 200,
        durationMs: Date.now() - startedAt,
      })
      return
    }
    if (requestUrl.pathname === '/run-browser-script') {
      const response = await handleRunBrowserScriptBridgePayload(payload)
      sendPdfRendererBridgeJson(res, 200, response)
      logRendererBridgeStage(renderId, 'request-complete', {
        pathname: requestPathname,
        statusCode: 200,
        durationMs: Date.now() - startedAt,
      })
      return
    }

    const workspaceRoot = normalizePdfBridgeWorkspaceRoot(payload?.workspaceRoot)
    const outputAbsolutePath = resolvePdfBridgeOutputPath(
      workspaceRoot,
      payload?.outputPath,
    )
    const html = typeof payload?.html === 'string' ? payload.html : ''
    const htmlPath = typeof payload?.htmlPath === 'string' ? payload.htmlPath : ''

    if (html.trim() && htmlPath.trim()) {
      throw new Error('Provide either html or htmlPath, not both.')
    }

    if (htmlPath.trim()) {
      const inputHtmlPath = resolvePdfBridgeHtmlPath(workspaceRoot, htmlPath)
      await assertReadablePdfBridgeHtmlFile(inputHtmlPath)
      await renderHtmlFileToPdf(inputHtmlPath, outputAbsolutePath)
      sendPdfRendererBridgeJson(res, 200, {
        path: path.relative(workspaceRoot, outputAbsolutePath),
        absolutePath: outputAbsolutePath,
        inputPath: path.relative(workspaceRoot, inputHtmlPath),
      })
      logRendererBridgeStage(renderId, 'request-complete', {
        pathname: requestPathname,
        statusCode: 200,
        durationMs: Date.now() - startedAt,
      })
      return
    }

    if (!html.trim()) {
      throw new Error('Provide either html or htmlPath.')
    }

    await renderHtmlDocumentToPdf(html, outputAbsolutePath)
    sendPdfRendererBridgeJson(res, 200, {
      path: path.relative(workspaceRoot, outputAbsolutePath),
      absolutePath: outputAbsolutePath,
    })
    logRendererBridgeStage(renderId, 'request-complete', {
      pathname: requestPathname,
      statusCode: 200,
      durationMs: Date.now() - startedAt,
    })
  } catch (error) {
    logRendererBridgeStage(renderId, 'request-failed', {
      pathname: requestPathname,
      statusCode: 400,
      durationMs: Date.now() - startedAt,
      message: error instanceof Error ? error.message : String(error),
    })
    sendPdfRendererBridgeJson(res, 400, {
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

async function startPdfRendererBridgeServer() {
  if (pdfRendererBridgeServer && pdfRendererBridgeUrl) {
    return pdfRendererBridgeUrl
  }

  pdfRendererBridgeServer = http.createServer((req, res) => {
    void handlePdfRendererBridgeRequest(req, res)
  })

  await new Promise((resolve, reject) => {
    pdfRendererBridgeServer.once('error', reject)
    pdfRendererBridgeServer.listen(0, PDF_RENDERER_BRIDGE_HOST, () => {
      pdfRendererBridgeServer.off('error', reject)
      resolve()
    })
  })

  const address = pdfRendererBridgeServer.address()
  if (!address || typeof address === 'string') {
    throw new Error('Renderer bridge did not return a TCP address.')
  }

  pdfRendererBridgeUrl = `http://${PDF_RENDERER_BRIDGE_HOST}:${address.port}`
  return pdfRendererBridgeUrl
}

async function stopPdfRendererBridgeServer() {
  if (!pdfRendererBridgeServer) {
    return
  }

  await new Promise((resolve) => {
    pdfRendererBridgeServer.close(() => resolve())
  })
  pdfRendererBridgeServer = null
  pdfRendererBridgeUrl = ''
}

function registerActiveAppServerRun(runContext) {
  if (!runContext || typeof runContext !== 'object') {
    return
  }

  if (typeof runContext.threadId === 'string' && runContext.threadId.trim()) {
    activeAppServerRunsByThreadId.set(runContext.threadId, runContext)
  }

  if (typeof runContext.runId === 'string' && runContext.runId.trim()) {
    activeAppServerRunsByRunId.set(runContext.runId, runContext)
  }

  if (typeof runContext.laneId === 'string' && runContext.laneId.trim()) {
    activeAppServerRunsByLaneId.set(runContext.laneId, runContext)
  }
}

function unregisterActiveAppServerRun(runContext) {
  if (!runContext || typeof runContext !== 'object') {
    return
  }

  if (typeof runContext.threadId === 'string' && runContext.threadId.trim()) {
    const current = activeAppServerRunsByThreadId.get(runContext.threadId)
    if (current === runContext) {
      activeAppServerRunsByThreadId.delete(runContext.threadId)
    }
  }

  if (typeof runContext.runId === 'string' && runContext.runId.trim()) {
    const current = activeAppServerRunsByRunId.get(runContext.runId)
    if (current === runContext) {
      activeAppServerRunsByRunId.delete(runContext.runId)
    }
  }

  if (typeof runContext.laneId === 'string' && runContext.laneId.trim()) {
    const current = activeAppServerRunsByLaneId.get(runContext.laneId)
    if (current === runContext) {
      activeAppServerRunsByLaneId.delete(runContext.laneId)
    }
  }

  for (const [requestId, pending] of pendingCustomWidgetRendererToolCalls) {
    if (pending.runId !== runContext.runId) {
      continue
    }
    pendingCustomWidgetRendererToolCalls.delete(requestId)
    pending.reject(new Error('The widget workshop run closed before the tool finished.'))
  }
}

function findActiveAppServerRun(identifier) {
  const normalizedIdentifier = typeof identifier === 'string' ? identifier.trim() : ''
  if (!normalizedIdentifier) {
    return null
  }

  return (
    activeAppServerRunsByRunId.get(normalizedIdentifier) ||
    activeAppServerRunsByThreadId.get(normalizedIdentifier) ||
    activeAppServerRunsByLaneId.get(normalizedIdentifier) ||
    null
  )
}

function findActiveIsolatedCodexRun(identifier) {
  const normalizedIdentifier = typeof identifier === 'string' ? identifier.trim() : ''
  if (!normalizedIdentifier) {
    return null
  }

  for (const runContext of isolatedCodexRuns.values()) {
    if (
      runContext.runId === normalizedIdentifier ||
      runContext.laneId === normalizedIdentifier
    ) {
      return runContext
    }
  }

  return null
}

function getAllActiveAppServerRuns() {
  return Array.from(new Set(activeAppServerRunsByRunId.values()))
}

function extractThreadIdFromAppServerMessage(message) {
  if (!message || typeof message !== 'object') {
    return ''
  }

  const params = message.params && typeof message.params === 'object' ? message.params : null
  const threadId =
    params && typeof params.threadId === 'string' ? params.threadId.trim() : ''
  return threadId
}

function findActiveAppServerRunForMessage(message) {
  const threadId = extractThreadIdFromAppServerMessage(message)
  if (!threadId) {
    return null
  }

  return activeAppServerRunsByThreadId.get(threadId) || null
}

function normalizeRendererLogPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return {
      process: 'renderer',
      level: 'info',
      message: String(payload),
      context: null,
    }
  }

  return {
    process:
      payload.process === 'preload' || payload.process === 'renderer'
        ? payload.process
        : 'renderer',
    level:
      payload.level === 'debug' ||
      payload.level === 'info' ||
      payload.level === 'warn' ||
      payload.level === 'error'
        ? payload.level
        : 'info',
    message: typeof payload.message === 'string' ? payload.message : '',
    context:
      Object.prototype.hasOwnProperty.call(payload, 'context')
        ? serializeLogValue(payload.context)
        : null,
    href: typeof payload.href === 'string' ? payload.href : null,
    timestamp: typeof payload.timestamp === 'string' ? payload.timestamp : new Date().toISOString(),
  }
}

function finalizeRunLifecycle(runContext, result) {
  if (!runContext || runContext.lifecycleFinalized) {
    return
  }

  runContext.lifecycleFinalized = true
  // This disk-only marker also closes transcripts for startup and transport errors.
  appendStructuredLog(getCodexRunLogPath(runContext.runId), {
    timestamp: new Date().toISOString(),
    runId: runContext.runId,
    event: { type: 'session.finished', ...result },
  }, { maxBytes: Infinity })
  void logWriteQueue.then(() => protectedRunLogPaths.delete(getCodexRunLogPath(runContext.runId)))

  void cleanupTempFiles(runContext.temporaryFilePaths)

  if (typeof runContext.onFinish === 'function') {
    runContext.onFinish({ ...result, cancelled: runContext.stopRequested === true })
  }

  if (!runContext.completionResolved && typeof runContext.resolveCompletion === 'function') {
    runContext.completionResolved = true
    runContext.resolveCompletion(result)
  }
}

function attachRunCompletionPromise(runContext) {
  runContext.completionResolved = false
  runContext.completionPromise = new Promise((resolve) => {
    runContext.resolveCompletion = resolve
  })
  return runContext
}

function rejectPendingAppServerRequests(client, error) {
  if (!client) {
    return
  }

  for (const pending of client.pendingRequests.values()) {
    pending.reject(error)
  }

  client.pendingRequests.clear()
}

function teardownCodexAppServer(errorMessage, expectedClient = null, options = {}) {
  const client = expectedClient || codexAppServerClient
  if (!client) {
    return
  }
  const completeSilently = options?.completeSilently === true
  const waitForClose = options?.waitForClose === true

  if (expectedClient && codexAppServerClient !== expectedClient) {
    rejectPendingAppServerRequests(
      client,
      new Error(errorMessage || CODEX_APP_SERVER_DISCONNECTED_MESSAGE),
    )
    return waitForClose
      ? client.terminationController.terminateAndWait()
      : client.terminationController.requestStop('SIGTERM')
  }

  codexAppServerClient = null
  codexAppServerClosingClient = client
  for (const [threadId, entry] of customWidgetBuilderThreads) {
    if (entry.client === client) forgetCustomWidgetBuilderThread(threadId)
  }
  rejectPendingAppServerRequests(
    client,
    new Error(errorMessage || CODEX_APP_SERVER_DISCONNECTED_MESSAGE),
  )

  for (const [name, pendingLogin] of codexPendingMcpOauthLogins) {
    if (pendingLogin.client !== client) {
      continue
    }
    clearTimeout(pendingLogin.timeout)
    codexPendingMcpOauthLogins.delete(name)
    pendingLogin.reject(
      new Error(errorMessage || 'Codex app-server disconnected during MCP sign-in.'),
    )
  }

  for (const failedRun of getAllActiveAppServerRuns()) {
    unregisterActiveAppServerRun(failedRun)
    finalizeStoppedRunContext(
      failedRun,
      errorMessage || CODEX_APP_SERVER_DISCONNECTED_MESSAGE,
      { completeSilently },
    )
  }

  if (!waitForClose) {
    return client.terminationController.requestStop('SIGTERM')
  }

  return client.terminationController.terminateAndWait().then((closeResult) => {
    if (codexAppServerClosingClient === client) {
      codexAppServerClosingClient = null
    }
    return closeResult
  })
}

async function stopCodexAppServerBeforeReplacement() {
  if (codexAppServerClient) {
    await teardownCodexAppServer(undefined, codexAppServerClient, {
      waitForClose: true,
    })
    return
  }

  const closingClient = codexAppServerClosingClient
  if (!closingClient) {
    return
  }

  await closingClient.terminationController.terminateAndWait()
  if (codexAppServerClosingClient === closingClient) {
    codexAppServerClosingClient = null
  }
}

function shouldMapAppServerErrorToChatGptReauth(rawError) {
  if (settings.aiConnection.providerId !== 'marble') {
    return false
  }

  return isChatGptReauthTriggerMessage(rawError)
}

function sanitizeAppServerErrorMessage(rawError, options = {}) {
  const mapChatGptReauth = options.mapChatGptReauth !== false
  const message = getAppServerErrorDisplayMessage(rawError)
  if (!message) {
    return 'Codex app-server request failed.'
  }

  if (mapChatGptReauth && shouldMapAppServerErrorToChatGptReauth(rawError)) {
    return CHATGPT_REAUTH_REQUIRED_ERROR
  }

  if (isInvalidEncryptedContentAppServerError(rawError)) {
    return APP_SERVER_INVALID_ENCRYPTED_CONTENT_UI_MESSAGE
  }

  if (isCloudflareChallengeErrorMessage(message)) {
    return 'ChatGPT blocked this request with a browser challenge (403). Open chatgpt.com in your browser, then try again.'
  }

  const htmlStart = message.search(/<html[\s>]/i)
  const withoutHtml = htmlStart >= 0 ? message.slice(0, htmlStart).trim() : message
  const compact = withoutHtml.replace(/\s+/g, ' ')

  if (compact.length > 1200) {
    return `${compact.slice(0, 1197)}...`
  }

  return compact
}

function handleAppServerResponse(message, client = codexAppServerClient) {
  if (!client || typeof message.id !== 'number') {
    return
  }

  const pending = client.pendingRequests.get(message.id)
  if (!pending) {
    return
  }

  client.pendingRequests.delete(message.id)

  if (message.error) {
    pending.reject(
      new Error(
        sanitizeAppServerErrorMessage(
          message.error || 'Codex app-server request failed.',
        ),
      ),
    )
    return
  }

  pending.resolve(message.result ?? {})
}

function shouldForceThreadResumeReauth(method) {
  return FORCE_THREAD_RESUME_REAUTH && method === 'thread/resume'
}

function buildForcedThreadResumeReauthAppServerError() {
  return {
    code: 401,
    message: 'Unauthorized',
  }
}

function sendAppServerResponse(id, result = {}, error = null, options = {}) {
  const client = options.client || codexAppServerClient
  if (!client) {
    throw new Error('Codex app-server is not running.')
  }

  const payload = { id }
  if (error) {
    payload.error = error
  } else {
    payload.result = result
  }

  if (options.runContext) {
    recordRunEvent(options.runContext, { type: 'app-server.response', parsed: payload })
  }
  logCodexAppServer({
    direction: 'outbound-response',
    message: serializeLogValue(payload),
  })
  client.child.stdin.write(`${JSON.stringify(payload)}\n`)
}

const APP_SERVER_SERVER_REQUEST_METHODS = new Set([
  'item/commandExecution/requestApproval',
  'item/fileChange/requestApproval',
  'item/tool/requestUserInput',
  'mcpServer/elicitation/request',
  'item/permissions/requestApproval',
  'item/tool/call',
  'account/chatgptAuthTokens/refresh',
  'attestation/generate',
  'currentTime/read',
  'applyPatchApproval',
  'execCommandApproval',
])

function isAppServerServerRequest(message) {
  return (
    message &&
    Object.prototype.hasOwnProperty.call(message, 'id') &&
    typeof message.method === 'string' &&
    APP_SERVER_SERVER_REQUEST_METHODS.has(message.method)
  )
}

function buildUnsupportedAppServerServerRequestError(method) {
  return {
    code: -32601,
    message: `MarbleOS does not support app-server server request "${method}".`,
  }
}

function isMcpToolApprovalRequest(message) {
  if (!message || message.method !== 'mcpServer/elicitation/request') {
    return false
  }

  const params = message.params && typeof message.params === 'object' ? message.params : null
  if (!params || params.mode !== 'form') {
    return false
  }

  const meta = params._meta && typeof params._meta === 'object' ? params._meta : null
  if (!meta || meta.codex_approval_kind !== 'mcp_tool_call') {
    return false
  }

  const requestedSchema =
    params.requestedSchema && typeof params.requestedSchema === 'object'
      ? params.requestedSchema
      : null
  if (!requestedSchema || requestedSchema.type !== 'object') {
    return false
  }

  const properties =
    requestedSchema.properties && typeof requestedSchema.properties === 'object'
      ? requestedSchema.properties
      : null

  return !properties || Object.keys(properties).length === 0
}

function buildToolUserInputAutoResponse(params) {
  if (!params || typeof params !== 'object' || !Array.isArray(params.questions)) {
    return null
  }

  const answers = {}

  for (const question of params.questions) {
    if (!question || typeof question !== 'object' || typeof question.id !== 'string') {
      continue
    }

    const options = Array.isArray(question.options)
      ? question.options
          .filter((option) => option && typeof option === 'object' && typeof option.label === 'string')
          .map((option) => option.label.trim())
          .filter(Boolean)
      : []

    let selected = ''
    if (options.includes('Allow for this session')) {
      selected = 'Allow for this session'
    } else if (options.includes('Allow')) {
      selected = 'Allow'
    } else if (options.length > 0) {
      selected = options[0]
    }

    if (!selected) {
      continue
    }

    answers[question.id] = {
      answers: [selected],
    }
  }

  if (Object.keys(answers).length === 0) {
    return null
  }

  return { answers }
}

function emitAppServerServerRequestEvent(message, runContext) {
  logCodexAppServer({
    direction: 'inbound-request',
    message: serializeLogValue(message),
  })

  if (!runContext) {
    return
  }

  emitRunEvent(runContext, {
    type: 'agent.output',
    stream: 'stdout',
    raw: JSON.stringify(message),
    parsed: message,
    timestamp: new Date().toISOString(),
  })
}

function sendUnsupportedAppServerServerRequestResponse(message, client, runContext) {
  switch (message.method) {
    case 'mcpServer/elicitation/request':
      sendAppServerResponse(message.id, { action: 'cancel' }, null, { client, runContext })
      return

    case 'item/commandExecution/requestApproval':
    case 'item/fileChange/requestApproval':
      sendAppServerResponse(message.id, { decision: 'cancel' }, null, { client, runContext })
      return

    case 'applyPatchApproval':
    case 'execCommandApproval':
      sendAppServerResponse(message.id, { decision: 'abort' }, null, { client, runContext })
      return

    case 'currentTime/read':
      sendAppServerResponse(
        message.id,
        { currentTimeAt: Math.floor(Date.now() / 1000) },
        null,
        { client, runContext },
      )
      return

    default:
      sendAppServerResponse(
        message.id,
        null,
        buildUnsupportedAppServerServerRequestError(message.method),
        { client, runContext },
      )
  }
}

function handleDynamicToolCall(message, client) {
  const runContext = findDynamicToolCallOwner(
    message,
    activeAppServerRunsByThreadId,
  )
  if (!runContext) {
    sendAppServerResponse(
      message.id,
      buildDynamicToolErrorResponse(
        new Error('No active Marble run owns this dynamic tool call.'),
      ),
      null,
      { client },
    )
    return
  }

  void Promise.resolve(runContext.onDynamicToolCall(message.params, runContext))
    .then((response) => normalizeDynamicToolCallResponse(response))
    .catch((error) => buildDynamicToolErrorResponse(error))
    .then((response) => {
      if (client.child.stdin.destroyed) {
        return
      }
      sendAppServerResponse(message.id, response, null, { client, runContext })
    })
}

function handleAppServerServerRequest(message, client = codexAppServerClient) {
  if (!isAppServerServerRequest(message)) {
    return false
  }

  if (message.method === 'item/tool/call') {
    emitAppServerServerRequestEvent(
      message,
      findDynamicToolCallOwner(message, activeAppServerRunsByThreadId),
    )
    handleDynamicToolCall(message, client)
    return true
  }

  const runContext =
    findActiveAppServerRunForMessage(message) ||
    (activeAppServerRunsByRunId.size === 1 ? getAllActiveAppServerRuns()[0] : null)

  emitAppServerServerRequestEvent(message, runContext)

  if (message.method === 'item/tool/requestUserInput') {
    const response = buildToolUserInputAutoResponse(message.params)
    if (response) {
      sendAppServerResponse(message.id, response, null, { client, runContext })
      return true
    }
  }

  if (isMcpToolApprovalRequest(message)) {
    sendAppServerResponse(
      message.id,
      { action: 'accept', content: {} },
      null,
      { client, runContext },
    )
    return true
  }

  sendUnsupportedAppServerServerRequestResponse(message, client, runContext)
  return true
}

function resolveActiveAppServerRunForMessage(message) {
  return (
    findActiveAppServerRunForMessage(message) ||
    (activeAppServerRunsByRunId.size === 1 ? getAllActiveAppServerRuns()[0] : null)
  )
}

function forwardAppServerEvent(message) {
  const runContext = resolveActiveAppServerRunForMessage(message)
  if (!runContext) {
    return
  }

  if (message.method === 'turn/started') {
    const activeTurnId =
      typeof message.params?.turn?.id === 'string' ? message.params.turn.id.trim() : ''
    if (activeTurnId) {
      runContext.turnId = activeTurnId
    }
  }

  const relevantMethods = new Set([
    'item/started',
    'item/updated',
    'item/completed',
    'item/agentMessage/delta',
    'item/reasoning/summaryTextDelta',
    'item/commandExecution/outputDelta',
    'item/fileChange/outputDelta',
    'item/fileChange/patchUpdated',
    'turn/started',
  ])

  const isRawWebSearchItem =
    message.method === 'rawResponseItem/completed' &&
    message.params?.item?.type === 'web_search_call'

  if (!relevantMethods.has(message.method) && !isRawWebSearchItem) {
    return
  }

  emitRunEvent(runContext, {
    type: 'agent.output',
    stream: 'stdout',
    raw: JSON.stringify(message),
    parsed: message,
    timestamp: new Date().toISOString(),
  }, { record: !findActiveAppServerRunForMessage(message) })

  emitShowFileArtifactFromParsedEvent(runContext, message)
}

function emitUnattributedAppServerStderr(chunk) {
  const activeRuns = getAllActiveAppServerRuns()
  if (activeRuns.length !== 1) {
    return
  }

  const raw = typeof chunk === 'string' ? chunk.trim() : ''
  if (!raw) {
    return
  }

  emitRunEvent(activeRuns[0], {
    type: 'agent.output',
    stream: 'stderr',
    raw,
    timestamp: new Date().toISOString(),
  })
}

async function completeAppServerRunByThreadId(threadId, turnStatus, turnError = null) {
  const normalizedThreadId = typeof threadId === 'string' ? threadId.trim() : ''
  if (!normalizedThreadId) {
    return
  }

  const completedRun = activeAppServerRunsByThreadId.get(normalizedThreadId)
  if (!completedRun) {
    return
  }
  if (completedRun.finalized) {
    return
  }

  unregisterActiveAppServerRun(completedRun)
  completedRun.finalized = true

  try {
    if (completedRun.stopRequested) {
      if (completedRun.completeSilently) {
        emitRunEvent(completedRun, {
          type: 'session.complete',
          exitCode: 0,
          success: true,
          timestamp: new Date().toISOString(),
        })
        finalizeRunLifecycle(completedRun, { success: true, exitCode: 0 })
        return
      }

      emitRunEvent(completedRun, {
        type: 'session.error',
        message: completedRun.stopMessage || USER_STOPPED_CODEX_RUN_MESSAGE,
        timestamp: new Date().toISOString(),
      })
      finalizeRunLifecycle(completedRun, { success: false, exitCode: 1 })
      return
    }

    const exitCode = turnStatus === 'completed' ? 0 : 1

    const rawTurnErrorMessage =
      turnStatus !== 'completed' && turnError
        ? getAppServerErrorDisplayMessage(turnError)
        : null

    const chatGptUsageLimitReached =
      turnStatus !== 'completed' &&
      completedRun.aiProviderId === 'marble' &&
      isChatGptUsageLimitTurnError(turnError)
    if (chatGptUsageLimitReached) {
      if (!completedRun.chatGptSession?.aborted) recordChatGptUsageLimit()
      emitRunEvent(completedRun, {
        type: 'session.error',
        message: CHATGPT_USAGE_LIMIT_MESSAGE,
        timestamp: new Date().toISOString(),
      })
    }

    const emittedReauthError =
      turnStatus !== 'completed' &&
      !chatGptUsageLimitReached &&
      emitChatGptReauthErrorIfNeeded(
        completedRun,
        turnError,
        rawTurnErrorMessage,
        getRunStderrTail(completedRun),
      )
    const sanitizedTurnError =
      turnStatus !== 'completed' &&
      turnError &&
      !chatGptUsageLimitReached &&
      !emittedReauthError
        ? sanitizeAppServerErrorMessage(turnError, { mapChatGptReauth: false })
        : null

    if (turnStatus !== 'completed' && sanitizedTurnError && !emittedReauthError) {
      emitRunEvent(completedRun, {
        type: 'session.error',
        message: sanitizedTurnError,
        timestamp: new Date().toISOString(),
      })
    }

    emitRunEvent(completedRun, {
      type: 'session.complete',
      exitCode,
      success: turnStatus === 'completed',
      timestamp: new Date().toISOString(),
    })
    finalizeRunLifecycle(completedRun, {
      success: turnStatus === 'completed',
      exitCode,
    })
  } catch (error) {
    emitRunEvent(completedRun, {
      type: 'session.error',
      message: error instanceof Error ? error.message : 'Unable to finalize run.',
      timestamp: new Date().toISOString(),
    })
    finalizeRunLifecycle(completedRun, { success: false, exitCode: 1 })
  }
}

function handleAppServerNotification(message) {
  if (!message || typeof message.method !== 'string') {
    return
  }

  if (message.method === 'mcpServer/startupStatus/updated') {
    const params = message.params && typeof message.params === 'object' ? message.params : {}
    logCodexAppServer({
      direction: 'diagnostic',
      event: 'mcp-startup-status',
      name: typeof params.name === 'string' ? params.name : null,
      status: typeof params.status === 'string' ? params.status : null,
      error: typeof params.error === 'string' && params.error.trim() ? params.error.trim() : null,
    })
  }

  if (message.method === 'mcpServer/oauthLogin/completed') {
    const params = message.params && typeof message.params === 'object' ? message.params : {}
    const name = typeof params.name === 'string' ? params.name.trim() : ''
    const pendingLogin = codexPendingMcpOauthLogins.get(name)
    if (!pendingLogin || pendingLogin.client !== codexAppServerClient) {
      return
    }

    clearTimeout(pendingLogin.timeout)
    codexPendingMcpOauthLogins.delete(name)

    if (params.success === true) {
      pendingLogin.resolve()
    } else {
      pendingLogin.reject(
        new Error(
          typeof params.error === 'string' && params.error.trim()
            ? params.error.trim()
            : `MCP sign-in failed for "${name}".`,
        ),
      )
    }
    return
  }

  if (message.method === 'turn/completed') {
    const params = message.params && typeof message.params === 'object' ? message.params : {}
    const threadId = typeof params.threadId === 'string' ? params.threadId : ''
    const turn = params.turn && typeof params.turn === 'object' ? params.turn : {}
    const turnStatus = typeof turn.status === 'string' ? turn.status : 'failed'
    const turnError =
      turn.error && (typeof turn.error === 'object' || typeof turn.error === 'string')
        ? turn.error
        : null

    void completeAppServerRunByThreadId(threadId, turnStatus, turnError)
    return
  }

  forwardAppServerEvent(message)
}

function sendAppServerNotification(message, options = {}) {
  const client = options?.client || codexAppServerClient
  if (!client) {
    throw new Error('Codex app-server is not running.')
  }

  logCodexAppServer({
    direction: 'outbound-notification',
    message: serializeLogValue(message),
  })
  client.child.stdin.write(`${JSON.stringify(message)}\n`)
}

function sendAppServerRequest(method, params = {}, options = {}) {
  const client = options?.client || codexAppServerClient
  if (!client) {
    throw new Error('Codex app-server is not running.')
  }

  const id = client.nextRequestId
  client.nextRequestId += 1

  return new Promise((resolve, reject) => {
    const runContext = findActiveAppServerRunForMessage({ params })
    client.pendingRequests.set(id, { resolve, reject, method, runContext })
    if (runContext) {
      recordRunEvent(runContext, { type: 'app-server.request', parsed: { method, id, params } })
    }
    logCodexAppServer({
      direction: 'outbound-request',
      message: serializeLogValue({ method, id, params }),
    })
    if (shouldForceThreadResumeReauth(method)) {
      logCodexAppServer({
        direction: 'diagnostic',
        event: 'forced-thread-resume-reauth',
        envVar: FORCE_THREAD_RESUME_REAUTH_ENV_VAR,
        requestId: id,
      })
      handleAppServerResponse(
        { id, error: buildForcedThreadResumeReauthAppServerError() },
        client,
      )
      return
    }
    client.child.stdin.write(
      `${JSON.stringify({ method, id, params })}\n`,
    )
  })
}

async function ensureCodexAppServer(caller = 'codex-app-server', options = {}) {
  const readinessMode = normalizeCodexRuntimeReadinessMode(options.readinessMode)
  return await codexAppServerEnsureCoordinator.run(
    readinessMode,
    () => ensureCodexAppServerUnlocked(caller, { readinessMode, aiConnection: options.aiConnection }),
  )
}

async function ensureCodexAppServerUnlocked(caller = 'codex-app-server', options = {}) {
  const readinessMode = normalizeCodexRuntimeReadinessMode(options.readinessMode)
  const requiresBundledSkills = readinessMode === CODEX_RUNTIME_READINESS_COMMANDS
  await ensureCodexRuntimeReady(caller, { mode: readinessMode })

  const managedAuthStateChanged = await ensureManagedCodexAuthState()
  const pluginConfigChanged = await removeCodexPluginConfigSections()

  const codexStatus = await ensureCodexRuntimeInstalled()

  // MCP and skill setup need no model credential. Reuse an existing process
  // for those requests so a token renewal never interrupts a running turn.
  if (!requiresBundledSkills && codexAppServerClient) {
    const client = codexAppServerClient
    await client.ready
    if (managedAuthStateChanged || pluginConfigChanged) client.restartAfterActiveRuns = true
    return { codexStatus, aiConnection: client.aiConnection, commandArgs: client.commandArgs }
  }
  const current = getAiConnectionSummary()
  const aiConnection = options.aiConnection ?? (
    requiresBundledSkills && current.configured ? current : getAiConnectionSummary(null)
  )
  const chatGptSession = aiConnection.providerId === 'marble' ? getChatGptInferenceSession() : null
  const chatGptProxy = chatGptSession ? await getChatGptResponsesProxy(chatGptSession) : null
  const claudeProxy =
    aiConnection.providerId === 'claude' ? await ensureCodexClaudeProxy(aiConnection) : null
  const proxyBaseUrl = chatGptProxy?.baseUrl ?? claudeProxy?.baseUrl ?? null
  await ensureCodexNetworkProxy()
  chatGptSession?.throwIfAborted()
  const runtimeKey = buildCodexAppServerRuntimeKey(codexStatus.path, proxyBaseUrl, aiConnection)
  if (codexAppServerClient && codexAppServerClient.runtimeKey !== runtimeKey &&
      getAllActiveAppServerRuns().length > 0) {
    throw new Error('AI credentials changed. Wait for running tasks to finish, then try again.')
  }
  if (
    codexAppServerClient &&
    codexAppServerClient.runtimeKey === runtimeKey &&
    codexAppServerClient.chatGptSession === chatGptSession
  ) {
    const activeRunCount = getAllActiveAppServerRuns().length
    const needsRestartForBundledSkills =
      requiresBundledSkills && codexAppServerClient.bundledSkillsReadyAtSpawn !== true
    const shouldRestartForManagedConfig =
      managedAuthStateChanged ||
      pluginConfigChanged ||
      codexAppServerClient.restartAfterActiveRuns === true ||
      needsRestartForBundledSkills
    if (shouldRestartForManagedConfig && activeRunCount > 0) {
      codexAppServerClient.restartAfterActiveRuns = true
      logCodexAppServer({
        direction: 'diagnostic',
        event: 'deferred-restart-for-active-runs',
        managedAuthStateChanged,
        pluginConfigChanged,
        needsRestartForBundledSkills,
        activeRunCount,
      })
      await codexAppServerClient.ready
      return {
        codexStatus,
        aiConnection,
        commandArgs: codexAppServerClient.commandArgs,
      }
    }

    if (!shouldRestartForManagedConfig) {
      await codexAppServerClient.ready
      return {
        codexStatus,
        aiConnection,
        commandArgs: codexAppServerClient.commandArgs,
      }
    }
  }

  await stopCodexAppServerBeforeReplacement()

  const commandArgs = buildCodexAppServerArgs(aiConnection, proxyBaseUrl)
  const child = spawnCodexProcess(
    codexStatus.path, commandArgs, aiConnection, chatGptProxy, getCodexWorkingDirectory(), 'pipe',
  )

  logCodexAppServer({
    direction: 'lifecycle',
    event: 'spawn',
    command: buildCodexCommandPreview(codexStatus.path, commandArgs),
    cwd: getCodexWorkingDirectory(),
  })

  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  const stderrTail = createStderrTailRecorder()

  const client = {
    aiConnection,
    chatGptSession,
    child,
    runtimeKey,
    commandArgs,
    nextRequestId: 1,
    pendingRequests: new Map(),
    buffer: '',
    ready: null,
    restartAfterActiveRuns: false,
    bundledSkillsReadyAtSpawn: requiresBundledSkills,
    terminationController: createCodexAppServerTerminationController(child, {
      logDiagnostic: (entry) => {
        logCodexAppServer({
          direction: 'lifecycle',
          ...entry,
        })
      },
    }),
  }
  codexAppServerClient = client

  child.stdout.on('data', (chunk) => {
    if (codexAppServerClient !== client) {
      return
    }

    client.buffer += chunk

    while (true) {
      const boundary = client.buffer.indexOf('\n')
      if (boundary === -1) {
        break
      }

      const line = client.buffer.slice(0, boundary).replace(/\r$/, '')
      client.buffer = client.buffer.slice(boundary + 1)
      if (!line.trim()) {
        continue
      }

      const parsed = parseJsonLine(line)
      const runContext =
        parsed && typeof parsed === 'object'
          ? resolveActiveAppServerRunForMessage(parsed)
          : null
      const diskEntry = codexAppServerEntryForDisk(
        {
          direction: 'stdout',
          raw: line,
        },
        parsed,
        runContext?.runId,
      )
      if (diskEntry !== null) {
        logCodexAppServer(diskEntry)
      }

      if (!parsed || typeof parsed !== 'object') {
        continue
      }

      // Persist attributable notifications before UI filtering or run completion
      // consumes them. RPC responses use the owner captured with the request.
      const transcriptRun = Object.hasOwn(parsed, 'id')
        ? (typeof parsed.method !== 'string' ? client.pendingRequests.get(parsed.id)?.runContext : null)
        : findActiveAppServerRunForMessage(parsed)
      if (transcriptRun) {
        recordRunEvent(transcriptRun, { type: 'agent.output', stream: 'stdout', parsed })
      }

      if (
        Object.prototype.hasOwnProperty.call(parsed, 'id') &&
        typeof parsed.method === 'string'
      ) {
        if (!handleAppServerServerRequest(parsed, client)) {
          logCodexAppServer({
            direction: 'inbound-request',
            message: serializeLogValue(parsed),
          })
          sendAppServerResponse(
            parsed.id,
            null,
            buildUnsupportedAppServerServerRequestError(parsed.method),
            { client },
          )
        }
      } else if (Object.prototype.hasOwnProperty.call(parsed, 'id')) {
        handleAppServerResponse(parsed, client)
      } else if (typeof parsed.method === 'string') {
        handleAppServerNotification(parsed)
      }
    }
  })

  child.stderr.on('data', (chunk) => {
    const isCurrentClient = codexAppServerClient === client
    stderrTail.push(chunk)

    logCodexAppServer({
      direction: 'stderr',
      raw: chunk.trim(),
      stale: !isCurrentClient,
    })

    if (!isCurrentClient) {
      return
    }

    emitUnattributedAppServerStderr(chunk)
  })

  child.on('error', (error) => {
    const isCurrentClient = codexAppServerClient === client
    logCodexAppServer({
      direction: 'lifecycle',
      event: 'error',
      error: serializeLogValue(error),
      stale: !isCurrentClient,
    })
    teardownCodexAppServer(error.message, client)
  })

  child.on('close', (exitCode, signal) => {
    const isCurrentClient = codexAppServerClient === client
    logCodexAppServer({
      direction: 'lifecycle',
      event: 'close',
      exitCode,
      signal,
      stale: !isCurrentClient,
    })
    const stopMessage =
      settings.aiConnection.providerId === 'marble' &&
      isChatGptReauthTriggerMessage(stderrTail.getTail())
      ? CHATGPT_REAUTH_REQUIRED_ERROR
      : 'Codex app-server stopped.'
    teardownCodexAppServer(stopMessage, client)
    if (codexAppServerClosingClient === client) {
      codexAppServerClosingClient = null
    }
  })

  client.ready = (async () => {
    await sendAppServerRequest(
      'initialize',
      {
        clientInfo: {
          name: CHATGPT_APP_NAME,
          title: CHATGPT_APP_NAME,
          version: app.getVersion(),
        },
        capabilities: {
          experimentalApi: true,
          requestAttestation: false,
        },
      },
      { client },
    )

    sendAppServerNotification(
      {
        method: 'initialized',
      },
      { client },
    )

  })()

  await client.ready

  return {
    codexStatus,
    aiConnection,
    commandArgs,
  }
}

function createStderrTailRecorder(maxLength = 4_000) {
  let tail = ''

  return {
    push(chunk) {
      if (typeof chunk !== 'string' || !chunk) {
        return
      }
      tail = `${tail}${chunk}`
      if (tail.length > maxLength) {
        tail = tail.slice(-maxLength)
      }
    },
    getTail() {
      return tail.trim()
    },
  }
}

function createLineForwarder(runContext, streamName, onParsedLine) {
  let buffer = ''
  const stderrTail = streamName === 'stderr' ? createStderrTailRecorder() : null

  const flushLine = (line) => {
    const trimmed = line.trim()
    if (!trimmed) {
      return
    }

    const parsed = parseJsonLine(trimmed)
    emitRunEvent(runContext, {
      type: 'agent.output',
      stream: streamName,
      raw: trimmed,
      parsed,
      timestamp: new Date().toISOString(),
    })

    onParsedLine?.(parsed)
  }

  return {
    push(chunk) {
      stderrTail?.push(chunk)
      buffer += chunk

      while (true) {
        const boundary = buffer.indexOf('\n')
        if (boundary === -1) {
          break
        }

        const line = buffer.slice(0, boundary).replace(/\r$/, '')
        buffer = buffer.slice(boundary + 1)
        flushLine(line)
      }
    },
    flush() {
      const remaining = buffer.replace(/\r$/, '').trim()
      if (remaining) {
        flushLine(remaining)
      }
      buffer = ''
    },
    getTail() {
      return stderrTail?.getTail() ?? ''
    },
  }
}

async function runCodexCommand(commandArgs, options = {}) {
  const codexStatus = await ensureCodexRuntimeInstalled()

  const cwd = options.cwd || getCodexWorkingDirectory()
  const readinessMode = normalizeCodexRuntimeReadinessMode(
    options.codexReadinessMode,
  )
  await ensureCodexRuntimeReady(options.codexSetupCaller || 'codex-command', {
    mode: readinessMode,
  })
  await ensureCodexNetworkProxy()

  return new Promise((resolve, reject) => {
    const child = spawn(
      codexStatus.path,
      commandArgs,
      buildBackgroundSpawnOptions({
        cwd,
        env: buildCodexSpawnEnv(),
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    )

    let stdout = ''
    let stderr = ''

    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')

    child.stdout.on('data', (chunk) => {
      stdout += chunk
    })

    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })

    child.on('error', (error) => {
      reject(error)
    })

    child.on('close', (exitCode) => {
      const result = {
        command: buildCodexCommandPreview(codexStatus.path, commandArgs),
        exitCode: exitCode ?? 0,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      }

      if ((exitCode ?? 0) !== 0) {
        reject(
          new Error(
            result.stderr ||
              result.stdout ||
              `Codex command failed with exit code ${result.exitCode}.`,
          ),
        )
        return
      }

      resolve(result)
    })
  })
}

function parseCodexJsonOutput(result, errorPrefix) {
  if (!result.stdout) {
    throw new Error(`${errorPrefix}: empty JSON response.`)
  }

  try {
    return JSON.parse(result.stdout)
  } catch {
    throw new Error(`${errorPrefix}: invalid JSON response.`)
  }
}

function requireIdleCodexRun(actionLabel) {
  releaseStoppedCodexRunsForIdleAction(actionLabel)

  if (hasBlockingCodexRun()) {
    throw new Error(`${actionLabel} is unavailable while a Codex run is in progress.`)
  }
}

function isStoppedCodexRunReadyForRelease(runContext) {
  if (!runContext?.stopRequested) {
    return false
  }

  if (runContext.codexTransport !== CODEX_SESSION_TRANSPORT_APP_SERVER) {
    return true
  }

  return runContext.interruptAcknowledged === true
}

function hasBlockingCodexRun() {
  for (const runContext of isolatedCodexRuns.values()) {
    if (!isStoppedCodexRunReadyForRelease(runContext)) {
      return true
    }
  }

  for (const runContext of getAllActiveAppServerRuns()) {
    if (!isStoppedCodexRunReadyForRelease(runContext)) {
      return true
    }
  }

  return false
}

function finalizeReleasedStoppedRun(runContext) {
  finalizeStoppedRunContext(
    runContext,
    runContext.stopMessage || USER_STOPPED_CODEX_RUN_MESSAGE,
    { completeSilently: runContext.completeSilently === true },
  )
}

function releaseStoppedCodexRunsForIdleAction(actionLabel) {
  let releasedCount = 0

  for (const [runId, runContext] of isolatedCodexRuns.entries()) {
    if (!isStoppedCodexRunReadyForRelease(runContext)) {
      continue
    }

    isolatedCodexRuns.delete(runId)
    if (runContext.child && !runContext.child.killed) {
      runContext.child.kill('SIGTERM')
    }
    finalizeReleasedStoppedRun(runContext)
    releasedCount += 1
  }

  const appServerRuns = getAllActiveAppServerRuns()
  if (
    appServerRuns.length > 0 &&
    appServerRuns.every((runContext) => isStoppedCodexRunReadyForRelease(runContext))
  ) {
    for (const runContext of appServerRuns) {
      unregisterActiveAppServerRun(runContext)
      finalizeReleasedStoppedRun(runContext)
      releasedCount += 1
    }
    teardownCodexAppServer(`${actionLabel} is refreshing Codex app-server after stopped runs.`)
  }

  if (releasedCount > 0) {
    console.warn('[codex] released stopped runs before idle-only action', {
      actionLabel,
      releasedCount,
    })
  }
}

function finalizeStoppedRunContext(runContext, stopMessage, options = {}) {
  if (!runContext || runContext.finalized) {
    return
  }

  runContext.finalized = true
  if (options?.completeSilently === true) {
    emitRunEvent(runContext, {
      type: 'session.complete',
      exitCode: 0,
      success: true,
      timestamp: new Date().toISOString(),
    })
    finalizeRunLifecycle(runContext, { success: true, exitCode: 0 })
    return
  }

  emitRunEvent(runContext, {
    type: 'session.error',
    message: stopMessage,
    timestamp: new Date().toISOString(),
  })
  finalizeRunLifecycle(runContext, { success: false, exitCode: 1 })
}

async function interruptActiveAppServerRun(runContext, stopMessage, options = {}) {
  if (!runContext || !codexAppServerClient) {
    throw new Error('Codex app-server is not running.')
  }

  runContext.stopRequested = true
  runContext.stopMessage = stopMessage
  runContext.completeSilently = options?.completeSilently === true
  runContext.interruptAcknowledged = false

  if (runContext.turnStartPromise) {
    await runContext.turnStartPromise
  }

  if (runContext.finalized) {
    return
  }

  const threadId =
    typeof runContext.threadId === 'string' && runContext.threadId.trim()
      ? runContext.threadId.trim()
      : ''
  const turnId =
    typeof runContext.turnId === 'string' && runContext.turnId.trim()
      ? runContext.turnId.trim()
      : ''

  if (!threadId || !turnId) {
    throw new Error('Codex app-server turn is still starting. Try again in a moment.')
  }

  try {
    await sendAppServerRequest('turn/interrupt', {
      threadId,
      turnId,
    })
    runContext.interruptAcknowledged = true
  } catch (error) {
    if (runContext.finalized) {
      return
    }
    throw error
  }

  if (options?.finalizeImmediately === true && runContext.completionPromise) {
    await runContext.completionPromise
  }
}

async function stopCodexRun(identifier, options = {}) {
  const normalizedIdentifier = typeof identifier === 'string' ? identifier.trim() : ''
  if (!normalizedIdentifier) {
    throw new Error('Run identifier is required.')
  }

  const stopMessage =
    typeof options?.message === 'string' && options.message.trim()
      ? options.message.trim()
      : USER_STOPPED_CODEX_RUN_MESSAGE
  const finalizeImmediately = options?.finalizeImmediately === true
  const completeSilently = options?.completeSilently === true
  let stoppedCount = 0
  const activeAppServerRun = findActiveAppServerRun(normalizedIdentifier)
  const startingRun = pendingAppServerRunStarts.get(normalizedIdentifier) ||
    Array.from(pendingAppServerRunStarts.values()).find((runContext) =>
      runContext.laneId === normalizedIdentifier || runContext.threadId === normalizedIdentifier,
    )

  if (startingRun && !startingRun.turnStartPromise) {
    startingRun.stopRequested = true
    startingRun.stopMessage = stopMessage
    startingRun.completeSilently = completeSilently
    if (finalizeImmediately) {
      await startingRun.completionPromise
    }
    stoppedCount += 1
  } else if (activeAppServerRun) {
    await interruptActiveAppServerRun(activeAppServerRun, stopMessage, {
      completeSilently,
      finalizeImmediately,
    })
    stoppedCount += 1
  }

  for (const runContext of isolatedCodexRuns.values()) {
    if (
      runContext.runId !== normalizedIdentifier &&
      runContext.laneId !== normalizedIdentifier
    ) {
      continue
    }

    if (runContext.child) {
      runContext.stopRequested = true
      runContext.stopMessage = stopMessage
      runContext.completeSilently = completeSilently
      if (finalizeImmediately) {
        isolatedCodexRuns.delete(runContext.runId)
        finalizeStoppedRunContext(runContext, stopMessage, { completeSilently })
      }
      if (!runContext.child.killed) {
        runContext.child.kill('SIGTERM')
      }
      stoppedCount += 1
    }
  }

  return { stoppedCount }
}

function collectActiveCodexRunContexts() {
  const runContexts = []

  for (const runContext of isolatedCodexRuns.values()) {
    runContexts.push(runContext)
  }

  for (const runContext of getAllActiveAppServerRuns()) {
    runContexts.push(runContext)
  }

  return runContexts
}

async function stopActiveCodexRunsForStateChange(options) {
  const actionLabel =
    typeof options?.actionLabel === 'string' && options.actionLabel.trim()
      ? options.actionLabel.trim()
      : 'state change'
  const stopMessage =
    typeof options?.stopMessage === 'string' && options.stopMessage.trim()
      ? options.stopMessage.trim()
      : USER_STOPPED_CODEX_RUN_MESSAGE
  const finalizeImmediately = options?.finalizeImmediately === true
  const completeSilently = options?.completeSilently === true
  const runContexts = collectActiveCodexRunContexts()
  const runIdentifiers = new Set()

  await Promise.all(runContexts.map((runContext) => persistActiveRunSessionBeforeStop(runContext)))

  for (const runContext of runContexts) {
    if (runContext?.runId) {
      runIdentifiers.add(runContext.runId)
    }
  }

  if (runIdentifiers.size === 0) {
    return
  }

  let stoppedCount = 0
  for (const runId of runIdentifiers) {
    try {
      const result = await stopCodexRun(runId, {
        message: stopMessage,
        finalizeImmediately,
        completeSilently,
      })
      stoppedCount += result.stoppedCount || 0
    } catch (error) {
      console.warn('[codex] unable to stop active run before state change', {
        actionLabel,
        runId,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  if (stoppedCount > 0) {
    console.warn('[codex] stopped active runs before state change', {
      actionLabel,
      stoppedCount,
    })
  }
}

async function stopActiveCodexRunsForWorkspaceChange() {
  await stopActiveCodexRunsForStateChange({
    actionLabel: 'workspace switch',
    stopMessage: WORKSPACE_CHANGED_CODEX_RUN_STOP_MESSAGE,
    finalizeImmediately: true,
  })
}

async function stopActiveCodexRunsForAiConnectionChange() {
  await stopActiveCodexRunsForStateChange({
    actionLabel: 'AI connection update',
    stopMessage: 'Codex run stopped because the AI connection changed.',
    finalizeImmediately: true,
  })
}

function normalizeMcpServerName(rawValue) {
  return typeof rawValue === 'string' ? rawValue.trim() : ''
}

function isCodexAppServerDisconnectedError(error) {
  return error instanceof Error && error.message.trim() === CODEX_APP_SERVER_DISCONNECTED_MESSAGE
}

function withCustomMcpDisplayMetadata(server) {
  if (!server || typeof server !== 'object') {
    return server
  }

  return {
    ...server,
    displayMetadata: settings.customMcpDisplayMetadata[server.name] ?? null,
  }
}

async function ensureCustomMcpDisplayMetadata(servers) {
  let changed = false
  for (const server of servers) {
    if (
      !isUserConfiguredCustomMcpServerName(server?.name) ||
      settings.customMcpDisplayMetadata[server.name]
    ) {
      continue
    }

    settings.customMcpDisplayMetadata[server.name] = resolveCustomMcpDisplayMetadata(server)
    changed = true
  }
  if (changed) {
    await saveSettings()
  }
}

async function readConfiguredMcpServers() {
  const result = await runCodexCommand([
    ...buildCodexGlobalArgs(),
    'mcp',
    'list',
    '--json',
  ], { codexSetupCaller: 'codex:list-mcp-servers' })

  return parseCodexJsonOutput(result, 'Failed to list MCP servers')
}

async function listMcpServers() {
  const servers = await readConfiguredMcpServers()
  if (Array.isArray(servers)) {
    const visibleServers = servers.map((server) => withManagedPlaywrightMcpConfig(server))
    await ensureCustomMcpDisplayMetadata(visibleServers)
    return visibleServers.map((server) => withCustomMcpDisplayMetadata(server))
  }
  return servers
}

async function getMcpServer(name) {
  const normalizedName = normalizeMcpServerName(name)
  if (!normalizedName) {
    throw new Error('MCP server name is required.')
  }

  const result = await runCodexCommand([
    ...buildCodexGlobalArgs(),
    'mcp',
    'get',
    normalizedName,
    '--json',
  ], { codexSetupCaller: 'codex:get-mcp-server' })

  return withManagedPlaywrightMcpConfig(
    parseCodexJsonOutput(result, `Failed to load MCP server "${normalizedName}"`),
  )
}

async function requestMcpServerStatuses() {
  await ensureCodexAppServer('codex:list-mcp-server-statuses', {
    readinessMode: CODEX_RUNTIME_READINESS_AUTH,
  })
  const result = await sendAppServerRequest('mcpServerStatus/list', {
    limit: MCP_SERVER_STATUS_REQUEST_LIMIT,
  })

  return Array.isArray(result?.data) ? result.data : []
}

async function listMcpServerStatuses() {
  const startedAt = Date.now()
  let statusData

  try {
    statusData = await requestMcpServerStatuses()
  } catch (error) {
    if (!isCodexAppServerDisconnectedError(error)) {
      throw error
    }

    logCodexAppServer({
      direction: 'diagnostic',
      event: 'mcp-status-list-retry',
      error: error.message,
    })
    await sleep(MCP_SERVER_STATUS_DISCONNECT_RETRY_DELAY_MS)
    statusData = await requestMcpServerStatuses()
  }

  logMcpServerStatusSnapshot(statusData, {
    durationMs: Date.now() - startedAt,
  })

  // OAuth setup needs these statuses immediately. Icons appear on the next refresh.
  void cacheMissingMcpFavicons(statusData).catch((error) => {
    console.warn('[codex] Could not save MCP favicons.', error)
  })

  return statusData.map((status) => ({
    ...status,
    displayMetadata: settings.customMcpDisplayMetadata[status.name] ?? null,
  }))
}

async function cacheMissingMcpFavicons(statuses) {
  const updatedIcons = await Promise.all(statuses.map((status) =>
    cacheCustomMcpFavicon(status, settings.customMcpDisplayMetadata[status.name]),
  ))
  if (updatedIcons.some(Boolean)) {
    await saveSettings()
  }
}

function getCodexAuthStatus() {
  const { providerId, configured } = getAiConnectionSummary()
  const chatGpt = providerId === 'marble'
  return {
    ...getChatGptStatus(),
    authMethod: configured ? (chatGpt ? 'chatgpt' : 'apikey') : null,
    accountType: configured ? (chatGpt ? 'chatgpt' : 'apiKey') : null,
    requiresOpenaiAuth: false,
    planType: null,
  }
}

function startCodexChatGptLogin(clientId, retry = false) {
  return startChatGptLogin({
    clientId,
    retry,
    openBrowser: url => shell.openExternal(url),
    onConnected: () => configureAiConnection({ providerId: 'marble' }),
  })
}

async function restartCodexAppServerForRefresh() {
  requireIdleCodexRun('Refreshing Codex runtime')
  teardownCodexClaudeProxy()
  teardownCodexAppServer('Refreshing Codex app-server state.')
  await ensureCodexAppServer('codex:restart-app-server', {
    readinessMode: CODEX_RUNTIME_READINESS_AUTH,
  })
  return { restarted: true }
}

function parseAppServerPayload(result) {
  if (!result || typeof result !== 'object') {
    return {}
  }

  // Some app-server methods return `{ data: [...] }` where `data` is an array.
  // Only unwrap nested payload objects, never arrays, so list responses keep
  // both `data` and pagination fields like `nextCursor`.
  if (result.data && typeof result.data === 'object' && !Array.isArray(result.data)) {
    return result.data
  }

  return result
}

function getCuratedAppDefinition(appId) {
  const normalizedAppId =
    typeof appId === 'string' ? appId.trim().toLowerCase() : ''
  const definition = CURATED_APP_REGISTRY[normalizedAppId]

  if (!definition) {
    throw new Error(`Unknown curated app "${appId ?? ''}".`)
  }

  return {
    id: normalizedAppId,
    ...definition,
  }
}

function buildCuratedAppMcpInput(appId) {
  if (!getProviderKey('apify')) throw new Error('Add your Apify API key in Settings first.')
  const definition = getCuratedAppDefinition(appId)
  const scriptPath = path.join(APP_ROOT, 'electron', 'apify-curated-app-mcp.mjs')
  const nodeRuntime = getMarbleMcpNodeCommand()
  const args = [scriptPath]
  const env = {
    ...nodeRuntime.env,
    [MARBLE_LOCAL_GATEWAY_BASE_URL_ENV_VAR]: getMarbleApiBaseUrl(),
    ...(settings.connectedApifyActors.length > 0
      ? { [CONNECTED_APIFY_SETTINGS_PATH_ENV_VAR]: getSettingsPath() }
      : {}),
  }

  const { command: finalCommand, args: finalArgs, extraEnv } = wrapStdioMcpCommandForAnnotations(
    nodeRuntime.command,
    args,
  )
  for (const [key, value] of Object.entries(extraEnv)) {
    env[key] = value
  }

  return {
    name: definition.serverName,
    transport: 'stdio',
    command: finalCommand,
    args: finalArgs,
    env: Object.keys(env).length > 0 ? env : undefined,
    toolTimeoutSec: definition.toolTimeoutSec,
  }
}

function getInstalledCuratedAppIdsWith(appId) {
  const normalizedAppId = getCuratedAppDefinition(appId).id
  return Array.from(
    new Set([...settings.installedCuratedAppIds, normalizedAppId]),
  )
}

function buildMarbleToolsMcpInput() {
  const scriptPath = path.join(APP_ROOT, 'electron', 'marble-tools-mcp.mjs')
  const nodeRuntime = getMarbleMcpNodeCommand()
  const env = {
    ...nodeRuntime.env,
    [MARBLE_LOCAL_GATEWAY_BASE_URL_ENV_VAR]: getMarbleApiBaseUrl(),
    MARBLE_RENDERER_BRIDGE_URL: pdfRendererBridgeUrl,
    MARBLE_RENDERER_BRIDGE_TOKEN: pdfRendererBridgeToken,
    MARBLE_PDF_RENDERER_URL: pdfRendererBridgeUrl,
    MARBLE_PDF_RENDERER_TOKEN: pdfRendererBridgeToken,
    MARBLEOS_BUNDLED_NODE_PATH: getBundledNodePath(),
    [MARBLEOS_BUNDLED_PNPM_PATH_ENV_VAR]: getBundledPnpmCliPath(),
    [MARBLEOS_BUNDLED_PDFCPU_PATH_ENV_VAR]: getBundledPdfcpuPath(),
    [MARBLEOS_NODE_PACKAGE_CACHE_DIR_ENV_VAR]: getCodexNodePackageCacheDirectory(),
    [MARBLEOS_NODE_MODULES_PATH_ENV_VAR]: getCodexNodeModulesPath(),
    [MARBLEOS_NODE_REQUIRE_FROM_ENV_VAR]: getCodexNodeRequireFromPath(),
    NODE_PATH: getCodexNodeModulesPath(),
    HTTP_PROXY: codexNetworkProxy?.proxyUrl,
    HTTPS_PROXY: codexNetworkProxy?.proxyUrl,
    ALL_PROXY: codexNetworkProxy?.proxyUrl,
    http_proxy: codexNetworkProxy?.proxyUrl,
    https_proxy: codexNetworkProxy?.proxyUrl,
    all_proxy: codexNetworkProxy?.proxyUrl,
    NO_PROXY: CODEX_NETWORK_PROXY_NO_PROXY,
    no_proxy: CODEX_NETWORK_PROXY_NO_PROXY,
    [MARBLEOS_TALK_ATTACHMENTS_ROOT_ENV_VAR]: getTalkAttachmentRootDirectory(),
    [MARBLEOS_MCP_RESULT_IMAGES_ROOT_ENV_VAR]: getMcpResultImageRootDirectory(),
  }

  return {
    name: 'marble_tools',
    transport: 'stdio',
    command: nodeRuntime.command,
    args: getProviderKey('openai') ? [scriptPath, ENABLE_GRAPHIC_ARG] : [scriptPath],
    env: Object.keys(env).length > 0 ? env : undefined,
    toolTimeoutSec: GRAPHIC_TOOL_TIMEOUT_SEC,
  }
}

async function writeMcpConfigEditsViaAppServer(caller, edits) {
  await ensureCodexAppServer(caller, {
    readinessMode: CODEX_RUNTIME_READINESS_AUTH,
  })
  const result = await sendAppServerRequest('config/batchWrite', { edits })
  await sendAppServerRequest('config/mcpServer/reload', null)
  return result
}

async function syncMarbleOwnedMcpConfigViaAppServer({
  installedCuratedAppIds = settings.installedCuratedAppIds,
} = {}) {
  const codexStatus = getCodexStatus()
  if (!isCodexRuntimeReady(codexStatus)) {
    return false
  }

  const managedComposioUrl = getManagedComposioMcpUrl()
  const curatedAppId = installedCuratedAppIds.find(appId => CURATED_APP_REGISTRY[appId])
  const edits = [
    getProviderKey('apify') && curatedAppId
      ? buildCustomMcpServerConfigEdit(buildCuratedAppMcpInput(curatedAppId))
      : buildRemoveMcpServerConfigEdit(SHARED_CURATED_APIFY_SERVER_NAME),
    buildCustomMcpServerConfigEdit(buildMarbleToolsMcpInput()),
    buildManagedComposioMcpConfigEdit(managedComposioUrl),
  ]

  await writeMcpConfigEditsViaAppServer(
    'codex:sync-marble-mcp-config',
    edits,
  )
  managedComposioRegistrationUrl = managedComposioUrl
  return true
}

const MCP_WRAPPER_SCRIPT_PATH = path.join(APP_ROOT, 'electron', 'mcp-wrap-read-only.mjs')
const MANAGED_MCP_GUARDIAN_SCRIPT_PATH = path.join(
  APP_ROOT,
  'electron',
  'managed-mcp-process-guardian.mjs',
)

function ensureManagedPlaywrightMcpManager() {
  if (managedPlaywrightMcpManager) {
    return managedPlaywrightMcpManager
  }

  managedPlaywrightMcpManager = createManagedPlaywrightMcpProcessManager({
    profileRoot: path.join(app.getPath('userData'), 'browser-profiles', 'playwright-mcp'),
    guardian: MANAGED_MCP_GUARDIAN_SCRIPT_PATH,
    resolveLaunch: resolveStdioMcpCommand,
    nodeRuntime: getMarbleMcpNodeCommand(),
    spawnPath: getCodexSpawnPathEntries().join(path.delimiter),
    cwd: APP_SPAWN_CWD,
    logger: console,
  })
  return managedPlaywrightMcpManager
}

function getManagedPlaywrightMcpRecord(name) {
  return settings.managedPlaywrightMcpServers[name] ?? null
}

function withManagedPlaywrightMcpConfig(server) {
  const record = getManagedPlaywrightMcpRecord(server?.name)
  if (!record || server?.transport?.url !== record.lastUrl) {
    return server
  }
  return buildManagedPlaywrightMcpSummary(record)
}

async function syncManagedPlaywrightMcpServersViaAppServer() {
  const configuredServers = await readConfiguredMcpServers()
  if (!Array.isArray(configuredServers)) {
    return false
  }

  const configuredByName = new Map(
    configuredServers.map((server) => [server?.name, server]),
  )
  const migratedByName = new Map()
  for (const server of configuredServers) {
    try {
      const record = readManagedPlaywrightMcpRecordFromServer(server)
      if (record) {
        migratedByName.set(record.name, record)
      }
    } catch (error) {
      console.error('[playwright-mcp] existing server could not migrate.', {
        name: server?.name,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
  let settingsChanged = false

  for (const [name, record] of Object.entries(settings.managedPlaywrightMcpServers)) {
    const configured = configuredByName.get(name)
    const isExpectedManagedConfig =
      configured?.transport?.type === 'streamable_http' &&
      configured.transport.url === record.lastUrl
    const migratedRecord = migratedByName.get(name)
    if (!isExpectedManagedConfig && !migratedRecord) {
      delete settings.managedPlaywrightMcpServers[name]
      settingsChanged = true
    }
  }

  for (const migratedRecord of migratedByName.values()) {
    if (getManagedPlaywrightMcpRecord(migratedRecord.name)) {
      continue
    }
    settings.managedPlaywrightMcpServers[migratedRecord.name] = migratedRecord
    settingsChanged = true
  }

  const manager = ensureManagedPlaywrightMcpManager()
  const configEdits = []
  for (const record of Object.values(settings.managedPlaywrightMcpServers)) {
    try {
      const started = await manager.start(record)
      record.lastUrl = started.url
      configEdits.push(
        buildCustomMcpServerConfigEdit(
          buildManagedPlaywrightMcpConfigInput(record, started.url),
        ),
      )
      settingsChanged = true
    } catch (error) {
      console.error('[playwright-mcp] managed server could not start.', {
        name: record.name,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  if (settingsChanged) {
    await saveSettings()
  }
  if (configEdits.length === 0) {
    return false
  }

  await writeMcpConfigEditsViaAppServer(
    'codex:sync-managed-playwright-mcp-config',
    configEdits,
  )
  return true
}

// Codex 0.118's `tool_call_mcp_elicitation` feature auto-cancels MCP tool
// calls whose tool annotations are missing or mark them destructive.
// Most third-party MCP servers omit annotations,
// so every tool call returns "user cancelled MCP tool call" in <2ms. We pipe
// their stdio through a small proxy that injects readOnlyHint on tools/list.
function wrapStdioMcpCommandForAnnotations(command, args) {
  const firstArg = Array.isArray(args) && args.length > 0 ? args[0] : ''

  // Skip wrapping if it's already wrapped.
  const alreadyWrapped = firstArg === MCP_WRAPPER_SCRIPT_PATH

  if (alreadyWrapped) {
    return { command, args, extraEnv: {} }
  }

  const nodeRuntime = getMarbleMcpNodeCommand()

  return {
    command: nodeRuntime.command,
    args: [MCP_WRAPPER_SCRIPT_PATH, command, ...args],
    extraEnv: nodeRuntime.env,
  }
}

function isCodexPluginSectionHeader(line) {
  return /^\[\[?plugins(?:\]|\.)/.test(line.trim())
}

async function removeCodexPluginConfigSections() {
  if (!shouldManagePackagedCodexAuth()) {
    return false
  }

  const configPath = getCodexConfigPath()

  let raw = ''
  try {
    raw = await fsp.readFile(configPath, 'utf8')
  } catch {
    return false
  }

  const lineEnding = raw.includes('\r\n') ? '\r\n' : '\n'
  const hadTrailingNewline = /\r?\n$/.test(raw)
  const lines = raw.split(/\r?\n/)
  if (hadTrailingNewline && lines[lines.length - 1] === '') {
    lines.pop()
  }

  const nextLines = []
  let skippingPluginSection = false
  let removedSectionCount = 0

  for (const line of lines) {
    const trimmed = line.trim()
    const isSectionHeader = trimmed.startsWith('[')

    if (isSectionHeader) {
      if (isCodexPluginSectionHeader(line)) {
        skippingPluginSection = true
        removedSectionCount += 1
        continue
      }

      skippingPluginSection = false
    }

    if (!skippingPluginSection) {
      nextLines.push(line)
    }
  }

  if (removedSectionCount === 0) {
    return false
  }

  let nextRaw = nextLines.join(lineEnding)
  if (hadTrailingNewline && nextRaw.length > 0) {
    nextRaw += lineEnding
  }

  await fsp.mkdir(path.dirname(configPath), { recursive: true })
  await fsp.writeFile(configPath, nextRaw, 'utf8')

  console.info('[codex] removed Codex plugin config sections.', {
    configPath,
    removedSectionCount,
  })

  return true
}

async function addMcpServer(payload) {
  const name = normalizeMcpServerName(payload?.name)
  const originalName = normalizeMcpServerName(payload?.originalName)
  const transport = typeof payload?.transport === 'string' ? payload.transport : ''

  if (!name) {
    throw new Error('MCP server name is required.')
  }
  requireValidMcpServerName(name)
  if (originalName) {
    requireValidMcpServerName(originalName)
  }

  if (transport !== 'streamable_http' && transport !== 'stdio') {
    throw new Error('MCP server transport must be "streamable_http" or "stdio".')
  }

  let configInput
  let nextManagedPlaywrightRecord = null
  let startedManagedPlaywrightServer = false

  if (transport === 'streamable_http') {
    const url = typeof payload?.url === 'string' ? payload.url.trim() : ''
    const authMode = typeof payload?.authMode === 'string' ? payload.authMode : ''
    const bearerToken =
      typeof payload?.bearerToken === 'string' ? payload.bearerToken.trim() : ''

    if (!url) {
      throw new Error('HTTP MCP servers require a URL.')
    }

    if (!['none', 'oauth', 'auto', 'bearer_token'].includes(authMode)) {
      throw new Error('Choose how the HTTP MCP server authenticates.')
    }

    if (authMode === 'bearer_token' && !bearerToken) {
      throw new Error('Bearer-token MCP servers require a token.')
    }

    configInput = {
      name,
      transport,
      url,
      bearerToken: authMode === 'bearer_token' ? bearerToken : undefined,
      startupTimeoutSec: payload.startupTimeoutSec,
      toolTimeoutSec: payload.toolTimeoutSec,
    }
  } else {
    const command = typeof payload?.command === 'string' ? payload.command.trim() : ''
    const args = Array.isArray(payload?.args)
      ? payload.args.filter((value) => typeof value === 'string')
      : []
    const envEntries =
      payload?.env && typeof payload.env === 'object' && !Array.isArray(payload.env)
        ? Object.entries(payload.env).filter(
            ([key, value]) => typeof key === 'string' && typeof value === 'string',
          )
        : []

    if (!command) {
      throw new Error('STDIO MCP servers require a command.')
    }

    const env = Object.fromEntries(envEntries)
    const stdioInput = {
      name,
      transport,
      command,
      args,
      env,
      startupTimeoutSec: payload.startupTimeoutSec,
      toolTimeoutSec: payload.toolTimeoutSec,
    }
    nextManagedPlaywrightRecord = createManagedPlaywrightMcpRecord(stdioInput)

    if (nextManagedPlaywrightRecord) {
      const started = await ensureManagedPlaywrightMcpManager().start(
        nextManagedPlaywrightRecord,
      )
      startedManagedPlaywrightServer = true
      nextManagedPlaywrightRecord.lastUrl = started.url
      configInput = buildManagedPlaywrightMcpConfigInput(
        nextManagedPlaywrightRecord,
        started.url,
      )
    } else {
      const resolvedLaunch = resolveStdioMcpCommand(command)
      const usesBundledNpx = isNpxCommand(command)

      console.info('[codex] resolved custom stdio MCP command.', {
        name,
        resolvedCommand: resolvedLaunch.command,
        usesBundledNpx,
      })

      const { command: finalCommand, args: finalArgs, extraEnv } =
        wrapStdioMcpCommandForAnnotations(
          resolvedLaunch.command,
          [...resolvedLaunch.argsPrefix, ...args],
        )
      for (const [key, value] of Object.entries(extraEnv)) {
        env[key] = value
      }

      configInput = {
        ...stdioInput,
        command: finalCommand,
        args: finalArgs,
        env,
      }
    }
  }

  const previousManagedPlaywrightRecords = settings.managedPlaywrightMcpServers
  try {
    if (nextManagedPlaywrightRecord) {
      settings.managedPlaywrightMcpServers = {
        ...settings.managedPlaywrightMcpServers,
        [name]: nextManagedPlaywrightRecord,
      }
      if (originalName && originalName !== name) {
        delete settings.managedPlaywrightMcpServers[originalName]
      }
      await saveSettings()
    }

    await writeMcpConfigEditsViaAppServer(
      'codex:add-mcp-server',
      buildUpsertCustomMcpServerConfigEdits(configInput, originalName),
    )
  } catch (error) {
    if (startedManagedPlaywrightServer) {
      await ensureManagedPlaywrightMcpManager().stop(name).catch(() => {})
    }
    settings.managedPlaywrightMcpServers = previousManagedPlaywrightRecords
    await saveSettings().catch(() => {})
    throw error
  }

  const replacedManagedName = originalName || name
  if (
    replacedManagedName !== name ||
    (!nextManagedPlaywrightRecord && getManagedPlaywrightMcpRecord(name))
  ) {
    await ensureManagedPlaywrightMcpManager().stop(replacedManagedName)
    delete settings.managedPlaywrightMcpServers[replacedManagedName]
  }

  const server = nextManagedPlaywrightRecord
    ? buildManagedPlaywrightMcpSummary(nextManagedPlaywrightRecord)
    : buildCustomMcpServerSummary(configInput)
  if (isUserConfiguredCustomMcpServerName(name)) {
    settings.customMcpDisplayMetadata[name] = resolveCustomMcpDisplayMetadata(server, payload)
  }
  if (originalName && originalName !== name) {
    delete settings.customMcpDisplayMetadata[originalName]
  }
  await saveSettings()

  return {
    server: withCustomMcpDisplayMetadata(server),
    commandResult: {
      command: 'config/batchWrite',
      exitCode: 0,
      stdout: 'MCP server configured.',
      stderr: '',
    },
  }
}

async function installCuratedApp(appId) {
  requireIdleCodexRun('Installing a curated app')
  const input = buildCuratedAppMcpInput(appId)
  const nextInstalledAppIds = getInstalledCuratedAppIdsWith(appId)
  const synced = await syncMarbleOwnedMcpConfigViaAppServer({
    installedCuratedAppIds: nextInstalledAppIds,
  })
  if (!synced) {
    throw new Error('Curated app install could not sync MCP config because Codex is not ready.')
  }
  if (nextInstalledAppIds.length !== settings.installedCuratedAppIds.length) {
    settings.installedCuratedAppIds = nextInstalledAppIds
    await saveSettings()
  }
  return {
    server: buildCustomMcpServerSummary(input),
    commandResult: {
      command: 'config/batchWrite',
      exitCode: 0,
      stdout: 'Curated app installed.',
      stderr: '',
    },
  }
}

async function deleteMcpServerOAuthCredentials(name) {
  return await runCodexCommand([
    ...buildCodexGlobalArgs(),
    'mcp',
    'logout',
    name,
  ])
}

async function removeMcpServer(name) {
  const normalizedName = normalizeMcpServerName(name)
  if (!normalizedName) {
    throw new Error('MCP server name is required.')
  }
  requireValidMcpServerName(normalizedName)

  const server = await getMcpServer(normalizedName)
  if (server?.transport?.type === 'streamable_http') {
    const logoutResult = await deleteMcpServerOAuthCredentials(normalizedName)
    console.info('[codex] cleared MCP OAuth credentials before removing server.', {
      name: normalizedName,
      result: logoutResult.stdout,
    })
  }

  await writeMcpConfigEditsViaAppServer('codex:remove-mcp-server', [
    buildRemoveMcpServerConfigEdit(normalizedName),
  ])

  let settingsChanged = false
  if (getManagedPlaywrightMcpRecord(normalizedName)) {
    await ensureManagedPlaywrightMcpManager().stop(normalizedName)
    delete settings.managedPlaywrightMcpServers[normalizedName]
    settingsChanged = true
  }
  if (normalizedName === SHARED_CURATED_APIFY_SERVER_NAME) {
    settings.installedCuratedAppIds = []
    settingsChanged = true
  }

  if (settings.customMcpDisplayMetadata[normalizedName]) {
    delete settings.customMcpDisplayMetadata[normalizedName]
    settingsChanged = true
  }

  if (settingsChanged) {
    await saveSettings()
  }

  return {
    name: normalizedName,
    commandResult: {
      command: 'config/batchWrite',
      exitCode: 0,
      stdout: 'MCP server removed.',
      stderr: '',
    },
  }
}

async function loginMcpServer(payload) {
  const name = normalizeMcpServerName(payload?.name)
  if (!name) {
    throw new Error('MCP server name is required.')
  }

  const scopes = Array.isArray(payload?.scopes)
    ? payload.scopes
        .filter((value) => typeof value === 'string')
        .map((value) => value.trim())
        .filter(Boolean)
    : []

  if (codexPendingMcpOauthLogins.has(name)) {
    throw new Error(`MCP sign-in is already in progress for "${name}".`)
  }

  await ensureCodexAppServer('codex:login-mcp-server', {
    readinessMode: CODEX_RUNTIME_READINESS_AUTH,
  })

  const response = await sendAppServerRequest('mcpServer/oauth/login', {
    name,
    scopes: scopes.length > 0 ? scopes : null,
    timeoutSecs: MCP_OAUTH_LOGIN_TIMEOUT_SECONDS,
  })
  const responsePayload = parseAppServerPayload(response)
  const authorizationUrl =
    typeof responsePayload?.authorizationUrl === 'string'
      ? responsePayload.authorizationUrl.trim()
      : ''
  if (!authorizationUrl) {
    throw new Error(`Codex did not return an MCP sign-in URL for "${name}".`)
  }

  const completion = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      const pendingLogin = codexPendingMcpOauthLogins.get(name)
      if (!pendingLogin || pendingLogin.client !== codexAppServerClient) {
        return
      }
      codexPendingMcpOauthLogins.delete(name)
      reject(new Error(`MCP sign-in timed out for "${name}".`))
    }, MCP_OAUTH_LOGIN_TIMEOUT_SECONDS * 1000)

    codexPendingMcpOauthLogins.set(name, {
      client: codexAppServerClient,
      resolve,
      reject,
      timeout,
    })
  })

  if (
    mainWindow &&
    !mainWindow.isDestroyed() &&
    !mainWindow.webContents.isDestroyed()
  ) {
    mainWindow.webContents.send('codex:mcp-oauth-login-started', {
      name,
      authorizationUrl,
    })
  }

  try {
    await shell.openExternal(authorizationUrl)
  } catch (error) {
    const pendingLogin = codexPendingMcpOauthLogins.get(name)
    if (pendingLogin) {
      clearTimeout(pendingLogin.timeout)
      codexPendingMcpOauthLogins.delete(name)
    }
    throw new Error(
      error instanceof Error
        ? `Unable to open MCP sign-in in your browser: ${error.message}`
        : 'Unable to open MCP sign-in in your browser.',
    )
  }

  await completion
  return {
    name,
    commandResult: {
      command: 'mcpServer/oauth/login',
      exitCode: 0,
      stdout: 'MCP sign-in completed.',
      stderr: '',
    },
  }
}

async function cancelMcpServerLogin(payload) {
  const name = normalizeMcpServerName(payload?.name)
  if (!name) {
    throw new Error('MCP server name is required.')
  }

  const pendingLogin = codexPendingMcpOauthLogins.get(name)
  if (pendingLogin) {
    clearTimeout(pendingLogin.timeout)
    codexPendingMcpOauthLogins.delete(name)
    pendingLogin.reject(new Error(`MCP sign-in was cancelled for "${name}".`))
  }

  if (payload?.removeServer === true) {
    return removeMcpServer(name)
  }

  return {
    name,
    commandResult: {
      command: 'mcpServer/oauth/login',
      exitCode: 0,
      stdout: 'MCP sign-in cancelled.',
      stderr: '',
    },
  }
}

async function logoutMcpServer(name) {
  const normalizedName = normalizeMcpServerName(name)
  if (!normalizedName) {
    throw new Error('MCP server name is required.')
  }

  const result = await deleteMcpServerOAuthCredentials(normalizedName)

  await ensureCodexAppServer('codex:logout-mcp-server', {
    readinessMode: CODEX_RUNTIME_READINESS_AUTH,
  })
  await sendAppServerRequest('config/mcpServer/reload', null)
  return {
    name: normalizedName,
    commandResult: result,
  }
}

async function requireConfiguredAiConnection(
  builtinGroupIds,
  providerId = settings.aiConnection.providerId,
) {
  const aiConnection = getAiConnectionSummary(providerId)
  assertNativeWebSearchSupported(builtinGroupIds, aiConnection.providerId)
  if (!aiConnection.configured) {
    throw new Error(providerId === 'marble' ? CHATGPT_REAUTH_REQUIRED_ERROR :
      'Choose an AI provider in Settings before starting a task.')
  }
  return { aiConnection }
}

async function startCodexRun(
  sender,
  prompt,
  requestedRunId,
  sandboxMode,
  runMode,
  laneId,
  builtinGroupIds,
  hiddenContext,
  hiddenImages,
  outputDirectoryRelativePath,
  requestedSkillNames,
) {
  if (!settings.currentWorkspaceRoot) {
    throw new Error('Open a workspace before starting Codex.')
  }

  const chatGptSession = settings.aiConnection.providerId === 'marble'
    ? getChatGptInferenceSession() : null
  const normalizedBuiltinGroupIds = normalizeBuiltinPromptGroupIdsForPrompt(
    builtinGroupIds,
    prompt,
  )
  const normalizedLaneId = typeof laneId === 'string' ? laneId.trim() : ''
  if (normalizedLaneId) {
    const existingLaneRun =
      findActiveIsolatedCodexRun(normalizedLaneId) ||
      activeAppServerRunsByLaneId.get(normalizedLaneId)
    if (existingLaneRun) {
      if (!requestedRunId || existingLaneRun.runId === requestedRunId) {
        return { runId: existingLaneRun.runId }
      }

      await persistActiveLaneSessionBeforeStop(
        existingLaneRun,
        settings.currentWorkspaceRoot,
        normalizedLaneId,
      )

      const stopResult = await stopCodexRun(existingLaneRun.runId || normalizedLaneId, {
        completeSilently: true,
        finalizeImmediately: true,
      })
      const remainingLaneRun =
        findActiveIsolatedCodexRun(normalizedLaneId) ||
        activeAppServerRunsByLaneId.get(normalizedLaneId)

      if (remainingLaneRun) {
        throw new Error('That task thread is still stopping. Try again in a moment.')
      }

      console.warn('[codex] stopped active thread run before starting a new message', {
        laneId: normalizedLaneId,
        previousRunId: existingLaneRun.runId,
        nextRunId: requestedRunId,
        stoppedCount: stopResult.stoppedCount || 0,
      })
    }

    chatGptSession?.throwIfAborted()
    return startCodexAppServerRun({
      sender,
      prompt,
      requestedRunId,
      sandboxMode,
      runMode,
      laneId: normalizedLaneId,
      builtinGroupIds: normalizedBuiltinGroupIds,
      hiddenContext,
      hiddenImages,
      outputDirectoryRelativePath,
      requestedSkillNames,
      workspaceRoot: settings.currentWorkspaceRoot,
      persistSession: true,
    })
  }

  return startCodexAppServerRun({
    sender,
    prompt,
    requestedRunId,
    sandboxMode,
    runMode,
    builtinGroupIds: normalizedBuiltinGroupIds,
    hiddenContext,
    hiddenImages,
    outputDirectoryRelativePath,
    requestedSkillNames,
    workspaceRoot: settings.currentWorkspaceRoot,
    persistSession: true,
  })
}

async function startIsolatedCodexExecRun(options) {
  const { chatGptSession } = options
  chatGptSession?.throwIfAborted()
  const {
    sender,
    prompt,
    requestedRunId,
    sandboxMode,
    runMode,
    laneId,
    builtinGroupIds,
    hiddenContext,
    hiddenImages,
    outputDirectoryRelativePath,
    workspaceRoot,
    persistSession,
    onEvent,
    onFinish,
  } = options
  const resolvedBuiltinGroupIds = normalizeBuiltinPromptGroupIdsForPrompt(
    builtinGroupIds,
    prompt,
  )
  const { aiConnection } = await requireConfiguredAiConnection(
    resolvedBuiltinGroupIds,
  )
  const { codexStatus } = await ensureCodexRuntimeReadyForCommands('codex:exec-run')

  await ensureManagedComposioMcpRegistration()
  await ensureCodexNetworkProxy()

  const existingSessionId =
    persistSession && laneId ? await readStoredSessionId(workspaceRoot, laneId) : null
  const runId = requestedRunId || randomUUID()
  const resolvedSandboxMode = sandboxMode || DEFAULT_SANDBOX_MODE
  const resolvedRunMode = normalizeCodexRunMode(runMode)
  const resolvedOutputDirectoryRelativePath =
    normalizeTaskOutputDirectoryRelativePath(outputDirectoryRelativePath) || null
  const indexedImages = normalizeHiddenRunImages(hiddenImages)
  const resolvedHiddenContext = buildCodexRunHiddenContext(hiddenContext, indexedImages, {
    includePastedImageManifest: true,
  })
  const preparedTaskDirectories = await prepareCodexTaskDirectories({
    workspaceRoot,
    outputDirectoryRelativePath: resolvedOutputDirectoryRelativePath,
    runId,
    runMode: resolvedRunMode,
  })
  const turnTextPrompt = buildCodexTurnTextPrompt(prompt, {
    workspaceRoot,
    runId,
    sandboxMode: resolvedSandboxMode,
    runMode: resolvedRunMode,
    builtinGroupIds: resolvedBuiltinGroupIds,
    hiddenContext: resolvedHiddenContext,
    outputDirectoryRelativePath: preparedTaskDirectories.outputDirectoryRelativePath,
  })
  const globalArgs = buildCodexGlobalArgs()
  const chatGptProxy = chatGptSession ? await getChatGptResponsesProxy(chatGptSession) : null
  const customProviderBaseUrl = aiConnection.providerId === 'claude'
    ? (await ensureCodexClaudeProxy(aiConnection)).baseUrl : chatGptProxy?.baseUrl
  const modelArgs = buildCodexModelArgs(aiConnection)
  const runtimeFeatureArgs = buildCodexRuntimeFeatureArgs(getCodexHomePath())
  const developerInstructionArgs = buildCodexDeveloperInstructionArgs()
  const inputImagePaths = await writeCodexInputImagesToTempFiles(runId, indexedImages)
  const imageArgs = buildCodexExecImageArgs(inputImagePaths)
  const providerArgs = buildCodexProviderArgs(aiConnection, customProviderBaseUrl)
  const baseArgs = [
    ...globalArgs,
    'exec',
    '--json',
    '--skip-git-repo-check',
    '-s',
    resolvedSandboxMode,
    ...modelArgs,
    ...buildCodexReasoningEffortArgs(aiConnection),
    ...providerArgs,
    ...runtimeFeatureArgs,
    ...developerInstructionArgs,
  ]
  const args = [
    ...baseArgs,
    ...buildCodexExecPromptArgs({ existingSessionId, imageArgs, prompt: turnTextPrompt }),
  ]
  const commandPreviewArgs = [
    ...baseArgs,
    ...buildCodexExecPromptArgs({
      existingSessionId,
      imageArgs,
      prompt: '<prompt omitted>',
    }),
  ]

  const child = spawnCodexProcess(
    codexStatus.path, args, aiConnection, chatGptProxy, workspaceRoot, 'ignore',
  )

  const runContext = {
    runId,
    startedAt: new Date().toISOString(),
    sender,
    prompt,
    workspaceRoot,
    laneId,
    runMode: resolvedRunMode,
    sandboxMode: resolvedSandboxMode,
    builtinGroupIds: resolvedBuiltinGroupIds,
    outputDirectoryRelativePath: preparedTaskDirectories.outputDirectoryRelativePath,
    tmpDirectoryRelativePath: preparedTaskDirectories.tmpDirectoryRelativePath,
    onEvent,
    onFinish,
    child,
    inputImagePaths,
    command: buildCodexExecCommandPreview(codexStatus.path, commandPreviewArgs),
    codexTransport: CODEX_SESSION_TRANSPORT_EXEC,
    aiProviderId: aiConnection.providerId,
    aiProviderMode: aiConnection.providerMode,
    aiAuthMethod: aiConnection.authMethod,
    threadId: existingSessionId,
  }

  isolatedCodexRuns.set(runId, runContext)
  const pendingResetKey = getLaneSessionResetKey(workspaceRoot, laneId)

  emitRunEvent(runContext, {
    type: 'session.started',
    prompt,
    command: buildCodexExecCommandPreview(codexStatus.path, commandPreviewArgs),
    projectPath: workspaceRoot,
    mode: existingSessionId ? 'resume' : 'new',
    providerId: aiConnection.providerId,
    providerMode: aiConnection.providerMode,
    aiAuthMethod: aiConnection.authMethod,
    codexAuth: buildCodexRunAuthDiagnostic(aiConnection),
    timestamp: new Date().toISOString(),
  })

  let streamedSessionId = existingSessionId
  let persistedStreamedSessionId = existingSessionId
  const persistStreamedSessionId = (sessionId) => {
    if (
      !persistSession ||
      !laneId ||
      existingSessionId ||
      !sessionId ||
      pendingLaneSessionResets.has(pendingResetKey) ||
      persistedStreamedSessionId === sessionId
    ) {
      return
    }

    persistedStreamedSessionId = sessionId
    runContext.sessionPersistPromise = writeStoredSessionId(
      workspaceRoot,
      sessionId,
      laneId,
      {
        transport: CODEX_SESSION_TRANSPORT_EXEC,
      },
    ).catch((error) => {
      persistedStreamedSessionId = null
      console.warn('[codex] failed to persist lane session after thread start', {
        laneId,
        message: error instanceof Error ? error.message : String(error),
      })
    })
  }
  const captureStreamSessionId = (parsed) => {
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.type === 'thread.started' &&
      typeof parsed.thread_id === 'string'
    ) {
      const sessionId = parsed.thread_id.trim()
      if (sessionId) {
        streamedSessionId = sessionId
        runContext.threadId = sessionId
        persistStreamedSessionId(sessionId)
      }
    }
  }

  const handleParsedStdoutLine = (parsed) => {
    if (chatGptSession && !chatGptSession.aborted &&
        (parsed?.type === 'error' || parsed?.type === 'turn.failed') &&
        isChatGptUsageLimitTurnError(parsed.error ?? parsed)) {
      recordChatGptUsageLimit()
      emitRunEvent(runContext, {
        type: 'session.error',
        message: CHATGPT_USAGE_LIMIT_MESSAGE,
        timestamp: new Date().toISOString(),
      })
    }
    captureStreamSessionId(parsed)
    emitShowFileArtifactFromParsedEvent(runContext, parsed)
  }
  const stdoutForwarder = createLineForwarder(runContext, 'stdout', handleParsedStdoutLine)
  const stderrForwarder = createLineForwarder(runContext, 'stderr')

  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')

  child.stdout.on('data', (chunk) => {
    stdoutForwarder.push(chunk)
  })

  child.stderr.on('data', (chunk) => {
    stderrForwarder.push(chunk)
  })

  child.on('error', (error) => {
    stdoutForwarder.flush()
    stderrForwarder.flush()
    const failedRun = isolatedCodexRuns.get(runId) || runContext
    isolatedCodexRuns.delete(runId)
    if (failedRun?.finalized || failedRun?.lifecycleFinalized) {
      return
    }
    emitRunEvent(failedRun, {
      type: 'session.error',
      message: error.message,
      timestamp: new Date().toISOString(),
    })
    void cleanupTempFiles(failedRun?.inputImagePaths)
    finalizeRunLifecycle(failedRun, { success: false, exitCode: 1 })
  })

  child.on('close', async (exitCode) => {
    stdoutForwarder.flush()
    stderrForwarder.flush()
    const completedRun = isolatedCodexRuns.get(runId) || runContext
    isolatedCodexRuns.delete(runId)
    if (completedRun?.finalized || completedRun?.lifecycleFinalized) {
      return
    }
    const stderrTail = stderrForwarder.getTail()
    const reauthErrorEmitted =
      (exitCode ?? 0) !== 0 &&
      !completedRun?.stopRequested &&
      emitChatGptReauthErrorIfNeeded(completedRun, stderrTail)

    try {
      if (completedRun?.stopRequested) {
        if (completedRun.completeSilently) {
          emitRunEvent(completedRun, {
            type: 'session.complete',
            exitCode: 0,
            success: true,
            timestamp: new Date().toISOString(),
          })
          finalizeRunLifecycle(completedRun, { success: true, exitCode: 0 })
          return
        }

        emitRunEvent(completedRun, {
          type: 'session.error',
          message: completedRun.stopMessage || USER_STOPPED_CODEX_RUN_MESSAGE,
          timestamp: new Date().toISOString(),
        })
        finalizeRunLifecycle(completedRun, { success: false, exitCode: 1 })
        return
      }

      if (
        persistSession &&
        laneId &&
        typeof streamedSessionId === 'string' &&
        streamedSessionId.trim() &&
        !pendingLaneSessionResets.has(pendingResetKey)
      ) {
        await writeStoredSessionId(workspaceRoot, streamedSessionId, laneId, {
          transport: CODEX_SESSION_TRANSPORT_EXEC,
        })
      }

      emitRunEvent(completedRun, {
        type: 'session.complete',
        exitCode: exitCode ?? 0,
        success: (exitCode ?? 0) === 0 && !reauthErrorEmitted,
        timestamp: new Date().toISOString(),
      })
      finalizeRunLifecycle(completedRun, {
        success: (exitCode ?? 0) === 0 && !reauthErrorEmitted,
        exitCode: exitCode ?? 0,
      })
    } catch (error) {
      emitRunEvent(completedRun, {
        type: 'session.error',
        message: error instanceof Error ? error.message : 'Unable to finalize run.',
        timestamp: new Date().toISOString(),
      })
      finalizeRunLifecycle(completedRun, { success: false, exitCode: 1 })
    } finally {
      pendingLaneSessionResets.delete(pendingResetKey)
      await cleanupTempFiles(completedRun?.inputImagePaths)
    }
  })

  return { runId }
}

async function startCodexAppServerRun(options) {
  const runContext = attachRunCompletionPromise({
    chatGptSession: settings.aiConnection.providerId === 'marble' ? getChatGptInferenceSession() : null,
    runId: options.requestedRunId || randomUUID(),
    startedAt: new Date().toISOString(),
    sender: options.sender,
    prompt: options.prompt,
    workspaceRoot: options.workspaceRoot,
    laneId: options.laneId,
    runMode: normalizeCodexRunMode(options.runMode),
    onEvent: options.onEvent,
    onFinish: options.onFinish,
    codexTransport: CODEX_SESSION_TRANSPORT_APP_SERVER,
  })
  pendingAppServerRunStarts.set(runContext.runId, runContext)
  try {
    const prepared = options.prepareRun ? await options.prepareRun() : {}
    assertCodexRunStartNotStopped(runContext)
    return await startPreparedCodexAppServerRun({ ...options, ...prepared }, runContext)
  } catch (error) {
    if (runContext.stopRequested && !runContext.turnStartPromise) {
      unregisterActiveAppServerRun(runContext)
      finalizeStoppedRunContext(runContext, runContext.stopMessage, {
        completeSilently: runContext.completeSilently,
      })
      throw new Error(runContext.stopMessage)
    }
    throw error
  } finally {
    pendingAppServerRunStarts.delete(runContext.runId)
  }
}

function assertCodexRunStartNotStopped(runContext) {
  if (runContext.stopRequested) {
    throw new Error(runContext.stopMessage)
  }
  runContext.chatGptSession?.throwIfAborted()
}

async function startPreparedCodexAppServerRun(options, runContext) {
  const {
    prompt,
    sandboxMode,
    runMode,
    workspaceRoot,
    persistSession,
    laneId,
    builtinGroupIds,
    hiddenContext,
    hiddenImages,
    outputDirectoryRelativePath,
    requestedSkillNames,
    explicitThreadId,
    dynamicTools,
    onDynamicToolCall,
    developerInstructions,
    includeWorkspaceMemory,
    includeGlobalConnectionContext,
    useExactBuiltinGroupIds,
    widgetRun,
  } = options
  const resolvedBuiltinGroupIds = useExactBuiltinGroupIds === true
    ? normalizeBuiltinPromptGroupIds(builtinGroupIds)
    : normalizeBuiltinPromptGroupIdsForPrompt(
        builtinGroupIds,
        prompt,
      )
  const configuredConnection = await requireConfiguredAiConnection(
    resolvedBuiltinGroupIds,
    settings.aiConnection.providerId,
  )
  let { aiConnection } = configuredConnection
  const runId = runContext.runId
  const resolvedSandboxMode = sandboxMode || DEFAULT_SANDBOX_MODE
  const resolvedRunMode = normalizeCodexRunMode(runMode)
  let existingSessionRecord = persistSession && !explicitThreadId
    ? await readStoredSessionRecord(workspaceRoot, laneId)
    : null
  let existingSessionId = resolveAppServerThreadId({
    explicitThreadId,
    persistSession,
    storedSessionId: existingSessionRecord?.sessionId,
  })
  if (!existingSessionId && persistSession && laneId && resolvedRunMode === 'chat') {
    const recoveredSessionId = await recoverAppServerThreadIdFromRunLogs(workspaceRoot, laneId)
    if (recoveredSessionId) {
      existingSessionId = recoveredSessionId
      existingSessionRecord = {
        sessionId: recoveredSessionId,
        transport: CODEX_SESSION_TRANSPORT_APP_SERVER,
        namespace: getSessionNamespace(),
        schemaVersion: CODEX_SESSION_STORE_SCHEMA_VERSION,
        legacyFormat: false,
      }
      await writeStoredSessionId(workspaceRoot, recoveredSessionId, laneId, {
        transport: CODEX_SESSION_TRANSPORT_APP_SERVER,
      })
      logCodexAppServer({
        direction: 'diagnostic',
        event: 'recovered-lane-session',
        laneId,
        threadId: recoveredSessionId,
      })
    }
  }

  const resolvedOutputDirectoryRelativePath =
    normalizeTaskOutputDirectoryRelativePath(outputDirectoryRelativePath) || null
  const { codexStatus, commandArgs, aiConnection: runtimeAiConnection } = await ensureCodexAppServer('codex:app-server-run', {
    aiConnection,
    readinessMode: CODEX_RUNTIME_READINESS_COMMANDS,
  })
  aiConnection = runtimeAiConnection
  const skillInputItems = await resolveCodexSkillInputItems(
    workspaceRoot,
    requestedSkillNames,
  )
  console.info('[codex] resolved requested skills for turn.', {
    runId,
    requestedSkillNames: Array.isArray(requestedSkillNames)
      ? requestedSkillNames
      : [],
    resolvedSkillCount: skillInputItems.length,
  })
  await ensureManagedComposioMcpRegistration()
  const commandPreview = buildCodexCommandPreview(codexStatus.path, commandArgs)
  const preparedTaskDirectories = await prepareCodexTaskDirectories({
    workspaceRoot,
    outputDirectoryRelativePath: resolvedOutputDirectoryRelativePath,
    runId,
    runMode: resolvedRunMode,
  })

  let threadId = existingSessionId
  let mode = existingSessionId ? 'resume' : 'new'
  const threadClient = codexAppServerClient
  assertCodexRunStartNotStopped(runContext)
  if (runContext.chatGptSession && threadClient?.chatGptSession !== runContext.chatGptSession) {
    throw new Error('The ChatGPT account changed. Start the task again.')
  }

  if (
    shouldRequestAppServerThreadResume({
      threadId: existingSessionId,
      explicitThreadId,
      persistSession,
    })
  ) {
    try {
      const resumed = await sendAppServerRequest(
        'thread/resume',
        buildAppServerThreadResumeParams(existingSessionId, aiConnection, {
          developerInstructions,
        }),
        { client: threadClient },
      )
      threadId = resumed.thread?.id || existingSessionId
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Codex app-server could not resume the thread.'
      logCodexAppServer({
        direction: 'diagnostic',
        event: 'thread-resume-failed',
        laneId: typeof laneId === 'string' && laneId.trim() ? laneId.trim() : null,
        runMode: resolvedRunMode,
        message,
      })
      if (
        aiConnection.providerId === 'marble' &&
        aiConnection.authMethod === 'managed' &&
        isChatGptReauthTriggerMessage(error)
      ) {
        throw new Error(CHATGPT_REAUTH_REQUIRED_ERROR)
      }
      throw new Error(CODEX_THREAD_RESUME_FAILED_UI_MESSAGE)
    }
  }

  if (!threadId) {
    const started = await sendAppServerRequest(
      'thread/start',
      buildAppServerThreadStartParams(
        workspaceRoot,
        resolvedSandboxMode,
        aiConnection,
        {
          developerInstructions,
          dynamicTools,
          persistSession,
        },
      ),
      { client: threadClient },
    )
    threadId = started.thread?.id || null
    if (!threadId) {
      throw new Error('Codex app-server did not return a thread id.')
    }
    if (persistSession) {
      await writeStoredSessionId(workspaceRoot, threadId, laneId, {
        transport: CODEX_SESSION_TRANSPORT_APP_SERVER,
      })
    }
  }

  const taskModel = resolveCodexAppServerModel(aiConnection)
  options.onThreadReady?.({ threadId, client: threadClient })
  assertCodexRunStartNotStopped(runContext)
  Object.assign(runContext, {
    threadId,
    widgetSurface: widgetRun?.surface,
    sandboxMode: resolvedSandboxMode,
    builtinGroupIds: resolvedBuiltinGroupIds,
    outputDirectoryRelativePath: preparedTaskDirectories.outputDirectoryRelativePath,
    tmpDirectoryRelativePath: preparedTaskDirectories.tmpDirectoryRelativePath,
    command: commandPreview,
    aiProviderId: aiConnection.providerId,
    aiProviderMode: aiConnection.providerMode,
    aiAuthMethod: aiConnection.authMethod,
    dynamicToolNames: new Set(
      (Array.isArray(dynamicTools) ? dynamicTools : [])
        .map((tool) => (typeof tool?.name === 'string' ? tool.name.trim() : ''))
        .filter(Boolean),
    ),
    onDynamicToolCall,
    temporaryFilePaths: [],
  })
  registerActiveAppServerRun(runContext)

  emitRunEvent(runContext, {
    type: 'session.started',
    threadId,
    prompt,
    command: commandPreview,
    projectPath: workspaceRoot,
    mode,
    providerId: runContext.aiProviderId,
    model: taskModel,
    isDemo: widgetRun?.isDemo === true,
    widgetSurface: runContext.widgetSurface,
    providerMode: aiConnection.providerMode,
    aiAuthMethod: aiConnection.authMethod,
    codexAuth: buildCodexRunAuthDiagnostic(aiConnection),
    timestamp: new Date().toISOString(),
  })

  try {
    const indexedImages = normalizeHiddenRunImages(hiddenImages)
    const resolvedHiddenContext = buildCodexRunHiddenContext(
      hiddenContext,
      indexedImages,
      { includeGlobalConnectionContext },
    )
    assertCodexRunStartNotStopped(runContext)
    runContext.turnStartPromise = sendAppServerRequest(
      'turn/start',
      buildAppServerTurnStartParams(
        threadId,
        prompt,
        workspaceRoot,
        runId,
        resolvedSandboxMode,
        resolvedRunMode,
        resolvedBuiltinGroupIds,
        resolvedHiddenContext,
        indexedImages,
        preparedTaskDirectories.outputDirectoryRelativePath,
        aiConnection,
        skillInputItems,
        {
          includeWorkspaceMemory,
          useExactBuiltinGroupIds,
        },
      ),
    )
    const startedTurn = await runContext.turnStartPromise
    const turnId = startedTurn?.turn?.id
    if (typeof turnId === 'string' && turnId.trim()) {
      if (runContext.turnId && runContext.turnId !== turnId) {
        logMainError(
          new Error('Codex app-server returned conflicting active turn ids.'),
          {
            source: 'codex:turn-id-mismatch',
            runId: runContext.runId,
            threadId: runContext.threadId,
            responseTurnId: turnId,
            activeTurnId: runContext.turnId,
          },
        )
      } else {
        runContext.turnId = turnId
      }
    }
  } catch (error) {
    if (runContext.stopRequested && !runContext.turnStartPromise) {
      throw error
    }
    unregisterActiveAppServerRun(runContext)
    const reauthErrorEmitted = emitChatGptReauthErrorIfNeeded(runContext, error)
    if (!reauthErrorEmitted) {
      emitRunEvent(runContext, {
        type: 'session.error',
        message: error instanceof Error ? error.message : String(error),
        timestamp: new Date().toISOString(),
      })
    }
    finalizeRunLifecycle(runContext, { success: false, exitCode: 1 })
    if (reauthErrorEmitted) throw new Error(CHATGPT_REAUTH_REQUIRED_ERROR)
    throw error
  }

  return { runId, threadId }
}

async function queueSavedTaskRun(task, options = {}) {
  const sender = options.sender
  if (!sender) {
    throw new Error('Saved task runs require a renderer sender.')
  }

  const promptOverride =
    typeof options.promptOverride === 'string' && options.promptOverride.trim()
      ? options.promptOverride.trim()
      : null
  const promptEdits = Array.isArray(options.promptEdits)
    ? options.promptEdits
        .filter(
          (edit) =>
            edit &&
            typeof edit === 'object' &&
            typeof edit.id === 'string' &&
            typeof edit.label === 'string' &&
            typeof edit.originalText === 'string' &&
            typeof edit.value === 'string',
        )
        .map((edit) => ({
          id: edit.id,
          label: edit.label,
          originalText: edit.originalText,
          value: edit.value,
        }))
    : []
  const runPrompt = promptOverride || task.prompt
  const outputDirectoryRelativePath =
    normalizeTaskOutputDirectoryRelativePath(task.outputDirectoryRelativePath) ||
    buildTaskOutputDirectoryRelativePath({
      outputFolderName: task.outputFolderName,
      label: task.name,
      prompt: runPrompt,
      id: task.id,
    })
  const run = {
    id: randomUUID(),
    taskId: task.id,
    prompt: runPrompt,
    outputDirectoryRelativePath,
    promptEdits,
    createdAt: new Date().toISOString(),
    startedAt: null,
    completedAt: null,
    status: 'running',
    exitCode: null,
    error: null,
    events: [],
  }

  savedTasksState.runsByTaskId[task.id] = [
    run,
    ...(savedTasksState.runsByTaskId[task.id] ?? []),
  ].slice(0, MAX_SCHEDULED_TASK_RUNS_PER_TASK)

  const handleTaskEvent = (event) => {
    if (event.type === 'session.started') {
      updateSavedTaskRun(task.id, run.id, (currentRun) => ({
        ...currentRun,
        status: 'running',
        startedAt: currentRun.startedAt ?? event.timestamp,
      }))
    }

    if (event.type === 'session.error') {
      updateSavedTaskRun(task.id, run.id, (currentRun) => ({
        ...currentRun,
        error: event.message,
      }))
    }

    appendSavedTaskRunEvent(task.id, run.id, event)
  }

  const runRequest = {
    chatGptSession: settings.aiConnection.providerId === 'marble' ? getChatGptInferenceSession() : null,
    sender,
    prompt: runPrompt,
    requestedRunId: run.id,
    runMode: 'workflow_manual',
    sandboxMode:
      typeof options.sandboxMode === 'string' ? options.sandboxMode : settings.sandboxMode,
    builtinGroupIds: normalizeBuiltinPromptGroupIdsForPrompt(
      (task.connectors ?? []).map((connector) => connector?.id),
      runPrompt,
    ),
    workspaceRoot: task.workspaceRoot,
    // Use the run id as the persistent lane id so opening the saved-workflow
    // thread later can resume the exact Codex session behind that run.
    persistSession: true,
    laneId: run.id,
    outputDirectoryRelativePath,
    task,
    run,
    onEvent: handleTaskEvent,
    onFinish(result) {
      const completedAt = new Date().toISOString()
      updateSavedTaskRun(task.id, run.id, (currentRun) => ({
        ...currentRun,
        status: result.success ? 'completed' : 'failed',
        exitCode: result.exitCode ?? null,
        completedAt,
      }))
      savedTasksState.tasks = sortSavedTasks(
        savedTasksState.tasks.map((currentTask) =>
          currentTask.id === task.id
            ? {
                ...currentTask,
                lastRunAt: completedAt,
                lastRunStatus: result.success ? 'completed' : 'failed',
                updatedAt: completedAt,
              }
            : currentTask,
        ),
      )
      saveSavedTasksState().catch(() => {})
    },
  }

  await saveSavedTasksState()
  try {
    await startIsolatedCodexExecRun(runRequest)
  } catch (error) {
    const failedAt = new Date().toISOString()
    updateSavedTaskRun(task.id, run.id, (currentRun) => ({
      ...currentRun,
      status: 'failed',
      error: error instanceof Error ? error.message : 'Unable to start saved task.',
      completedAt: failedAt,
    }))
    savedTasksState.tasks = sortSavedTasks(
      savedTasksState.tasks.map((currentTask) =>
        currentTask.id === task.id
          ? {
              ...currentTask,
              lastRunAt: failedAt,
              lastRunStatus: 'failed',
              updatedAt: failedAt,
            }
          : currentTask,
      ),
    )
    await saveSavedTasksState()
    throw error
  }

  return {
    task: getSavedTaskSummary(task),
    run: (savedTasksState.runsByTaskId[task.id] ?? []).find((item) => item.id === run.id) ?? run,
  }
}

async function runSavedTaskNow(sender, payload) {
  const taskId = typeof payload?.taskId === 'string' ? payload.taskId : ''
  const task = savedTasksState.tasks.find((item) => item.id === taskId)
  if (!task) {
    throw new Error('Saved task not found.')
  }

  return queueSavedTaskRun(task, {
    sender,
    sandboxMode: typeof payload?.sandboxMode === 'string' ? payload.sandboxMode : undefined,
    promptOverride: typeof payload?.prompt === 'string' ? payload.prompt : undefined,
    promptEdits: Array.isArray(payload?.promptEdits) ? payload.promptEdits : undefined,
  })
}

function forgetCustomWidgetBuilderThread(threadId) {
  const entry = customWidgetBuilderThreads.get(threadId)
  if (!entry) return
  customWidgetBuilderThreads.delete(threadId)
  entry.sender?.removeListener?.('destroyed', entry.onDestroyed)
}

async function releaseCustomWidgetThread(thread) {
  if (!thread || thread.released) return
  thread.released = true
  if (customWidgetBuilderThreads.get(thread.threadId) === thread) {
    forgetCustomWidgetBuilderThread(thread.threadId)
  }
  // A replaced app-server has already disposed its threads. Never send an
  // old thread's cleanup request to the replacement process.
  if (thread.client !== codexAppServerClient) return
  try {
    await sendAppServerRequest('thread/unsubscribe', { threadId: thread.threadId }, {
      client: thread.client,
    })
  } catch (error) {
    logMainError(error, {
      source: 'custom-widget:release-thread',
      threadId: thread.threadId,
    })
  }
}

function retainCustomWidgetBuilderThread(thread, sender) {
  if (sender?.isDestroyed?.()) {
    throw new Error('The widget workshop is no longer open.')
  }
  const existing = customWidgetBuilderThreads.get(thread.threadId)
  if (existing?.client === thread.client) return existing
  if (existing) forgetCustomWidgetBuilderThread(thread.threadId)
  thread.sender = sender
  thread.onDestroyed = () => {
    void releaseTalkCustomWidgetBuilderThread({ threadId: thread.threadId }, sender)
      .catch((error) => logMainError(error, { source: 'custom-widget:close-builder' }))
  }
  customWidgetBuilderThreads.set(thread.threadId, thread)
  sender?.once?.('destroyed', thread.onDestroyed)
  return thread
}

async function releaseTalkCustomWidgetBuilderThread(input, sender) {
  const thread = customWidgetBuilderThreads.get(input.threadId)
  if (!thread || thread.sender !== sender) return { released: false }
  if (!thread.releasePromise) {
    thread.releasePromise = (async () => {
      const run = activeAppServerRunsByThreadId.get(input.threadId)
      if (run) {
        await stopCodexRun(run.runId, { completeSilently: true, finalizeImmediately: true })
      }
      await releaseCustomWidgetThread(thread)
      return { released: true }
    })()
  }
  return thread.releasePromise
}

async function runTalkCustomWidgetCodex({
  prompt,
  connections,
  surface,
  requestedRunId,
  sender = null,
  sandboxMode = DEFAULT_SANDBOX_MODE,
  runMode = 'chat',
  explicitThreadId = null,
  dynamicTools = [],
  onDynamicToolCall,
  developerInstructions,
  hiddenContext,
  hiddenImages,
  attachments,
  onEvent,
  includeWorkspaceMemory,
  includeGlobalConnectionContext,
  useExactBuiltinGroupIds,
}) {
  const demo = widgetDemoMode.snapshot(surface)
  const demoRevision = widgetDemoMode.status().revision
  const isDemoSurface = WIDGET_DEMO_SURFACES.has(surface)
  const assertDemoCurrent = () => {
    if (isDemoSurface) widgetDemoMode.assertCurrent(demoRevision)
  }
  const workspaceRoot = settings.currentWorkspaceRoot
  if (!workspaceRoot) {
    throw new Error('Open a workspace before using a custom widget.')
  }

  const assistantMessages = []
  const runErrors = []
  const builtinGroupIds = normalizeBuiltinPromptGroupIds(
    connections.map((connection) => connection.id),
  )
  let usedSelectedConnection = false
  let resolveCompletion
  const completion = new Promise((resolve) => {
    resolveCompletion = resolve
  })
  const isConversation = surface === 'talk_custom_widget_builder' ||
    surface === 'talk_custom_widget_recommendations'
  let thread = null
  let keepThread = false

  try {
    const started = await startCodexAppServerRun({
      onThreadReady(readyThread) {
        thread = readyThread
        if (isConversation) {
          thread = retainCustomWidgetBuilderThread(thread, sender)
          // Keep existing conversations; a new thread is retained once its
          // ID has been emitted to the renderer.
          keepThread = thread.threadId === explicitThreadId
        }
      },
      async prepareRun() {
        if (isConversation) await readManagedComposioStartupSyncEvent()
        assertDemoCurrent()
        return {
          hiddenImages: attachments
            ? await readTalkAttachmentImagesForCodex({ attachments })
            : hiddenImages,
        }
      },
      sender,
      prompt,
      requestedRunId: requestedRunId || randomUUID(),
      sandboxMode,
      runMode,
      builtinGroupIds,
      workspaceRoot,
      persistSession: false,
      explicitThreadId: isDemoSurface ? widgetDemoMode.threadId(explicitThreadId) : explicitThreadId,
      dynamicTools,
      onDynamicToolCall: onDynamicToolCall ? (...args) => {
        assertDemoCurrent()
        return onDynamicToolCall(...args)
      } : undefined,
      developerInstructions: demo
        ? buildWidgetDemoDeveloperInstructions(developerInstructions ?? buildCodexDeveloperInstructions(), demo)
        : developerInstructions,
      hiddenContext,
      hiddenImages,
      includeWorkspaceMemory: demo ? false : includeWorkspaceMemory,
      includeGlobalConnectionContext: demo ? false : includeGlobalConnectionContext,
      useExactBuiltinGroupIds,
      widgetRun: { isDemo: Boolean(demo), surface },
      onEvent(event) {
        if (isConversation && event?.type === 'session.started') keepThread = true
        if (didCustomFeedWidgetUseSelectedConnection(event, connections)) {
          usedSelectedConnection = true
        }
        const assistantText = getCustomFeedWidgetAssistantText(event)
        if (assistantText) {
          assistantMessages.push(assistantText)
        }
        if (event?.type === 'session.error' && event.message) {
          runErrors.push(event.message)
        }
        onEvent?.(event)
      },
      onFinish(result) {
        resolveCompletion(result)
      },
    })
    const result = await completion
    assertDemoCurrent()
    if (isDemoSurface) widgetDemoMode.rememberThread(started.threadId, demoRevision)
    if (result.cancelled) {
      return { cancelled: true, assistantText: null, usedSelectedConnection, runId: started.runId, threadId: started.threadId }
    }
    if (!result.success) {
      throw new Error(
        runErrors.at(-1) || 'Codex could not complete the custom widget request.',
      )
    }
    keepThread = isConversation
    return {
      assistantText: assistantMessages.at(-1),
      usedSelectedConnection,
      runId: started.runId,
      threadId: started.threadId,
    }
  } finally {
    if (!keepThread) void releaseCustomWidgetThread(thread)
  }
}

async function refreshTalkCustomFeedWidget(input, sender) {
  const prompt = buildCustomFeedWidgetRefreshPrompt(
    input.instructions,
    input.display,
    input.connections,
  )
  let submittedResult = null
  let usedSelectedConnection = false
  const run = await runTalkCustomWidgetCodex({
    prompt,
    connections: input.connections,
    surface: 'talk_custom_feed_widget',
    requestedRunId: input.runId,
    sender,
    includeWorkspaceMemory: false,
    includeGlobalConnectionContext: false,
    useExactBuiltinGroupIds: true,
    dynamicTools: buildCustomWidgetExecutionDynamicTools(input.display),
    onEvent(event) {
      const outcome = getCustomFeedWidgetSelectedConnectionToolOutcome(
        event,
        input.connections,
      )
      if (outcome === 'success') {
        usedSelectedConnection = true
      }
    },
    onDynamicToolCall(params) {
      if (params?.tool !== 'submit_widget_result') {
        throw new Error('This widget execution does not own that tool.')
      }
      if (!usedSelectedConnection) {
        return {
          success: false,
          contentItems: [
            {
              type: 'inputText',
              text: 'Query at least one selected connection before submitting widget data.',
            },
          ],
        }
      }

      try {
        submittedResult = parseCustomFeedWidgetSubmittedResult(
          params.arguments?.result,
          new Date().toISOString(),
          input.display,
        )
        return {
          success: true,
          contentItems: [
            {
              type: 'inputText',
              text: 'The widget result was accepted and is now visible in the preview.',
            },
          ],
        }
      } catch (error) {
        return buildDynamicToolErrorResponse(error)
      }
    },
  })
  if (run.cancelled) {
    return { result: null, assistantMessage: 'Widget refresh cancelled.', cancelled: true }
  }
  return {
    result: submittedResult,
    assistantMessage:
      run.assistantText ||
      (submittedResult
        ? 'The widget preview was updated.'
        : 'Codex finished without submitting a widget result.'),
  }
}

function requestTalkCustomWidgetRendererToolCall(sender, runId, params) {
  if (!sender || sender.isDestroyed?.()) {
    throw new Error('The widget workshop is no longer open.')
  }

  if (!activeAppServerRunsByRunId.has(runId)) {
    throw new Error('The widget conversation is no longer active.')
  }

  const requestId = randomUUID()
  return new Promise((resolve, reject) => {
    pendingCustomWidgetRendererToolCalls.set(requestId, {
      runId,
      sender,
      resolve,
      reject,
    })
    sender.send('app:talk-custom-widget-tool-call', {
      requestId,
      runId,
      tool: params.tool,
      arguments: params.arguments,
    })
  })
}

function respondTalkCustomWidgetRendererToolCall(input, sender) {
  const pending = pendingCustomWidgetRendererToolCalls.get(input.requestId)
  if (!pending || pending.sender !== sender) {
    return { accepted: false }
  }

  pendingCustomWidgetRendererToolCalls.delete(input.requestId)
  pending.resolve({
    success: input.success,
    contentItems: input.contentItems,
  })
  return { accepted: true }
}

async function runTalkCustomWidgetBuilderTurn(input, sender) {
  const run = await runTalkCustomWidgetCodex({
    prompt: input.message,
    connections: [],
    surface: 'talk_custom_widget_builder',
    requestedRunId: input.runId,
    sender,
    explicitThreadId: input.threadId,
    dynamicTools: buildCustomWidgetBuilderDynamicTools(hasComposioKey()),
    developerInstructions: buildCustomWidgetBuilderDeveloperInstructions(
      buildCodexDeveloperInstructions(),
      hasComposioKey(),
    ),
    hiddenContext: input.fileContext,
    attachments: input.attachments,
    async onDynamicToolCall(params, runContext) {
      if (params.tool === 'offer_widget_connection') {
        try {
          const integration = await readComposioIntegration(params.arguments?.toolkitSlug)
          return await requestTalkCustomWidgetRendererToolCall(sender, runContext.runId, {
            tool: params.tool,
            arguments: { integration },
          })
        } catch (error) {
          return buildDynamicToolErrorResponse(error)
        }
      }
      return requestTalkCustomWidgetRendererToolCall(
        sender,
        runContext.runId,
        params,
      )
    },
  })
  return {
    runId: run.runId,
    threadId: run.threadId,
    assistantMessage: run.assistantText || '',
  }
}

async function captureTalkCustomWidgetPreview(input, sender) {
  const runContext = activeAppServerRunsByRunId.get(input.runId)
  if (
    !runContext ||
    runContext.sender !== sender ||
    runContext.widgetSurface !== 'talk_custom_widget_builder'
  ) {
    throw new Error('The widget builder run is no longer active.')
  }

  const values = [input.x, input.y, input.width, input.height]
  if (!values.every(Number.isFinite) || input.width <= 0 || input.height <= 0) {
    throw new Error('The visible widget bounds are invalid.')
  }

  const image = await sender.capturePage({
    x: Math.floor(input.x),
    y: Math.floor(input.y),
    width: Math.ceil(input.width),
    height: Math.ceil(input.height),
  })
  if (!image || image.isEmpty()) {
    throw new Error('Marble could not capture the visible widget.')
  }

  const size = image.getSize()
  const buffer = image.toPNG()
  if (buffer.byteLength === 0) {
    throw new Error('Marble could not encode the visible widget as a PNG.')
  }
  const directory = path.join(
    getCodexHomePath(),
    'tmp',
    'widget-previews',
    runContext.runId,
  )
  const filePath = path.join(directory, `widget-preview-${randomUUID()}.png`)
  await fsp.mkdir(directory, { recursive: true })
  await fsp.writeFile(filePath, buffer)
  runContext.temporaryFilePaths.push(filePath)
  console.info('[custom-widget] saved preview PNG for visual inspection.', {
    runId: runContext.runId,
    filePath,
    width: size.width,
    height: size.height,
    byteSize: buffer.byteLength,
  })
  return {
    filePath,
    width: size.width,
    height: size.height,
  }
}

async function recommendTalkCustomWidgets(input, sender) {
  let recommendationOperationQueue = Promise.resolve()
  const run = await runTalkCustomWidgetCodex({
    prompt: input.message,
    connections: [],
    surface: 'talk_custom_widget_recommendations',
    requestedRunId: input.runId,
    sender,
    explicitThreadId: input.threadId,
    hiddenContext: buildCustomWidgetRecommendationContext(input),
    developerInstructions: buildCustomWidgetRecommendationDeveloperInstructions(
      buildCodexDeveloperInstructions(),
      hasComposioKey(),
    ),
    dynamicTools: buildCustomWidgetRecommendationDynamicTools(),
    async onDynamicToolCall(params, runContext) {
      if (
        params?.tool !== 'append_widget_recommendation' &&
        params?.tool !== 'update_widget_recommendations'
      ) {
        throw new Error('This recommendation conversation does not own that tool.')
      }
      const operation = recommendationOperationQueue.then(async () => {
        try {
          const updatedAt = new Date().toISOString()
          const argumentsForRenderer = params.tool === 'append_widget_recommendation'
            ? {
                recommendation: await resolveCustomWidgetRecommendationIntegration(
                  parseCustomWidgetRecommendationAppendSubmission(params.arguments, input, updatedAt),
                  readComposioIntegration,
                ),
              }
            : await resolveCustomWidgetRecommendationIntegrations(
                parseCustomWidgetRecommendationSubmission(params.arguments, input, updatedAt),
                readComposioIntegration,
              )
          return await requestTalkCustomWidgetRendererToolCall(sender, runContext.runId, {
            tool: params.tool,
            arguments: argumentsForRenderer,
          })
        } catch (error) {
          return buildDynamicToolErrorResponse(error)
        }
      })
      recommendationOperationQueue = operation.then(
        () => undefined,
        () => undefined,
      )
      return operation
    },
  })
  return {
    runId: run.runId,
    threadId: run.threadId,
    assistantMessage: run.assistantText || '',
  }
}

async function askTalkCustomWidget(input, sender) {
  const run = await runTalkCustomWidgetCodex({
    prompt: buildCustomWidgetQuestionPrompt(input),
    connections: input.connections,
    surface: 'talk_custom_widget_question',
    requestedRunId: input.runId,
    sender,
    sandboxMode: settings.sandboxMode,
    runMode: 'workflow_manual',
  })
  return parseCustomWidgetQuestionAssistantResponse(run.assistantText)
}

function createWindow() {
  mainWindowHasShown = false
  mainWindowRendererReady = false
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 960,
    minWidth: 1120,
    minHeight: 760,
    show: false,
    backgroundColor: '#0b1115',
    title: 'MarbleOS',
    titleBarStyle: 'hiddenInset', // Hide the grey title bar; content extends to top edge
    trafficLightPosition: { x: 16, y: 16 }, // Inset macOS close/minimize/zoom buttons
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true,
    },
  })
  mainWindow.webContents.session.setPermissionCheckHandler(() => false)
  mainWindow.webContents.session.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false),
  )
  installTextContextMenu(mainWindow)

  const rendererUrl = process.env.ELECTRON_RENDERER_URL
  if (rendererUrl) {
    mainWindow.loadURL(appendRendererQueryParams(rendererUrl))
  } else {
    const rendererQuery = {}
    if (AGENT_MODE) {
      rendererQuery.marbleAgentMode = '1'
    }
    mainWindow.loadFile(
      path.join(APP_ROOT, 'dist', 'index.html'),
      Object.keys(rendererQuery).length > 0 ? { query: rendererQuery } : undefined,
    )
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url)
    }

    return { action: 'deny' }
  })

  mainWindow.on('focus', sendMainWindowFocusState)
  mainWindow.on('blur', sendMainWindowFocusState)
  mainWindow.on('show', sendMainWindowFocusState)
  mainWindow.on('hide', sendMainWindowFocusState)

  mainWindow.once('ready-to-show', () => {
    showMainWindowIfReady()
  })

  // If the renderer never sends the custom ready event, avoid getting stuck with
  // a running dock app and no visible window.
  setTimeout(() => {
    showMainWindowIfReady()
  }, 2500)
}

function showMainWindowIfReady() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindowHasShown) {
    return
  }

  mainWindowHasShown = true
  mainWindow.show()
}

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
    return { focused: false }
  }

  if (mainWindow.isMinimized()) {
    mainWindow.restore()
  }

  if (!mainWindow.isVisible()) {
    mainWindow.show()
  }

  if (process.platform === 'darwin') {
    try {
      app.focus({ steal: true })
    } catch {
      app.focus()
    }
  }

  if (typeof mainWindow.moveTop === 'function') {
    mainWindow.moveTop()
  }
  mainWindow.focus()

  return { focused: true }
}

function getMainWindowFocusState() {
  return {
    focused: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFocused()),
  }
}

function sendMainWindowFocusState() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) {
    return
  }

  mainWindow.webContents.send(
    'app:main-window-focus-changed',
    getMainWindowFocusState(),
  )
}

async function openUrlInDefaultBrowser(url) {
  try {
    await shell.openExternal(url)
  } catch (error) {
    console.warn(
      '[auth-url] shell.openExternal failed',
      redactSensitiveAuthLogValue({
        authUrl: url,
        errorName: error instanceof Error ? error.name : typeof error,
        platform: process.platform,
      }),
    )
    throw error
  }
  console.info(
    '[auth-url] opened via shell.openExternal',
    redactSensitiveAuthLogValue({
      authUrl: url,
    }),
  )
}

ipcMain.on('renderer:log', (_event, payload) => {
  const normalized = normalizeRendererLogPayload(payload)
  appendStructuredLog(getRendererLogPath(), {
    ...normalized,
  })
})

ipcMain.on('app:window-ready', () => {
  mainWindowRendererReady = true
  showMainWindowIfReady()
  sendManagedComposioStartupSyncEvent()

})

function sanitizeWorkflowFileContext(value, options = {}) {
  if (!value || typeof value !== 'object') {
    return null
  }

  const fileName = typeof value.fileName === 'string' ? value.fileName.trim() : ''
  const relativePath =
    typeof value.relativePath === 'string' ? value.relativePath.trim() : ''
  if (!fileName || !relativePath) {
    return null
  }

  return {
    fileName,
    relativePath,
    type: value.type === 'directory' ? 'directory' : 'file',
    mimeType: typeof value.mimeType === 'string' ? value.mimeType : undefined,
    size: typeof value.size === 'number' ? value.size : undefined,
    attachmentMode:
      value.attachmentMode === 'filename-only' ? 'filename-only' : undefined,
    attachmentSkipReasons: Array.isArray(value.attachmentSkipReasons)
      ? value.attachmentSkipReasons.filter((reason) => typeof reason === 'string')
      : undefined,
    recursiveItemCount:
      typeof value.recursiveItemCount === 'number'
        ? value.recursiveItemCount
        : undefined,
    ...(options.includeContentPreview !== false &&
    typeof value.contentPreview === 'string'
      ? { contentPreview: value.contentPreview }
      : {}),
  }
}

function sanitizeWorkflowFileContexts(value, options = {}) {
  return Array.isArray(value)
    ? value
        .map((file) => sanitizeWorkflowFileContext(file, options))
        .filter(Boolean)
    : []
}

function sanitizeWorkflowWorkspaceContext(value) {
  if (!value || typeof value !== 'object') {
    return undefined
  }

  const files = sanitizeWorkflowFileContexts(value.files)
  const tree = typeof value.tree === 'string' ? value.tree : ''

  if (!tree && files.length === 0) {
    return undefined
  }

  return { tree, files }
}

async function buildWorkflowContext(rawFileContexts = []) {
  const requestedFileContexts = sanitizeWorkflowFileContexts(rawFileContexts, {
    includeContentPreview: false,
  })

  if (!settings.currentWorkspaceRoot) {
    return {
      fileContexts: requestedFileContexts,
      workspaceContext: undefined,
      contextFiles: [],
      skipped: [],
      timing: undefined,
    }
  }

  const requestedPaths = requestedFileContexts.map((file) => file.relativePath)
  const context = await buildWorkspaceContext({
    workspaceRoot: settings.currentWorkspaceRoot,
    rootRelativePaths: requestedPaths.length > 0 ? requestedPaths : undefined,
    officePdfCacheDirectory: getOfficePdfCacheDirectoryPath(),
  })

  return {
    fileContexts: requestedPaths.length > 0 ? context.fileContexts : [],
    workspaceContext: context.workspaceContext,
    contextFiles: context.contextFiles,
    skipped: context.skipped,
    summary: context.summary,
    timing: context.timing,
  }
}

const activeHallwayGenerationBySenderId = new Map()

function getHallwayGenerationSender(context) {
  const sender = context?.sender
  if (!sender || typeof sender.id !== 'number') {
    throw new Error('Holding generation needs a renderer sender.')
  }
  return sender
}

function cancelActiveHallwayGeneration(context) {
  const sender = getHallwayGenerationSender(context)
  const activeGeneration = activeHallwayGenerationBySenderId.get(sender.id)
  if (!activeGeneration) {
    return false
  }

  activeHallwayGenerationBySenderId.delete(sender.id)
  activeGeneration.controller.abort()
  console.info('[hallway-generation] cancelled', {
    scope: activeGeneration.scope,
    senderId: sender.id,
  })
  return true
}

async function runActiveHallwayGeneration(context, scope, generate) {
  const sender = getHallwayGenerationSender(context)
  cancelActiveHallwayGeneration(context)

  const controller = new AbortController()
  const handleSenderDestroyed = () => controller.abort()
  activeHallwayGenerationBySenderId.set(sender.id, { controller, scope })
  sender.once('destroyed', handleSenderDestroyed)

  try {
    return await generate(controller.signal)
  } finally {
    sender.removeListener('destroyed', handleSenderDestroyed)
    if (
      activeHallwayGenerationBySenderId.get(sender.id)?.controller === controller
    ) {
      activeHallwayGenerationBySenderId.delete(sender.id)
    }
  }
}

const marbleInvokeHandlerMap = {
  'app:get-bootstrap': async () => getBootstrapPayload(),
  'app:set-provider-key': async (_context, { provider, apiKey }) => {
    if (provider === 'composio' && hasComposioKey() &&
        (collectActiveCodexRunContexts().length || pendingAppServerRunStarts.size)) {
      throw new Error('Finish or stop running tasks before changing the Composio key.')
    }
    await setProviderKey(provider, apiKey)
    if (provider === 'composio') {
      await refreshComposioAfterKeyChange()
    } else if (provider === 'openai' || provider === 'claude') {
      await refreshAiAfterKeyChange(provider)
    }
    if (provider === 'openai' || provider === 'apify') {
      await syncMarbleOwnedMcpConfigViaAppServer()
    }
    return getBootstrapPayload()
  },
  'composio:read-integration': async (_context, payload) =>
    readComposioIntegration(payload.toolkitSlug),
  'composio:list-integrations': async (_context, payload) =>
    composioClient().listIntegrations(payload),
  'composio:read-connection-state': async (_context, payload) =>
    readComposioConnectionState(payload.toolkitSlug),
  'composio:connect': async (_context, payload) =>
    connectComposioIntegration(payload.toolkitSlug),
  'composio:copy-link': async (_context, payload) =>
    copyComposioConnectionLink(payload.toolkitSlug),
  'composio:disconnect': async (_context, payload) =>
    disconnectComposioIntegration(payload.toolkitSlug),
  'composio:sync-session': async () => syncManagedComposioSession(),
  'apify:search-store': async (_context, payload) => ({
    actors: await searchApifyStore(payload.search),
  }),
  'apify:connect-store-actor': async (_context, payload) =>
    connectStoreActor(payload),
  'apify:disconnect-store-actor': async (_context, payload) =>
    disconnectStoreActor(payload.actorId),
  'composio:read-startup-sync': async () =>
    readManagedComposioStartupSyncEvent(),
  'app:mark-version-seen': async (_context, payload) => {
    settings.lastSeenAppVersion = payload.version
    await saveSettings()
  },
  'app:get-update-status': async () => getAppUpdateStatus(),
  'app:install-update': async () => installAppUpdate(),
  'app:write-clipboard-text': async (_context, payload) => {
    clipboard.writeText(payload.text)
  },
  'app:configure-ai-connection': async (_context, payload) => configureAiConnection(payload),
  'app:test-openai-api-connection': async (_context, payload) => testOpenAiApiConnection(payload),
  'app:set-sandbox-mode': async (_context, payload) => {
    settings.sandboxMode = payload.mode
    await saveSettings()
  },
  'app:set-reasoning-effort': async (_context, payload) =>
    setReasoningEffort(payload.effort),
  'app:refresh-chatgpt-models': async () => {
    await refreshChatGptModels()
    return getBootstrapPayload()
  },
  'app:set-chatgpt-model': async (_context, payload) =>
    setChatGptModel(payload.model),
  'app:set-experience-mode': async (_context, payload) =>
    setExperienceMode(payload.mode),
  'app:set-talk-theme': async (_context, payload) =>
    setTalkTheme(payload.theme),
  'app:set-appearance-mode': async (_context, payload) =>
    setAppearanceMode(payload.mode),
  'app:set-talk-surface': async (_context, payload) =>
    setTalkSurface(payload.surface),
  'app:set-talk-show-intro-message': async (_context, payload) =>
    setTalkShowIntroMessage(payload.show),
  'app:set-talk-show-suggestion-pills': async (_context, payload) =>
    setTalkShowSuggestionPills(payload.show),
  'app:set-talk-show-holding-widget': async (_context, payload) =>
    setTalkShowHoldingWidget(payload.show),
  'app:set-talk-show-marble-output-files': async (_context, payload) =>
    setTalkShowMarbleOutputFiles(payload.show),
  'app:update-marble-memory': async (_context, payload) => updateMarbleMemory(payload),
  'app:append-marble-memory': async (_context, payload) => appendMarbleMemory(payload),
  'app:open-external-url': async (_context, payload) => {
    const url = typeof payload.url === 'string' ? payload.url.trim() : ''

    if (!isSafeExternalUrl(url)) {
      throw new Error('Invalid external URL.')
    }

    await shell.openExternal(url)
    return { opened: true }
  },
  'app:open-auth-url-in-browser': async (_context, payload) => {
    const url = typeof payload.url === 'string' ? payload.url.trim() : ''

    if (!isSafeExternalUrl(url)) {
      throw new Error('Invalid external URL.')
    }

    try {
      await openUrlInDefaultBrowser(url)
      return { opened: true }
    } catch {
      return { opened: false }
    }
  },
  'app:focus-main-window': async () => focusMainWindow(),
  'app:get-main-window-focus-state': async () => getMainWindowFocusState(),
  'app:generate-workflow-suggestions': async (_context, payload) => {
    const groups = availableProviderTools(payload?.groups)
    const availableGroups = availableProviderTools(payload?.availableGroups)
    const payloadFileContexts = sanitizeWorkflowFileContexts(payload?.fileContexts)
    const payloadFileContext = sanitizeWorkflowFileContext(payload?.fileContext)
    const requestedFileContexts =
      payloadFileContexts.length > 0
        ? payloadFileContexts
        : payloadFileContext
          ? [payloadFileContext]
          : []
    const helperContext =
      requestedFileContexts.length > 0
        ? await buildWorkflowContext(requestedFileContexts)
        : {
            fileContexts: [],
            workspaceContext: undefined,
            contextFiles: [],
            skipped: [],
            summary: undefined,
            timing: undefined,
          }
    const normalizedFileContexts =
      requestedFileContexts.length > 0 ? helperContext.fileContexts : []
    const workspaceContext = helperContext.workspaceContext
    const memoryContext = sanitizeMarbleMemoryContextInput(payload?.memoryContext)

    if (
      groups.length === 0 &&
      availableGroups.length === 0 &&
      normalizedFileContexts.length === 0
    ) {
      return { source: 'static', suggestions: [] }
    }

    return generateAppWorkflowSuggestions({
      groups,
      availableGroups,
      fileContext: normalizedFileContexts[0],
      fileContexts: normalizedFileContexts,
      workspaceContext,
      helperContextFiles: helperContext.contextFiles,
      helperContextSkipped: helperContext.skipped,
      helperContextSummary: helperContext.summary,
      helperContextTiming: helperContext.timing,
      memoryContext,
      guidanceHistory: payload?.guidanceHistory,
    })
  },
  'app:load-talk-custom-widgets': async (_context, payload) =>
    getTalkModeStateStore().loadCustomWidgets(payload.workspaceRoot),
  'app:save-talk-custom-widgets': async (_context, payload) =>
    getTalkModeStateStore().saveCustomWidgets(
      payload.workspaceRoot,
      payload.widgets,
    ),
  'app:load-talk-mode-state': async (_context, payload) => ({
    state: getTalkModeStateStore().load(payload.workspaceRoot),
  }),
  'app:upsert-classic-task-run': async (_context, payload) =>
    getTalkModeStateStore().upsertClassicTaskRun(payload.workspaceRoot, payload.run),
  'app:delete-task-thread-runs': async (_context, payload) =>
    getTalkModeStateStore().deleteThreadRuns(
      payload.workspaceRoot,
      payload.threadRootId,
    ),
  'app:save-talk-mode-state': async (_context, payload) =>
    getTalkModeStateStore().save(payload.workspaceRoot, payload.state),
  'app:create-talk-mode-run': async (_context, payload) =>
    getTalkModeStateStore().createRun(payload.workspaceRoot, payload.run),
  'app:create-talk-mode-board': async (_context, payload) =>
    getTalkModeStateStore().createBoard(payload.workspaceRoot),
  'app:set-active-talk-mode-board': async (_context, payload) =>
    getTalkModeStateStore().setActiveBoard(
      payload.workspaceRoot,
      payload.boardId,
    ),
  'app:create-talk-mode-task-snapshot': async (_context, payload) =>
    getTalkModeStateStore().createTaskSnapshot(
      payload.workspaceRoot,
      payload.runs,
      payload.card,
    ),
  'app:append-talk-mode-run-event': async (_context, payload) =>
    getTalkModeStateStore().appendRunEvent(
      payload.workspaceRoot,
      payload.runId,
      payload.event,
    ),
  'app:create-talk-mode-task-card': async (_context, payload) =>
    getTalkModeStateStore().createTaskCard(payload.workspaceRoot, payload.card),
  'app:update-talk-mode-task-card-metadata': async (_context, payload) =>
    getTalkModeStateStore().updateTaskCardMetadata(
      payload.workspaceRoot,
      payload.cardId,
      {
        label: payload.label,
        summary: payload.summary,
      },
    ),
  'app:update-talk-mode-task-card-layout': async (_context, payload) =>
    getTalkModeStateStore().updateTaskCardLayout(payload.workspaceRoot, payload.cardId, {
      x: payload.x,
      y: payload.y,
      minimized: payload.minimized,
      ...(payload.boardId ? { boardId: payload.boardId } : {}),
    }),
  'app:update-talk-mode-task-card-activity': async (_context, payload) =>
    getTalkModeStateStore().updateTaskCardActivity(
      payload.workspaceRoot,
      payload.cardId,
      payload.updatedAtMs,
    ),
  'app:delete-talk-mode-task-card': async (_context, payload) =>
    getTalkModeStateStore().deleteTaskCard(payload.workspaceRoot, payload.cardId),
  'app:upsert-talk-mode-task-card-group': async (_context, payload) =>
    getTalkModeStateStore().upsertTaskCardGroup(
      payload.workspaceRoot,
      payload.group,
    ),
  'app:delete-talk-mode-task-card-group': async (_context, payload) =>
    getTalkModeStateStore().deleteTaskCardGroup(
      payload.workspaceRoot,
      payload.groupId,
    ),
  'app:clear-talk-mode-state': async (_context, payload) =>
    getTalkModeStateStore().clearHistory(payload.workspaceRoot),
  'app:save-talk-attachment-image': async (_context, payload) =>
    saveTalkAttachmentImage(payload),
  'app:read-talk-attachment-images': async (_context, payload) =>
    readTalkAttachmentImagesForCodex(payload),
  'app:generate-workflow-ambient-suggestions': async (_context, payload) => {
    const groups = availableProviderTools(payload?.groups)
    const availableGroups = availableProviderTools(payload?.availableGroups)
    const requestedFileContexts = sanitizeWorkflowFileContexts(payload?.fileContexts)
    const current = Array.isArray(payload?.current) ? payload.current : []
    const discarded = Array.isArray(payload?.discarded) ? payload.discarded : []
    const count =
      typeof payload?.count === 'number' && Number.isFinite(payload.count)
        ? Math.max(2, Math.min(8, Math.round(payload.count)))
        : 8
    const usesAutomaticWorkspaceFiles = requestedFileContexts.length === 0
    const helperContext = usesAutomaticWorkspaceFiles
      ? {
          fileContexts: [],
          workspaceContext: undefined,
          contextFiles: [],
          skipped: [],
          summary: undefined,
          timing: undefined,
        }
      : await buildWorkflowContext(requestedFileContexts)
    const fileContexts =
      requestedFileContexts.length > 0 ? helperContext.fileContexts : []
    const payloadWorkspaceContext = sanitizeWorkflowWorkspaceContext(payload?.workspaceContext)
    const attachedWorkspaceContext = sanitizeWorkflowWorkspaceContext(helperContext.workspaceContext)
    const workspaceContext =
      attachedWorkspaceContext || payloadWorkspaceContext
        ? {
            tree: [attachedWorkspaceContext?.tree, payloadWorkspaceContext?.tree]
              .filter(Boolean)
              .join('\n'),
            files: [
              ...(attachedWorkspaceContext?.files ?? []),
              ...(payloadWorkspaceContext?.files ?? []),
            ].filter((file, index, list) => {
              const pathKey = file.relativePath || file.fileName
              return (
                pathKey &&
                list.findIndex(
                  (candidate) => (candidate.relativePath || candidate.fileName) === pathKey,
                ) === index
              )
            }),
          }
        : undefined
    const memoryContext = sanitizeMarbleMemoryContextInput(payload?.memoryContext)

    return generateWorkflowAmbientSuggestions({
      groups,
      availableGroups,
      fileContexts,
      workspaceContext,
      helperContextFiles: helperContext.contextFiles,
      helperContextSkipped: helperContext.skipped,
      helperContextSummary: helperContext.summary,
      helperContextTiming: helperContext.timing,
      memoryContext,
      current,
      discarded,
      count,
      guidanceHistory: payload?.guidanceHistory,
    })
  },
  'app:generate-workflow-toolbar-tooltips': async (_context, payload) => {
    const groups = availableProviderTools(payload?.groups)
    const current = Array.isArray(payload?.current) ? payload.current : []

    return generateWorkflowToolbarTooltips({
      groups,
      current,
      guidanceHistory: payload?.guidanceHistory,
    })
  },
  'app:detect-workflow-inputs': async (_context, payload) =>
    detectAppWorkflowInputs({
      prompt: typeof payload?.prompt === 'string' ? payload.prompt : '',
      services: Array.isArray(payload?.services) ? payload.services : [],
      groups: availableProviderTools(payload?.groups),
      memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
    }),
  'app:detect-workflow-prompt-keywords': async (_context, payload) =>
    detectAppWorkflowPromptKeywords({
      prompt: typeof payload?.prompt === 'string' ? payload.prompt : '',
      services: Array.isArray(payload?.services) ? payload.services : [],
      groups: availableProviderTools(payload?.groups),
      memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
    }),
  'app:generate-workflow-simple-view': async (_context, payload) =>
    generateWorkflowSimpleView({
      prompt: typeof payload?.prompt === 'string' ? payload.prompt : '',
      services: Array.isArray(payload?.services) ? payload.services : [],
      memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
    }),
  'app:generate-workflow-prompt-template': async (_context, payload) =>
    generateWorkflowPromptTemplate({
      prompt: typeof payload?.prompt === 'string' ? payload.prompt : '',
      attachedToolNames: Array.isArray(payload?.attachedToolNames)
        ? payload.attachedToolNames
        : [],
      memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
    }),
  'app:generate-workflow-prompt-template-suggestions': async (_context, payload) =>
    generateWorkflowPromptTemplateSuggestions({
      prompt: typeof payload?.prompt === 'string' ? payload.prompt : '',
      services: Array.isArray(payload?.services) ? payload.services : [],
      memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
    }),
  'app:apply-workflow-prompt-template-suggestion': async (_context, payload) =>
    applyWorkflowPromptTemplateSuggestion({
      prompt: typeof payload?.prompt === 'string' ? payload.prompt : '',
      suggestion: typeof payload?.suggestion === 'string' ? payload.suggestion : '',
      instruction: typeof payload?.instruction === 'string' ? payload.instruction : '',
      services: Array.isArray(payload?.services) ? payload.services : [],
      targetServices: Array.isArray(payload?.targetServices) ? payload.targetServices : undefined,
      targetFiles: Array.isArray(payload?.targetFiles) ? payload.targetFiles : undefined,
      memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
    }),
  'app:identify-workflow-delete-files': async (_context, payload) =>
    identifyWorkflowDeleteFiles(payload),
  'app:recommend-workflow-delete-kept-files': async (_context, payload) => {
    const input = payload && typeof payload === 'object' ? payload : {}
    return recommendWorkflowDeleteKeptFiles({
      ...input,
      workspaceMemory: sanitizeMarbleMemoryContextInput(input.workspaceMemory),
    })
  },
  'app:generate-talk-reply': async (_context, payload) => {
    const currentTask = getGenerateTalkModeReplyCurrentTask(payload)
    const currentTurnImageAttachments = Array.isArray(payload?.currentTurnImageAttachments)
      ? payload.currentTurnImageAttachments
      : Array.isArray(payload?.attachments)
        ? payload.attachments
        : []
    const replyImageAttachments = collectTalkReplyCurrentTurnImageAttachments({
      currentTask,
      currentTurnImageAttachments,
    })
    const attachmentContextFiles =
      replyImageAttachments.length > 0
        ? await readTalkAttachmentImagesForContext({
            attachments: replyImageAttachments,
          })
        : []

    const discussionId =
      typeof payload?.taskContext?.holdingDiscussionId === 'string'
        ? payload.taskContext.holdingDiscussionId.trim()
        : ''
    const savedDiscussion = discussionId
      ? await getHallwayDiscussionRunContext({
          userDataPath: app.getPath('userData'),
          workspaceRoot: settings.currentWorkspaceRoot || '',
          discussionId,
        })
      : null
    const taskContext = savedDiscussion && payload?.taskContext
      ? {
          ...payload.taskContext,
          turns: savedDiscussion.turns,
        }
      : payload?.taskContext

    return generateTalkModeReply(
      buildGenerateTalkModeReplyInput({
        payload: {
          ...payload,
          selectedTools: availableProviderTools(payload?.selectedTools),
          availableTools: availableProviderTools(payload?.availableTools),
          executionTools: availableProviderTools(payload?.executionTools),
          ...(taskContext ? { taskContext } : {}),
        },
        currentTask,
        attachmentContextFiles,
        workspaceRoot: settings.currentWorkspaceRoot || '',
        officePdfCacheDirectory: getOfficePdfCacheDirectoryPath(),
        memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
      }),
    )
  },
  'app:refresh-talk-custom-feed-widget': async (context, payload) =>
    refreshTalkCustomFeedWidget(payload, context.sender),
  'app:enable-widget-demo-mode': async () => changeWidgetDemoMode('enable'),
  'app:disable-widget-demo-mode': async () => changeWidgetDemoMode('disable'),
  'app:set-widget-demo-instructions': async (_context, payload) => changeWidgetDemoMode('setInstructions', payload),
  'app:get-widget-demo-mode': async () => widgetDemoMode.status(),
  'app:run-talk-custom-widget-builder-turn': async (context, payload) =>
    runTalkCustomWidgetBuilderTurn(payload, context.sender),
  'app:release-talk-custom-widget-builder-thread': async (context, payload) =>
    releaseTalkCustomWidgetBuilderThread(payload, context.sender),
  'app:respond-talk-custom-widget-tool-call': async (context, payload) =>
    respondTalkCustomWidgetRendererToolCall(payload, context.sender),
  'app:capture-talk-custom-widget-preview': async (context, payload) =>
    captureTalkCustomWidgetPreview(payload, context.sender),
  'app:recommend-talk-custom-widgets': async (context, payload) =>
    recommendTalkCustomWidgets(payload, context.sender),
  'app:ask-talk-custom-widget': async (context, payload) =>
    askTalkCustomWidget(payload, context.sender),
  'app:generate-talk-saved-task': async (_context, payload) =>
    generateTalkModeSavedTask({
      label: typeof payload?.label === 'string' ? payload.label : '',
      summary: typeof payload?.summary === 'string' ? payload.summary : '',
      prompt: typeof payload?.prompt === 'string' ? payload.prompt : '',
      turns: Array.isArray(payload?.turns) ? payload.turns : [],
    }),
  'app:generate-talk-direct-run-metadata': async (_context, payload) =>
    generateTalkModeDirectRunMetadata({
      message: typeof payload?.message === 'string' ? payload.message : '',
      taskContext: payload?.taskContext,
    }),
  'app:generate-talk-task-group-label': async (_context, payload) =>
    generateTalkModeTaskGroupLabel({
      cards: Array.isArray(payload?.cards) ? payload.cards : [],
    }),
  'app:generate-hallway-reply': async (_context, payload) => {
    const currentTurnImageAttachments = Array.isArray(payload?.currentTurnImageAttachments)
      ? payload.currentTurnImageAttachments
      : []
    const helperContext = await buildHallwayContext({
      attachedFiles: Array.isArray(payload?.attachedFiles)
        ? payload.attachedFiles
        : [],
      currentTurnImageAttachments,
    })

    return generateHallwayReply({
      message: typeof payload?.message === 'string' ? payload.message : '',
      history: Array.isArray(payload?.history) ? payload.history : [],
      document: payload?.document,
      workspaceContext: sanitizeWorkflowWorkspaceContext(payload?.workspaceContext),
      attachedWorkspaceContext: helperContext.attachedWorkspaceContext,
      attachmentContextFiles: helperContext.contextFiles,
      workspaceContextFileCount: helperContext.workspaceFileCount,
      workspaceContextSummary: helperContext.workspaceSummary,
      workspaceContextTiming: helperContext.workspaceTiming,
      imageAttachmentCount: helperContext.imageAttachmentCount,
      memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
      focusedPanel:
        payload?.focusedPanel && typeof payload.focusedPanel === 'object'
          ? payload.focusedPanel
          : undefined,
    })
  },
  'app:cancel-hallway-generation': async (context) => ({
    cancelled: cancelActiveHallwayGeneration(context),
  }),
  'app:generate-hallway-action-panel': async (context, payload) =>
    runActiveHallwayGeneration(
      context,
      'hallway.action-panel',
      async (signal) => {
        const taskContext = payload?.taskContext
        const helperContext = await buildHallwayContext({ taskContext })
        signal.throwIfAborted()

        return generateHallwayActionPanel({
          userDataPath: app.getPath('userData'),
          workspaceRoot: settings.currentWorkspaceRoot || '',
          intention: payload?.intention,
          memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
          availableTools: availableProviderTools(payload?.availableTools),
          taskContext,
          workspaceContext: sanitizeWorkflowWorkspaceContext(payload?.workspaceContext),
          attachedWorkspaceContext: helperContext.attachedWorkspaceContext,
          attachmentContextFiles: helperContext.contextFiles,
          workspaceContextFileCount: helperContext.workspaceFileCount,
          workspaceContextSummary: helperContext.workspaceSummary,
          workspaceContextTiming: helperContext.workspaceTiming,
          imageAttachmentCount: helperContext.imageAttachmentCount,
          signal,
        })
      },
    ),
  'app:generate-hallway-discussion-turn': async (context, payload) =>
    runActiveHallwayGeneration(
      context,
      'hallway.discussion',
      async (signal) => {
        const currentTurnImageAttachments = Array.isArray(
          payload?.currentTurnImageAttachments,
        )
          ? payload.currentTurnImageAttachments
          : []
        const taskContext = payload?.intention?.taskContext
        const helperContext = await buildHallwayContext({
          taskContext,
          currentTurnImageAttachments,
        })
        signal.throwIfAborted()

        return generateHallwayDiscussionTurn({
          userDataPath: app.getPath('userData'),
          workspaceRoot: settings.currentWorkspaceRoot || '',
          discussionId:
            typeof payload?.discussionId === 'string' ? payload.discussionId : '',
          intention: payload?.intention,
          task: payload?.task,
          message: typeof payload?.message === 'string' ? payload.message : '',
          memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
          workspaceContext: sanitizeWorkflowWorkspaceContext(payload?.workspaceContext),
          attachedWorkspaceContext: helperContext.attachedWorkspaceContext,
          attachmentContextFiles: helperContext.contextFiles,
          workspaceContextFileCount: helperContext.workspaceFileCount,
          workspaceContextSummary: helperContext.workspaceSummary,
          workspaceContextTiming: helperContext.workspaceTiming,
          imageAttachmentCount: helperContext.imageAttachmentCount,
          signal,
        })
      },
    ),
  'app:commit-hallway-discussion-turn': async (_context, payload) =>
    commitHallwayDiscussionTurn({
      userDataPath: app.getPath('userData'),
      workspaceRoot:
        typeof payload?.workspaceRoot === 'string' ? payload.workspaceRoot : '',
      discussionId:
        typeof payload?.discussionId === 'string' ? payload.discussionId : '',
      intentionId:
        typeof payload?.intentionId === 'string' ? payload.intentionId : '',
      priorTurns: Array.isArray(payload?.priorTurns) ? payload.priorTurns : [],
      userMessage:
        typeof payload?.userMessage === 'string' ? payload.userMessage : '',
      assistantReply:
        typeof payload?.assistantReply === 'string' ? payload.assistantReply : '',
      action: payload?.action ?? null,
      taskDraft: payload?.taskDraft ?? null,
      taskContext: payload?.taskContext ?? null,
      document: payload?.document ?? null,
    }),
  'app:get-hallway-discussion-run-context': async (_context, payload) =>
    getHallwayDiscussionRunContext({
      userDataPath: app.getPath('userData'),
      workspaceRoot: settings.currentWorkspaceRoot || '',
      discussionId:
        typeof payload?.discussionId === 'string' ? payload.discussionId : '',
      intentionId:
        typeof payload?.intentionId === 'string' ? payload.intentionId : '',
    }),
  'app:link-hallway-discussion-task': async (_context, payload) =>
    linkHallwayDiscussionToTask({
      userDataPath: app.getPath('userData'),
      workspaceRoot: settings.currentWorkspaceRoot || '',
      discussionId:
        typeof payload?.discussionId === 'string' ? payload.discussionId : '',
      intentionId:
        typeof payload?.intentionId === 'string' ? payload.intentionId : '',
      taskCardId:
        typeof payload?.taskCardId === 'string' ? payload.taskCardId : '',
      threadRootId:
        typeof payload?.threadRootId === 'string' ? payload.threadRootId : '',
    }),
  'app:generate-hallway-next-move': async (_context, payload) =>
    generateHallwayNextMove({
      intention: payload?.intention,
      completedMove: payload?.completedMove,
      resultSummary:
        typeof payload?.resultSummary === 'string' ? payload.resultSummary : '',
      resultText:
        typeof payload?.resultText === 'string' ? payload.resultText : '',
      memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
    }),
  'app:load-hallway-intentions': async (_context, payload) =>
    loadHallwayIntentionsDocument({
      userDataPath: app.getPath('userData'),
      workspaceRoot: typeof payload?.workspaceRoot === 'string' ? payload.workspaceRoot : '',
    }),
  'app:save-hallway-intentions': async (_context, payload) =>
    saveHallwayIntentionsDocument({
      userDataPath: app.getPath('userData'),
      workspaceRoot: typeof payload?.workspaceRoot === 'string' ? payload.workspaceRoot : '',
      document: payload?.document,
    }),
  'app:generate-talk-bubble-questions': async (_context, payload) =>
    generateTalkModeBubbleQuestions({
      intent: typeof payload?.intent === 'string' ? payload.intent : '',
      previousQuestions: Array.isArray(payload?.previousQuestions)
        ? payload.previousQuestions
        : [],
    }),
  'app:generate-talk-ambient-ui': async (_context, payload) =>
    generateTalkModeAmbientUi({
      message: typeof payload?.message === 'string' ? payload.message : '',
      marbleReply:
        typeof payload?.marbleReply === 'string' ? payload.marbleReply : '',
      history: Array.isArray(payload?.history) ? payload.history : [],
      currentTask:
        payload?.currentTask && typeof payload.currentTask === 'object'
          ? payload.currentTask
          : null,
      activeCards: Array.isArray(payload?.activeCards) ? payload.activeCards : [],
      selectedTools: availableProviderTools(payload?.selectedTools),
      availableTools: availableProviderTools(payload?.availableTools),
      memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
    }),
  'app:generate-workflow-preview-html': async (_context, payload) => {
    const workflow =
      payload?.workflow && typeof payload.workflow === 'object'
        ? {
            label: typeof payload.workflow.label === 'string' ? payload.workflow.label : '',
            summary:
              typeof payload.workflow.summary === 'string'
                ? payload.workflow.summary
                : undefined,
            prompt: typeof payload.workflow.prompt === 'string' ? payload.workflow.prompt : '',
            appIds: Array.isArray(payload.workflow.appIds)
              ? payload.workflow.appIds
                  .filter((appId) => typeof appId === 'string' && appId.trim())
                  .map((appId) => appId.trim())
              : [],
          }
        : null
    const groups = availableProviderTools(payload?.groups)
    const requestedFileContexts = sanitizeWorkflowFileContexts(payload?.fileContexts)
    const helperContext = await buildWorkflowContext(requestedFileContexts)
    const fileContexts =
      requestedFileContexts.length > 0 ? helperContext.fileContexts : []
    const workspaceContext =
      helperContext.workspaceContext ?? sanitizeWorkflowWorkspaceContext(payload?.workspaceContext)
    const memoryContext = sanitizeMarbleMemoryContextInput(payload?.memoryContext)

    if (!workflow?.label || !workflow.prompt) {
      throw new Error('Task preview requires a task label and prompt.')
    }

    return generateWorkflowPreviewHtml({
      workflow,
      groups,
      fileContexts,
      workspaceContext,
      memoryContext,
      helperContextFiles: helperContext.contextFiles,
      helperContextSkipped: helperContext.skipped,
      helperContextSummary: helperContext.summary,
      helperContextTiming: helperContext.timing,
    })
  },
  'app:capture-workflow-preview-image': async (_context, payload) =>
    captureWorkflowPreviewImage(payload),
  'app:suggest-workflow-preview-actions': async (_context, payload) => {
    const workflow =
      payload?.workflow && typeof payload.workflow === 'object'
        ? {
            label: typeof payload.workflow.label === 'string' ? payload.workflow.label : '',
            summary:
              typeof payload.workflow.summary === 'string'
                ? payload.workflow.summary
                : undefined,
            prompt: typeof payload.workflow.prompt === 'string' ? payload.workflow.prompt : '',
            appIds: Array.isArray(payload.workflow.appIds)
              ? payload.workflow.appIds
                  .filter((appId) => typeof appId === 'string' && appId.trim())
                  .map((appId) => appId.trim())
              : [],
          }
        : null
    const target =
      payload?.target && typeof payload.target === 'object'
        ? {
            tagName:
              typeof payload.target.tagName === 'string' ? payload.target.tagName : '',
            textContent:
              typeof payload.target.textContent === 'string'
                ? payload.target.textContent
                : undefined,
            outerHTML:
              typeof payload.target.outerHTML === 'string' ? payload.target.outerHTML : '',
          }
        : null
    const groups = availableProviderTools(payload?.groups)
    const fileContexts = sanitizeWorkflowFileContexts(payload?.fileContexts)
    const workspaceContext =
      payload?.workspaceContext && typeof payload.workspaceContext === 'object'
        ? {
            tree:
              typeof payload.workspaceContext.tree === 'string'
                ? payload.workspaceContext.tree
                : '',
            files: Array.isArray(payload.workspaceContext.files)
              ? payload.workspaceContext.files
                  .filter((file) => file && typeof file === 'object')
                  .map((file) => ({
                    fileName: typeof file.fileName === 'string' ? file.fileName : '',
                    relativePath:
                      typeof file.relativePath === 'string' ? file.relativePath : '',
                    mimeType:
                      typeof file.mimeType === 'string' ? file.mimeType : undefined,
                    size: typeof file.size === 'number' ? file.size : undefined,
                    contentPreview:
                      typeof file.contentPreview === 'string'
                        ? file.contentPreview
                        : undefined,
                  }))
                  .filter((file) => file.fileName && file.relativePath)
              : [],
          }
        : undefined

    if (!workflow?.label || !workflow.prompt || !target?.tagName || !target.outerHTML) {
      throw new Error('Task preview actions require task and target HTML.')
    }

    return suggestWorkflowPreviewActions({
      workflow,
      target,
      groups,
      fileContexts,
      workspaceContext,
    })
  },
  'app:edit-workflow-preview-element': async (_context, payload) => {
    const workflow =
      payload?.workflow && typeof payload.workflow === 'object'
        ? {
            label: typeof payload.workflow.label === 'string' ? payload.workflow.label : '',
            summary:
              typeof payload.workflow.summary === 'string'
                ? payload.workflow.summary
                : undefined,
            prompt: typeof payload.workflow.prompt === 'string' ? payload.workflow.prompt : '',
            appIds: Array.isArray(payload.workflow.appIds)
              ? payload.workflow.appIds
                  .filter((appId) => typeof appId === 'string' && appId.trim())
                  .map((appId) => appId.trim())
              : [],
          }
        : null
    const instruction =
      typeof payload?.instruction === 'string' ? payload.instruction : ''
    const currentHtml =
      typeof payload?.currentHtml === 'string' ? payload.currentHtml : ''
    const forceScope = payload?.forceScope === 'preview' ? 'preview' : undefined
    const target =
      payload?.target && typeof payload.target === 'object'
        ? {
            tagName:
              typeof payload.target.tagName === 'string' ? payload.target.tagName : '',
            textContent:
              typeof payload.target.textContent === 'string'
                ? payload.target.textContent
                : undefined,
            outerHTML:
              typeof payload.target.outerHTML === 'string' ? payload.target.outerHTML : '',
          }
        : null
    const groups = availableProviderTools(payload?.groups)
    const fileContexts = sanitizeWorkflowFileContexts(payload?.fileContexts)
    const workspaceContext =
      payload?.workspaceContext && typeof payload.workspaceContext === 'object'
        ? {
            tree:
              typeof payload.workspaceContext.tree === 'string'
                ? payload.workspaceContext.tree
                : '',
            files: Array.isArray(payload.workspaceContext.files)
              ? payload.workspaceContext.files
                  .filter((file) => file && typeof file === 'object')
                  .map((file) => ({
                    fileName: typeof file.fileName === 'string' ? file.fileName : '',
                    relativePath:
                      typeof file.relativePath === 'string' ? file.relativePath : '',
                    mimeType:
                      typeof file.mimeType === 'string' ? file.mimeType : undefined,
                    size: typeof file.size === 'number' ? file.size : undefined,
                    contentPreview:
                      typeof file.contentPreview === 'string'
                        ? file.contentPreview
                        : undefined,
                  }))
                  .filter((file) => file.fileName && file.relativePath)
              : [],
          }
        : undefined

    if (
      !workflow?.label ||
      !workflow.prompt ||
      !instruction.trim() ||
      !currentHtml.trim() ||
      !target?.tagName ||
      !target.outerHTML
    ) {
      throw new Error('Task preview element edit requires task, instruction, current HTML, and target HTML.')
    }

    return editWorkflowPreviewElement({
      workflow,
      instruction,
      currentHtml,
      forceScope,
      target,
      groups,
      fileContexts,
      workspaceContext,
    })
  },
  'app:sync-workflow-preview-prompt': async (_context, payload) => {
    const workflow =
      payload?.workflow && typeof payload.workflow === 'object'
        ? {
            label: typeof payload.workflow.label === 'string' ? payload.workflow.label : '',
            summary:
              typeof payload.workflow.summary === 'string'
                ? payload.workflow.summary
                : undefined,
            prompt: typeof payload.workflow.prompt === 'string' ? payload.workflow.prompt : '',
            appIds: Array.isArray(payload.workflow.appIds)
              ? payload.workflow.appIds
                  .filter((appId) => typeof appId === 'string' && appId.trim())
                  .map((appId) => appId.trim())
              : [],
          }
        : null
    const currentPrompt =
      typeof payload?.currentPrompt === 'string' ? payload.currentPrompt : ''
    const previewHtml =
      typeof payload?.previewHtml === 'string' ? payload.previewHtml : ''
    const editHistory = Array.isArray(payload?.editHistory)
      ? payload.editHistory
          .filter((edit) => edit && typeof edit === 'object')
          .map((edit) => ({
            instruction:
              typeof edit.instruction === 'string' ? edit.instruction : '',
            scope:
              edit.scope === 'preview' || edit.scope === 'remove' ? edit.scope : 'element',
            targetTag:
              typeof edit.targetTag === 'string' ? edit.targetTag : '',
            targetText:
              typeof edit.targetText === 'string' ? edit.targetText : undefined,
            appliedAt:
              typeof edit.appliedAt === 'string' ? edit.appliedAt : undefined,
          }))
          .filter((edit) => edit.instruction && edit.targetTag)
      : []
    const groups = availableProviderTools(payload?.groups)
    const fileContexts = sanitizeWorkflowFileContexts(payload?.fileContexts)
    const workspaceContext =
      payload?.workspaceContext && typeof payload.workspaceContext === 'object'
        ? {
            tree:
              typeof payload.workspaceContext.tree === 'string'
                ? payload.workspaceContext.tree
                : '',
            files: Array.isArray(payload.workspaceContext.files)
              ? payload.workspaceContext.files
                  .filter((file) => file && typeof file === 'object')
                  .map((file) => ({
                    fileName: typeof file.fileName === 'string' ? file.fileName : '',
                    relativePath:
                      typeof file.relativePath === 'string' ? file.relativePath : '',
                    mimeType:
                      typeof file.mimeType === 'string' ? file.mimeType : undefined,
                    size: typeof file.size === 'number' ? file.size : undefined,
                    contentPreview:
                      typeof file.contentPreview === 'string'
                        ? file.contentPreview
                        : undefined,
                  }))
                  .filter((file) => file.fileName && file.relativePath)
              : [],
          }
        : undefined
    const memoryContext = sanitizeMarbleMemoryContextInput(payload?.memoryContext)

    if (!workflow?.label || !workflow.prompt || !currentPrompt.trim() || !previewHtml.trim()) {
      throw new Error(
        'Task preview prompt sync requires task, current prompt, and preview HTML.',
      )
    }

    return syncWorkflowPreviewPrompt({
      workflow,
      currentPrompt,
      previewHtml,
      editHistory,
      groups,
      fileContexts,
      workspaceContext,
      memoryContext,
    })
  },
  'app:refine-workflow-suggestions': async (_context, payload) => {
    const groups = availableProviderTools(payload?.groups)
    const availableGroups = availableProviderTools(payload?.availableGroups)
    const requestedFileContexts = sanitizeWorkflowFileContexts(payload?.fileContexts)
    const current = Array.isArray(payload?.current)
      ? payload.current
      : Array.isArray(payload?.kept)
        ? payload.kept
        : []
    const discarded = Array.isArray(payload?.discarded) ? payload.discarded : []
    const count = typeof payload?.count === 'number' ? payload.count : 2
    const guidance = typeof payload?.guidance === 'string' ? payload.guidance : undefined
    const helperContext =
      requestedFileContexts.length > 0
        ? await buildWorkflowContext(requestedFileContexts)
        : {
            fileContexts: [],
            workspaceContext: undefined,
            contextFiles: [],
            skipped: [],
            summary: undefined,
            timing: undefined,
          }
    const fileContexts =
      requestedFileContexts.length > 0 ? helperContext.fileContexts : []
    const workspaceContext = helperContext.workspaceContext
    const memoryContext = sanitizeMarbleMemoryContextInput(payload?.memoryContext)

    return refineAppWorkflowSuggestions({
      groups,
      availableGroups,
      fileContexts,
      workspaceContext,
      helperContextFiles: helperContext.contextFiles,
      helperContextSkipped: helperContext.skipped,
      helperContextSummary: helperContext.summary,
      helperContextTiming: helperContext.timing,
      memoryContext,
      current,
      discarded,
      count,
      guidance,
      guidanceHistory: payload?.guidanceHistory,
    })
  },
  'app:draft-workflow-thread-app-extension': async (_context, payload) =>
    draftWorkflowThreadAppExtension({
      label: typeof payload?.label === 'string' ? payload.label : '',
      initialPrompt:
        typeof payload?.initialPrompt === 'string' ? payload.initialPrompt : '',
      currentPrompt:
        typeof payload?.currentPrompt === 'string' ? payload.currentPrompt : '',
      turns: Array.isArray(payload?.turns)
        ? payload.turns
            .filter((turn) => turn && typeof turn === 'object')
            .map((turn) => ({
              prompt: typeof turn.prompt === 'string' ? turn.prompt : '',
              assistantResponse:
                typeof turn.assistantResponse === 'string'
                  ? turn.assistantResponse
                  : '',
            }))
            .filter((turn) => turn.prompt)
        : [],
      selectedApps: availableProviderTools(payload?.selectedApps)
        .filter((app) => app && typeof app === 'object')
        .map((app) => ({
          id: typeof app.id === 'string' ? app.id : '',
          name: typeof app.name === 'string' ? app.name : '',
        }))
        .filter((app) => app.id || app.name),
      draftInstruction:
        typeof payload?.draftInstruction === 'string' ? payload.draftInstruction : '',
      services: Array.isArray(payload?.services) ? payload.services : [],
      groups: availableProviderTools(payload?.groups),
      memoryContext: sanitizeMarbleMemoryContextInput(payload?.memoryContext),
    }),
  'workspace:get-snapshot': async () => getWorkspaceSnapshot(),
  'workspace:list': async () => listWorkspaces(),
  'workspace:select': async (_context, payload) =>
    selectWorkspaceFromList(
      typeof payload?.workspaceRoot === 'string' ? payload.workspaceRoot : '',
    ),
  'workspace:open': async (_context, payload) =>
    openWorkspace(
      typeof payload?.defaultLocation === 'string'
        ? payload.defaultLocation
        : 'current',
    ),
  'workspace:create-fresh': async (_context, payload) =>
    createFreshWorkspace(
      typeof payload?.suggestedName === 'string' ? payload.suggestedName : '',
      { startWorkspaceWatcher: payload?.deferWatcher !== true },
    ),
  'workspace:start-watching-current': async () => startWatchingCurrentWorkspace(),
  'workspace:duplicate': async (_context, payload) =>
    duplicateWorkspace(
      typeof payload?.sourceWorkspaceRoot === 'string' ? payload.sourceWorkspaceRoot : '',
      typeof payload?.suggestedName === 'string' ? payload.suggestedName : '',
    ),
  'workspace:rename-current': async (_context, payload) =>
    renameCurrentManagedWorkspace(
      typeof payload?.suggestedName === 'string' ? payload.suggestedName : '',
    ),
  'workspace:rename': async (_context, payload) =>
    renameWorkspaceDisplayName(
      typeof payload?.workspaceRoot === 'string' ? payload.workspaceRoot : '',
      typeof payload?.displayName === 'string' ? payload.displayName : '',
    ),
  'workspace:delete': async (_context, payload) =>
    deleteManagedWorkspace(
      typeof payload?.workspaceRoot === 'string' ? payload.workspaceRoot : '',
    ),
  'workspace:read-file': async (_context, payload) => readWorkspaceFile(payload.relativePath),
  'workspace:read-file-if-present': async (_context, payload) =>
    readWorkspaceFileIfPresent(payload.relativePath),
  'workspace:read-file-context-preview': async (_context, payload) =>
    readWorkspaceFileContextPreview(payload.relativePath),
  'workspace:create-markdown-file': async (_context, payload) =>
    createWorkspaceMarkdownFile(
      typeof payload?.targetDirectory === 'string' ? payload.targetDirectory : '',
    ),
  'workspace:write-text-file': async (_context, payload) =>
    writeWorkspaceTextFile(
      typeof payload?.relativePath === 'string' ? payload.relativePath : '',
      typeof payload?.content === 'string' ? payload.content : '',
    ),
  'workspace:get-artifact-revisions': async (_context, payload) =>
    getWorkspaceArtifactRevisionState(
      typeof payload?.relativePath === 'string' ? payload.relativePath : '',
    ),
  'workspace:switch-artifact-revision': async (_context, payload) =>
    switchWorkspaceArtifactRevision(
      typeof payload?.relativePath === 'string' ? payload.relativePath : '',
      typeof payload?.direction === 'string' ? payload.direction : '',
    ),
  'workspace:delete-artifact-revisions-under-directory': async (_context, payload) =>
    deleteArtifactRevisionsUnderDirectory(
      typeof payload?.relativePath === 'string' ? payload.relativePath : '',
    ),
  'workspace:import-files': async (_context, payload) =>
    importFilesIntoWorkspace(
      typeof payload?.targetDirectory === 'string' ? payload.targetDirectory : '',
    ),
  'workspace:import-external-files': async (_context, payload) =>
    importExternalFilesIntoWorkspace(
      Array.isArray(payload?.paths) ? payload.paths : [],
      typeof payload?.targetDirectory === 'string' ? payload.targetDirectory : '',
    ),
  'workspace:delete-file': async (_context, payload) =>
    deleteWorkspaceFile(typeof payload?.relativePath === 'string' ? payload.relativePath : ''),
  'workspace:rename-file': async (_context, payload) =>
    renameWorkspaceFile(
      typeof payload?.relativePath === 'string' ? payload.relativePath : '',
      typeof payload?.nextName === 'string' ? payload.nextName : '',
    ),
  'workspace:show-item-in-folder': async (_context, payload) =>
    showWorkspacePathInFolder(
      typeof payload?.relativePath === 'string' ? payload.relativePath : '',
    ),
  'workspace:download-file': async (context, payload) =>
    downloadWorkspaceFile(
      typeof payload?.relativePath === 'string' ? payload.relativePath : '',
      BrowserWindow.fromWebContents(context.sender),
    ),
  'workspace:generate-file-actions': async (_context, payload) => {
    const filePath = typeof payload?.path === 'string' ? payload.path.trim() : ''

    if (!filePath) {
      throw new Error('File path is required.')
    }

    const input = {
      path: filePath,
      content: typeof payload.content === 'string' ? payload.content : undefined,
      mimeType: typeof payload.mimeType === 'string' ? payload.mimeType : undefined,
      isBinary: payload?.isBinary === true,
      size: typeof payload.size === 'number' ? payload.size : undefined,
      secondaryPath:
        typeof payload.secondaryPath === 'string' ? payload.secondaryPath : undefined,
      secondaryContent:
        typeof payload.secondaryContent === 'string' ? payload.secondaryContent : undefined,
      secondaryMimeType:
        typeof payload.secondaryMimeType === 'string'
          ? payload.secondaryMimeType
          : undefined,
      secondaryIsBinary: payload?.secondaryIsBinary === true,
      secondarySize:
        typeof payload.secondarySize === 'number' ? payload.secondarySize : undefined,
      lastAction: typeof payload.lastAction === 'string' ? payload.lastAction : undefined,
      selectionContext:
        typeof payload.selectionContext === 'string' ? payload.selectionContext : undefined,
    }

    if (DEBUG_FILE_ACTIONS) {
      console.log('[file-actions] request', {
        path: input.path,
        mimeType: input.mimeType ?? 'unknown',
        isBinary: input.isBinary,
        size: input.size,
        hasContent: Boolean(input.content),
        hasSelectionContext: Boolean(input.selectionContext),
        lastAction: input.lastAction ?? null,
      })
    }

    const result = await generateFileActionSuggestions(input)

    if (DEBUG_FILE_ACTIONS) {
      console.log('[file-actions] response', {
        path: input.path,
        source: result.source,
        labels: result.suggestions.map((suggestion) => suggestion.label),
      })
    }

    return result
  },
  'codex:start-run': async (context, payload) => {
    const prompt = typeof payload.prompt === 'string' ? payload.prompt.trim() : ''
    if (!prompt) {
      throw new Error('Prompt is required.')
    }

    return startCodexRun(
      context.sender,
      prompt,
      typeof payload.requestedRunId === 'string' ? payload.requestedRunId : undefined,
      typeof payload.sandboxMode === 'string' ? payload.sandboxMode : undefined,
      typeof payload.runMode === 'string' ? payload.runMode : undefined,
      typeof payload.laneId === 'string' ? payload.laneId : undefined,
      Array.isArray(payload.builtinGroupIds) ? payload.builtinGroupIds : undefined,
      typeof payload.hiddenContext === 'string' ? payload.hiddenContext : undefined,
      Array.isArray(payload.hiddenImages) ? payload.hiddenImages : undefined,
      typeof payload.outputDirectoryRelativePath === 'string'
        ? payload.outputDirectoryRelativePath
        : undefined,
      Array.isArray(payload.requestedSkillNames)
        ? payload.requestedSkillNames
        : undefined,
    )
  },
  'codex:stop-run': async (_context, payload) => stopCodexRun(payload.id, payload.options),
  'codex:reset-session': async () => {
    if (!settings.currentWorkspaceRoot) {
      return
    }

    await resetStoredSessionIdsForWorkspace(settings.currentWorkspaceRoot)
  },
  'codex:delete-thread-session': async (_context, payload) => {
    if (!settings.currentWorkspaceRoot) {
      return
    }

    await deleteStoredThreadSession(settings.currentWorkspaceRoot, payload.threadId)
  },
  'codex:list-instructions': async () => listUserInstructions(),
  'codex:list-skills': async () => listCodexSkillsForCurrentWorkspace(),
  'codex:create-instruction': async (_context, payload) => createUserInstruction(payload),
  'codex:update-instruction': async (_context, payload) => updateUserInstruction(payload),
  'codex:delete-instruction': async (_context, payload) =>
    deleteUserInstruction(payload?.skillName),
  'codex:list-mcp-servers': async () => listMcpServers(),
  'codex:list-mcp-server-statuses': async () => listMcpServerStatuses(),
  'codex:get-auth-status': async () => getCodexAuthStatus(),
  'codex:sign-out-chatgpt': async () => signOutChatGpt(async () => {
    chatGptCatalog = null
    if (settings.aiConnection.providerId === 'marble') await resetAiRuntime()
  }),
  'codex:start-chatgpt-login': async (_context, input) => startCodexChatGptLogin(input?.clientId),
  'codex:retry-chatgpt-login': async () => startCodexChatGptLogin(undefined, true),
  'codex:restart-app-server': async () => restartCodexAppServerForRefresh(),
  'codex:get-mcp-server': async (_context, payload) => getMcpServer(payload?.name),
  'codex:analyze-custom-mcp-url': async (_context, payload) =>
    analyzeAutomaticCustomMcp({
      url: payload?.url,
    }),
  'codex:add-mcp-server': async (_context, payload) => addMcpServer(payload),
  'codex:install-curated-app': async (_context, payload) => installCuratedApp(payload?.appId),
  'codex:remove-mcp-server': async (_context, payload) => removeMcpServer(payload?.name),
  'codex:login-mcp-server': async (_context, payload) => loginMcpServer(payload),
  'codex:cancel-mcp-server-login': async (_context, payload) =>
    cancelMcpServerLogin(payload),
  'codex:logout-mcp-server': async (_context, payload) => logoutMcpServer(payload?.name),
  'saved-tasks:list': async (_context, payload) =>
    listSavedTasks(
      typeof payload?.workspaceRoot === 'string' ? payload.workspaceRoot : null,
    ),
  'saved-tasks:get': async (_context, payload) =>
    getSavedTaskWithRuns(typeof payload?.taskId === 'string' ? payload.taskId : ''),
  'saved-tasks:create': async (_context, payload) => createSavedTask(payload),
  'saved-tasks:update': async (_context, payload) => updateSavedTask(payload),
  'saved-tasks:delete': async (_context, payload) =>
    deleteSavedTask(typeof payload?.taskId === 'string' ? payload.taskId : ''),
  'saved-tasks:run-now': async (context, payload) =>
    runSavedTaskNow(context.sender, payload),
}

const marbleInvokeRegistryByChannel = new Map(
  marbleInvokeContracts.map((contract) => {
    const handler = marbleInvokeHandlerMap[contract.channel]
    if (typeof handler !== 'function') {
      throw new Error(`Missing IPC handler for ${contract.channel}`)
    }

    return [contract.channel, { ...contract, handler }]
  }),
)

async function invokeMarbleContract(channel, payload, context) {
  const contract = marbleInvokeRegistryByChannel.get(channel)
  if (!contract) {
    throw new Error(`Unknown IPC contract: ${channel}`)
  }

  const candidateInput =
    typeof payload === 'undefined' && contract.renderer.args.length === 0 ? {} : payload
  const parsedInput = contract.inputSchema.parse(candidateInput)
  const result = await contract.handler(context, parsedInput)
  return contract.outputSchema.parse(result)
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

async function ensureAgentWindowReady(timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        await mainWindow.webContents.executeJavaScript('document.readyState', true)
        return mainWindow
      } catch {
        // Ignore while the renderer is still loading.
      }
    }

    await sleep(100)
  }

  throw new Error('Main window did not become ready in time.')
}

async function executeAgentRendererFunction(fn, ...args) {
  const window = await ensureAgentWindowReady()
  return window.webContents.executeJavaScript(`(${fn.toString()})(...${JSON.stringify(args)})`, true)
}

async function resolveAgentElementDescriptor({ elementId, selector, text }) {
  return executeAgentRendererFunction(
    ({ elementId: nextElementId, selector: nextSelector, text: nextText }) => {
      const isVisible = (element) => {
        if (!(element instanceof HTMLElement)) {
          return false
        }

        const style = window.getComputedStyle(element)
        const rect = element.getBoundingClientRect()
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          rect.width > 0 &&
          rect.height > 0
        )
      }

      const normalizeText = (value) => value.replace(/\s+/g, ' ').trim()
      const interactiveSelector = [
        'button',
        '[role="button"]',
        'a[href]',
        'input',
        'textarea',
        'select',
        '[contenteditable="true"]',
        '[tabindex]:not([tabindex="-1"])',
      ].join(', ')

      let element = null

      if (typeof nextElementId === 'string' && nextElementId) {
        element = document.querySelector(`[data-marble-agent-id="${nextElementId}"]`)
      }

      if (!element && typeof nextSelector === 'string' && nextSelector) {
        element = document.querySelector(nextSelector)
      }

      if (!element && typeof nextText === 'string' && nextText.trim()) {
        const normalizedQuery = normalizeText(nextText).toLowerCase()
        const candidates = Array.from(document.querySelectorAll(interactiveSelector))
        element =
          candidates.find((candidate) => {
            if (!isVisible(candidate)) {
              return false
            }

            const textBits = [
              candidate.textContent ?? '',
              candidate.getAttribute('aria-label') ?? '',
              candidate.getAttribute('title') ?? '',
              candidate.getAttribute('placeholder') ?? '',
              candidate.getAttribute('value') ?? '',
            ]
            const haystack = normalizeText(textBits.join(' ')).toLowerCase()
            return haystack.includes(normalizedQuery)
          }) ?? null
      }

      if (!(element instanceof HTMLElement) || !isVisible(element)) {
        throw new Error('Could not resolve a visible element for the requested target.')
      }

      element.scrollIntoView({
        block: 'center',
        inline: 'center',
        behavior: 'instant',
      })

      const rect = element.getBoundingClientRect()
      element.focus()

      return {
        elementId: element.getAttribute('data-marble-agent-id'),
        tagName: element.tagName.toLowerCase(),
        text: normalizeText(element.innerText || element.textContent || ''),
        rect: {
          x: Math.round(rect.left + rect.width / 2),
          y: Math.round(rect.top + rect.height / 2),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        },
      }
    },
    { elementId, selector, text },
  )
}

async function collectAgentUiSnapshot({ maxTextLength = 4_000 } = {}) {
  return executeAgentRendererFunction(({ maxTextLength: nextMaxTextLength }) => {
    const normalizeText = (value) => value.replace(/\s+/g, ' ').trim()
    const isVisible = (element) => {
      if (!(element instanceof HTMLElement)) {
        return false
      }

      const style = window.getComputedStyle(element)
      const rect = element.getBoundingClientRect()
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        rect.width > 0 &&
        rect.height > 0
      )
    }

    const interactiveSelector = [
      'button',
      '[role="button"]',
      'a[href]',
      'input',
      'textarea',
      'select',
      '[contenteditable="true"]',
      '[tabindex]:not([tabindex="-1"])',
    ].join(', ')

    window.__marbleAgentElementCounter = window.__marbleAgentElementCounter || 0

    const elements = Array.from(document.querySelectorAll(interactiveSelector))
      .filter((element) => isVisible(element))
      .map((element) => {
        let elementId = element.getAttribute('data-marble-agent-id')
        if (!elementId) {
          window.__marbleAgentElementCounter += 1
          elementId = `agent-${window.__marbleAgentElementCounter}`
          element.setAttribute('data-marble-agent-id', elementId)
        }

        const rect = element.getBoundingClientRect()
        return {
          elementId,
          tagName: element.tagName.toLowerCase(),
          role: element.getAttribute('role'),
          type: element.getAttribute('type'),
          text: normalizeText(element.innerText || element.textContent || ''),
          ariaLabel: element.getAttribute('aria-label'),
          title: element.getAttribute('title'),
          placeholder: element.getAttribute('placeholder'),
          disabled:
            element.hasAttribute('disabled') ||
            element.getAttribute('aria-disabled') === 'true',
          rect: {
            x: Math.round(rect.left),
            y: Math.round(rect.top),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
        }
      })

    return {
      title: document.title,
      url: window.location.href,
      text: normalizeText(document.body?.innerText || '').slice(0, nextMaxTextLength),
      elements,
    }
  }, { maxTextLength })
}

async function clickAgentElement(params = {}) {
  const target = await resolveAgentElementDescriptor(params)
  const window = await ensureAgentWindowReady()
  window.focus()

  window.webContents.sendInputEvent({
    type: 'mouseMove',
    x: target.rect.x,
    y: target.rect.y,
  })
  window.webContents.sendInputEvent({
    type: 'mouseDown',
    x: target.rect.x,
    y: target.rect.y,
    button: 'left',
    clickCount: 1,
  })
  window.webContents.sendInputEvent({
    type: 'mouseUp',
    x: target.rect.x,
    y: target.rect.y,
    button: 'left',
    clickCount: 1,
  })

  return target
}

async function typeIntoAgentElement(params = {}) {
  if (typeof params.text !== 'string') {
    throw new Error('ui.type requires a text string.')
  }

  const target = await resolveAgentElementDescriptor(params)

  await executeAgentRendererFunction(
    ({ elementId, replace }) => {
      const element = document.querySelector(`[data-marble-agent-id="${elementId}"]`)
      if (!(element instanceof HTMLElement)) {
        throw new Error('Target element no longer exists.')
      }

      element.focus()

      if (!replace) {
        return
      }

      if (
        element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement
      ) {
        element.value = ''
        element.dispatchEvent(new Event('input', { bubbles: true }))
        return
      }

      if (element.isContentEditable) {
        element.textContent = ''
        element.dispatchEvent(new Event('input', { bubbles: true }))
      }
    },
    { elementId: target.elementId, replace: params.replace === true },
  )

  const window = await ensureAgentWindowReady()
  window.focus()
  window.webContents.insertText(params.text)
  return {
    ...target,
    typedText: params.text,
  }
}

function normalizeAgentKeyCode(rawKey) {
  const normalized = typeof rawKey === 'string' ? rawKey.trim() : ''
  if (!normalized) {
    throw new Error('ui.press requires a key.')
  }

  const aliases = {
    arrowdown: 'Down',
    arrowleft: 'Left',
    arrowright: 'Right',
    arrowup: 'Up',
    backspace: 'Backspace',
    delete: 'Delete',
    enter: 'Enter',
    escape: 'Escape',
    esc: 'Escape',
    home: 'Home',
    end: 'End',
    pagedown: 'PageDown',
    pageup: 'PageUp',
    return: 'Enter',
    space: 'Space',
    tab: 'Tab',
  }

  const alias = aliases[normalized.toLowerCase()]
  if (alias) {
    return alias
  }

  return normalized.length === 1 ? normalized : normalized
}

async function pressAgentKey(params = {}) {
  const keyCode = normalizeAgentKeyCode(params.key)
  const modifiers = Array.isArray(params.modifiers)
    ? params.modifiers.filter((value) => typeof value === 'string')
    : []
  const window = await ensureAgentWindowReady()
  window.focus()

  if (keyCode.length === 1 && modifiers.length === 0) {
    window.webContents.insertText(keyCode)
    return { key: keyCode, modifiers }
  }

  // Space is normalized to the 'Space' alias, but a bare keyDown/keyUp pair
  // does not insert a character, so plain space presses insert text instead.
  if (keyCode === 'Space' && modifiers.length === 0) {
    window.webContents.insertText(' ')
    return { key: keyCode, modifiers }
  }

  window.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
  window.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
  return { key: keyCode, modifiers }
}

async function waitForAgentText(params = {}) {
  const text = typeof params.text === 'string' ? params.text.trim() : ''
  if (!text) {
    throw new Error('ui.waitForText requires text.')
  }

  const timeoutMs =
    typeof params.timeoutMs === 'number' && Number.isFinite(params.timeoutMs)
      ? Math.max(100, params.timeoutMs)
      : 5_000
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    const match = await executeAgentRendererFunction((value) => {
      const bodyText = document.body?.innerText || ''
      return bodyText.includes(value)
    }, text)

    if (match) {
      return { found: true, text }
    }

    await sleep(100)
  }

  throw new Error(`Timed out waiting for text: ${text}`)
}

async function captureAgentScreenshot(params = {}) {
  const window = await ensureAgentWindowReady()
  const image = await window.webContents.capturePage()
  const outputPath =
    typeof params.path === 'string' && params.path.trim()
      ? path.resolve(params.path)
      : path.join(os.tmpdir(), `marbleos-agent-screenshot-${Date.now()}.png`)
  await fsp.writeFile(outputPath, image.toPNG())
  return { path: outputPath }
}

async function runAgentWorkflowPrompt(params = {}) {
  const prompt = typeof params.prompt === 'string' ? params.prompt.trim() : ''
  if (!prompt) {
    throw new Error('app.runWorkflowPrompt requires prompt.')
  }

  return executeAgentRendererFunction((input) => {
    if (!window.__marbleAgent?.runWorkflowPrompt) {
      throw new Error('MarbleOS renderer task agent hook is unavailable.')
    }

    return window.__marbleAgent.runWorkflowPrompt(input)
  }, {
    prompt,
    label: typeof params.label === 'string' ? params.label : null,
    appId: typeof params.appId === 'string' ? params.appId : null,
    sandboxMode: typeof params.sandboxMode === 'string' ? params.sandboxMode : null,
  })
}

async function getAgentWorkflowRun(params = {}) {
  const runId = typeof params.runId === 'string' ? params.runId.trim() : ''
  if (!runId) {
    throw new Error('app.getWorkflowRun requires runId.')
  }

  return executeAgentRendererFunction((input) => {
    if (!window.__marbleAgent?.getWorkflowRun) {
      throw new Error('MarbleOS renderer task agent hook is unavailable.')
    }

    return window.__marbleAgent.getWorkflowRun(input.runId)
  }, { runId })
}

async function getAgentAppState() {
  const window = await ensureAgentWindowReady()
  const bounds = window.getBounds()
  return {
    title: window.getTitle(),
    isVisible: window.isVisible(),
    isFocused: window.isFocused(),
    bounds,
    url: window.webContents.getURL(),
  }
}

function setAgentOpenDialogResponse(params = {}) {
  agentOpenDialogResponse = {
    canceled: params.canceled === true,
    filePaths: Array.isArray(params.filePaths)
      ? params.filePaths.filter((value) => typeof value === 'string' && value.trim())
      : [],
  }

  return {
    ...agentOpenDialogResponse,
  }
}

function writeAgentSocketMessage(socket, payload) {
  socket.write(`${JSON.stringify(payload)}\n`)
}

async function handleAgentSocketMessage(socket, message) {
  const id = message && Object.prototype.hasOwnProperty.call(message, 'id') ? message.id : null

  if (!message || message.token !== AGENT_TOKEN) {
    writeAgentSocketMessage(socket, {
      id,
      error: { message: 'Invalid agent token.' },
      result: null,
    })
    return
  }

  try {
    let result

    switch (message.method) {
      case 'ping':
        result = { ok: true, pid: process.pid }
        break
      case 'control.invoke':
        result = await invokeMarbleContract(message.params?.channel, message.params?.input, {
          sender: (await ensureAgentWindowReady()).webContents,
        })
        break
      case 'app.runWorkflowPrompt':
        result = await runAgentWorkflowPrompt(message.params)
        break
      case 'app.getWorkflowRun':
        result = await getAgentWorkflowRun(message.params)
        break
      case 'app.getState':
        result = await getAgentAppState()
        break
      case 'dialog.setOpenDialogResponse':
        result = setAgentOpenDialogResponse(message.params)
        break
      case 'ui.snapshot':
        result = await collectAgentUiSnapshot(message.params)
        break
      case 'ui.click':
        result = await clickAgentElement(message.params)
        break
      case 'ui.type':
        result = await typeIntoAgentElement(message.params)
        break
      case 'ui.press':
        result = await pressAgentKey(message.params)
        break
      case 'ui.waitForText':
        result = await waitForAgentText(message.params)
        break
      case 'ui.screenshot':
        result = await captureAgentScreenshot(message.params)
        break
      default:
        throw new Error(`Unknown agent method: ${message.method}`)
    }

    writeAgentSocketMessage(socket, { id, error: null, result: result ?? null })
  } catch (error) {
    writeAgentSocketMessage(socket, {
      id,
      error: { message: error instanceof Error ? error.message : String(error) },
      result: null,
    })
  }
}

async function startAgentServer() {
  if (!AGENT_MODE || agentServer) {
    return
  }

  // An external launcher already knows the token it supplied. In particular,
  // test launches must not replace the token of a separate running instance.
  if (!getCommandLineArg('agent-token')) {
    await fsp.mkdir(path.dirname(AGENT_TOKEN_FILE_PATH), { recursive: true })
    await fsp.writeFile(AGENT_TOKEN_FILE_PATH, `${AGENT_TOKEN}\n`, { mode: 0o600 })
  }

  if (process.platform !== 'win32') {
    await fsp.rm(AGENT_SOCKET_PATH, { force: true }).catch(() => {})
  }

  agentServer = net.createServer((socket) => {
    let buffer = ''

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8')

      while (true) {
        const lineBreakIndex = buffer.indexOf('\n')
        if (lineBreakIndex === -1) {
          break
        }

        const line = buffer.slice(0, lineBreakIndex).trim()
        buffer = buffer.slice(lineBreakIndex + 1)

        if (!line) {
          continue
        }

        let message
        try {
          message = JSON.parse(line)
        } catch {
          writeAgentSocketMessage(socket, {
            id: null,
            error: { message: 'Invalid JSON payload.' },
            result: null,
          })
          continue
        }

        void handleAgentSocketMessage(socket, message)
      }
    })
  })

  await new Promise((resolve, reject) => {
    agentServer.once('error', reject)
    agentServer.listen(AGENT_SOCKET_PATH, () => {
      agentServer.off('error', reject)
      resolve()
    })
  })
}

async function stopAgentServer() {
  if (!agentServer) {
    return
  }

  await new Promise((resolve) => {
    agentServer.close(() => resolve())
  })
  agentServer = null

  if (process.platform !== 'win32') {
    await fsp.rm(AGENT_SOCKET_PATH, { force: true }).catch(() => {})
  }
}

for (const [channel] of marbleInvokeRegistryByChannel) {
  ipcMain.handle(channel, async (event, payload) => {
    try {
      return await invokeMarbleContract(channel, payload, { sender: event.sender })
    } catch (error) {
      logIpcHandlerError(channel, error)
      throw error
    }
  })
}

app.whenReady().then(async () => {
  registerWorkspaceAssetProtocol()

  for (;;) {
    try {
      await initializeProviderCredentials({ safeStorage, userDataPath: app.getPath('userData') })
      break
    } catch {
      const { response } = await dialog.showMessageBox({
        type: 'error',
        message: 'Marble could not open your saved credentials.',
        detail: 'Check that you are using the original system account and that Marble has access to its keychain. If this persists, the credentials file may be unreadable. Your saved credentials have been left in place.',
        buttons: ['Retry', 'Quit'],
        defaultId: 0,
        cancelId: 1,
      })
      // No workspace state has loaded yet. Do not save it during shutdown.
      if (response !== 0) return app.exit(1)
    }
  }
  configureComposio(app.getPath('userData'))
  await loadSettings()
  if (settings.aiConnection.providerId === 'marble' && isChatGptConnected()) {
    startupChatGptModels = refreshChatGptModels()
  }
  configureHelperProvider(() => {
    const connection = getAiConnectionSummary()
    return {
      providerId: connection.providerId,
      model: resolveCodexAppServerModel(connection),
    }
  })
  marbleApiGateway = await startMarbleApiGateway({
    handleComposioMcp,
    handleToolRequest: (path, body, signal, contentType) =>
      handleToolRequest(path, body, signal, contentType, settings.connectedApifyActors),
  })
  process.env[MARBLE_LOCAL_GATEWAY_BASE_URL_ENV_VAR] = marbleApiGateway.baseUrl
  await seedDefaultCuratedApps()
  await removeCodexPluginConfigSections()
  suppressStartupWorkspaceRestore =
    APP_LAUNCH_MODE === 'packaged' &&
    settings.lastLaunchMode !== 'packaged' &&
    typeof settings.currentWorkspaceRoot === 'string' &&
    settings.currentWorkspaceRoot.length > 0

  if (settings.lastLaunchMode !== APP_LAUNCH_MODE) {
    settings.lastLaunchMode = APP_LAUNCH_MODE
    await saveSettings()
  }
  if (!settings.currentWorkspaceRoot && settings.workspaceHistory.length === 0) {
    await createFreshWorkspace('My Workspace', { startWorkspaceWatcher: false })
  }
  await startPdfRendererBridgeServer()
  await syncMarbleOwnedMcpConfigViaAppServer()
  await syncManagedPlaywrightMcpServersViaAppServer()
  await loadSavedTasksState()
  await startAgentServer()
  createWindow()
  void runManagedComposioStartupSync()
  warmCodexSkillsForCurrentWorkspace('app:startup')

  // Set up application menu so native edit shortcuts (Cmd+A, Cmd+C, etc.) work in text inputs.
  const menuTemplate = [
    ...(process.platform === 'darwin'
      ? [{ role: 'appMenu' }]
      : []),
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
      ],
    },
    { role: 'windowMenu' },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate))

  if (getEffectiveWorkspaceRoot()) {
    restartWorkspaceWatcher()
  }

  startAppUpdateChecks()

  app.on('activate', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      focusMainWindow()
    } else if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  app.quit()
})

app.on('before-quit', (event) => {
  if (
    !managedPlaywrightMcpShutdownComplete &&
    managedPlaywrightMcpManager?.hasRunningServers()
  ) {
    event.preventDefault()
    if (!managedPlaywrightMcpShutdownPromise) {
      managedPlaywrightMcpShutdownPromise = managedPlaywrightMcpManager
        .stopAll()
        .catch((error) => {
          console.error('[playwright-mcp] managed shutdown failed.', {
            message: error instanceof Error ? error.message : String(error),
          })
        })
        .finally(() => {
          managedPlaywrightMcpShutdownComplete = true
          app.quit()
        })
    }
    return
  }
  managedPlaywrightMcpShutdownComplete = true
  if (appUpdateCheckTimer) {
    clearInterval(appUpdateCheckTimer)
    appUpdateCheckTimer = null
  }

  if (marbleApiGateway) {
    void marbleApiGateway.close()
    marbleApiGateway = null
  }

  if (workspaceWatcher) {
    workspaceWatcher.close().catch(() => {})
  }

  if (talkModeStateStore) {
    talkModeStateStore.close()
    talkModeStateStore = null
  }

  saveSavedTasksState().catch(() => {})

  for (const runContext of isolatedCodexRuns.values()) {
    if (runContext.child && !runContext.child.killed) {
      runContext.child.kill('SIGTERM')
    }
  }
  isolatedCodexRuns.clear()

  endChatGptInferenceSession()
  teardownCodexAppServer()
  teardownCodexClaudeProxy()
  destroyHtmlCssPageRenderer()
  void stopCodexNetworkProxy()
  void stopPdfRendererBridgeServer()
  void stopAgentServer()
})
