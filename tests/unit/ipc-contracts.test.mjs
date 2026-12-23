import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildInvokePayload,
  marbleEventContracts,
  marbleInvokeContracts,
} from '../../electron/ipc-contracts.mjs'

test('writeClipboardText IPC contract serializes text payloads', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:write-clipboard-text',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'writeClipboardText')
  assert.deepEqual(buildInvokePayload(contract, ['https://example.com/report.csv']), {
    text: 'https://example.com/report.csv',
  })
  assert.deepEqual(contract.inputSchema.parse({ text: 'cell value' }), {
    text: 'cell value',
  })
  assert.throws(() => contract.inputSchema.parse({ text: 42 }))
})

test('ChatGPT model IPC accepts server-provided slugs and rejects empty input', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:set-chatgpt-model',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'setChatGptModel')
  for (const model of ['example-model', 'another-model']) {
    assert.deepEqual(contract.inputSchema.parse(buildInvokePayload(contract, [model])), { model })
  }
  assert.throws(() => contract.inputSchema.parse({ model: '' }))
})

test('optional workspace reads can return null for a missing file', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'workspace:read-file-if-present',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'readFileIfPresent')
  assert.equal(contract.renderer.returnType, 'Promise<FileContents | null>')
  assert.deepEqual(buildInvokePayload(contract, ['marble-output/report.txt']), {
    relativePath: 'marble-output/report.txt',
  })
})

test('custom widget question IPC carries semantic selections and visible result', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:ask-talk-custom-widget',
  )
  const input = {
    runId: '58d537a1-0921-4b40-a1bb-66334304aa04',
    widgetName: 'Agent discussions',
    instructions: 'Find useful agent discussions.',
    connections: [
      {
        id: '__builtin_web_search',
        name: 'Google Search',
        mcpServerName: null,
      },
    ],
    result: {
      display: 'feed',
      updatedAt: '2026-08-21T12:00:00.000Z',
      items: [
        {
          source: 'Hacker News',
          title: 'A useful agent workflow',
          summary: null,
          url: 'https://news.ycombinator.com/item?id=123',
          publishedAt: null,
          metrics: [],
          actions: ['Summarize item', 'List practical uses'],
        },
      ],
    },
    selections: [{ kind: 'feed-item', itemIndex: 0 }],
    history: [],
    question: 'Why is this relevant?',
  }

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'askTalkCustomWidget')
  assert.deepEqual(buildInvokePayload(contract, [input]), input)
  assert.equal(contract.inputSchema.safeParse(input).success, true)
  assert.deepEqual(contract.outputSchema.parse({ answer: 'It is relevant.' }), {
    answer: 'It is relevant.',
  })
})

test('custom widget builder IPC carries a temporary thread and turn inputs', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) =>
      candidate.channel === 'app:run-talk-custom-widget-builder-turn',
  )
  const input = {
    runId: '9f711bc3-8ccb-42ba-b33c-cb5997f832cb',
    threadId: null,
    message: 'Show recent AI discussions.',
    fileContext: null,
    attachments: [],
  }

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'runTalkCustomWidgetBuilderTurn')
  assert.deepEqual(buildInvokePayload(contract, [input]), input)
  assert.equal(contract.inputSchema.safeParse(input).success, true)
  assert.equal(
    contract.outputSchema.safeParse({
      runId: input.runId,
      threadId: 'thread-123',
      assistantMessage: 'I will show recent AI discussions.',
    }).success,
    true,
  )
})

test('custom widget capture IPC accepts a visible pixel rectangle', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) =>
      candidate.channel === 'app:capture-talk-custom-widget-preview',
  )
  const input = {
    runId: '9f711bc3-8ccb-42ba-b33c-cb5997f832cb',
    x: 10,
    y: 20,
    width: 300,
    height: 240,
  }

  assert.ok(contract)
  assert.deepEqual(buildInvokePayload(contract, [input]), input)
  assert.equal(contract.inputSchema.safeParse(input).success, true)
  assert.equal(
    contract.inputSchema.safeParse({ ...input, width: 0 }).success,
    false,
  )
})

test('custom widget recommendation IPC carries sample-only recommendation state', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:recommend-talk-custom-widgets',
  )
  const input = {
    runId: '9f711bc3-8ccb-42ba-b33c-cb5997f832cb',
    connectedConnections: [],
    catalogTemplates: [
      {
        id: 'shopify-sales-today',
        name: 'Shopify sales today',
        description: "Keep today's sales visible.",
        connectionNames: ['Shopify'],
        featured: true,
        searchTerms: ['shopify', 'sales', 'today'],
        instructions: 'Show one value labeled Sales today.',
        display: 'numbers',
        sources: [{ kind: 'composio', toolkitSlug: 'shopify' }],
        sampleResult: {
          display: 'numbers',
          updatedAt: '2026-01-01T00:00:00.000Z',
          groups: [
            {
              title: 'Today',
              values: [
                {
                  label: 'Sales today',
                  value: '$2,840',
                  actions: ['Show included orders', 'Explain sales total'],
                },
              ],
            },
          ],
        },
      },
    ],
    threadId: null,
    recommendations: [],
    message: 'I keep checking Shopify revenue.',
  }

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'recommendTalkCustomWidgets')
  assert.deepEqual(buildInvokePayload(contract, [input]), input)
  assert.equal(contract.inputSchema.safeParse(input).success, true)
  assert.equal(
    contract.outputSchema.safeParse({
      runId: input.runId,
      threadId: 'recommendation-thread',
      assistantMessage: 'Which revenue period matters most to you?',
    }).success,
    true,
  )
})

