import { chooseCompletedAssistantMessageText } from '../../shared/result-output.js'
import { readApifyResultSummary } from '../../shared/apify-result-summary.js'
import {
  appendReasoningSummaryDelta,
  readReasoningSummary,
} from './reasoning-summary'
import { SHARED_CURATED_APIFY_SERVER_NAME } from './curated-apify-apps'
import { formatUserFacingErrorMessage } from './user-facing-errors'

export type ProcessedItem =
  | {
      kind: 'session-started'
      mode: 'new' | 'resume'
      command: string
      projectPath: string
    }
  | {
      kind: 'assistant-message'
      callId: string
      message: string
      running: boolean
      phase?: string
      highlightResultOutput?: boolean
    }
  | {
      kind: 'reasoning-summary'
      callId: string
      summary: string[]
      running: boolean
    }
  | {
      kind: 'command'
      callId: string
      command: string
      cwd: string
      output: string | null
      exitCode: number | null
      running: boolean
    }
  | {
      kind: 'mcp-tool-call'
      callId: string
      server: string
      tool: string
      arguments: unknown
      result: unknown
      resultSummary?: string | null
      error: unknown
      failed: boolean
      running: boolean
    }
  | {
      kind: 'view-image-call'
      callId: string
      path: string
      running: boolean
    }
  | {
      kind: 'web-search-call'
      callId: string
      actionType: string | null
      query: string | null
      queries: string[]
      url: string | null
      urls: string[]
      pattern: string | null
      success: boolean | null
      error: string | null
      running: boolean
    }
  | {
      kind: 'collab-tool-call'
      callId: string
      tool: string
      senderThreadId: string | null
      receiverThreadIds: string[]
      prompt: string | null
      model: string | null
      reasoningEffort: string | null
      status: string | null
      agentsStates: Array<{
        threadId: string
        status: string
        message: string | null
      }>
      running: boolean
    }
  | {
      kind: 'file-operation'
      callId: string
      success: boolean | null
      changes: unknown
    }
  | {
      kind: 'workspace-diff'
      diff: string
    }
  | {
      kind: 'artifact'
      label: string
      relativePath: string
    }
  | {
      kind: 'session-complete'
      exitCode: number
      success: boolean
    }
  | {
      kind: 'session-error'
      message: string
    }

type AssistantMessageItem = Extract<ProcessedItem, { kind: 'assistant-message' }>
type ReasoningSummaryItem = Extract<ProcessedItem, { kind: 'reasoning-summary' }>
type CommandItem = Extract<ProcessedItem, { kind: 'command' }>
type McpToolCallItem = Extract<ProcessedItem, { kind: 'mcp-tool-call' }>
type ViewImageItem = Extract<ProcessedItem, { kind: 'view-image-call' }>
type WebSearchItem = Extract<ProcessedItem, { kind: 'web-search-call' }>
type CollabToolCallItem = Extract<ProcessedItem, { kind: 'collab-tool-call' }>
type FileOperationItem = Extract<ProcessedItem, { kind: 'file-operation' }>
type CallItem =
  | AssistantMessageItem
  | ReasoningSummaryItem
  | CommandItem
  | McpToolCallItem
  | ViewImageItem
  | WebSearchItem
  | CollabToolCallItem
  | FileOperationItem

