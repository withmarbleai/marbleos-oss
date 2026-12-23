function uniqueByKey<T>(items: T[], key: (item: T) => string) {
  const seen = new Set<string>()
  return items.filter((item) => {
    const value = key(item)
    if (seen.has(value)) {
      return false
    }
    seen.add(value)
    return true
  })
}

export function createTalkTaskContext(input: {
  source: Exclude<TalkTaskContext['source'], 'custom_widget'>
  turns: TalkTaskContextTurn[]
  files?: TalkModeAttachedFile[]
  tools?: TalkModeSelectedTool[]
  images?: TalkModeAttachment[]
  selectedTasks?: TalkModeSelectedChat[]
  holdingIntentionId?: string
  holdingDiscussionId?: string
}): TalkTaskContext {
  return {
    version: 1,
    capturedAt: new Date().toISOString(),
    source: input.source,
    turns: input.turns.map((turn) => ({ ...turn })),
    files: (input.files ?? []).map((file) => ({ ...file })),
    tools: (input.tools ?? []).map((tool) => ({ ...tool })),
    images: (input.images ?? []).map((image) => ({ ...image })),
    selectedTasks: (input.selectedTasks ?? []).map((task) => ({
      ...task,
      artifactPreviews: task.artifactPreviews?.map((preview) => ({ ...preview })),
    })),
    ...(input.holdingIntentionId
      ? { holdingIntentionId: input.holdingIntentionId }
      : {}),
    ...(input.holdingDiscussionId
      ? { holdingDiscussionId: input.holdingDiscussionId }
      : {}),
  }
}

export function createCustomWidgetTaskContext(input: {
  capturedAt: string
  turns: TalkTaskContextTurn[]
  widgetId: string
  widgetName: string
  instructions: string
  connections: CustomFeedWidgetConnection[]
  result: CustomWidgetResult
  selections: CustomWidgetSelection[]
}): TalkTaskContext {
  return {
    version: 1,
    capturedAt: input.capturedAt,
    source: 'custom_widget',
    turns: input.turns.map((turn) => ({ ...turn })),
    files: [],
    tools: [],
    images: [],
    selectedTasks: [],
    customWidget: {
      widgetId: input.widgetId,
      widgetName: input.widgetName,
      instructions: input.instructions,
      connections: input.connections.map((connection) => ({ ...connection })),
      result: structuredClone(input.result),
      selections: input.selections.map((selection) => ({ ...selection })),
    },
  }
}

export function extendTalkTaskContext(
  base: TalkTaskContext | undefined,
  next: TalkTaskContext,
): TalkTaskContext {
  if (!base) {
    return next
  }

  return {
    ...next,
    turns: next.turns,
    files: uniqueByKey(
      [...base.files, ...next.files],
      (file) => file.relativePath,
    ),
    tools: uniqueByKey([...base.tools, ...next.tools], (tool) => tool.id),
    images: uniqueByKey([...base.images, ...next.images], (image) => image.id),
    selectedTasks: uniqueByKey(
      [...base.selectedTasks, ...next.selectedTasks],
      (task) => task.id,
    ),
    holdingIntentionId:
      next.holdingIntentionId ?? base.holdingIntentionId,
    holdingDiscussionId:
      next.holdingDiscussionId ?? base.holdingDiscussionId,
  }
}

export function attachTalkTaskDiscussion(
  context: TalkTaskContext,
  input: {
    discussionId: string
    intentionId?: string
  },
): TalkTaskContext {
  return {
    ...context,
    capturedAt: new Date().toISOString(),
    turns: [],
    holdingDiscussionId: input.discussionId,
    ...(input.intentionId
      ? { holdingIntentionId: input.intentionId, source: 'holding' as const }
      : {}),
  }
}

export function hydrateTalkTaskDiscussion(
  context: TalkTaskContext,
  turns: TalkTaskContextTurn[],
): TalkTaskContext {
  return {
    ...context,
    turns: turns.map((turn) => ({ ...turn })),
  }
}

export function buildTalkTaskDiscussionHiddenContext(
  context: TalkTaskContext,
) {
  const sections: string[] = []
  if (context.customWidget) {
    sections.push(
      'This task was continued from an answer attached to a custom widget.',
      `Widget: ${context.customWidget.widgetName}`,
      `Widget instructions: ${context.customWidget.instructions}`,
      `Widget result snapshot: ${JSON.stringify(context.customWidget.result)}`,
      `Selected widget contexts: ${JSON.stringify(context.customWidget.selections)}`,
      `Widget connections: ${JSON.stringify(context.customWidget.connections)}`,
      '',
      'Widget conversation copied into this task:',
    )
  } else {
    sections.push('Discussion that produced this task:')
  }
  sections.push(
    ...context.turns.map(
      (turn) => `${turn.role === 'marble' ? 'Marble' : 'User'}: ${turn.text}`,
    ),
  )

  if (context.selectedTasks.length > 0) {
    sections.push('', 'Selected task references:', JSON.stringify(context.selectedTasks, null, 2))
  }

  return sections.join('\n')
}