test('task card layout IPC accepts an optional destination board', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) =>
      candidate.channel === 'app:update-talk-mode-task-card-layout',
  )
  const input = {
    workspaceRoot: '/tmp/workspace',
    cardId: 'task-1',
    x: 320,
    y: 180,
    minimized: false,
    boardId: 'board-2',
  }

  assert.ok(contract)
  assert.deepEqual(contract.inputSchema.parse(input), input)
  assert.throws(() =>
    contract.inputSchema.parse({ ...input, boardId: '' }),
  )
})

test('ChatGPT sign-in accepts new or existing accounts and only returns the login ID', () => {
  const login = marbleInvokeContracts.find((contract) => contract.channel === 'codex:start-chatgpt-login')
  const logout = marbleInvokeContracts.find((contract) => contract.channel === 'codex:sign-out-chatgpt')
  assert.equal(login.inputSchema.parse(buildInvokePayload(login, [])), undefined)
  const input = { clientId: 'saved-account' }
  assert.deepEqual(login.inputSchema.parse(buildInvokePayload(login, [input])), input)
  assert.throws(() => login.inputSchema.parse({ clientId: '' }))
  assert.deepEqual(
    login.outputSchema.parse({ loginId: 'login-1', authUrl: 'https://example.com' }),
    { loginId: 'login-1' },
  )
  assert.deepEqual(logout.outputSchema.parse({ revoked: false }), { revoked: false })
})

test('ChatGPT login retry exposes a no-argument renderer method', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'codex:retry-chatgpt-login',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'retryCodexChatGptLogin')
  assert.deepEqual(contract.renderer.args, [])
  assert.deepEqual(buildInvokePayload(contract, []), undefined)
  assert.deepEqual(
    contract.outputSchema.parse({
      authUrl: 'https://chatgpt.com/auth',
      loginId: 'login-2',
    }),
    { loginId: 'login-2' },
  )
})

test('custom HTTP MCP contract accepts detected, browser, and bearer-token authentication', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'codex:add-mcp-server',
  )

  assert.ok(contract)
  assert.deepEqual(
    contract.inputSchema.parse({
      name: 'granola',
      transport: 'streamable_http',
      url: 'https://mcp.granola.ai/mcp',
      authMode: 'oauth',
    }),
    {
      name: 'granola',
      transport: 'streamable_http',
      url: 'https://mcp.granola.ai/mcp',
      authMode: 'oauth',
    },
  )
  assert.equal(
    contract.inputSchema.parse({
      name: 'airtable',
      transport: 'streamable_http',
      url: 'https://mcp.airtable.com/mcp',
      authMode: 'auto',
    }).authMode,
    'auto',
  )
  assert.equal(
    contract.inputSchema.parse({
      name: 'private-server',
      transport: 'streamable_http',
      url: 'https://example.com/mcp',
      authMode: 'bearer_token',
      bearerToken: 'secret-token',
    }).bearerToken,
    'secret-token',
  )
  assert.throws(() =>
    contract.inputSchema.parse({
      name: 'broken-server',
      transport: 'streamable_http',
      url: 'https://example.com/mcp',
      authMode: 'unknown',
    }),
  )
})

test('MCP OAuth cancellation can remove a partially added server', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'codex:cancel-mcp-server-login',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'cancelMcpServerLogin')
  assert.deepEqual(buildInvokePayload(contract, ['worldmonitor', true]), {
    name: 'worldmonitor',
    removeServer: true,
  })
})

test('automatic custom MCP analysis contract exposes supported review data', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'codex:analyze-custom-mcp-url',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'analyzeCustomMcpUrl')
  assert.deepEqual(buildInvokePayload(contract, ['https://example.com/mcp']), {
    url: 'https://example.com/mcp',
  })
  assert.deepEqual(
    contract.outputSchema.parse({
      status: 'ready',
      sourceUrl: 'https://example.com/docs',
      message: 'Marble found a supported setup.',
      displayName: 'Example MCP',
      description: 'Example tools.',
      name: 'example-mcp',
      options: [
        {
          id: 'option-1',
          label: 'Local command',
          description: 'Run the package locally.',
          supported: true,
          unsupportedReason: null,
          credentials: [
            {
              kind: 'env',
              name: 'OPTIONAL_API_KEY',
              label: 'Optional API key',
              requirement: 'optional',
              description: 'Enables an additional documented tool.',
              helpUrl: null,
            },
          ],
          config: {
            transport: 'stdio',
            command: 'npx',
            args: ['-y', '@example/mcp'],
            env: {},
          },
        },
      ],
      recommendedOptionId: 'option-1',
    }).name,
    'example-mcp',
  )
})

