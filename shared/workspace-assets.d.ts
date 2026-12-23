export const WORKSPACE_ASSET_PROTOCOL: 'marble-workspace'
export const WORKSPACE_ASSET_HOST: 'workspace'

export function buildWorkspaceAssetBaseHref(currentFilePath: string): string

export function decodeWorkspaceAssetUrl(rawUrl: string): string | null
