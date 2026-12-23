import { app } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { performance } from 'node:perf_hooks'

import { getHelperConnection, requestHelperCompletion } from './helper-provider.mjs'
import { appendBoundedLogLine, scheduleLogCleanup } from './log-cleanup.mjs'

let workflowLlmLogWriteQueue = Promise.resolve()

function roundTimingMs(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0
  }

  return Math.round(Math.max(0, value) * 100) / 100
}

function getElapsedMs(startedAt) {
  return roundTimingMs(performance.now() - startedAt)
}

export function createWorkflowLlmRequestId() {
  return randomUUID()
}

export function getWorkflowLlmLogPath() {
  return path.join(app.getPath('userData'), 'logs', 'workflow-llm.log')
}

export function getWorkflowLlmAuditRootPath() {
  return path.join(app.getPath('userData'), 'logs', 'workflow-llm-audit')
}

export function getWorkflowLlmAuditDirectoryPath(requestId) {
  return path.join(getWorkflowLlmAuditRootPath(), requestId)
}

function enqueueWorkflowLlmWrite(writeTask) {
  workflowLlmLogWriteQueue = workflowLlmLogWriteQueue
    .then(async () => {
      await writeTask()
      void scheduleLogCleanup(path.dirname(getWorkflowLlmLogPath()))
    })
    .catch((error) => {
      console.error('[workflow-llm] failed to write log file', {
        message: error instanceof Error ? error.message : String(error),
      })
    })
}

function serializeWorkflowLlmLogValue(value, seen = new WeakSet()) {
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
    return value.map((item) => serializeWorkflowLlmLogValue(item, seen))
  }

  if (typeof value === 'object') {
    if (seen.has(value)) {
      return '[Circular]'
    }

    seen.add(value)
    const entries = Object.entries(value).map(([key, entryValue]) => [
      key,
      serializeWorkflowLlmLogValue(entryValue, seen),
    ])
    seen.delete(value)
    return Object.fromEntries(entries)
  }

  return String(value)
}

export function logWorkflowLlmEvent(event, payload = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    process: 'electron-main',
    component: 'workflow-llm',
    event,
    ...serializeWorkflowLlmLogValue(payload),
  }
  const line = `${JSON.stringify(entry)}\n`
  const filePath = getWorkflowLlmLogPath()

  enqueueWorkflowLlmWrite(async () => {
    await appendBoundedLogLine(filePath, line)
  })
}

function hashString(value) {
  return createHash('sha256').update(String(value)).digest('hex')
}

function hashBuffer(value) {
  return createHash('sha256').update(value).digest('hex')
}

function summarizeContextFileForLogs(file) {
  return {
    fileName: file?.fileName,
    relativePath: file?.relativePath,
    mimeType: file?.mimeType,
    size: file?.size,
    sourceMimeType: file?.sourceMimeType,
    sourceSize: file?.sourceSize,
    contextReduction: file?.contextReduction,
    pdfPageCapApplied: file?.pdfPageCapApplied,
    pdfOriginalPageCount: file?.pdfOriginalPageCount,
    pdfAttachedPageCount: file?.pdfAttachedPageCount,
    pdfPageLimit: file?.pdfPageLimit,
    pdfByteLimit: file?.pdfByteLimit,
    pdfByteLimitApplied: file?.pdfByteLimitApplied,
  }
}

function summarizeContextFileTransport(contextFiles) {
  const files = Array.isArray(contextFiles) ? contextFiles : []
  return {
    contextFileCount: files.length,
    contextFileBytes: files.reduce((total, file) => {
      if (typeof file?.data === 'string') {
        return total + Math.floor((file.data.length * 3) / 4)
      }
      if (typeof file?.size === 'number' && Number.isFinite(file.size)) {
        return total + file.size
      }
      return total
    }, 0),
  }
}

function buildLoggedRequest(request) {
  return {
    ...request,
    ...(Array.isArray(request.contextFiles)
      ? {
          contextFiles: request.contextFiles.map((file) => ({
            ...summarizeContextFileForLogs(file),
            dataBytes:
              typeof file.data === 'string'
                ? Math.floor((file.data.length * 3) / 4)
                : undefined,
          })),
        }
      : {}),
  }
}

function sanitizeAuditFileName(value) {
  const sanitized = String(value || 'attachment')
    .replaceAll('\\', '/')
    .split('/')
    .pop()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 96)

  return sanitized || 'attachment'
}

async function writeJsonFile(filePath, value) {
  await fsp.writeFile(
    filePath,
    `${JSON.stringify(serializeWorkflowLlmLogValue(value), null, 2)}\n`,
    'utf8',
  )
}

