export function sanitizeMarbleMemoryNote(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const text = typeof value.text === 'string' ? value.text.trim() : ''
  if (!text) {
    return null
  }

  const updatedAt =
    typeof value.updatedAt === 'string' && value.updatedAt.trim()
      ? value.updatedAt.trim()
      : new Date().toISOString()

  return { text, updatedAt, source: 'manual' }
}

const MARBLE_MEMORY_TRANSCRIPT_BLOCK_PATTERN = /<transcript>[\s\S]*?<\/transcript>/gi

function getMarbleMemoryTranscriptBlocks(text) {
  const normalizedText = typeof text === 'string' ? text.trim() : ''
  if (!normalizedText) {
    return []
  }

  return [...normalizedText.matchAll(MARBLE_MEMORY_TRANSCRIPT_BLOCK_PATTERN)]
    .map((match) => match[0].trim())
    .filter(Boolean)
}

function removeMarbleMemoryTranscriptBlocks(text) {
  return typeof text === 'string'
    ? text.replace(MARBLE_MEMORY_TRANSCRIPT_BLOCK_PATTERN, '\n').trim()
    : ''
}

function splitMarbleMemoryNoteTranscripts(note) {
  if (!note?.text) {
    return {
      profileNote: null,
      transcriptNote: null,
    }
  }

  const transcriptText = getMarbleMemoryTranscriptBlocks(note.text).join('\n\n')
  const profileText = removeMarbleMemoryTranscriptBlocks(note.text)

  return {
    profileNote: sanitizeMarbleMemoryNote({
      text: profileText,
      updatedAt: note.updatedAt,
    }),
    transcriptNote: sanitizeMarbleMemoryNote({
      text: transcriptText,
      updatedAt: note.updatedAt,
    }),
  }
}

function combineMarbleMemoryNotes(...notes) {
  const validNotes = notes.filter((note) => note?.text)
  if (validNotes.length === 0) {
    return null
  }

  const seenText = new Set()
  const textParts = []
  let updatedAt = validNotes[0].updatedAt
  for (const note of validNotes) {
    if (!seenText.has(note.text)) {
      seenText.add(note.text)
      textParts.push(note.text)
    }
    if (typeof note.updatedAt === 'string' && note.updatedAt > updatedAt) {
      updatedAt = note.updatedAt
    }
  }

  return sanitizeMarbleMemoryNote({
    text: textParts.join('\n\n'),
    updatedAt,
  })
}

export function createEmptyMarbleMemory() {
  return {
    version: 2,
    global: null,
    byWorkspace: {},
    talkTranscriptGlobal: null,
    talkTranscriptsByWorkspace: {},
  }
}

