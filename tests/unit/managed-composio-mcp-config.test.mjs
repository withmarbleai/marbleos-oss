import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildManagedComposioMcpConfigEdit,
  buildManagedComposioMcpServerConfig,
} from '../../electron/managed-composio-mcp-config.mjs'

test('managed Composio MCP config declares local authorization', () => {
  assert.deepEqual(
    buildManagedComposioMcpServerConfig('http://127.0.0.1:4321/token/composio/mcp'),
    {
      url: 'http://127.0.0.1:4321/token/composio/mcp',
      http_headers: {
        Authorization: 'Bearer marble-local-gateway',
      },
    },
  )
})

test('managed Composio MCP config uses the owned server name', () => {
  const url = 'http://127.0.0.1:4321/token/composio/mcp'

  assert.deepEqual(buildManagedComposioMcpConfigEdit(url), {
    keyPath: 'mcp_servers.marble_managed_composio',
    value: buildManagedComposioMcpServerConfig(url),
    mergeStrategy: 'replace',
  })
})

test('removing the project key removes the managed MCP server from Codex', () => {
  assert.deepEqual(buildManagedComposioMcpConfigEdit(null), {
    keyPath: 'mcp_servers.marble_managed_composio',
    value: null,
    mergeStrategy: 'replace',
  })
})
