import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

import {
  buildInvokePayload,
  marbleInvokeContracts,
} from '../../electron/ipc-contracts.mjs'

const require = createRequire(import.meta.url)

function loadPickerModel() {
  const source = readFileSync(
    new URL(
      '../../src/components/talk-mode/integration-picker-model.ts',
      import.meta.url,
    ),
    'utf8',
  )
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2023,
    },
  })
  const module = { exports: {} }
  const evaluate = new Function('require', 'module', 'exports', outputText)
  evaluate(require, module, module.exports)
  return module.exports
}

function integration(toolkitSlug, connectionStatus = 'not_connected') {
  return {
    toolkitSlug,
    name: toolkitSlug.toUpperCase(),
    description: `${toolkitSlug} integration`,
    logoUrl: `https://logos.example.com/${toolkitSlug}`,
    connectionStatus,
  }
}

test('Composio catalog IPC carries search and an opaque cursor', () => {
  const contract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'composio:list-integrations',
  )

  assert.ok(contract)
  assert.deepEqual(
    buildInvokePayload(contract, [
      {
        search: 'Google Sheets',
        cursor: 'page+cursor',
      },
    ]),
    {
      search: 'Google Sheets',
      cursor: 'page+cursor',
    },
  )
  assert.deepEqual(
    contract.inputSchema.parse({ search: ' Notion ' }),
    { search: 'Notion' },
  )
  assert.deepEqual(
    contract.outputSchema.parse({
      integrations: [
        {
          toolkitSlug: 'notion',
          name: 'Notion',
          description: 'Search Notion.',
          logoUrl: 'https://logos.example.com/notion',
        },
      ],
      nextCursor: 'next-page',
    }).nextCursor,
    'next-page',
  )
  assert.throws(() =>
    contract.outputSchema.parse({ integrations: [], nextCursor: '' }),
  )
})

test('toolkit categories keep the supplied display counts', () => {
  const model = loadPickerModel()

  assert.equal(model.COMPOSIO_TOOLKIT_TOTAL_COUNT, 1052)
  assert.equal(model.COMPOSIO_TOOLKIT_CATEGORIES.length, 20)
  assert.deepEqual(model.COMPOSIO_TOOLKIT_CATEGORIES[0], {
    id: 'developer-tools-devops',
    name: 'Developer Tools & DevOps',
    count: 130,
  })
  assert.deepEqual(model.COMPOSIO_TOOLKIT_CATEGORIES.at(-1), {
    id: 'advertising-marketing',
    name: 'Advertising & Marketing',
    count: 20,
  })
})

test('static category catalog contains display-safe toolkit definitions', () => {
  const model = loadPickerModel()
  const catalogSource = readFileSync(
    new URL(
      '../../src/components/talk-mode/composio-category-catalog.json',
      import.meta.url,
    ),
    'utf8',
  )
  const catalog = JSON.parse(catalogSource)

  assert.deepEqual(
    catalog.categories.map((category) => category.id),
    model.COMPOSIO_TOOLKIT_CATEGORIES.map((category) => category.id),
  )
  assert.ok(catalog.categories.every((category) => category.toolkitSlugs.length > 0))
  assert.ok(catalog.allToolkitSlugs.length > 900)
  assert.ok(
    catalog.allToolkitSlugs.every((toolkitSlug) => catalog.integrations[toolkitSlug]),
  )
  assert.ok(
    catalog.categories.every((category) =>
      category.toolkitSlugs.every((toolkitSlug) => catalog.integrations[toolkitSlug]),
    ),
  )
  assert.ok(
    catalog.categories
      .find((category) => category.id === 'developer-tools-devops')
      .toolkitSlugs.includes('github'),
  )
  assert.equal(catalogSource.includes('ak_'), false)
  assert.equal(catalogSource.includes('auth_schemes'), false)
})

