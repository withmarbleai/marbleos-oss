import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildMarbleMemoryForWorkspace,
  sanitizeMarbleMemory,
} from '../../electron/marble-memory-store.mjs'
import { buildMemoryContextSection } from '../../electron/marble-memory-prompt.mjs'

const WORKSPACE_ROOT = '/workspaces/notes'
const LEGACY_TALK_TRANSCRIPTS = `<transcript>
<marble-question>What would you like to do?</marble-question>
<user-response>Create a task that waits for one minute before saying done.</user-response>
</transcript>

<transcript>
<user-response>Send me a reminder tomorrow.</user-response>
</transcript>`

test('memory migration splits legacy Talk transcripts from profile memory', () => {
  const migrated = sanitizeMarbleMemory({
    version: 2,
    global: null,
    byWorkspace: {
      [WORKSPACE_ROOT]: {
        text: LEGACY_TALK_TRANSCRIPTS,
        source: 'manual',
        updatedAt: '2026-06-25T19:38:16.560Z',
      },
    },
  })

  assert.equal(migrated.byWorkspace[WORKSPACE_ROOT], undefined)
  assert.equal(migrated.talkTranscriptsByWorkspace[WORKSPACE_ROOT].text, LEGACY_TALK_TRANSCRIPTS)
})

test('memory migration keeps profile memory editable while moving transcripts to Talk memory', () => {
  const migrated = sanitizeMarbleMemory({
    version: 2,
    global: null,
    byWorkspace: {
      [WORKSPACE_ROOT]: {
        text: `<marble-note>Prefers concise founder research.</marble-note>\n\n${LEGACY_TALK_TRANSCRIPTS}`,
        source: 'manual',
        updatedAt: '2026-06-25T19:38:16.560Z',
      },
    },
  })

  assert.equal(
    migrated.byWorkspace[WORKSPACE_ROOT].text,
    '<marble-note>Prefers concise founder research.</marble-note>',
  )
  assert.doesNotMatch(migrated.byWorkspace[WORKSPACE_ROOT].text, /<transcript>/)
  assert.match(
    migrated.talkTranscriptsByWorkspace[WORKSPACE_ROOT].text,
    /<transcript>/,
  )
})

test('memory formatter keeps profile and Talk transcript sections separate', () => {
  const section = buildMemoryContextSection({
    workspace: {
      text: '<marble-note>Prefers concise founder research.</marble-note>',
      source: 'manual',
      updatedAt: '2026-06-25T19:38:16.560Z',
    },
    talkTranscriptWorkspace: {
      text: LEGACY_TALK_TRANSCRIPTS,
      source: 'manual',
      updatedAt: '2026-06-25T19:38:16.560Z',
    },
  })

  assert.match(section, /WORKSPACE PROFILE MEMORY:/)
  assert.match(section, /WORKSPACE TALK TRANSCRIPT MEMORY:/)
  assert.match(section, /Prefers concise founder research/)
  assert.match(section, /Create a task that waits for one minute before saying done/)
})

test('workspace memory context includes only the active workspace portions', () => {
  const memory = {
    version: 2,
    global: {
      text: '<marble-note>Global profile</marble-note>',
      source: 'manual',
      updatedAt: '2026-06-25T19:38:16.560Z',
    },
    byWorkspace: {
      [WORKSPACE_ROOT]: {
        text: '<marble-note>Workspace profile</marble-note>',
        source: 'manual',
        updatedAt: '2026-06-25T19:38:16.560Z',
      },
    },
    talkTranscriptGlobal: {
      text: '<transcript><user-response>Global talk</user-response></transcript>',
      source: 'manual',
      updatedAt: '2026-06-25T19:38:16.560Z',
    },
    talkTranscriptsByWorkspace: {
      [WORKSPACE_ROOT]: {
        text: '<transcript><user-response>Workspace talk</user-response></transcript>',
        source: 'manual',
        updatedAt: '2026-06-25T19:38:16.560Z',
      },
    },
  }

  const workspaceMemory = buildMarbleMemoryForWorkspace(
    memory,
    WORKSPACE_ROOT,
  )

  assert.equal(workspaceMemory.context.global, null)
  assert.equal(workspaceMemory.context.talkTranscriptGlobal, null)
  assert.match(workspaceMemory.context.workspace.text, /Workspace profile/)
  assert.match(
    workspaceMemory.context.talkTranscriptWorkspace.text,
    /Workspace talk/,
  )
  assert.match(workspaceMemory.context.effectiveText, /Workspace profile/)
  assert.match(workspaceMemory.context.effectiveText, /Workspace talk/)
  assert.doesNotMatch(workspaceMemory.context.effectiveText, /Global profile/)
  assert.doesNotMatch(workspaceMemory.context.effectiveText, /Global talk/)
})