test('automatic custom MCP analysis contract excludes ambiguous remote auth', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'codex:analyze-custom-mcp-url',
  )
  assert.ok(contract)

  const buildAnalysis = (authMode) => ({
    status: 'ready',
    sourceUrl: 'https://example.com/docs',
    message: 'Marble found a supported setup.',
    displayName: 'Example MCP',
    description: 'Example tools.',
    name: 'example-mcp',
    options: [
      {
        id: 'option-1',
        label: 'Remote server',
        description: 'Connect to the documented remote server.',
        supported: true,
        unsupportedReason: null,
        credentials: [],
        config: {
          transport: 'streamable_http',
          url: 'https://example.com/mcp',
          authMode,
          accessLevel: 'tool_calls',
          headerName: null,
        },
      },
    ],
    recommendedOptionId: 'option-1',
  })

  assert.equal(contract.outputSchema.parse(buildAnalysis('oauth')).status, 'ready')
  assert.throws(() => contract.outputSchema.parse(buildAnalysis('auto')))
  assert.throws(() => contract.outputSchema.parse(buildAnalysis('unknown')))
})

test('MCP omits credential settings and ChatGPT sign-in tools', () => {
  for (const channel of [
    'app:set-provider-key',
    'app:configure-ai-connection',
    'codex:start-chatgpt-login',
    'codex:retry-chatgpt-login',
    'codex:sign-out-chatgpt',
  ]) {
    const contract = marbleInvokeContracts.find((candidate) => candidate.channel === channel)
    assert.equal(contract.mcp.enabled, false, channel)
  }
})

test('provider keys can be saved and cleared only for supported providers', () => {
  const contract = marbleInvokeContracts.find((candidate) => candidate.channel === 'app:set-provider-key')
  for (const provider of ['apify', 'composio', 'openai', 'claude']) {
    for (const apiKey of ['test-credential', '']) {
      const input = { provider, apiKey }
      assert.deepEqual(contract.inputSchema.parse(buildInvokePayload(contract, [input])), input)
    }
  }
  assert.throws(() => contract.inputSchema.parse({ provider: 'unknown', apiKey: 'test' }))
  assert.throws(() => contract.inputSchema.parse({ provider: 'openai' }))
})

test('Talk direct-run contracts keep metadata separate from the task prompt', () => {
  const generateContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:generate-talk-direct-run-metadata',
  )
  const updateContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:update-talk-mode-task-card-metadata',
  )

  assert.ok(generateContract)
  assert.ok(updateContract)
  assert.deepEqual(
    generateContract.inputSchema.parse({ message: 'Compare the invoices.' }),
    { message: 'Compare the invoices.' },
  )
  assert.throws(() =>
    generateContract.inputSchema.parse({
      message: 'Compare the invoices.',
      prompt: 'A rewritten task prompt.',
    }),
  )
  assert.deepEqual(
    updateContract.inputSchema.parse({
      workspaceRoot: '/tmp/workspace',
      cardId: 'card-1',
      label: 'Compare invoice totals',
      summary: 'Compare invoice totals and identify mismatches.',
    }),
    {
      workspaceRoot: '/tmp/workspace',
      cardId: 'card-1',
      label: 'Compare invoice totals',
      summary: 'Compare invoice totals and identify mismatches.',
    },
  )
})

test('bootstrap IPC exposes provider availability without key values', () => {
  const contract = marbleInvokeContracts.find((candidate) => candidate.channel === 'app:get-bootstrap')
  const providerKeys = { apify: false, composio: true, openai: true, claude: false }
  const payload = {
    appVersion: '0.0.111',
    previousAppVersion: null,
    releaseChannel: 'prod',
    experienceMode: 'talk-beta',
    talkTheme: 'original',
    appearanceMode: 'light',
    talkSurface: 'home',
    talkShowIntroMessage: true,
    talkShowSuggestionPills: true,
    talkShowHoldingWidget: false,
    talkShowMarbleOutputFiles: true,
    sandboxMode: 'workspace-write',
    reasoningEffort: 'medium',
    chatGptModel: null,
    chatGptModels: { choices: [], error: null },
    workspaceRoot: null,
    workspaceName: null,
    codexStatus: {
      available: true,
      path: '/tmp/codex',
      source: 'bundled',
      version: '0.121.0',
      bundledNodePath: '/tmp/node',
      bundledNodeAvailable: true,
    },
    systemInfo: {
      platform: 'darwin',
      arch: 'arm64',
    },
    providerKeys,
    aiConnection: {
      configured: false,
      source: 'none',
      providerId: null,
      authMethod: null,
      providerMode: 'openai',
      label: null,
      hasOpenAiApiKey: true,
      hasClaudeApiKey: false,
      storedOpenAiApiKey: 'test-credential',
      storedClaudeApiKey: null,
      proxyEnabled: false,
      proxyModel: null,
      proxyProviderId: null,
      proxyProviderName: null,
      proxyBaseUrl: null,
    },
    marbleMemory: {
      version: 2,
      global: null,
      byWorkspace: {},
      talkTranscriptGlobal: null,
      talkTranscriptsByWorkspace: {},
    },
    installedCuratedAppIds: [],
    connectedApifyActors: [],
  }

  const result = contract.outputSchema.parse(payload)
  assert.deepEqual(result.providerKeys, providerKeys)
  assert.equal(result.aiConnection.hasOpenAiApiKey, true)
  assert.equal(result.aiConnection.hasClaudeApiKey, false)
  assert.equal('storedOpenAiApiKey' in result.aiConnection, false)
  assert.equal('storedClaudeApiKey' in result.aiConnection, false)
  assert.throws(() => contract.outputSchema.parse({
    ...payload,
    providerKeys: { ...providerKeys, openai: 'test-credential' },
  }))
})