test('static catalog searches inside the selected category', () => {
  const model = loadPickerModel()
  const catalog = JSON.parse(
    readFileSync(
      new URL(
        '../../src/components/talk-mode/composio-category-catalog.json',
        import.meta.url,
      ),
      'utf8',
    ),
  )

  const educationCategory = catalog.categories.find(
    (category) => category.id === 'education-lms',
  )
  assert.equal(educationCategory.toolkitSlugs.includes('github'), false)

  const categoryGithubResults = model.selectStaticCatalogIntegrations(
    catalog,
    'education-lms',
    'github',
    'usage',
  )
  assert.deepEqual(categoryGithubResults, [])

  const globalGithubResults = model.selectStaticCatalogIntegrations(
    catalog,
    null,
    'github',
    'usage',
  )
  assert.ok(
    globalGithubResults.some(
      (integration) => integration.toolkitSlug === 'github',
    ),
  )
  assert.ok(
    globalGithubResults.every((integration) =>
      [
        integration.toolkitSlug,
        integration.name,
        integration.description,
      ].some((value) => value.toLowerCase().includes('github')),
    ),
  )

  const alphabeticalEducationResults = model.selectStaticCatalogIntegrations(
    catalog,
    'education-lms',
    '',
    'alphabetically',
  )
  assert.deepEqual(
    alphabeticalEducationResults.map((integration) => integration.name),
    alphabeticalEducationResults
      .map((integration) => integration.name)
      .toSorted((left, right) => left.localeCompare(right)),
  )
})

test('Composio connection IPC uses startup sync and focused reads', () => {
  const listContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'composio:list-connections',
  )
  const stateContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'composio:read-connection-state',
  )
  const copyLinkContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'composio:copy-link',
  )
  const disconnectContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'composio:disconnect',
  )
  const syncContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'composio:sync-session',
  )
  const startupSyncContract = marbleInvokeContracts.find(
    (candidate) => candidate.channel === 'composio:read-startup-sync',
  )

  assert.equal(listContract, undefined)
  assert.ok(stateContract)
  assert.ok(copyLinkContract)
  assert.ok(disconnectContract)
  assert.ok(syncContract)
  assert.ok(startupSyncContract)
  assert.deepEqual(buildInvokePayload(stateContract, ['notion']), {
    toolkitSlug: 'notion',
  })
  assert.deepEqual(
    stateContract.outputSchema.parse({
      toolkitSlug: 'notion',
      connectionStatus: 'connecting',
    }),
    { toolkitSlug: 'notion', connectionStatus: 'connecting' },
  )
  assert.deepEqual(buildInvokePayload(copyLinkContract, ['notion']), {
    toolkitSlug: 'notion',
  })
  assert.deepEqual(
    disconnectContract.outputSchema.parse({
      configured: false,
      mcpPath: null,
      toolkitSlugs: [],
      connections: [],
      toolkitSlug: 'notion',
      connectionStatus: 'not_connected',
    }),
    {
      configured: false,
      mcpPath: null,
      toolkitSlugs: [],
      connections: [],
      toolkitSlug: 'notion',
      connectionStatus: 'not_connected',
    },
  )
  assert.throws(() =>
    disconnectContract.outputSchema.parse({
      configured: false,
      mcpPath: null,
      toolkitSlugs: [],
      connections: [],
      toolkitSlug: 'notion',
      connectionStatus: 'not_connected',
      mcpError: null,
    }),
  )
  assert.equal(syncContract.renderer.method, 'syncManagedComposioSession')
  assert.equal(
    startupSyncContract.renderer.method,
    'readComposioStartupSync',
  )
  assert.deepEqual(
    startupSyncContract.outputSchema.parse({
      configured: true,
      toolkitSlugs: ['notion'],
      connections: [
        { toolkitSlug: 'notion', connectionStatus: 'connected' },
      ],
      error: null,
    }),
    {
      configured: true,
      toolkitSlugs: ['notion'],
      connections: [
        { toolkitSlug: 'notion', connectionStatus: 'connected' },
      ],
      error: null,
    },
  )
  assert.deepEqual(
    copyLinkContract.outputSchema.parse({
      toolkitSlug: 'notion',
      createdNewLink: true,
    }),
    { toolkitSlug: 'notion', createdNewLink: true },
  )
})

test('a live Composio update wins over an older startup result', async () => {
  const { subscribeToComposioStartupSync } = loadPickerModel()
  let listener
  const updates = []
  const api = {
    onComposioStartupSyncFinished(callback) {
      listener = callback
      return () => { listener = null }
    },
    async readComposioStartupSync() {
      listener({ connections: [integration('gmail', 'connected')] })
      return { connections: [] }
    },
  }

  const stop = subscribeToComposioStartupSync(api, (event) => updates.push(event), assert.fail)
  await Promise.resolve()
  assert.deepEqual(updates, [{ connections: [integration('gmail', 'connected')] }])
  stop()
  assert.equal(listener, null)
})

