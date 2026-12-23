import { normalizeTalkTaskContext } from '../task-context-contract.mjs'

export const HALLWAY_WORKSPACES_TABLE = 'hallway_workspaces'
export const HALLWAY_INTENTIONS_TABLE = 'hallway_intentions'
export const HALLWAY_INTENTION_DETAILS_TABLE = 'hallway_intention_details'
export const HALLWAY_INTENTION_MOVES_TABLE = 'hallway_intention_moves'
export const HALLWAY_INTENTION_DRAFT_TOOLS_TABLE =
  'hallway_intention_draft_tools'
export const HALLWAY_INTENTION_DRAFT_FILES_TABLE =
  'hallway_intention_draft_files'
export const HALLWAY_INTENTION_DRAFT_ATTACHMENTS_TABLE =
  'hallway_intention_draft_attachments'
export const HALLWAY_INTENTION_TASK_CONTEXTS_TABLE =
  'hallway_intention_task_contexts'
export const HALLWAY_INTENTION_CONTEXT_TURNS_TABLE =
  'hallway_intention_context_turns'
export const HALLWAY_INTENTION_CONTEXT_FILES_TABLE =
  'hallway_intention_context_files'
export const HALLWAY_INTENTION_CONTEXT_TOOLS_TABLE =
  'hallway_intention_context_tools'
export const HALLWAY_INTENTION_CONTEXT_IMAGES_TABLE =
  'hallway_intention_context_images'
export const HALLWAY_INTENTION_CONTEXT_TASKS_TABLE =
  'hallway_intention_context_tasks'
export const HALLWAY_INTENTION_CONTEXT_TASK_PREVIEWS_TABLE =
  'hallway_intention_context_task_previews'
export const HALLWAY_DISCUSSIONS_TABLE = 'hallway_discussions'
export const HALLWAY_DISCUSSION_TURNS_TABLE = 'hallway_discussion_turns'

