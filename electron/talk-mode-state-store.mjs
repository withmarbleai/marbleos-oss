import { getCustomWidgetMetricGroups, isMetricWidgetDisplay, metricGroupsToWidgetResult } from '../shared/custom-widget-metrics.js'
import fs from 'node:fs'
import path from 'node:path'
import { performance } from 'node:perf_hooks'
import Database from 'better-sqlite3'
import { createCustomWidgetRefreshState, DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES } from '../shared/custom-widget-refresh.js'

import {
  DEFAULT_TALK_MODE_BOARD_ID,
  createDefaultTalkModeBoard,
} from '../shared/talk-mode-boards.js'

import {
  HALLWAY_DISCUSSIONS_TABLE,
  HALLWAY_INTENTIONS_TABLE,
  HALLWAY_INTENTION_MOVES_TABLE,
  createHallwayDiscussionTables,
  createHallwayIntentionsTables,
  dropLegacyHallwayDiscussionOperations,
  ensureHallwayResultTextColumn,
  ensureHallwayTaskContextColumn,
  ensureHallwayTaskDraftColumns,
  migrateHallwayAtomicReplyPersistence,
} from './hallway/schema.mjs'

export const TALK_MODE_STATE_DB_FILE = 'talk-mode-state.sqlite'
export const TALK_MODE_STATE_SCHEMA_VERSION = 32
export const TALK_MODE_WORKSPACE_STATES_TABLE = 'talk_mode_workspace_states'
export const TALK_MODE_WORKSPACES_TABLE = 'talk_mode_workspaces'
export const TALK_MODE_BOARDS_TABLE = 'talk_mode_boards'
export const TALK_MODE_THREADS_TABLE = 'talk_mode_threads'
export const TALK_MODE_RUNS_TABLE = 'talk_mode_runs'
export const TALK_MODE_RUN_ATTACHMENTS_TABLE = 'talk_mode_run_attachments'
export const TALK_MODE_RUN_PROMPT_EDITS_TABLE = 'talk_mode_run_prompt_edits'
export const TALK_MODE_RUN_EVENTS_TABLE = 'talk_mode_run_events'
export const TALK_MODE_TASK_CARDS_TABLE = 'talk_mode_task_cards'
export const TALK_MODE_CARD_ATTACHMENTS_TABLE = 'talk_mode_card_attachments'
export const TALK_MODE_TASK_CARD_GROUPS_TABLE = 'talk_mode_task_card_groups'
export const TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE =
  'talk_mode_task_card_group_members'
export const TALK_MODE_CUSTOM_WIDGETS_TABLE = 'talk_mode_custom_widgets'
export const TALK_MODE_CUSTOM_WIDGET_CONNECTIONS_TABLE =
  'talk_mode_custom_widget_connections'
export const TALK_MODE_CUSTOM_WIDGET_FEED_ITEMS_TABLE =
  'talk_mode_custom_widget_feed_items'
export const TALK_MODE_CUSTOM_WIDGET_FEED_METRICS_TABLE =
  'talk_mode_custom_widget_feed_metrics'
export const TALK_MODE_CUSTOM_WIDGET_NUMBER_GROUPS_TABLE =
  'talk_mode_custom_widget_number_groups'
export const TALK_MODE_CUSTOM_WIDGET_NUMBER_VALUES_TABLE =
  'talk_mode_custom_widget_number_values'
export const TALK_MODE_CUSTOM_WIDGET_METRIC_GROUPS_TABLE =
  'talk_mode_custom_widget_metric_groups'
export const TALK_MODE_CUSTOM_WIDGET_METRIC_VALUES_TABLE =
  'talk_mode_custom_widget_metric_values'
export const TALK_MODE_CUSTOM_WIDGET_METRIC_POINTS_TABLE =
  'talk_mode_custom_widget_metric_points'
export const TALK_MODE_CUSTOM_WIDGET_CALENDAR_EVENTS_TABLE =
  'talk_mode_custom_widget_calendar_events'
export const TALK_MODE_CUSTOM_WIDGET_ACTIONS_TABLE =
  'talk_mode_custom_widget_actions'
export const CLASSIC_TASK_STORAGE_MIGRATIONS_TABLE =
  'classic_task_storage_migration_markers'

const TALK_IMAGE_DATA_URL_PATTERN =
  /data:image\/[a-zA-Z0-9.+-]+;base64,[a-zA-Z0-9+/=]+/g
const TALK_APP_SERVER_DELTA_METHODS_TO_SKIP = new Set([
  'item/agentMessage/delta',
  'item/reasoning/summaryTextDelta',
  'item/commandExecution/outputDelta',
  'item/fileChange/outputDelta',
  'item/fileChange/patchUpdated',
])

function assertWorkspaceRoot(workspaceRoot) {
  if (typeof workspaceRoot !== 'string' || workspaceRoot.trim().length === 0) {
    throw new Error('Talk mode state requires a workspace root.')
  }
}

function assertRecord(value, message) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(message)
  }
}

function assertTalkModeState(state) {
  assertRecord(state, 'Talk mode state must be an object.')
}

function assertBoardId(boardId) {
  if (typeof boardId !== 'string' || boardId.trim().length === 0) {
    throw new Error('Talk mode board requires a board id.')
  }
}

function hasInvalidInstructionSkills(instructionSkills) {
  return (
    !Array.isArray(instructionSkills) ||
    instructionSkills.some(
      (skill) =>
        !skill ||
        typeof skill !== 'object' ||
        typeof skill.name !== 'string' ||
        !skill.name.trim() ||
        typeof skill.displayName !== 'string' ||
        !skill.displayName.trim(),
    )
  )
}

function hasInvalidSelectedToolIds(selectedToolIds) {
  return (
    !Array.isArray(selectedToolIds) ||
    selectedToolIds.some(
      (toolId) => typeof toolId !== 'string' || !toolId.trim(),
    )
  )
}

function assertRun(run) {
  assertRecord(run, 'Talk mode run must be an object.')
  if (typeof run.id !== 'string' || run.id.trim().length === 0) {
    throw new Error('Talk mode run requires an id.')
  }
  if (
    typeof run.threadRootId !== 'string' ||
    run.threadRootId.trim().length === 0
  ) {
    throw new Error('Talk mode run requires a threadRootId.')
  }
  if (typeof run.prompt !== 'string') {
    throw new Error('Talk mode run requires a prompt string.')
  }
  if (typeof run.createdAt !== 'string' || run.createdAt.trim().length === 0) {
    throw new Error('Talk mode run requires a createdAt timestamp.')
  }
  if (!['running', 'completed', 'failed'].includes(run.status)) {
    throw new Error('Talk mode run requires a valid status.')
  }
  if (
    run.instructionSkills !== undefined &&
    hasInvalidInstructionSkills(run.instructionSkills)
  ) {
    throw new Error(
      'Talk mode run instructionSkills must contain names and display names.',
    )
  }
  if (
    run.selectedToolIds !== undefined &&
    hasInvalidSelectedToolIds(run.selectedToolIds)
  ) {
    throw new Error('Talk mode run selectedToolIds must contain tool ids.')
  }
}

function assertEvent(event) {
  assertRecord(event, 'Talk mode run event must be an object.')
  if (typeof event.type !== 'string' || event.type.trim().length === 0) {
    throw new Error('Talk mode run event requires a type.')
  }
}

function assertTaskCardInput(card) {
  assertRecord(card, 'Talk mode task card must be an object.')
  if (
    typeof card.threadRootId !== 'string' ||
    card.threadRootId.trim().length === 0
  ) {
    throw new Error('Talk mode task card requires a threadRootId.')
  }
  for (const key of ['label', 'summary', 'prompt']) {
    if (typeof card[key] !== 'string') {
      throw new Error(`Talk mode task card requires a ${key} string.`)
    }
  }
  for (const key of ['x', 'y', 'createdAtMs', 'updatedAtMs']) {
    if (!Number.isFinite(card[key])) {
      throw new Error(`Talk mode task card requires a numeric ${key}.`)
    }
  }
  if (
    card.toolIds !== undefined &&
    (!Array.isArray(card.toolIds) ||
      card.toolIds.some((toolId) => typeof toolId !== 'string'))
  ) {
    throw new Error('Talk mode task card toolIds must be a string array.')
  }
  if (
    card.instructionSkills !== undefined &&
    hasInvalidInstructionSkills(card.instructionSkills)
  ) {
    throw new Error(
      'Talk mode task card instructionSkills must contain names and display names.',
    )
  }
}

function assertCardId(cardId) {
  if (typeof cardId !== 'string' || cardId.trim().length === 0) {
    throw new Error('Talk mode task card requires a card id.')
  }
}

function assertTaskCardGroup(group) {
  assertRecord(group, 'Talk mode task card group must be an object.')
  if (typeof group.groupId !== 'string' || group.groupId.trim().length === 0) {
    throw new Error('Talk mode task card group requires a group id.')
  }
  if (typeof group.label !== 'string' || group.label.trim().length === 0) {
    throw new Error('Talk mode task card group requires a label.')
  }
  if (
    !Array.isArray(group.cardIds) ||
    group.cardIds.length === 0 ||
    group.cardIds.some((cardId) => typeof cardId !== 'string' || !cardId.trim())
  ) {
    throw new Error('Talk mode task card group requires card ids.')
  }
  for (const key of ['x', 'y', 'createdAtMs', 'updatedAtMs']) {
    if (!Number.isFinite(group[key])) {
      throw new Error(`Talk mode task card group requires a numeric ${key}.`)
    }
  }
}

function assertTalkModeBoard(board) {
  assertRecord(board, 'Talk mode board must be an object.')
  assertBoardId(board.boardId)
  for (const key of ['sortIndex', 'createdAtMs', 'updatedAtMs']) {
    if (!Number.isFinite(board[key])) {
      throw new Error(`Talk mode board requires a numeric ${key}.`)
    }
  }
}

function readUserVersion(database) {
  return Number(database.pragma('user_version', { simple: true }) ?? 0)
}

function setUserVersion(database, version) {
  database.pragma(`user_version = ${version}`)
}

function roundDurationMs(value) {
  return Math.round(value * 100) / 100
}

function nowIso() {
  return new Date().toISOString()
}

function boolToSql(value) {
  return value ? 1 : 0
}

function boolFromSql(value) {
  return Number(value) === 1
}

function compactTalkImageDataUrlString(value) {
  return value.includes('data:image/')
    ? value.replace(
        TALK_IMAGE_DATA_URL_PATTERN,
        '[Talk image data URL omitted from persisted state]',
      )
    : value
}

function compactTalkImageDataUrlsForPersistence(value) {
  if (typeof value === 'string') {
    return compactTalkImageDataUrlString(value)
  }

  if (Array.isArray(value)) {
    return value.map((item) => compactTalkImageDataUrlsForPersistence(item))
  }

  if (!value || typeof value !== 'object') {
    return value
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      compactTalkImageDataUrlsForPersistence(item),
    ]),
  )
}

function readAppServerItem(parsed) {
  if (parsed && typeof parsed === 'object' && parsed.item) {
    return parsed.item
  }

  const params =
    parsed && typeof parsed === 'object' && parsed.params
      ? parsed.params
      : null
  return params && typeof params === 'object' ? params.item : null
}

function isAppServerUserMessageOutput(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return false
  }

  const item = readAppServerItem(parsed)
  const itemType =
    item && typeof item === 'object' && typeof item.type === 'string'
      ? item.type
      : ''

  return itemType === 'userMessage' || itemType === 'user_message'
}

function isSkippedAppServerDeltaOutput(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return false
  }

  const method = typeof parsed.method === 'string' ? parsed.method : ''
  return TALK_APP_SERVER_DELTA_METHODS_TO_SKIP.has(method)
}

function compactTalkModeStateEventForStore(event) {
  assertEvent(event)
  if (event.type !== 'agent.output') {
    return compactTalkImageDataUrlsForPersistence(event)
  }

  if (
    isAppServerUserMessageOutput(event.parsed) ||
    isSkippedAppServerDeltaOutput(event.parsed)
  ) {
    return null
  }

  if (event.parsed === undefined) {
    return {
      ...event,
      raw: compactTalkImageDataUrlString(event.raw ?? ''),
    }
  }

  return {
    type: event.type,
    stream: event.stream,
    parsed: compactTalkImageDataUrlsForPersistence(event.parsed),
    timestamp: event.timestamp,
  }
}

function compactTalkModeRunForStore(run) {
  assertRun(run)
  const displayAttachments = cloneTalkModeAttachments(run.displayAttachments)
  const compactedRun = {
    ...run,
    workflowLabel:
      typeof run.workflowLabel === 'string'
        ? compactTalkImageDataUrlString(run.workflowLabel)
        : run.workflowLabel,
    prompt: compactTalkImageDataUrlString(run.prompt),
    promptEdits: Array.isArray(run.promptEdits)
      ? run.promptEdits.map((edit) => ({
          ...edit,
          label: compactTalkImageDataUrlString(edit.label),
          originalText: compactTalkImageDataUrlString(edit.originalText),
          value: compactTalkImageDataUrlString(edit.value),
        }))
      : undefined,
    instructionSkills: Array.isArray(run.instructionSkills)
      ? run.instructionSkills.map((skill) => ({
          name: skill.name,
          displayName: skill.displayName,
        }))
      : undefined,
    selectedToolIds: Array.isArray(run.selectedToolIds)
      ? [...run.selectedToolIds]
      : undefined,
    events: Array.isArray(run.events)
      ? run.events.flatMap((event) => {
          const compactedEvent = compactTalkModeStateEventForStore(event)
          return compactedEvent ? [compactedEvent] : []
        })
      : [],
  }

  if (displayAttachments.length > 0) {
    compactedRun.displayAttachments = displayAttachments
  } else {
    delete compactedRun.displayAttachments
  }

  return compactedRun
}

function cloneTalkModeAttachments(attachments) {
  return Array.isArray(attachments)
    ? attachments.map((attachment) => ({ ...attachment }))
    : []
}

function normalizeTaskCardForStore(card) {
  assertTaskCardInput(card)
  const displayAttachments = cloneTalkModeAttachments(
    card.displayAttachments ?? card.attachments,
  )

  return {
    ...(typeof card.cardId === 'string' && card.cardId.trim()
      ? { cardId: card.cardId }
      : {}),
    threadRootId: card.threadRootId,
    boardId:
      typeof card.boardId === 'string' && card.boardId.trim()
        ? card.boardId
        : DEFAULT_TALK_MODE_BOARD_ID,
    label: compactTalkImageDataUrlString(card.label),
    summary: compactTalkImageDataUrlString(card.summary),
    prompt: compactTalkImageDataUrlString(card.prompt),
    ...(card.toolIds?.length > 0 ? { toolIds: [...card.toolIds] } : {}),
    ...(card.instructionSkills?.length > 0
      ? {
          instructionSkills: card.instructionSkills.map((skill) => ({
            name: skill.name,
            displayName: skill.displayName,
          })),
        }
      : {}),
    x: card.x,
    y: card.y,
    createdAtMs: card.createdAtMs,
    updatedAtMs: card.updatedAtMs,
    minimized: Boolean(card.minimized),
    displayAttachments,
  }
}

