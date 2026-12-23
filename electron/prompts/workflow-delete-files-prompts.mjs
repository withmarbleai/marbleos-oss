const MAX_EVENT_FIELD_CHARS = 20_000
const MAX_TRANSCRIPT_CHARS = 180_000
const MAX_WORKSPACE_FILE_LIST_CHARS = 160_000
const MAX_CANDIDATE_FILE_LIST_CHARS = 120_000
const MAX_MEMORY_CONTEXT_CHARS = 80_000

export const WORKFLOW_DELETE_FILES_SYSTEM_PROMPT = `
You identify workspace files that were explicitly created by one task thread.

Return strict JSON matching the configured response schema.

Rules:
- Inspect the full transcript, tool output, command output, workspace diffs, final messages, session artifacts, and any visible script contents.
- Return a file only when the transcript explicitly shows this task created or wrote that exact path.
- Valid evidence includes file-add events, write/create tool calls, create-file patches, new-file diffs, or assistant messages that explicitly say this task wrote, saved, generated, exported, made, or created the exact path.
- Do not infer creation from the task label, file name, file contents, current workspace file list, or similarity to other tasks.
- Do not include files that merely look related to the task.
- Do not include source/input files unless the transcript says this task created them.
- Only return workspace-relative paths that appear in the CURRENT WORKSPACE FILES section.
- If the transcript does not explicitly point to file creation for a path, omit that path.
- When uncertain, return fewer files. A false negative is safer than a false positive.
- Do not return directories.
- No markdown, code fences, prose, or extra keys.
`.trim()

export const WORKFLOW_DELETE_KEEP_FILES_SYSTEM_PROMPT = `
You decide which output files should be kept when a MarbleOS task is deleted.

Every other file in the candidate list will be preselected for deletion. Be strict: only the final deliverable(s) the user actually cares about should land in keepFiles. Everything else is intermediate.

Return strict JSON matching the configured response schema.

Rules:
- Inspect the full transcript, tool output, command output, workspace diffs, final messages, session artifacts, and workspace memory to figure out what the user was ultimately trying to produce.
- The candidate list already contains only files from this task's assigned output folder. Do not discover or add more files.
- Return keepFiles only for the final deliverable(s) the task produced for the user. Use the transcript and workspace memory together to identify which file(s) the user actually asked for or would want to walk away with.
- A file is a final deliverable when the transcript presents it as the finished answer, saved result, exported report, polished artifact, or the thing the assistant explicitly shows or hands back to the user at the end.
- Treat everything else as intermediate and omit it: scratch drafts, working notes, logs, helper files, raw scrapes, staging exports, source/input data, duplicates, earlier revisions, and any file the transcript says was later consolidated, merged, summarized, or rewritten into a different file. Intermediate source files do not become deliverables just because the deliverable depends on them.
- Workspace memory is a signal for identifying what the user values as a final deliverable. It does not by itself justify keeping a file. A file only stays if both (a) the transcript shows it is a final deliverable, and (b) nothing later in the transcript supersedes it.
- When uncertain whether a file is a final deliverable or an intermediate step, omit it. False positives (keeping junk) are worse than false negatives (deleting an intermediate).
- Only return workspace-relative paths that appear in CANDIDATE OUTPUT FILES.
- Do not return directories.
- No markdown, code fences, prose, or extra keys.
`.trim()

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function truncateText(value, maxLength) {
  const text =
    typeof value === 'string'
      ? value
      : value === undefined || value === null
        ? ''
        : (JSON.stringify(value) ?? String(value))

  if (text.length <= maxLength) {
    return text
  }

  const omitted = text.length - maxLength
  return `${text.slice(0, maxLength)}\n[truncated ${omitted} characters]`
}

function stringifyBounded(value, maxLength) {
  let text = ''
  try {
    text = JSON.stringify(value, null, 2)
  } catch {
    text = String(value)
  }
  return truncateText(text, maxLength)
}

