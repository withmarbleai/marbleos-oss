import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import Database from 'better-sqlite3'

import {
  CLASSIC_TASK_STORAGE_MIGRATIONS_TABLE,
  TALK_MODE_BOARDS_TABLE,
  TALK_MODE_CARD_ATTACHMENTS_TABLE,
  TALK_MODE_CUSTOM_WIDGETS_TABLE,
  TALK_MODE_CUSTOM_WIDGET_CONNECTIONS_TABLE,
  TALK_MODE_CUSTOM_WIDGET_FEED_ITEMS_TABLE,
  TALK_MODE_STATE_DB_FILE,
  TALK_MODE_STATE_SCHEMA_VERSION,
  TALK_MODE_RUN_ATTACHMENTS_TABLE,
  TALK_MODE_RUN_EVENTS_TABLE,
  TALK_MODE_RUNS_TABLE,
  TALK_MODE_THREADS_TABLE,
  TALK_MODE_WORKSPACES_TABLE,
  TALK_MODE_WORKSPACE_STATES_TABLE,
  TALK_MODE_TASK_CARDS_TABLE,
  TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE,
  TALK_MODE_TASK_CARD_GROUPS_TABLE,
  createTalkModeStateStore,
} from '../../electron/talk-mode-state-store.mjs'
import { DEFAULT_TALK_MODE_BOARD_ID } from '../../shared/talk-mode-boards.js'

const DEFAULT_BOARD_TIMESTAMP_MS = 1781803200000

function buildTalkModeState(overrides = {}) {
  return {
    version: 1,
    boards: [
      {
        boardId: DEFAULT_TALK_MODE_BOARD_ID,
        sortIndex: 0,
        createdAtMs: DEFAULT_BOARD_TIMESTAMP_MS,
        updatedAtMs: DEFAULT_BOARD_TIMESTAMP_MS,
      },
    ],
    activeBoardId: DEFAULT_TALK_MODE_BOARD_ID,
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
        selectedToolIds: ['__builtin_spreadsheet'],
        instructionSkills: [
          {
            name: 'research-brief',
            displayName: 'Research brief',
          },
        ],
        createdAt: '2026-06-18T12:00:00.000Z',
        status: 'running',
        events: [],
      },
    ],
    taskCards: [
      {
        cardId: 'task-1',
        threadRootId: 'thread-1',
        boardId: DEFAULT_TALK_MODE_BOARD_ID,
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
    taskCardGroups: [],
    updatedAt: '2026-06-18T12:00:00.000Z',
    ...overrides,
  }
}

function buildAttachment() {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    displayName: 'Pasted image.png',
    mimeType: 'image/png',
    byteSize: 42,
    createdAt: '2026-06-22T12:00:00.000Z',
    source: 'pasted-chat-image',
  }
}

