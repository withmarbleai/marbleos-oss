#!/usr/bin/env node

import fs from 'node:fs'
import http from 'node:http'
import { randomUUID } from 'node:crypto'

const port = Number.parseInt(process.env.PORT || '9998', 10)
const logPath = process.env.LOG_PATH || '/tmp/anthropic-messages-harness.jsonl'
const responseMode = process.env.RESPONSE_MODE || 'text'
const responseText =
  process.env.RESPONSE_TEXT ||
  'Harness reply. This Anthropic-style server captured the translated request and returned a synthetic Messages stream.'

function appendLog(entry) {
  fs.appendFileSync(logPath, `${JSON.stringify({ ts: new Date().toISOString(), ...entry })}\n`, 'utf8')
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      if (!raw) {
        resolve({ raw: '', json: null })
        return
      }

      try {
        resolve({ raw, json: JSON.parse(raw) })
      } catch (error) {
        reject(new Error(`Invalid JSON body: ${error instanceof Error ? error.message : String(error)}`))
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
  })
  res.end(`${JSON.stringify(payload, null, 2)}\n`)
}

function sseWrite(res, type, payload) {
  res.write(`event: ${type}\n`)
  res.write(`data: ${JSON.stringify({ type, ...payload })}\n\n`)
}

function hasToolResult(messages) {
  if (!Array.isArray(messages)) {
    return false
  }

  return messages.some((message) =>
    Array.isArray(message?.content) &&
    message.content.some((block) => block?.type === 'tool_result'),
  )
}

async function handleMessages(req, res) {
  const { raw, json } = await readJsonBody(req)
  appendLog({
    kind: 'request',
    method: req.method,
    url: req.url,
    headers: req.headers,
    raw,
    json,
  })

  const model = json?.model || 'claude-sonnet-4-20250514'
  const messageId = `msg_${randomUUID().replace(/-/g, '')}`
  const toolUseId = `toolu_${randomUUID().replace(/-/g, '')}`

  if (!json?.stream) {
    sendJson(res, 200, {
      id: messageId,
      type: 'message',
      role: 'assistant',
      model,
      stop_reason: 'end_turn',
      stop_sequence: null,
      content: [
        {
          type: 'text',
          text: responseText,
        },
      ],
      usage: {
        input_tokens: 10,
        output_tokens: 8,
      },
    })
    return
  }

  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
  })

  if (responseMode === 'tool-use-once' && !hasToolResult(json?.messages)) {
    const partialJson = JSON.stringify({
      explanation: 'Anthropic harness-triggered tool call.',
      plan: [
        { step: 'Translate request', status: 'completed' },
        { step: 'Send tool result', status: 'completed' },
      ],
    })

    sseWrite(res, 'message_start', {
      message: {
        id: messageId,
        type: 'message',
        role: 'assistant',
        model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: {
          input_tokens: 10,
          output_tokens: 1,
        },
      },
    })
    sseWrite(res, 'content_block_start', {
      index: 0,
      content_block: {
        type: 'tool_use',
        id: toolUseId,
        name: 'update_plan',
        input: {},
      },
    })
    for (const chunk of partialJson.match(/.{1,24}/g) || []) {
      sseWrite(res, 'content_block_delta', {
        index: 0,
        delta: {
          type: 'input_json_delta',
          partial_json: chunk,
        },
      })
    }
    sseWrite(res, 'content_block_stop', {
      index: 0,
    })
    sseWrite(res, 'message_delta', {
      delta: {
        stop_reason: 'tool_use',
        stop_sequence: null,
      },
      usage: {
        input_tokens: 10,
        output_tokens: 5,
      },
    })
    sseWrite(res, 'message_stop', {})
    res.end()
    return
  }

  sseWrite(res, 'message_start', {
    message: {
      id: messageId,
      type: 'message',
      role: 'assistant',
      model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: {
        input_tokens: 12,
        output_tokens: 1,
      },
    },
  })
  sseWrite(res, 'content_block_start', {
    index: 0,
    content_block: {
      type: 'text',
      text: '',
    },
  })
  for (const chunk of responseText.split(/(\s+)/).filter(Boolean)) {
    sseWrite(res, 'content_block_delta', {
      index: 0,
      delta: {
        type: 'text_delta',
        text: chunk,
      },
    })
  }
  sseWrite(res, 'content_block_stop', {
    index: 0,
  })
  sseWrite(res, 'message_delta', {
    delta: {
      stop_reason: 'end_turn',
      stop_sequence: null,
    },
    usage: {
      input_tokens: 12,
      output_tokens: 16,
    },
  })
  sseWrite(res, 'message_stop', {})
  res.end()
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/healthz') {
      sendJson(res, 200, { ok: true })
      return
    }

    if (req.method === 'POST' && req.url === '/v1/messages') {
      await handleMessages(req, res)
      return
    }

    sendJson(res, 404, {
      error: {
        type: 'not_found_error',
        message: `Unhandled route ${req.method} ${req.url}`,
      },
    })
  } catch (error) {
    appendLog({
      kind: 'error',
      method: req.method,
      url: req.url,
      message: error instanceof Error ? error.message : String(error),
    })
    sendJson(res, 500, {
      error: {
        type: 'proxy_error',
        message: error instanceof Error ? error.message : String(error),
      },
    })
  }
})

server.listen(port, '127.0.0.1', () => {
  appendLog({
    kind: 'startup',
    port,
    logPath,
    responseMode,
  })
  console.log(`anthropic-messages-harness listening on http://127.0.0.1:${port}`)
  console.log(`logging requests to ${logPath}`)
})