type TranscriptCacheEntry = {
  events: AgentStreamEvent[]
  items: ProcessedItem[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readStringValue(value: unknown) {
  return typeof value === 'string' ? value : null
}

function readStringArray(value: unknown) {
  return Array.isArray(value)
    ? value
        .filter((entry): entry is string => typeof entry === 'string')
        .map((entry) => entry.trim())
        .filter(Boolean)
    : []
}

function readOpenedWebSearchResultUrls(value: unknown) {
  if (!Array.isArray(value)) {
    return []
  }

  const urls: string[] = []
  for (const entry of value) {
    if (!isRecord(entry)) {
      continue
    }

    const refId = readStringValue(entry.ref_id)
    const url = readStringValue(entry.url)
    if (
      refId &&
      /^turn\d+view\d+$/.test(refId) &&
      url &&
      !urls.includes(url)
    ) {
      urls.push(url)
    }
  }

  return urls
}

function readWebSearchAction(value: unknown, results?: unknown) {
  const action = isRecord(value) ? value : {}
  const actionType = readStringValue(action.type)
  const openedResultUrls =
    actionType === 'other' ? readOpenedWebSearchResultUrls(results) : []
  const actionUrl = readStringValue(action.url)
  const inferredOpenedResultUrl =
    openedResultUrls.length === 1 ? openedResultUrls[0] : null
  const openedResultBatchUrls =
    !actionUrl && openedResultUrls.length > 1 ? openedResultUrls : []

  return {
    actionType: openedResultUrls.length > 0 ? 'open_page' : actionType,
    query: readStringValue(action.query),
    queries: readStringArray(action.queries),
    url: actionUrl || inferredOpenedResultUrl,
    urls: openedResultBatchUrls,
    pattern: readStringValue(action.pattern),
  }
}

function readWebSearchOutcome(item: Record<string, unknown>, completed: boolean) {
  const status = readStringValue(item.status)
  const errorMessage = extractCodexErrorMessage(item.error)

  if (status === 'failed' || errorMessage) {
    return {
      success: false,
      error: errorMessage
        ? formatUserFacingErrorMessage(errorMessage)
        : 'Web search failed.',
    }
  }

  if (completed || status === 'completed') {
    return { success: true, error: null }
  }

  return { success: null, error: null }
}

function readAgentStates(value: unknown) {
  if (!isRecord(value)) {
    return []
  }

  return Object.entries(value)
    .filter(([threadId]) => threadId.trim())
    .map(([threadId, state]) => {
      const data = isRecord(state) ? state : {}
      return {
        threadId,
        status: typeof data.status === 'string' ? data.status : 'unknown',
        message: typeof data.message === 'string' ? data.message : null,
      }
    })
}

function formatCommandValue(command: unknown) {
  if (typeof command === 'string') {
    return command
  }

  if (!Array.isArray(command)) {
    return ''
  }

  const parts = command.filter((value): value is string => typeof value === 'string')
  if (parts.length >= 3 && parts[0] === 'bash' && parts[1] === '-lc') {
    return parts[2]
  }

  return parts.join(' ')
}

function extractCodexErrorMessage(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) {
      return null
    }

    try {
      return extractCodexErrorMessage(JSON.parse(trimmed)) || trimmed
    } catch {
      return trimmed
    }
  }

  if (!isRecord(value)) {
    return null
  }

  return (
    extractCodexErrorMessage(value.error) ||
    extractCodexErrorMessage(value.message) ||
    extractCodexErrorMessage(value.reason) ||
    extractCodexErrorMessage(value.details)
  )
}

function extractCodexParsedFailureMessage(parsed: Record<string, unknown>) {
  const parsedType = typeof parsed.type === 'string' ? parsed.type : ''
  if (parsedType !== 'error' && parsedType !== 'turn.failed') {
    return null
  }

  return extractCodexErrorMessage(parsed)
}

function pushSessionError(items: ProcessedItem[], message: string) {
  const trimmed = formatUserFacingErrorMessage(message)
  if (!trimmed) {
    return
  }

  const previousItem = items.at(-1)
  if (previousItem?.kind === 'session-error' && previousItem.message === trimmed) {
    return
  }

  items.push({ kind: 'session-error', message: trimmed })
}

function findCallItem<TKind extends CallItem['kind']>(
  items: ProcessedItem[],
  kind: TKind,
  callId: string,
) {
  const index = items.findIndex(
    (item) => item.kind === kind && 'callId' in item && item.callId === callId,
  )
  const item = index < 0 ? null : items[index]
  return {
    index,
    item: item?.kind === kind
      ? item as Extract<CallItem, { kind: TKind }>
      : null,
  }
}

function replaceOrAppendCallItem(items: ProcessedItem[], item: CallItem) {
  const existing = findCallItem(items, item.kind, item.callId)
  if (existing.index < 0) {
    items.push(item)
    return
  }

  items[existing.index] = item
}

function upsertAssistantMessage(
  items: ProcessedItem[],
  update: Omit<AssistantMessageItem, 'kind'>,
) {
  const existing = findCallItem(items, 'assistant-message', update.callId).item
  replaceOrAppendCallItem(items, {
    kind: 'assistant-message',
    ...existing,
    ...update,
    phase: update.phase ?? existing?.phase,
  })
}

