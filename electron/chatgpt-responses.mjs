import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import http from 'node:http'
import { pipeline } from 'node:stream/promises'
import { createParser } from 'eventsource-parser'
import { CHATGPT_REAUTH_REQUIRED_ERROR } from '../shared/codex-auth-errors.js'
import { CHATGPT_USAGE_LIMIT_MESSAGE } from '../shared/codex-run-events.js'
import {
  CHATGPT_APP_NAME,
  OPENAI_RESOURCE,
  getChatGptAccessToken,
  getChatGptInferenceSession,
  recordChatGptUsageLimit,
} from './chatgpt-plan.mjs'

const servers = new WeakMap()
const limitCode = 'subscription_sharing_usage_limit_exceeded'

function sendError(res, status, message, code) {
  if (res.destroyed) return
  if (res.headersSent) {
    res.destroy()
    return
  }
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ error: { message, code } }))
}

// Observe only structured failure events. Reply text may quote an error code.
function usageObserver(response, session) {
  const observe = data => {
    if (session.aborted || !data.includes(limitCode)) return
    let event
    try {
      event = JSON.parse(data)
    } catch {
      return
    }
    const error = event.response?.error ?? event.error ?? event
    if (error.code === limitCode) recordChatGptUsageLimit()
  }
  const decoder = new TextDecoder()
  const stream = response.headers.get('content-type')?.includes('text/event-stream')
  const parser = stream ? createParser({ onEvent: event => observe(event.data) }) : null
  let errorBody = ''
  return async function* forward(source) {
    for await (const chunk of source) {
      if (parser) parser.feed(decoder.decode(chunk, { stream: true }))
      else if (!response.ok) errorBody += decoder.decode(chunk, { stream: true })
      yield chunk
    }
    if (errorBody) observe(errorBody + decoder.decode())
  }
}

async function forwardResponse(req, res, session, childSignal) {
  const disconnect = new AbortController()
  res.once('close', () => disconnect.abort())
  const signal = AbortSignal.any([disconnect.signal, childSignal, session])
  if (session !== getChatGptInferenceSession()) throw new Error(CHATGPT_REAUTH_REQUIRED_ERROR)
  const accessToken = await getChatGptAccessToken()
  signal.throwIfAborted()
  if (session !== getChatGptInferenceSession()) throw new Error(CHATGPT_REAUTH_REQUIRED_ERROR)

  const headers = new Headers({
    authorization: 'Bearer ' + accessToken,
    originator: CHATGPT_APP_NAME,
  })
  for (const [name, value] of Object.entries(req.headers)) {
    if (['accept', 'content-type', 'content-encoding', 'user-agent', 'openai-beta',
      'session_id', 'conversation_id', 'traceparent', 'tracestate'].includes(name) ||
      name.startsWith('x-codex-') || name === 'x-client-request-id') {
      headers.set(name, value)
    }
  }

  // Codex sets stream=true and store=false for this HTTP Responses provider.
  // Preserve its payload (including any compression), and stream SSE with backpressure.
  const response = await fetch(OPENAI_RESOURCE + '/responses', {
    method: 'POST', headers, body: req, duplex: 'half', redirect: 'error', signal,
  })
  for (const [name, value] of response.headers) {
    if (['content-type', 'cache-control', 'x-request-id', 'retry-after', 'openai-model'].includes(name) ||
        name.startsWith('x-codex-') || name.startsWith('x-ratelimit-')) {
      res.setHeader(name, value)
    }
  }
  res.writeHead(response.status)
  if (!response.body) return res.end()
  await pipeline(response.body, usageObserver(response, session), res, { signal })
}

async function listen(session) {
  const children = new Map()
  const server = http.createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== '/v1/responses') {
      return sendError(res, 404, 'Unknown endpoint.')
    }
    const child = children.get(req.headers.authorization)
    if (!child || req.headers.host !== '127.0.0.1:' + server.address()?.port) {
      return sendError(res, 401, 'Unauthorized request.')
    }
    void forwardResponse(req, res, session, child.signal).catch(error => {
      if (error.message === CHATGPT_USAGE_LIMIT_MESSAGE) {
        sendError(res, 429, CHATGPT_USAGE_LIMIT_MESSAGE, limitCode)
      } else if (error.message === CHATGPT_REAUTH_REQUIRED_ERROR) {
        sendError(res, 401, CHATGPT_REAUTH_REQUIRED_ERROR)
      } else {
        sendError(res, 502, 'Unable to reach ChatGPT.')
      }
    })
  })

  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const close = () => {
    children.clear()
    server.close()
    server.closeAllConnections()
  }
  if (session.aborted) {
    close()
    session.throwIfAborted()
  }
  session.addEventListener('abort', close, { once: true })

  return {
    baseUrl: 'http://127.0.0.1:' + server.address().port + '/v1',
    authorizeChild() {
      session.throwIfAborted()
      const capability = randomBytes(32).toString('base64url')
      const child = new AbortController()
      children.set('Bearer ' + capability, child)
      return {
        capability,
        revoke() {
          children.delete('Bearer ' + capability)
          child.abort()
        },
      }
    },
  }
}

export function getChatGptResponsesProxy(session) {
  session.throwIfAborted()
  if (!servers.has(session)) {
    servers.set(session, listen(session).catch(error => {
      servers.delete(session)
      throw error
    }))
  }
  return servers.get(session)
}
