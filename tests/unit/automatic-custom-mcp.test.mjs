import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import test from 'node:test'

import { isPublicMcpAddress } from '../../electron/custom-mcp-web.mjs'
import {
  analyzeAutomaticCustomMcp,
  fetchMcpDocumentationHtml,
  parseAutomaticCustomMcpResponse,
} from '../../electron/automatic-custom-mcp.mjs'

function buildStdioOption(overrides = {}) {
  return {
    label: 'Local command',
    description: 'Run the documented npm package locally.',
    transport: 'stdio',
    url: '',
    authMode: 'none',
    accessLevel: 'tool_calls',
    headerName: '',
    command: 'npx',
    args: ['-y', '@example/mcp'],
    environment: [],
    credentials: [],
    ...overrides,
  }
}

function buildRemoteOption(overrides = {}) {
  return {
    label: 'Browser sign-in',
    description: 'Authorize access in the browser.',
    transport: 'streamable_http',
    url: 'https://example.com/mcp',
    authMode: 'oauth',
    accessLevel: 'tool_calls',
    headerName: '',
    command: '',
    args: [],
    environment: [],
    credentials: [],
    ...overrides,
  }
}

function pageResponse(text, statusCode = 200, headers = {}) {
  return Object.assign(Readable.from([Buffer.from(text)]), {
    statusCode,
    headers: { 'content-type': 'text/html; charset=utf-8', ...headers },
  })
}

test('fetches documentation directly without carrying authentication headers', async () => {
  const sourceUrl = 'https://example.com/docs'
  const html = '  <h1>Example MCP</h1>  '
  const result = await fetchMcpDocumentationHtml(sourceUrl, {
    request: async (url, options) => {
      assert.equal(url.href, sourceUrl)
      assert.deepEqual(Object.keys(options.headers).sort(), ['Accept', 'Accept-Encoding'])
      return pageResponse(html)
    },
  })
  assert.deepEqual(result, { sourceUrl, html })
})

test('rejects non-public addresses, credentials and local file redirects', async () => {
  for (const address of ['127.0.0.1', '169.254.169.254', '10.0.0.1', '::1', '::ffff:127.0.0.1', 'fc00::1']) {
    assert.equal(isPublicMcpAddress(address), false)
  }
  assert.equal(isPublicMcpAddress('8.8.8.8'), true)
  assert.equal(isPublicMcpAddress('2606:4700:4700::1111'), true)

  for (const location of [
    'https://user:password@example.org',
    'https://[::1]/',
    'https://localhost/',
    'https://0x7f000001/',
    'file:///private',
    'http://192.168.0.1/',
  ]) {
    let requests = 0
    await assert.rejects(
      fetchMcpDocumentationHtml('https://example.com/docs', {
        request: async () => {
          requests++
          return pageResponse('', 302, { location })
        },
      }),
      /public web page/,
    )
    assert.equal(requests, 1)
  }
})

test('rejects empty or oversized pages before model analysis', async () => {
  for (const [text, error] of [
    ['   ', /did not return any readable documentation/],
    ['a'.repeat(2 * 1024 * 1024 + 1), /too large/],
  ]) {
    await assert.rejects(
      fetchMcpDocumentationHtml('https://example.com/docs', {
        request: async () => pageResponse(text),
      }),
      error,
    )
  }
})

