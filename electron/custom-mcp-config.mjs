const MCP_SERVER_NAME_PATTERN = /^[A-Za-z0-9_-]+$/

export function requireValidMcpServerName(name) {
  if (!MCP_SERVER_NAME_PATTERN.test(name)) {
    throw new Error(
      `Invalid MCP server name "${name}". Use letters, numbers, "-", or "_".`,
    )
  }
}

function getPositiveInteger(value) {
  return typeof value === 'number' ? Math.max(1, Math.floor(value)) : null
}

export function buildCustomMcpServerConfig(input) {
  const config = {}

  if (input.transport === 'streamable_http') {
    config.url = input.url
    if (input.bearerToken) {
      config.http_headers = {
        Authorization: `Bearer ${input.bearerToken}`,
      }
    } else if (input.bearerTokenEnvVar) {
      config.bearer_token_env_var = input.bearerTokenEnvVar
    }
  } else if (input.transport === 'stdio') {
    config.command = input.command

    const args = Array.isArray(input.args)
      ? input.args.filter((value) => typeof value === 'string')
      : []
    if (args.length > 0) {
      config.args = args
    }

    const env =
      input.env && typeof input.env === 'object' && !Array.isArray(input.env)
        ? Object.fromEntries(
            Object.entries(input.env).filter(
              ([key, value]) =>
                typeof key === 'string' && typeof value === 'string',
            ),
          )
        : {}
    if (Object.keys(env).length > 0) {
      config.env = env
    }
  } else {
    throw new Error(`Unsupported MCP transport "${input.transport}".`)
  }

  const startupTimeoutSec = getPositiveInteger(input.startupTimeoutSec)
  if (startupTimeoutSec !== null) {
    config.startup_timeout_sec = startupTimeoutSec
  }

  const toolTimeoutSec = getPositiveInteger(input.toolTimeoutSec)
  if (toolTimeoutSec !== null) {
    config.tool_timeout_sec = toolTimeoutSec
  }

  return config
}

export function buildCustomMcpServerConfigEdit(input) {
  requireValidMcpServerName(input.name)
  return {
    keyPath: `mcp_servers.${input.name}`,
    value: buildCustomMcpServerConfig(input),
    mergeStrategy: 'replace',
  }
}

export function buildUpsertCustomMcpServerConfigEdits(input, originalName) {
  const edits = [buildCustomMcpServerConfigEdit(input)]
  if (originalName && originalName !== input.name) {
    edits.push(buildRemoveMcpServerConfigEdit(originalName))
  }
  return edits
}

export function buildRemoveMcpServerConfigEdit(name) {
  requireValidMcpServerName(name)
  return {
    keyPath: `mcp_servers.${name}`,
    value: null,
    mergeStrategy: 'replace',
  }
}

export function buildCustomMcpServerSummary(input) {
  const config = buildCustomMcpServerConfig(input)
  const startupTimeoutSec = getPositiveInteger(input.startupTimeoutSec)
  const toolTimeoutSec = getPositiveInteger(input.toolTimeoutSec)

  return {
    name: input.name,
    enabled: true,
    disabled_reason: null,
    transport:
      input.transport === 'streamable_http'
        ? {
            type: 'streamable_http',
            url: config.url,
            bearer_token_env_var: config.bearer_token_env_var ?? null,
            http_headers: config.http_headers ?? null,
            env_http_headers: null,
          }
        : {
            type: 'stdio',
            command: config.command,
            args: config.args ?? null,
            env: config.env ?? null,
            env_vars: null,
            cwd: null,
          },
    startup_timeout_sec: startupTimeoutSec,
    tool_timeout_sec: toolTimeoutSec,
    auth_status: null,
    enabled_tools: null,
    disabled_tools: null,
  }
}