test('appearance mode IPC contract accepts only light and dark', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:set-appearance-mode',
  )

  assert.ok(contract)
  assert.deepEqual(contract.inputSchema.parse({ mode: 'light' }), {
    mode: 'light',
  })
  assert.deepEqual(contract.inputSchema.parse({ mode: 'dark' }), {
    mode: 'dark',
  })
  assert.throws(() => contract.inputSchema.parse({ mode: 'system' }))
})

test('talk mode state IPC contracts carry sqlite-backed task state', () => {
  const loadContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:load-talk-mode-state',
  )
  const saveContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:save-talk-mode-state',
  )
  const clearContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:clear-talk-mode-state',
  )
  const snapshotContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:create-talk-mode-task-snapshot',
  )
  const createBoardContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:create-talk-mode-board',
  )
  const setActiveBoardContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:set-active-talk-mode-board',
  )
  const workspaceRoot = '/tmp/marble-workspace'
  const state = {
    version: 1,
    boards: [
      {
        boardId: 'board-default',
        sortIndex: 0,
        createdAtMs: 1781803200000,
        updatedAtMs: 1781803200000,
      },
    ],
    activeBoardId: 'board-default',
    runs: [
      {
        id: 'run-1',
        threadRootId: 'thread-1',
        workflowLabel: 'Find local leads',
        appId: null,
        filePath: null,
        secondaryFilePath: null,
        fileContextKey: null,
        outputDirectoryRelativePath: 'marble-output/find-local-leads',
        prompt: 'QA_SENTINEL_TALK_PROMPT_RESTART',
        createdAt: '2026-06-18T12:00:00.000Z',
        status: 'running',
        events: [],
      },
    ],
    taskCards: [
      {
        cardId: 'task-1',
        threadRootId: 'thread-1',
        boardId: 'board-default',
        label: 'Find local leads',
        summary: 'Search for relevant leads.',
        prompt: 'QA_SENTINEL_TALK_PROMPT_RESTART',
        toolIds: ['google', '__builtin_spreadsheet'],
        x: 320,
        y: 180,
        createdAtMs: 1781803200000,
        updatedAtMs: 1781803200000,
      },
    ],
    updatedAt: '2026-06-18T12:00:00.000Z',
  }

  assert.ok(loadContract)
  assert.ok(saveContract)
  assert.ok(clearContract)
  assert.ok(snapshotContract)
  assert.ok(createBoardContract)
  assert.ok(setActiveBoardContract)
  assert.equal(loadContract.renderer.method, 'loadTalkModeState')
  assert.equal(saveContract.renderer.method, 'saveTalkModeState')
  assert.equal(clearContract.renderer.method, 'clearTalkModeState')
  assert.equal(
    snapshotContract.renderer.method,
    'createTalkModeTaskSnapshot',
  )
  assert.equal(createBoardContract.renderer.method, 'createTalkModeBoard')
  assert.equal(
    setActiveBoardContract.renderer.method,
    'setActiveTalkModeBoard',
  )
  assert.deepEqual(buildInvokePayload(loadContract, [{ workspaceRoot }]), { workspaceRoot })
  assert.deepEqual(buildInvokePayload(saveContract, [{ workspaceRoot, state }]), {
    workspaceRoot,
    state,
  })
  assert.deepEqual(buildInvokePayload(clearContract, [workspaceRoot]), { workspaceRoot })
  assert.deepEqual(
    buildInvokePayload(createBoardContract, [{ workspaceRoot }]),
    { workspaceRoot },
  )
  assert.deepEqual(
    buildInvokePayload(setActiveBoardContract, [
      { workspaceRoot, boardId: 'board-default' },
    ]),
    { workspaceRoot, boardId: 'board-default' },
  )
  assert.deepEqual(saveContract.inputSchema.parse({ workspaceRoot, state }), {
    workspaceRoot,
    state,
  })
  assert.deepEqual(loadContract.outputSchema.parse({ state }), { state })
  assert.deepEqual(loadContract.outputSchema.parse({ state: null }), { state: null })
  const completedRun = {
    ...state.runs[0],
    status: 'completed',
    exitCode: 0,
  }
  const card = { ...state.taskCards[0] }
  delete card.cardId
  assert.deepEqual(
    snapshotContract.inputSchema.parse({
      workspaceRoot,
      runs: [completedRun],
      card,
    }),
    {
      workspaceRoot,
      runs: [completedRun],
      card,
    },
  )
  assert.throws(() =>
    snapshotContract.inputSchema.parse({
      workspaceRoot,
      runs: [state.runs[0]],
      card,
    }),
  )
  assert.throws(() =>
    saveContract.inputSchema.parse({
      workspaceRoot,
      state: {
        ...state,
        version: 2,
      },
    }),
  )
})