test('passes raw HTML to the selected provider and returns the reviewed setup', async () => {
  const html = '<h1>Twitter MCP</h1><pre>Run npx -y @enescinar/twitter-mcp</pre>'
  const finalUrl = 'https://docs.example.org/twitter-mcp?ref=private-reference#section'
  let modelRequest
  let parsedLog
  const result = await analyzeAutomaticCustomMcp(
    { url: 'https://example.com/twitter-mcp' },
    {
      request: async (url) => url.href === finalUrl
        ? pageResponse(html)
        : pageResponse('', 302, { location: finalUrl }),
      requestSuggestionImplementation: async (request) => {
        modelRequest = request
        return {
          requestId: 'request-1',
          assistantText: JSON.stringify({
            status: 'found',
            message: 'Marble found the documented local MCP setup.',
            displayName: 'Twitter MCP',
            serverName: 'twitter-mcp',
            description: 'Post and search for tweets.',
            brandDomain: 'twitter.com',
            options: [
              buildStdioOption({
                args: ['-y', '@enescinar/twitter-mcp'],
              }),
            ],
          }),
        }
      },
      logLlmEventImplementation: (event, payload) => {
        parsedLog = { event, payload }
      },
    },
  )
  assert.equal(modelRequest.user.endsWith(html), true)
  assert.equal(modelRequest.user.includes(new URL(finalUrl).origin), true)
  assert.equal(modelRequest.user.includes('private-reference'), false)
  assert.equal(modelRequest.contextFiles, undefined)
  assert.equal(modelRequest.maxTokens, 32_768)
  assert.deepEqual(
    modelRequest.responseSchema.properties.options.items.properties.authMode.enum,
    ['none', 'oauth', 'user_supplied'],
  )
  assert.equal(result.status, 'ready')
  assert.equal(result.sourceUrl, finalUrl)
  assert.equal(result.brandDomain, 'twitter.com')
  assert.equal(result.options[0].config.command, 'npx')
  assert.equal(parsedLog.event, 'llm.parsed')
  assert.equal(parsedLog.payload.requestId, 'request-1')
  assert.equal(JSON.stringify(parsedLog).includes('private-reference'), false)
})

test('parses a local MCP setup with required credentials', () => {
  assert.deepEqual(
    parseAutomaticCustomMcpResponse(
      {
        status: 'found',
        message: 'Marble found the documented Twitter MCP client configuration.',
        displayName: 'Twitter MCP',
        serverName: 'twitter-mcp',
        description: 'Post and search for tweets.',
        options: [
          buildStdioOption({
            args: ['-y', '@enescinar/twitter-mcp'],
            credentials: [
              {
                kind: 'env',
                name: 'API_KEY',
                label: 'API key',
                requirement: 'required',
                description: 'Authenticates requests to the Twitter API.',
                helpUrl: 'https://developer.twitter.com/en/portal/dashboard',
              },
              {
                kind: 'env',
                name: 'ACCESS_TOKEN',
                label: 'Access token',
                requirement: 'required',
                description: 'Authorizes access to the Twitter account.',
                helpUrl: 'https://developer.twitter.com/en/portal/dashboard',
              },
            ],
          }),
        ],
      },
      'https://mcpservers.org/servers/github-com-enescinr-twitter-mcp',
    ),
    {
      status: 'ready',
      sourceUrl:
        'https://mcpservers.org/servers/github-com-enescinr-twitter-mcp',
      message: 'Marble found the documented Twitter MCP client configuration.',
      displayName: 'Twitter MCP',
      description: 'Post and search for tweets.',
      name: 'twitter-mcp',
      options: [
        {
          id: 'option-1',
          label: 'Local command',
          description: 'Run the documented npm package locally.',
          supported: true,
          unsupportedReason: null,
          credentials: [
            {
              kind: 'env',
              name: 'API_KEY',
              label: 'API key',
              requirement: 'required',
              description: 'Authenticates requests to the Twitter API.',
              helpUrl: 'https://developer.twitter.com/en/portal/dashboard',
            },
            {
              kind: 'env',
              name: 'ACCESS_TOKEN',
              label: 'Access token',
              requirement: 'required',
              description: 'Authorizes access to the Twitter account.',
              helpUrl: 'https://developer.twitter.com/en/portal/dashboard',
            },
          ],
          config: {
            transport: 'stdio',
            command: 'npx',
            args: ['-y', '@enescinar/twitter-mcp'],
            env: {},
          },
        },
      ],
      recommendedOptionId: 'option-1',
    },
  )
})

test('preserves an optional credential and its documented purpose', () => {
  const result = parseAutomaticCustomMcpResponse(
    {
      status: 'found',
      message: 'Transcript extraction works without an API key.',
      displayName: 'YouTube Transcript Server',
      serverName: 'youtube-transcript',
      description: 'Extract transcripts and optionally analyze videos.',
      options: [
        buildStdioOption({
          args: ['-y', '@kimtaeyoon83/mcp-server-youtube-transcript'],
          credentials: [
            {
              kind: 'env',
              name: 'TWELVELABS_API_KEY',
              label: 'TwelveLabs API Key',
              requirement: 'optional',
              description:
                'Enables analyze_video. Transcript extraction works without it.',
              helpUrl: 'https://twelvelabs.io/',
            },
          ],
        }),
      ],
    },
    'https://github.com/kimtaeyoon83/mcp-server-youtube-transcript',
  )

  assert.deepEqual(result.options[0].credentials, [
    {
      kind: 'env',
      name: 'TWELVELABS_API_KEY',
      label: 'TwelveLabs API Key',
      requirement: 'optional',
      description:
        'Enables analyze_video. Transcript extraction works without it.',
      helpUrl: 'https://twelvelabs.io/',
    },
  ])
})

