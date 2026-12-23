import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import Database from 'better-sqlite3'

import {
  TALK_MODE_STATE_DB_FILE,
  migrateTalkModeStateDatabase,
  removeTaskConvertedHallwayIntentions,
} from '../talk-mode-state-store.mjs'
import { normalizeTalkTaskContext } from '../task-context-contract.mjs'
import { HallwayTaskDraftSchema } from './contract.mjs'
import { normalizeHallwayDocument } from './document.mjs'
import { HALLWAY_REPLY_ACTIONS } from './reply-action.mjs'
import {
  HALLWAY_DISCUSSIONS_TABLE,
  HALLWAY_DISCUSSION_TURNS_TABLE,
  HALLWAY_INTENTION_CONTEXT_FILES_TABLE,
  HALLWAY_INTENTION_CONTEXT_IMAGES_TABLE,
  HALLWAY_INTENTION_CONTEXT_TASKS_TABLE,
  HALLWAY_INTENTION_CONTEXT_TASK_PREVIEWS_TABLE,
  HALLWAY_INTENTION_CONTEXT_TOOLS_TABLE,
  HALLWAY_INTENTION_CONTEXT_TURNS_TABLE,
  HALLWAY_INTENTION_DETAILS_TABLE,
  HALLWAY_INTENTION_DRAFT_ATTACHMENTS_TABLE,
  HALLWAY_INTENTION_DRAFT_FILES_TABLE,
  HALLWAY_INTENTION_DRAFT_TOOLS_TABLE,
  HALLWAY_INTENTION_MOVES_TABLE,
  HALLWAY_INTENTION_TASK_CONTEXTS_TABLE,
  HALLWAY_INTENTIONS_TABLE,
  HALLWAY_WORKSPACES_TABLE,
  replaceHallwayTaskContextRows,
} from './schema.mjs'

const LEGACY_HALLWAY_INTENTIONS_STORE_FILE = 'hallway-intentions.json'

function normalizeWorkspaceRoot(workspaceRoot) {
  const root = typeof workspaceRoot === 'string' ? workspaceRoot.trim() : ''
  if (!root) {
    throw new Error('Hallway intentions need a workspace root.')
  }

  return path.resolve(root)
}

function nowIso() {
  return new Date().toISOString()
}

function openHallwayDatabase(userDataPath) {
  if (typeof userDataPath !== 'string' || userDataPath.trim().length === 0) {
    throw new Error('Hallway intentions store requires a user data path.')
  }

  fs.mkdirSync(userDataPath, { recursive: true })
  const databasePath = path.join(userDataPath, TALK_MODE_STATE_DB_FILE)
  const database = new Database(databasePath)
  database.pragma('journal_mode = WAL')
  database.pragma('foreign_keys = ON')
  migrateTalkModeStateDatabase(database)
  const importedWorkspaceCount = migrateLegacyJsonStore(database, userDataPath)
  if (importedWorkspaceCount > 0) {
    removeTaskConvertedHallwayIntentions(database)
  }
  return database
}

function hallwayWorkspaceExists(database, workspaceRoot) {
  return Boolean(
    database
      .prepare(
        `
          SELECT workspace_root
          FROM ${HALLWAY_WORKSPACES_TABLE}
          WHERE workspace_root = ?
        `,
      )
      .get(workspaceRoot),
  )
}

function readLegacyJsonStore(userDataPath) {
  const storePath = path.join(userDataPath, LEGACY_HALLWAY_INTENTIONS_STORE_FILE)
  if (!fs.existsSync(storePath)) {
    return []
  }

  const raw = fs.readFileSync(storePath, 'utf8')
  const parsed = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Legacy Hallway intentions store has an invalid shape.')
  }

  const byWorkspaceRoot = parsed.byWorkspaceRoot
  if (
    !byWorkspaceRoot ||
    typeof byWorkspaceRoot !== 'object' ||
    Array.isArray(byWorkspaceRoot)
  ) {
    throw new Error('Legacy Hallway intentions store has an invalid workspace map.')
  }

  return Object.entries(byWorkspaceRoot).map(([workspaceRoot, document]) => ({
    workspaceRoot: normalizeWorkspaceRoot(workspaceRoot),
    document,
  }))
}

function convertLegacyHallwayDocumentForImport(document) {
  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    return document
  }
  if (
    !document.intentionsById ||
    typeof document.intentionsById !== 'object' ||
    Array.isArray(document.intentionsById)
  ) {
    return document
  }

  const intentionsById = Object.fromEntries(
    Object.entries(document.intentionsById).map(([intentionId, intention]) => {
      const taskDraft = intention?.taskDraft
      if (
        !taskDraft ||
        typeof taskDraft !== 'object' ||
        Array.isArray(taskDraft) ||
        Object.hasOwn(taskDraft, 'label') ||
        !Object.hasOwn(taskDraft, 'title')
      ) {
        return [intentionId, intention]
      }

      return [
        intentionId,
        {
          ...intention,
          taskDraft: {
            label: taskDraft.title,
            summary: taskDraft.summary,
            prompt: taskDraft.prompt,
            tools: [],
            attachedFiles: [],
          },
        },
      ]
    }),
  )

  return { ...document, intentionsById }
}

