-- Actual metric tables from hotfix schema 27, before chart history.
    CREATE TABLE IF NOT EXISTS talk_mode_custom_widget_metric_groups (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      group_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      columns INTEGER NOT NULL CHECK (columns IN (2, 3, 4)),
      PRIMARY KEY (workspace_root, widget_id, group_index),
      FOREIGN KEY (workspace_root, widget_id)
        REFERENCES talk_mode_custom_widgets(workspace_root, widget_id)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS talk_mode_custom_widget_metric_values (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      group_index INTEGER NOT NULL,
      metric_index INTEGER NOT NULL,
      label TEXT NOT NULL,
      value TEXT NOT NULL,
      detail TEXT,
      PRIMARY KEY (workspace_root, widget_id, group_index, metric_index),
      FOREIGN KEY (workspace_root, widget_id, group_index)
        REFERENCES talk_mode_custom_widget_metric_groups(workspace_root, widget_id, group_index)
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS talk_mode_custom_widget_actions (
      workspace_root TEXT NOT NULL,
      widget_id TEXT NOT NULL,
      target_kind TEXT NOT NULL CHECK (target_kind IN ('feed-item', 'numbers-value', 'metric-value', 'calendar-event')),
      group_index INTEGER NOT NULL,
      target_index INTEGER NOT NULL,
      action_index INTEGER NOT NULL,
      label TEXT NOT NULL,
      PRIMARY KEY (workspace_root, widget_id, target_kind, group_index, target_index, action_index),
      FOREIGN KEY (workspace_root, widget_id)
        REFERENCES talk_mode_custom_widgets(workspace_root, widget_id)
        ON DELETE CASCADE
    );
