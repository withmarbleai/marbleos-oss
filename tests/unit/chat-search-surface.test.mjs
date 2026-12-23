import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildChatSearchEntriesForSurface,
  getChatSearchSurface,
} from '../../src/lib/chat-search-surface.ts'

function buildEntry({ id, surface, threadId }) {
  return {
    id,
    surface,
    title: id,
    subtitle: surface,
    status: 'completed',
    activityMs: 1,
    textParts: [{ text: id, target: { threadId } }],
    threadId,
    searchText: id,
    ...(surface === 'talk' ? { talkCardId: `card-${threadId}` } : {}),
  }
}

test('classic chat search uses canvas entries for a shared thread', () => {
  const sharedThreadId = 'thread-shared'
  const canvasEntry = buildEntry({
    id: `canvas:${sharedThreadId}`,
    surface: 'canvas',
    threadId: sharedThreadId,
  })
  const talkEntry = buildEntry({
    id: 'talk:card-shared',
    surface: 'talk',
    threadId: sharedThreadId,
  })

  const surface = getChatSearchSurface({
    chatSearchExperienceOverride: null,
    experienceMode: 'classic',
    talkModeOpen: false,
    workspaceAvailable: true,
  })

  assert.equal(surface, 'canvas')
  assert.deepEqual(
    buildChatSearchEntriesForSurface({
      buildCanvasEntries: () => [canvasEntry],
      buildTalkEntries: () => [talkEntry],
      open: true,
      surface,
    }),
    [canvasEntry],
  )
})

test('talk chat search uses talk entries while Talk is visible', () => {
  const surface = getChatSearchSurface({
    chatSearchExperienceOverride: null,
    experienceMode: 'talk-beta',
    talkModeOpen: true,
    workspaceAvailable: true,
  })

  assert.equal(surface, 'talk')
  assert.deepEqual(
    buildChatSearchEntriesForSurface({
      buildCanvasEntries: () => [
        buildEntry({ id: 'canvas:thread-talk', surface: 'canvas', threadId: 'thread-talk' }),
      ],
      buildTalkEntries: () => [
        buildEntry({ id: 'talk:card-talk', surface: 'talk', threadId: 'thread-talk' }),
      ],
      open: true,
      surface,
    }).map((entry) => entry.id),
    ['talk:card-talk'],
  )
})

test('the first workspace opens directly on the saved Talk surface', () => {
  const state = {
    chatSearchExperienceOverride: null,
    experienceMode: 'talk-beta',
    talkModeOpen: false,
  }
  assert.equal(getChatSearchSurface({ ...state, workspaceAvailable: true }), 'talk')
  assert.equal(getChatSearchSurface({ ...state, workspaceAvailable: false }), 'canvas')
})

test('closed chat search does not build either search index', () => {
  let canvasBuildCount = 0
  let talkBuildCount = 0

  assert.deepEqual(
    buildChatSearchEntriesForSurface({
      buildCanvasEntries: () => {
        canvasBuildCount += 1
        return []
      },
      buildTalkEntries: () => {
        talkBuildCount += 1
        return []
      },
      open: false,
      surface: 'talk',
    }),
    [],
  )
  assert.equal(canvasBuildCount, 0)
  assert.equal(talkBuildCount, 0)
})

test('open chat search builds only the selected surface', () => {
  let canvasBuildCount = 0
  let talkBuildCount = 0

  buildChatSearchEntriesForSurface({
    buildCanvasEntries: () => {
      canvasBuildCount += 1
      return []
    },
    buildTalkEntries: () => {
      talkBuildCount += 1
      return []
    },
    open: true,
    surface: 'talk',
  })

  assert.equal(canvasBuildCount, 0)
  assert.equal(talkBuildCount, 1)
})

test('classic search override keeps saved Talk users in canvas search', () => {
  assert.equal(
    getChatSearchSurface({
      chatSearchExperienceOverride: 'classic',
      experienceMode: 'talk-beta',
      talkModeOpen: false,
      workspaceAvailable: true,
    }),
    'canvas',
  )
})