test('classic task storage IPC contracts carry SQLite row writes', () => {
  const upsertContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:upsert-classic-task-run',
  )
  const deleteContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:delete-task-thread-runs',
  )
  const workspaceRoot = '/tmp/marble-workspace'
  const run = {
    id: 'run-1',
    threadRootId: 'thread-1',
    workflowLabel: 'Find local leads',
    appId: null,
    filePath: null,
    secondaryFilePath: null,
    fileContextKey: null,
    outputDirectoryRelativePath: 'marble-output/find-local-leads',
    prompt: 'QA_SENTINEL_CLASSIC_PROMPT',
    createdAt: '2026-06-30T12:00:00.000Z',
    status: 'completed',
    exitCode: 0,
    events: [{ type: 'session.complete', success: true, exitCode: 0 }],
  }
  assert.ok(upsertContract)
  assert.ok(deleteContract)
  assert.equal(upsertContract.renderer.method, 'upsertClassicTaskRun')
  assert.equal(deleteContract.renderer.method, 'deleteTaskThreadRuns')
  assert.deepEqual(
    buildInvokePayload(upsertContract, [{ workspaceRoot, run }]),
    { workspaceRoot, run },
  )
  assert.deepEqual(
    buildInvokePayload(deleteContract, [{ workspaceRoot, threadRootId: run.threadRootId }]),
    { workspaceRoot, threadRootId: run.threadRootId },
  )
  assert.deepEqual(upsertContract.inputSchema.parse({ workspaceRoot, run }), {
    workspaceRoot,
    run,
  })
  assert.deepEqual(deleteContract.inputSchema.parse({
    workspaceRoot,
    threadRootId: run.threadRootId,
  }), {
    workspaceRoot,
    threadRootId: run.threadRootId,
  })
  assert.equal(
    marbleInvokeContracts.some(
      (candidate) => candidate.channel === 'app:resolve-classic-task-storage',
    ),
    false,
  )
})

test('talk files output visibility IPC contract serializes the selected visibility', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:set-talk-show-marble-output-files',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'setTalkShowMarbleOutputFiles')
  assert.deepEqual(buildInvokePayload(contract, [false]), {
    show: false,
  })
  assert.deepEqual(contract.inputSchema.parse({ show: true }), {
    show: true,
  })
  assert.throws(() => contract.inputSchema.parse({ show: 'false' }))
})

test('talk Holding visibility IPC contract serializes the selected visibility', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:set-talk-show-holding-widget',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'setTalkShowHoldingWidget')
  assert.deepEqual(buildInvokePayload(contract, [false]), {
    show: false,
  })
  assert.deepEqual(contract.inputSchema.parse({ show: true }), {
    show: true,
  })
  assert.throws(() => contract.inputSchema.parse({ show: 'false' }))
})

test('main window focus IPC contracts expose Electron focus state', () => {
  const invokeContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:get-main-window-focus-state',
  )
  const eventContract = marbleEventContracts.find(
    (candidate) => candidate.channel === 'app:main-window-focus-changed',
  )

  assert.ok(invokeContract)
  assert.ok(eventContract)
  assert.equal(invokeContract.renderer.method, 'getMainWindowFocusState')
  assert.equal(eventContract.renderer.method, 'onMainWindowFocusChanged')
  assert.deepEqual(buildInvokePayload(invokeContract, []), undefined)
  assert.deepEqual(invokeContract.outputSchema.parse({ focused: false }), {
    focused: false,
  })
  assert.deepEqual(eventContract.payloadSchema.parse({ focused: true }), {
    focused: true,
  })
  assert.throws(() => invokeContract.outputSchema.parse({ focused: 'yes' }))
  assert.throws(() => eventContract.payloadSchema.parse({ focused: 'yes' }))
})

test('stop run IPC contract serializes silent stop options', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'codex:stop-run',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'stopCodexRun')
  assert.deepEqual(
    buildInvokePayload(contract, [
      'thread-1',
      { completeSilently: true, finalizeImmediately: true },
    ]),
    {
      id: 'thread-1',
      options: { completeSilently: true, finalizeImmediately: true },
    },
  )
  assert.deepEqual(
    contract.inputSchema.parse({
      id: 'thread-1',
      options: { completeSilently: true, finalizeImmediately: true },
    }),
    {
      id: 'thread-1',
      options: { completeSilently: true, finalizeImmediately: true },
    },
  )
})

