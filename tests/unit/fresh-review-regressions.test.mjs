import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'

const appSource = await readFile(
  new URL('../../src/App.tsx', import.meta.url),
  'utf8',
)
const customMcpPanelSource = await readFile(
  new URL('../../src/components/talk-mode/custom-mcp-panel.tsx', import.meta.url),
  'utf8',
)

async function importMcpConfig() {
  const source = stripTypeScriptTypes(
    await readFile(
      new URL('../../src/lib/mcp-config.ts', import.meta.url),
      'utf8',
    ),
    { mode: 'strip' },
  )
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
}

test('task-card metadata updates compose with newer Codex event state', () => {
  const callbackStart = appSource.indexOf(
    'const updatePersistedTalkTaskCardMetadata = useCallback',
  )
  const callbackEnd = appSource.indexOf(
    'const updatePersistedTalkTaskCardLayout = useCallback',
    callbackStart,
  )
  const callbackSource = appSource.slice(callbackStart, callbackEnd)

  assert.match(callbackSource, /setTalkRuns\(\(current\) =>/)
  assert.match(callbackSource, /setRuns\(\(current\) =>/)
  assert.doesNotMatch(callbackSource, /updateRunLabels\(talkRunsRef\.current\)/)
  assert.doesNotMatch(callbackSource, /updateRunLabels\(runsRef\.current\)/)
})

test('Custom MCP credentials are replay-masked and display-redacted', async () => {
  const { redactMcpUrlCredentials } = await importMcpConfig()

  assert.match(customMcpPanelSource, /data-ph-mask/)
  assert.equal(
    redactMcpUrlCredentials(
      'https://example.com/mcp?token=secret&workspace=marble',
    ),
    'https://example.com/mcp?token=[hidden]&workspace=marble',
  )
  assert.equal(
    redactMcpUrlCredentials('https://mcp.zapier.com/api/mcp/s/secret-value/mcp'),
    'https://mcp.zapier.com/api/mcp/s/[hidden]/mcp',
  )
})

test('canceling sign-in after an MCP edit keeps the edited server', () => {
  const editMarker = customMcpPanelSource.indexOf(
    'setEditedServerAwaitingLoginName(originalName ? name : null)',
  )
  const addMarker = customMcpPanelSource.indexOf(
    'const added = await onAdd',
    editMarker,
  )

  assert.ok(editMarker >= 0)
  assert.ok(addMarker > editMarker)
  assert.match(
    customMcpPanelSource,
    /busyAction === `add:\$\{server\.name\}` &&[\s\S]*?editedServerAwaitingLoginName !== server\.name/,
  )
})