function upsertReasoningSummary(
  items: ProcessedItem[],
  update: Omit<ReasoningSummaryItem, 'kind'>,
) {
  replaceOrAppendCallItem(items, {
    kind: 'reasoning-summary',
    ...update,
  })
}

function upsertCommand(items: ProcessedItem[], update: Omit<CommandItem, 'kind'>) {
  const existing = findCallItem(items, 'command', update.callId).item
  replaceOrAppendCallItem(items, {
    kind: 'command',
    callId: update.callId,
    command: update.command || existing?.command || '',
    cwd: update.cwd || existing?.cwd || '',
    output: update.output ?? existing?.output ?? null,
    exitCode: update.exitCode,
    running: update.running,
  })
}

function upsertMcpToolCall(items: ProcessedItem[], update: Omit<McpToolCallItem, 'kind'>) {
  const existing = findCallItem(items, 'mcp-tool-call', update.callId).item
  const server = update.server || existing?.server || ''
  const result = update.result ?? existing?.result
  replaceOrAppendCallItem(items, {
    kind: 'mcp-tool-call',
    callId: update.callId,
    server,
    tool: update.tool || existing?.tool || '',
    arguments: update.arguments ?? existing?.arguments,
    result,
    resultSummary:
      (server === SHARED_CURATED_APIFY_SERVER_NAME
        ? readApifyResultSummary(result)
        : null) ??
      update.resultSummary ??
      existing?.resultSummary ??
      null,
    error: update.error ?? existing?.error,
    failed: update.failed,
    running: update.running,
  })
}

function isFailedMcpToolCall(item: Record<string, unknown>) {
  return item.status === 'failed' || (item.error != null && item.error !== '')
}

function upsertViewImage(items: ProcessedItem[], update: Omit<ViewImageItem, 'kind'>) {
  const existing = findCallItem(items, 'view-image-call', update.callId).item
  replaceOrAppendCallItem(items, {
    kind: 'view-image-call',
    callId: update.callId,
    path: update.path || existing?.path || '',
    running: update.running,
  })
}

function upsertWebSearchCall(
  items: ProcessedItem[],
  update: Omit<WebSearchItem, 'kind'>,
) {
  const existing = findCallItem(items, 'web-search-call', update.callId).item
  replaceOrAppendCallItem(items, {
    kind: 'web-search-call',
    callId: update.callId,
    actionType: update.actionType ?? existing?.actionType ?? null,
    query: update.query ?? existing?.query ?? null,
    queries: update.queries.length > 0 ? update.queries : existing?.queries ?? [],
    url: update.url ?? existing?.url ?? null,
    urls: update.urls.length > 0 ? update.urls : existing?.urls ?? [],
    pattern: update.pattern ?? existing?.pattern ?? null,
    success: update.success ?? existing?.success ?? null,
    error: update.error ?? existing?.error ?? null,
    running: update.running,
  })
}

function upsertCollabToolCall(
  items: ProcessedItem[],
  update: Omit<CollabToolCallItem, 'kind'>,
) {
  const existing = findCallItem(items, 'collab-tool-call', update.callId).item
  replaceOrAppendCallItem(items, {
    kind: 'collab-tool-call',
    callId: update.callId,
    tool: update.tool || existing?.tool || '',
    senderThreadId: update.senderThreadId ?? existing?.senderThreadId ?? null,
    receiverThreadIds:
      update.receiverThreadIds.length > 0
        ? update.receiverThreadIds
        : existing?.receiverThreadIds ?? [],
    prompt: update.prompt ?? existing?.prompt ?? null,
    model: update.model ?? existing?.model ?? null,
    reasoningEffort: update.reasoningEffort ?? existing?.reasoningEffort ?? null,
    status: update.status ?? existing?.status ?? null,
    agentsStates:
      update.agentsStates.length > 0
        ? update.agentsStates
        : existing?.agentsStates ?? [],
    running: update.running,
  })
}

function upsertFileOperation(
  items: ProcessedItem[],
  update: Omit<FileOperationItem, 'kind'>,
) {
  const existing = findCallItem(items, 'file-operation', update.callId).item
  replaceOrAppendCallItem(items, {
    kind: 'file-operation',
    callId: update.callId,
    changes: update.changes ?? existing?.changes,
    success: update.success,
  })
}