test('talk reply IPC contract carries planned task tools and selected chats', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:generate-talk-reply',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'generateTalkModeReply')

  const payload = {
    message: 'Browse TikTok for interior design influencers.',
    history: [{ role: 'user', text: 'I need social research.' }],
    composerMode: 'now',
    holdingDocument: {
      intentionsById: {},
      intentionOrder: [],
    },
    selectedChats: [
      {
        id: 'task-card-1',
        label: 'Prior influencer scan',
        summary: 'Collected accounts from TikTok.',
        status: 'completed',
        latestAssistantOutput: 'Found 12 promising creators.',
        artifactPreviews: [
          {
            path: 'marble-output/influencers/report.md',
            preview: 'Top creators by audience fit.',
          },
        ],
      },
    ],
    selectedTools: [{ id: 'curated_app_tiktok_scraper', name: 'TikTok' }],
    availableTools: [
      {
        id: 'curated_app_tiktok_scraper',
        name: 'TikTok',
        description: 'Finds TikTok videos and creators.',
      },
    ],
    executionTools: [
      {
        serverName: 'marble_tools',
        serverTitle: 'Marble Tools',
        name: 'run_browser_script',
        title: 'Run Browser Script',
        description: 'Load a page and run browser-side JavaScript.',
        inputSchema: {
          type: 'object',
          properties: { url: { type: 'string' } },
        },
      },
    ],
  }

  assert.deepEqual(buildInvokePayload(contract, [payload]), payload)
  assert.deepEqual(contract.inputSchema.parse(payload), payload)
  assert.deepEqual(
    contract.outputSchema.parse({
      source: 'ai',
      requestId: 'talk-request-1',
      reply: 'I set up a TikTok creator search you can review.',
      action: {
        type: 'task',
        task: {
          label: 'TikTok creator search',
          summary: 'Find interior design influencers on TikTok.',
          prompt: 'Search TikTok for interior design influencers and return a spreadsheet.',
          tools: [{ id: 'curated_app_tiktok_scraper', name: 'TikTok' }],
          attachedFiles: [],
        },
      },
    }).action.task.tools,
    [{ id: 'curated_app_tiktok_scraper', name: 'TikTok' }],
  )
})

test('Hallway reply IPC contract exposes the provider request ID', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:generate-hallway-reply',
  )

  assert.ok(contract)
  assert.deepEqual(
    contract.outputSchema.parse({
      source: 'ai',
      requestId: 'hallway-request-1',
      reply: 'I saved that for later.',
      patch: [],
      focusIntentionId: '',
      currentIntentionId: null,
      document: {
        intentionsById: {},
        intentionOrder: [],
      },
    }).requestId,
    'hallway-request-1',
  )
})

test('Holding discussion commit IPC carries prior Talk turns', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:commit-hallway-discussion-turn',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'commitHallwayDiscussionTurn')

  const payload = {
    workspaceRoot: '/workspace',
    priorTurns: [
      { role: 'user', text: 'I want to paint watercolor landscapes.' },
      { role: 'marble', text: 'A daily sketch practice will help.' },
    ],
    userMessage: 'Save learning watercolor fundamentals for later.',
    assistantReply: 'I added it to Holding.',
    action: null,
    taskDraft: null,
    taskContext: null,
  }

  assert.deepEqual(buildInvokePayload(contract, [payload]), payload)
  assert.deepEqual(contract.inputSchema.parse(payload), payload)
  assert.throws(() =>
    contract.inputSchema.parse({
      ...payload,
      priorTurns: [{ role: 'assistant', text: 'Wrong role.' }],
    }),
  )
})

test('talk ambient UI IPC contract serializes module context', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:generate-talk-ambient-ui',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'generateTalkModeAmbientUi')

  const payload = {
    message: 'I want to find online opinions from customers.',
    marbleReply: 'Are you trying to compare communities or find leads first?',
    history: [{ role: 'user', text: 'customer discovery' }],
    selectedTools: [{ id: 'curated_app_reddit', name: 'Reddit' }],
    availableTools: [
      {
        id: 'curated_app_reddit',
        name: 'Reddit',
        description: 'Adds community opinions.',
      },
      {
        id: 'google',
        name: 'Spreadsheet',
      },
    ],
  }

  assert.deepEqual(buildInvokePayload(contract, [payload]), payload)
  assert.deepEqual(contract.inputSchema.parse(payload), payload)
  assert.deepEqual(
    contract.outputSchema.parse({
      source: 'ai',
      modules: {
        tools: {
          shouldUpdate: true,
          orderedIds: ['curated_app_reddit', 'google'],
        },
        suggestions: { shouldUpdate: false, items: [] },
        files: { shouldUpdate: false, items: [] },
      },
    }).modules.tools.orderedIds,
    ['curated_app_reddit', 'google'],
  )
  assert.deepEqual(
    contract.outputSchema.parse({
      source: 'ai',
      modules: {
        tools: {
          shouldUpdate: false,
          orderedIds: [],
        },
        suggestions: {
          shouldUpdate: true,
          items: [
            {
              text: 'Search Reddit communities',
              toolId: 'curated_app_reddit',
            },
          ],
        },
        files: { shouldUpdate: false, items: [] },
      },
    }).modules.suggestions.items,
    [{ text: 'Search Reddit communities', toolId: 'curated_app_reddit' }],
  )
})

