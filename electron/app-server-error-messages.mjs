export const APP_SERVER_INVALID_ENCRYPTED_CONTENT_UI_MESSAGE =
  'The previous messages in this task were created with a different AI connection, so Marble cannot continue it here. Start a new task and send your message again.'

function getStringField(record, fieldName) {
  return typeof record?.[fieldName] === 'string' ? record[fieldName].trim() : ''
}

function hasInvalidEncryptedContentText(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return false
  }

  const normalized = value.toLowerCase()
  return (
    normalized.includes('invalid_encrypted_content') ||
    (
      normalized.includes('encrypted content') &&
      (
        normalized.includes('could not be decrypted') ||
        normalized.includes('could not be verified')
      )
    )
  )
}

export function isInvalidEncryptedContentAppServerError(rawError) {
  if (hasInvalidEncryptedContentText(rawError)) {
    return true
  }

  if (!rawError || typeof rawError !== 'object') {
    return false
  }

  const nestedError =
    rawError.error && typeof rawError.error === 'object' ? rawError.error : null
  const candidates = [
    getStringField(rawError, 'code'),
    getStringField(rawError, 'type'),
    getStringField(rawError, 'message'),
    getStringField(nestedError, 'code'),
    getStringField(nestedError, 'type'),
    getStringField(nestedError, 'message'),
  ]

  return candidates.some((candidate) => hasInvalidEncryptedContentText(candidate))
}

export function isCloudflareChallengeErrorMessage(message) {
  if (typeof message !== 'string') {
    return false
  }

  const normalized = message.toLowerCase()
  return (
    normalized.includes('enable javascript and cookies to continue') ||
    normalized.includes('__cf_chl_') ||
    (normalized.includes('status 403 forbidden') && normalized.includes('<html'))
  )
}

export function getAppServerErrorDisplayMessage(rawError) {
  const message = typeof rawError === 'string'
    ? rawError.trim()
    : getStringField(rawError, 'message')
  // Codex labels response.incomplete as a stream error. Keep generation
  // truncation distinct from a disconnected stream in the user-facing text.
  if (message.includes('Incomplete response returned, reason:')) {
    return 'The AI stopped before finishing this response. Any text shown is incomplete.'
  }

  if (typeof rawError === 'string') {
    return rawError.trim()
  }

  if (rawError && typeof rawError === 'object') {
    if (typeof rawError.message === 'string') {
      return rawError.message.trim()
    }

    try {
      return JSON.stringify(rawError)
    } catch {
      return String(rawError)
    }
  }

  return ''
}