function migrateLegacyJsonStore(database, userDataPath) {
  const legacyDocuments = readLegacyJsonStore(userDataPath)
  if (legacyDocuments.length === 0) {
    return 0
  }

  const importTransaction = database.transaction(() => {
    let importedCount = 0
    for (const { workspaceRoot, document } of legacyDocuments) {
      if (hallwayWorkspaceExists(database, workspaceRoot)) {
        continue
      }

      const convertedDocument = convertLegacyHallwayDocumentForImport(document)
      replaceHallwayDocumentRows(database, workspaceRoot, convertedDocument)
      importedCount += 1
    }
    return importedCount
  })

  const importedCount = importTransaction()
  if (importedCount > 0) {
    console.info('Hallway legacy JSON intentions imported into SQLite.', {
      importedWorkspaceCount: importedCount,
    })
  }
  return importedCount
}

function replaceHallwayDocumentRows(database, workspaceRoot, document) {
  const normalizedDocument = normalizeHallwayDocument(document)
  const updatedAt = nowIso()

  database
    .prepare(
      `
        INSERT INTO ${HALLWAY_WORKSPACES_TABLE} (
          workspace_root,
          updated_at
        ) VALUES (?, ?)
        ON CONFLICT(workspace_root) DO UPDATE SET
          updated_at = excluded.updated_at
      `,
    )
    .run(workspaceRoot, updatedAt)

  // Preserve intention rows while their child detail and move rows are
  // replaced. Discussion rows have their own lifecycle and do not depend on
  // the intention row remaining visible.
  database
    .prepare(
      `
        UPDATE ${HALLWAY_INTENTIONS_TABLE}
        SET position = position + 1000000
        WHERE workspace_root = ?
      `,
    )
    .run(workspaceRoot)

  database
    .prepare(
      `DELETE FROM ${HALLWAY_INTENTION_DETAILS_TABLE} WHERE workspace_root = ?`,
    )
    .run(workspaceRoot)
  database
    .prepare(
      `DELETE FROM ${HALLWAY_INTENTION_MOVES_TABLE} WHERE workspace_root = ?`,
    )
    .run(workspaceRoot)

  const insertIntention = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTIONS_TABLE} (
        workspace_root,
        intention_id,
        position,
        title,
        due_text,
        first_move,
        holding_note,
        draft_task_title,
        draft_task_summary,
        draft_task_prompt,
        status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(workspace_root, intention_id) DO UPDATE SET
        position = excluded.position,
        title = excluded.title,
        due_text = excluded.due_text,
        first_move = excluded.first_move,
        holding_note = excluded.holding_note,
        status = excluded.status
    `,
  )
  const insertDetail = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTION_DETAILS_TABLE} (
        workspace_root,
        intention_id,
        detail_index,
        detail_text
      ) VALUES (?, ?, ?, ?)
    `,
  )
  const insertMove = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTION_MOVES_TABLE} (
        workspace_root,
        intention_id,
        move_id,
        move_index,
        label,
        status,
        task_card_id,
        thread_root_id,
        doing_summary,
        result_summary,
        result_text,
        completed_at,
        result_viewed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
  )

  normalizedDocument.intentionOrder.forEach((intentionId, position) => {
    const intention = normalizedDocument.intentionsById[intentionId]
    insertIntention.run(
      workspaceRoot,
      intention.id,
      position,
      intention.title,
      intention.dueText,
      intention.firstMove,
      intention.holdingNote,
      intention.taskDraft?.label ?? null,
      intention.taskDraft?.summary ?? null,
      intention.taskDraft?.prompt ?? null,
      intention.status,
    )

    if (intention.taskDraft) {
      writeHallwayIntentionTaskDraft(
        database,
        workspaceRoot,
        intention.id,
        intention.taskDraft,
      )
    }
    if (intention.taskContext) {
      replaceHallwayTaskContextRows(
        database,
        workspaceRoot,
        intention.id,
        intention.taskContext,
      )
    }

    intention.details.forEach((detail, detailIndex) => {
      insertDetail.run(workspaceRoot, intention.id, detailIndex, detail)
    })

    intention.moves.forEach((move, moveIndex) => {
      insertMove.run(
        workspaceRoot,
        intention.id,
        move.id,
        moveIndex,
        move.label,
        move.status,
        move.taskCardId ?? null,
        move.threadRootId ?? null,
        move.doingSummary ?? null,
        move.resultSummary ?? null,
        move.resultText ?? null,
        move.completedAt ?? null,
        move.resultViewedAt ?? null,
      )
    })
  })

  const currentIntentionIds = new Set(normalizedDocument.intentionOrder)
  const staleIntentionIds = database
    .prepare(
      `
        SELECT intention_id
        FROM ${HALLWAY_INTENTIONS_TABLE}
        WHERE workspace_root = ?
      `,
    )
    .all(workspaceRoot)
    .map((row) => row.intention_id)
    .filter((intentionId) => !currentIntentionIds.has(intentionId))
  const deleteIntention = database.prepare(
    `
      DELETE FROM ${HALLWAY_INTENTIONS_TABLE}
      WHERE workspace_root = ? AND intention_id = ?
    `,
  )
  for (const intentionId of staleIntentionIds) {
    deleteIntention.run(workspaceRoot, intentionId)
  }

  return readHallwayIntentionsDocument(database, workspaceRoot)
}

