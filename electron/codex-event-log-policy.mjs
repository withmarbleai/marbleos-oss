const STREAMING_EVENT_METHODS = new Set([
  'item/fileChange/patchUpdated',
  'item/updated',
  'turn/diff/updated',
])

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function isCodexStreamingEventMethod(method) {
  if (typeof method !== 'string') return false

  return (
    method.endsWith('/delta') ||
    method.endsWith('Delta') ||
    STREAMING_EVENT_METHODS.has(method)
  )
}

function hasErrorDetails(message) {
  if (!isObject(message)) return false
  if (message.error !== undefined) return true

  const params = message.params
  if (!isObject(params)) return false
  if (params.error !== undefined) return true

  return isObject(params.turn) && params.turn.error !== undefined
}

export function codexAppServerEntryForDisk(entry, parsed, runId) {
  if (entry?.direction !== 'stdout' || !isObject(parsed)) return entry
  if (isCodexStreamingEventMethod(parsed.method)) return null
  if (hasErrorDetails(parsed)) return entry
  if (Object.hasOwn(parsed, 'id')) return entry
  if (typeof parsed.method !== 'string' || typeof runId !== 'string') return entry

  const params = isObject(parsed.params) ? parsed.params : null
  const turnId =
    typeof params?.turnId === 'string'
      ? params.turnId
      : isObject(params?.turn) && typeof params.turn.id === 'string'
        ? params.turn.id
        : null
  const diskEntry = {
    direction: 'stdout',
    method: parsed.method,
    runId,
    payloadBytes:
      typeof entry.raw === 'string' ? Buffer.byteLength(entry.raw, 'utf8') : 0,
  }

  if (typeof params?.threadId === 'string') {
    diskEntry.threadId = params.threadId
  }
  if (turnId) {
    diskEntry.turnId = turnId
  }
  if (isObject(params?.item) && typeof params.item.type === 'string') {
    diskEntry.itemType = params.item.type
  }

  return diskEntry
}

export function codexRunEventForDisk(event) {
  if (!isObject(event)) return event
  if (!isObject(event.parsed) || !Object.hasOwn(event, 'raw')) return event

  const diskEvent = { ...event }
  delete diskEvent.raw
  return diskEvent
}
