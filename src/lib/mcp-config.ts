export function parseMcpEnvLines(input: string) {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .reduce<Record<string, string>>((entries, line) => {
      const separatorIndex = line.indexOf('=')
      if (separatorIndex <= 0) {
        return entries
      }

      const key = line.slice(0, separatorIndex).trim()
      const value = line.slice(separatorIndex + 1).trim()
      if (key) {
        entries[key] = value
      }

      return entries
    }, {})
}

export function parseMcpArgsLines(input: string) {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

export function hasMcpBearerAuthorizationHeader(
  server: CodexMcpServerSummary,
) {
  if (server.transport.type !== 'streamable_http') {
    return false
  }

  return Object.entries(server.transport.http_headers ?? {}).some(
    ([name, value]) =>
      name.toLowerCase() === 'authorization' &&
      typeof value === 'string' &&
      value.toLowerCase().startsWith('bearer '),
  )
}

const SENSITIVE_MCP_URL_QUERY_PARAM_NAMES = new Set([
  'access_token',
  'api_key',
  'apikey',
  'key',
  'token',
])

export function redactMcpUrlCredentials(value: string) {
  try {
    const parsed = new URL(value)
    let changed = false

    for (const key of parsed.searchParams.keys()) {
      if (!SENSITIVE_MCP_URL_QUERY_PARAM_NAMES.has(key.toLowerCase())) {
        continue
      }

      parsed.searchParams.set(key, '[hidden]')
      changed = true
    }

    const pathSegments = parsed.pathname.split('/')
    const zapierSecretIndex = pathSegments.findIndex(
      (segment, index) =>
        segment === 's' &&
        pathSegments[index - 1] === 'mcp' &&
        pathSegments[index - 2] === 'api' &&
        Boolean(pathSegments[index + 1]),
    )
    if (zapierSecretIndex >= 0) {
      pathSegments[zapierSecretIndex + 1] = '[hidden]'
      parsed.pathname = pathSegments.join('/')
      changed = true
    }

    return changed
      ? parsed.toString().replaceAll('%5Bhidden%5D', '[hidden]')
      : value
  } catch {
    return value
  }
}