function normalizeWorkspaceRelativePath(value) {
  let relativePath = typeof value === 'string' ? value.trim() : ''
  while (relativePath.startsWith('./')) {
    relativePath = relativePath.slice(2)
  }

  if (
    !relativePath ||
    relativePath.startsWith('/') ||
    relativePath === '.' ||
    relativePath === '..' ||
    relativePath.startsWith('../') ||
    relativePath.includes('/../')
  ) {
    return ''
  }

  return relativePath
}

function summarizeWorkflowDeleteEvent(event) {
  if (!isRecord(event)) {
    return event
  }

  const type = typeof event.type === 'string' ? event.type : 'unknown'
  const summary = {
    type,
    timestamp: typeof event.timestamp === 'string' ? event.timestamp : undefined,
  }

  if (type === 'session.started') {
    return {
      ...summary,
      mode: event.mode,
      prompt: truncateText(event.prompt, MAX_EVENT_FIELD_CHARS),
      command: truncateText(event.command, MAX_EVENT_FIELD_CHARS),
      projectPath: event.projectPath,
    }
  }

  if (type === 'agent.output') {
    return {
      ...summary,
      stream: event.stream,
      raw: truncateText(event.raw, MAX_EVENT_FIELD_CHARS),
      parsed: truncateText(event.parsed, MAX_EVENT_FIELD_CHARS),
    }
  }

  if (type === 'workspace.diff') {
    return {
      ...summary,
      diff: truncateText(event.diff, MAX_EVENT_FIELD_CHARS * 2),
    }
  }

  if (type === 'session.artifact') {
    return {
      ...summary,
      label: event.label,
      relativePath: event.relativePath,
    }
  }

  if (type === 'session.complete') {
    return {
      ...summary,
      exitCode: event.exitCode,
      success: event.success,
    }
  }

  if (type === 'session.error') {
    return {
      ...summary,
      message: truncateText(event.message, MAX_EVENT_FIELD_CHARS),
    }
  }

  return {
    ...summary,
    event: truncateText(event, MAX_EVENT_FIELD_CHARS),
  }
}

function normalizeWorkflowDeleteTurn(turn) {
  const rawEvents = Array.isArray(turn?.events) ? turn.events : []

  return {
    id: typeof turn?.id === 'string' ? turn.id : '',
    prompt: typeof turn?.prompt === 'string' ? turn.prompt : '',
    createdAt: typeof turn?.createdAt === 'string' ? turn.createdAt : '',
    status: typeof turn?.status === 'string' ? turn.status : '',
    events: rawEvents.map((event) => summarizeWorkflowDeleteEvent(event)),
  }
}

function buildWorkspaceFilesSection(workspaceFiles) {
  const lines = []

  for (const entry of Array.isArray(workspaceFiles) ? workspaceFiles : []) {
    if (!isRecord(entry) || entry.type !== 'file') {
      continue
    }

    const relativePath = normalizeWorkspaceRelativePath(entry.relativePath)
    if (!relativePath) {
      continue
    }

    const size = Number.isFinite(entry.size) ? entry.size : 0
    lines.push(`- ${relativePath} (${size} bytes)`)
  }

  lines.sort((left, right) => left.localeCompare(right))

  const text = lines.length > 0 ? lines.join('\n') : '- none'
  return truncateText(text, MAX_WORKSPACE_FILE_LIST_CHARS)
}

function buildCandidateFilesSection(candidateFiles) {
  const lines = []

  for (const entry of Array.isArray(candidateFiles) ? candidateFiles : []) {
    if (!isRecord(entry)) {
      continue
    }

    const relativePath = normalizeWorkspaceRelativePath(entry.relativePath)
    if (!relativePath) {
      continue
    }

    const size = Number.isFinite(entry.size) ? entry.size : 0
    const reason =
      typeof entry.reason === 'string' && entry.reason.trim()
        ? ` - ${entry.reason.trim().replace(/\s+/g, ' ')}`
        : ''
    lines.push(`- ${relativePath} (${size} bytes)${reason}`)
  }

  lines.sort((left, right) => left.localeCompare(right))

  const text = lines.length > 0 ? lines.join('\n') : '- none'
  return truncateText(text, MAX_CANDIDATE_FILE_LIST_CHARS)
}

