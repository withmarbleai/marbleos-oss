export const CHATGPT_REAUTH_REQUIRED_ERROR =
  'Sign in with ChatGPT again before starting Codex.'

export const CHATGPT_REAUTH_REQUIRED_UI_MESSAGE =
  'Your ChatGPT session expired. Sign in again to continue.'

const AUTH_UNAUTHORIZED_TEXT_PATTERNS = [
  /\b401\b/i,
  /\bhttp\s+error:\s*401\b/i,
  /\bstatus(?:\s+code)?\s*[:=]?\s*401\b/i,
  /\bunauthorized\b/i,
]

const CHATGPT_AUTH_CONTEXT_TEXT_PATTERNS = [
  /\bchatgpt\b/i,
  /\bchatgpt\.com\b/i,
  /\bauth\.openai\.com\b/i,
  /\bcodex_login::auth\b/i,
  /\bbackend-api\/codex\b/i,
  /\bfailed to refresh token\b/i,
  /\brefresh[_\s-]?token\b/i,
]

const CHATGPT_URL_TEXT_PATTERNS = [
  /\b(?:https?|wss?):\/\/chatgpt\.com(?:[/?#:]|$)/i,
  /\bchatgpt\.com\b/i,
]

const AUTH_STATUS_FIELD_NAMES = new Set([
  'status',
  'statusCode',
  'status_code',
  'httpStatus',
  'http_status',
  'httpStatusCode',
  'http_status_code',
])

const AUTH_CODE_FIELD_NAMES = new Set([
  'code',
  'errorCode',
  'error_code',
])

function getErrorText(value) {
  if (value instanceof Error) {
    return value.message
  }

  if (typeof value === 'string') {
    return value
  }

  if (value && typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return String(value)
    }
  }

  return String(value ?? '')
}

function isObject(value) {
  return value !== null && typeof value === 'object'
}

function isUnauthorizedValue(value) {
  if (typeof value === 'number') {
    return value === 401
  }

  if (typeof value !== 'string') {
    return false
  }

  const normalized = value.trim().toLowerCase()
  return normalized === '401' || /^401\b/.test(normalized) || normalized.includes('unauthorized')
}

function parseJsonValue(value) {
  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim()
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    return null
  }

  try {
    return JSON.parse(trimmed)
  } catch {
    return null
  }
}

function hasStructuredUnauthorizedSignal(value, seen = new Set()) {
  if (!isObject(value)) {
    const parsed = parseJsonValue(value)
    return parsed ? hasStructuredUnauthorizedSignal(parsed, seen) : false
  }

  if (seen.has(value)) {
    return false
  }
  seen.add(value)

  if (value instanceof Error && hasStructuredUnauthorizedSignal(value.cause, seen)) {
    return true
  }

  if (Array.isArray(value)) {
    return value.some((item) => hasStructuredUnauthorizedSignal(item, seen))
  }

  for (const [key, fieldValue] of Object.entries(value)) {
    if (AUTH_STATUS_FIELD_NAMES.has(key) && isUnauthorizedValue(fieldValue)) {
      return true
    }

    if (AUTH_CODE_FIELD_NAMES.has(key) && isUnauthorizedValue(fieldValue)) {
      return true
    }

    if (isObject(fieldValue) && hasStructuredUnauthorizedSignal(fieldValue, seen)) {
      return true
    }

    const parsed = parseJsonValue(fieldValue)
    if (parsed && hasStructuredUnauthorizedSignal(parsed, seen)) {
      return true
    }
  }

  return false
}

export function isChatGptReauthRequiredMessage(value) {
  // Electron wraps anything thrown from ipcMain.handle as
  // "Error invoking remote method '<channel>': Error: <original message>",
  // so on the renderer side the canonical reauth string arrives embedded in a
  // larger message rather than standing alone. The thread/resume reauth path
  // (and the MARBLEOS_FORCE_THREAD_RESUME_REAUTH test flag) surface the error
  // only by rejecting codex:start-run, so a strict equality check here would
  // miss it and the reauth dialog would never open. Match on containment: the
  // canonical string is one we generate ourselves, so it never appears inside
  // an unrelated message.
  const message = getErrorText(value).trim()
  return message.includes(CHATGPT_REAUTH_REQUIRED_ERROR)
}

export function isAuthUnauthorizedMessage(value) {
  if (isChatGptReauthRequiredMessage(value)) {
    return true
  }

  if (hasStructuredUnauthorizedSignal(value)) {
    return true
  }

  const message = getErrorText(value).trim()
  if (!message) {
    return false
  }

  return AUTH_UNAUTHORIZED_TEXT_PATTERNS.some((pattern) => pattern.test(message))
}

export function isChatGptAuthUnauthorizedMessage(value) {
  if (isChatGptReauthRequiredMessage(value)) {
    return true
  }

  if (!isAuthUnauthorizedMessage(value)) {
    return false
  }

  const message = getErrorText(value).trim()
  if (!message) {
    return false
  }

  return CHATGPT_AUTH_CONTEXT_TEXT_PATTERNS.some((pattern) => pattern.test(message))
}

export function isChatGptUrlErrorMessage(value) {
  const message = getErrorText(value).trim()
  if (!message) {
    return false
  }

  return CHATGPT_URL_TEXT_PATTERNS.some((pattern) => pattern.test(message))
}
