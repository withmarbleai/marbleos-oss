import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import Database from 'better-sqlite3'

import {
  TALK_MODE_STATE_DB_FILE,
  TALK_MODE_STATE_SCHEMA_VERSION,
} from '../../electron/talk-mode-state-store.mjs'
import {
  HALLWAY_INTENTION_DETAILS_TABLE,
  HALLWAY_INTENTION_MOVES_TABLE,
  HALLWAY_INTENTIONS_TABLE,
} from '../../electron/hallway/schema.mjs'
import {
  commitHallwayDiscussionTurn,
  loadHallwayIntentionsDocument,
  saveHallwayIntentionsDocument,
} from '../../electron/hallway/store.mjs'

function buildHallwayDocument() {
  const details = Array.from({ length: 10 }, (_, index) => `Detail ${index + 1}`)
  const moves = Array.from({ length: 13 }, (_, index) => ({
    id: `move-${index + 1}`,
    label: `Move ${index + 1} ${'x'.repeat(80)}`,
    status: index === 0 ? 'completed' : 'pending',
    ...(index === 0
      ? {
          taskCardId: 'task-card-1',
          threadRootId: 'thread-1',
          doingSummary: 'Did useful work.',
          resultSummary: 'Found useful work.',
          resultText: `Full result text ${'r'.repeat(9000)}`,
          completedAt: '2026-07-06T12:00:00.000Z',
          resultViewedAt: '2026-07-06T12:05:00.000Z',
        }
      : {}),
  }))

  return {
    intentionsById: {
      'long-intention': {
        id: 'long-intention',
        title: `Keep a long intention ${'x'.repeat(260)}`,
        dueText: `later this month ${'y'.repeat(180)}`,
        firstMove: `Start with the direct first move ${'z'.repeat(380)}`,
        holdingNote: `Preserve the full context ${'h'.repeat(520)}`,
        details,
        status: 'held',
        moves,
      },
    },
    intentionOrder: ['long-intention'],
  }
}