test('duplicateWorkspace IPC contract serializes source folder', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'workspace:duplicate',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'duplicateWorkspace')
  assert.deepEqual(
    buildInvokePayload(contract, ['/tmp/source-workspace', 'Source Copy']),
    {
      sourceWorkspaceRoot: '/tmp/source-workspace',
      suggestedName: 'Source Copy',
    },
  )
  assert.deepEqual(
    contract.inputSchema.parse({
      sourceWorkspaceRoot: '/tmp/source-workspace',
      suggestedName: 'Source Copy',
    }),
    {
      sourceWorkspaceRoot: '/tmp/source-workspace',
      suggestedName: 'Source Copy',
    },
  )
})

test('workspace picker IPC contracts expose managed workspace list and select', () => {
  const listContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'workspace:list',
  )
  const selectContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'workspace:select',
  )

  assert.ok(listContract)
  assert.equal(listContract.renderer.method, 'listWorkspaces')
  assert.deepEqual(buildInvokePayload(listContract, []), undefined)
  assert.deepEqual(
    listContract.outputSchema.parse([
      {
        name: 'Client Work',
        root: '/tmp/MarbleOS/Workspaces/Client Work',
        modifiedAt: '2026-06-10T12:00:00.000Z',
      },
    ]),
    [
      {
        name: 'Client Work',
        root: '/tmp/MarbleOS/Workspaces/Client Work',
        modifiedAt: '2026-06-10T12:00:00.000Z',
      },
    ],
  )

  assert.ok(selectContract)
  assert.equal(selectContract.renderer.method, 'selectWorkspace')
  assert.deepEqual(buildInvokePayload(selectContract, ['/tmp/workspace']), {
    workspaceRoot: '/tmp/workspace',
  })
  assert.deepEqual(selectContract.inputSchema.parse({ workspaceRoot: '/tmp/workspace' }), {
    workspaceRoot: '/tmp/workspace',
  })
  assert.throws(() => selectContract.inputSchema.parse({ workspaceRoot: 42 }))
})

test('fresh workspace IPC can defer and later start watching', () => {
  const createContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'workspace:create-fresh',
  )
  const startWatchingContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'workspace:start-watching-current',
  )

  assert.ok(createContract)
  assert.equal(createContract.renderer.method, 'createFreshWorkspace')
  assert.deepEqual(
    buildInvokePayload(createContract, [undefined, true]),
    { deferWatcher: true },
  )
  assert.deepEqual(
    createContract.inputSchema.parse({ deferWatcher: true }),
    { deferWatcher: true },
  )

  assert.ok(startWatchingContract)
  assert.equal(startWatchingContract.renderer.method, 'startWatchingCurrentWorkspace')
  assert.deepEqual(buildInvokePayload(startWatchingContract, []), undefined)
})

test('openWorkspace IPC contract serializes picker default location', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'workspace:open',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'openWorkspace')
  assert.deepEqual(buildInvokePayload(contract, ['documents']), {
    defaultLocation: 'documents',
  })
  assert.deepEqual(buildInvokePayload(contract, ['managedWorkspaces']), {
    defaultLocation: 'managedWorkspaces',
  })
  assert.deepEqual(contract.inputSchema.parse({}), {})
  assert.throws(() =>
    contract.inputSchema.parse({ defaultLocation: 'legacyDocuments' }),
  )
})

test('showWorkspacePathInFolder IPC contract serializes workspace paths', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'workspace:show-item-in-folder',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'showWorkspacePathInFolder')
  assert.deepEqual(buildInvokePayload(contract, ['marble-output/report.pdf']), {
    relativePath: 'marble-output/report.pdf',
  })
  assert.deepEqual(contract.inputSchema.parse({ relativePath: 'notes.md' }), {
    relativePath: 'notes.md',
  })
  assert.throws(() => contract.inputSchema.parse({ relativePath: 42 }))
})

test('downloadWorkspaceFile IPC contract serializes workspace paths', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'workspace:download-file',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'downloadWorkspaceFile')
  assert.deepEqual(buildInvokePayload(contract, ['marble-output/report.pdf']), {
    relativePath: 'marble-output/report.pdf',
  })
  assert.deepEqual(contract.inputSchema.parse({ relativePath: 'notes.md' }), {
    relativePath: 'notes.md',
  })
  assert.deepEqual(
    contract.outputSchema.parse({
      relativePath: 'notes.md',
      savedPath: '/tmp/notes.md',
      canceled: false,
    }),
    {
      relativePath: 'notes.md',
      savedPath: '/tmp/notes.md',
      canceled: false,
    },
  )
  assert.throws(() => contract.inputSchema.parse({ relativePath: 42 }))
})