async function buildAuditRequestPayload(requestDirectory, request) {
  const contextFiles = Array.isArray(request?.contextFiles)
    ? request.contextFiles
    : []
  const attachmentsDirectory = path.join(requestDirectory, 'attachments')
  const attachments = []

  for (let index = 0; index < contextFiles.length; index += 1) {
    const file = contextFiles[index]
    const base64Data = typeof file?.data === 'string' ? file.data : ''
    const decodedBytes = Buffer.from(base64Data, 'base64')
    const fileName = sanitizeAuditFileName(
      file?.fileName || file?.relativePath || `attachment-${index + 1}`,
    )
    const attachmentFileName = `${String(index + 1).padStart(3, '0')}-${fileName}`
    const attachmentPath = path.join(attachmentsDirectory, attachmentFileName)

    await fsp.mkdir(attachmentsDirectory, { recursive: true })
    await fsp.writeFile(attachmentPath, decodedBytes)

    attachments.push({
      fileName: file?.fileName,
      relativePath: file?.relativePath,
      mimeType: file?.mimeType,
      sourceMimeType: file?.sourceMimeType,
      sourceSize: file?.sourceSize,
      contextReduction: file?.contextReduction,
      pdfPageCapApplied: file?.pdfPageCapApplied,
      pdfOriginalPageCount: file?.pdfOriginalPageCount,
      pdfAttachedPageCount: file?.pdfAttachedPageCount,
      pdfPageLimit: file?.pdfPageLimit,
      pdfByteLimit: file?.pdfByteLimit,
      pdfByteLimitApplied: file?.pdfByteLimitApplied,
      declaredSize: file?.size,
      dataEncoding: 'base64',
      dataBytes: decodedBytes.byteLength,
      dataSha256: hashBuffer(decodedBytes),
      base64Sha256: hashString(base64Data),
      attachmentPath: path.relative(requestDirectory, attachmentPath),
    })
  }

  return {
    ...request,
    ...(contextFiles.length > 0 ? { contextFiles: attachments } : {}),
  }
}

function getAuditPromptText(request, role) {
  if (role === 'system' && typeof request?.system === 'string') {
    return request.system
  }
  if (role === 'user' && typeof request?.user === 'string') {
    return request.user
  }

  const messages = Array.isArray(request?.messages) ? request.messages : []
  return messages
    .filter((message) => message?.role === role && typeof message.content === 'string')
    .map((message) => message.content)
    .join('\n\n')
}

export function logWorkflowLlmAuditRequest({
  requestId,
  scope,
  provider,
  metadata = {},
  request,
}) {
  enqueueWorkflowLlmWrite(async () => {
    const requestDirectory = getWorkflowLlmAuditDirectoryPath(requestId)
    await fsp.mkdir(requestDirectory, { recursive: true })

    const auditRequest = await buildAuditRequestPayload(requestDirectory, request)
    await writeJsonFile(path.join(requestDirectory, 'request.json'), {
      requestId,
      scope,
      provider,
      metadata,
      request: auditRequest,
    })

    const systemText = getAuditPromptText(request, 'system')
    const userText = getAuditPromptText(request, 'user')
    if (systemText) {
      await fsp.writeFile(path.join(requestDirectory, 'system.txt'), systemText, 'utf8')
    }
    if (userText) {
      await fsp.writeFile(path.join(requestDirectory, 'user.txt'), userText, 'utf8')
    }
  })
}

export function logWorkflowLlmAuditResponse({
  requestId,
  scope,
  provider,
  metadata = {},
  response,
}) {
  enqueueWorkflowLlmWrite(async () => {
    const requestDirectory = getWorkflowLlmAuditDirectoryPath(requestId)
    await fsp.mkdir(requestDirectory, { recursive: true })
    await writeJsonFile(path.join(requestDirectory, 'response.json'), {
      requestId,
      scope,
      provider,
      metadata,
      response,
    })

    if (typeof response?.text === 'string') {
      await fsp.writeFile(path.join(requestDirectory, 'assistant.txt'), response.text, 'utf8')
    }
  })
}

export function logWorkflowLlmAuditError({
  requestId,
  scope,
  provider,
  metadata = {},
  error,
}) {
  enqueueWorkflowLlmWrite(async () => {
    const requestDirectory = getWorkflowLlmAuditDirectoryPath(requestId)
    await fsp.mkdir(requestDirectory, { recursive: true })
    await writeJsonFile(path.join(requestDirectory, 'error.json'), {
      requestId,
      scope,
      provider,
      metadata,
      error,
    })
  })
}

export async function requestLoggedSuggestion({
  scope,
  system,
  user,
  maxTokens,
  jsonMode = true,
  responseSchema,
  thinkingConfig,
  timeoutMs,
  signal,
  contextFiles,
  metadata = {},
}) {
  const connection = getHelperConnection()
  const request = {
    model: connection.model,
    system,
    user,
    jsonMode,
    responseSchema,
    thinkingConfig,
    maxTokens,
    timeoutMs,
    contextFiles,
  }
  const requestId = createWorkflowLlmRequestId()
  const details = { requestId, scope, provider: connection.providerId, metadata }
  const directory = getWorkflowLlmAuditDirectoryPath(requestId)
  const audit = {
    directory,
    requestPath: path.join(directory, 'request.json'),
    responsePath: path.join(directory, 'response.json'),
  }
  const transportSummary = summarizeContextFileTransport(contextFiles)
  logWorkflowLlmAuditRequest({ ...details, request })
  logWorkflowLlmEvent('llm.request', { ...details, audit, request: buildLoggedRequest(request) })

  const startedAt = performance.now()
  const getTiming = () => ({ providerRequestMs: getElapsedMs(startedAt), ...transportSummary })
  try {
    const response = await requestHelperCompletion(connection, { ...request, signal })
    const timing = getTiming()
    const loggedResponse = { ...response, textLength: response.text.length, timing }
    logWorkflowLlmAuditResponse({ ...details, response: loggedResponse })
    logWorkflowLlmEvent('llm.response', { ...details, audit, response: loggedResponse })

    return { requestId, assistantText: response.text, response: { ...response, timing } }
  } catch (error) {
    const timing = getTiming()
    if (error && typeof error === 'object') error.timing = timing
    logWorkflowLlmEvent('llm.error', { ...details, audit, timing, error })
    logWorkflowLlmAuditError({ ...details, error })
    throw error
  }
}
