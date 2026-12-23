import { createHash } from 'node:crypto'

function sha1Short(value, length = 12) {
  return createHash('sha1').update(value).digest('hex').slice(0, length)
}

function requiredString(value, label) {
  const normalized = typeof value === 'string' ? value.trim() : ''
  if (!normalized) {
    throw new Error(`${label} is required.`)
  }
  return normalized
}

function optionalString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function buildCodexSessionNamespace(input) {
  return sha1Short(
    JSON.stringify({
      codexHome: requiredString(input?.codexHome, 'Codex home'),
      codexProfile: optionalString(input?.codexProfile),
      codexTransport: requiredString(input?.codexTransport, 'Codex transport'),
    }),
  )
}

export function buildLegacyProviderScopedCodexSessionNamespace(input) {
  const aiConnection = input?.aiConnection && typeof input.aiConnection === 'object'
    ? input.aiConnection
    : {}

  return sha1Short(
    JSON.stringify({
      codexHome: requiredString(input?.codexHome, 'Codex home'),
      codexProfile: optionalString(input?.codexProfile),
      codexTransport: requiredString(input?.codexTransport, 'Codex transport'),
      providerId: optionalString(aiConnection.providerId),
      authMethod: optionalString(aiConnection.authMethod),
      proxyModel: optionalString(aiConnection.proxyModel),
      proxyBaseUrl: optionalString(aiConnection.proxyBaseUrl),
    }),
  )
}

export function buildCodexSessionWorkspacePrefix(workspaceRoot) {
  return `${sha1Short(requiredString(workspaceRoot, 'Workspace root'), 40)}-`
}

export function buildCodexSessionFilePrefix(input) {
  return `${buildCodexSessionWorkspacePrefix(input?.workspaceRoot)}${requiredString(
    input?.namespace,
    'Session namespace',
  )}`
}

export function buildCodexSessionFileName(input) {
  const baseName = buildCodexSessionFilePrefix(input)
  const sessionKey = optionalString(input?.sessionKey)
  const scopedSuffix = sessionKey ? `-${sha1Short(sessionKey)}` : ''

  return `${baseName}${scopedSuffix}.json`
}