export function createHallwayIntentionsTables(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS ${HALLWAY_WORKSPACES_TABLE} (
      workspace_root TEXT PRIMARY KEY NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTIONS_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      position INTEGER NOT NULL,
      title TEXT NOT NULL,
      due_text TEXT NOT NULL DEFAULT '',
      first_move TEXT NOT NULL DEFAULT '',
      holding_note TEXT NOT NULL DEFAULT '',
      draft_task_title TEXT,
      draft_task_summary TEXT,
      draft_task_prompt TEXT,
      task_context_json TEXT,
      status TEXT NOT NULL CHECK (status IN ('held', 'done')),
      PRIMARY KEY (workspace_root, intention_id),
      UNIQUE (workspace_root, position),
      FOREIGN KEY (workspace_root)
        REFERENCES ${HALLWAY_WORKSPACES_TABLE}(workspace_root)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_DETAILS_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      detail_index INTEGER NOT NULL,
      detail_text TEXT NOT NULL,
      PRIMARY KEY (workspace_root, intention_id, detail_index),
      FOREIGN KEY (workspace_root, intention_id)
        REFERENCES ${HALLWAY_INTENTIONS_TABLE}(workspace_root, intention_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_MOVES_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      move_id TEXT NOT NULL,
      move_index INTEGER NOT NULL,
      label TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed')),
      task_card_id TEXT,
      thread_root_id TEXT,
      doing_summary TEXT,
      result_summary TEXT,
      result_text TEXT,
      completed_at TEXT,
      result_viewed_at TEXT,
      PRIMARY KEY (workspace_root, intention_id, move_id),
      UNIQUE (workspace_root, intention_id, move_index),
      FOREIGN KEY (workspace_root, intention_id)
        REFERENCES ${HALLWAY_INTENTIONS_TABLE}(workspace_root, intention_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_DRAFT_TOOLS_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      tool_index INTEGER NOT NULL,
      tool_id TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      PRIMARY KEY (workspace_root, intention_id, tool_index),
      FOREIGN KEY (workspace_root, intention_id)
        REFERENCES ${HALLWAY_INTENTIONS_TABLE}(workspace_root, intention_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_DRAFT_FILES_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      file_index INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      relative_path TEXT NOT NULL,
      entry_type TEXT,
      mime_type TEXT,
      byte_size INTEGER,
      PRIMARY KEY (workspace_root, intention_id, file_index),
      FOREIGN KEY (workspace_root, intention_id)
        REFERENCES ${HALLWAY_INTENTIONS_TABLE}(workspace_root, intention_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_DRAFT_ATTACHMENTS_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      attachment_index INTEGER NOT NULL,
      attachment_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      source TEXT NOT NULL CHECK (source = 'pasted-chat-image'),
      PRIMARY KEY (workspace_root, intention_id, attachment_index),
      FOREIGN KEY (workspace_root, intention_id)
        REFERENCES ${HALLWAY_INTENTIONS_TABLE}(workspace_root, intention_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_TASK_CONTEXTS_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      context_version INTEGER NOT NULL CHECK (context_version = 1),
      captured_at TEXT NOT NULL,
      source TEXT NOT NULL CHECK (source IN ('talk', 'holding')),
      holding_intention_id TEXT,
      holding_discussion_id TEXT,
      PRIMARY KEY (workspace_root, intention_id),
      FOREIGN KEY (workspace_root, intention_id)
        REFERENCES ${HALLWAY_INTENTIONS_TABLE}(workspace_root, intention_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_CONTEXT_TURNS_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      turn_index INTEGER NOT NULL,
      turn_id TEXT,
      role TEXT NOT NULL CHECK (role IN ('user', 'marble')),
      text TEXT NOT NULL,
      PRIMARY KEY (workspace_root, intention_id, turn_index),
      FOREIGN KEY (workspace_root, intention_id)
        REFERENCES ${HALLWAY_INTENTION_TASK_CONTEXTS_TABLE}(workspace_root, intention_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_CONTEXT_FILES_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      file_index INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      relative_path TEXT NOT NULL,
      entry_type TEXT,
      mime_type TEXT,
      byte_size INTEGER,
      PRIMARY KEY (workspace_root, intention_id, file_index),
      FOREIGN KEY (workspace_root, intention_id)
        REFERENCES ${HALLWAY_INTENTION_TASK_CONTEXTS_TABLE}(workspace_root, intention_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_CONTEXT_TOOLS_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      tool_index INTEGER NOT NULL,
      tool_id TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      PRIMARY KEY (workspace_root, intention_id, tool_index),
      FOREIGN KEY (workspace_root, intention_id)
        REFERENCES ${HALLWAY_INTENTION_TASK_CONTEXTS_TABLE}(workspace_root, intention_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_CONTEXT_IMAGES_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      image_index INTEGER NOT NULL,
      image_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      source TEXT NOT NULL CHECK (source = 'pasted-chat-image'),
      PRIMARY KEY (workspace_root, intention_id, image_index),
      FOREIGN KEY (workspace_root, intention_id)
        REFERENCES ${HALLWAY_INTENTION_TASK_CONTEXTS_TABLE}(workspace_root, intention_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_CONTEXT_TASKS_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      task_index INTEGER NOT NULL,
      task_id TEXT NOT NULL,
      label TEXT NOT NULL,
      summary TEXT,
      status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
      started_ago TEXT,
      last_updated_ago TEXT,
      latest_assistant_output TEXT,
      PRIMARY KEY (workspace_root, intention_id, task_index),
      FOREIGN KEY (workspace_root, intention_id)
        REFERENCES ${HALLWAY_INTENTION_TASK_CONTEXTS_TABLE}(workspace_root, intention_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_INTENTION_CONTEXT_TASK_PREVIEWS_TABLE} (
      workspace_root TEXT NOT NULL,
      intention_id TEXT NOT NULL,
      task_index INTEGER NOT NULL,
      preview_index INTEGER NOT NULL,
      file_path TEXT NOT NULL,
      preview TEXT NOT NULL,
      PRIMARY KEY (
        workspace_root,
        intention_id,
        task_index,
        preview_index
      ),
      FOREIGN KEY (workspace_root, intention_id, task_index)
        REFERENCES ${HALLWAY_INTENTION_CONTEXT_TASKS_TABLE}(
          workspace_root,
          intention_id,
          task_index
        )
        ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS hallway_intentions_by_workspace_position
      ON ${HALLWAY_INTENTIONS_TABLE}(workspace_root, position);
    CREATE INDEX IF NOT EXISTS hallway_details_by_intention
      ON ${HALLWAY_INTENTION_DETAILS_TABLE}(workspace_root, intention_id, detail_index);
    CREATE INDEX IF NOT EXISTS hallway_moves_by_intention
      ON ${HALLWAY_INTENTION_MOVES_TABLE}(workspace_root, intention_id, move_index);
    CREATE INDEX IF NOT EXISTS hallway_draft_tools_by_intention
      ON ${HALLWAY_INTENTION_DRAFT_TOOLS_TABLE}(workspace_root, intention_id, tool_index);
    CREATE INDEX IF NOT EXISTS hallway_draft_files_by_intention
      ON ${HALLWAY_INTENTION_DRAFT_FILES_TABLE}(workspace_root, intention_id, file_index);
    CREATE INDEX IF NOT EXISTS hallway_draft_attachments_by_intention
      ON ${HALLWAY_INTENTION_DRAFT_ATTACHMENTS_TABLE}(
        workspace_root,
        intention_id,
        attachment_index
      );
  `)
  ensureHallwayResultTextColumn(database)
  ensureHallwayTaskDraftColumns(database)
  ensureHallwayTaskContextColumn(database)
}

export function createHallwayDiscussionTables(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS ${HALLWAY_DISCUSSIONS_TABLE} (
      workspace_root TEXT NOT NULL,
      discussion_id TEXT NOT NULL,
      intention_id TEXT,
      status TEXT NOT NULL CHECK (status IN ('active', 'completed')),
      task_card_id TEXT,
      thread_root_id TEXT,
      question_state TEXT CHECK (
        question_state IN ('waiting_for_answer', 'finished')
      ),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT,
      PRIMARY KEY (workspace_root, discussion_id),
      FOREIGN KEY (workspace_root)
        REFERENCES ${HALLWAY_WORKSPACES_TABLE}(workspace_root)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${HALLWAY_DISCUSSION_TURNS_TABLE} (
      workspace_root TEXT NOT NULL,
      discussion_id TEXT NOT NULL,
      turn_index INTEGER NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'marble')),
      text TEXT NOT NULL,
      action TEXT CHECK (action IN ('ask_question', 'show_draft')),
      created_at TEXT NOT NULL,
      PRIMARY KEY (workspace_root, discussion_id, turn_index),
      FOREIGN KEY (workspace_root, discussion_id)
        REFERENCES ${HALLWAY_DISCUSSIONS_TABLE}(workspace_root, discussion_id)
        ON DELETE CASCADE
    );

  `)
  ensureHallwayDiscussionQuestionStateColumn(database)
  ensureHallwayDiscussionTurnActionColumn(database)
  ensureHallwayDiscussionOwnerPolicy(database)
  createHallwayDiscussionIndexes(database)
}

export function dropLegacyHallwayDiscussionOperations(database) {
  database.exec('DROP TABLE IF EXISTS hallway_discussion_operations;')
}

function createHallwayDiscussionIndexes(database) {
  database.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS hallway_active_discussion_by_intention
      ON ${HALLWAY_DISCUSSIONS_TABLE}(workspace_root, intention_id)
      WHERE status = 'active' AND intention_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS hallway_discussion_turns_by_discussion
      ON ${HALLWAY_DISCUSSION_TURNS_TABLE}(workspace_root, discussion_id, turn_index);
  `)
}

function ensureHallwayDiscussionOwnerPolicy(database) {
  const foreignKeys = database
    .prepare(`PRAGMA foreign_key_list(${HALLWAY_DISCUSSIONS_TABLE})`)
    .all()
  const columns = database
    .prepare(`PRAGMA table_info(${HALLWAY_DISCUSSIONS_TABLE})`)
    .all()
  const intentionIdColumn = columns.find(
    (column) => column.name === 'intention_id',
  )
  const hasIntentionParent = foreignKeys.some(
    (foreignKey) => foreignKey.table === HALLWAY_INTENTIONS_TABLE,
  )
  if (!hasIntentionParent && intentionIdColumn?.notnull === 0) {
    return
  }

  const rebuiltDiscussionsTable = `${HALLWAY_DISCUSSIONS_TABLE}_rebuilt`
  const rebuiltTurnsTable = `${HALLWAY_DISCUSSION_TURNS_TABLE}_rebuilt`
  database.exec(`
    DROP TABLE IF EXISTS ${rebuiltTurnsTable};
    DROP TABLE IF EXISTS ${rebuiltDiscussionsTable};

    CREATE TABLE ${rebuiltDiscussionsTable} (
      workspace_root TEXT NOT NULL,
      discussion_id TEXT NOT NULL,
      intention_id TEXT,
      status TEXT NOT NULL CHECK (status IN ('active', 'completed')),
      task_card_id TEXT,
      thread_root_id TEXT,
      question_state TEXT CHECK (
        question_state IN ('waiting_for_answer', 'finished')
      ),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT,
      PRIMARY KEY (workspace_root, discussion_id),
      FOREIGN KEY (workspace_root)
        REFERENCES ${HALLWAY_WORKSPACES_TABLE}(workspace_root)
        ON DELETE CASCADE
    );

    CREATE TABLE ${rebuiltTurnsTable} (
      workspace_root TEXT NOT NULL,
      discussion_id TEXT NOT NULL,
      turn_index INTEGER NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'marble')),
      text TEXT NOT NULL,
      action TEXT CHECK (action IN ('ask_question', 'show_draft')),
      created_at TEXT NOT NULL,
      PRIMARY KEY (workspace_root, discussion_id, turn_index),
      FOREIGN KEY (workspace_root, discussion_id)
        REFERENCES ${rebuiltDiscussionsTable}(workspace_root, discussion_id)
        ON DELETE CASCADE
    );

    INSERT INTO ${rebuiltDiscussionsTable} (
      workspace_root,
      discussion_id,
      intention_id,
      status,
      task_card_id,
      thread_root_id,
      question_state,
      created_at,
      updated_at,
      completed_at
    )
    SELECT
      workspace_root,
      discussion_id,
      intention_id,
      status,
      task_card_id,
      thread_root_id,
      question_state,
      created_at,
      updated_at,
      completed_at
    FROM ${HALLWAY_DISCUSSIONS_TABLE};

    INSERT INTO ${rebuiltTurnsTable} (
      workspace_root,
      discussion_id,
      turn_index,
      role,
      text,
      action,
      created_at
    )
    SELECT
      workspace_root,
      discussion_id,
      turn_index,
      role,
      text,
      action,
      created_at
    FROM ${HALLWAY_DISCUSSION_TURNS_TABLE};

    DROP TABLE ${HALLWAY_DISCUSSION_TURNS_TABLE};
    DROP TABLE ${HALLWAY_DISCUSSIONS_TABLE};
    ALTER TABLE ${rebuiltDiscussionsTable} RENAME TO ${HALLWAY_DISCUSSIONS_TABLE};
    ALTER TABLE ${rebuiltTurnsTable} RENAME TO ${HALLWAY_DISCUSSION_TURNS_TABLE};
  `)
}

export function ensureHallwayDiscussionTurnActionColumn(database) {
  const columns = database
    .prepare(`PRAGMA table_info(${HALLWAY_DISCUSSION_TURNS_TABLE})`)
    .all()
  if (columns.some((column) => column.name === 'action')) {
    return
  }

  database.exec(`
    ALTER TABLE ${HALLWAY_DISCUSSION_TURNS_TABLE}
      ADD COLUMN action TEXT CHECK (
        action IN ('ask_question', 'show_draft')
      );
  `)
}

export function ensureHallwayDiscussionQuestionStateColumn(database) {
  const columns = database
    .prepare(`PRAGMA table_info(${HALLWAY_DISCUSSIONS_TABLE})`)
    .all()
  if (columns.some((column) => column.name === 'question_state')) {
    return
  }

  database.exec(`
    ALTER TABLE ${HALLWAY_DISCUSSIONS_TABLE}
      ADD COLUMN question_state TEXT CHECK (
        question_state IN ('waiting_for_answer', 'finished')
      );
  `)
}

export function ensureHallwayResultTextColumn(database) {
  const columns = database
    .prepare(`PRAGMA table_info(${HALLWAY_INTENTION_MOVES_TABLE})`)
    .all()
  if (columns.some((column) => column.name === 'result_text')) {
    return
  }

  database.exec(`
    ALTER TABLE ${HALLWAY_INTENTION_MOVES_TABLE}
      ADD COLUMN result_text TEXT;
  `)
}

export function ensureHallwayTaskDraftColumns(database) {
  const columns = new Set(
    database
      .prepare(`PRAGMA table_info(${HALLWAY_INTENTIONS_TABLE})`)
      .all()
      .map((column) => column.name),
  )
  const missingColumns = [
    ['draft_task_title', 'TEXT'],
    ['draft_task_summary', 'TEXT'],
    ['draft_task_prompt', 'TEXT'],
  ].filter(([columnName]) => !columns.has(columnName))

  for (const [columnName, columnType] of missingColumns) {
    database.exec(`
      ALTER TABLE ${HALLWAY_INTENTIONS_TABLE}
        ADD COLUMN ${columnName} ${columnType};
    `)
  }
}

export function ensureHallwayTaskContextColumn(database) {
  const columns = database
    .prepare(`PRAGMA table_info(${HALLWAY_INTENTIONS_TABLE})`)
    .all()
  if (columns.some((column) => column.name === 'task_context_json')) {
    return
  }

  database.exec(`
    ALTER TABLE ${HALLWAY_INTENTIONS_TABLE}
      ADD COLUMN task_context_json TEXT;
  `)
}

export function replaceHallwayTaskContextRows(
  database,
  workspaceRoot,
  intentionId,
  value,
) {
  const taskContext = normalizeTalkTaskContext(value)
  database
    .prepare(
      `
        DELETE FROM ${HALLWAY_INTENTION_TASK_CONTEXTS_TABLE}
        WHERE workspace_root = ? AND intention_id = ?
      `,
    )
    .run(workspaceRoot, intentionId)
  database
    .prepare(
      `
        INSERT INTO ${HALLWAY_INTENTION_TASK_CONTEXTS_TABLE} (
          workspace_root,
          intention_id,
          context_version,
          captured_at,
          source,
          holding_intention_id,
          holding_discussion_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      workspaceRoot,
      intentionId,
      taskContext.version,
      taskContext.capturedAt,
      taskContext.source,
      taskContext.holdingIntentionId ?? null,
      taskContext.holdingDiscussionId ?? null,
    )

  const insertTurn = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTION_CONTEXT_TURNS_TABLE} (
        workspace_root,
        intention_id,
        turn_index,
        turn_id,
        role,
        text
      ) VALUES (?, ?, ?, ?, ?, ?)
    `,
  )
  taskContext.turns.forEach((turn, index) => {
    insertTurn.run(
      workspaceRoot,
      intentionId,
      index,
      turn.id ?? null,
      turn.role,
      turn.text,
    )
  })

  const insertFile = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTION_CONTEXT_FILES_TABLE} (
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
  taskContext.files.forEach((file, index) => {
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

  const insertTool = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTION_CONTEXT_TOOLS_TABLE} (
        workspace_root,
        intention_id,
        tool_index,
        tool_id,
        tool_name
      ) VALUES (?, ?, ?, ?, ?)
    `,
  )
  taskContext.tools.forEach((tool, index) => {
    insertTool.run(
      workspaceRoot,
      intentionId,
      index,
      tool.id,
      tool.name,
    )
  })

  const insertImage = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTION_CONTEXT_IMAGES_TABLE} (
        workspace_root,
        intention_id,
        image_index,
        image_id,
        display_name,
        mime_type,
        byte_size,
        created_at,
        source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
  )
  taskContext.images.forEach((image, index) => {
    insertImage.run(
      workspaceRoot,
      intentionId,
      index,
      image.id,
      image.displayName,
      image.mimeType,
      image.byteSize,
      image.createdAt,
      image.source,
    )
  })

  const insertTask = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTION_CONTEXT_TASKS_TABLE} (
        workspace_root,
        intention_id,
        task_index,
        task_id,
        label,
        summary,
        status,
        started_ago,
        last_updated_ago,
        latest_assistant_output
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
  )
  const insertTaskPreview = database.prepare(
    `
      INSERT INTO ${HALLWAY_INTENTION_CONTEXT_TASK_PREVIEWS_TABLE} (
        workspace_root,
        intention_id,
        task_index,
        preview_index,
        file_path,
        preview
      ) VALUES (?, ?, ?, ?, ?, ?)
    `,
  )
  taskContext.selectedTasks.forEach((task, taskIndex) => {
    insertTask.run(
      workspaceRoot,
      intentionId,
      taskIndex,
      task.id,
      task.label,
      task.summary ?? null,
      task.status,
      task.startedAgo ?? null,
      task.lastUpdatedAgo ?? null,
      task.latestAssistantOutput ?? null,
    )
    const artifactPreviews = task.artifactPreviews ?? []
    artifactPreviews.forEach((preview, previewIndex) => {
      insertTaskPreview.run(
        workspaceRoot,
        intentionId,
        taskIndex,
        previewIndex,
        preview.path,
        preview.preview,
      )
    })
  })

  return taskContext
}

export function migrateHallwayAtomicReplyPersistence(database) {
  createHallwayIntentionsTables(database)
  createHallwayDiscussionTables(database)

  // The old discussion-level value was not tied to the reply that set it, so
  // it cannot be assigned safely to any existing Marble turn.
  database.exec(`
    UPDATE ${HALLWAY_DISCUSSIONS_TABLE}
    SET question_state = NULL
    WHERE question_state IS NOT NULL;
  `)

  const legacyTaskContexts = database
    .prepare(
      `
        SELECT workspace_root, intention_id, task_context_json
        FROM ${HALLWAY_INTENTIONS_TABLE}
        WHERE task_context_json IS NOT NULL
        ORDER BY workspace_root, intention_id
      `,
    )
    .all()

  for (const row of legacyTaskContexts) {
    replaceHallwayTaskContextRows(
      database,
      row.workspace_root,
      row.intention_id,
      JSON.parse(row.task_context_json),
    )
  }

  database
    .prepare(
      `
        UPDATE ${HALLWAY_INTENTIONS_TABLE}
        SET task_context_json = NULL
        WHERE task_context_json IS NOT NULL
      `,
    )
    .run()
}