test('hallway intentions persist to normalized SQLite tables without text or count caps', async () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-hallway-state-'))
  const workspaceRoot = path.join(userDataPath, 'workspace-a')
  const otherWorkspaceRoot = path.join(userDataPath, 'workspace-b')
  const document = buildHallwayDocument()

  try {
    assert.deepEqual(
      await loadHallwayIntentionsDocument({ userDataPath, workspaceRoot }),
      { document: null },
    )

    assert.deepEqual(
      await saveHallwayIntentionsDocument({
        userDataPath,
        workspaceRoot,
        document,
      }),
      { saved: true, document },
    )
    assert.deepEqual(
      await loadHallwayIntentionsDocument({ userDataPath, workspaceRoot }),
      { document },
    )
    assert.deepEqual(
      await loadHallwayIntentionsDocument({
        userDataPath,
        workspaceRoot: otherWorkspaceRoot,
      }),
      { document: null },
    )

    const database = new Database(path.join(userDataPath, TALK_MODE_STATE_DB_FILE))
    try {
      assert.equal(
        Number(database.pragma('user_version', { simple: true })),
        TALK_MODE_STATE_SCHEMA_VERSION,
      )
      assert.equal(
        database.prepare(`SELECT COUNT(*) AS count FROM ${HALLWAY_INTENTIONS_TABLE}`).get().count,
        1,
      )
      assert.equal(
        database
          .prepare(`SELECT COUNT(*) AS count FROM ${HALLWAY_INTENTION_DETAILS_TABLE}`)
          .get().count,
        document.intentionsById['long-intention'].details.length,
      )
      assert.equal(
        database
          .prepare(`SELECT COUNT(*) AS count FROM ${HALLWAY_INTENTION_MOVES_TABLE}`)
          .get().count,
        document.intentionsById['long-intention'].moves.length,
      )
    } finally {
      database.close()
    }

    const emptyDocument = { intentionsById: {}, intentionOrder: [] }
    assert.deepEqual(
      await saveHallwayIntentionsDocument({
        userDataPath,
        workspaceRoot,
        document: emptyDocument,
      }),
      { saved: true, document: emptyDocument },
    )
    assert.deepEqual(
      await loadHallwayIntentionsDocument({ userDataPath, workspaceRoot }),
      { document: emptyDocument },
    )
  } finally {
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('hallway intentions import the legacy JSON store into SQLite', async () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-hallway-state-'))
  const workspaceRoot = path.join(userDataPath, 'workspace-legacy')
  const sourceDocument = buildHallwayDocument()
  const sourceIntention = sourceDocument.intentionsById['long-intention']
  const document = {
    intentionsById: {
      'long-intention': {
        ...sourceIntention,
        moves: sourceIntention.moves.map(({ id, label }) => ({
          id,
          label,
          status: 'pending',
        })),
      },
    },
    intentionOrder: sourceDocument.intentionOrder,
  }

  try {
    fs.writeFileSync(
      path.join(userDataPath, 'hallway-intentions.json'),
      JSON.stringify({
        version: 1,
        byWorkspaceRoot: {
          [workspaceRoot]: document,
        },
      }),
      'utf8',
    )

    assert.deepEqual(
      await loadHallwayIntentionsDocument({ userDataPath, workspaceRoot }),
      { document },
    )

    const database = new Database(path.join(userDataPath, TALK_MODE_STATE_DB_FILE))
    try {
      assert.equal(
        database.prepare(`SELECT COUNT(*) AS count FROM ${HALLWAY_INTENTIONS_TABLE}`).get().count,
        1,
      )
    } finally {
      database.close()
    }
  } finally {
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('a new Holding discussion keeps the Talk turns that led to it once', async () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-hallway-state-'))
  const workspaceRoot = path.join(userDataPath, 'workspace-discussion')
  const intentionId = 'learn-watercolor-fundamentals'
  const document = {
    intentionsById: {
      [intentionId]: {
        id: intentionId,
        title: 'Learn watercolor fundamentals',
        dueText: '',
        firstMove: '',
        holdingNote: 'Practice watercolor before painting a landscape.',
        details: [],
        status: 'held',
        moves: [],
      },
    },
    intentionOrder: [intentionId],
  }
  const taskContext = {
    version: 1,
    capturedAt: '2026-07-14T12:00:00.000Z',
    source: 'holding',
    turns: [],
    files: [],
    tools: [],
    images: [],
    selectedTasks: [],
    holdingIntentionId: intentionId,
  }

  try {
    const created = await commitHallwayDiscussionTurn({
      userDataPath,
      workspaceRoot,
      intentionId,
      priorTurns: [
        { role: 'user', text: 'I want to paint watercolor landscapes.' },
        {
          role: 'marble',
          text: 'A daily sketch practice will help with composition.',
        },
      ],
      userMessage: 'Hold learning watercolor fundamentals for later.',
      assistantReply: 'I added learning watercolor fundamentals to Holding.',
      action: null,
      taskDraft: null,
      taskContext,
      document,
    })

    assert.deepEqual(
      created.discussion.turns.map(({ role, text, action }) => ({
        role,
        text,
        action,
      })),
      [
        {
          role: 'user',
          text: 'I want to paint watercolor landscapes.',
          action: null,
        },
        {
          role: 'marble',
          text: 'A daily sketch practice will help with composition.',
          action: null,
        },
        {
          role: 'user',
          text: 'Hold learning watercolor fundamentals for later.',
          action: null,
        },
        {
          role: 'marble',
          text: 'I added learning watercolor fundamentals to Holding.',
          action: null,
        },
      ],
    )

    const continued = await commitHallwayDiscussionTurn({
      userDataPath,
      workspaceRoot,
      discussionId: created.discussion.id,
      intentionId,
      priorTurns: [
        { role: 'user', text: 'This must not be appended a second time.' },
      ],
      userMessage: '',
      assistantReply: 'What kind of landscape would you like to paint?',
      action: 'ask_question',
      taskDraft: null,
      taskContext: created.taskContext,
      document: null,
    })

    assert.equal(continued.discussion.turns.length, 5)
    assert.doesNotMatch(
      continued.discussion.turns.map((turn) => turn.text).join('\n'),
      /must not be appended/,
    )
    assert.equal(
      continued.discussion.turns.at(-1).text,
      'What kind of landscape would you like to paint?',
    )
  } finally {
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})
