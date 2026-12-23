import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { z } from 'zod'
import {
  ComposioIntegrationDefinitionSchema,
  ComposioIntegrationDetailSchema,
  ComposioToolkitSlugSchema,
  selectComposioAuth,
} from '../shared/composio-integration.js'
import { MANAGED_COMPOSIO_MCP_PATH } from './managed-composio-mcp-config.mjs'

const API_ORIGIN = 'https://backend.composio.dev'
const MCP_ORIGINS = new Set([API_ORIGIN, 'https://app.composio.dev'])
const REQUEST_HEADERS = [
  'accept', 'accept-language', 'content-type', 'last-event-id',
  'mcp-protocol-version', 'mcp-session-id', 'user-agent', 'x-client-request-id',
]
const RESPONSE_HEADERS = [
  'cache-control', 'content-type', 'mcp-protocol-version', 'mcp-session-id', 'retry-after',
]

const AuthConfigId = z.string().regex(/^ac_[A-Za-z0-9_-]{3,252}$/)
const Metadata = z.object({
  userId: z.string().uuid(),
  authConfigs: z.record(ComposioToolkitSlugSchema, z.object({
    id: AuthConfigId,
    scheme: z.enum(['API_KEY', 'BASIC']),
  })),
})
const Account = z.object({
  id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{2,255}$/),
  user_id: z.string(),
  toolkit: z.object({ slug: ComposioToolkitSlugSchema }),
  status: z.enum(['ACTIVE', 'INITIALIZING', 'INITIATED', 'FAILED', 'EXPIRED', 'INACTIVE', 'REVOKED']),
})
const Page = z.object({
  items: z.array(z.unknown()),
  next_cursor: z.string().min(1).max(2048).nullish(),
})

function httpsUrl(value) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Composio returned an invalid HTTPS address.')
  }
  return url
}

function integrationDefinition(toolkit) {
  return ComposioIntegrationDefinitionSchema.parse({
    toolkitSlug: toolkit.slug,
    name: toolkit.name,
    description: toolkit.meta.description,
    logoUrl: httpsUrl(toolkit.meta.logo).href,
  })
}

function connectionStatus(accounts) {
  if (accounts.some(({ status }) => status === 'ACTIVE')) return 'connected'
  if (accounts.some(({ status }) => status === 'INITIALIZING' || status === 'INITIATED')) return 'connecting'
  return accounts.length ? 'expired' : 'not_connected'
}

export function composioConnectionSummary(accounts) {
  const grouped = Map.groupBy(accounts, (account) => account.toolkit.slug)
  const connections = [...grouped.keys()].sort().map((toolkitSlug) => ({
    toolkitSlug,
    connectionStatus: connectionStatus(grouped.get(toolkitSlug)),
  }))
  const toolkitSlugs = connections.filter((item) => item.connectionStatus === 'connected')
    .map((item) => item.toolkitSlug)
  const configured = toolkitSlugs.length > 0
  return {
    configured,
    mcpPath: configured ? MANAGED_COMPOSIO_MCP_PATH : null,
    toolkitSlugs,
    connections,
  }
}

