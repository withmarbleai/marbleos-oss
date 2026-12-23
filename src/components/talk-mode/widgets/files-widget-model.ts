import {
  MARBLE_OUTPUT_DIRECTORY,
  getWorkspacePathParent,
  isDirectMarbleOutputChildPath,
  isDirectTaskOutputFilePath,
  isTaskOutputNestedPath,
} from '../../../../shared/marble-output-paths.js'

function getTalkFileModifiedTime(entry: WorkspaceEntry) {
  return new Date(entry.modifiedAt).getTime()
}

export function getTalkFilesWidgetParentFolderPath(path: string | null) {
  if (!path) {
    return null
  }

  if (isDirectMarbleOutputChildPath(path) || isTaskOutputNestedPath(path)) {
    return MARBLE_OUTPUT_DIRECTORY
  }

  const slashIndex = path.lastIndexOf('/')
  if (slashIndex === -1) {
    return null
  }

  const parentPath = path.slice(0, slashIndex)
  return isDirectMarbleOutputChildPath(parentPath)
    ? MARBLE_OUTPUT_DIRECTORY
    : parentPath
}

function normalizeTalkFilesWidgetFolderPath(path: string | null) {
  return isDirectMarbleOutputChildPath(path) || isTaskOutputNestedPath(path)
    ? MARBLE_OUTPUT_DIRECTORY
    : path
}

function shouldShowTalkFilesWidgetEntry(
  entry: WorkspaceEntry,
  folderPath: string | null,
) {
  const parentPath = getWorkspacePathParent(entry.relativePath)
  const normalizedFolderPath = normalizeTalkFilesWidgetFolderPath(folderPath) ?? ''

  if (normalizedFolderPath !== MARBLE_OUTPUT_DIRECTORY) {
    return parentPath === normalizedFolderPath
  }

  return entry.type === 'file' && isDirectTaskOutputFilePath(entry.relativePath)
}

export function getTalkFilesWidgetEntries(
  files: WorkspaceEntry[],
  folderPath: string | null,
) {
  return files
    .filter((entry) => shouldShowTalkFilesWidgetEntry(entry, folderPath))
    .sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'directory' ? -1 : 1
      }

      if (a.type === 'directory') {
        return a.name.localeCompare(b.name)
      }

      return getTalkFileModifiedTime(b) - getTalkFileModifiedTime(a)
    })
}
