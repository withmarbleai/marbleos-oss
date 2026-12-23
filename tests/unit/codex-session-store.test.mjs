import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildCodexSessionFileName,
  buildCodexSessionFilePrefix,
  buildCodexSessionNamespace,
  buildLegacyProviderScopedCodexSessionNamespace,
} from '../../electron/codex-session-store.mjs'

const BASE_INPUT = {
  codexHome: '/Users/example/Library/Application Support/MarbleOS/codex-home',
  codexProfile: '',
  codexTransport: 'app-server',
}

test('current Codex session namespace ignores provider selection', () => {
  const openAiNamespace = buildCodexSessionNamespace({
    ...BASE_INPUT,
    providerId: 'openai',
    authMethod: 'api_key',
  })
  const chatGptNamespace = buildCodexSessionNamespace({
    ...BASE_INPUT,
    providerId: 'marble',
    authMethod: 'managed',
  })

  assert.equal(openAiNamespace, chatGptNamespace)
})

test('legacy provider-scoped namespace still identifies old session files', () => {
  const openAiNamespace = buildLegacyProviderScopedCodexSessionNamespace({
    ...BASE_INPUT,
    aiConnection: {
      providerId: 'openai',
      authMethod: 'api_key',
      proxyModel: '',
      proxyBaseUrl: '',
    },
  })
  const chatGptNamespace = buildLegacyProviderScopedCodexSessionNamespace({
    ...BASE_INPUT,
    aiConnection: {
      providerId: 'marble',
      authMethod: 'managed',
      proxyModel: '',
      proxyBaseUrl: '',
    },
  })

  assert.notEqual(openAiNamespace, chatGptNamespace)
  assert.notEqual(openAiNamespace, buildCodexSessionNamespace(BASE_INPUT))
})

test('transport remains part of the current session namespace', () => {
  assert.notEqual(
    buildCodexSessionNamespace(BASE_INPUT),
    buildCodexSessionNamespace({
      ...BASE_INPUT,
      codexTransport: 'exec',
    }),
  )
})

test('lane session file names preserve the workspace and namespace prefix', () => {
  const input = {
    workspaceRoot: '/Users/example/workspace',
    namespace: buildCodexSessionNamespace(BASE_INPUT),
    sessionKey: 'workflow-thread:abc',
  }
  const prefix = buildCodexSessionFilePrefix(input)
  const fileName = buildCodexSessionFileName(input)

  assert.equal(fileName.startsWith(prefix), true)
  assert.match(fileName, /^[0-9a-f]{40}-[0-9a-f]{12}-[0-9a-f]{12}\.json$/)
})