test('keeps World Monitor OAuth separate from its custom API-key header', () => {
  const result = parseAutomaticCustomMcpResponse(
    {
      status: 'found',
      message: 'World Monitor documents OAuth and API-key authentication.',
      displayName: 'World Monitor',
      serverName: 'worldmonitor',
      description: 'Access global intelligence tools.',
      options: [
        buildRemoteOption({
          label: 'World Monitor API key',
          description: 'Authenticate tool calls with the documented API key header.',
          url: 'https://worldmonitor.app/mcp',
          authMode: 'user_supplied',
          headerName: 'X-WorldMonitor-Key',
          credentials: [
            {
              kind: 'http_header',
              name: 'X-WorldMonitor-Key',
              label: 'World Monitor API key',
              requirement: 'required',
              description: 'Authenticates protected World Monitor tool calls.',
              helpUrl: 'https://worldmonitor.app/pro',
            },
          ],
        }),
        buildRemoteOption({
          url: 'https://worldmonitor.app/mcp',
        }),
      ],
    },
    'https://github.com/koala73/worldmonitor',
  )

  assert.equal(result.status, 'ready')
  assert.equal(result.recommendedOptionId, 'option-2')
  assert.equal(result.options[0].config.authMode, 'custom_header')
  assert.equal(result.options[0].config.headerName, 'X-WorldMonitor-Key')
  assert.equal(result.options[0].supported, false)
  assert.match(result.options[0].unsupportedReason, /X-WorldMonitor-Key/)
  assert.equal(result.options[1].config.authMode, 'oauth')
  assert.equal(result.options[1].supported, true)
  assert.equal(
    result.options.some((option) => option.config.authMode === 'bearer_token'),
    false,
  )
})

test('keeps public tool discovery visible but does not install it', () => {
  const result = parseAutomaticCustomMcpResponse(
    {
      status: 'found',
      message: 'The server exposes public discovery and authenticated tool calls.',
      displayName: 'World Monitor',
      serverName: 'worldmonitor',
      description: 'Access global intelligence tools.',
      options: [
        buildRemoteOption({
          label: 'Public tool discovery',
          description: 'List the available tools without authentication.',
          authMode: 'none',
          accessLevel: 'discovery_only',
        }),
      ],
    },
    'https://github.com/koala73/worldmonitor',
  )

  assert.equal(result.recommendedOptionId, null)
  assert.equal(result.options[0].supported, false)
  assert.match(result.options[0].unsupportedReason, /list tools.*cannot run them/i)
})

test('rejects legacy automatic authentication instead of guessing', () => {
  assert.throws(
    () =>
      parseAutomaticCustomMcpResponse(
        {
          status: 'found',
          message: 'Airtable documents its remote MCP endpoint.',
          displayName: 'Airtable MCP Server',
          serverName: 'airtable',
          description: 'Connect Airtable data to agents.',
          options: [
            buildRemoteOption({
              label: 'HTTP MCP Server',
              description: 'Connect to the documented Airtable MCP endpoint.',
              url: 'https://mcp.airtable.com/mcp',
              authMode: 'auto',
              accessLevel: 'unknown',
            }),
          ],
        },
        'https://github.com/airtable/skills',
      ),
    /invalid remote authentication method/,
  )
})

test('does not ask for an invented credential when browser OAuth is documented', () => {
  const result = parseAutomaticCustomMcpResponse(
    {
      status: 'found',
      message: 'The server supports OAuth for tool execution.',
      displayName: 'OAuth MCP',
      serverName: 'oauth-mcp',
      description: 'Example OAuth server.',
      options: [
        buildRemoteOption({
          credentials: [
            {
              kind: 'http_header',
              name: 'oauth',
              label: 'OAuth',
              requirement: 'required',
              description: 'OAuth authentication for tool execution.',
              helpUrl: 'https://example.com/login',
            },
          ],
        }),
      ],
    },
    'https://example.com/docs',
  )

  assert.equal(result.options[0].supported, true)
  assert.deepEqual(result.options[0].credentials, [])
  assert.equal(result.recommendedOptionId, 'option-1')
})

