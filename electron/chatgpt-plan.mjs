import { createHash, createPublicKey, randomBytes, randomUUID, verify } from 'node:crypto'
import http from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { CHATGPT_USAGE_LIMIT_MESSAGE } from '../shared/codex-run-events.js'
import { CHATGPT_REAUTH_REQUIRED_ERROR } from '../shared/codex-auth-errors.js'
import { getChatGptCredentials, updateChatGptCredentials } from './provider-credentials.mjs'

export const CHATGPT_APP_NAME = 'MarbleOS'
export const OPENAI_RESOURCE = 'https://api.openai.com/v1'
const issuer = 'https://auth.openai.com'
const dynamicClient = 'dynamic_agent_client'
const planScope = 'chatgpt.tokens.use.direct'
const scope = 'openid profile email offline_access resource.invoke ' + planScope
const terminalRefreshErrors = new Set([
  'invalid_grant', 'invalid_refresh_token', 'token_expired', 'refresh_token_expired',
  'refresh_token_invalidated', 'refresh_token_reused',
])

let pending
let lastLogin = {}
const refreshes = new Map()
let signingOut = false
const pausedAccounts = new Set()
let inferenceSession = new AbortController()
let inferenceClientId

// A bearer renewal preserves the session. A new login or provider change
// invalidates every child that was authorized under the old registration.
export function getChatGptInferenceSession() {
  const clientId = activeAccount()?.clientId
  if (inferenceClientId !== clientId) {
    endChatGptInferenceSession()
    inferenceClientId = clientId
  }
  return inferenceSession.signal
}

export function endChatGptInferenceSession() {
  inferenceSession.abort(new Error('The AI account changed. Start the task again.'))
  inferenceSession = new AbortController()
}

export function recordChatGptUsageLimit(accessToken) {
  const account = activeAccount()
  if (account?.tokens && (accessToken === undefined || accessToken === account.tokens.accessToken)) {
    pausedAccounts.add(account.clientId)
  }
}

function activeAccount() {
  const { accounts, activeId } = getChatGptCredentials()
  return accounts.find(account => account.clientId === activeId)
}

export function isChatGptConnected() {
  return !signingOut && Boolean(activeAccount()?.tokens?.scopes.includes(planScope))
}

export function getChatGptStatus() {
  const { accounts, activeId } = getChatGptCredentials()
  return {
    chatGptAccounts: accounts.map(({ clientId, email }, index) => ({
      clientId,
      label: (email || 'ChatGPT') + ' (' + (index + 1) + ')',
      active: activeId === clientId && !signingOut,
    })),
    email: activeAccount()?.email ?? null,
    lastChatGptLoginId: lastLogin.loginId ?? null,
    lastChatGptLoginSucceeded: lastLogin.success ?? null,
    lastChatGptLoginError: lastLogin.error ?? null,
  }
}

function decodePart(part) {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
}

