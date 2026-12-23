import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const mainSource = readFileSync(
  new URL('../../electron/main.mjs', import.meta.url),
  'utf8',
)

function readHandlerSource(channel, nextChannel) {
  const start = mainSource.indexOf(`  '${channel}':`)
  const end = mainSource.indexOf(`  '${nextChannel}':`, start)

  assert.notEqual(start, -1, `${channel} handler should exist`)
  assert.notEqual(end, -1, `${nextChannel} handler should exist after ${channel}`)

  return mainSource.slice(start, end)
}

test('automatic ambient suggestions send workspace names without file bodies', () => {
  const regularHandler = readHandlerSource(
    'app:generate-workflow-suggestions',
    'app:load-talk-mode-state',
  )
  const ambientHandler = readHandlerSource(
    'app:generate-workflow-ambient-suggestions',
    'app:generate-workflow-toolbar-tooltips',
  )

  assert.doesNotMatch(regularHandler, /maxInputTokensPerFile/)
  assert.doesNotMatch(ambientHandler, /maxInputTokensPerFile/)
  assert.match(
    ambientHandler,
    /const usesAutomaticWorkspaceFiles = requestedFileContexts\.length === 0/,
  )
  assert.match(
    ambientHandler,
    /const helperContext = usesAutomaticWorkspaceFiles\s*\?\s*\{\s*fileContexts: \[\],\s*workspaceContext: undefined,\s*contextFiles: \[\]/,
  )
})