test('preserves an insufficient-documentation result without configuration', () => {
  assert.deepEqual(
    parseAutomaticCustomMcpResponse(
      {
        status: 'insufficient',
        message: 'This page does not contain MCP setup instructions.',
      },
      'https://example.com/project',
    ),
    {
      status: 'insufficient',
      sourceUrl: 'https://example.com/project',
      message: 'This page does not contain MCP setup instructions.',
    },
  )
})

test('maps a documented user-supplied bearer credential to the installer', () => {
  const result = parseAutomaticCustomMcpResponse(
    {
      status: 'found',
      message: 'Marble found a remote MCP server.',
      displayName: 'Remote MCP',
      serverName: 'remote-mcp',
      description: 'Example remote tools.',
      options: [
        buildRemoteOption({
          authMode: 'user_supplied',
          headerName: 'Authorization',
          credentials: [
            {
              kind: 'bearer_token',
              name: 'bearer_token',
              label: 'API token',
              requirement: 'required',
              description: 'Authenticates requests to the remote MCP server.',
              helpUrl: 'https://example.com/tokens',
            },
          ],
        }),
      ],
    },
    'https://example.com/docs',
  )

  assert.equal(result.recommendedOptionId, 'option-1')
  assert.equal(result.options[0].supported, true)
  assert.equal(result.options[0].config.authMode, 'bearer_token')
  assert.deepEqual(result.options[0].credentials, [
    {
      kind: 'bearer_token',
      name: 'bearer_token',
      label: 'API token',
      requirement: 'required',
      description: 'Authenticates requests to the remote MCP server.',
      helpUrl: 'https://example.com/tokens',
    },
  ])
})

test('does not support a user-supplied bearer credential marked optional', () => {
  const result = parseAutomaticCustomMcpResponse(
    {
      status: 'found',
      message: 'Marble found a remote MCP server.',
      displayName: 'Remote MCP',
      serverName: 'remote-mcp',
      description: 'Example remote tools.',
      options: [
        buildRemoteOption({
          authMode: 'user_supplied',
          headerName: 'Authorization',
          credentials: [
            {
              kind: 'bearer_token',
              name: 'bearer_token',
              label: 'API token',
              requirement: 'optional',
              description: 'Authenticates requests.',
              helpUrl: '',
            },
          ],
        }),
      ],
    },
    'https://example.com/docs',
  )

  assert.equal(result.recommendedOptionId, null)
  assert.equal(result.options[0].supported, false)
  assert.match(result.options[0].unsupportedReason, /Authorization header/)
})

test('does not install a named custom header as bearer authentication', () => {
  const result = parseAutomaticCustomMcpResponse(
    {
      status: 'found',
      message: 'World Monitor documents an API-key header.',
      displayName: 'World Monitor',
      serverName: 'worldmonitor',
      description: 'Access global intelligence tools.',
      options: [
        buildRemoteOption({
          label: 'World Monitor API key',
          authMode: 'user_supplied',
          headerName: 'X-WorldMonitor-Key',
          credentials: [
            {
              kind: 'bearer_token',
              name: 'bearer_token',
              label: 'World Monitor API key',
              requirement: 'required',
              description: 'Authenticates protected tool calls.',
              helpUrl: 'https://worldmonitor.app/pro',
            },
          ],
        }),
      ],
    },
    'https://github.com/koala73/worldmonitor',
  )

  assert.equal(result.recommendedOptionId, null)
  assert.equal(result.options[0].supported, false)
  assert.match(result.options[0].unsupportedReason, /Authorization header/)
})

test('rejects legacy unknown authentication instead of presenting it', () => {
  assert.throws(
    () =>
      parseAutomaticCustomMcpResponse(
        {
          status: 'found',
          message: 'The server requires an unspecified authentication method.',
          displayName: 'Unknown Auth MCP',
          serverName: 'unknown-auth-mcp',
          description: 'Example server.',
          options: [
            buildRemoteOption({
              authMode: 'unknown',
            }),
          ],
        },
        'https://example.com/docs',
      ),
    /invalid remote authentication method/,
  )
})
