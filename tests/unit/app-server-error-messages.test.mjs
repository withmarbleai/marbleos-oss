import assert from 'node:assert/strict'
import test from 'node:test'

import {
  APP_SERVER_INVALID_ENCRYPTED_CONTENT_UI_MESSAGE,
  getAppServerErrorDisplayMessage,
  isInvalidEncryptedContentAppServerError,
} from '../../electron/app-server-error-messages.mjs'

test('detects invalid encrypted content app-server errors by code', () => {
  assert.equal(
    isInvalidEncryptedContentAppServerError({
      error: {
        type: 'invalid_request_error',
        code: 'invalid_encrypted_content',
        message: 'Encrypted content could not be decrypted or parsed.',
      },
    }),
    true,
  )
})

test('detects invalid encrypted content app-server errors inside raw JSON messages', () => {
  const message = JSON.stringify({
    type: 'error',
    error: {
      type: 'invalid_request_error',
      code: 'invalid_encrypted_content',
      message:
        'The encrypted content gAAA... could not be verified. Reason: Encrypted content could not be decrypted or parsed.',
    },
    status: 400,
  })

  assert.equal(isInvalidEncryptedContentAppServerError(message), true)
})

test('leaves unrelated app-server errors unmapped', () => {
  assert.equal(isInvalidEncryptedContentAppServerError('403 Forbidden'), false)
  assert.equal(
    isInvalidEncryptedContentAppServerError({
      code: 'rate_limit_exceeded',
      message: 'Rate limit exceeded.',
    }),
    false,
  )
})

test('keeps the invalid encrypted content message user-facing', () => {
  assert.equal(
    APP_SERVER_INVALID_ENCRYPTED_CONTENT_UI_MESSAGE,
    'The previous messages in this task were created with a different AI connection, so Marble cannot continue it here. Start a new task and send your message again.',
  )
})

test('extracts app-server error display text from structured errors', () => {
  assert.equal(getAppServerErrorDisplayMessage({ message: '  failed  ' }), 'failed')
  assert.equal(
    getAppServerErrorDisplayMessage({ error: { code: 'invalid_encrypted_content' } }),
    '{"error":{"code":"invalid_encrypted_content"}}',
  )
})

test('explains incomplete generation without claiming a network failure or token-limit cause', () => {
  for (const reason of ['unknown', 'max_output_tokens', 'content_filter']) {
    const message = `stream disconnected before completion: Incomplete response returned, reason: ${reason}`
    for (const error of [message, { message }]) {
      assert.equal(
        getAppServerErrorDisplayMessage(error),
        'The AI stopped before finishing this response. Any text shown is incomplete.',
      )
    }
  }
  assert.equal(getAppServerErrorDisplayMessage('stream disconnected before completion: connection reset'),
    'stream disconnected before completion: connection reset')
})