function stopOpenItems(items: ProcessedItem[], message: string | null) {
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]
    if (!('running' in item) || !item.running) {
      if (item.kind === 'file-operation' && item.success === null) {
        items[index] = { ...item, success: false }
      }
      continue
    }

    switch (item.kind) {
      case 'assistant-message':
      case 'reasoning-summary':
      case 'view-image-call':
        items[index] = { ...item, running: false }
        break
      case 'web-search-call':
        items[index] = {
          ...item,
          success: false,
          error: message ?? 'Web search stopped before completion.',
          running: false,
        }
        break
      case 'command':
        items[index] = {
          ...item,
          output: item.output ?? message,
          running: false,
        }
        break
      case 'mcp-tool-call':
        items[index] = {
          ...item,
          error: item.error ?? message ?? 'Tool call stopped before completion.',
          failed: true,
          running: false,
        }
        break
      case 'collab-tool-call':
        items[index] = {
          ...item,
          status: item.status ?? (message ? 'failed' : 'completed'),
          running: false,
        }
        break
    }
  }
}

function applyLegacyItemEvent(
  items: ProcessedItem[],
  parsedType: string,
  item: Record<string, unknown>,
) {
  const itemType = typeof item.type === 'string' ? item.type : null
  const itemId = typeof item.id === 'string' ? item.id : crypto.randomUUID()

  if (parsedType === 'item.completed' && itemType === 'agent_message') {
    const existing = findCallItem(items, 'assistant-message', itemId).item
    const completedMessage = typeof item.text === 'string' ? item.text : ''
    upsertAssistantMessage(items, {
      callId: itemId,
      message: chooseCompletedAssistantMessageText(
        existing?.message ?? '',
        completedMessage,
      ),
      running: false,
    })
    return true
  }

  const isItemStateEvent =
    parsedType === 'item.started' ||
    parsedType === 'item.updated' ||
    parsedType === 'item.completed'
  if (!isItemStateEvent) {
    return false
  }

  if (itemType === 'command_execution') {
    upsertCommand(items, {
      callId: itemId,
      command: typeof item.command === 'string' ? item.command : '',
      cwd: '',
      output: typeof item.aggregated_output === 'string' ? item.aggregated_output : null,
      exitCode: typeof item.exit_code === 'number' ? item.exit_code : null,
      running: parsedType !== 'item.completed',
    })
    return true
  }

  if (itemType === 'collab_tool_call') {
    const status = readStringValue(item.status)
    upsertCollabToolCall(items, {
      callId: itemId,
      tool: typeof item.tool === 'string' ? item.tool : '',
      senderThreadId: readStringValue(item.sender_thread_id),
      receiverThreadIds: readStringArray(item.receiver_thread_ids),
      prompt: readStringValue(item.prompt),
      model: readStringValue(item.model),
      reasoningEffort: readStringValue(item.reasoning_effort),
      status,
      agentsStates: readAgentStates(item.agents_states),
      running:
        parsedType !== 'item.completed' && status !== 'completed' && status !== 'failed',
    })
    return true
  }

  if (itemType === 'mcp_tool_call') {
    upsertMcpToolCall(items, {
      callId: itemId,
      server: typeof item.server === 'string' ? item.server : '',
      tool: typeof item.tool === 'string' ? item.tool : '',
      arguments: item.arguments,
      result: item.result,
      error: item.error,
      failed: isFailedMcpToolCall(item),
      running: parsedType !== 'item.completed',
    })
    return true
  }

  if (itemType === 'image_view' || itemType === 'imageView') {
    upsertViewImage(items, {
      callId: itemId,
      path: typeof item.path === 'string' ? item.path : '',
      running: parsedType !== 'item.completed',
    })
    return true
  }

  if (itemType === 'web_search_call' || itemType === 'web_search') {
    const action = readWebSearchAction(item.action, item.results)
    const running =
      parsedType !== 'item.completed' &&
      item.status !== 'completed' &&
      item.status !== 'failed'
    upsertWebSearchCall(items, {
      callId: itemId,
      actionType: action.actionType,
      query: readStringValue(item.query) || action.query,
      queries: action.queries,
      url: action.url,
      urls: action.urls,
      pattern: action.pattern,
      ...readWebSearchOutcome(item, !running),
      running,
    })
    return true
  }

  if (parsedType === 'item.completed' && itemType === 'file_change') {
    upsertFileOperation(items, {
      callId: itemId,
      changes: item.changes,
      success: item.status === 'completed' ? true : null,
    })
    return true
  }

  return false
}