function optionalText(value) {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function requireDiscussionText(value, fieldName) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text) {
    throw new Error(`Hallway discussion needs ${fieldName}.`)
  }
  return text
}

function normalizeDiscussionTaskDraft(value) {
  if (value === null || value === undefined) {
    return null
  }
  const taskDraft = HallwayTaskDraftSchema.parse(value)
  if (!taskDraft.label.trim() || !taskDraft.prompt.trim()) {
    throw new Error('Hallway discussion task needs a label and prompt.')
  }
  return taskDraft
}

function writeHallwayIntentionTaskDraft(
  database,
  workspaceRoot,
  intentionId,
  taskDraft,
) {
  const result = database
    .prepare(
      `
        UPDATE ${HALLWAY_INTENTIONS_TABLE}
        SET draft_task_title = ?,
            draft_task_summary = ?,
            draft_task_prompt = ?
        WHERE workspace_root = ? AND intention_id = ?
      `,
    )
    .run(
      taskDraft.label,
      taskDraft.summary,
      taskDraft.prompt,
      workspaceRoot,
      intentionId,
    )
  if (result.changes !== 1) {
    throw new Error('Hallway intention was not found.')
  }

  for (const table of [
    HALLWAY_INTENTION_DRAFT_TOOLS_TABLE,
    HALLWAY_INTENTION_DRAFT_FILES_TABLE,
    HALLWAY_INTENTION_DRAFT_ATTACHMENTS_TABLE,
  ]) {
    database
      .prepare(
        `DELETE FROM ${table} WHERE workspace_root = ? AND intention_id = ?`,
      )
      .run(workspaceRoot, intentionId)
  }

  const insertTool = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTION_DRAFT_TOOLS_TABLE} (
        workspace_root,
        intention_id,
        tool_index,
        tool_id,
        tool_name
      ) VALUES (?, ?, ?, ?, ?)
    `,
  )
  taskDraft.tools.forEach((tool, index) => {
    insertTool.run(workspaceRoot, intentionId, index, tool.id, tool.name)
  })

  const insertFile = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTION_DRAFT_FILES_TABLE} (
        workspace_root,
        intention_id,
        file_index,
        file_name,
        relative_path,
        entry_type,
        mime_type,
        byte_size
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
  )
  taskDraft.attachedFiles.forEach((file, index) => {
    insertFile.run(
      workspaceRoot,
      intentionId,
      index,
      file.fileName,
      file.relativePath,
      file.type ?? null,
      file.mimeType ?? null,
      file.size ?? null,
    )
  })

  const insertAttachment = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTION_DRAFT_ATTACHMENTS_TABLE} (
        workspace_root,
        intention_id,
        attachment_index,
        attachment_id,
        display_name,
        mime_type,
        byte_size,
        created_at,
        source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
  )
  const attachments = taskDraft.attachments ?? []
  attachments.forEach((attachment, index) => {
    insertAttachment.run(
      workspaceRoot,
      intentionId,
      index,
      attachment.id,
      attachment.displayName,
      attachment.mimeType,
      attachment.byteSize,
      attachment.createdAt,
      attachment.source,
    )
  })

  return taskDraft
}

function readHallwayIntentionTaskDraft(
  database,
  workspaceRoot,
  intentionId,
  intentionRow,
) {
  const row =
    intentionRow ??
    database
      .prepare(
        `
          SELECT draft_task_title, draft_task_summary, draft_task_prompt
          FROM ${HALLWAY_INTENTIONS_TABLE}
          WHERE workspace_root = ? AND intention_id = ?
        `,
      )
      .get(workspaceRoot, intentionId)
  if (!optionalText(row?.draft_task_title) || !optionalText(row?.draft_task_prompt)) {
    return null
  }

  const tools = database
    .prepare(
      `
        SELECT tool_id, tool_name
        FROM ${HALLWAY_INTENTION_DRAFT_TOOLS_TABLE}
        WHERE workspace_root = ? AND intention_id = ?
        ORDER BY tool_index
      `,
    )
    .all(workspaceRoot, intentionId)
    .map((tool) => ({ id: tool.tool_id, name: tool.tool_name }))
  const attachedFiles = database
    .prepare(
      `
        SELECT file_name, relative_path, entry_type, mime_type, byte_size
        FROM ${HALLWAY_INTENTION_DRAFT_FILES_TABLE}
        WHERE workspace_root = ? AND intention_id = ?
        ORDER BY file_index
      `,
    )
    .all(workspaceRoot, intentionId)
    .map((file) => ({
      fileName: file.file_name,
      relativePath: file.relative_path,
      ...(file.entry_type === null ? {} : { type: file.entry_type }),
      ...(file.mime_type === null ? {} : { mimeType: file.mime_type }),
      ...(file.byte_size === null ? {} : { size: Number(file.byte_size) }),
    }))
  const attachments = database
    .prepare(
      `
        SELECT *
        FROM ${HALLWAY_INTENTION_DRAFT_ATTACHMENTS_TABLE}
        WHERE workspace_root = ? AND intention_id = ?
        ORDER BY attachment_index
      `,
    )
    .all(workspaceRoot, intentionId)
    .map((attachment) => ({
      id: attachment.attachment_id,
      displayName: attachment.display_name,
      mimeType: attachment.mime_type,
      byteSize: Number(attachment.byte_size),
      createdAt: attachment.created_at,
      source: attachment.source,
    }))

  return HallwayTaskDraftSchema.parse({
    label: row.draft_task_title,
    summary: row.draft_task_summary ?? '',
    prompt: row.draft_task_prompt,
    tools,
    attachedFiles,
    ...(attachments.length > 0 ? { attachments } : {}),
  })
}

function readHallwayIntentionTaskContext(database, workspaceRoot, intentionId) {
  const context = database
    .prepare(
      `
        SELECT *
        FROM ${HALLWAY_INTENTION_TASK_CONTEXTS_TABLE}
        WHERE workspace_root = ? AND intention_id = ?
      `,
    )
    .get(workspaceRoot, intentionId)
  if (!context) {
    return null
  }

  const turns = database
    .prepare(
      `
        SELECT turn_id, role, text
        FROM ${HALLWAY_INTENTION_CONTEXT_TURNS_TABLE}
        WHERE workspace_root = ? AND intention_id = ?
        ORDER BY turn_index
      `,
    )
    .all(workspaceRoot, intentionId)
    .map((turn) => ({
      ...(optionalText(turn.turn_id) ? { id: turn.turn_id } : {}),
      role: turn.role,
      text: turn.text,
    }))
  const files = database
    .prepare(
      `
        SELECT file_name, relative_path, entry_type, mime_type, byte_size
        FROM ${HALLWAY_INTENTION_CONTEXT_FILES_TABLE}
        WHERE workspace_root = ? AND intention_id = ?
        ORDER BY file_index
      `,
    )
    .all(workspaceRoot, intentionId)
    .map((file) => ({
      fileName: file.file_name,
      relativePath: file.relative_path,
      ...(file.entry_type === null ? {} : { type: file.entry_type }),
      ...(file.mime_type === null ? {} : { mimeType: file.mime_type }),
      ...(file.byte_size === null ? {} : { size: Number(file.byte_size) }),
    }))
  const tools = database
    .prepare(
      `
        SELECT tool_id, tool_name
        FROM ${HALLWAY_INTENTION_CONTEXT_TOOLS_TABLE}
        WHERE workspace_root = ? AND intention_id = ?
        ORDER BY tool_index
      `,
    )
    .all(workspaceRoot, intentionId)
    .map((tool) => ({ id: tool.tool_id, name: tool.tool_name }))
  const images = database
    .prepare(
      `
        SELECT *
        FROM ${HALLWAY_INTENTION_CONTEXT_IMAGES_TABLE}
        WHERE workspace_root = ? AND intention_id = ?
        ORDER BY image_index
      `,
    )
    .all(workspaceRoot, intentionId)
    .map((image) => ({
      id: image.image_id,
      displayName: image.display_name,
      mimeType: image.mime_type,
      byteSize: Number(image.byte_size),
      createdAt: image.created_at,
      source: image.source,
    }))
  const selectedTasks = database
    .prepare(
      `
        SELECT *
        FROM ${HALLWAY_INTENTION_CONTEXT_TASKS_TABLE}
        WHERE workspace_root = ? AND intention_id = ?
        ORDER BY task_index
      `,
    )
    .all(workspaceRoot, intentionId)
    .map((task) => ({
      id: task.task_id,
      label: task.label,
      ...(task.summary === null ? {} : { summary: task.summary }),
      status: task.status,
      ...(task.started_ago === null ? {} : { startedAgo: task.started_ago }),
      ...(task.last_updated_ago === null
        ? {}
        : { lastUpdatedAgo: task.last_updated_ago }),
      ...(task.latest_assistant_output === null
        ? {}
        : { latestAssistantOutput: task.latest_assistant_output }),
    }))
  const previewsByTaskIndex = new Map()
  for (const preview of database
    .prepare(
      `
        SELECT task_index, file_path, preview
        FROM ${HALLWAY_INTENTION_CONTEXT_TASK_PREVIEWS_TABLE}
        WHERE workspace_root = ? AND intention_id = ?
        ORDER BY task_index, preview_index
      `,
    )
    .all(workspaceRoot, intentionId)) {
    const taskPreviews = previewsByTaskIndex.get(preview.task_index) ?? []
    taskPreviews.push({ path: preview.file_path, preview: preview.preview })
    previewsByTaskIndex.set(preview.task_index, taskPreviews)
  }
  selectedTasks.forEach((task, taskIndex) => {
    const artifactPreviews = previewsByTaskIndex.get(taskIndex)
    if (artifactPreviews) {
      task.artifactPreviews = artifactPreviews
    }
  })

  return normalizeTalkTaskContext({
    version: Number(context.context_version),
    capturedAt: context.captured_at,
    source: context.source,
    turns,
    files,
    tools,
    images,
    selectedTasks,
    ...(context.holding_intention_id === null
      ? {}
      : { holdingIntentionId: context.holding_intention_id }),
    ...(context.holding_discussion_id === null
      ? {}
      : { holdingDiscussionId: context.holding_discussion_id }),
  })
}

function readHallwayDiscussion(database, workspaceRoot, { discussionId, intentionId }) {
  const discussion = discussionId
    ? database
        .prepare(
          `
            SELECT *
            FROM ${HALLWAY_DISCUSSIONS_TABLE}
            WHERE workspace_root = ? AND discussion_id = ?
          `,
        )
        .get(workspaceRoot, discussionId)
    : database
        .prepare(
          `
            SELECT *
            FROM ${HALLWAY_DISCUSSIONS_TABLE}
            WHERE workspace_root = ? AND intention_id = ? AND status = 'active'
            ORDER BY updated_at DESC, discussion_id DESC
            LIMIT 1
          `,
        )
        .get(workspaceRoot, intentionId)

  if (!discussion) {
    return null
  }
  if (intentionId && discussion.intention_id !== intentionId) {
    throw new Error('Hallway discussion does not belong to that intention.')
  }

  const turns = database
    .prepare(
      `
        SELECT role, text, action, created_at
        FROM ${HALLWAY_DISCUSSION_TURNS_TABLE}
        WHERE workspace_root = ? AND discussion_id = ?
        ORDER BY turn_index
      `,
    )
    .all(workspaceRoot, discussion.discussion_id)
    .map((turn) => ({
      role: turn.role,
      text: turn.text,
      action: turn.action ?? null,
      createdAt: turn.created_at,
    }))
  const latestMarbleTurn = [...turns]
    .reverse()
    .find((turn) => turn.role === 'marble')

  return {
    id: discussion.discussion_id,
    ...(optionalText(discussion.intention_id)
      ? { intentionId: discussion.intention_id }
      : {}),
    status: discussion.status,
    ...(optionalText(discussion.task_card_id)
      ? { taskCardId: discussion.task_card_id }
      : {}),
    ...(optionalText(discussion.thread_root_id)
      ? { threadRootId: discussion.thread_root_id }
      : {}),
    action: latestMarbleTurn?.action ?? null,
    createdAt: discussion.created_at,
    updatedAt: discussion.updated_at,
    ...(optionalText(discussion.completed_at)
      ? { completedAt: discussion.completed_at }
      : {}),
    turns,
  }
}

function readHallwayIntentionsDocument(database, workspaceRoot) {
  if (!hallwayWorkspaceExists(database, workspaceRoot)) {
    return null
  }

  const intentionRows = database
    .prepare(
      `
        SELECT *
        FROM ${HALLWAY_INTENTIONS_TABLE}
        WHERE workspace_root = ?
        ORDER BY position, intention_id
      `,
    )
    .all(workspaceRoot)

  const intentionsById = {}
  const intentionOrder = []
  for (const row of intentionRows) {
    const taskDraft = readHallwayIntentionTaskDraft(
      database,
      workspaceRoot,
      row.intention_id,
      row,
    )
    const taskContext = readHallwayIntentionTaskContext(
      database,
      workspaceRoot,
      row.intention_id,
    )
    intentionOrder.push(row.intention_id)
    intentionsById[row.intention_id] = {
      id: row.intention_id,
      title: row.title,
      dueText: row.due_text,
      firstMove: row.first_move,
      holdingNote: row.holding_note,
      details: [],
      status: row.status,
      moves: [],
      ...(taskDraft ? { taskDraft } : {}),
      ...(taskContext ? { taskContext } : {}),
    }
  }

  for (const row of database
    .prepare(
      `
        SELECT intention_id, detail_text
        FROM ${HALLWAY_INTENTION_DETAILS_TABLE}
        WHERE workspace_root = ?
        ORDER BY intention_id, detail_index
      `,
    )
    .all(workspaceRoot)) {
    const intention = intentionsById[row.intention_id]
    if (intention) {
      intention.details.push(row.detail_text)
    }
  }

  for (const row of database
    .prepare(
      `
        SELECT *
        FROM ${HALLWAY_INTENTION_MOVES_TABLE}
        WHERE workspace_root = ?
        ORDER BY intention_id, move_index
      `,
    )
    .all(workspaceRoot)) {
    const intention = intentionsById[row.intention_id]
    if (!intention) {
      continue
    }

    intention.moves.push({
      id: row.move_id,
      label: row.label,
      status: row.status,
      ...(optionalText(row.task_card_id) ? { taskCardId: row.task_card_id } : {}),
      ...(optionalText(row.thread_root_id) ? { threadRootId: row.thread_root_id } : {}),
      ...(optionalText(row.doing_summary) ? { doingSummary: row.doing_summary } : {}),
      ...(optionalText(row.result_summary) ? { resultSummary: row.result_summary } : {}),
      ...(optionalText(row.result_text) ? { resultText: row.result_text } : {}),
      ...(optionalText(row.completed_at) ? { completedAt: row.completed_at } : {}),
      ...(optionalText(row.result_viewed_at)
        ? { resultViewedAt: row.result_viewed_at }
        : {}),
    })
  }

  return normalizeHallwayDocument({ intentionsById, intentionOrder })
}

export async function loadHallwayIntentionsDocument({
  userDataPath,
  workspaceRoot,
}) {
  const normalizedWorkspaceRoot = normalizeWorkspaceRoot(workspaceRoot)
  const database = openHallwayDatabase(userDataPath)
  try {
    return {
      document: readHallwayIntentionsDocument(database, normalizedWorkspaceRoot),
    }
  } finally {
    database.close()
  }
}

export async function saveHallwayIntentionsDocument({
  userDataPath,
  workspaceRoot,
  document,
}) {
  const normalizedWorkspaceRoot = normalizeWorkspaceRoot(workspaceRoot)
  const database = openHallwayDatabase(userDataPath)
  try {
    const saveTransaction = database.transaction(() =>
      replaceHallwayDocumentRows(database, normalizedWorkspaceRoot, document),
    )
    const normalizedDocument = saveTransaction()

    return {
      saved: true,
      document: normalizedDocument,
    }
  } finally {
    database.close()
  }
}

export async function loadHallwayDiscussion({
  userDataPath,
  workspaceRoot,
  intentionId,
  discussionId,
}) {
  const normalizedWorkspaceRoot = normalizeWorkspaceRoot(workspaceRoot)
  const normalizedIntentionId = optionalText(
    typeof intentionId === 'string' ? intentionId.trim() : '',
  )
  const normalizedDiscussionId =
    typeof discussionId === 'string' && discussionId.trim()
      ? discussionId.trim()
      : null
  if (!normalizedDiscussionId && !normalizedIntentionId) {
    throw new Error('Hallway discussion needs a discussion id or intention id.')
  }
  const database = openHallwayDatabase(userDataPath)
  try {
    return {
      discussion: readHallwayDiscussion(database, normalizedWorkspaceRoot, {
        discussionId: normalizedDiscussionId,
        intentionId: normalizedIntentionId,
      }),
    }
  } finally {
    database.close()
  }
}

export async function commitHallwayDiscussionTurn({
  userDataPath,
  workspaceRoot,
  discussionId,
  intentionId,
  priorTurns,
  userMessage,
  assistantReply,
  action,
  taskDraft,
  taskContext,
  document,
}) {
  const normalizedWorkspaceRoot = normalizeWorkspaceRoot(workspaceRoot)
  const requestedDiscussionId = optionalText(
    typeof discussionId === 'string' ? discussionId.trim() : '',
  )
  const normalizedIntentionId = optionalText(
    typeof intentionId === 'string' ? intentionId.trim() : '',
  )
  const normalizedUserMessage =
    typeof userMessage === 'string' ? userMessage.trim() : ''
  const normalizedAssistantReply =
    typeof assistantReply === 'string' ? assistantReply.trim() : ''
  const normalizedPriorTurns = Array.isArray(priorTurns)
    ? priorTurns.map((turn) => {
        if (
          !turn ||
          typeof turn !== 'object' ||
          !['user', 'marble'].includes(turn.role) ||
          typeof turn.text !== 'string' ||
          !turn.text.trim()
        ) {
          throw new Error('Hallway discussion received an invalid prior turn.')
        }
        return {
          role: turn.role,
          text: turn.text,
        }
      })
    : []
  if (action !== null && !HALLWAY_REPLY_ACTIONS.includes(action)) {
    throw new Error('Hallway discussion needs a valid nullable reply action.')
  }
  const normalizedAction = action
  if (!normalizedUserMessage && !normalizedAssistantReply) {
    throw new Error('Hallway discussion needs a user message or assistant reply.')
  }
  if (!normalizedAssistantReply && normalizedAction !== null) {
    throw new Error('A Hallway reply action needs an assistant reply.')
  }
  const normalizedTaskDraft = normalizeDiscussionTaskDraft(taskDraft)
  const normalizedTaskContext = taskContext
    ? normalizeTalkTaskContext(taskContext)
    : null
  const normalizedDocument = document
    ? normalizeHallwayDocument(document)
    : null
  if (
    normalizedDocument &&
    normalizedIntentionId &&
    !normalizedDocument.intentionsById[normalizedIntentionId]
  ) {
    throw new Error('Hallway document does not contain the discussion intention.')
  }
  if (normalizedIntentionId && !normalizedTaskContext) {
    throw new Error('A Hallway discussion intention needs task context.')
  }
  if (!normalizedIntentionId && (normalizedTaskDraft || normalizedTaskContext)) {
    throw new Error('A Hallway task update needs an intention id.')
  }
  const database = openHallwayDatabase(userDataPath)
  try {
    const commit = database.transaction(() => {
      const timestamp = nowIso()
      if (normalizedDocument) {
        replaceHallwayDocumentRows(
          database,
          normalizedWorkspaceRoot,
          normalizedDocument,
        )
      } else {
        database
          .prepare(
            `
              INSERT INTO ${HALLWAY_WORKSPACES_TABLE} (
                workspace_root,
                updated_at
              ) VALUES (?, ?)
              ON CONFLICT(workspace_root) DO UPDATE SET
                updated_at = excluded.updated_at
            `,
          )
          .run(normalizedWorkspaceRoot, timestamp)
      }

      if (normalizedIntentionId) {
        const intention = database
          .prepare(
            `
              SELECT intention_id
              FROM ${HALLWAY_INTENTIONS_TABLE}
              WHERE workspace_root = ? AND intention_id = ?
            `,
          )
          .get(normalizedWorkspaceRoot, normalizedIntentionId)
        if (!intention) {
          throw new Error('Hallway discussion intention was not found.')
        }
      }

      const existing = requestedDiscussionId
        ? readHallwayDiscussion(database, normalizedWorkspaceRoot, {
            discussionId: requestedDiscussionId,
            intentionId: normalizedIntentionId,
          })
        : normalizedIntentionId
          ? readHallwayDiscussion(database, normalizedWorkspaceRoot, {
              discussionId: null,
              intentionId: normalizedIntentionId,
            })
          : null
      if (!existing && requestedDiscussionId && normalizedIntentionId) {
        const activeDiscussion = readHallwayDiscussion(
          database,
          normalizedWorkspaceRoot,
          { discussionId: null, intentionId: normalizedIntentionId },
        )
        if (activeDiscussion) {
          throw new Error(
            'Hallway intention already has another active discussion.',
          )
        }
      }
      if (existing?.status === 'completed') {
        throw new Error('Completed Hallway discussions cannot accept new turns.')
      }
      const normalizedDiscussionId = existing?.id ?? requestedDiscussionId ?? randomUUID()
      if (!existing) {
        database
          .prepare(
            `
              INSERT INTO ${HALLWAY_DISCUSSIONS_TABLE} (
                workspace_root,
                discussion_id,
                intention_id,
                status,
                created_at,
                updated_at
              ) VALUES (?, ?, ?, 'active', ?, ?)
            `,
          )
          .run(
            normalizedWorkspaceRoot,
            normalizedDiscussionId,
            normalizedIntentionId ?? null,
            timestamp,
            timestamp,
          )
      }

      let nextTurnIndex = Number(
        database
          .prepare(
            `
              SELECT COALESCE(MAX(turn_index), -1) + 1 AS next_turn_index
              FROM ${HALLWAY_DISCUSSION_TURNS_TABLE}
              WHERE workspace_root = ? AND discussion_id = ?
            `,
          )
          .get(normalizedWorkspaceRoot, normalizedDiscussionId).next_turn_index,
      )
      const insertTurn = database.prepare(
        `
          INSERT INTO ${HALLWAY_DISCUSSION_TURNS_TABLE} (
            workspace_root,
            discussion_id,
            turn_index,
            role,
            text,
            action,
            created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
      )
      if (!existing) {
        for (const turn of normalizedPriorTurns) {
          insertTurn.run(
            normalizedWorkspaceRoot,
            normalizedDiscussionId,
            nextTurnIndex,
            turn.role,
            turn.text,
            null,
            timestamp,
          )
          nextTurnIndex += 1
        }
      }
      if (normalizedUserMessage) {
        insertTurn.run(
          normalizedWorkspaceRoot,
          normalizedDiscussionId,
          nextTurnIndex,
          'user',
          normalizedUserMessage,
          null,
          timestamp,
        )
        nextTurnIndex += 1
      }
      if (normalizedAssistantReply) {
        insertTurn.run(
          normalizedWorkspaceRoot,
          normalizedDiscussionId,
          nextTurnIndex,
          'marble',
          normalizedAssistantReply,
          normalizedAction,
          timestamp,
        )
      }

      if (normalizedTaskDraft) {
        writeHallwayIntentionTaskDraft(
          database,
          normalizedWorkspaceRoot,
          normalizedIntentionId ?? null,
          normalizedTaskDraft,
        )
      }
      let committedTaskContext = null
      if (normalizedTaskContext) {
        if (
          normalizedTaskContext.holdingIntentionId &&
          normalizedTaskContext.holdingIntentionId !== normalizedIntentionId
        ) {
          throw new Error(
            'Hallway task context belongs to another intention.',
          )
        }
        if (
          normalizedTaskContext.holdingDiscussionId &&
          normalizedTaskContext.holdingDiscussionId !== normalizedDiscussionId
        ) {
          throw new Error(
            'Hallway task context belongs to another discussion.',
          )
        }
        committedTaskContext = replaceHallwayTaskContextRows(
          database,
          normalizedWorkspaceRoot,
          normalizedIntentionId,
          {
            ...normalizedTaskContext,
            holdingIntentionId: normalizedIntentionId,
            holdingDiscussionId: normalizedDiscussionId,
          },
        )
      }

      database
        .prepare(
          `
            UPDATE ${HALLWAY_DISCUSSIONS_TABLE}
            SET updated_at = ?
            WHERE workspace_root = ? AND discussion_id = ?
          `,
        )
        .run(
          timestamp,
          normalizedWorkspaceRoot,
          normalizedDiscussionId,
        )

      return {
        discussion: readHallwayDiscussion(database, normalizedWorkspaceRoot, {
          discussionId: normalizedDiscussionId,
          intentionId: normalizedIntentionId,
        }),
        seededPriorTurnCount: existing ? 0 : normalizedPriorTurns.length,
        taskDraft: normalizedIntentionId
          ? readHallwayIntentionTaskDraft(
              database,
              normalizedWorkspaceRoot,
              normalizedIntentionId,
            )
          : null,
        taskContext: committedTaskContext,
        document: readHallwayIntentionsDocument(
          database,
          normalizedWorkspaceRoot,
        ),
      }
    })
    const result = commit()
    console.info('[hallway-discussion] turn committed', {
      discussionId: result.discussion.id,
      intentionId: normalizedIntentionId ?? null,
      turnCount: result.discussion.turns.length,
      seededPriorTurnCount: result.seededPriorTurnCount,
      action: result.discussion.action,
      taskUpdated: Boolean(normalizedTaskDraft),
    })
    return {
      discussion: result.discussion,
      taskDraft: result.taskDraft,
      taskContext: result.taskContext,
      document: result.document,
    }
  } finally {
    database.close()
  }
}

