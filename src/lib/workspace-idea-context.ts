const GENERATED_ARTIFACTS_DIRECTORY = 'marble-output'

export function isGeneratedArtifactWorkspacePath(relativePath: string) {
  return relativePath
    .split(/[\\/]+/)
    .filter(Boolean)
    .some((segment) => segment === GENERATED_ARTIFACTS_DIRECTORY)
}

export function filterAmbientWorkspaceFilesForIdeas<T extends { relativePath: string }>(
  workspaceFiles: T[],
) {
  return workspaceFiles.filter(
    (entry) => !isGeneratedArtifactWorkspacePath(entry.relativePath),
  )
}