function applyLegacyMessage(items: ProcessedItem[], message: Record<string, unknown>) {
  const messageType = typeof message.type === 'string' ? message.type : null
  switch (messageType) {
    case 'agent_message':
      upsertAssistantMessage(items, {
        callId: crypto.randomUUID(),
        message: typeof message.message === 'string' ? message.message : '',
        running: false,
      })
      break
    case 'exec_command_begin':
      upsertCommand(items, {
        callId:
          typeof message.call_id === 'string' ? message.call_id : crypto.randomUUID(),
        command: formatCommandValue(message.command),
        cwd: typeof message.cwd === 'string' ? message.cwd : '',
        output: null,
        exitCode: null,
        running: true,
      })
      break
    case 'exec_command_end': {
      const callId = typeof message.call_id === 'string' ? message.call_id : null
      if (!callId) {
        break
      }
      const existing = findCallItem(items, 'command', callId).item
      upsertCommand(items, {
        callId,
        command: existing?.command ?? '',
        cwd: existing?.cwd ?? '',
        output:
          typeof message.formatted_output === 'string'
            ? message.formatted_output
            : typeof message.stdout === 'string'
              ? message.stdout
              : null,
        exitCode: typeof message.exit_code === 'number' ? message.exit_code : null,
        running: false,
      })
      break
    }
    case 'patch_apply_begin':
      upsertFileOperation(items, {
        callId:
          typeof message.call_id === 'string' ? message.call_id : crypto.randomUUID(),
        changes: message.changes,
        success: null,
      })
      break
    case 'patch_apply_end': {
      const callId = typeof message.call_id === 'string' ? message.call_id : null
      if (!callId) {
        break
      }
      const existing = findCallItem(items, 'file-operation', callId).item
      upsertFileOperation(items, {
        callId,
        changes: existing?.changes ?? message.changes,
        success: message.success === true,
      })
      break
    }
  }
}

function applyAppServerItemEvent(
  items: ProcessedItem[],
  method: string,
  item: Record<string, unknown>,
) {
  const itemType = typeof item.type === 'string' ? item.type : null
  const itemId = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : null
  if (!itemId) {
    return
  }

  const running = method !== 'item/completed'
  if (itemType === 'reasoning') {
    upsertReasoningSummary(items, {
      callId: itemId,
      summary: readReasoningSummary(item.summary),
      running,
    })
    return
  }

  if (itemType === 'agentMessage') {
    const existing = findCallItem(items, 'assistant-message', itemId).item
    const messageText = typeof item.text === 'string' ? item.text : ''
    upsertAssistantMessage(items, {
      callId: itemId,
      message: running
        ? messageText
        : chooseCompletedAssistantMessageText(existing?.message ?? '', messageText),
      running,
      phase: typeof item.phase === 'string' ? item.phase : undefined,
    })
    return
  }

  if (itemType === 'commandExecution') {
    upsertCommand(items, {
      callId: itemId,
      command: typeof item.command === 'string' ? item.command : '',
      cwd: typeof item.cwd === 'string' ? item.cwd : '',
      output: typeof item.aggregatedOutput === 'string' ? item.aggregatedOutput : null,
      exitCode: typeof item.exitCode === 'number' ? item.exitCode : null,
      running,
    })
    return
  }

  if (itemType === 'mcpToolCall') {
    upsertMcpToolCall(items, {
      callId: itemId,
      server: typeof item.server === 'string' ? item.server : '',
      tool: typeof item.tool === 'string' ? item.tool : '',
      arguments: item.arguments,
      result: item.result,
      error: item.error,
      failed: isFailedMcpToolCall(item),
      running:
        method !== 'item/completed' && item.status !== 'completed' && item.status !== 'failed',
    })
    return
  }

  if (itemType === 'dynamicToolCall') {
    const failed = item.success === false || item.status === 'failed'
    upsertMcpToolCall(items, {
      callId: itemId,
      server:
        typeof item.namespace === 'string' && item.namespace.trim()
          ? item.namespace
          : 'Marble',
      tool: typeof item.tool === 'string' ? item.tool : '',
      arguments: item.arguments,
      result: item.contentItems,
      error: failed ? item.contentItems : null,
      failed,
      running:
        method !== 'item/completed' &&
        item.status !== 'completed' &&
        item.status !== 'failed',
    })
    return
  }

  if (itemType === 'imageView' || itemType === 'image_view') {
    upsertViewImage(items, {
      callId: itemId,
      path: typeof item.path === 'string' ? item.path : '',
      running,
    })
    return
  }

  if (itemType === 'webSearch') {
    const action = readWebSearchAction(item.action, item.results)
    const webSearchRunning =
      method !== 'item/completed' &&
      item.status !== 'completed' &&
      item.status !== 'failed'
    upsertWebSearchCall(items, {
      callId: itemId,
      actionType: action.actionType,
      query: readStringValue(item.query) || action.query,
      queries: action.queries,
      url: action.url,
      urls: action.urls,
      pattern: action.pattern,
      ...readWebSearchOutcome(item, !webSearchRunning),
      running: webSearchRunning,
    })
    return
  }

  if (itemType === 'collabAgentToolCall') {
    const status = readStringValue(item.status)
    upsertCollabToolCall(items, {
      callId: itemId,
      tool: typeof item.tool === 'string' ? item.tool : '',
      senderThreadId: readStringValue(item.senderThreadId),
      receiverThreadIds: readStringArray(item.receiverThreadIds),
      prompt: readStringValue(item.prompt),
      model: readStringValue(item.model),
      reasoningEffort: readStringValue(item.reasoningEffort),
      status,
      agentsStates: readAgentStates(item.agentsStates),
      running: method !== 'item/completed' && status !== 'completed' && status !== 'failed',
    })
    return
  }

  if (itemType === 'fileChange') {
    upsertFileOperation(items, {
      callId: itemId,
      changes: item.changes,
      success:
        item.status === 'completed' ? true : item.status === 'failed' ? false : null,
    })
  }
}

