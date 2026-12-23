import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'

const projectRoot = new URL('../../', import.meta.url)

async function importAgentEventProcessing() {
  const userFacingErrorsSource = stripTypeScriptTypes(
    await readFile(new URL('src/lib/user-facing-errors.ts', projectRoot), 'utf8'),
    { mode: 'strip' },
  )
  const userFacingErrorsUrl = `data:text/javascript;base64,${Buffer.from(userFacingErrorsSource).toString('base64')}`

  const resultOutputUrl = new URL('shared/result-output.js', projectRoot).href
  const apifyResultSummaryUrl = new URL('shared/apify-result-summary.js', projectRoot).href
  const reasoningSummaryUrl = new URL('src/lib/reasoning-summary.ts', projectRoot).href
  const curatedApifyAppsUrl = new URL('src/lib/curated-apify-apps.ts', projectRoot).href
  const source = stripTypeScriptTypes(
    await readFile(new URL('src/lib/agent-event-processing.ts', projectRoot), 'utf8'),
    { mode: 'strip' },
  )
    .replace('../../shared/result-output.js', resultOutputUrl)
    .replace('../../shared/apify-result-summary.js', apifyResultSummaryUrl)
    .replace('./reasoning-summary', reasoningSummaryUrl)
    .replace('./curated-apify-apps', curatedApifyAppsUrl)
    .replace('./user-facing-errors', userFacingErrorsUrl)
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`

  return import(moduleUrl)
}

const { processAgentStreamEvents } = await importAgentEventProcessing()

function startedSearchEvent() {
  return {
    type: 'agent.output',
    parsed: {
      type: 'item.started',
      item: {
        id: 'search-1',
        type: 'web_search',
        query: 'MarbleOS',
        status: 'in_progress',
      },
    },
  }
}

test('marks an open web search failed when the session errors', () => {
  const items = processAgentStreamEvents([
    startedSearchEvent(),
    { type: 'session.error', message: 'Network unavailable.' },
  ])

  assert.deepEqual(items[0], {
    kind: 'web-search-call',
    callId: 'search-1',
    actionType: null,
    query: 'MarbleOS',
    queries: [],
    url: null,
    urls: [],
    pattern: null,
    success: false,
    error: 'Network unavailable.',
    running: false,
  })
})

test('marks an open web search failed when the session completes unsuccessfully', () => {
  const items = processAgentStreamEvents([
    startedSearchEvent(),
    { type: 'session.complete', exitCode: 1, success: false },
  ])

  assert.equal(items[0].kind, 'web-search-call')
  assert.equal(items[0].success, false)
  assert.equal(items[0].error, 'Run ended before this operation completed.')
  assert.equal(items[0].running, false)
})

test('preserves a completed web search as successful', () => {
  const items = processAgentStreamEvents([
    startedSearchEvent(),
    {
      type: 'agent.output',
      parsed: {
        type: 'item.completed',
        item: {
          id: 'search-1',
          type: 'web_search',
          query: 'MarbleOS',
          status: 'completed',
        },
      },
    },
    { type: 'session.complete', exitCode: 0, success: true },
  ])

  assert.equal(items[0].kind, 'web-search-call')
  assert.equal(items[0].success, true)
  assert.equal(items[0].error, null)
  assert.equal(items[0].running, false)
})

test('preserves a failed app-server MCP status without a separate error', () => {
  const items = processAgentStreamEvents([
    {
      type: 'agent.output',
      parsed: {
        method: 'item/completed',
        params: {
          item: {
            id: 'mcp-1',
            type: 'mcpToolCall',
            server: 'marble_tools',
            tool: 'show_file',
            arguments: { path: 'missing.pdf' },
            result: {
              content: [{ type: 'text', text: 'File not found.' }],
              isError: true,
            },
            error: null,
            status: 'failed',
          },
        },
      },
    },
  ])

  assert.equal(items[0].kind, 'mcp-tool-call')
  assert.equal(items[0].failed, true)
  assert.equal(items[0].error == null, true)
  assert.equal(items[0].running, false)
})

test('presents app-server dynamic tools in the normal tool-call stream', () => {
  const items = processAgentStreamEvents([
    {
      type: 'agent.output',
      parsed: {
        method: 'item/completed',
        params: {
          item: {
            id: 'dynamic-1',
            type: 'dynamicToolCall',
            tool: 'replace_active_widget',
            arguments: { widget: { name: 'Campaigns' } },
            contentItems: [{ type: 'inputText', text: 'Updated.' }],
            success: true,
            status: 'completed',
          },
        },
      },
    },
  ])

  assert.equal(items[0].kind, 'mcp-tool-call')
  assert.equal(items[0].callId, 'dynamic-1')
  assert.equal(items[0].server, 'Marble')
  assert.equal(items[0].tool, 'replace_active_widget')
  assert.deepEqual(items[0].arguments, { widget: { name: 'Campaigns' } })
  assert.deepEqual(items[0].result, [
    { type: 'inputText', text: 'Updated.' },
  ])
  assert.equal(items[0].failed, false)
  assert.equal(items[0].running, false)
})