function buildWorkspaceMemorySection(memoryContext) {
  if (typeof memoryContext === 'string') {
    return truncateText(memoryContext.trim() || 'none', MAX_MEMORY_CONTEXT_CHARS)
  }

  if (!isRecord(memoryContext)) {
    return 'none'
  }

  const lines = []
  const workspaceText =
    isRecord(memoryContext.workspace) && typeof memoryContext.workspace.text === 'string'
      ? memoryContext.workspace.text.trim()
      : ''
  const globalText =
    isRecord(memoryContext.global) && typeof memoryContext.global.text === 'string'
      ? memoryContext.global.text.trim()
      : ''
  const workspaceTalkTranscriptText =
    isRecord(memoryContext.talkTranscriptWorkspace) &&
    typeof memoryContext.talkTranscriptWorkspace.text === 'string'
      ? memoryContext.talkTranscriptWorkspace.text.trim()
      : ''
  const globalTalkTranscriptText =
    isRecord(memoryContext.talkTranscriptGlobal) &&
    typeof memoryContext.talkTranscriptGlobal.text === 'string'
      ? memoryContext.talkTranscriptGlobal.text.trim()
      : ''
  const effectiveText =
    typeof memoryContext.effectiveText === 'string'
      ? memoryContext.effectiveText.trim()
      : ''

  if (workspaceText) {
    lines.push('WORKSPACE PROFILE NOTE:')
    lines.push(workspaceText)
  }

  if (globalText) {
    if (lines.length > 0) {
      lines.push('')
    }
    lines.push('GLOBAL PROFILE NOTE:')
    lines.push(globalText)
  }

  if (workspaceTalkTranscriptText) {
    if (lines.length > 0) {
      lines.push('')
    }
    lines.push('WORKSPACE TALK TRANSCRIPT NOTE:')
    lines.push(workspaceTalkTranscriptText)
  }

  if (globalTalkTranscriptText) {
    if (lines.length > 0) {
      lines.push('')
    }
    lines.push('GLOBAL TALK TRANSCRIPT NOTE:')
    lines.push(globalTalkTranscriptText)
  }

  if (
    !workspaceText &&
    !globalText &&
    !workspaceTalkTranscriptText &&
    !globalTalkTranscriptText &&
    effectiveText
  ) {
    lines.push('EFFECTIVE NOTE:')
    lines.push(effectiveText)
  }

  return truncateText(lines.join('\n').trim() || 'none', MAX_MEMORY_CONTEXT_CHARS)
}

export function buildWorkflowDeleteFilesPrompt(input = {}) {
  const label = typeof input.label === 'string' ? input.label.trim() : ''
  const turns = Array.isArray(input.turns)
    ? input.turns.map((turn) => normalizeWorkflowDeleteTurn(turn))
    : []

  const transcript = stringifyBounded(
    {
      taskLabel: label,
      turns,
    },
    MAX_TRANSCRIPT_CHARS,
  )

  return [
    `TASK LABEL:\n${label || 'Task thread'}`,
    '',
    'CURRENT WORKSPACE FILES:',
    buildWorkspaceFilesSection(input.workspaceFiles),
    '',
    'TASK TRANSCRIPT AND EVENTS:',
    transcript,
  ].join('\n')
}

export function buildWorkflowDeleteKeepFilesPrompt(input = {}) {
  const label = typeof input.label === 'string' ? input.label.trim() : ''
  const turns = Array.isArray(input.turns)
    ? input.turns.map((turn) => normalizeWorkflowDeleteTurn(turn))
    : []

  const transcript = stringifyBounded(
    {
      taskLabel: label,
      turns,
    },
    MAX_TRANSCRIPT_CHARS,
  )

  return [
    `TASK LABEL:\n${label || 'Task thread'}`,
    '',
    'WORKSPACE MEMORY:',
    buildWorkspaceMemorySection(input.workspaceMemory),
    '',
    'CANDIDATE OUTPUT FILES:',
    buildCandidateFilesSection(input.candidateFiles),
    '',
    'TASK TRANSCRIPT AND EVENTS:',
    transcript,
  ].join('\n')
}
