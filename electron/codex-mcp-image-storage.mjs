import { createHash } from 'node:crypto'
import path from 'node:path'

export const MARBLEOS_TALK_ATTACHMENTS_ROOT_ENV_VAR =
  'MARBLEOS_TALK_ATTACHMENTS_ROOT'
export const MARBLEOS_MCP_RESULT_IMAGES_ROOT_ENV_VAR =
  'MARBLEOS_MCP_RESULT_IMAGES_ROOT'

export function getCodexWorkspaceHash(workspaceRoot) {
  return createHash('sha256')
    .update(path.resolve(workspaceRoot))
    .digest('hex')
    .slice(0, 24)
}

export function getWorkspaceScopedImageDirectory(rootDirectory, workspaceRoot) {
  const normalizedRoot =
    typeof rootDirectory === 'string' ? rootDirectory.trim() : ''
  if (!normalizedRoot) {
    return null
  }

  return path.join(
    path.resolve(normalizedRoot),
    getCodexWorkspaceHash(workspaceRoot),
  )
}