async function verifyIdentity(token, clientId, nonce, previous) {
  try {
    const parts = token.split('.')
    const [header, payload, signature] = parts
    const { alg, kid } = decodePart(header)
    if (parts.length !== 3 || alg !== 'RS256' || !kid) throw new Error()
    const res = await fetch(issuer + '/.well-known/jwks.json', {
      redirect: 'error', signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) throw new Error()
    const { keys } = await res.json()
    const jwk = keys.find(key => key.kid === kid && key.kty === 'RSA' &&
      (!key.alg || key.alg === alg) && (!key.use || key.use === 'sig'))
    if (!jwk || !verify('RSA-SHA256', Buffer.from(header + '.' + payload),
      createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url'))) {
      throw new Error()
    }
    const claims = decodePart(payload)
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
    if (claims.iss !== issuer || !audiences.includes(clientId) ||
        ((audiences.length > 1 || claims.azp != null) && claims.azp !== clientId) ||
        !Number.isFinite(claims.exp) || claims.exp * 1000 <= Date.now() ||
        claims.nonce !== nonce || typeof claims.sub !== 'string' || !claims.sub ||
        (previous && claims.sub !== previous.subject)) throw new Error()
    return {
      clientId, subject: claims.sub,
      email: typeof claims.email === 'string' ? claims.email : null,
    }
  } catch {
    throw new Error('Unable to verify the ChatGPT account. Please sign in again.')
  }
}

async function exchange(params) {
  const res = await fetch(issuer + '/api/accounts/oauth/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
    body: new URLSearchParams({ ...params, resource: OPENAI_RESOURCE }),
  })
  if (!res.ok) {
    const payload = await res.json().catch(() => null)
    const code = payload?.error?.code ?? payload?.error
    const error = new Error('ChatGPT authorization failed (HTTP ' + res.status + ').')
    error.terminal = terminalRefreshErrors.has(code)
    throw error
  }
  return res.json()
}

function readTokens(result, previous) {
  const scopes = typeof result.scope === 'string' ? result.scope.split(' ') : previous?.scopes
  if (!scopes?.includes(planScope)) return null
  if (result.token_type?.toLowerCase() !== 'bearer' ||
      typeof result.access_token !== 'string' || !result.access_token ||
      typeof result.refresh_token !== 'string' || !result.refresh_token ||
      !Number.isFinite(result.expires_in) || result.expires_in <= 0) {
    throw new Error('ChatGPT did not return a complete renewable session.')
  }
  return {
    scopes, accessToken: result.access_token, refreshToken: result.refresh_token,
    idToken: previous ? previous.idToken : result.id_token,
    expiresAt: Date.now() + result.expires_in * 1000,
  }
}

async function completeLogin(attempt, params, onConnected) {
  if (params.has('error')) throw new Error('ChatGPT sign-in was not approved.')
  const { previous, redirectUri, verifier, nonce } = attempt
  const clientId = params.get('client_id') ?? previous?.clientId
  const code = params.get('code')
  if (!code || !clientId || clientId === dynamicClient ||
      (previous && clientId !== previous.clientId)) {
    throw new Error('The ChatGPT registration did not match this sign-in.')
  }
  const result = await exchange({
    grant_type: 'authorization_code', client_id: clientId, code,
    code_verifier: verifier, redirect_uri: redirectUri,
  })
  const identity = await verifyIdentity(result.id_token, clientId, nonce, previous)
  const tokens = readTokens(result)
  await updateChatGptCredentials(data => {
    if (pending !== attempt) throw new Error('ChatGPT sign-in canceled.')
    const existing = data.accounts.find(account => account.clientId === clientId)
    if (existing && existing.subject !== identity.subject) throw new Error('Account mismatch.')
    const account = { ...identity, tokens, needsConsent: !tokens }
    if (existing) Object.assign(existing, account)
    else data.accounts.push(account)
    if (tokens) data.activeId = clientId
    else if (data.activeId === clientId) data.activeId = null
  })
  if (tokens || !activeAccount()) endChatGptInferenceSession()
  if (!tokens) throw new Error('Allow ChatGPT plan usage or choose an API key in Settings.')
  if (pending === attempt) {
    pausedAccounts.delete(clientId)
    await onConnected()
  }
}

function finishLogin(attempt, error) {
  if (pending !== attempt) return
  pending = null
  clearTimeout(attempt.timer)
  attempt.server.close()
  lastLogin = {
    loginId: attempt.loginId,
    clientId: attempt.previous?.clientId,
    success: !error,
    error: error?.message,
  }
}

export function cancelChatGptLogin() {
  if (pending) finishLogin(pending, new Error('ChatGPT sign-in canceled.'))
}

export async function startChatGptLogin({ clientId, retry, openBrowser, onConnected }) {
  if (signingOut || pending?.exchanging) throw new Error('ChatGPT authorization is in progress.')
  if (retry) clientId = lastLogin.clientId
  cancelChatGptLogin()
  const previous = getChatGptCredentials().accounts.find(account => account.clientId === clientId)
  if (clientId && !previous) throw new Error('Unknown ChatGPT account.')
  if (!getChatGptCredentials().hostId) {
    await updateChatGptCredentials(data => { data.hostId ??= 'urn:uuid:' + randomUUID() })
  }
  const attempt = {
    loginId: randomUUID(), previous, state: randomBytes(32).toString('base64url'),
    nonce: randomBytes(32).toString('base64url'), verifier: randomBytes(32).toString('base64url'),
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    const callback = new URL(attempt.redirectUri)
    const params = new URLSearchParams(req.url.slice(callback.pathname.length))
    if (req.method !== 'GET' || req.headers.host !== callback.host ||
        !req.url.startsWith(callback.pathname + '?') || pending !== attempt ||
        attempt.exchanging || params.get('state') !== attempt.state) {
      res.writeHead(400).end('Invalid sign-in callback.')
      return
    }
    attempt.exchanging = true
    clearTimeout(attempt.timer)
    try {
      await completeLogin(attempt, params, onConnected)
      if (pending !== attempt) throw new Error('ChatGPT sign-in canceled.')
      finishLogin(attempt)
      res.end('ChatGPT connected. Return to MarbleOS.')
    } catch (error) {
      finishLogin(attempt, error)
      res.writeHead(400).end('ChatGPT sign-in failed. Return to MarbleOS for details.')
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  attempt.server = server
  attempt.redirectUri = 'http://127.0.0.1:' + server.address().port + '/auth/callback'
  attempt.timer = setTimeout(() => finishLogin(attempt, new Error('ChatGPT sign-in timed out.')),
    3 * 60 * 1000)
  cancelChatGptLogin()
  pending = attempt
  lastLogin = { loginId: attempt.loginId, clientId }
  const params = new URLSearchParams({
    client_id: previous?.clientId ?? dynamicClient,
    ext_agent_host_id: getChatGptCredentials().hostId,
    response_type: 'code', redirect_uri: attempt.redirectUri, resource: OPENAI_RESOURCE,
    scope, state: attempt.state, nonce: attempt.nonce, code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(attempt.verifier).digest('base64url'),
  })
  if (!previous) params.set('agent_name_hint', CHATGPT_APP_NAME)
  if (previous?.tokens?.idToken) params.set('id_token_hint', previous.tokens.idToken)
  if (previous?.needsConsent) params.set('prompt', 'consent')
  try {
    await openBrowser(issuer + '/api/accounts/authorize?' + params)
  } catch {
    const error = new Error('Unable to open the ChatGPT sign-in page.')
    finishLogin(attempt, error)
    throw error
  }
  return { loginId: attempt.loginId }
}

async function refresh(account) {
  let tokens
  try {
    const result = await exchange({
      grant_type: 'refresh_token', client_id: account.clientId,
      refresh_token: account.tokens.refreshToken,
    })
    tokens = readTokens(result, account.tokens)
  } catch (error) {
    if (!error.terminal) throw error
    tokens = null
  }
  await updateChatGptCredentials(data => {
    const stored = data.accounts.find(entry => entry.clientId === account.clientId)
    if (stored?.tokens?.refreshToken !== account.tokens.refreshToken) throw new Error(CHATGPT_REAUTH_REQUIRED_ERROR)
    stored.tokens = tokens
    if (!tokens && data.activeId === account.clientId) data.activeId = null
  })
  if (!tokens || signingOut || activeAccount()?.clientId !== account.clientId) {
    throw new Error(CHATGPT_REAUTH_REQUIRED_ERROR)
  }
  return tokens.accessToken
}

export async function getChatGptAccessToken() {
  if (!isChatGptConnected()) throw new Error(CHATGPT_REAUTH_REQUIRED_ERROR)
  if (pausedAccounts.has(activeAccount().clientId)) throw new Error(CHATGPT_USAGE_LIMIT_MESSAGE)
  return getChatGptModelAccessToken()
}

// Reading the account's catalog does not spend plan usage.
export async function getChatGptModelAccessToken() {
  if (!isChatGptConnected()) throw new Error(CHATGPT_REAUTH_REQUIRED_ERROR)
  const account = activeAccount()
  if (account.tokens.expiresAt > Date.now() + 5 * 60 * 1000) return account.tokens.accessToken
  if (!refreshes.has(account.clientId)) {
    refreshes.set(account.clientId, refresh(account).finally(() => refreshes.delete(account.clientId)))
  }
  return refreshes.get(account.clientId)
}

async function revoke(account) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(issuer + '/api/accounts/oauth/revoke', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
        body: new URLSearchParams({ token: account.tokens.refreshToken,
          token_type_hint: 'refresh_token', client_id: account.clientId }),
      })
      if (res.status === 200) return true
      if (res.status < 500) return false
    } catch {
      // Retry one transient failure before completing local sign-out.
    }
    if (attempt === 0) await delay(500)
  }
  return false
}

export async function signOutChatGpt(stopRequests) {
  if (signingOut) throw new Error('ChatGPT sign-out is in progress.')
  cancelChatGptLogin()
  signingOut = true
  endChatGptInferenceSession()
  try {
    await stopRequests()
    await refreshes.get(activeAccount()?.clientId)?.catch(() => {})
    const account = activeAccount()
    if (!account?.tokens) return { revoked: true }
    const revoked = await revoke(account)
    await updateChatGptCredentials(data => {
      data.accounts.find(entry => entry.clientId === account.clientId).tokens = null
      data.activeId = null
    })
    lastLogin = {}
    return { revoked }
  } finally {
    signingOut = false
  }
}