function normalizeStoredTaskCardsForMigration(cards) {
  const usedCardIds = new Set()

  return cards.map((card) => {
    const normalizedCard = normalizeTaskCardForStore(card)
    if (!normalizedCard.cardId || !usedCardIds.has(normalizedCard.cardId)) {
      if (normalizedCard.cardId) {
        usedCardIds.add(normalizedCard.cardId)
      }
      return normalizedCard
    }

    const repairBase = `${normalizedCard.cardId}-${normalizedCard.threadRootId}`
    let repairedCardId = repairBase
    let suffix = 2
    while (usedCardIds.has(repairedCardId)) {
      repairedCardId = `${repairBase}-${suffix}`
      suffix += 1
    }

    usedCardIds.add(repairedCardId)
    return {
      ...normalizedCard,
      cardId: repairedCardId,
    }
  })
}

function createRelationalTables(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS ${TALK_MODE_WORKSPACES_TABLE} (
      workspace_root TEXT PRIMARY KEY NOT NULL,
      active_board_id TEXT NOT NULL DEFAULT '${DEFAULT_TALK_MODE_BOARD_ID}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_BOARDS_TABLE} (
      workspace_root TEXT NOT NULL,
      board_id TEXT NOT NULL,
      sort_index INTEGER NOT NULL,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      PRIMARY KEY (workspace_root, board_id),
      UNIQUE (workspace_root, sort_index),
      FOREIGN KEY (workspace_root)
        REFERENCES ${TALK_MODE_WORKSPACES_TABLE}(workspace_root)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_THREADS_TABLE} (
      workspace_root TEXT NOT NULL,
      thread_root_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (workspace_root, thread_root_id),
      FOREIGN KEY (workspace_root)
        REFERENCES ${TALK_MODE_WORKSPACES_TABLE}(workspace_root)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_RUNS_TABLE} (
      workspace_root TEXT NOT NULL,
      run_id TEXT NOT NULL,
      thread_root_id TEXT NOT NULL,
      workflow_label TEXT,
      app_id TEXT,
      file_path TEXT,
      secondary_file_path TEXT,
      file_context_key TEXT,
      output_directory_relative_path TEXT,
      prompt TEXT NOT NULL,
      task_context_json TEXT,
      instruction_skills_json TEXT,
      selected_tool_ids_json TEXT,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
      exit_code INTEGER,
      PRIMARY KEY (workspace_root, run_id),
      FOREIGN KEY (workspace_root, thread_root_id)
        REFERENCES ${TALK_MODE_THREADS_TABLE}(workspace_root, thread_root_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_RUN_PROMPT_EDITS_TABLE} (
      workspace_root TEXT NOT NULL,
      run_id TEXT NOT NULL,
      edit_index INTEGER NOT NULL,
      edit_id TEXT NOT NULL,
      label TEXT NOT NULL,
      original_text TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (workspace_root, run_id, edit_index),
      UNIQUE (workspace_root, run_id, edit_id),
      FOREIGN KEY (workspace_root, run_id)
        REFERENCES ${TALK_MODE_RUNS_TABLE}(workspace_root, run_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_RUN_ATTACHMENTS_TABLE} (
      workspace_root TEXT NOT NULL,
      run_id TEXT NOT NULL,
      attachment_id TEXT NOT NULL,
      attachment_index INTEGER NOT NULL,
      display_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      source TEXT NOT NULL,
      PRIMARY KEY (workspace_root, run_id, attachment_id),
      UNIQUE (workspace_root, run_id, attachment_index),
      FOREIGN KEY (workspace_root, run_id)
        REFERENCES ${TALK_MODE_RUNS_TABLE}(workspace_root, run_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_RUN_EVENTS_TABLE} (
      workspace_root TEXT NOT NULL,
      run_id TEXT NOT NULL,
      event_index INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      event_json TEXT NOT NULL,
      PRIMARY KEY (workspace_root, run_id, event_index),
      FOREIGN KEY (workspace_root, run_id)
        REFERENCES ${TALK_MODE_RUNS_TABLE}(workspace_root, run_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_TASK_CARDS_TABLE} (
      workspace_root TEXT NOT NULL,
      card_id TEXT NOT NULL DEFAULT ('card-' || lower(hex(randomblob(16)))),
      thread_root_id TEXT NOT NULL,
      board_id TEXT NOT NULL DEFAULT '${DEFAULT_TALK_MODE_BOARD_ID}',
      label TEXT NOT NULL,
      summary TEXT NOT NULL,
      prompt TEXT NOT NULL,
      tool_ids_json TEXT,
      instruction_skills_json TEXT,
      x REAL NOT NULL,
      y REAL NOT NULL,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      minimized INTEGER NOT NULL DEFAULT 0 CHECK (minimized IN (0, 1)),
      PRIMARY KEY (workspace_root, card_id),
      FOREIGN KEY (workspace_root, thread_root_id)
        REFERENCES ${TALK_MODE_THREADS_TABLE}(workspace_root, thread_root_id)
        ON DELETE CASCADE,
      FOREIGN KEY (workspace_root, board_id)
        REFERENCES ${TALK_MODE_BOARDS_TABLE}(workspace_root, board_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CARD_ATTACHMENTS_TABLE} (
      workspace_root TEXT NOT NULL,
      card_id TEXT NOT NULL,
      attachment_id TEXT NOT NULL,
      attachment_index INTEGER NOT NULL,
      display_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      source TEXT NOT NULL,
      PRIMARY KEY (workspace_root, card_id, attachment_id),
      UNIQUE (workspace_root, card_id, attachment_index),
      FOREIGN KEY (workspace_root, card_id)
        REFERENCES ${TALK_MODE_TASK_CARDS_TABLE}(workspace_root, card_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_TASK_CARD_GROUPS_TABLE} (
      workspace_root TEXT NOT NULL,
      group_id TEXT NOT NULL,
      board_id TEXT NOT NULL DEFAULT '${DEFAULT_TALK_MODE_BOARD_ID}',
      label TEXT NOT NULL,
      x REAL NOT NULL,
      y REAL NOT NULL,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      PRIMARY KEY (workspace_root, group_id),
      FOREIGN KEY (workspace_root)
        REFERENCES ${TALK_MODE_WORKSPACES_TABLE}(workspace_root)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE} (
      workspace_root TEXT NOT NULL,
      group_id TEXT NOT NULL,
      card_id TEXT NOT NULL,
      card_index INTEGER NOT NULL,
      PRIMARY KEY (workspace_root, group_id, card_id),
      UNIQUE (workspace_root, group_id, card_index),
      UNIQUE (workspace_root, card_id),
      FOREIGN KEY (workspace_root, group_id)
        REFERENCES ${TALK_MODE_TASK_CARD_GROUPS_TABLE}(workspace_root, group_id)
        ON DELETE CASCADE,
      FOREIGN KEY (workspace_root, card_id)
        REFERENCES ${TALK_MODE_TASK_CARDS_TABLE}(workspace_root, card_id)
        ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS talk_mode_runs_by_thread
      ON ${TALK_MODE_RUNS_TABLE}(workspace_root, thread_root_id, created_at);
    CREATE INDEX IF NOT EXISTS talk_mode_attachments_by_run
      ON ${TALK_MODE_RUN_ATTACHMENTS_TABLE}(workspace_root, run_id, attachment_index);
    CREATE INDEX IF NOT EXISTS talk_mode_events_by_run
      ON ${TALK_MODE_RUN_EVENTS_TABLE}(workspace_root, run_id, event_index);
    CREATE INDEX IF NOT EXISTS talk_mode_cards_by_thread
      ON ${TALK_MODE_TASK_CARDS_TABLE}(workspace_root, thread_root_id);
    CREATE INDEX IF NOT EXISTS talk_mode_attachments_by_card
      ON ${TALK_MODE_CARD_ATTACHMENTS_TABLE}(workspace_root, card_id, attachment_index);
    CREATE INDEX IF NOT EXISTS talk_mode_groups_by_workspace
      ON ${TALK_MODE_TASK_CARD_GROUPS_TABLE}(workspace_root, created_at_ms);
  `)
  ensureTalkRunTaskContextColumn(database)
  ensureTalkRunInstructionSkillsColumn(database)
  ensureTalkRunSelectedToolIdsColumn(database)
  ensureTalkTaskCardToolIdsColumn(database)
  ensureTalkTaskCardInstructionSkillsColumn(database)
  ensureTalkModeBoardColumns(database)
  database.exec(`
    CREATE INDEX IF NOT EXISTS talk_mode_cards_by_board
      ON ${TALK_MODE_TASK_CARDS_TABLE}(workspace_root, board_id, created_at_ms);
    CREATE INDEX IF NOT EXISTS talk_mode_groups_by_board
      ON ${TALK_MODE_TASK_CARD_GROUPS_TABLE}(workspace_root, board_id, created_at_ms);
  `)
}

function createCustomWidgetTables(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CUSTOM_WIDGETS_TABLE} (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      board_id TEXT NOT NULL,
      widget_index INTEGER NOT NULL,
      template_id TEXT,
      name TEXT NOT NULL,
      instructions TEXT NOT NULL,
      display TEXT NOT NULL CHECK (display IN ('feed', 'numbers', 'metrics', 'numbers-grid', 'bar-chart', 'line-charts', 'calendar')),
      layout TEXT NOT NULL CHECK (layout IN ('feed-list', 'numbers-highlight', 'metrics-grid', 'numbers-grid', 'bar-chart', 'line-charts', 'calendar-agenda', 'calendar-itinerary', 'calendar-days')),
      x REAL NOT NULL,
      y REAL NOT NULL,
      minimized INTEGER NOT NULL CHECK (minimized IN (0, 1)),
      result_updated_at TEXT,
      PRIMARY KEY (workspace_root, widget_id),
      UNIQUE (workspace_root, widget_index),
      FOREIGN KEY (workspace_root, board_id)
        REFERENCES ${TALK_MODE_BOARDS_TABLE}(workspace_root, board_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CUSTOM_WIDGET_CONNECTIONS_TABLE} (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      connection_index INTEGER NOT NULL,
      connection_id TEXT NOT NULL,
      PRIMARY KEY (workspace_root, widget_id, connection_index),
      UNIQUE (workspace_root, widget_id, connection_id),
      FOREIGN KEY (workspace_root, widget_id)
        REFERENCES ${TALK_MODE_CUSTOM_WIDGETS_TABLE}(workspace_root, widget_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CUSTOM_WIDGET_FEED_ITEMS_TABLE} (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      item_index INTEGER NOT NULL,
      source TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT,
      url TEXT,
      published_at TEXT,
      PRIMARY KEY (workspace_root, widget_id, item_index),
      FOREIGN KEY (workspace_root, widget_id)
        REFERENCES ${TALK_MODE_CUSTOM_WIDGETS_TABLE}(workspace_root, widget_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CUSTOM_WIDGET_FEED_METRICS_TABLE} (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      item_index INTEGER NOT NULL,
      metric_index INTEGER NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('score', 'comments', 'likes', 'replies', 'views', 'other')),
      label TEXT NOT NULL,
      value REAL NOT NULL,
      PRIMARY KEY (workspace_root, widget_id, item_index, metric_index),
      FOREIGN KEY (workspace_root, widget_id, item_index)
        REFERENCES ${TALK_MODE_CUSTOM_WIDGET_FEED_ITEMS_TABLE}(workspace_root, widget_id, item_index)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CUSTOM_WIDGET_NUMBER_GROUPS_TABLE} (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      group_index INTEGER NOT NULL,
      title TEXT,
      PRIMARY KEY (workspace_root, widget_id, group_index),
      FOREIGN KEY (workspace_root, widget_id)
        REFERENCES ${TALK_MODE_CUSTOM_WIDGETS_TABLE}(workspace_root, widget_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CUSTOM_WIDGET_NUMBER_VALUES_TABLE} (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      group_index INTEGER NOT NULL,
      value_index INTEGER NOT NULL,
      label TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (workspace_root, widget_id, group_index, value_index),
      FOREIGN KEY (workspace_root, widget_id, group_index)
        REFERENCES ${TALK_MODE_CUSTOM_WIDGET_NUMBER_GROUPS_TABLE}(workspace_root, widget_id, group_index)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CUSTOM_WIDGET_METRIC_GROUPS_TABLE} (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      group_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      columns INTEGER NOT NULL CHECK (columns IN (1, 2, 3, 4)),
      PRIMARY KEY (workspace_root, widget_id, group_index),
      FOREIGN KEY (workspace_root, widget_id)
        REFERENCES ${TALK_MODE_CUSTOM_WIDGETS_TABLE}(workspace_root, widget_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CUSTOM_WIDGET_METRIC_VALUES_TABLE} (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      group_index INTEGER NOT NULL,
      metric_index INTEGER NOT NULL,
      label TEXT NOT NULL,
      value TEXT,
      detail TEXT,
      chart TEXT CHECK (chart IN ('line', 'bar')),
      highlight TEXT CHECK (highlight IN ('highest', 'clicked', 'latest')),
      period_label TEXT,
      currency TEXT,
      comparison_value REAL,
      comparison_period_label TEXT,
      PRIMARY KEY (workspace_root, widget_id, group_index, metric_index),
      FOREIGN KEY (workspace_root, widget_id, group_index)
        REFERENCES ${TALK_MODE_CUSTOM_WIDGET_METRIC_GROUPS_TABLE}(workspace_root, widget_id, group_index)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CUSTOM_WIDGET_METRIC_POINTS_TABLE} (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      group_index INTEGER NOT NULL,
      metric_index INTEGER NOT NULL,
      point_index INTEGER NOT NULL,
      date TEXT NOT NULL,
      value REAL NOT NULL CHECK (value >= 0),
      PRIMARY KEY (workspace_root, widget_id, group_index, metric_index, point_index),
      FOREIGN KEY (workspace_root, widget_id, group_index, metric_index)
        REFERENCES ${TALK_MODE_CUSTOM_WIDGET_METRIC_VALUES_TABLE}(workspace_root, widget_id, group_index, metric_index)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CUSTOM_WIDGET_CALENDAR_EVENTS_TABLE} (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      event_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      ends_at TEXT,
      all_day INTEGER NOT NULL CHECK (all_day IN (0, 1)),
      location TEXT,
      description TEXT,
      url TEXT,
      PRIMARY KEY (workspace_root, widget_id, event_index),
      FOREIGN KEY (workspace_root, widget_id)
        REFERENCES ${TALK_MODE_CUSTOM_WIDGETS_TABLE}(workspace_root, widget_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${TALK_MODE_CUSTOM_WIDGET_ACTIONS_TABLE} (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      target_kind TEXT NOT NULL CHECK (target_kind IN ('feed-item', 'numbers-value', 'metric-value', 'metric-point', 'calendar-event')),
      group_index INTEGER NOT NULL,
      target_index INTEGER NOT NULL,
      point_index INTEGER NOT NULL DEFAULT -1,
      action_index INTEGER NOT NULL,
      label TEXT NOT NULL,
      PRIMARY KEY (workspace_root, widget_id, target_kind, group_index, target_index, point_index, action_index),
      FOREIGN KEY (workspace_root, widget_id)
        REFERENCES ${TALK_MODE_CUSTOM_WIDGETS_TABLE}(workspace_root, widget_id)
        ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS talk_mode_custom_widgets_by_board
      ON ${TALK_MODE_CUSTOM_WIDGETS_TABLE}(workspace_root, board_id, widget_index);
  `)
  ensureColumn(
    database,
    TALK_MODE_WORKSPACES_TABLE,
    'custom_widgets_initialized_at',
    'TEXT',
  )
}

function migrateCustomMetricHistory(database) {
  const columns = database.prepare(`PRAGMA table_info(${TALK_MODE_CUSTOM_WIDGET_METRIC_VALUES_TABLE})`).all()
  if (columns.some((column) => column.name === 'chart')) return

  const tables = [TALK_MODE_CUSTOM_WIDGET_METRIC_VALUES_TABLE, TALK_MODE_CUSTOM_WIDGET_METRIC_GROUPS_TABLE, TALK_MODE_CUSTOM_WIDGET_ACTIONS_TABLE]
  const oldColumns = new Map(tables.map((table) => [table,
    database.prepare(`PRAGMA table_info(${table})`).all().map((column) => `"${column.name}"`).join(', '),
  ]))
  for (const table of tables) database.exec(`ALTER TABLE ${table} RENAME TO ${table}_before_history`)
  createCustomWidgetTables(database)
  for (const table of [TALK_MODE_CUSTOM_WIDGET_METRIC_GROUPS_TABLE, TALK_MODE_CUSTOM_WIDGET_METRIC_VALUES_TABLE, TALK_MODE_CUSTOM_WIDGET_ACTIONS_TABLE]) {
    const names = oldColumns.get(table)
    database.exec(`INSERT INTO ${table} (${names}) SELECT ${names} FROM ${table}_before_history`)
  }
  for (const table of tables) database.exec(`DROP TABLE ${table}_before_history`)
  if (database.pragma('foreign_key_check').length > 0) throw new Error('Metric history migration failed its foreign key check.')
}

function migrateLatestMetricHighlight(database) {
  // The auto-refresh branch also used version 28, with scalar metric tables.
  // Its databases still need chart history before the highlight migration.
  migrateCustomMetricHistory(database)
  const values = TALK_MODE_CUSTOM_WIDGET_METRIC_VALUES_TABLE
  const points = TALK_MODE_CUSTOM_WIDGET_METRIC_POINTS_TABLE
  // Recreate both tables together so point foreign keys reference the new values table.
  for (const table of [points, values]) {
    database.exec(`ALTER TABLE ${table} RENAME TO ${table}_before_latest`)
  }
  createCustomWidgetTables(database)
  for (const table of [values, points]) {
    database.exec(`INSERT INTO ${table} SELECT * FROM ${table}_before_latest`)
  }
  for (const table of [points, values]) database.exec(`DROP TABLE ${table}_before_latest`)
  if (database.pragma('foreign_key_check').length > 0) {
    throw new Error('Latest metric highlight migration failed its foreign key check.')
  }
}

function migrateDedicatedChartWidgets(database) {
  // Recreate the widget table's CHECK constraints with all dependent rows intact.
  // Parent-first insertion and child-first deletion retain foreign key integrity.
  const tables = [
    TALK_MODE_CUSTOM_WIDGETS_TABLE,
    TALK_MODE_CUSTOM_WIDGET_CONNECTIONS_TABLE,
    TALK_MODE_CUSTOM_WIDGET_FEED_ITEMS_TABLE,
    TALK_MODE_CUSTOM_WIDGET_FEED_METRICS_TABLE,
    TALK_MODE_CUSTOM_WIDGET_NUMBER_GROUPS_TABLE,
    TALK_MODE_CUSTOM_WIDGET_NUMBER_VALUES_TABLE,
    TALK_MODE_CUSTOM_WIDGET_METRIC_GROUPS_TABLE,
    TALK_MODE_CUSTOM_WIDGET_METRIC_VALUES_TABLE,
    TALK_MODE_CUSTOM_WIDGET_METRIC_POINTS_TABLE,
    TALK_MODE_CUSTOM_WIDGET_CALENDAR_EVENTS_TABLE,
    TALK_MODE_CUSTOM_WIDGET_ACTIONS_TABLE,
  ]
  const columns = new Map(tables.map((table) => [table,
    database.prepare(`PRAGMA table_info(${table})`).all().map((column) => `"${column.name}"`).join(', '),
  ]))
  for (const table of tables) {
    database.exec(`CREATE TEMP TABLE ${table}_before_chart_types AS SELECT * FROM ${table}`)
  }
  for (const table of [...tables].reverse()) database.exec(`DROP TABLE ${table}`)
  createCustomWidgetTables(database)
  ensureCustomWidgetRefreshColumns(database)
  for (const table of tables) {
    const names = columns.get(table)
    database.exec(`INSERT INTO ${table} (${names}) SELECT ${names} FROM ${table}_before_chart_types`)
    database.exec(`DROP TABLE ${table}_before_chart_types`)
  }
  if (database.pragma('foreign_key_check').length > 0) {
    throw new Error('Chart widget migration failed its foreign key check.')
  }
}


function ensureColumn(database, tableName, columnName, definition) {
  const columns = database.prepare(`PRAGMA table_info(${tableName})`).all()
  if (columns.some((column) => column.name === columnName)) {
    return
  }
  database.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition};`)
}

function ensureCustomWidgetRefreshColumns(database) {
  ensureColumn(database, TALK_MODE_CUSTOM_WIDGETS_TABLE, 'next_refresh_at', 'TEXT')
  ensureColumn(database, TALK_MODE_CUSTOM_WIDGETS_TABLE, 'refresh_pause_reason', 'TEXT')
  ensureColumn(database, TALK_MODE_CUSTOM_WIDGETS_TABLE, 'refresh_interval_minutes',
    `INTEGER NOT NULL DEFAULT ${DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES}`)
}

function ensureSchema25CompatibilityColumns(database) {
  ensureColumn(
    database,
    TALK_MODE_TASK_CARDS_TABLE,
    'instruction_skills_json',
    'TEXT',
  )
  ensureColumn(
    database,
    TALK_MODE_RUNS_TABLE,
    'instruction_skills_json',
    'TEXT',
  )
  ensureColumn(
    database,
    TALK_MODE_RUNS_TABLE,
    'selected_tool_ids_json',
    'TEXT',
  )
}

function ensureTalkModeBoardColumns(database) {
  ensureColumn(
    database,
    TALK_MODE_WORKSPACES_TABLE,
    'active_board_id',
    `TEXT NOT NULL DEFAULT '${DEFAULT_TALK_MODE_BOARD_ID}'`,
  )
  ensureColumn(
    database,
    TALK_MODE_TASK_CARDS_TABLE,
    'board_id',
    `TEXT NOT NULL DEFAULT '${DEFAULT_TALK_MODE_BOARD_ID}'`,
  )
  ensureColumn(
    database,
    TALK_MODE_TASK_CARD_GROUPS_TABLE,
    'board_id',
    `TEXT NOT NULL DEFAULT '${DEFAULT_TALK_MODE_BOARD_ID}'`,
  )
}

function ensureTalkRunTaskContextColumn(database) {
  const columns = database
    .prepare(`PRAGMA table_info(${TALK_MODE_RUNS_TABLE})`)
    .all()
  if (columns.some((column) => column.name === 'task_context_json')) {
    return
  }

  database.exec(`
    ALTER TABLE ${TALK_MODE_RUNS_TABLE}
      ADD COLUMN task_context_json TEXT;
  `)
}

function ensureTalkRunInstructionSkillsColumn(database) {
  const columns = database
    .prepare(`PRAGMA table_info(${TALK_MODE_RUNS_TABLE})`)
    .all()
  if (columns.some((column) => column.name === 'instruction_skills_json')) {
    return
  }

  database.exec(`
    ALTER TABLE ${TALK_MODE_RUNS_TABLE}
      ADD COLUMN instruction_skills_json TEXT;
  `)
}

function ensureTalkRunSelectedToolIdsColumn(database) {
  const columns = database
    .prepare(`PRAGMA table_info(${TALK_MODE_RUNS_TABLE})`)
    .all()
  if (columns.some((column) => column.name === 'selected_tool_ids_json')) {
    return
  }

  database.exec(`
    ALTER TABLE ${TALK_MODE_RUNS_TABLE}
      ADD COLUMN selected_tool_ids_json TEXT;
  `)
}

function ensureTalkTaskCardToolIdsColumn(database) {
  const columns = database
    .prepare(`PRAGMA table_info(${TALK_MODE_TASK_CARDS_TABLE})`)
    .all()
  if (columns.some((column) => column.name === 'tool_ids_json')) {
    return
  }

  database.exec(`
    ALTER TABLE ${TALK_MODE_TASK_CARDS_TABLE}
      ADD COLUMN tool_ids_json TEXT;
  `)
}

function ensureTalkTaskCardInstructionSkillsColumn(database) {
  const columns = database
    .prepare(`PRAGMA table_info(${TALK_MODE_TASK_CARDS_TABLE})`)
    .all()
  if (columns.some((column) => column.name === 'instruction_skills_json')) {
    return
  }

  database.exec(`
    ALTER TABLE ${TALK_MODE_TASK_CARDS_TABLE}
      ADD COLUMN instruction_skills_json TEXT;
  `)
}

function migrateTaskCardGroupsToNormalizedTables(database) {
  const columns = database
    .prepare(`PRAGMA table_info(${TALK_MODE_TASK_CARD_GROUPS_TABLE})`)
    .all()
  const hasLegacyCardIdsJson = columns.some(
    (column) => column.name === 'card_ids_json',
  )
  if (!hasLegacyCardIdsJson) {
    createRelationalTables(database)
    return
  }

  const legacyTable = `${TALK_MODE_TASK_CARD_GROUPS_TABLE}_legacy_json`
  const legacyGroups = database
    .prepare(
      `
        SELECT *
        FROM ${TALK_MODE_TASK_CARD_GROUPS_TABLE}
        ORDER BY created_at_ms, group_id
      `,
    )
    .all()

  database.exec(`
    DROP INDEX IF EXISTS talk_mode_groups_by_workspace;
    ALTER TABLE ${TALK_MODE_TASK_CARD_GROUPS_TABLE}
      RENAME TO ${legacyTable};
  `)
  createRelationalTables(database)

  for (const row of legacyGroups) {
    const cardIds = JSON.parse(row.card_ids_json)
    if (cardIds.length === 0) {
      continue
    }
    upsertTaskCardGroup(database, row.workspace_root, {
      groupId: row.group_id,
      label: row.label,
      x: row.x,
      y: row.y,
      cardIds,
      createdAtMs: row.created_at_ms,
      updatedAtMs: row.updated_at_ms,
    })
  }

  database.exec(`DROP TABLE ${legacyTable};`)
}

function createLegacySnapshotTable(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS ${TALK_MODE_WORKSPACE_STATES_TABLE} (
      workspace_root TEXT PRIMARY KEY NOT NULL,
      state_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `)
}

function createClassicTaskStorageMigrationTable(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS ${CLASSIC_TASK_STORAGE_MIGRATIONS_TABLE} (
      workspace_root TEXT PRIMARY KEY NOT NULL,
      storage_key TEXT NOT NULL,
      manifest_json TEXT NOT NULL,
      migrated_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `)
}

export function removeTaskConvertedHallwayIntentions(database) {
  const convertedWhereClause = `
    intention.status = 'done'
    OR EXISTS (
      SELECT 1
      FROM ${HALLWAY_INTENTION_MOVES_TABLE} AS move
      WHERE move.workspace_root = intention.workspace_root
        AND move.intention_id = intention.intention_id
        AND move.status IN ('running', 'completed', 'failed')
    )
  `
  const completedAt = nowIso()

  database
    .prepare(
      `
        UPDATE ${HALLWAY_DISCUSSIONS_TABLE} AS discussion
        SET status = 'completed',
            updated_at = ?,
            completed_at = COALESCE(completed_at, ?)
        WHERE discussion.status = 'active'
          AND EXISTS (
            SELECT 1
            FROM ${HALLWAY_INTENTIONS_TABLE} AS intention
            WHERE intention.workspace_root = discussion.workspace_root
              AND intention.intention_id = discussion.intention_id
              AND (${convertedWhereClause})
          )
      `,
    )
    .run(completedAt, completedAt)

  const result = database
    .prepare(
      `
        DELETE FROM ${HALLWAY_INTENTIONS_TABLE} AS intention
        WHERE ${convertedWhereClause}
      `,
    )
    .run()

  if (result.changes > 0) {
    console.info('[talk-mode-state] Removed task-converted Holding intentions.', {
      removedIntentionCount: result.changes,
    })
  }
}

const TALK_MODE_STATE_MIGRATIONS = [
  {
    version: 1,
    up(database) {
      createLegacySnapshotTable(database)
    },
  },
  {
    version: 2,
    up(database) {
      createRelationalTables(database)
      migrateLegacySnapshotsToRelationalTables(database)
      const foreignKeyViolations = database.pragma('foreign_key_check')
      if (foreignKeyViolations.length > 0) {
        throw new Error(
          `Talk mode state migration produced ${foreignKeyViolations.length} foreign key violation(s).`,
        )
      }
    },
  },
  {
    version: 3,
    up(database) {
      createRelationalTables(database)
      createClassicTaskStorageMigrationTable(database)
    },
  },
  {
    version: 4,
    up(database) {
      createRelationalTables(database)
      createClassicTaskStorageMigrationTable(database)
    },
  },
  {
    version: 5,
    up(database) {
      createHallwayIntentionsTables(database)
    },
  },
  {
    version: 6,
    up(database) {
      ensureHallwayResultTextColumn(database)
    },
  },
  {
    version: 7,
    up(database) {
      ensureHallwayTaskDraftColumns(database)
    },
  },
  {
    version: 8,
    up(database) {
      createHallwayDiscussionTables(database)
    },
  },
  {
    version: 9,
    up(database) {
      createHallwayDiscussionTables(database)
    },
  },
  {
    version: 10,
    up(database) {
      ensureTalkRunTaskContextColumn(database)
      ensureHallwayTaskContextColumn(database)
    },
  },
  {
    version: 11,
    up(database) {
      createHallwayDiscussionTables(database)
    },
  },
  {
    version: 12,
    up(database) {
      createHallwayDiscussionTables(database)
    },
  },
  {
    version: 13,
    up(database) {
      createHallwayIntentionsTables(database)
      createHallwayDiscussionTables(database)
      removeTaskConvertedHallwayIntentions(database)
    },
  },
  {
    version: 14,
    up(database) {
      migrateHallwayAtomicReplyPersistence(database)
    },
  },
  {
    version: 15,
    up(database) {
      createHallwayDiscussionTables(database)
    },
  },
  {
    version: 16,
    up(database) {
      dropLegacyHallwayDiscussionOperations(database)
    },
  },
  {
    version: 17,
    up(database) {
      ensureTalkTaskCardToolIdsColumn(database)
    },
  },
  {
    version: 18,
    up(database) {
      createRelationalTables(database)
    },
  },
  {
    version: 19,
    up(database) {
      createRelationalTables(database)
    },
  },
  {
    version: 20,
    up(database) {
      migrateTaskCardGroupsToNormalizedTables(database)
    },
  },
  {
    version: 21,
    up(database) {
      ensureTalkTaskCardInstructionSkillsColumn(database)
    },
  },
  {
    version: 22,
    up(database) {
      ensureTalkRunInstructionSkillsColumn(database)
    },
  },
  {
    version: 24,
    up(database) {
      ensureTalkRunSelectedToolIdsColumn(database)
    },
  },
  {
    version: 25,
    up(database) {
      createRelationalTables(database)
      const workspaces = database
        .prepare(`SELECT workspace_root FROM ${TALK_MODE_WORKSPACES_TABLE}`)
        .all()
      for (const workspace of workspaces) {
        ensureDefaultBoard(database, workspace.workspace_root)
      }
    },
  },
  {
    version: 22,
    up(database) {
      ensureColumn(
        database,
        TALK_MODE_TASK_CARDS_TABLE,
        'instruction_skills_json',
        'TEXT',
      )
      ensureColumn(
        database,
        TALK_MODE_RUNS_TABLE,
        'instruction_skills_json',
        'TEXT',
      )
    },
  },
  {
    version: 24,
    up(database) {
      ensureColumn(
        database,
        TALK_MODE_RUNS_TABLE,
        'selected_tool_ids_json',
        'TEXT',
      )
    },
  },
  {
    version: 25,
    up(database) {
      createRelationalTables(database)
      ensureSchema25CompatibilityColumns(database)
      const workspaces = database
        .prepare(`SELECT workspace_root FROM ${TALK_MODE_WORKSPACES_TABLE}`)
        .all()
      for (const workspace of workspaces) {
        ensureDefaultBoard(database, workspace.workspace_root)
      }
    },
  },
  {
    version: 26,
    up(database) {
      createCustomWidgetTables(database)
    },
  },
  {
    version: 27,
    up() {
      // Version 27 briefly stored widget instruction images. Keep the version
      // readable for databases opened by that build; no image data is used.
    },
  },
  {
    version: 28,
    up: migrateCustomMetricHistory,
  },
  {
    version: 29,
    up: migrateLatestMetricHighlight,
  },
  { version: 31, up: migrateDedicatedChartWidgets },
  {
    version: 32,
    up(database) {
      ensureCustomWidgetRefreshColumns(database)
      // Preserve deadlines and pauses from the original auto-refresh build.
      // The manual-refresh build left these columns empty after ordinary saves.
      const update = database.prepare(`
        UPDATE ${TALK_MODE_CUSTOM_WIDGETS_TABLE} SET next_refresh_at = ?
        WHERE workspace_root = ? AND widget_id = ?
      `)
      for (const row of database.prepare(`
        SELECT * FROM ${TALK_MODE_CUSTOM_WIDGETS_TABLE}
        WHERE next_refresh_at IS NULL AND result_updated_at IS NOT NULL
      `).all()) {
        update.run(
          createCustomWidgetRefreshState(row.result_updated_at, row.refresh_interval_minutes).nextRefreshAt,
          row.workspace_root,
          row.widget_id,
        )
      }
    },
  },
]

function insertBoard(database, workspaceRoot, board) {
  assertTalkModeBoard(board)
  database
    .prepare(
      `
        INSERT INTO ${TALK_MODE_BOARDS_TABLE} (
          workspace_root,
          board_id,
          sort_index,
          created_at_ms,
          updated_at_ms
        ) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(workspace_root, board_id) DO UPDATE SET
          sort_index = excluded.sort_index,
          created_at_ms = excluded.created_at_ms,
          updated_at_ms = excluded.updated_at_ms
      `,
    )
    .run(
      workspaceRoot,
      board.boardId,
      board.sortIndex,
      board.createdAtMs,
      board.updatedAtMs,
    )
}

function ensureDefaultBoard(database, workspaceRoot) {
  const existing = database
    .prepare(
      `
        SELECT board_id
        FROM ${TALK_MODE_BOARDS_TABLE}
        WHERE workspace_root = ? AND board_id = ?
      `,
    )
    .get(workspaceRoot, DEFAULT_TALK_MODE_BOARD_ID)
  if (existing) {
    return
  }
  insertBoard(database, workspaceRoot, createDefaultTalkModeBoard())
}

function ensureWorkspace(database, workspaceRoot, updatedAt = nowIso()) {
  database
    .prepare(
      `
        INSERT INTO ${TALK_MODE_WORKSPACES_TABLE} (
          workspace_root,
          updated_at
        ) VALUES (?, ?)
        ON CONFLICT(workspace_root) DO UPDATE SET
          updated_at = excluded.updated_at
      `,
    )
    .run(workspaceRoot, updatedAt)
  ensureDefaultBoard(database, workspaceRoot)
}

function insertThread(database, workspaceRoot, threadRootId, createdAt) {
  database
    .prepare(
      `
        INSERT INTO ${TALK_MODE_THREADS_TABLE} (
          workspace_root,
          thread_root_id,
          created_at
        ) VALUES (?, ?, ?)
        ON CONFLICT(workspace_root, thread_root_id) DO NOTHING
      `,
    )
    .run(workspaceRoot, threadRootId, createdAt)
}

function insertRun(database, workspaceRoot, run) {
  const compactedRun = compactTalkModeRunForStore(run)
  insertThread(database, workspaceRoot, compactedRun.threadRootId, compactedRun.createdAt)
  database
    .prepare(
      `
        INSERT INTO ${TALK_MODE_RUNS_TABLE} (
          workspace_root,
          run_id,
          thread_root_id,
          workflow_label,
          app_id,
          file_path,
          secondary_file_path,
          file_context_key,
          output_directory_relative_path,
          prompt,
          task_context_json,
          instruction_skills_json,
          selected_tool_ids_json,
          created_at,
          status,
          exit_code
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(workspace_root, run_id) DO UPDATE SET
          thread_root_id = excluded.thread_root_id,
          workflow_label = excluded.workflow_label,
          app_id = excluded.app_id,
          file_path = excluded.file_path,
          secondary_file_path = excluded.secondary_file_path,
          file_context_key = excluded.file_context_key,
          output_directory_relative_path = excluded.output_directory_relative_path,
          prompt = excluded.prompt,
          instruction_skills_json = excluded.instruction_skills_json,
          selected_tool_ids_json = excluded.selected_tool_ids_json,
          created_at = excluded.created_at,
          status = excluded.status,
          exit_code = excluded.exit_code
      `,
    )
    .run(
      workspaceRoot,
      compactedRun.id,
      compactedRun.threadRootId,
      compactedRun.workflowLabel ?? null,
      compactedRun.appId ?? null,
      compactedRun.filePath ?? null,
      compactedRun.secondaryFilePath ?? null,
      compactedRun.fileContextKey ?? null,
      compactedRun.outputDirectoryRelativePath ?? null,
      compactedRun.prompt,
      compactedRun.taskContext ? JSON.stringify(compactedRun.taskContext) : null,
      compactedRun.instructionSkills
        ? JSON.stringify(compactedRun.instructionSkills)
        : null,
      compactedRun.selectedToolIds
        ? JSON.stringify(compactedRun.selectedToolIds)
        : null,
      compactedRun.createdAt,
      compactedRun.status,
      Number.isFinite(compactedRun.exitCode) ? compactedRun.exitCode : null,
    )
  insertPromptEdits(database, workspaceRoot, compactedRun.id, compactedRun.promptEdits)
  insertRunAttachments(
    database,
    workspaceRoot,
    compactedRun.id,
    compactedRun.displayAttachments,
  )
  insertRunEvents(database, workspaceRoot, compactedRun.id, compactedRun.events)
}

function insertPromptEdits(database, workspaceRoot, runId, promptEdits) {
  database
    .prepare(
      `
        DELETE FROM ${TALK_MODE_RUN_PROMPT_EDITS_TABLE}
        WHERE workspace_root = ? AND run_id = ?
      `,
    )
    .run(workspaceRoot, runId)

  if (!Array.isArray(promptEdits) || promptEdits.length === 0) {
    return
  }

  const insertStatement = database.prepare(
    `
      INSERT INTO ${TALK_MODE_RUN_PROMPT_EDITS_TABLE} (
        workspace_root,
        run_id,
        edit_index,
        edit_id,
        label,
        original_text,
        value
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
  )

  promptEdits.forEach((edit, index) => {
    insertStatement.run(
      workspaceRoot,
      runId,
      index,
      edit.id,
      compactTalkImageDataUrlString(edit.label),
      compactTalkImageDataUrlString(edit.originalText),
      compactTalkImageDataUrlString(edit.value),
    )
  })
}

function insertRunEvents(database, workspaceRoot, runId, events) {
  database
    .prepare(
      `
        DELETE FROM ${TALK_MODE_RUN_EVENTS_TABLE}
        WHERE workspace_root = ? AND run_id = ?
      `,
    )
    .run(workspaceRoot, runId)

  if (!Array.isArray(events) || events.length === 0) {
    return
  }

  const insertStatement = database.prepare(
    `
      INSERT INTO ${TALK_MODE_RUN_EVENTS_TABLE} (
        workspace_root,
        run_id,
        event_index,
        event_type,
        timestamp,
        event_json
      ) VALUES (?, ?, ?, ?, ?, ?)
    `,
  )

  events.forEach((event, eventIndex) => {
    const compactedEvent = compactTalkModeStateEventForStore(event)
    if (!compactedEvent) {
      return
    }
    insertStatement.run(
      workspaceRoot,
      runId,
      eventIndex,
      compactedEvent.type,
      typeof compactedEvent.timestamp === 'string' ? compactedEvent.timestamp : nowIso(),
      JSON.stringify(compactedEvent),
    )
  })
}

function insertTaskCard(database, workspaceRoot, card, { preserveCardId }) {
  const normalizedCard = normalizeTaskCardForStore(card)
  const insertWithCardIdStatement = database.prepare(
    `
      INSERT INTO ${TALK_MODE_TASK_CARDS_TABLE} (
        workspace_root,
        card_id,
        thread_root_id,
        board_id,
        label,
        summary,
        prompt,
        tool_ids_json,
        instruction_skills_json,
        x,
        y,
        created_at_ms,
        updated_at_ms,
        minimized
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING card_id
    `,
  )
  const insertGeneratedIdStatement = database.prepare(
    `
      INSERT INTO ${TALK_MODE_TASK_CARDS_TABLE} (
        workspace_root,
        thread_root_id,
        board_id,
        label,
        summary,
        prompt,
        tool_ids_json,
        instruction_skills_json,
        x,
        y,
        created_at_ms,
        updated_at_ms,
        minimized
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING card_id
    `,
  )
  const inserted =
    preserveCardId && normalizedCard.cardId
      ? insertWithCardIdStatement.get(
          workspaceRoot,
          normalizedCard.cardId,
          normalizedCard.threadRootId,
          normalizedCard.boardId,
          normalizedCard.label,
          normalizedCard.summary,
          normalizedCard.prompt,
          normalizedCard.toolIds ? JSON.stringify(normalizedCard.toolIds) : null,
          normalizedCard.instructionSkills
            ? JSON.stringify(normalizedCard.instructionSkills)
            : null,
          normalizedCard.x,
          normalizedCard.y,
          normalizedCard.createdAtMs,
          normalizedCard.updatedAtMs,
          boolToSql(normalizedCard.minimized),
        )
      : insertGeneratedIdStatement.get(
          workspaceRoot,
          normalizedCard.threadRootId,
          normalizedCard.boardId,
          normalizedCard.label,
          normalizedCard.summary,
          normalizedCard.prompt,
          normalizedCard.toolIds ? JSON.stringify(normalizedCard.toolIds) : null,
          normalizedCard.instructionSkills
            ? JSON.stringify(normalizedCard.instructionSkills)
            : null,
          normalizedCard.x,
          normalizedCard.y,
          normalizedCard.createdAtMs,
          normalizedCard.updatedAtMs,
          boolToSql(normalizedCard.minimized),
        )

  const cardId = inserted.card_id
  insertCardAttachments(
    database,
    workspaceRoot,
    cardId,
    normalizedCard.displayAttachments,
  )

  return {
    ...normalizedCard,
    cardId,
    ...(normalizedCard.minimized ? { minimized: true } : {}),
    ...(normalizedCard.displayAttachments.length > 0
      ? { displayAttachments: normalizedCard.displayAttachments }
      : {}),
  }
}

function upsertTaskCardGroup(database, workspaceRoot, group) {
  assertTaskCardGroup(group)
  const boardId =
    typeof group.boardId === 'string' && group.boardId.trim()
      ? group.boardId
      : DEFAULT_TALK_MODE_BOARD_ID
  const uniqueCardIds = [...new Set(group.cardIds)]
  const cardIdPlaceholders = uniqueCardIds.map(() => '?').join(', ')
  const existingCardCount = database
    .prepare(
      `
        SELECT COUNT(*) AS count
        FROM ${TALK_MODE_TASK_CARDS_TABLE}
        WHERE workspace_root = ?
          AND board_id = ?
          AND card_id IN (${cardIdPlaceholders})
      `,
    )
    .get(workspaceRoot, boardId, ...uniqueCardIds).count
  if (Number(existingCardCount) !== uniqueCardIds.length) {
    throw new Error('Talk mode task card group contains a card from another board.')
  }
  database
    .prepare(
      `
        INSERT INTO ${TALK_MODE_TASK_CARD_GROUPS_TABLE} (
          workspace_root,
          group_id,
          board_id,
          label,
          x,
          y,
          created_at_ms,
          updated_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(workspace_root, group_id) DO UPDATE SET
          board_id = excluded.board_id,
          label = excluded.label,
          x = excluded.x,
          y = excluded.y,
          updated_at_ms = excluded.updated_at_ms
      `,
    )
    .run(
      workspaceRoot,
      group.groupId,
      boardId,
      group.label,
      group.x,
      group.y,
      group.createdAtMs,
      group.updatedAtMs,
    )

  database
    .prepare(
      `
        UPDATE ${TALK_MODE_TASK_CARD_GROUPS_TABLE}
        SET updated_at_ms = ?
        WHERE workspace_root = ?
          AND group_id IN (
            SELECT group_id
            FROM ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE}
            WHERE workspace_root = ?
              AND card_id IN (${cardIdPlaceholders})
          )
      `,
    )
    .run(
      group.updatedAtMs,
      workspaceRoot,
      workspaceRoot,
      ...uniqueCardIds,
    )

  database
    .prepare(
      `
        DELETE FROM ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE}
        WHERE workspace_root = ?
          AND (
            group_id = ?
            OR card_id IN (${cardIdPlaceholders})
          )
      `,
    )
    .run(workspaceRoot, group.groupId, ...uniqueCardIds)

  const insertMember = database.prepare(
    `
      INSERT INTO ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE} (
        workspace_root,
        group_id,
        card_id,
        card_index
      ) VALUES (?, ?, ?, ?)
    `,
  )
  uniqueCardIds.forEach((cardId, cardIndex) => {
    insertMember.run(workspaceRoot, group.groupId, cardId, cardIndex)
  })

  deleteEmptyTaskCardGroups(database, workspaceRoot)

  return { ...group, boardId, cardIds: uniqueCardIds }
}

function insertTalkModeAttachments(
  database,
  {
    tableName,
    parentColumnName,
    workspaceRoot,
    parentId,
    attachments,
  },
) {
  database
    .prepare(
      `
        DELETE FROM ${tableName}
        WHERE workspace_root = ? AND ${parentColumnName} = ?
      `,
    )
    .run(workspaceRoot, parentId)

  if (!Array.isArray(attachments) || attachments.length === 0) {
    return
  }

  const insertStatement = database.prepare(
    `
      INSERT INTO ${tableName} (
        workspace_root,
        ${parentColumnName},
        attachment_id,
        attachment_index,
        display_name,
        mime_type,
        byte_size,
        created_at,
        source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
  )

  attachments.forEach((attachment, index) => {
    insertStatement.run(
      workspaceRoot,
      parentId,
      attachment.id,
      index,
      attachment.displayName,
      attachment.mimeType,
      attachment.byteSize,
      attachment.createdAt,
      attachment.source,
    )
  })
}

function insertRunAttachments(database, workspaceRoot, runId, attachments) {
  insertTalkModeAttachments(database, {
    tableName: TALK_MODE_RUN_ATTACHMENTS_TABLE,
    parentColumnName: 'run_id',
    workspaceRoot,
    parentId: runId,
    attachments,
  })
}

function insertCardAttachments(database, workspaceRoot, cardId, attachments) {
  insertTalkModeAttachments(database, {
    tableName: TALK_MODE_CARD_ATTACHMENTS_TABLE,
    parentColumnName: 'card_id',
    workspaceRoot,
    parentId: cardId,
    attachments,
  })
}

function readStoredAttachment(row) {
  return {
    id: row.attachment_id,
    displayName: row.display_name,
    mimeType: row.mime_type,
    byteSize: row.byte_size,
    createdAt: row.created_at,
    source: row.source,
  }
}

function insertStateRows(database, workspaceRoot, state, { preserveCardIds }) {
  assertTalkModeState(state)
  const updatedAt =
    typeof state.updatedAt === 'string' && state.updatedAt.trim()
      ? state.updatedAt
      : nowIso()
  ensureWorkspace(database, workspaceRoot, updatedAt)

  const boards = Array.isArray(state.boards) && state.boards.length > 0
    ? state.boards
    : [createDefaultTalkModeBoard()]
  for (const board of boards) {
    insertBoard(database, workspaceRoot, board)
  }
  const activeBoardId = boards.some(
    (board) => board.boardId === state.activeBoardId,
  )
    ? state.activeBoardId
    : DEFAULT_TALK_MODE_BOARD_ID
  database
    .prepare(
      `
        UPDATE ${TALK_MODE_WORKSPACES_TABLE}
        SET active_board_id = ?
        WHERE workspace_root = ?
      `,
    )
    .run(activeBoardId, workspaceRoot)

  const runs = Array.isArray(state.runs) ? state.runs : []
  for (const run of runs) {
    insertRun(database, workspaceRoot, run)
  }

  const threadRootIds = new Set(runs.map((run) => run.threadRootId))
  const cards = normalizeStoredTaskCardsForMigration(
    Array.isArray(state.taskCards) ? state.taskCards : [],
  ).filter((card) => threadRootIds.has(card.threadRootId))

  for (const card of cards) {
    insertTaskCard(database, workspaceRoot, card, { preserveCardId: preserveCardIds })
  }

  const cardIds = new Set(cards.map((card) => card.cardId).filter(Boolean))
  const taskCardGroups = Array.isArray(state.taskCardGroups)
    ? state.taskCardGroups
    : []
  for (const group of taskCardGroups) {
    const normalizedGroup = {
      ...group,
      cardIds: group.cardIds.filter((cardId) => cardIds.has(cardId)),
    }
    if (normalizedGroup.cardIds.length > 0) {
      upsertTaskCardGroup(database, workspaceRoot, normalizedGroup)
    }
  }
}

function migrateLegacySnapshotsToRelationalTables(database) {
  const legacyTable = database
    .prepare(
      `
        SELECT name
        FROM sqlite_master
        WHERE type = 'table' AND name = ?
      `,
    )
    .get(TALK_MODE_WORKSPACE_STATES_TABLE)
  if (!legacyTable) {
    return
  }

  const legacyRows = database
    .prepare(
      `
        SELECT workspace_root, state_json, updated_at
        FROM ${TALK_MODE_WORKSPACE_STATES_TABLE}
        ORDER BY workspace_root
      `,
    )
    .all()

  for (const row of legacyRows) {
    const state = JSON.parse(row.state_json)
    assertTalkModeState(state)
    insertStateRows(
      database,
      row.workspace_root,
      {
        ...state,
        updatedAt:
          typeof state.updatedAt === 'string' && state.updatedAt.trim()
            ? state.updatedAt
            : row.updated_at,
      },
      { preserveCardIds: true },
    )
  }
}

export function migrateTalkModeStateDatabase(database) {
  const currentVersion = readUserVersion(database)

  if (currentVersion > TALK_MODE_STATE_SCHEMA_VERSION) {
    throw new Error(
      `Talk mode state database version ${currentVersion} is newer than app schema ${TALK_MODE_STATE_SCHEMA_VERSION}.`,
    )
  }

  const pendingMigrations = TALK_MODE_STATE_MIGRATIONS.filter(
    (migration) => migration.version > currentVersion,
  )

  if (pendingMigrations.length === 0) {
    return currentVersion
  }

  const runPendingMigrations = database.transaction(() => {
    for (const migration of pendingMigrations) {
      migration.up(database)
      setUserVersion(database, migration.version)
    }
  })
  runPendingMigrations()

  return TALK_MODE_STATE_SCHEMA_VERSION
}

function buildLoadedState(database, workspaceRoot) {
  const workspace = database
    .prepare(
      `
        SELECT active_board_id, updated_at
        FROM ${TALK_MODE_WORKSPACES_TABLE}
        WHERE workspace_root = ?
      `,
    )
    .get(workspaceRoot)
  if (!workspace) {
    return null
  }

  const boards = database
    .prepare(
      `
        SELECT board_id, sort_index, created_at_ms, updated_at_ms
        FROM ${TALK_MODE_BOARDS_TABLE}
        WHERE workspace_root = ?
        ORDER BY sort_index, board_id
      `,
    )
    .all(workspaceRoot)
    .map((row) => ({
      boardId: row.board_id,
      sortIndex: row.sort_index,
      createdAtMs: row.created_at_ms,
      updatedAtMs: row.updated_at_ms,
    }))

  const runs = database
    .prepare(
      `
        SELECT *
        FROM ${TALK_MODE_RUNS_TABLE}
        WHERE workspace_root = ?
        ORDER BY created_at, run_id
      `,
    )
    .all(workspaceRoot)
    .map((row) => ({
      id: row.run_id,
      threadRootId: row.thread_root_id,
      workflowLabel: row.workflow_label,
      appId: row.app_id,
      filePath: row.file_path,
      secondaryFilePath: row.secondary_file_path,
      fileContextKey: row.file_context_key,
      outputDirectoryRelativePath: row.output_directory_relative_path,
      prompt: row.prompt,
      ...(row.task_context_json
        ? { taskContext: JSON.parse(row.task_context_json) }
        : {}),
      ...(row.instruction_skills_json
        ? { instructionSkills: JSON.parse(row.instruction_skills_json) }
        : {}),
      ...(row.selected_tool_ids_json
        ? { selectedToolIds: JSON.parse(row.selected_tool_ids_json) }
        : {}),
      createdAt: row.created_at,
      status: row.status,
      ...(row.exit_code === null ? {} : { exitCode: row.exit_code }),
      events: [],
    }))

  const runById = new Map(runs.map((run) => [run.id, run]))

  for (const attachment of database
    .prepare(
      `
        SELECT *
        FROM ${TALK_MODE_RUN_ATTACHMENTS_TABLE}
        WHERE workspace_root = ?
        ORDER BY run_id, attachment_index
      `,
    )
    .all(workspaceRoot)) {
    const run = runById.get(attachment.run_id)
    if (!run) {
      continue
    }
    if (!run.displayAttachments) {
      run.displayAttachments = []
    }
    run.displayAttachments.push(readStoredAttachment(attachment))
  }

  for (const edit of database
    .prepare(
      `
        SELECT *
        FROM ${TALK_MODE_RUN_PROMPT_EDITS_TABLE}
        WHERE workspace_root = ?
        ORDER BY run_id, edit_index
      `,
    )
    .all(workspaceRoot)) {
    const run = runById.get(edit.run_id)
    if (!run) {
      continue
    }
    if (!run.promptEdits) {
      run.promptEdits = []
    }
    run.promptEdits.push({
      id: edit.edit_id,
      label: edit.label,
      originalText: edit.original_text,
      value: edit.value,
    })
  }

  for (const event of database
    .prepare(
      `
        SELECT run_id, event_json
        FROM ${TALK_MODE_RUN_EVENTS_TABLE}
        WHERE workspace_root = ?
        ORDER BY run_id, event_index
      `,
    )
    .all(workspaceRoot)) {
    const run = runById.get(event.run_id)
    if (!run) {
      continue
    }
    run.events.push(JSON.parse(event.event_json))
  }

  const taskCards = database
    .prepare(
      `
        SELECT *
        FROM ${TALK_MODE_TASK_CARDS_TABLE}
        WHERE workspace_root = ?
        ORDER BY created_at_ms, card_id
      `,
    )
    .all(workspaceRoot)
    .map((row) => ({
      cardId: row.card_id,
      threadRootId: row.thread_root_id,
      boardId: row.board_id,
      label: row.label,
      summary: row.summary,
      prompt: row.prompt,
      ...(row.tool_ids_json
        ? { toolIds: JSON.parse(row.tool_ids_json) }
        : {}),
      ...(row.instruction_skills_json
        ? { instructionSkills: JSON.parse(row.instruction_skills_json) }
        : {}),
      x: row.x,
      y: row.y,
      createdAtMs: row.created_at_ms,
      updatedAtMs: row.updated_at_ms,
      ...(boolFromSql(row.minimized) ? { minimized: true } : {}),
    }))

  const cardById = new Map(taskCards.map((card) => [card.cardId, card]))

  for (const attachment of database
    .prepare(
      `
        SELECT *
        FROM ${TALK_MODE_CARD_ATTACHMENTS_TABLE}
        WHERE workspace_root = ?
        ORDER BY card_id, attachment_index
      `,
    )
    .all(workspaceRoot)) {
    const card = cardById.get(attachment.card_id)
    if (!card) {
      continue
    }
    if (!card.displayAttachments) {
      card.displayAttachments = []
    }
    card.displayAttachments.push(readStoredAttachment(attachment))
  }


  const taskCardGroups = []
  const taskCardGroupById = new Map()
  for (const row of database
    .prepare(
      `
        SELECT groups.*, members.card_id
        FROM ${TALK_MODE_TASK_CARD_GROUPS_TABLE} AS groups
        INNER JOIN ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE} AS members
          ON members.workspace_root = groups.workspace_root
          AND members.group_id = groups.group_id
        WHERE groups.workspace_root = ?
        ORDER BY groups.created_at_ms, groups.group_id, members.card_index
      `,
    )
    .all(workspaceRoot)) {
    let group = taskCardGroupById.get(row.group_id)
    if (!group) {
      group = {
        groupId: row.group_id,
        boardId: row.board_id,
        label: row.label,
        x: row.x,
        y: row.y,
        cardIds: [],
        createdAtMs: row.created_at_ms,
        updatedAtMs: row.updated_at_ms,
      }
      taskCardGroupById.set(row.group_id, group)
      taskCardGroups.push(group)
    }
    group.cardIds.push(row.card_id)
  }

  if (
    runs.length === 0 &&
    taskCards.length === 0 &&
    taskCardGroups.length === 0 &&
    boards.length === 0
  ) {
    return null
  }

  return {
    version: 1,
    boards,
    activeBoardId: boards.some(
      (board) => board.boardId === workspace.active_board_id,
    )
      ? workspace.active_board_id
      : DEFAULT_TALK_MODE_BOARD_ID,
    runs,
    taskCards,
    taskCardGroups,
    updatedAt: workspace.updated_at,
  }
}

function deleteWorkspaceRows(database, workspaceRoot) {
  return database
    .prepare(
      `
        DELETE FROM ${TALK_MODE_WORKSPACES_TABLE}
        WHERE workspace_root = ?
      `,
    )
    .run(workspaceRoot)
}

function deleteTaskCards(database, workspaceRoot) {
  return database
    .prepare(
      `
        DELETE FROM ${TALK_MODE_TASK_CARDS_TABLE}
        WHERE workspace_root = ?
      `,
    )
    .run(workspaceRoot)
}

function deleteTaskCardGroups(database, workspaceRoot) {
  return database
    .prepare(
      `
        DELETE FROM ${TALK_MODE_TASK_CARD_GROUPS_TABLE}
        WHERE workspace_root = ?
      `,
    )
    .run(workspaceRoot)
}

function deleteEmptyTaskCardGroups(database, workspaceRoot) {
  return database
    .prepare(
      `
        DELETE FROM ${TALK_MODE_TASK_CARD_GROUPS_TABLE}
        WHERE workspace_root = ?
          AND NOT EXISTS (
            SELECT 1
            FROM ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE}
            WHERE workspace_root = ${TALK_MODE_TASK_CARD_GROUPS_TABLE}.workspace_root
              AND group_id = ${TALK_MODE_TASK_CARD_GROUPS_TABLE}.group_id
          )
      `,
    )
    .run(workspaceRoot)
}

function deleteOrphanThreads(database, workspaceRoot) {
  database
    .prepare(
      `
        DELETE FROM ${TALK_MODE_THREADS_TABLE}
        WHERE workspace_root = ?
          AND NOT EXISTS (
            SELECT 1
            FROM ${TALK_MODE_RUNS_TABLE}
            WHERE ${TALK_MODE_RUNS_TABLE}.workspace_root = ${TALK_MODE_THREADS_TABLE}.workspace_root
              AND ${TALK_MODE_RUNS_TABLE}.thread_root_id = ${TALK_MODE_THREADS_TABLE}.thread_root_id
          )
          AND NOT EXISTS (
            SELECT 1
            FROM ${TALK_MODE_TASK_CARDS_TABLE}
            WHERE ${TALK_MODE_TASK_CARDS_TABLE}.workspace_root = ${TALK_MODE_THREADS_TABLE}.workspace_root
              AND ${TALK_MODE_TASK_CARDS_TABLE}.thread_root_id = ${TALK_MODE_THREADS_TABLE}.thread_root_id
          )
      `,
    )
    .run(workspaceRoot)
}

function deleteThreadRuns(database, workspaceRoot, threadRootId) {
  const result = database
    .prepare(
      `
        DELETE FROM ${TALK_MODE_RUNS_TABLE}
        WHERE workspace_root = ?
          AND thread_root_id = ?
      `,
    )
    .run(workspaceRoot, threadRootId)

  deleteOrphanThreads(database, workspaceRoot)
  return result
}

function touchWorkspace(database, workspaceRoot, updatedAt = nowIso()) {
  database
    .prepare(
      `
        UPDATE ${TALK_MODE_WORKSPACES_TABLE}
        SET updated_at = ?
        WHERE workspace_root = ?
      `,
    )
    .run(updatedAt, workspaceRoot)
}

function insertCustomWidgetActions(
  database,
  workspaceRoot,
  widgetId,
  targetKind,
  groupIndex,
  targetIndex,
  actions,
  pointIndex = -1,
) {
  const statement = database.prepare(`
    INSERT INTO ${TALK_MODE_CUSTOM_WIDGET_ACTIONS_TABLE} (
      workspace_root,
      widget_id,
      target_kind,
      group_index,
      target_index,
      point_index,
      action_index,
      label
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  actions.forEach((label, actionIndex) => {
    statement.run(
      workspaceRoot,
      widgetId,
      targetKind,
      groupIndex,
      targetIndex,
      pointIndex,
      actionIndex,
      label,
    )
  })
}

function insertCustomWidget(database, workspaceRoot, widget, widgetIndex) {
  const { config, result } = widget
  const refreshState = widget.refreshState ?? createCustomWidgetRefreshState(result?.updatedAt ?? null)
  database
    .prepare(
      `
        INSERT INTO ${TALK_MODE_CUSTOM_WIDGETS_TABLE} (
          workspace_root,
          widget_id,
          board_id,
          widget_index,
          template_id,
          name,
          instructions,
          display,
          layout,
          x,
          y,
          minimized,
          result_updated_at,
          next_refresh_at,
          refresh_pause_reason,
          refresh_interval_minutes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      workspaceRoot,
      config.id,
      widget.boardId,
      widgetIndex,
      config.templateId,
      config.name,
      config.instructions,
      config.display,
      config.layout,
      widget.position.x,
      widget.position.y,
      boolToSql(widget.minimized),
      result?.updatedAt ?? null,
      refreshState.nextRefreshAt,
      refreshState.pauseReason,
      refreshState.intervalMinutes ?? DEFAULT_CUSTOM_WIDGET_REFRESH_INTERVAL_MINUTES,
    )

  const connectionStatement = database.prepare(`
    INSERT INTO ${TALK_MODE_CUSTOM_WIDGET_CONNECTIONS_TABLE} (
      workspace_root,
      widget_id,
      connection_index,
      connection_id
    ) VALUES (?, ?, ?, ?)
  `)
  config.connectionIds.forEach((connectionId, connectionIndex) => {
    connectionStatement.run(
      workspaceRoot,
      config.id,
      connectionIndex,
      connectionId,
    )
  })

  if (!result) {
    return
  }

  if (result.display === 'feed') {
    const itemStatement = database.prepare(`
      INSERT INTO ${TALK_MODE_CUSTOM_WIDGET_FEED_ITEMS_TABLE} (
        workspace_root,
        widget_id,
        item_index,
        source,
        title,
        summary,
        url,
        published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const metricStatement = database.prepare(`
      INSERT INTO ${TALK_MODE_CUSTOM_WIDGET_FEED_METRICS_TABLE} (
        workspace_root,
        widget_id,
        item_index,
        metric_index,
        kind,
        label,
        value
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    result.items.forEach((item, itemIndex) => {
      itemStatement.run(
        workspaceRoot,
        config.id,
        itemIndex,
        item.source,
        item.title,
        item.summary,
        item.url,
        item.publishedAt,
      )
      item.metrics.forEach((metric, metricIndex) => {
        metricStatement.run(
          workspaceRoot,
          config.id,
          itemIndex,
          metricIndex,
          metric.kind,
          metric.label,
          metric.value,
        )
      })
      insertCustomWidgetActions(
        database,
        workspaceRoot,
        config.id,
        'feed-item',
        -1,
        itemIndex,
        item.actions,
      )
    })
    return
  }

  if (result.display === 'numbers') {
    const groupStatement = database.prepare(`
      INSERT INTO ${TALK_MODE_CUSTOM_WIDGET_NUMBER_GROUPS_TABLE} (
        workspace_root,
        widget_id,
        group_index,
        title
      ) VALUES (?, ?, ?, ?)
    `)
    const valueStatement = database.prepare(`
      INSERT INTO ${TALK_MODE_CUSTOM_WIDGET_NUMBER_VALUES_TABLE} (
        workspace_root,
        widget_id,
        group_index,
        value_index,
        label,
        value
      ) VALUES (?, ?, ?, ?, ?, ?)
    `)
    result.groups.forEach((group, groupIndex) => {
      groupStatement.run(workspaceRoot, config.id, groupIndex, group.title)
      group.values.forEach((numberValue, valueIndex) => {
        valueStatement.run(
          workspaceRoot,
          config.id,
          groupIndex,
          valueIndex,
          numberValue.label,
          numberValue.value,
        )
        insertCustomWidgetActions(
          database,
          workspaceRoot,
          config.id,
          'numbers-value',
          groupIndex,
          valueIndex,
          numberValue.actions,
        )
      })
    })
    return
  }

  if (isMetricWidgetDisplay(result.display)) {
    const groupStatement = database.prepare(`
      INSERT INTO ${TALK_MODE_CUSTOM_WIDGET_METRIC_GROUPS_TABLE} (
        workspace_root,
        widget_id,
        group_index,
        title,
        columns
      ) VALUES (?, ?, ?, ?, ?)
    `)
    const valueStatement = database.prepare(`
      INSERT INTO ${TALK_MODE_CUSTOM_WIDGET_METRIC_VALUES_TABLE} (
        workspace_root,
        widget_id,
        group_index,
        metric_index,
        label,
        value, detail, chart, highlight, period_label, currency,
        comparison_value, comparison_period_label
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const pointStatement = database.prepare(`
      INSERT INTO ${TALK_MODE_CUSTOM_WIDGET_METRIC_POINTS_TABLE}
        (workspace_root, widget_id, group_index, metric_index, point_index, date, value)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    getCustomWidgetMetricGroups(result).forEach((group, groupIndex) => {
      groupStatement.run(
        workspaceRoot,
        config.id,
        groupIndex,
        group.title ?? '',
        group.columns,
      )
      group.metrics.forEach((metric, metricIndex) => {
        valueStatement.run(
          workspaceRoot,
          config.id,
          groupIndex,
          metricIndex,
          metric.label,
          'history' in metric ? null : metric.value,
          'history' in metric ? null : metric.detail,
          'history' in metric ? metric.presentation.chart : null,
          'history' in metric && metric.presentation.chart === 'bar' ? metric.presentation.highlight : null,
          'history' in metric ? metric.history.periodLabel : null,
          'history' in metric ? metric.history.currency : null,
          'history' in metric ? metric.history.comparison?.value ?? null : null,
          'history' in metric ? metric.history.comparison?.periodLabel ?? null : null,
        )
        if ('history' in metric) {
          metric.history.points.forEach((point, pointIndex) => {
            pointStatement.run(workspaceRoot, config.id, groupIndex, metricIndex, pointIndex, point.date, point.value)
            insertCustomWidgetActions(database, workspaceRoot, config.id, 'metric-point', groupIndex, metricIndex, point.actions, pointIndex)
          })
        }
        insertCustomWidgetActions(
          database,
          workspaceRoot,
          config.id,
          'metric-value',
          groupIndex,
          metricIndex,
          metric.actions,
        )
      })
    })
    return
  }

  const eventStatement = database.prepare(`
    INSERT INTO ${TALK_MODE_CUSTOM_WIDGET_CALENDAR_EVENTS_TABLE} (
      workspace_root,
      widget_id,
      event_index,
      title,
      starts_at,
      ends_at,
      all_day,
      location,
      description,
      url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  result.events.forEach((event, eventIndex) => {
    eventStatement.run(
      workspaceRoot,
      config.id,
      eventIndex,
      event.title,
      event.startsAt,
      event.endsAt,
      boolToSql(event.allDay),
      event.location,
      event.description,
      event.url,
    )
    insertCustomWidgetActions(
      database,
      workspaceRoot,
      config.id,
      'calendar-event',
      -1,
      eventIndex,
      event.actions,
    )
  })
}

function readCustomWidgetActions(
  database,
  workspaceRoot,
  widgetId,
  targetKind,
  groupIndex,
  targetIndex,
  pointIndex = -1,
) {
  return database
    .prepare(
      `
        SELECT label
        FROM ${TALK_MODE_CUSTOM_WIDGET_ACTIONS_TABLE}
        WHERE workspace_root = ?
          AND widget_id = ?
          AND target_kind = ?
          AND group_index = ?
          AND target_index = ?
          AND point_index = ?
        ORDER BY action_index
      `,
    )
    .all(workspaceRoot, widgetId, targetKind, groupIndex, targetIndex, pointIndex)
    .map((row) => row.label)
}

function readCustomMetric(database, workspaceRoot, widgetId, groupIndex, metric) {
  const common = { label: metric.label, actions: readCustomWidgetActions(database, workspaceRoot, widgetId, 'metric-value', groupIndex, metric.metric_index) }
  if (metric.chart === null) return { ...common, value: metric.value, detail: metric.detail }

  const rows = database.prepare(`
    SELECT point.point_index, point.date, point.value, action.label AS action_label
    FROM ${TALK_MODE_CUSTOM_WIDGET_METRIC_POINTS_TABLE} AS point
    LEFT JOIN ${TALK_MODE_CUSTOM_WIDGET_ACTIONS_TABLE} AS action
      ON action.workspace_root = point.workspace_root AND action.widget_id = point.widget_id
      AND action.target_kind = 'metric-point' AND action.group_index = point.group_index
      AND action.target_index = point.metric_index AND action.point_index = point.point_index
    WHERE point.workspace_root = ? AND point.widget_id = ? AND point.group_index = ? AND point.metric_index = ?
    ORDER BY point.point_index, action.action_index
  `).all(workspaceRoot, widgetId, groupIndex, metric.metric_index)
  const points = new Map()
  for (const row of rows) {
    if (!points.has(row.point_index)) points.set(row.point_index, { date: row.date, value: row.value, actions: [] })
    if (row.action_label !== null) points.get(row.point_index).actions.push(row.action_label)
  }
  return {
    ...common,
    presentation: metric.chart === 'bar' ? { chart: 'bar', highlight: metric.highlight } : { chart: metric.chart },
    history: {
      aggregation: 'sum', periodLabel: metric.period_label, currency: metric.currency,
      comparison: metric.comparison_value === null ? null : { value: metric.comparison_value, periodLabel: metric.comparison_period_label },
      points: [...points.values()],
    },
  }
}

function readCustomWidgetResult(database, workspaceRoot, row) {
  if (!row.result_updated_at) {
    return null
  }

  if (row.display === 'feed') {
    const items = database
      .prepare(
        `
          SELECT *
          FROM ${TALK_MODE_CUSTOM_WIDGET_FEED_ITEMS_TABLE}
          WHERE workspace_root = ? AND widget_id = ?
          ORDER BY item_index
        `,
      )
      .all(workspaceRoot, row.widget_id)
      .map((item) => ({
        source: item.source,
        title: item.title,
        summary: item.summary,
        url: item.url,
        publishedAt: item.published_at,
        metrics: database
          .prepare(
            `
              SELECT kind, label, value
              FROM ${TALK_MODE_CUSTOM_WIDGET_FEED_METRICS_TABLE}
              WHERE workspace_root = ? AND widget_id = ? AND item_index = ?
              ORDER BY metric_index
            `,
          )
          .all(workspaceRoot, row.widget_id, item.item_index),
        actions: readCustomWidgetActions(
          database,
          workspaceRoot,
          row.widget_id,
          'feed-item',
          -1,
          item.item_index,
        ),
      }))
    return { display: 'feed', updatedAt: row.result_updated_at, items }
  }

  if (row.display === 'numbers') {
    const groups = database
      .prepare(
        `
          SELECT *
          FROM ${TALK_MODE_CUSTOM_WIDGET_NUMBER_GROUPS_TABLE}
          WHERE workspace_root = ? AND widget_id = ?
          ORDER BY group_index
        `,
      )
      .all(workspaceRoot, row.widget_id)
      .map((group) => ({
        title: group.title,
        values: database
          .prepare(
            `
              SELECT *
              FROM ${TALK_MODE_CUSTOM_WIDGET_NUMBER_VALUES_TABLE}
              WHERE workspace_root = ? AND widget_id = ? AND group_index = ?
              ORDER BY value_index
            `,
          )
          .all(workspaceRoot, row.widget_id, group.group_index)
          .map((numberValue) => ({
            label: numberValue.label,
            value: numberValue.value,
            actions: readCustomWidgetActions(
              database,
              workspaceRoot,
              row.widget_id,
              'numbers-value',
              group.group_index,
              numberValue.value_index,
            ),
          })),
      }))
    return { display: 'numbers', updatedAt: row.result_updated_at, groups }
  }

  if (isMetricWidgetDisplay(row.display)) {
    const groups = database
      .prepare(
        `
          SELECT *
          FROM ${TALK_MODE_CUSTOM_WIDGET_METRIC_GROUPS_TABLE}
          WHERE workspace_root = ? AND widget_id = ?
          ORDER BY group_index
        `,
      )
      .all(workspaceRoot, row.widget_id)
      .map((group) => ({
        ...(group.title ? { title: group.title } : {}),
        columns: group.columns,
        metrics: database
          .prepare(
            `
              SELECT *
              FROM ${TALK_MODE_CUSTOM_WIDGET_METRIC_VALUES_TABLE}
              WHERE workspace_root = ? AND widget_id = ? AND group_index = ?
              ORDER BY metric_index
            `,
          )
          .all(workspaceRoot, row.widget_id, group.group_index)
          .map((metric) => readCustomMetric(database, workspaceRoot, row.widget_id, group.group_index, metric)),
      }))
    return metricGroupsToWidgetResult(row.display, row.result_updated_at, groups)
  }

  const events = database
    .prepare(
      `
        SELECT *
        FROM ${TALK_MODE_CUSTOM_WIDGET_CALENDAR_EVENTS_TABLE}
        WHERE workspace_root = ? AND widget_id = ?
        ORDER BY event_index
      `,
    )
    .all(workspaceRoot, row.widget_id)
    .map((event) => ({
      title: event.title,
      startsAt: event.starts_at,
      endsAt: event.ends_at,
      allDay: boolFromSql(event.all_day),
      location: event.location,
      description: event.description,
      url: event.url,
      actions: readCustomWidgetActions(
        database,
        workspaceRoot,
        row.widget_id,
        'calendar-event',
        -1,
        event.event_index,
      ),
    }))
  return { display: 'calendar', updatedAt: row.result_updated_at, events }
}

function loadCustomWidgets(database, workspaceRoot) {
  const workspace = database
    .prepare(
      `
        SELECT custom_widgets_initialized_at
        FROM ${TALK_MODE_WORKSPACES_TABLE}
        WHERE workspace_root = ?
      `,
    )
    .get(workspaceRoot)
  if (!workspace?.custom_widgets_initialized_at) {
    return { initialized: false, widgets: [] }
  }

  const widgets = database
    .prepare(
      `
        SELECT *
        FROM ${TALK_MODE_CUSTOM_WIDGETS_TABLE}
        WHERE workspace_root = ?
        ORDER BY widget_index
      `,
    )
    .all(workspaceRoot)
    .map((row) => ({
      boardId: row.board_id,
      minimized: boolFromSql(row.minimized),
      config: {
        id: row.widget_id,
        templateId: row.template_id,
        name: row.name,
        instructions: row.instructions,
        connectionIds: database
          .prepare(
            `
              SELECT connection_id
              FROM ${TALK_MODE_CUSTOM_WIDGET_CONNECTIONS_TABLE}
              WHERE workspace_root = ? AND widget_id = ?
              ORDER BY connection_index
            `,
          )
          .all(workspaceRoot, row.widget_id)
          .map((connection) => connection.connection_id),
        display: row.display,
        layout: row.layout,
      },
      refreshState: {
        intervalMinutes: row.refresh_interval_minutes,
        nextRefreshAt: row.next_refresh_at,
        pauseReason: row.refresh_pause_reason,
      },
      result: readCustomWidgetResult(database, workspaceRoot, row),
      position: { x: row.x, y: row.y },
    }))

  return { initialized: true, widgets }
}

export function createTalkModeStateStore(userDataPath) {
  if (typeof userDataPath !== 'string' || userDataPath.trim().length === 0) {
    throw new Error('Talk mode state store requires a user data path.')
  }

  fs.mkdirSync(userDataPath, { recursive: true })
  const databasePath = path.join(userDataPath, TALK_MODE_STATE_DB_FILE)
  const database = new Database(databasePath)

  database.pragma('journal_mode = WAL')
  database.pragma('foreign_keys = ON')
  migrateTalkModeStateDatabase(database)

  const clearHistoryTransaction = database.transaction((workspaceRoot) => {
    const deletedGroups = deleteTaskCardGroups(database, workspaceRoot)
    const deletedThreads = database
      .prepare(
        `
          DELETE FROM ${TALK_MODE_THREADS_TABLE}
          WHERE workspace_root = ?
        `,
      )
      .run(workspaceRoot)
    const cleared =
      Number(deletedGroups.changes) > 0 || Number(deletedThreads.changes) > 0
    if (cleared) {
      touchWorkspace(database, workspaceRoot)
    }
    return { cleared }
  })

  const replaceStateTransaction = database.transaction((workspaceRoot, state) => {
    const deletedGroups = deleteTaskCardGroups(database, workspaceRoot)
    const deletedCards = deleteTaskCards(database, workspaceRoot)
    if (
      !state ||
      !Array.isArray(state.runs) ||
      !Array.isArray(state.taskCards) ||
      (state.runs.length === 0 &&
        state.taskCards.length === 0 &&
        (!Array.isArray(state.boards) || state.boards.length === 0))
    ) {
      return {
        saved: false,
        cleared:
          Number(deletedCards.changes) > 0 || Number(deletedGroups.changes) > 0,
      }
    }
    insertStateRows(database, workspaceRoot, state, { preserveCardIds: true })
    return { saved: true, cleared: false }
  })

  const replaceCustomWidgetsTransaction = database.transaction(
    (workspaceRoot, widgets) => {
      ensureWorkspace(database, workspaceRoot)
      ensureDefaultBoard(database, workspaceRoot)
      database
        .prepare(
          `
            DELETE FROM ${TALK_MODE_CUSTOM_WIDGETS_TABLE}
            WHERE workspace_root = ?
          `,
        )
        .run(workspaceRoot)
      widgets.forEach((widget, widgetIndex) => {
        insertCustomWidget(database, workspaceRoot, widget, widgetIndex)
      })
      const savedAt = nowIso()
      database
        .prepare(
          `
            UPDATE ${TALK_MODE_WORKSPACES_TABLE}
            SET custom_widgets_initialized_at = ?, updated_at = ?
            WHERE workspace_root = ?
          `,
        )
        .run(savedAt, savedAt, workspaceRoot)
      return { saved: true }
    },
  )

  const upsertRunTransaction = database.transaction((workspaceRoot, run) => {
    const compactedRun = compactTalkModeRunForStore(run)
    ensureWorkspace(database, workspaceRoot)
    insertRun(database, workspaceRoot, compactedRun)
    touchWorkspace(database, workspaceRoot)
    return { saved: true }
  })

  const appendEventTransaction = database.transaction((workspaceRoot, runId, event) => {
    const compactedEvent = compactTalkModeStateEventForStore(event)
    if (!compactedEvent) {
      return { appended: false, eventIndex: null }
    }

    const runRow = database
      .prepare(
        `
          SELECT run_id
          FROM ${TALK_MODE_RUNS_TABLE}
          WHERE workspace_root = ? AND run_id = ?
        `,
      )
      .get(workspaceRoot, runId)
    if (!runRow) {
      throw new Error('Cannot append task run event before the run is persisted.')
    }

    const nextEventIndex = Number(
      database
        .prepare(
          `
            SELECT COALESCE(MAX(event_index), -1) + 1 AS next_event_index
            FROM ${TALK_MODE_RUN_EVENTS_TABLE}
            WHERE workspace_root = ? AND run_id = ?
          `,
        )
        .get(workspaceRoot, runId).next_event_index,
    )

    database
      .prepare(
        `
          INSERT INTO ${TALK_MODE_RUN_EVENTS_TABLE} (
            workspace_root,
            run_id,
            event_index,
            event_type,
            timestamp,
            event_json
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        workspaceRoot,
        runId,
        nextEventIndex,
        compactedEvent.type,
        typeof compactedEvent.timestamp === 'string' ? compactedEvent.timestamp : nowIso(),
        JSON.stringify(compactedEvent),
      )

    if (compactedEvent.type === 'session.complete') {
      database
        .prepare(
          `
            UPDATE ${TALK_MODE_RUNS_TABLE}
            SET status = ?, exit_code = ?
            WHERE workspace_root = ? AND run_id = ?
          `,
        )
        .run(
          compactedEvent.success ? 'completed' : 'failed',
          compactedEvent.exitCode,
          workspaceRoot,
          runId,
        )
    } else if (compactedEvent.type === 'session.error') {
      database
        .prepare(
          `
            UPDATE ${TALK_MODE_RUNS_TABLE}
            SET status = 'failed'
            WHERE workspace_root = ? AND run_id = ?
          `,
        )
        .run(workspaceRoot, runId)
    }

    touchWorkspace(database, workspaceRoot, compactedEvent.timestamp ?? nowIso())
    return { appended: true, eventIndex: nextEventIndex }
  })

  const deleteThreadRunsTransaction = database.transaction((workspaceRoot, threadRootId) => {
    const result = deleteThreadRuns(database, workspaceRoot, threadRootId)
    touchWorkspace(database, workspaceRoot)
    return { deleted: Number(result.changes) > 0 }
  })

  const createTaskCardTransaction = database.transaction((workspaceRoot, card) => {
    ensureWorkspace(database, workspaceRoot)
    const insertedCard = insertTaskCard(database, workspaceRoot, card, {
      preserveCardId: false,
    })
    touchWorkspace(database, workspaceRoot)
    return insertedCard
  })

  const createBoardTransaction = database.transaction((workspaceRoot) => {
    ensureWorkspace(database, workspaceRoot)
    const nowMs = Date.now()
    const nextSortIndex = Number(
      database
        .prepare(
          `
            SELECT COALESCE(MAX(sort_index), -1) + 1 AS next_sort_index
            FROM ${TALK_MODE_BOARDS_TABLE}
            WHERE workspace_root = ?
          `,
        )
        .get(workspaceRoot).next_sort_index,
    )
    const row = database
      .prepare(
        `
          INSERT INTO ${TALK_MODE_BOARDS_TABLE} (
            workspace_root,
            board_id,
            sort_index,
            created_at_ms,
            updated_at_ms
          ) VALUES (?, 'board-' || lower(hex(randomblob(16))), ?, ?, ?)
          RETURNING board_id, sort_index, created_at_ms, updated_at_ms
        `,
      )
      .get(workspaceRoot, nextSortIndex, nowMs, nowMs)
    database
      .prepare(
        `
          UPDATE ${TALK_MODE_WORKSPACES_TABLE}
          SET active_board_id = ?, updated_at = ?
          WHERE workspace_root = ?
        `,
      )
      .run(row.board_id, nowIso(), workspaceRoot)
    return {
      boardId: row.board_id,
      sortIndex: row.sort_index,
      createdAtMs: row.created_at_ms,
      updatedAtMs: row.updated_at_ms,
    }
  })

  const setActiveBoardTransaction = database.transaction(
    (workspaceRoot, boardId) => {
      const board = database
        .prepare(
          `
            SELECT board_id
            FROM ${TALK_MODE_BOARDS_TABLE}
            WHERE workspace_root = ? AND board_id = ?
          `,
        )
        .get(workspaceRoot, boardId)
      if (!board) {
        throw new Error('Talk mode cannot activate an unknown board.')
      }
      const result = database
        .prepare(
          `
            UPDATE ${TALK_MODE_WORKSPACES_TABLE}
            SET active_board_id = ?, updated_at = ?
            WHERE workspace_root = ? AND active_board_id <> ?
          `,
        )
        .run(boardId, nowIso(), workspaceRoot, boardId)
      return { updated: Number(result.changes) > 0 }
    },
  )

  const createTaskSnapshotTransaction = database.transaction(
    (workspaceRoot, runs, card) => {
      ensureWorkspace(database, workspaceRoot)
      for (const run of runs) {
        if (run.threadRootId !== card.threadRootId) {
          throw new Error('Every task snapshot run must belong to its task card thread.')
        }
        if (run.status !== 'completed') {
          throw new Error('Task snapshot runs must already be completed.')
        }
        insertRun(database, workspaceRoot, run)
      }
      const insertedCard = insertTaskCard(database, workspaceRoot, card, {
        preserveCardId: false,
      })
      touchWorkspace(database, workspaceRoot)
      return insertedCard
    },
  )

  const updateTaskCardMetadataTransaction = database.transaction(
  (workspaceRoot, cardId, metadata) => {
    const card = database
      .prepare(
        `
          SELECT thread_root_id
          FROM ${TALK_MODE_TASK_CARDS_TABLE}
          WHERE workspace_root = ? AND card_id = ?
        `,
      )
      .get(workspaceRoot, cardId)
    if (!card) {
      return { updated: false }
    }

    const cardResult = database
      .prepare(
        `
          UPDATE ${TALK_MODE_TASK_CARDS_TABLE}
          SET label = ?, summary = ?
          WHERE workspace_root = ?
            AND card_id = ?
            AND (label <> ? OR summary <> ?)
        `,
      )
      .run(
        metadata.label,
        metadata.summary,
        workspaceRoot,
        cardId,
        metadata.label,
        metadata.summary,
      )
    const runResult = database
      .prepare(
        `
          UPDATE ${TALK_MODE_RUNS_TABLE}
          SET workflow_label = ?
          WHERE workspace_root = ?
            AND thread_root_id = ?
            AND (workflow_label IS NULL OR workflow_label <> ?)
        `,
      )
      .run(metadata.label, workspaceRoot, card.thread_root_id, metadata.label)
    const updated = Number(cardResult.changes) > 0 || Number(runResult.changes) > 0
    if (updated) {
      touchWorkspace(database, workspaceRoot)
    }
    return { updated }
  },
)

  const upsertTaskCardGroupTransaction = database.transaction(
    (workspaceRoot, group) => {
      ensureWorkspace(database, workspaceRoot)
      const savedGroup = upsertTaskCardGroup(database, workspaceRoot, group)
      touchWorkspace(database, workspaceRoot)
      return savedGroup
    },
  )

  const updateTaskCardLayoutTransaction = database.transaction(
    (workspaceRoot, cardId, layout) => {
      if (layout.boardId) {
        const board = database
          .prepare(
            `
              SELECT board_id
              FROM ${TALK_MODE_BOARDS_TABLE}
              WHERE workspace_root = ? AND board_id = ?
            `,
          )
          .get(workspaceRoot, layout.boardId)
        if (!board) {
          throw new Error('Talk mode cannot move a card to an unknown board.')
        }
      }

      const card = database
        .prepare(
          `
            SELECT board_id
            FROM ${TALK_MODE_TASK_CARDS_TABLE}
            WHERE workspace_root = ? AND card_id = ?
          `,
        )
        .get(workspaceRoot, cardId)
      if (!card) {
        return { updated: false }
      }

      const destinationBoardId = layout.boardId ?? card.board_id
      let detached = false
      if (destinationBoardId !== card.board_id) {
        const groupIds = database
          .prepare(
            `
              SELECT group_id
              FROM ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE}
              WHERE workspace_root = ? AND card_id = ?
            `,
          )
          .all(workspaceRoot, cardId)
          .map((row) => row.group_id)
        const memberResult = database
          .prepare(
            `
              DELETE FROM ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE}
              WHERE workspace_root = ? AND card_id = ?
            `,
          )
          .run(workspaceRoot, cardId)
        detached = Number(memberResult.changes) > 0
        if (groupIds.length > 0) {
          database
            .prepare(
              `
                UPDATE ${TALK_MODE_TASK_CARD_GROUPS_TABLE}
                SET updated_at_ms = ?
                WHERE workspace_root = ?
                  AND group_id IN (${groupIds.map(() => '?').join(', ')})
              `,
            )
            .run(Date.now(), workspaceRoot, ...groupIds)
          deleteEmptyTaskCardGroups(database, workspaceRoot)
        }
      }

      const minimized = boolToSql(Boolean(layout.minimized))
      const result = database
        .prepare(
          `
            UPDATE ${TALK_MODE_TASK_CARDS_TABLE}
            SET board_id = ?, x = ?, y = ?, minimized = ?
            WHERE workspace_root = ?
              AND card_id = ?
              AND (
                board_id <> ? OR x <> ? OR y <> ? OR minimized <> ?
              )
          `,
        )
        .run(
          destinationBoardId,
          layout.x,
          layout.y,
          minimized,
          workspaceRoot,
          cardId,
          destinationBoardId,
          layout.x,
          layout.y,
          minimized,
        )
      const updated = Number(result.changes) > 0 || detached
      if (updated) {
        touchWorkspace(database, workspaceRoot)
      }
      return { updated }
    },
  )

  const deleteTaskCardTransaction = database.transaction(
    (workspaceRoot, cardId) => {
      const groupIds = database
        .prepare(
          `
            SELECT group_id
            FROM ${TALK_MODE_TASK_CARD_GROUP_MEMBERS_TABLE}
            WHERE workspace_root = ? AND card_id = ?
          `,
        )
        .all(workspaceRoot, cardId)
        .map((row) => row.group_id)
      const result = database
        .prepare(
          `
            DELETE FROM ${TALK_MODE_TASK_CARDS_TABLE}
            WHERE workspace_root = ? AND card_id = ?
          `,
        )
        .run(workspaceRoot, cardId)
      if (Number(result.changes) > 0) {
        if (groupIds.length > 0) {
          database
            .prepare(
              `
                UPDATE ${TALK_MODE_TASK_CARD_GROUPS_TABLE}
                SET updated_at_ms = ?
                WHERE workspace_root = ?
                  AND group_id IN (${groupIds.map(() => '?').join(', ')})
              `,
            )
            .run(Date.now(), workspaceRoot, ...groupIds)
        }
        deleteEmptyTaskCardGroups(database, workspaceRoot)
        touchWorkspace(database, workspaceRoot)
      }
      return result
    },
  )

  return {
    databasePath,
    loadCustomWidgets(workspaceRoot) {
      assertWorkspaceRoot(workspaceRoot)
      const readStartMs = performance.now()
      const result = loadCustomWidgets(database, workspaceRoot)
      const readDurationMs = performance.now() - readStartMs

      console.info('Talk custom widgets loaded from SQLite.', {
        workspaceRoot,
        initialized: result.initialized,
        widgetCount: result.widgets.length,
        readDurationMs: roundDurationMs(readDurationMs),
      })

      return result
    },
    saveCustomWidgets(workspaceRoot, widgets) {
      assertWorkspaceRoot(workspaceRoot)
      if (!Array.isArray(widgets)) {
        throw new Error('Talk custom widgets must be an array.')
      }
      const writeStartMs = performance.now()
      const result = replaceCustomWidgetsTransaction(workspaceRoot, widgets)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk custom widgets saved to SQLite.', {
        workspaceRoot,
        widgetCount: widgets.length,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return result
    },
    load(workspaceRoot) {
      assertWorkspaceRoot(workspaceRoot)
      const readStartMs = performance.now()
      const state = buildLoadedState(database, workspaceRoot)
      const readDurationMs = performance.now() - readStartMs

      console.info('Talk mode SQLite state loaded.', {
        workspaceRoot,
        runCount: state?.runs.length ?? 0,
        eventCount:
          state?.runs.reduce((count, run) => count + run.events.length, 0) ?? 0,
        cardCount: state?.taskCards.length ?? 0,
        groupCount: state?.taskCardGroups?.length ?? 0,
        attachmentCount:
          (state?.runs.reduce(
            (count, run) => count + (run.displayAttachments?.length ?? 0),
            0,
          ) ?? 0) +
          (state?.taskCards.reduce(
            (count, card) => count + (card.displayAttachments?.length ?? 0),
            0,
          ) ?? 0),
        readDurationMs: roundDurationMs(readDurationMs),
      })

      return state
    },
    save(workspaceRoot, state) {
      assertWorkspaceRoot(workspaceRoot)
      assertTalkModeState(state)
      const writeStartMs = performance.now()
      const result = replaceStateTransaction(workspaceRoot, state)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite relational state replaced.', {
        workspaceRoot,
        runCount: state.runs?.length ?? 0,
        cardCount: state.taskCards?.length ?? 0,
        groupCount: state.taskCardGroups?.length ?? 0,
        saved: result.saved,
        cleared: result.cleared,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return { saved: Boolean(result.saved) }
    },
    upsertClassicTaskRun(workspaceRoot, run) {
      assertWorkspaceRoot(workspaceRoot)
      const writeStartMs = performance.now()
      const result = upsertRunTransaction(workspaceRoot, run)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Classic task SQLite run upserted.', {
        workspaceRoot,
        runId: run.id,
        threadRootId: run.threadRootId,
        eventCount: Array.isArray(run.events) ? run.events.length : 0,
        saved: result.saved,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return { saved: Boolean(result.saved) }
    },
    clearHistory(workspaceRoot) {
      assertWorkspaceRoot(workspaceRoot)
      const writeStartMs = performance.now()
      const result = clearHistoryTransaction(workspaceRoot)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite history clear completed.', {
        workspaceRoot,
        cleared: result.cleared,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return result
    },
    clear(workspaceRoot) {
      assertWorkspaceRoot(workspaceRoot)
      const writeStartMs = performance.now()
      const result = deleteWorkspaceRows(database, workspaceRoot)
      const writeDurationMs = performance.now() - writeStartMs
      const cleared = Number(result.changes) > 0

      console.info('Talk mode SQLite state clear completed.', {
        workspaceRoot,
        cleared,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return { cleared }
    },
    createRun(workspaceRoot, run) {
      assertWorkspaceRoot(workspaceRoot)
      const writeStartMs = performance.now()
      const result = upsertRunTransaction(workspaceRoot, run)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite run created.', {
        workspaceRoot,
        runId: run.id,
        threadRootId: run.threadRootId,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return result
    },
    deleteThreadRuns(workspaceRoot, threadRootId) {
      assertWorkspaceRoot(workspaceRoot)
      if (typeof threadRootId !== 'string' || threadRootId.trim().length === 0) {
        throw new Error('Task run deletion requires a thread root id.')
      }
      const writeStartMs = performance.now()
      const result = deleteThreadRunsTransaction(workspaceRoot, threadRootId)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Task thread runs deleted from SQLite.', {
        workspaceRoot,
        threadRootId,
        deleted: result.deleted,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return result
    },
    appendRunEvent(workspaceRoot, runId, event) {
      assertWorkspaceRoot(workspaceRoot)
      if (typeof runId !== 'string' || runId.trim().length === 0) {
        throw new Error('Talk mode run event append requires a run id.')
      }

      const writeStartMs = performance.now()
      const result = appendEventTransaction(workspaceRoot, runId, event)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite event append completed.', {
        workspaceRoot,
        runId,
        eventType: event?.type,
        appended: result.appended,
        eventIndex: result.eventIndex,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return result
    },
    createBoard(workspaceRoot) {
      assertWorkspaceRoot(workspaceRoot)
      const writeStartMs = performance.now()
      const board = createBoardTransaction(workspaceRoot)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite board created.', {
        workspaceRoot,
        boardId: board.boardId,
        sortIndex: board.sortIndex,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return { board }
    },
    setActiveBoard(workspaceRoot, boardId) {
      assertWorkspaceRoot(workspaceRoot)
      assertBoardId(boardId)
      const writeStartMs = performance.now()
      const result = setActiveBoardTransaction(workspaceRoot, boardId)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite active board updated.', {
        workspaceRoot,
        boardId,
        updated: result.updated,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return result
    },
    createTaskCard(workspaceRoot, card) {
      assertWorkspaceRoot(workspaceRoot)
      const writeStartMs = performance.now()
      const insertedCard = createTaskCardTransaction(workspaceRoot, card)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite card created.', {
        workspaceRoot,
        cardId: insertedCard.cardId,
        threadRootId: insertedCard.threadRootId,
        attachmentCount: insertedCard.displayAttachments?.length ?? 0,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return { card: insertedCard }
    },
    createTaskSnapshot(workspaceRoot, runs, card) {
      assertWorkspaceRoot(workspaceRoot)
      if (!Array.isArray(runs) || runs.length === 0) {
        throw new Error('A task snapshot requires at least one completed run.')
      }
      const writeStartMs = performance.now()
      const insertedCard = createTaskSnapshotTransaction(workspaceRoot, runs, card)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite task snapshot created.', {
        workspaceRoot,
        cardId: insertedCard.cardId,
        threadRootId: insertedCard.threadRootId,
        runCount: runs.length,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return { card: insertedCard }
    },
    updateTaskCardMetadata(workspaceRoot, cardId, metadata) {
      assertWorkspaceRoot(workspaceRoot)
      assertCardId(cardId)
      assertRecord(metadata, 'Talk mode task card metadata must be an object.')
      if (
        typeof metadata.label !== 'string' ||
        metadata.label.trim().length === 0 ||
        typeof metadata.summary !== 'string' ||
        metadata.summary.trim().length === 0
      ) {
        throw new Error('Talk mode task card metadata requires a label and summary.')
      }

      const writeStartMs = performance.now()
      const result = updateTaskCardMetadataTransaction(
        workspaceRoot,
        cardId,
        metadata,
      )
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite card metadata update completed.', {
        workspaceRoot,
        cardId,
        updated: result.updated,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return result
    },
    upsertTaskCardGroup(workspaceRoot, group) {
      assertWorkspaceRoot(workspaceRoot)
      const writeStartMs = performance.now()
      const savedGroup = upsertTaskCardGroupTransaction(workspaceRoot, group)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite card group saved.', {
        workspaceRoot,
        groupId: savedGroup.groupId,
        cardCount: savedGroup.cardIds.length,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return { group: savedGroup }
    },
    deleteTaskCardGroup(workspaceRoot, groupId) {
      assertWorkspaceRoot(workspaceRoot)
      if (typeof groupId !== 'string' || groupId.trim().length === 0) {
        throw new Error('Talk mode task card group requires a group id.')
      }
      const writeStartMs = performance.now()
      const result = database
        .prepare(
          `
            DELETE FROM ${TALK_MODE_TASK_CARD_GROUPS_TABLE}
            WHERE workspace_root = ? AND group_id = ?
          `,
        )
        .run(workspaceRoot, groupId)
      if (Number(result.changes) > 0) {
        touchWorkspace(database, workspaceRoot)
      }
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite card group deleted.', {
        workspaceRoot,
        groupId,
        deleted: Number(result.changes) > 0,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return { deleted: Number(result.changes) > 0 }
    },
    updateTaskCardLayout(workspaceRoot, cardId, layout) {
      assertWorkspaceRoot(workspaceRoot)
      assertCardId(cardId)
      assertRecord(layout, 'Talk mode task card layout must be an object.')
      if (!Number.isFinite(layout.x) || !Number.isFinite(layout.y)) {
        throw new Error('Talk mode task card layout requires numeric coordinates.')
      }
      if (layout.boardId !== undefined) {
        assertBoardId(layout.boardId)
      }

      const writeStartMs = performance.now()
      const result = updateTaskCardLayoutTransaction(
        workspaceRoot,
        cardId,
        layout,
      )
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite card layout update completed.', {
        workspaceRoot,
        cardId,
        changed: result.updated,
        boardId: layout.boardId,
        x: layout.x,
        y: layout.y,
        minimized: Boolean(layout.minimized),
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return result
    },
    updateTaskCardActivity(workspaceRoot, cardId, updatedAtMs) {
      assertWorkspaceRoot(workspaceRoot)
      assertCardId(cardId)
      if (!Number.isFinite(updatedAtMs)) {
        throw new Error('Talk mode task card activity requires updatedAtMs.')
      }

      const writeStartMs = performance.now()
      const result = database
        .prepare(
          `
            UPDATE ${TALK_MODE_TASK_CARDS_TABLE}
            SET updated_at_ms = ?
            WHERE workspace_root = ?
              AND card_id = ?
              AND updated_at_ms <> ?
          `,
        )
        .run(updatedAtMs, workspaceRoot, cardId, updatedAtMs)
      if (Number(result.changes) > 0) {
        touchWorkspace(database, workspaceRoot)
      }
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite card activity update completed.', {
        workspaceRoot,
        cardId,
        changed: Number(result.changes) > 0,
        updatedAtMs,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return { updated: Number(result.changes) > 0 }
    },
    deleteTaskCard(workspaceRoot, cardId) {
      assertWorkspaceRoot(workspaceRoot)
      assertCardId(cardId)
      const writeStartMs = performance.now()
      const result = deleteTaskCardTransaction(workspaceRoot, cardId)
      const writeDurationMs = performance.now() - writeStartMs

      console.info('Talk mode SQLite card delete completed.', {
        workspaceRoot,
        cardId,
        deleted: Number(result.changes) > 0,
        writeDurationMs: roundDurationMs(writeDurationMs),
      })

      return { deleted: Number(result.changes) > 0 }
    },
    close() {
      database.close()
    },
  }
}
