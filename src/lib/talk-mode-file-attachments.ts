export const MARBLE_WORKSPACE_FILE_DRAG_MIME = 'application/x-marble-file'

export function dataTransferHasWorkspaceFile(dataTransfer: DataTransfer) {
  const normalizedMime = MARBLE_WORKSPACE_FILE_DRAG_MIME.toLowerCase()
  return Array.from(dataTransfer.types).some(
    (type) => type.toLowerCase() === normalizedMime,
  )
}

export function parseDroppedWorkspaceFilePath(dataTransfer: DataTransfer) {
  const fileData = dataTransfer.getData(MARBLE_WORKSPACE_FILE_DRAG_MIME)
  if (!fileData) {
    return ''
  }

  try {
    const parsed = JSON.parse(fileData) as { relativePath?: unknown }
    return typeof parsed.relativePath === 'string'
      ? parsed.relativePath.trim()
      : ''
  } catch {
    return ''
  }
}

function isInsideTalkAttachedFolder(entryPath: string, folderPath: string) {
  return entryPath.startsWith(`${folderPath}/`)
}

function getRecursiveWorkspaceEntrySize(
  entry: WorkspaceEntry,
  workspaceEntries: WorkspaceEntry[],
) {
  if (entry.type === 'file') {
    return entry.size
  }

  return workspaceEntries
    .filter(
      (candidate) =>
        candidate.type === 'file' &&
        isInsideTalkAttachedFolder(candidate.relativePath, entry.relativePath),
    )
    .reduce((total, candidate) => total + candidate.size, 0)
}

export function getTalkImportedRootEntries(importedEntries: WorkspaceEntry[]) {
  const importedPathSet = new Set(
    importedEntries.map((entry) => entry.relativePath),
  )

  return importedEntries.filter((entry) => {
    let parentPath = entry.relativePath
    while (parentPath.includes('/')) {
      parentPath = parentPath.slice(0, parentPath.lastIndexOf('/'))
      if (importedPathSet.has(parentPath)) {
        return false
      }
    }

    return true
  })
}

export function buildTalkAttachedFileFromWorkspaceEntry(
  entry: WorkspaceEntry,
  workspaceEntries: WorkspaceEntry[],
): TalkModeAttachedFile {
  return {
    fileName: entry.name,
    relativePath: entry.relativePath,
    type: entry.type,
    size: getRecursiveWorkspaceEntrySize(entry, workspaceEntries),
  }
}

export function mergeTalkAttachedFiles(
  currentFiles: TalkModeAttachedFile[],
  nextFiles: TalkModeAttachedFile[],
) {
  const fileByPath = new Map<string, TalkModeAttachedFile>()

  for (const file of currentFiles) {
    if (file.relativePath.trim()) {
      fileByPath.set(file.relativePath, file)
    }
  }

  for (const file of nextFiles) {
    if (file.relativePath.trim()) {
      fileByPath.set(file.relativePath, file)
    }
  }

  return Array.from(fileByPath.values())
}

export function removeTalkAttachedFilesByPath(
  currentFiles: TalkModeAttachedFile[],
  pathsToRemove: string[],
) {
  const removePathSet = new Set(pathsToRemove.filter(Boolean))
  if (removePathSet.size === 0) {
    return currentFiles
  }

  return currentFiles.filter((file) => !removePathSet.has(file.relativePath))
}

export function buildTalkAttachedFileHiddenContext(
  attachedFiles: TalkModeAttachedFile[],
) {
  const paths = Array.from(
    new Set(
      attachedFiles
        .map((file) => file.relativePath.trim())
        .filter(Boolean),
    ),
  )

  if (paths.length === 0) {
    return null
  }

  return [
    'Attached workspace paths:',
    'The user attached these workspace-relative paths in Talk mode. Treat them as candidate context paths and read whichever ones are useful for the current task.',
    ...paths.map((path) => `- ${path}`),
  ].join('\n')
}
