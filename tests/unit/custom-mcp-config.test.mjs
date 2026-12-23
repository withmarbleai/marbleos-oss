import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildCustomMcpServerConfig,
  buildCustomMcpServerConfigEdit,
  buildCustomMcpServerSummary,
  buildRemoveMcpServerConfigEdit,
  buildUpsertCustomMcpServerConfigEdits,
  requireValidMcpServerName,
} from '../../electron/custom-mcp-config.mjs'

test('builds a remote MCP config edit for Codex app-server', () => {
  const input = {
    name: 'granola',
    transport: 'streamable_http',
    url: 'https://mcp.granola.ai/mcp',
    bearerToken: 'granola-token',
    startupTimeoutSec: 9.9,
    toolTimeoutSec: 30,
  }

  assert.deepEqual(buildCustomMcpServerConfigEdit(input), {
    keyPath: 'mcp_servers.granola',
    value: {
      url: 'https://mcp.granola.ai/mcp',
      http_headers: {
        Authorization: 'Bearer granola-token',
      },
      startup_timeout_sec: 9,
      tool_timeout_sec: 30,
    },
    mergeStrategy: 'replace',
  })
})

test('keeps environment-backed bearer auth for Marble-managed servers', () => {
  assert.deepEqual(
    buildCustomMcpServerConfig({
      transport: 'streamable_http',
      url: 'https://example.com/mcp',
      bearerTokenEnvVar: 'EXAMPLE_MCP_TOKEN',
    }),
    {
      url: 'https://example.com/mcp',
      bearer_token_env_var: 'EXAMPLE_MCP_TOKEN',
    },
  )
})

test('builds a local MCP config without invalid argument or env values', () => {
  assert.deepEqual(
    buildCustomMcpServerConfig({
      transport: 'stdio',
      command: '/opt/marble/node',
      args: ['server.mjs', 3, '--stdio'],
      env: {
        API_KEY: 'secret',
        INVALID: 42,
      },
      startupTimeoutSec: 0,
    }),
    {
      command: '/opt/marble/node',
      args: ['server.mjs', '--stdio'],
      env: {
        API_KEY: 'secret',
      },
      startup_timeout_sec: 1,
    },
  )
})

test('removes one MCP server by clearing its app-server config path', () => {
  assert.deepEqual(buildRemoveMcpServerConfigEdit('team_server'), {
    keyPath: 'mcp_servers.team_server',
    value: null,
    mergeStrategy: 'replace',
  })
})

test('renames an MCP server in one config batch', () => {
  assert.deepEqual(
    buildUpsertCustomMcpServerConfigEdits(
      {
        name: 'github-work',
        transport: 'streamable_http',
        url: 'https://api.githubcopilot.com/mcp/',
        bearerToken: 'preserved-token',
      },
      'github',
    ),
    [
      {
        keyPath: 'mcp_servers.github-work',
        value: {
          url: 'https://api.githubcopilot.com/mcp/',
          http_headers: {
            Authorization: 'Bearer preserved-token',
          },
        },
        mergeStrategy: 'replace',
      },
      {
        keyPath: 'mcp_servers.github',
        value: null,
        mergeStrategy: 'replace',
      },
    ],
  )
})

test('preserves the renderer MCP summary shape after app-server writes', () => {
  assert.deepEqual(
    buildCustomMcpServerSummary({
      name: 'public-docs',
      transport: 'streamable_http',
      url: 'https://developers.openai.com/mcp',
    }),
    {
      name: 'public-docs',
      enabled: true,
      disabled_reason: null,
      transport: {
        type: 'streamable_http',
        url: 'https://developers.openai.com/mcp',
        bearer_token_env_var: null,
        http_headers: null,
        env_http_headers: null,
      },
      startup_timeout_sec: null,
      tool_timeout_sec: null,
      auth_status: null,
      enabled_tools: null,
      disabled_tools: null,
    },
  )
})

test('keeps the MCP server-name validation contract', () => {
  assert.doesNotThrow(() => requireValidMcpServerName('server-1_ok'))
  assert.throws(
    () => requireValidMcpServerName('server.with.dot'),
    /Use letters, numbers/,
  )
  assert.throws(
    () => buildRemoveMcpServerConfigEdit('server with spaces'),
    /Use letters, numbers/,
  )
})

test('rejects unknown MCP transports', () => {
  assert.throws(
    () => buildCustomMcpServerConfig({ transport: 'socket' }),
    /Unsupported MCP transport/,
  )
})
