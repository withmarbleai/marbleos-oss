import assert from 'node:assert/strict'
import path from 'node:path'

import {
  UI_TIMEOUT_MS,
  closeIsolatedElectronApp,
  configureFakeCodex,
  launchIsolatedElectronApp,
  waitForLogEntry,
  waitForMarbleApi,
} from './e2e-app-harness.mjs'

function getTurnStartInputParts(entry) {
  const input = entry?.message?.params?.input
  return Array.isArray(input) ? input : []
}

function getTurnStartText(entry) {
  return getTurnStartInputParts(entry)
    .filter((part) => part?.type === 'text')
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('\n')
}

function getTurnStartImageCount(entry) {
  return getTurnStartInputParts(entry).filter((part) => part?.type === 'image').length
}

function buildAttachedWorkspacePathsContext(relativePath) {
  return [
    'Attached workspace paths:',
    'The user dragged these workspace-relative paths into this workflow turn. Read them from the workspace only if they are useful for the user request.',
    `- ${relativePath}`,
  ].join('\n')
}

let session = null
let runId = ''

try {
  const sentinel = `hidden-context-${Date.now()}`
  const attachedPath = `qa-fixtures/${sentinel}.txt`
  const hiddenContext = buildAttachedWorkspacePathsContext(attachedPath)
  runId = `qa-hidden-context-${sentinel}`

  session = await launchIsolatedElectronApp({
    tempPrefix: 'marble-hidden-context-e2e-',
    fakeCodexOptions: {
      mismatchedTurnStartIds: true,
    },
  })
  await waitForMarbleApi(session.page)
  await configureFakeCodex(session)

  const codexAppServerLogPath = path.join(session.userDataDir, 'logs', 'codex-app-server.log')
  await session.page.evaluate(async (workspaceName) => {
    await window.marble.createFreshWorkspace(workspaceName)
  }, `Hidden Context QA ${sentinel}`)

  const startedAt = new Date(Date.now() - 1000).toISOString()
  const startResult = await session.page.evaluate(
    async ({ prompt, runId: requestedRunId, laneId, hiddenContext: context }) =>
      window.marble.startCodexRun(
        prompt,
        requestedRunId,
        'read-only',
        'workflow_manual',
        laneId,
        undefined,
        context,
      ),
    {
      prompt: `Use the attached workspace path for ${sentinel}.`,
      runId,
      laneId: `qa-lane-${sentinel}`,
      hiddenContext,
    },
  )
  assert.equal(startResult?.runId, runId)

  await waitForLogEntry({
    filePath: session.fakeCodexAppServerLogPath,
    sinceIso: startedAt,
    timeoutMs: UI_TIMEOUT_MS,
    description: 'fake Codex app-server turn/start request',
    predicate: (entry) => entry.event === 'request' && entry.method === 'turn/start',
  })

  const turnStartEntry = await waitForLogEntry({
    filePath: codexAppServerLogPath,
    sinceIso: startedAt,
    timeoutMs: UI_TIMEOUT_MS,
    description: 'Marble outbound turn/start with hidden attached paths',
    predicate: (entry) =>
      entry.direction === 'outbound-request' &&
      entry.message?.method === 'turn/start' &&
      getTurnStartText(entry).includes('Attached workspace paths:') &&
      getTurnStartText(entry).includes(attachedPath),
  })

  const turnStartText = getTurnStartText(turnStartEntry)
  assert.match(turnStartText, /Hidden context:\n/)
  assert.match(turnStartText, /Attached workspace paths:/)
  assert.doesNotMatch(turnStartText, /Composio|composio_toolkit_/)
  assert.match(turnStartText, new RegExp(attachedPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.ok(
    turnStartText.indexOf('Hidden context:') < turnStartText.indexOf('Attached workspace paths:'),
  )
  assert.equal(getTurnStartImageCount(turnStartEntry), 0)

  const turnStartedEntry = await waitForLogEntry({
    filePath: codexAppServerLogPath,
    sinceIso: startedAt,
    timeoutMs: UI_TIMEOUT_MS,
    description: 'Codex active turn notification',
    predicate: (entry) =>
      entry.direction === 'stdout' &&
      entry.raw?.includes('"method":"turn/started"'),
  })
  const activeTurnId = JSON.parse(turnStartedEntry.raw).params.turn.id
  assert.match(activeTurnId, /^fake-active-turn-/)

  await session.page.evaluate(
    async (id) =>
      window.marble.stopCodexRun(id, {
        completeSilently: true,
      }),
    runId,
  )

  const interruptEntry = await waitForLogEntry({
    filePath: codexAppServerLogPath,
    sinceIso: startedAt,
    timeoutMs: UI_TIMEOUT_MS,
    description: 'Codex turn interrupt request',
    predicate: (entry) =>
      entry.direction === 'outbound-request' &&
      entry.message?.method === 'turn/interrupt',
  })
  assert.equal(interruptEntry.message.params.turnId, activeTurnId)
  runId = ''

  console.log(
    JSON.stringify({
      status: 'passed',
      test: 'codex-hidden-context',
      runId: startResult.runId,
      attachedPath,
      outboundTextLength: turnStartText.length,
      hiddenContextIndex: turnStartText.indexOf('Hidden context:'),
      attachedPathsIndex: turnStartText.indexOf('Attached workspace paths:'),
    }),
  )
} finally {
  if (session && runId) {
    await session.page.evaluate(
      async (id) =>
        window.marble.stopCodexRun(id, {
          completeSilently: true,
        }),
      runId,
    ).catch(() => {})
  }
  await closeIsolatedElectronApp(session)
}