export function createComposioClient({ userDataPath, apiKey, fetchImpl = fetch }) {
  const lifetime = new AbortController()
  const { signal } = lifetime
  // Keep projects isolated, including when a user removes a key and later restores it.
  const keyId = createHash('sha256').update(apiKey).digest('hex')
  const directory = path.join(userDataPath, 'composio')
  const filename = path.join(directory, `${keyId}.json`)
  let metadataPromise
  let sessionPromise

  async function saveMetadata(metadata) {
    signal.throwIfAborted()
    await mkdir(directory, { recursive: true, mode: 0o700 })
    const temporary = `${filename}.${randomUUID()}.tmp`
    try {
      await writeFile(temporary, JSON.stringify(metadata), { mode: 0o600, flag: 'wx', signal })
      signal.throwIfAborted()
      await rename(temporary, filename)
    } finally {
      await rm(temporary, { force: true })
    }
    return metadata
  }

  async function loadMetadata() {
    try {
      return Metadata.parse(JSON.parse(await readFile(filename, 'utf8')))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      return saveMetadata({ userId: randomUUID(), authConfigs: {} })
    }
  }

  function metadata() {
    metadataPromise ??= loadMetadata()
    return metadataPromise
  }

  async function request(endpoint, method = 'GET', body) {
    const response = await fetchImpl(`${API_ORIGIN}/api/v3.1${endpoint}`, {
      method,
      headers: {
        'x-api-key': apiKey,
        accept: 'application/json',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    })
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status === 401 || response.status === 403) {
        throw new Error('Check your Composio API key and its project permissions in Settings.')
      }
      throw new Error(`Composio rejected the request (HTTP ${response.status}).`)
    }
    return response.json()
  }

  async function listIntegrations({ search, cursor }) {
    const query = new URLSearchParams({ include_deprecated: 'false', sort_by: 'usage', limit: '50' })
    if (search) query.set('search', search)
    if (cursor) query.set('cursor', cursor)
    const page = Page.parse(await request(`/toolkits?${query}`))
    if (cursor && page.next_cursor === cursor) throw new Error('Composio repeated a catalog page.')
    return {
      integrations: page.items
        .filter((item) => selectComposioAuth(item.composio_managed_auth_schemes, item.auth_schemes))
        .map(integrationDefinition),
      nextCursor: page.next_cursor ?? null,
    }
  }

  async function readIntegration(toolkitSlug) {
    const slug = ComposioToolkitSlugSchema.parse(toolkitSlug)
    const toolkit = await request(`/toolkits/${slug}`)
    if (toolkit.slug !== slug || toolkit.enabled !== true) {
      throw new Error('This integration is unavailable in Composio.')
    }
    const auth = selectComposioAuth(
      toolkit.composio_managed_auth_schemes,
      toolkit.auth_config_details.map((config) => config.mode),
    )
    if (!auth) throw new Error('This integration requires an unsupported authentication method.')
    return ComposioIntegrationDetailSchema.parse({ ...integrationDefinition(toolkit), auth })
  }

  async function accounts(toolkitSlug) {
    const { userId } = await metadata()
    const query = new URLSearchParams({ user_ids: userId, limit: '100' })
    if (toolkitSlug !== undefined) query.set('toolkit_slugs', ComposioToolkitSlugSchema.parse(toolkitSlug))
    const cursors = new Set()
    const result = []
    while (true) {
      const page = Page.parse(await request(`/connected_accounts?${query}`))
      for (const item of page.items) {
        const account = Account.parse(item)
        if (account.user_id !== userId || (toolkitSlug && account.toolkit.slug !== toolkitSlug)) {
          throw new Error('Composio returned an account outside the requested user or toolkit.')
        }
        result.push(account)
      }
      if (!page.next_cursor) return result
      if (cursors.has(page.next_cursor)) throw new Error('Composio repeated a connected account page.')
      cursors.add(page.next_cursor)
      query.set('cursor', page.next_cursor)
    }
  }

  // Composio retains connected accounts by user ID across sessions. Session URLs
  // and Connect Links are short-lived and never written to the profile.
  async function configureSession(sessionId) {
    const { userId, authConfigs } = await metadata()
    const endpoint = '/tool_router/session'
    const payload = await request(sessionId ? `${endpoint}/${sessionId}` : endpoint, sessionId ? 'PATCH' : 'POST', {
      ...(sessionId ? { connected_accounts: null } : { user_id: userId }),
      toolkits: { disable: [] },
      auth_configs: Object.fromEntries(Object.entries(authConfigs).map(([slug, config]) => [slug, config.id])),
      manage_connections: { enable: false },
      workbench: { enable: true, enable_proxy_execution: true },
    })
    if (!/^trs_[A-Za-z0-9_-]{3,252}$/.test(payload.session_id) ||
        (sessionId && sessionId !== payload.session_id) ||
        payload.config?.user_id !== userId ||
        payload.config.manage_connections?.enabled !== false) {
      throw new Error('Composio returned an invalid integration session.')
    }
    const url = httpsUrl(payload.mcp?.url)
    if (!MCP_ORIGINS.has(url.origin)) throw new Error('Composio returned an unsupported MCP server.')
    return { id: payload.session_id, url }
  }

  function startSessionUpdate(sessionId) {
    sessionPromise = configureSession(sessionId).catch((error) => {
      sessionPromise = undefined
      throw error
    })
    return sessionPromise
  }

  function session() {
    return sessionPromise ?? startSessionUpdate()
  }

  async function setToolkitAuth({ toolkitSlug, name, auth }) {
    const saved = await metadata()
    const configs = Object.assign(Object.create(null), saved.authConfigs)
    const existing = configs[toolkitSlug]
    if (auth.type === 'managed') {
      if (!existing) return
      delete configs[toolkitSlug]
    } else {
      if (existing?.scheme === auth.scheme) return
      const result = await request('/auth_configs', 'POST', {
        toolkit: { slug: toolkitSlug },
        auth_config: { type: 'use_custom_auth', name, authScheme: auth.scheme, credentials: {} },
      })
      const config = result.auth_config
      if (result.toolkit?.slug !== toolkitSlug || config?.is_composio_managed !== false ||
          config.auth_scheme !== auth.scheme) {
        throw new Error('Composio returned an unexpected authentication configuration.')
      }
      configs[toolkitSlug] = { id: AuthConfigId.parse(config.id), scheme: auth.scheme }
    }
    const updated = await saveMetadata({ ...saved, authConfigs: configs })
    metadataPromise = Promise.resolve(updated)
    if (sessionPromise) {
      const current = await sessionPromise
      await startSessionUpdate(current.id)
    }
  }

  async function connect(toolkitSlug) {
    const integration = await readIntegration(toolkitSlug)
    await setToolkitAuth(integration)
    const { id } = await session()
    // No callback URL. The desktop polls this user's connected accounts.
    const link = await request(`/tool_router/session/${id}/link`, 'POST', { toolkit: toolkitSlug })
    return httpsUrl(link.redirect_url).href
  }

  async function sync() {
    return composioConnectionSummary(await accounts())
  }

  async function disconnect(toolkitSlug) {
    const matching = await accounts(ComposioToolkitSlugSchema.parse(toolkitSlug))
    for (const account of matching) {
      const result = await request(`/connected_accounts/${account.id}?revoke_on_delete=true`, 'DELETE')
      if (result.success !== true) throw new Error('Composio could not disconnect the selected account.')
    }
    const result = await sync()
    if (result.toolkitSlugs.includes(toolkitSlug)) throw new Error('The integration is still connected.')
    return result
  }

  async function handleMcp(req, res) {
    const cancel = new AbortController()
    res.once('close', () => cancel.abort())
    const { url } = await session()
    const headers = new Headers({ 'x-api-key': apiKey })
    for (const name of REQUEST_HEADERS) {
      if (req.headers[name]) headers.set(name, req.headers[name])
    }
    const response = await fetchImpl(url, {
      method: req.method,
      headers,
      body: req.method === 'POST' ? req : undefined,
      duplex: 'half',
      redirect: 'error',
      signal: AbortSignal.any([signal, cancel.signal]),
    })
    for (const name of RESPONSE_HEADERS) {
      const value = response.headers.get(name)
      if (value) res.setHeader(name, value)
    }
    res.writeHead(response.status)
    if (response.body) await pipeline(response.body, res)
    else res.end()
  }

  return {
    listIntegrations,
    readIntegration,
    async readConnectionState(toolkitSlug) {
      const matching = await accounts(ComposioToolkitSlugSchema.parse(toolkitSlug))
      return { toolkitSlug, connectionStatus: connectionStatus(matching) }
    },
    connect,
    disconnect,
    sync,
    handleMcp,
    close: () => lifetime.abort(),
  }
}
