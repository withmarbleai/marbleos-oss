export type WorkflowCardFileContext = {
  fileName: string
  relativePath: string
  type?: 'file' | 'directory'
  mimeType?: string
  size?: number
  attachmentMode?: 'full' | 'filename-only'
  attachmentSkipReasons?: string[]
  recursiveItemCount?: number
  contentPreview?: string
}

export type WorkflowCardFileBinding = {
  filePaths?: string[]
  excludedFilePaths?: string[]
}

export function resolveWorkflowCardFileContexts<TFile extends WorkflowCardFileContext>({
  card,
  selectedFiles,
  workspaceContextFiles,
}: {
  card: WorkflowCardFileBinding | null
  selectedFiles: TFile[]
  workspaceContextFiles: TFile[]
}) {
  if (!card || !Array.isArray(card.filePaths) || card.filePaths.length === 0) {
    return []
  }

  const excludedFilePaths = new Set(card.excludedFilePaths ?? [])
  const fileByPath = new Map<string, TFile>()

  for (const file of [...workspaceContextFiles, ...selectedFiles]) {
    if (!file.relativePath || fileByPath.has(file.relativePath)) {
      continue
    }
    fileByPath.set(file.relativePath, file)
  }

  const result: TFile[] = []
  const seen = new Set<string>()

  for (const filePath of card.filePaths) {
    if (
      typeof filePath !== 'string' ||
      !filePath ||
      seen.has(filePath) ||
      excludedFilePaths.has(filePath)
    ) {
      continue
    }

    const file = fileByPath.get(filePath)
    if (!file) {
      continue
    }

    seen.add(filePath)
    result.push(file)
  }

  return result
}