test('talk mode state store saves, loads, updates, clears, and records schema version', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const store = createTalkModeStateStore(userDataPath)
  let storeClosed = false
  const workspaceRoot = path.join(userDataPath, 'workspace-a')
  const otherWorkspaceRoot = path.join(userDataPath, 'workspace-b')

  try {
    assert.equal(store.load(workspaceRoot), null)

    const initialState = buildTalkModeState()
    assert.deepEqual(store.save(workspaceRoot, initialState), { saved: true })
    assert.deepEqual(store.load(workspaceRoot), initialState)
    assert.equal(store.load(otherWorkspaceRoot), null)

    const updatedState = buildTalkModeState({
      runs: [
        {
          ...initialState.runs[0],
          status: 'completed',
          events: [{ type: 'session.complete', success: true, exitCode: 0 }],
        },
      ],
      taskCards: [
        {
          ...initialState.taskCards[0],
          minimized: true,
          x: 48,
        },
      ],
      updatedAt: '2026-06-18T12:01:00.000Z',
    })
    assert.deepEqual(store.save(workspaceRoot, updatedState), { saved: true })
    assert.deepEqual(store.load(workspaceRoot), updatedState)

    assert.deepEqual(store.clear(workspaceRoot), { cleared: true })
    assert.equal(store.load(workspaceRoot), null)
    assert.deepEqual(store.clear(workspaceRoot), { cleared: false })

    const databasePath = store.databasePath
    store.close()
    storeClosed = true
    const database = new Database(databasePath)
    try {
      assert.equal(
        Number(database.pragma('user_version', { simple: true })),
        TALK_MODE_STATE_SCHEMA_VERSION,
      )
    } finally {
      database.close()
    }
  } finally {
    if (!storeClosed) {
      store.close()
    }
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('history reset preserves boards and widgets across restart while full clear removes them', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-reset-'))
  const workspaceRoot = path.join(userDataPath, 'workspace-a')
  const otherWorkspaceRoot = path.join(userDataPath, 'workspace-b')
  let store = createTalkModeStateStore(userDataPath)
  const database = new Database(store.databasePath)

  try {
    const state = buildTalkModeState()
    state.runs[0].events = [{ type: 'session.complete', success: true, exitCode: 0 }]
    state.runs[0].displayAttachments = [buildAttachment()]
    state.taskCards[0].displayAttachments = [buildAttachment()]
    state.taskCardGroups = [{
      groupId: 'group-1',
      boardId: DEFAULT_TALK_MODE_BOARD_ID,
      label: 'Leads',
      cardIds: ['task-1'],
      x: 40,
      y: 80,
      createdAtMs: DEFAULT_BOARD_TIMESTAMP_MS,
      updatedAtMs: DEFAULT_BOARD_TIMESTAMP_MS,
    }]
    store.save(workspaceRoot, state)
    store.save(otherWorkspaceRoot, state)
    const { board } = store.createBoard(workspaceRoot)
    const widgets = [DEFAULT_TALK_MODE_BOARD_ID, board.boardId].map((boardId, index) => ({
      boardId,
      minimized: false,
      refreshState: { intervalMinutes: 60, nextRefreshAt: '2026-09-07T13:00:00.000Z', pauseReason: null },
      config: {
        id: `widget-${index}`,
        templateId: null,
        name: 'Saved leads',
        instructions: 'Find leads matching my saved criteria.',
        connectionIds: ['test-connection'],
        display: 'feed',
        layout: 'feed-list',
      },
      result: {
        display: 'feed',
        updatedAt: '2026-09-07T12:00:00.000Z',
        items: [{
          source: 'Test source',
          title: 'Saved lead',
          summary: 'Saved result',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: [],
        }],
      },
      position: { x: 100, y: 120 },
    }))
    store.saveCustomWidgets(workspaceRoot, widgets)
    store.saveCustomWidgets(otherWorkspaceRoot, [widgets[0]])
    const readWorkspaceMetadata = database.prepare(`
      SELECT active_board_id, custom_widgets_initialized_at
      FROM ${TALK_MODE_WORKSPACES_TABLE} WHERE workspace_root = ?
    `)
    const workspaceMetadata = readWorkspaceMetadata.get(workspaceRoot)
    const boards = store.load(workspaceRoot).boards
    const otherState = store.load(otherWorkspaceRoot)
    const historyTables = [
      TALK_MODE_THREADS_TABLE,
      TALK_MODE_RUNS_TABLE,
      TALK_MODE_RUN_EVENTS_TABLE,
      TALK_MODE_RUN_ATTACHMENTS_TABLE,
      TALK_MODE_TASK_CARDS_TABLE,
      TALK_MODE_CARD_ATTACHMENTS_TABLE,
      TALK_MODE_TASK_CARD_GROUPS_TABLE,
      TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE,
    ]
    const countRows = (table, root) => database
      .prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE workspace_root = ?`)
      .get(root).count
    for (const table of historyTables) {
      assert.ok(countRows(table, workspaceRoot) > 0, table)
    }

    assert.deepEqual(store.clearHistory(workspaceRoot), { cleared: true })
    store.close()
    store = createTalkModeStateStore(userDataPath)

    for (const table of historyTables) {
      assert.equal(countRows(table, workspaceRoot), 0, table)
      assert.ok(countRows(table, otherWorkspaceRoot) > 0, table)
    }
    const resetState = store.load(workspaceRoot)
    assert.deepEqual(resetState.boards, boards)
    assert.equal(resetState.activeBoardId, board.boardId)
    assert.deepEqual(resetState.runs, [])
    assert.deepEqual(resetState.taskCards, [])
    assert.deepEqual(resetState.taskCardGroups, [])
    assert.deepEqual(readWorkspaceMetadata.get(workspaceRoot), workspaceMetadata)
    assert.deepEqual(store.loadCustomWidgets(workspaceRoot), { initialized: true, widgets })
    assert.deepEqual(store.load(otherWorkspaceRoot), otherState)
    assert.deepEqual(store.loadCustomWidgets(otherWorkspaceRoot), {
      initialized: true,
      widgets: [widgets[0]],
    })
    assert.deepEqual(store.clearHistory(workspaceRoot), { cleared: false })
    const missingWorkspaceRoot = path.join(userDataPath, 'missing-workspace')
    assert.deepEqual(store.clearHistory(missingWorkspaceRoot), { cleared: false })
    assert.equal(store.load(missingWorkspaceRoot), null)

    assert.deepEqual(store.clear(workspaceRoot), { cleared: true })
    store.close()
    store = createTalkModeStateStore(userDataPath)
    assert.equal(store.load(workspaceRoot), null)
    assert.deepEqual(store.loadCustomWidgets(workspaceRoot), { initialized: false, widgets: [] })
    for (const table of [
      TALK_MODE_WORKSPACES_TABLE,
      TALK_MODE_BOARDS_TABLE,
      TALK_MODE_CUSTOM_WIDGETS_TABLE,
      TALK_MODE_CUSTOM_WIDGET_CONNECTIONS_TABLE,
      TALK_MODE_CUSTOM_WIDGET_FEED_ITEMS_TABLE,
    ]) {
      assert.equal(countRows(table, workspaceRoot), 0, table)
    }
    assert.deepEqual(store.load(otherWorkspaceRoot), otherState)
    assert.deepEqual(store.loadCustomWidgets(otherWorkspaceRoot), {
      initialized: true,
      widgets: [widgets[0]],
    })
  } finally {
    database.close()
    store.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state migration adds boards after hotfix schema 24', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const databasePath = path.join(userDataPath, TALK_MODE_STATE_DB_FILE)
  const workspaceRoot = path.join(userDataPath, 'workspace-schema-24')
  const initializedAt = '2026-08-31T12:00:00.000Z'
  const database = new Database(databasePath)
  let store = null

  try {
    database.exec(`
      CREATE TABLE ${TALK_MODE_WORKSPACES_TABLE} (
        workspace_root TEXT PRIMARY KEY NOT NULL,
        updated_at TEXT NOT NULL
      );
      PRAGMA user_version = 24;
    `)
    database
      .prepare(
        `
          INSERT INTO ${TALK_MODE_WORKSPACES_TABLE} (
            workspace_root,
            updated_at
          ) VALUES (?, ?)
        `,
      )
      .run(workspaceRoot, initializedAt)
    database.close()

    store = createTalkModeStateStore(userDataPath)
    const loaded = store.load(workspaceRoot)

    assert.ok(loaded)
    assert.equal(loaded.activeBoardId, DEFAULT_TALK_MODE_BOARD_ID)
    assert.deepEqual(
      loaded.boards.map(({ boardId, sortIndex }) => ({ boardId, sortIndex })),
      [{ boardId: DEFAULT_TALK_MODE_BOARD_ID, sortIndex: 0 }],
    )

    const migratedDatabase = new Database(store.databasePath)
    try {
      assert.equal(
        Number(migratedDatabase.pragma('user_version', { simple: true })),
        TALK_MODE_STATE_SCHEMA_VERSION,
      )
    } finally {
      migratedDatabase.close()
    }
  } finally {
    if (database.open) {
      database.close()
    }
    store?.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state store creates boards and assigns new cards to them', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const store = createTalkModeStateStore(userDataPath)
  const workspaceRoot = path.join(userDataPath, 'workspace-boards')
  const state = buildTalkModeState()

  try {
    store.save(workspaceRoot, state)

    const { board } = store.createBoard(workspaceRoot)
    assert.equal(board.sortIndex, 1)
    assert.match(board.boardId, /^board-[a-f0-9]{32}$/)
    assert.deepEqual(store.setActiveBoard(workspaceRoot, board.boardId), {
      updated: false,
    })
    assert.throws(
      () => store.setActiveBoard(workspaceRoot, 'board-missing'),
      /unknown board/,
    )

    const { cardId: _cardId, ...cardInput } = state.taskCards[0]
    const createdCard = store.createTaskCard(workspaceRoot, {
      ...cardInput,
      boardId: board.boardId,
      label: 'Research partner leads',
      createdAtMs: cardInput.createdAtMs + 1,
      updatedAtMs: cardInput.updatedAtMs + 1,
    })
    assert.equal(createdCard.card.boardId, board.boardId)
    assert.throws(
      () =>
        store.upsertTaskCardGroup(workspaceRoot, {
          groupId: 'cross-board-group',
          boardId: board.boardId,
          label: 'Mixed boards',
          x: 400,
          y: 220,
          cardIds: ['task-1', createdCard.card.cardId],
          createdAtMs: DEFAULT_BOARD_TIMESTAMP_MS,
          updatedAtMs: DEFAULT_BOARD_TIMESTAMP_MS,
        }),
      /another board/,
    )

    const loaded = store.load(workspaceRoot)
    assert.equal(loaded.activeBoardId, board.boardId)
    assert.deepEqual(
      loaded.boards.map(({ boardId, sortIndex }) => ({ boardId, sortIndex })),
      [
        { boardId: DEFAULT_TALK_MODE_BOARD_ID, sortIndex: 0 },
        { boardId: board.boardId, sortIndex: 1 },
      ],
    )
    assert.deepEqual(
      loaded.taskCards.map((card) => card.boardId),
      [DEFAULT_TALK_MODE_BOARD_ID, board.boardId],
    )

    const database = new Database(store.databasePath)
    try {
      assert.equal(
        database
          .prepare(`SELECT COUNT(*) AS count FROM ${TALK_MODE_BOARDS_TABLE}`)
          .get().count,
        2,
      )
    } finally {
      database.close()
    }
  } finally {
    store.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state store moves a card between boards and detaches its group membership', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const store = createTalkModeStateStore(userDataPath)
  const workspaceRoot = path.join(userDataPath, 'workspace-card-board-move')
  const state = buildTalkModeState()
  const secondCard = {
    ...state.taskCards[0],
    cardId: 'task-2',
    threadRootId: 'thread-2',
    label: 'Write follow-ups',
  }

  try {
    store.save(workspaceRoot, {
      ...state,
      runs: [
        ...state.runs,
        {
          ...state.runs[0],
          id: 'run-2',
          threadRootId: 'thread-2',
        },
      ],
      taskCards: [...state.taskCards, secondCard],
    })
    store.upsertTaskCardGroup(workspaceRoot, {
      groupId: 'group-1',
      boardId: DEFAULT_TALK_MODE_BOARD_ID,
      label: 'Lead Outreach',
      x: 400,
      y: 220,
      cardIds: ['task-1', 'task-2'],
      createdAtMs: DEFAULT_BOARD_TIMESTAMP_MS,
      updatedAtMs: DEFAULT_BOARD_TIMESTAMP_MS,
    })
    const { board } = store.createBoard(workspaceRoot)

    assert.deepEqual(
      store.updateTaskCardLayout(workspaceRoot, 'task-1', {
        boardId: board.boardId,
        x: 320,
        y: 180,
        minimized: false,
      }),
      { updated: true },
    )
    const loaded = store.load(workspaceRoot)
    assert.equal(
      loaded.taskCards.find((card) => card.cardId === 'task-1').boardId,
      board.boardId,
    )
    assert.deepEqual(loaded.taskCardGroups[0].cardIds, ['task-2'])
    assert.throws(
      () =>
        store.updateTaskCardLayout(workspaceRoot, 'task-1', {
          boardId: 'board-missing',
          x: 320,
          y: 180,
          minimized: false,
        }),
      /unknown board/,
    )
  } finally {
    store.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state store creates imported runs and their card atomically', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const store = createTalkModeStateStore(userDataPath)
  const workspaceRoot = path.join(userDataPath, 'workspace-widget-task')
  const state = buildTalkModeState()
  const firstRun = {
    ...state.runs[0],
    status: 'completed',
    exitCode: 0,
    events: [
      {
        type: 'session.complete',
        success: true,
        exitCode: 0,
        timestamp: '2026-06-18T12:00:01.000Z',
      },
    ],
  }
  const secondRun = {
    ...firstRun,
    id: 'run-2',
    prompt: 'Which person should I contact?',
    createdAt: '2026-06-18T12:00:02.000Z',
  }
  const card = Object.fromEntries(
    Object.entries(state.taskCards[0]).filter(([key]) => key !== 'cardId'),
  )

  try {
    const mismatchedRun = {
      ...secondRun,
      threadRootId: 'other-thread',
    }
    assert.throws(() =>
      store.createTaskSnapshot(workspaceRoot, [firstRun, mismatchedRun], card),
    )
    assert.equal(store.load(workspaceRoot), null)

    const result = store.createTaskSnapshot(
      workspaceRoot,
      [firstRun, secondRun],
      card,
    )
    assert.equal(result.card.threadRootId, 'thread-1')
    assert.ok(result.card.cardId)

    const loaded = store.load(workspaceRoot)
    assert.deepEqual(
      loaded.runs.map((run) => run.id),
      ['run-1', 'run-2'],
    )
    assert.equal(loaded.taskCards.length, 1)
    assert.equal(loaded.taskCards[0].cardId, result.card.cardId)
  } finally {
    store.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state store updates generated card metadata and its thread label', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const store = createTalkModeStateStore(userDataPath)
  const workspaceRoot = path.join(userDataPath, 'workspace-direct-run')

  try {
    const state = buildTalkModeState()
    store.save(workspaceRoot, state)

    assert.deepEqual(
      store.updateTaskCardMetadata(workspaceRoot, 'task-1', {
        label: 'Compare customer feedback',
        summary: 'Compare the supplied feedback and identify recurring themes.',
      }),
      { updated: true },
    )

    const updatedState = store.load(workspaceRoot)
    assert.equal(updatedState.taskCards[0].label, 'Compare customer feedback')
    assert.equal(
      updatedState.taskCards[0].summary,
      'Compare the supplied feedback and identify recurring themes.',
    )
    assert.equal(updatedState.taskCards[0].prompt, state.taskCards[0].prompt)
    assert.equal(updatedState.runs[0].workflowLabel, 'Compare customer feedback')
  } finally {
    store.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state store persists card groups and keeps membership unique', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const store = createTalkModeStateStore(userDataPath)
  const workspaceRoot = path.join(userDataPath, 'workspace-groups')
  const baseState = buildTalkModeState()
  const secondRun = {
    ...baseState.runs[0],
    id: 'run-2',
    threadRootId: 'thread-2',
  }
  const secondCard = {
    ...baseState.taskCards[0],
    cardId: 'task-2',
    threadRootId: 'thread-2',
    label: 'Write follow-ups',
  }
  const thirdRun = {
    ...baseState.runs[0],
    id: 'run-3',
    threadRootId: 'thread-3',
  }
  const thirdCard = {
    ...baseState.taskCards[0],
    cardId: 'task-3',
    threadRootId: 'thread-3',
    label: 'Review replies',
  }

  try {
    store.save(workspaceRoot, {
      ...baseState,
      runs: [...baseState.runs, secondRun, thirdRun],
      taskCards: [...baseState.taskCards, secondCard, thirdCard],
    })
    const firstGroup = {
      groupId: 'group-1',
      boardId: DEFAULT_TALK_MODE_BOARD_ID,
      label: 'Lead Outreach',
      x: 400,
      y: 220,
      cardIds: ['task-1', 'task-2'],
      createdAtMs: 1781803200000,
      updatedAtMs: 1781803200000,
    }
    assert.deepEqual(store.upsertTaskCardGroup(workspaceRoot, firstGroup), {
      group: firstGroup,
    })
    assert.deepEqual(store.load(workspaceRoot).taskCardGroups, [firstGroup])

    const secondGroup = {
      ...firstGroup,
      groupId: 'group-2',
      label: 'Reply Review',
      cardIds: ['task-2', 'task-3'],
      updatedAtMs: 1781803260000,
    }
    store.upsertTaskCardGroup(workspaceRoot, secondGroup)
    assert.deepEqual(store.load(workspaceRoot).taskCardGroups, [
      { ...firstGroup, cardIds: ['task-1'], updatedAtMs: secondGroup.updatedAtMs },
      secondGroup,
    ])

    store.deleteTaskCard(workspaceRoot, 'task-3')
    const groupsAfterDelete = store.load(workspaceRoot).taskCardGroups
    assert.deepEqual(
      groupsAfterDelete.map((group) => ({
        groupId: group.groupId,
        cardIds: group.cardIds,
      })),
      [
        { groupId: 'group-1', cardIds: ['task-1'] },
        { groupId: 'group-2', cardIds: ['task-2'] },
      ],
    )
    assert.ok(groupsAfterDelete[1].updatedAtMs >= secondGroup.updatedAtMs)
    assert.deepEqual(store.deleteTaskCardGroup(workspaceRoot, 'group-1'), {
      deleted: true,
    })
    const database = new Database(store.databasePath)
    try {
      assert.equal(
        database
          .prepare(
            `SELECT COUNT(*) AS count FROM ${TALK_MODE_TASK_CARD_GROUPS_TABLE}`,
          )
          .get().count,
        1,
      )
    } finally {
      database.close()
    }
  } finally {
    store.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state migration repairs duplicate legacy card ids before relational insert', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const databasePath = path.join(userDataPath, TALK_MODE_STATE_DB_FILE)
  const workspaceRoot = path.join(userDataPath, 'workspace-legacy')
  const updatedAt = '2026-06-22T12:00:00.000Z'
  const baseState = buildTalkModeState()
  const legacyState = buildTalkModeState({
    runs: [
      baseState.runs[0],
      {
        ...baseState.runs[0],
        id: 'run-2',
        threadRootId: 'thread-2',
        workflowLabel: 'Find partner leads',
        outputDirectoryRelativePath: 'marble-output/find-partner-leads',
        prompt: 'Find partner leads.',
      },
    ],
    taskCards: [
      {
        ...baseState.taskCards[0],
        cardId: 'task-6',
        threadRootId: 'thread-1',
      },
      {
        ...baseState.taskCards[0],
        cardId: 'task-6',
        threadRootId: 'thread-2',
        label: 'Find partner leads',
        summary: 'Search for partner leads.',
        prompt: 'Find partner leads.',
      },
    ],
    updatedAt,
  })
  let store = null

  try {
    const database = new Database(databasePath)
    try {
      database.exec(`
        CREATE TABLE ${TALK_MODE_WORKSPACE_STATES_TABLE} (
          workspace_root TEXT PRIMARY KEY NOT NULL,
          state_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        PRAGMA user_version = 1;
      `)
      database
        .prepare(
          `
            INSERT INTO ${TALK_MODE_WORKSPACE_STATES_TABLE} (
              workspace_root,
              state_json,
              updated_at
            ) VALUES (?, ?, ?)
          `,
        )
        .run(workspaceRoot, JSON.stringify(legacyState), updatedAt)
    } finally {
      database.close()
    }

    store = createTalkModeStateStore(userDataPath)
    const loadedState = store.load(workspaceRoot)
    assert.ok(loadedState)
    assert.deepEqual(
      loadedState.taskCards.map((card) => card.cardId),
      ['task-6', 'task-6-thread-2'],
    )
    assert.equal(new Set(loadedState.taskCards.map((card) => card.cardId)).size, 2)
  } finally {
    store?.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state migration adds tool ids to existing task card rows', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  let store = createTalkModeStateStore(userDataPath)

  try {
    const databasePath = store.databasePath
    store.close()
    store = null

    const database = new Database(databasePath)
    try {
      database.exec(`
        ALTER TABLE ${TALK_MODE_TASK_CARDS_TABLE}
          DROP COLUMN tool_ids_json;
        PRAGMA user_version = 16;
      `)
    } finally {
      database.close()
    }

    store = createTalkModeStateStore(userDataPath)
    const migratedDatabase = new Database(store.databasePath)
    try {
      const columns = migratedDatabase
        .prepare(`PRAGMA table_info(${TALK_MODE_TASK_CARDS_TABLE})`)
        .all()
      assert.ok(columns.some((column) => column.name === 'tool_ids_json'))
      assert.equal(
        Number(migratedDatabase.pragma('user_version', { simple: true })),
        TALK_MODE_STATE_SCHEMA_VERSION,
      )
    } finally {
      migratedDatabase.close()
    }
  } finally {
    store?.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state migration upgrades schema 24 and preserves selected tools', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  let store = createTalkModeStateStore(userDataPath)

  try {
    const workspaceRoot = path.join(userDataPath, 'workspace-staging')
    const state = buildTalkModeState()
    store.save(workspaceRoot, state)
    const databasePath = store.databasePath
    store.close()
    store = null

    const stagingDatabase = new Database(databasePath)
    try {
      stagingDatabase.exec(`
        PRAGMA user_version = 24;
      `)
      stagingDatabase
        .prepare(
          `
            UPDATE ${TALK_MODE_RUNS_TABLE}
            SET selected_tool_ids_json = ?
            WHERE workspace_root = ? AND run_id = ?
          `,
        )
        .run(JSON.stringify(['__builtin_spreadsheet']), workspaceRoot, 'run-1')
    } finally {
      stagingDatabase.close()
    }

    store = createTalkModeStateStore(userDataPath)
    assert.deepEqual(store.load(workspaceRoot), state)
    store.save(workspaceRoot, state)

    const reopenedDatabase = new Database(databasePath)
    try {
      assert.equal(
        reopenedDatabase
          .prepare(
            `
              SELECT selected_tool_ids_json
              FROM ${TALK_MODE_RUNS_TABLE}
              WHERE workspace_root = ? AND run_id = ?
            `,
          )
          .get(workspaceRoot, 'run-1').selected_tool_ids_json,
        JSON.stringify(['__builtin_spreadsheet']),
      )
    } finally {
      reopenedDatabase.close()
    }
  } finally {
    store?.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state migration rejects an unknown future schema', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  let store = createTalkModeStateStore(userDataPath)

  try {
    const databasePath = store.databasePath
    store.close()
    store = null

    const newerDatabase = new Database(databasePath)
    try {
      newerDatabase.pragma(`user_version = ${TALK_MODE_STATE_SCHEMA_VERSION + 1}`)
    } finally {
      newerDatabase.close()
    }

    assert.throws(
      () => createTalkModeStateStore(userDataPath),
      new RegExp(`database version ${TALK_MODE_STATE_SCHEMA_VERSION + 1} is newer than app schema ${TALK_MODE_STATE_SCHEMA_VERSION}`),
    )
  } finally {
    store?.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state migration adds the run attachments table', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  let store = createTalkModeStateStore(userDataPath)

  try {
    const databasePath = store.databasePath
    store.close()
    store = null

    const database = new Database(databasePath)
    try {
      database.exec(`
        DROP TABLE ${TALK_MODE_RUN_ATTACHMENTS_TABLE};
        PRAGMA user_version = 17;
      `)
    } finally {
      database.close()
    }

    store = createTalkModeStateStore(userDataPath)
    const migratedDatabase = new Database(store.databasePath)
    try {
      const table = migratedDatabase
        .prepare(
          `
            SELECT name
            FROM sqlite_master
            WHERE type = 'table' AND name = ?
          `,
        )
        .get(TALK_MODE_RUN_ATTACHMENTS_TABLE)
      assert.equal(table.name, TALK_MODE_RUN_ATTACHMENTS_TABLE)
      assert.equal(
        Number(migratedDatabase.pragma('user_version', { simple: true })),
        TALK_MODE_STATE_SCHEMA_VERSION,
      )
    } finally {
      migratedDatabase.close()
    }
  } finally {
    store?.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state migration adds normalized task card group tables', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  let store = createTalkModeStateStore(userDataPath)

  try {
    const databasePath = store.databasePath
    store.close()
    store = null

    const database = new Database(databasePath)
    try {
      database.exec(`
        DROP TABLE ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE};
        DROP TABLE ${TALK_MODE_TASK_CARD_GROUPS_TABLE};
        PRAGMA user_version = 18;
      `)
    } finally {
      database.close()
    }

    store = createTalkModeStateStore(userDataPath)
    const migratedDatabase = new Database(store.databasePath)
    try {
      const tables = migratedDatabase
        .prepare(
          `
            SELECT name
            FROM sqlite_master
            WHERE type = 'table' AND name IN (?, ?)
            ORDER BY name
          `,
        )
        .all(
          TALK_MODE_TASK_CARD_GROUPS_TABLE,
          TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE,
        )
      assert.deepEqual(
        tables.map((table) => table.name),
        [
          TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE,
          TALK_MODE_TASK_CARD_GROUPS_TABLE,
        ].sort(),
      )
      assert.equal(
        Number(migratedDatabase.pragma('user_version', { simple: true })),
        TALK_MODE_STATE_SCHEMA_VERSION,
      )
    } finally {
      migratedDatabase.close()
    }
  } finally {
    store?.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state migration normalizes JSON task card group membership', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const workspaceRoot = path.join(userDataPath, 'workspace-group-migration')
  const baseState = buildTalkModeState()
  const secondRun = {
    ...baseState.runs[0],
    id: 'run-2',
    threadRootId: 'thread-2',
  }
  const secondCard = {
    ...baseState.taskCards[0],
    cardId: 'task-2',
    threadRootId: 'thread-2',
    label: 'Write follow-ups',
  }
  const legacyGroup = {
    groupId: 'group-legacy',
    label: 'Lead Outreach',
    x: 400,
    y: 220,
    cardIds: ['task-1', 'task-2'],
    createdAtMs: 1781803200000,
    updatedAtMs: 1781803200000,
  }
  let store = createTalkModeStateStore(userDataPath)

  try {
    store.save(workspaceRoot, {
      ...baseState,
      runs: [...baseState.runs, secondRun],
      taskCards: [...baseState.taskCards, secondCard],
    })
    const databasePath = store.databasePath
    store.close()
    store = null

    const database = new Database(databasePath)
    try {
      database.exec(`
        DROP TABLE ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE};
        DROP TABLE ${TALK_MODE_TASK_CARD_GROUPS_TABLE};
        CREATE TABLE ${TALK_MODE_TASK_CARD_GROUPS_TABLE} (
          workspace_root TEXT NOT NULL,
          group_id TEXT NOT NULL,
          label TEXT NOT NULL,
          x REAL NOT NULL,
          y REAL NOT NULL,
          card_ids_json TEXT NOT NULL,
          created_at_ms INTEGER NOT NULL,
          updated_at_ms INTEGER NOT NULL,
          PRIMARY KEY (workspace_root, group_id)
        );
        PRAGMA user_version = 19;
      `)
      database
        .prepare(
          `
            INSERT INTO ${TALK_MODE_TASK_CARD_GROUPS_TABLE} (
              workspace_root,
              group_id,
              label,
              x,
              y,
              card_ids_json,
              created_at_ms,
              updated_at_ms
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `,
        )
        .run(
          workspaceRoot,
          legacyGroup.groupId,
          legacyGroup.label,
          legacyGroup.x,
          legacyGroup.y,
          JSON.stringify(legacyGroup.cardIds),
          legacyGroup.createdAtMs,
          legacyGroup.updatedAtMs,
        )
    } finally {
      database.close()
    }

    store = createTalkModeStateStore(userDataPath)
    assert.deepEqual(store.load(workspaceRoot).taskCardGroups, [
      { ...legacyGroup, boardId: DEFAULT_TALK_MODE_BOARD_ID },
    ])

    const migratedDatabase = new Database(store.databasePath)
    try {
      const groupColumns = migratedDatabase
        .prepare(`PRAGMA table_info(${TALK_MODE_TASK_CARD_GROUPS_TABLE})`)
        .all()
      assert.equal(
        groupColumns.some((column) => column.name === 'card_ids_json'),
        false,
      )
      assert.equal(
        migratedDatabase
          .prepare(
            `SELECT COUNT(*) AS count FROM ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE}`,
          )
          .get().count,
        2,
      )
    } finally {
      migratedDatabase.close()
    }
  } finally {
    store?.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state store saves and loads run display attachments', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const store = createTalkModeStateStore(userDataPath)
  const workspaceRoot = path.join(userDataPath, 'workspace-run-attachments')
  const attachment = buildAttachment()
  const state = buildTalkModeState({
    runs: [
      {
        ...buildTalkModeState().runs[0],
        displayAttachments: [attachment],
      },
    ],
  })

  try {
    assert.deepEqual(store.save(workspaceRoot, state), { saved: true })

    const loadedState = store.load(workspaceRoot)
    assert.deepEqual(loadedState.runs[0].displayAttachments, [attachment])

    const database = new Database(store.databasePath)
    try {
      assert.equal(
        database
          .prepare(
            `SELECT COUNT(*) AS count FROM ${TALK_MODE_RUN_ATTACHMENTS_TABLE}`,
          )
          .get().count,
        1,
      )
    } finally {
      database.close()
    }
  } finally {
    store.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('talk mode state store skips app-server streaming delta appends', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const store = createTalkModeStateStore(userDataPath)
  const workspaceRoot = path.join(userDataPath, 'workspace-deltas')
  const run = buildTalkModeState().runs[0]

  try {
    assert.deepEqual(store.createRun(workspaceRoot, run), { saved: true })

    for (const method of [
      'item/agentMessage/delta',
      'item/commandExecution/outputDelta',
      'item/fileChange/outputDelta',
      'item/fileChange/patchUpdated',
    ]) {
      const params =
        method === 'item/fileChange/patchUpdated'
          ? {
              threadId: 'thread-1',
              turnId: 'turn-1',
              itemId: 'item-1',
              changes: [],
            }
          : {
              threadId: 'thread-1',
              turnId: 'turn-1',
              itemId: 'item-1',
              delta: 'streaming text',
            }
      assert.deepEqual(
        store.appendRunEvent(workspaceRoot, run.id, {
          type: 'agent.output',
          stream: 'stdout',
          parsed: {
            method,
            params,
          },
          timestamp: '2026-06-18T12:00:01.000Z',
        }),
        { appended: false, eventIndex: null },
      )
    }

    assert.deepEqual(
      store.appendRunEvent(workspaceRoot, run.id, {
        type: 'agent.output',
        stream: 'stdout',
        parsed: {
          method: 'item/completed',
          params: {
            item: {
              id: 'assistant-message-1',
              type: 'agentMessage',
              text: 'Completed assistant text.',
            },
          },
        },
        timestamp: '2026-06-18T12:00:02.000Z',
      }),
      { appended: true, eventIndex: 0 },
    )

    const loadedState = store.load(workspaceRoot)
    assert.equal(loadedState.runs[0].events.length, 1)
    assert.equal(
      loadedState.runs[0].events[0].parsed.params.item.text,
      'Completed assistant text.',
    )
  } finally {
    store.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})

test('classic task runs write and load through the shared SQLite state', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'marble-talk-state-'))
  const store = createTalkModeStateStore(userDataPath)
  const workspaceRoot = path.join(userDataPath, 'classic-workspace')
  const run = {
    ...buildTalkModeState().runs[0],
    id: 'classic-run-1',
    threadRootId: 'classic-thread-1',
    prompt: 'QA_SENTINEL_CLASSIC_SQLITE_ONLY',
    events: [],
  }
  const completionEvent = {
    type: 'session.complete',
    success: true,
    exitCode: 0,
    timestamp: '2026-08-05T12:00:00.000Z',
  }

  try {
    assert.deepEqual(store.upsertClassicTaskRun(workspaceRoot, run), { saved: true })
    assert.deepEqual(store.appendRunEvent(workspaceRoot, run.id, completionEvent), {
      appended: true,
      eventIndex: 0,
    })

    const loadedState = store.load(workspaceRoot)
    assert.equal(loadedState.runs.length, 1)
    assert.equal(loadedState.runs[0].prompt, 'QA_SENTINEL_CLASSIC_SQLITE_ONLY')
    assert.equal(loadedState.runs[0].status, 'completed')
    assert.deepEqual(loadedState.runs[0].events, [completionEvent])

    const database = new Database(store.databasePath)
    try {
      assert.equal(
        database
          .prepare(
            `SELECT COUNT(*) AS count FROM ${TALK_MODE_RUNS_TABLE} WHERE workspace_root = ?`,
          )
          .get(workspaceRoot).count,
        1,
      )
      assert.equal(
        database
          .prepare(
            `SELECT COUNT(*) AS count FROM ${CLASSIC_TASK_STORAGE_MIGRATIONS_TABLE}`,
          )
          .get().count,
        0,
      )
    } finally {
      database.close()
    }
  } finally {
    store.close()
    fs.rmSync(userDataPath, { recursive: true, force: true })
  }
})