function applyAgentStreamEvent(
  items: ProcessedItem[],
  event: AgentStreamEvent,
  eventIndex: number,
) {
  if (event.type === 'session.started') {
    items.push({
      kind: 'session-started',
      mode: event.mode,
      command: event.command,
      projectPath: event.projectPath,
    })
    return
  }

  if (event.type === 'workspace.diff') {
    items.push({ kind: 'workspace-diff', diff: event.diff })
    return
  }

  if (event.type === 'session.artifact') {
    items.push({
      kind: 'artifact',
      label: event.label,
      relativePath: event.relativePath,
    })
    return
  }

  if (event.type === 'session.complete') {
    stopOpenItems(items, event.success ? null : 'Run ended before this operation completed.')
    items.push({
      kind: 'session-complete',
      exitCode: event.exitCode,
      success: event.success,
    })
    return
  }

  if (event.type === 'session.error') {
    const errorMessage = formatUserFacingErrorMessage(event.message)
    stopOpenItems(items, errorMessage)
    pushSessionError(items, errorMessage)
    return
  }

  if (event.type !== 'agent.output' || !isRecord(event.parsed)) {
    return
  }

  const parsedFailureMessage = extractCodexParsedFailureMessage(event.parsed)
  if (parsedFailureMessage) {
    const errorMessage = formatUserFacingErrorMessage(parsedFailureMessage)
    stopOpenItems(items, errorMessage)
    pushSessionError(items, errorMessage)
    return
  }

  const parsedType = typeof event.parsed.type === 'string' ? event.parsed.type : null
  const legacyItem = isRecord(event.parsed.item) ? event.parsed.item : null
  if (parsedType && legacyItem && applyLegacyItemEvent(items, parsedType, legacyItem)) {
    return
  }

  const message = isRecord(event.parsed.msg) ? event.parsed.msg : null
  if (message) {
    applyLegacyMessage(items, message)
  }

  const method = typeof event.parsed.method === 'string' ? event.parsed.method : null
  if (!method) {
    return
  }

  const params = isRecord(event.parsed.params) ? event.parsed.params : {}
  const appServerItem = isRecord(params.item) ? params.item : null
  switch (method) {
    case 'item/started':
    case 'item/updated':
    case 'item/completed':
      if (appServerItem) {
        applyAppServerItemEvent(items, method, appServerItem)
      }
      break
    case 'item/fileChange/patchUpdated': {
      const itemId =
        typeof params.itemId === 'string' && params.itemId.trim()
          ? params.itemId.trim()
          : null
      if (itemId && Array.isArray(params.changes)) {
        upsertFileOperation(items, {
          callId: itemId,
          changes: params.changes,
          success: null,
        })
      }
      break
    }
    case 'rawResponseItem/completed':
      if (appServerItem?.type === 'web_search_call') {
        const action = readWebSearchAction(appServerItem.action, appServerItem.results)
        upsertWebSearchCall(items, {
          callId:
            typeof appServerItem.id === 'string'
              ? appServerItem.id
              : `raw-web-search-${eventIndex}`,
          ...action,
          ...readWebSearchOutcome(appServerItem, true),
          running: false,
        })
      }
      break
    case 'item/agentMessage/delta': {
      const itemId =
        typeof params.itemId === 'string' && params.itemId.trim()
          ? params.itemId.trim()
          : null
      if (!itemId) {
        break
      }
      const existing = findCallItem(items, 'assistant-message', itemId).item
      if (!existing) {
        break
      }
      upsertAssistantMessage(items, {
        ...existing,
        message: existing.message + (typeof params.delta === 'string' ? params.delta : ''),
        running: true,
      })
      break
    }
    case 'item/reasoning/summaryTextDelta': {
      const itemId =
        typeof params.itemId === 'string' && params.itemId.trim()
          ? params.itemId.trim()
          : null
      const summaryIndex = params.summaryIndex
      const delta = typeof params.delta === 'string' ? params.delta : null
      if (
        !itemId ||
        typeof summaryIndex !== 'number' ||
        !Number.isInteger(summaryIndex) ||
        summaryIndex < 0 ||
        delta === null
      ) {
        break
      }
      const existing = findCallItem(items, 'reasoning-summary', itemId).item
      if (!existing) {
        break
      }
      upsertReasoningSummary(items, {
        callId: itemId,
        summary: appendReasoningSummaryDelta(
          existing.summary,
          summaryIndex,
          delta,
        ),
        running: true,
      })
      break
    }
    case 'item/commandExecution/outputDelta': {
      const itemId =
        typeof params.itemId === 'string' && params.itemId.trim()
          ? params.itemId.trim()
          : null
      if (!itemId) {
        break
      }
      const existing = findCallItem(items, 'command', itemId).item
      if (!existing) {
        break
      }
      upsertCommand(items, {
        ...existing,
        output:
          (existing.output ?? '') +
          (typeof params.delta === 'string' ? params.delta : ''),
        running: true,
      })
      break
    }
  }
}

