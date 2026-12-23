import { readPublicMcpResource } from './custom-mcp-web.mjs'
import { requireValidMcpServerName } from './custom-mcp-config.mjs'
import { getBrandDomainFromUrl } from './custom-mcp-display.mjs'
import {
  AUTOMATIC_CUSTOM_MCP_RESPONSE_SCHEMA,
  AUTOMATIC_CUSTOM_MCP_SYSTEM_PROMPT,
  buildAutomaticCustomMcpUserPrompt,
} from './prompts/automatic-custom-mcp-prompts.mjs'

const AUTOMATIC_CUSTOM_MCP_MAX_OUTPUT_TOKENS = 32_768
const DOCUMENTATION_TYPES = ['text/html', 'application/xhtml+xml', 'text/plain', 'text/markdown']

function readText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function requireHttpUrl(value, label) {
  const normalized = readText(value)
  let parsed
  try {
    parsed = new URL(normalized)
  } catch {
    throw new Error(`${label} must be a complete HTTP or HTTPS URL.`)
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${label} must be a complete HTTP or HTTPS URL.`)
  }

  return parsed.toString()
}

function readOptionalHttpUrl(value) {
  const normalized = readText(value)
  if (!normalized) {
    return null
  }

  try {
    const parsed = new URL(normalized)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Credential help URL must use HTTP or HTTPS.')
    }
    return parsed.toString()
  } catch {
    throw new Error('Credential help URL must be a complete HTTP or HTTPS URL.')
  }
}

function getCredentialLabel(name, label) {
  const normalizedLabel = readText(label)
  if (!normalizedLabel) {
    throw new Error(`Marble did not return a label for credential "${name}".`)
  }
  return normalizedLabel
}

function normalizeCredentials(value) {
  if (!Array.isArray(value)) {
    throw new Error('Marble returned invalid MCP credentials.')
  }

  const credentials = []
  const seenNames = new Set()

  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object') {
      throw new Error('Marble returned an invalid MCP credential.')
    }

    const kind = candidate.kind
    if (kind !== 'env' && kind !== 'bearer_token' && kind !== 'http_header') {
      throw new Error('Marble returned an unsupported credential type.')
    }
    const name = readText(candidate.name)
    if (!name) {
      throw new Error('Marble returned a credential without a name.')
    }
    if (seenNames.has(name)) {
      throw new Error(`Marble returned credential "${name}" more than once.`)
    }
    const requirement = candidate.requirement
    if (requirement !== 'required' && requirement !== 'optional') {
      throw new Error(`Marble did not classify credential "${name}".`)
    }
    const description = readText(candidate.description)
    if (!description) {
      throw new Error(`Marble did not explain credential "${name}".`)
    }

    seenNames.add(name)
    credentials.push({
      kind,
      name,
      label: getCredentialLabel(name, candidate.label),
      requirement,
      description,
      helpUrl: readOptionalHttpUrl(candidate.helpUrl),
    })
  }

  return credentials
}

function normalizeEnvironment(value) {
  if (!Array.isArray(value)) {
    throw new Error('Marble returned invalid local MCP environment values.')
  }

  const environment = {}
  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object') {
      throw new Error('Marble returned an invalid local MCP environment value.')
    }
    const name = readText(candidate.name)
    if (!name || typeof candidate.value !== 'string') {
      throw new Error('Marble returned an invalid local MCP environment value.')
    }
    if (Object.prototype.hasOwnProperty.call(environment, name)) {
      throw new Error(`Marble returned environment variable "${name}" more than once.`)
    }
    environment[name] = candidate.value
  }
  return environment
}

function buildUnavailableResult(sourceUrl, message) {
  const normalizedMessage = readText(message)
  if (!normalizedMessage) {
    throw new Error('Marble did not explain the MCP setup result.')
  }

  return {
    status: 'insufficient',
    sourceUrl,
    message: normalizedMessage,
  }
}

function requireOptionText(value, label) {
  const normalized = readText(value)
  if (!normalized) {
    throw new Error(`Marble did not return ${label} for an MCP setup option.`)
  }
  return normalized
}

function requireEmptyRemoteCommand(option) {
  if (
    readText(option.command) ||
    !Array.isArray(option.args) ||
    option.args.length > 0 ||
    !Array.isArray(option.environment) ||
    option.environment.length > 0
  ) {
    throw new Error('Marble mixed remote and local MCP setup fields.')
  }
}

function normalizeRemoteAuthentication(option, credentials) {
  const reportedAuthMode = option.authMode
  const accessLevel = option.accessLevel
  const headerName = readText(option.headerName)

  if (!['none', 'oauth', 'user_supplied'].includes(reportedAuthMode)) {
    throw new Error('Marble returned an invalid remote authentication method.')
  }

  if (!['tool_calls', 'discovery_only', 'unknown'].includes(accessLevel)) {
    throw new Error('Marble did not identify what a remote MCP option can access.')
  }

  let authentication
  if (reportedAuthMode === 'oauth') {
    if (headerName) {
      throw new Error('Marble returned an unexpected OAuth header name.')
    }
    authentication = {
      authMode: 'oauth',
      headerName: null,
      credentials: [],
      supported: true,
      unsupportedReason: null,
    }
  } else if (reportedAuthMode === 'none') {
    if (headerName || credentials.length > 0) {
      throw new Error('Marble returned unexpected authentication fields.')
    }
    authentication = {
      authMode: 'none',
      headerName: null,
      credentials: [],
      supported: true,
      unsupportedReason: null,
    }
  } else if (credentials.length !== 1) {
    throw new Error('Marble did not identify exactly one remote credential.')
  } else if (credentials[0].kind === 'bearer_token') {
    const validBearerCredential =
      credentials[0].requirement === 'required'
    const usesAuthorizationHeader = headerName.toLowerCase() === 'authorization'
    authentication = {
      authMode: 'bearer_token',
      headerName: headerName || null,
      credentials,
      supported: validBearerCredential && usesAuthorizationHeader,
      unsupportedReason:
        validBearerCredential && usesAuthorizationHeader
          ? null
          : 'Marble only supports bearer tokens documented for the Authorization header.',
    }
  } else if (credentials[0].kind === 'http_header') {
    if (!headerName) {
      throw new Error('Marble did not identify the documented custom header name.')
    }
    const validHeaderCredential =
      credentials[0].name.toLowerCase() === headerName.toLowerCase() &&
      credentials[0].requirement === 'required'
    if (!validHeaderCredential) {
      throw new Error('Marble returned an invalid custom-header credential.')
    }
    authentication = {
      authMode: 'custom_header',
      headerName,
      credentials,
      supported: false,
      unsupportedReason: `Marble does not currently install the ${headerName} custom header.`,
    }
  } else {
    throw new Error('Marble returned an unsupported remote credential type.')
  }

  if (accessLevel === 'discovery_only') {
    return {
      ...authentication,
      accessLevel,
      supported: false,
      unsupportedReason: 'This option can list tools, but it cannot run them.',
    }
  }

  if (accessLevel !== 'tool_calls') {
    return {
      ...authentication,
      accessLevel,
      supported: false,
      unsupportedReason:
        'The documentation does not confirm that this option can run tools.',
    }
  }

  return {
    ...authentication,
    accessLevel,
  }
}

function normalizeConnectionOption(option, index) {
  if (!option || typeof option !== 'object') {
    throw new Error('Marble returned an invalid MCP setup option.')
  }

  const id = `option-${index + 1}`
  const label = requireOptionText(option.label, 'a label')
  const description = requireOptionText(option.description, 'a description')
  const credentials = normalizeCredentials(option.credentials)

  if (option.transport === 'streamable_http' || option.transport === 'sse') {
    requireEmptyRemoteCommand(option)
    const url = requireHttpUrl(option.url, 'MCP URL')
    const authentication = normalizeRemoteAuthentication(option, credentials)
    const supported =
      option.transport === 'streamable_http' && authentication.supported

    return {
      id,
      label,
      description,
      supported,
      unsupportedReason:
        option.transport === 'sse'
          ? 'Marble does not currently install legacy SSE MCP connections.'
          : authentication.unsupportedReason,
      credentials: authentication.credentials,
      config: {
        transport: option.transport,
        url,
        authMode: authentication.authMode,
        accessLevel: authentication.accessLevel,
        headerName: authentication.headerName,
      },
    }
  }

  if (option.transport === 'stdio') {
    if (
      option.authMode !== 'none' ||
      option.accessLevel !== 'tool_calls' ||
      readText(option.headerName) ||
      readText(option.url)
    ) {
      throw new Error('Marble returned unexpected remote fields for a local MCP.')
    }
    const command = readText(option.command)
    if (!command) {
      throw new Error('Marble could not identify the local MCP command.')
    }
    if (!Array.isArray(option.args) || option.args.some((arg) => typeof arg !== 'string')) {
      throw new Error('Marble returned invalid local MCP arguments.')
    }
    const env = normalizeEnvironment(option.environment)
    if (credentials.some((credential) => credential.kind !== 'env')) {
      throw new Error('Marble returned an unsupported credential for this local MCP.')
    }
    if (
      credentials.some((credential) =>
        Object.prototype.hasOwnProperty.call(env, credential.name),
      )
    ) {
      throw new Error('Marble returned the same environment variable as fixed and user-supplied.')
    }

    return {
      id,
      label,
      description,
      supported: true,
      unsupportedReason: null,
      credentials,
      config: {
        transport: 'stdio',
        command,
        args: option.args,
        env,
      },
    }
  }

  if (option.transport === 'unknown') {
    const command = readText(option.command)
    const args = Array.isArray(option.args)
      ? option.args.filter((arg) => typeof arg === 'string')
      : []
    const address = readText(option.url) || [command, ...args].filter(Boolean).join(' ')
    return {
      id,
      label,
      description,
      supported: false,
      unsupportedReason:
        'The documentation does not identify a transport Marble can install.',
      credentials,
      config: {
        transport: 'unknown',
        address: address || null,
      },
    }
  }

  throw new Error('Marble returned an invalid MCP transport.')
}

function getOptionPreference(option) {
  if (!option.supported) {
    return Number.POSITIVE_INFINITY
  }
  if (option.config.transport === 'streamable_http') {
    if (option.config.authMode === 'none') {
      return 0
    }
    if (option.config.authMode === 'oauth') {
      return 1
    }
    if (option.config.authMode === 'bearer_token') {
      return 2
    }
  }
  if (option.config.transport === 'stdio') {
    return 3
  }
  return Number.POSITIVE_INFINITY
}

export function parseAutomaticCustomMcpResponse(rawValue, sourceUrl) {
  const normalizedSourceUrl = requireHttpUrl(sourceUrl, 'Documentation URL')
  const value = rawValue && typeof rawValue === 'object' ? rawValue : null
  const status = value?.status

  if (status === 'insufficient') {
    return buildUnavailableResult(normalizedSourceUrl, value.message)
  }

  if (status !== 'found') {
    throw new Error('Marble could not understand the MCP setup analysis.')
  }

  const name = readText(value.serverName)
  requireValidMcpServerName(name)

  const displayName = readText(value.displayName)
  const description = readText(value.description)
  const message = readText(value.message)
  const brandDomain = getBrandDomainFromUrl(value.brandDomain)
  if (!displayName || !description || !message) {
    throw new Error('Marble returned an incomplete MCP setup description.')
  }
  if (!Array.isArray(value.options) || value.options.length === 0) {
    throw new Error('Marble did not return any documented MCP setup options.')
  }
  const options = value.options.map(normalizeConnectionOption)
  const recommendedOption = options.reduce((current, option) =>
    getOptionPreference(option) < getOptionPreference(current) ? option : current,
  )

  const result = {
    status: 'ready',
    sourceUrl: normalizedSourceUrl,
    message,
    displayName,
    description,
    name,
    options,
    recommendedOptionId: recommendedOption.supported ? recommendedOption.id : null,
  }
  if (brandDomain) {
    result.brandDomain = brandDomain
  }
  return result
}

export async function fetchMcpDocumentationHtml(sourceUrl, { request } = {}) {
  const url = requireHttpUrl(sourceUrl, 'Documentation URL')
  try {
    const { bytes, contentType, finalUrl } = await readPublicMcpResource(url, {
      request,
      signal: AbortSignal.timeout(30_000),
      maxBytes: 2 * 1024 * 1024,
      accept: DOCUMENTATION_TYPES.join(', '),
    })
    if (!DOCUMENTATION_TYPES.includes(contentType)) {
      throw new Error('Use a documentation link to an HTML or text page.')
    }
    const html = bytes.toString('utf8')
    if (!html.trim()) {
      throw new Error('That page did not return any readable documentation.')
    }
    return { sourceUrl: finalUrl, html }
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('Reading that page timed out. Try another documentation link.')
    }
    throw error
  }
}

export async function analyzeAutomaticCustomMcp(
  input,
  { request, requestSuggestionImplementation, logLlmEventImplementation } = {},
) {
  const { sourceUrl, html } = await fetchMcpDocumentationHtml(input?.url, { request })
  let requestSuggestion = requestSuggestionImplementation
  let logLlmEvent = logLlmEventImplementation
  if (!requestSuggestion || !logLlmEvent) {
    const workflowLlm = await import('./workflow-llm-logging.mjs')
    requestSuggestion ??= workflowLlm.requestLoggedSuggestion
    logLlmEvent ??= workflowLlm.logWorkflowLlmEvent
  }

  const { requestId, assistantText } = await requestSuggestion({
    scope: 'custom-mcp.automatic-analysis',
    system: AUTOMATIC_CUSTOM_MCP_SYSTEM_PROMPT,
    user: buildAutomaticCustomMcpUserPrompt({ sourceUrl, html }),
    maxTokens: AUTOMATIC_CUSTOM_MCP_MAX_OUTPUT_TOKENS,
    responseSchema: AUTOMATIC_CUSTOM_MCP_RESPONSE_SCHEMA,
    metadata: { htmlChars: html.length },
  })

  let parsedJson
  try {
    parsedJson = JSON.parse(assistantText)
  } catch {
    throw new Error('Marble could not understand the MCP setup analysis.')
  }

  const result = parseAutomaticCustomMcpResponse(parsedJson, sourceUrl)
  logLlmEvent('llm.parsed', {
    requestId,
    scope: 'custom-mcp.automatic-analysis',
    status: result.status,
    optionCount: result.options?.length ?? 0,
  })
  return result
}
