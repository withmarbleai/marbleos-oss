#!/usr/bin/env node

import fs from 'node:fs'
import http from 'node:http'
import { randomUUID } from 'node:crypto'

const port = Number.parseInt(process.env.PORT || '9999', 10)
const logPath = process.env.LOG_PATH || '/tmp/codex-openai-shape-harness.jsonl'
const responseText =
  process.env.RESPONSE_TEXT ||
  'Harness reply. This server captured the Codex request and returned a synthetic Responses API stream.'
const responseMode = process.env.RESPONSE_MODE || 'text'

function appendLog(entry) {
  const line = `${JSON.stringify({ ts: new Date().toISOString(), ...entry })}\n`
  fs.appendFileSync(logPath, line, 'utf8')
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

function sseWrite(res, event) {
  res.write(`event: ${event.type}\n`)
  res.write(`data: ${JSON.stringify(event)}\n\n`)
}

function buildResponseBase(model) {
  const now = Math.floor(Date.now() / 1000)
  return {
    id: `resp_${randomUUID().replace(/-/g, '')}`,
    object: 'response',
    created_at: now,
    status: 'in_progress',
    completed_at: null,
    error: null,
    incomplete_details: null,
    instructions: null,
    max_output_tokens: null,
    model: model || 'claude-proxy-test',
    output: [],
    parallel_tool_calls: true,
    previous_response_id: null,
    reasoning: {
      effort: null,
      summary: null,
    },
    store: false,
    temperature: 1,
    text: {
      format: {
        type: 'text',
      },
    },
    tool_choice: 'auto',
    tools: [],
    top_p: 1,
    truncation: 'disabled',
    usage: null,
    user: null,
    metadata: {},
  }
}

function hasFunctionCallOutput(input) {
  if (!Array.isArray(input)) {
    return false
  }

  return input.some((item) => {
    if (!item || typeof item !== 'object') {
      return false
    }

    if (item.type === 'function_call_output') {
      return true
    }

    if (Array.isArray(item.content)) {
      return item.content.some((part) => part?.type === 'function_call_output')
    }

    return false
  })
}

function hasMcpCallResult(input) {
  if (!Array.isArray(input)) {
    return false
  }

  return input.some((item) => {
    if (!item || typeof item !== 'object') {
      return false
    }

    if (item.type !== 'mcp_call') {
      return false
    }

    return (
      item.status === 'completed' ||
      item.status === 'failed' ||
      item.output != null ||
      item.error != null
    )
  })
}

async function handleResponses(req, res) {
  const { raw, json } = await readJsonBody(req)

  appendLog({
    kind: 'request',
    method: req.method,
    url: req.url,
    headers: req.headers,
    raw,
    json,
  })

  const base = buildResponseBase(json?.model)
  const messageId = `msg_${randomUUID().replace(/-/g, '')}`
  const functionCallId = `fc_${randomUUID().replace(/-/g, '')}`
  const callId = `call_${randomUUID().replace(/-/g, '')}`
  const mcpItemId = `mcp_${randomUUID().replace(/-/g, '')}`
  const mcpToolName = process.env.MCP_TOOL_NAME || 'google_maps_scraper'
  const mcpServerLabel = process.env.MCP_SERVER_LABEL || 'marble_curated_apps'
  const namespace = process.env.TOOL_NAMESPACE || 'mcp__marble_curated_apps__'
  const mcpArguments =
    process.env.MCP_ARGUMENTS ||
    JSON.stringify({
      searchTerm: 'coffee',
      location: 'San Francisco, California, USA',
      maxResults: 1,
    })
  const finalMessage = {
    id: messageId,
    type: 'message',
    status: 'completed',
    role: 'assistant',
    content: [
      {
        type: 'output_text',
        text: responseText,
        annotations: [],
      },
    ],
  }

  if (!json?.stream) {
    if (responseMode === 'tool-call-once' && !hasFunctionCallOutput(json?.input)) {
      sendJson(res, 200, {
        ...base,
        status: 'completed',
        completed_at: Math.floor(Date.now() / 1000),
        output: [
          {
            id: functionCallId,
            type: 'function_call',
            call_id: callId,
            name: 'update_plan',
            arguments: JSON.stringify({
              plan: [
                { step: 'Probe request shape', status: 'completed' },
                { step: 'Return tool output', status: 'completed' },
              ],
            }),
          },
        ],
        usage: {
          input_tokens: 1,
          output_tokens: 1,
          output_tokens_details: {
            reasoning_tokens: 0,
          },
          total_tokens: 2,
        },
    })
      return
    }

    if (responseMode === 'namespace-function-call-once' && !hasFunctionCallOutput(json?.input)) {
      sendJson(res, 200, {
        ...base,
        status: 'completed',
        completed_at: Math.floor(Date.now() / 1000),
        output: [
          {
            id: functionCallId,
            type: 'function_call',
            call_id: callId,
            name: mcpToolName,
            namespace,
            arguments: mcpArguments,
          },
        ],
        usage: {
          input_tokens: 1,
          output_tokens: 1,
          output_tokens_details: {
            reasoning_tokens: 0,
          },
          total_tokens: 2,
        },
      })
      return
    }

    if (responseMode === 'mcp-call-once' && !hasMcpCallResult(json?.input)) {
    sendJson(res, 200, {
      ...base,
      status: 'completed',
      completed_at: Math.floor(Date.now() / 1000),
      output: [
        {
          id: mcpItemId,
          type: 'mcp_call',
          name: mcpToolName,
          server_label: mcpServerLabel,
          arguments: mcpArguments,
          status: 'in_progress',
        },
      ],
      usage: {
        input_tokens: 1,
        output_tokens: 1,
        output_tokens_details: {
          reasoning_tokens: 0,
        },
        total_tokens: 2,
      },
    })
    return
  }

  sendJson(res, 200, {
    ...base,
      status: 'completed',
      completed_at: Math.floor(Date.now() / 1000),
      output: [finalMessage],
      usage: {
        input_tokens: 1,
        output_tokens: 1,
        output_tokens_details: {
          reasoning_tokens: 0,
        },
        total_tokens: 2,
      },
    })
    return
  }

  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
  })

  let sequenceNumber = 1
  const next = (event) => sseWrite(res, { ...event, sequence_number: sequenceNumber++ })

  if (responseMode === 'tool-call-once' && !hasFunctionCallOutput(json?.input)) {
    const argumentsText = JSON.stringify({
      explanation: 'Harness-triggered tool call.',
      plan: [
        { step: 'Probe request shape', status: 'completed' },
        { step: 'Return tool output', status: 'completed' },
      ],
    })

    next({
      type: 'response.created',
      response: base,
    })
    next({
      type: 'response.in_progress',
      response: base,
    })
    next({
      type: 'response.output_item.added',
      output_index: 0,
      item: {
        id: functionCallId,
        type: 'function_call',
        call_id: callId,
        name: 'update_plan',
        arguments: '',
      },
    })

    for (const delta of argumentsText.match(/.{1,24}/g) || []) {
      next({
        type: 'response.function_call_arguments.delta',
        item_id: functionCallId,
        output_index: 0,
        delta,
      })
    }

    next({
      type: 'response.function_call_arguments.done',
      item_id: functionCallId,
      output_index: 0,
      name: 'update_plan',
      arguments: argumentsText,
    })
    next({
      type: 'response.output_item.done',
      output_index: 0,
      item: {
        id: functionCallId,
        type: 'function_call',
        call_id: callId,
        name: 'update_plan',
        arguments: argumentsText,
      },
    })
    next({
      type: 'response.completed',
      response: {
        ...base,
        status: 'completed',
        completed_at: Math.floor(Date.now() / 1000),
        output: [
          {
            id: functionCallId,
            type: 'function_call',
            call_id: callId,
            name: 'update_plan',
            arguments: argumentsText,
          },
        ],
        usage: {
          input_tokens: 1,
          output_tokens: 1,
          output_tokens_details: {
            reasoning_tokens: 0,
          },
          total_tokens: 2,
        },
      },
    })

    res.write('data: [DONE]\n\n')
    res.end()
    return
  }

  if (responseMode === 'namespace-function-call-once' && !hasFunctionCallOutput(json?.input)) {
    next({
      type: 'response.created',
      response: base,
    })
    next({
      type: 'response.in_progress',
      response: base,
    })
    next({
      type: 'response.output_item.added',
      output_index: 0,
      item: {
        id: functionCallId,
        type: 'function_call',
        call_id: callId,
        name: mcpToolName,
        namespace,
        arguments: '',
      },
    })

    for (const delta of mcpArguments.match(/.{1,24}/g) || []) {
      next({
        type: 'response.function_call_arguments.delta',
        item_id: functionCallId,
        output_index: 0,
        delta,
      })
    }

    next({
      type: 'response.function_call_arguments.done',
      item_id: functionCallId,
      output_index: 0,
      name: mcpToolName,
      arguments: mcpArguments,
    })
    next({
      type: 'response.output_item.done',
      output_index: 0,
      item: {
        id: functionCallId,
        type: 'function_call',
        call_id: callId,
        name: mcpToolName,
        namespace,
        arguments: mcpArguments,
      },
    })
    next({
      type: 'response.completed',
      response: {
        ...base,
        status: 'completed',
        completed_at: Math.floor(Date.now() / 1000),
        output: [
          {
            id: functionCallId,
            type: 'function_call',
            call_id: callId,
            name: mcpToolName,
            namespace,
            arguments: mcpArguments,
          },
        ],
        usage: {
          input_tokens: 1,
          output_tokens: 1,
          output_tokens_details: {
            reasoning_tokens: 0,
          },
          total_tokens: 2,
        },
      },
    })

    res.write('data: [DONE]\n\n')
    res.end()
    return
  }

  if (responseMode === 'mcp-call-once' && !hasMcpCallResult(json?.input)) {
    next({
      type: 'response.created',
      response: base,
    })
    next({
      type: 'response.in_progress',
      response: base,
    })
    next({
      type: 'response.output_item.added',
      output_index: 0,
      item: {
        id: mcpItemId,
        type: 'mcp_call',
        name: mcpToolName,
        server_label: mcpServerLabel,
        arguments: '',
        status: 'in_progress',
      },
    })

    for (const delta of mcpArguments.match(/.{1,24}/g) || []) {
      next({
        type: 'response.mcp_call_arguments.delta',
        item_id: mcpItemId,
        output_index: 0,
        delta,
      })
    }

    next({
      type: 'response.mcp_call_arguments.done',
      item_id: mcpItemId,
      output_index: 0,
      arguments: mcpArguments,
    })
    next({
      type: 'response.output_item.done',
      output_index: 0,
      item: {
        id: mcpItemId,
        type: 'mcp_call',
        name: mcpToolName,
        server_label: mcpServerLabel,
        arguments: mcpArguments,
        status: 'in_progress',
      },
    })
    next({
      type: 'response.completed',
      response: {
        ...base,
        status: 'completed',
        completed_at: Math.floor(Date.now() / 1000),
        output: [
          {
            id: mcpItemId,
            type: 'mcp_call',
            name: mcpToolName,
            server_label: mcpServerLabel,
            arguments: mcpArguments,
            status: 'in_progress',
          },
        ],
        usage: {
          input_tokens: 1,
          output_tokens: 1,
          output_tokens_details: {
            reasoning_tokens: 0,
          },
          total_tokens: 2,
        },
      },
    })

    res.write('data: [DONE]\n\n')
    res.end()
    return
  }

  next({
    type: 'response.created',
    response: base,
  })
  next({
    type: 'response.in_progress',
    response: base,
  })
  next({
    type: 'response.output_item.added',
    output_index: 0,
    item: {
      id: messageId,
      type: 'message',
      status: 'in_progress',
      role: 'assistant',
      content: [],
    },
  })
  next({
    type: 'response.content_part.added',
    item_id: messageId,
    output_index: 0,
    content_index: 0,
    part: {
      type: 'output_text',
      text: '',
      annotations: [],
    },
  })

  for (const delta of responseText.split(/(\s+)/).filter(Boolean)) {
    next({
      type: 'response.output_text.delta',
      item_id: messageId,
      output_index: 0,
      content_index: 0,
      delta,
    })
  }

  next({
    type: 'response.output_text.done',
    item_id: messageId,
    output_index: 0,
    content_index: 0,
    text: responseText,
  })
  next({
    type: 'response.content_part.done',
    item_id: messageId,
    output_index: 0,
    content_index: 0,
    part: {
      type: 'output_text',
      text: responseText,
      annotations: [],
    },
  })
  next({
    type: 'response.output_item.done',
    output_index: 0,
    item: finalMessage,
  })
  next({
    type: 'response.completed',
    response: {
      ...base,
      status: 'completed',
      completed_at: Math.floor(Date.now() / 1000),
      output: [finalMessage],
      usage: {
        input_tokens: 1,
        output_tokens: 1,
        output_tokens_details: {
          reasoning_tokens: 0,
        },
        total_tokens: 2,
      },
    },
  })

  res.write('data: [DONE]\n\n')
  res.end()
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/healthz') {
      sendJson(res, 200, { ok: true })
      return
    }

    if (req.method === 'GET' && req.url === '/v1/models') {
      appendLog({
        kind: 'request',
        method: req.method,
        url: req.url,
        headers: req.headers,
      })
      sendJson(res, 200, {
        object: 'list',
        data: [
          {
            id: 'claude-proxy-test',
            object: 'model',
            created: 0,
            owned_by: 'anthropic-proxy',
          },
        ],
      })
      return
    }

    if (req.method === 'POST' && req.url === '/v1/responses') {
      await handleResponses(req, res)
      return
    }

    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      const { raw, json } = await readJsonBody(req)
      appendLog({
        kind: 'request',
        method: req.method,
        url: req.url,
        headers: req.headers,
        raw,
        json,
      })
      sendJson(res, 200, {
        id: `chatcmpl_${randomUUID().replace(/-/g, '')}`,
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: json?.model || 'claude-proxy-test',
        choices: [
          {
            index: 0,
            finish_reason: 'stop',
            message: {
              role: 'assistant',
              content: responseText,
            },
          },
        ],
        usage: {
          prompt_tokens: 1,
          completion_tokens: 1,
          total_tokens: 2,
        },
      })
      return
    }

    sendJson(res, 404, {
      error: {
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
  })
  console.log(`codex-openai-shape-harness listening on http://127.0.0.1:${port}`)
  console.log(`logging requests to ${logPath}`)
})