export function processAgentStreamEvents(events: AgentStreamEvent[]) {
  const items: ProcessedItem[] = []
  for (let eventIndex = 0; eventIndex < events.length; eventIndex += 1) {
    applyAgentStreamEvent(items, events[eventIndex], eventIndex)
  }
  return items
}

export function appendAgentStreamEvent(
  items: ProcessedItem[],
  event: AgentStreamEvent,
  eventIndex: number,
) {
  const nextItems = [...items]
  applyAgentStreamEvent(nextItems, event, eventIndex)
  return nextItems
}

export class AgentRunTranscriptCache {
  private readonly entries = new Map<string, TranscriptCacheEntry>()

  clear() {
    this.entries.clear()
  }

  delete(runId: string) {
    this.entries.delete(runId)
  }

  retainRunIds(runIds: Iterable<string>) {
    const retainedRunIds = new Set(runIds)
    for (const runId of this.entries.keys()) {
      if (!retainedRunIds.has(runId)) {
        this.entries.delete(runId)
      }
    }
  }

  getItems(runId: string, events: AgentStreamEvent[]) {
    const existing = this.entries.get(runId)
    if (existing?.events === events) {
      return existing.items
    }

    const processedEventCount = existing?.events.length ?? 0
    const preservesPreviousLastEvent =
      processedEventCount === 0 ||
      events[processedEventCount - 1] === existing?.events[processedEventCount - 1]
    const onlyAppendedEvents =
      existing &&
      events.length > processedEventCount &&
      preservesPreviousLastEvent

    if (onlyAppendedEvents) {
      let items = existing.items
      for (let eventIndex = processedEventCount; eventIndex < events.length; eventIndex += 1) {
        items = appendAgentStreamEvent(items, events[eventIndex], eventIndex)
      }
      this.entries.set(runId, { events, items })
      return items
    }

    const items = processAgentStreamEvents(events)
    this.entries.set(runId, { events, items })
    return items
  }
}