export async function linkHallwayDiscussionToTask({
  userDataPath,
  workspaceRoot,
  discussionId,
  intentionId,
  taskCardId,
  threadRootId,
}) {
  const normalizedWorkspaceRoot = normalizeWorkspaceRoot(workspaceRoot)
  const normalizedDiscussionId = requireDiscussionText(discussionId, 'a discussion id')
  const normalizedIntentionId = optionalText(
    typeof intentionId === 'string' ? intentionId.trim() : '',
  )
  const normalizedTaskCardId = requireDiscussionText(taskCardId, 'a task card id')
  const normalizedThreadRootId = requireDiscussionText(threadRootId, 'a thread root id')
  const database = openHallwayDatabase(userDataPath)
  try {
    const link = database.transaction(() => {
      const discussion = readHallwayDiscussion(database, normalizedWorkspaceRoot, {
        discussionId: normalizedDiscussionId,
        intentionId: normalizedIntentionId,
      })
      if (!discussion) {
        throw new Error('Hallway discussion could not be linked to the task.')
      }
      if (discussion.status === 'completed') {
        if (
          discussion.taskCardId === normalizedTaskCardId &&
          discussion.threadRootId === normalizedThreadRootId
        ) {
          return false
        }
        throw new Error('Hallway discussion is already linked to another task.')
      }

      const timestamp = nowIso()
      const result = database
        .prepare(
          `
            UPDATE ${HALLWAY_DISCUSSIONS_TABLE}
            SET status = 'completed',
                task_card_id = ?,
                thread_root_id = ?,
                updated_at = ?,
                completed_at = ?
            WHERE workspace_root = ?
              AND discussion_id = ?
              AND status = 'active'
          `,
        )
        .run(
          normalizedTaskCardId,
          normalizedThreadRootId,
          timestamp,
          timestamp,
          normalizedWorkspaceRoot,
          normalizedDiscussionId,
        )
      if (result.changes !== 1) {
        throw new Error('Hallway discussion could not be linked to the task.')
      }
      return true
    })
    const linkedNow = link()
    console.info('[hallway-discussion] linked to task', {
      discussionId: normalizedDiscussionId,
      intentionId: normalizedIntentionId,
      taskCardId: normalizedTaskCardId,
      threadRootId: normalizedThreadRootId,
      linkedNow,
    })
    return { linked: true }
  } finally {
    database.close()
  }
}