export function sanitizeMarbleMemory(value) {
  const empty = createEmptyMarbleMemory()

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return empty
  }

  const rawGlobal = sanitizeMarbleMemoryNote(value.global)
  const splitGlobal = splitMarbleMemoryNoteTranscripts(rawGlobal)
  const explicitGlobalTranscript = sanitizeMarbleMemoryNote(value.talkTranscriptGlobal)
  const global = splitGlobal.profileNote
  const talkTranscriptGlobal = combineMarbleMemoryNotes(
    explicitGlobalTranscript,
    splitGlobal.transcriptNote,
  )
  const byWorkspace = {}
  const extractedTalkTranscriptsByWorkspace = {}

  if (value.byWorkspace && typeof value.byWorkspace === 'object' && !Array.isArray(value.byWorkspace)) {
    for (const [workspaceRoot, note] of Object.entries(value.byWorkspace)) {
      if (typeof workspaceRoot !== 'string' || !workspaceRoot.trim()) {
        continue
      }

      const normalizedNote = sanitizeMarbleMemoryNote(note)
      const splitNote = splitMarbleMemoryNoteTranscripts(normalizedNote)
      if (splitNote.profileNote) {
        byWorkspace[workspaceRoot] = splitNote.profileNote
      }
      if (splitNote.transcriptNote) {
        extractedTalkTranscriptsByWorkspace[workspaceRoot] = splitNote.transcriptNote
      }
    }
  }

  const talkTranscriptsByWorkspace = {}
  const rawTalkTranscripts =
    value.talkTranscriptsByWorkspace &&
    typeof value.talkTranscriptsByWorkspace === 'object' &&
    !Array.isArray(value.talkTranscriptsByWorkspace)
      ? value.talkTranscriptsByWorkspace
      : {}
  const talkTranscriptWorkspaceRoots = new Set([
    ...Object.keys(rawTalkTranscripts),
    ...Object.keys(extractedTalkTranscriptsByWorkspace),
  ])
  for (const workspaceRoot of talkTranscriptWorkspaceRoots) {
    if (typeof workspaceRoot !== 'string' || !workspaceRoot.trim()) {
      continue
    }

    const explicitTranscript = sanitizeMarbleMemoryNote(rawTalkTranscripts[workspaceRoot])
    const extractedTranscript = extractedTalkTranscriptsByWorkspace[workspaceRoot] ?? null
    const transcriptNote = combineMarbleMemoryNotes(
      explicitTranscript,
      extractedTranscript,
    )
    if (transcriptNote) {
      talkTranscriptsByWorkspace[workspaceRoot] = transcriptNote
    }
  }

  return {
    version: 2,
    global,
    byWorkspace,
    talkTranscriptGlobal,
    talkTranscriptsByWorkspace,
  }
}

export function buildMarbleMemoryForWorkspace(value, workspaceRoot) {
  const marbleMemory = sanitizeMarbleMemory(value)
  const hasWorkspaceRoot =
    typeof workspaceRoot === 'string' && workspaceRoot.trim()
  const workspace = hasWorkspaceRoot
    ? marbleMemory.byWorkspace[workspaceRoot] ?? null
    : null
  const talkTranscriptWorkspace = hasWorkspaceRoot
    ? marbleMemory.talkTranscriptsByWorkspace[workspaceRoot] ?? null
    : null
  const global = hasWorkspaceRoot ? null : marbleMemory.global
  const talkTranscriptGlobal = hasWorkspaceRoot
    ? null
    : marbleMemory.talkTranscriptGlobal
  const effectiveText = [
    workspace?.text,
    global?.text,
    talkTranscriptWorkspace?.text,
    talkTranscriptGlobal?.text,
  ].filter(Boolean).join('\n\n').trim()

  return {
    ...marbleMemory,
    context: {
      global,
      workspace,
      talkTranscriptGlobal,
      talkTranscriptWorkspace,
      effectiveText: effectiveText || null,
    },
  }
}

export function sanitizeMarbleMemoryContextInput(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined
  }

  const global = sanitizeMarbleMemoryNote(value.global)
  const workspace = sanitizeMarbleMemoryNote(value.workspace)
  const talkTranscriptGlobal = sanitizeMarbleMemoryNote(value.talkTranscriptGlobal)
  const talkTranscriptWorkspace = sanitizeMarbleMemoryNote(value.talkTranscriptWorkspace)
  const effectiveParts = [
    workspace?.text,
    global?.text,
    talkTranscriptWorkspace?.text,
    talkTranscriptGlobal?.text,
  ].filter(Boolean)
  const explicitEffectiveText =
    typeof value.effectiveText === 'string' ? value.effectiveText.trim() : ''
  const effectiveText = explicitEffectiveText || effectiveParts.join('\n\n').trim()

  if (
    !global &&
    !workspace &&
    !talkTranscriptGlobal &&
    !talkTranscriptWorkspace &&
    !effectiveText
  ) {
    return undefined
  }

  return {
    global,
    workspace,
    talkTranscriptGlobal,
    talkTranscriptWorkspace,
    effectiveText: effectiveText || null,
  }
}