test('removing the Composio key ignores an outstanding startup read', async () => {
  const { subscribeToComposioStartupSync } = loadPickerModel()
  const updates = []
  const api = {
    onComposioStartupSyncFinished: () => () => {},
    readComposioStartupSync: async () => ({ connections: [integration('gmail', 'connected')] }),
  }
  const stop = subscribeToComposioStartupSync(api, (event) => updates.push(event), assert.fail)
  stop()
  await Promise.resolve()
  assert.deepEqual(updates, [])
})

test('an optimistic connection replaces only its toolkit row', () => {
  const model = loadPickerModel()
  const current = [
    integration('gmail', 'connected'),
    integration('notion', 'connecting'),
  ]

  assert.deepEqual(
    model.upsertConnection(
      current,
      integration('notion', 'connected'),
    ).map((item) => [item.toolkitSlug, item.connectionStatus]),
    [
      ['gmail', 'connected'],
      ['notion', 'connected'],
    ],
  )
})

test('connected Composio integrations become ordinary Talk tool groups', () => {
  const model = loadPickerModel()
  const groups = model.buildConnectedComposioToolGroups([
    {
      ...integration('gmail', 'connected'),
      name: 'Gmail',
      description: 'Read and send email.',
    },
    integration('github', 'connecting'),
    integration('slack', 'expired'),
  ])

  assert.deepEqual(groups, [
    {
      id: 'composio_toolkit_gmail',
      name: 'Gmail',
      iconUrl: 'https://logos.example.com/gmail',
      color: '#7aacca',
      tools: [
        {
          name: 'gmail',
          displayName: 'Gmail',
          description: 'Read and send email.',
          examples: [],
        },
      ],
    },
  ])
  assert.equal(
    model.getComposioToolGroupId('linear'),
    'composio_toolkit_linear',
  )
})

test('polling keeps a locally started connection through not connected', async () => {
  const model = loadPickerModel()
  const current = [integration('notion', 'connecting')]
  let syncCalled = false

  const result = await model.reconcilePolledConnection(
    current,
    { toolkitSlug: 'notion', connectionStatus: 'not_connected' },
    async () => {
      syncCalled = true
      return true
    },
  )

  assert.equal(result.connections, current)
  assert.equal(result.keepPolling, true)
  assert.equal(syncCalled, false)
})

test('polling commits connected only after synchronization succeeds', async () => {
  const model = loadPickerModel()
  const current = [integration('notion', 'connecting')]
  const state = { toolkitSlug: 'notion', connectionStatus: 'connected' }
  const attempted = []

  const failed = await model.reconcilePolledConnection(
    current,
    state,
    async (next) => {
      attempted.push(next)
      return false
    },
  )
  const succeeded = await model.reconcilePolledConnection(
    current,
    state,
    async () => true,
  )

  assert.equal(attempted[0][0].connectionStatus, 'connected')
  assert.equal(failed.connections, current)
  assert.equal(failed.keepPolling, true)
  assert.equal(succeeded.connections[0].connectionStatus, 'connected')
  assert.equal(succeeded.keepPolling, false)
})

test('one polling cycle synchronizes multiple completed connections once', async () => {
  const model = loadPickerModel()
  const current = [
    integration('notion', 'connecting'),
    integration('slack', 'connecting'),
  ]
  const synchronized = []

  const result = await model.reconcilePolledConnections(
    current,
    [
      { toolkitSlug: 'notion', connectionStatus: 'connected' },
      { toolkitSlug: 'slack', connectionStatus: 'connected' },
    ],
    async (next) => {
      synchronized.push(next)
      return true
    },
  )

  assert.equal(synchronized.length, 1)
  assert.deepEqual(
    synchronized[0].map((item) => [item.toolkitSlug, item.connectionStatus]),
    [
      ['notion', 'connected'],
      ['slack', 'connected'],
    ],
  )
  assert.deepEqual(result.connections, synchronized[0])
})
