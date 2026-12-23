import assert from 'node:assert/strict'
import test from 'node:test'

import {
  CHATGPT_REAUTH_REQUIRED_ERROR,
  isAuthUnauthorizedMessage,
  isChatGptAuthUnauthorizedMessage,
  isChatGptReauthRequiredMessage,
  isChatGptUrlErrorMessage,
} from '../../shared/codex-auth-errors.js'

test('detects 401s from Codex stderr as auth unauthorized', () => {
  const message = [
    'ses_websocket: failed to connect to websocket: HTTP error: 401 Unauthorized,',
    'url: wss://chatgpt.com/backend-api/codex/responses',
    'ERROR codex_login::auth::manager: Failed to refresh token: 401 Unauthorized:',
    '{"error":{"message":"Your refresh token has already been used to generate a new access token. Please try signing in again.","code":"refresh_token_reused"}}',
  ].join('')

  assert.equal(isAuthUnauthorizedMessage(message), true)
  assert.equal(isChatGptAuthUnauthorizedMessage(message), true)
})

test('detects generic 401s as auth unauthorized', () => {
  const message = '401 Unauthorized: Missing bearer or basic authentication in header'
  assert.equal(isAuthUnauthorizedMessage(message), true)
  assert.equal(isChatGptAuthUnauthorizedMessage(message), false)
})

test('detects structured 401 status fields as auth unauthorized', () => {
  assert.equal(isAuthUnauthorizedMessage({ status: 401 }), true)
  assert.equal(isAuthUnauthorizedMessage({ error: { statusCode: 401 } }), true)
  assert.equal(isAuthUnauthorizedMessage({ response: { httpStatusCode: '401 Unauthorized' } }), true)
  assert.equal(isChatGptAuthUnauthorizedMessage({ status: 401 }), false)
})

test('detects structured JSON 401 payloads as auth unauthorized', () => {
  assert.equal(
    isAuthUnauthorizedMessage('{"error":{"status_code":401,"message":"expired"}}'),
    true,
  )
})

test('detects canonical ChatGPT reauth error', () => {
  assert.equal(isChatGptReauthRequiredMessage(new Error(CHATGPT_REAUTH_REQUIRED_ERROR)), true)
  assert.equal(isAuthUnauthorizedMessage(new Error(CHATGPT_REAUTH_REQUIRED_ERROR)), true)
  assert.equal(isChatGptAuthUnauthorizedMessage(new Error(CHATGPT_REAUTH_REQUIRED_ERROR)), true)
})

test('does not treat generic 401s as the canonical ChatGPT reauth error', () => {
  assert.equal(
    isChatGptReauthRequiredMessage(
      '401 Unauthorized: Missing bearer or basic authentication in header',
    ),
    false,
  )
})

test('detects the canonical ChatGPT reauth error inside an IPC error wrapper', () => {
  // Electron rejects ipcRenderer.invoke with this exact wrapper shape when the
  // codex:start-run handler re-throws on a thread/resume reauth failure.
  const wrapped = `Error invoking remote method 'codex:start-run': Error: ${CHATGPT_REAUTH_REQUIRED_ERROR}`
  assert.equal(isChatGptReauthRequiredMessage(wrapped), true)
  assert.equal(isChatGptReauthRequiredMessage(new Error(wrapped)), true)
  assert.equal(isChatGptAuthUnauthorizedMessage(new Error(wrapped)), true)
})

test('detects ChatGPT Codex websocket URL errors for reauth routing', () => {
  const message = [
    'TP error: 403 Forbidden, url: wss://chatgpt.com/backend-api/codex/responses',
    ' ERROR codex_api::endpoint::responses_websocket: failed to connect to websocket:',
    ' HTTP error: 403 Forbidden, url: wss://chatgpt.com/backend-api/codex/responses',
  ].join('')

  assert.equal(isChatGptUrlErrorMessage(message), true)
  assert.equal(isAuthUnauthorizedMessage(message), false)
})

test('detects ChatGPT wham URL connection errors for reauth routing', () => {
  const message =
    'qwest(reqwest::Error { kind: Request, url: "https://chatgpt.com/backend-api/wham/apps", source: hyper_util::client::legacy::Error(Connect, Os { code: 10054, kind: ConnectionReset, message: "An existing connection was forcibly closed by the remote host." }) })'

  assert.equal(isChatGptUrlErrorMessage(message), true)
})

test('detects unenumerated ChatGPT URL errors for reauth routing', () => {
  const message =
    'unexpected ChatGPT failure, url: https://chatgpt.com/c/abc123'

  assert.equal(isChatGptUrlErrorMessage(message), true)
})

test('detects bare ChatGPT URL mentions for reauth routing', () => {
  assert.equal(isChatGptUrlErrorMessage('failed while opening chatgpt.com'), true)
})

test('does not detect generic errors without ChatGPT URL context', () => {
  assert.equal(isChatGptUrlErrorMessage('403 Forbidden'), false)
  assert.equal(isChatGptUrlErrorMessage('429 Too Many Requests'), false)
  assert.equal(isChatGptUrlErrorMessage('timeout waiting for child process to exit'), false)
  assert.equal(isChatGptUrlErrorMessage('https://example.com/backend-api/codex'), false)
})