test('startCodexRun IPC carries hidden images, output directory and skill names', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'codex:start-run',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'startCodexRun')

  assert.deepEqual(
    buildInvokePayload(contract, [
      'Do it',
      'run-1',
      'workspace-write',
      'workflow_manual',
      'thread-1',
      ['gmail'],
      'hidden preview context',
      [
        {
          dataUrl: 'data:image/png;base64,aGVsbG8=',
          mimeType: 'image/png',
          width: 1200,
          height: 800,
          byteSize: 5,
          capturedAt: '2026-06-15T00:00:00.000Z',
        },
      ],
      'marble-output/summarize-leads',
      ['spreadsheet'],
    ]),
    {
      prompt: 'Do it',
      requestedRunId: 'run-1',
      sandboxMode: 'workspace-write',
      runMode: 'workflow_manual',
      laneId: 'thread-1',
      builtinGroupIds: ['gmail'],
      hiddenContext: 'hidden preview context',
      hiddenImages: [
        {
          dataUrl: 'data:image/png;base64,aGVsbG8=',
          mimeType: 'image/png',
          width: 1200,
          height: 800,
          byteSize: 5,
          capturedAt: '2026-06-15T00:00:00.000Z',
        },
      ],
      outputDirectoryRelativePath: 'marble-output/summarize-leads',
      requestedSkillNames: ['spreadsheet'],
    },
  )
  assert.deepEqual(
    contract.inputSchema.parse({
      prompt: 'Do it',
      hiddenContext: 'hidden preview context',
      hiddenImages: [{ dataUrl: 'data:image/png;base64,aGVsbG8=', mimeType: 'image/png' }],
    }),
    {
      prompt: 'Do it',
      hiddenContext: 'hidden preview context',
      hiddenImages: [{ dataUrl: 'data:image/png;base64,aGVsbG8=', mimeType: 'image/png' }],
    },
  )
})

test('identifyWorkflowDeleteFiles IPC contract serializes delete scan input', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:identify-workflow-delete-files',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'identifyWorkflowDeleteFiles')
  const input = {
    label: 'Draft User Outreach',
    turns: [
      {
        id: 'run-1',
        prompt: 'Create a report',
        createdAt: '2026-05-21T00:00:00.000Z',
        status: 'completed',
        events: [{ type: 'workspace.diff', diff: '+++ report.md' }],
      },
    ],
    workspaceFiles: [
      {
        name: 'report.md',
        relativePath: 'report.md',
        absolutePath: '/workspace/report.md',
        type: 'file',
        size: 42,
        modifiedAt: '2026-05-21T00:01:00.000Z',
      },
    ],
  }

  assert.deepEqual(buildInvokePayload(contract, [input]), input)
  assert.deepEqual(contract.inputSchema.parse(input), input)
  assert.deepEqual(
    contract.outputSchema.parse({
      source: 'ai',
      files: [
        {
          relativePath: 'report.md',
          confidence: 'high',
          reason: 'The diff created report.md.',
        },
      ],
      model: 'test-model',
      requestId: 'llm_123',
    }),
    {
      source: 'ai',
      files: [
        {
          relativePath: 'report.md',
          confidence: 'high',
          reason: 'The diff created report.md.',
        },
      ],
      model: 'test-model',
      requestId: 'llm_123',
    },
  )
  assert.throws(() =>
    contract.outputSchema.parse({
      source: 'ai',
      files: [{ relativePath: 'report.md', confidence: 'certain', reason: 'bad' }],
    }),
  )
})

test('recommendWorkflowDeleteKeptFiles IPC contract serializes keep input', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'app:recommend-workflow-delete-kept-files',
  )

  assert.ok(contract)
  assert.equal(contract.renderer.method, 'recommendWorkflowDeleteKeptFiles')
  const input = {
    label: 'Draft User Outreach',
    workspaceMemory: {
      workspace: {
        text: 'Keep polished PDFs.',
        updatedAt: '2026-05-21T00:00:00.000Z',
        source: 'manual',
      },
      effectiveText: 'Keep polished PDFs.',
    },
    turns: [
      {
        id: 'run-1',
        prompt: 'Create a final PDF',
        createdAt: '2026-05-21T00:00:00.000Z',
        status: 'completed',
        events: [{ type: 'session.artifact', relativePath: 'marble-output/task/final.pdf' }],
      },
    ],
    candidateFiles: [
      {
        relativePath: 'marble-output/task/final.pdf',
        name: 'final.pdf',
        size: 42,
        modifiedAt: '2026-05-21T00:01:00.000Z',
        reason: 'Stored in this task output folder.',
      },
    ],
  }

  assert.deepEqual(buildInvokePayload(contract, [input]), input)
  assert.deepEqual(contract.inputSchema.parse(input), input)
  assert.deepEqual(
    contract.outputSchema.parse({
      source: 'ai',
      keepFiles: [
        {
          relativePath: 'marble-output/task/final.pdf',
          reason: 'The transcript presents this as the final PDF.',
        },
      ],
      model: 'test-model',
      requestId: 'llm_456',
    }),
    {
      source: 'ai',
      keepFiles: [
        {
          relativePath: 'marble-output/task/final.pdf',
          reason: 'The transcript presents this as the final PDF.',
        },
      ],
      model: 'test-model',
      requestId: 'llm_456',
    },
  )
  assert.throws(() =>
    contract.outputSchema.parse({
      source: 'fallback',
      keepFiles: [],
    }),
  )
})
