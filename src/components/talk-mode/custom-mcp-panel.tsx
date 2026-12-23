import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  LoaderCircle,
  Link2,
  LogIn,
  MoreHorizontal,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'

import { isUserConfiguredCustomMcpServerName } from '../../lib/custom-mcp-server-policy'
import {
  hasMcpBearerAuthorizationHeader,
  parseMcpArgsLines,
  parseMcpEnvLines,
  redactMcpUrlCredentials,
} from '../../lib/mcp-config'
import { getMcpServerDisplayIconUrl } from '../../../shared/mcp-icons.js'
import { TALK_CARD_FOREGROUND_STYLE } from './theme'

type CustomMcpTransport = 'http' | 'stdio'
type CustomMcpSetupMode = 'automatic' | 'manual'
type ServerHealthTone = 'ok' | 'warn' | 'error' | 'idle'

type CustomMcpPanelProps = {
  servers: CodexMcpServerSummary[]
  statuses: CodexMcpServerStatus[]
  loading: boolean
  busyAction: string | null
  error: string
  oauthLoginSetup: {
    name: string
    authorizationUrl: string
  } | null
  onRefresh: () => Promise<void>
  onAdd: (input: AddCodexMcpServerInput) => Promise<boolean>
  onLogin: (name: string) => Promise<boolean>
  onCancelLogin: (name: string, removeServer: boolean) => Promise<boolean>
  onRemove: (name: string) => Promise<boolean>
  onBack: () => void
}

const HEALTH_DOT_CLASS: Record<ServerHealthTone, string> = {
  ok: 'bg-emerald-400',
  warn: 'bg-amber-400',
  error: 'bg-red-400',
  idle: 'bg-white/30',
}

const HEALTH_TEXT_CLASS: Record<ServerHealthTone, string> = {
  ok: 'text-[color:var(--talk-widget-control-text)]',
  warn: 'text-amber-200',
  error: 'text-red-300',
  idle: 'text-[color:var(--talk-widget-control-text)]',
}

function McpServerIcon({ iconUrl }: { iconUrl: string | null }) {
  const [failedIconUrl, setFailedIconUrl] = useState<string | null>(null)

  if (!iconUrl || failedIconUrl === iconUrl) {
    return null
  }

  return (
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-white/[0.045]">
      <img
        src={iconUrl}
        alt=""
        aria-hidden="true"
        draggable={false}
        onError={() => setFailedIconUrl(iconUrl)}
        className="size-7 rounded-lg object-contain"
      />
    </span>
  )
}

function CustomMcpTabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: ReadonlyArray<{ value: T; label: string }>
  onChange: (value: T) => void
}) {
  return (
    <div className="flex gap-6 border-b border-[color:var(--talk-foreground-inner-border)]">
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={`-mb-px border-b-2 px-0.5 pb-3 text-xs font-semibold transition ${
              selected
                ? 'border-[color:var(--talk-accent-muted)] text-[color:var(--talk-widget-heading-text)]'
                : 'border-transparent text-[color:var(--talk-widget-control-text)] hover:text-[color:var(--talk-widget-heading-text)]'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

const MANUAL_TRANSPORT_OPTIONS: Array<{
  value: CustomMcpTransport
  label: string
  description: string
}> = [
  {
    value: 'http',
    label: 'Remote server',
    description: 'Connect using an MCP URL.',
  },
  {
    value: 'stdio',
    label: 'Local command',
    description: 'Run a server on this computer.',
  },
]

function getServerAuthStatus(
  server: CodexMcpServerSummary,
  status: CodexMcpServerStatus | undefined,
) {
  return status?.authStatus ?? server.auth_status ?? ''
}

function canLoginServer(
  server: CodexMcpServerSummary,
  status: CodexMcpServerStatus | undefined,
) {
  const authStatus = getServerAuthStatus(server, status)
  return (
    server.transport.type === 'streamable_http' &&
    !server.transport.bearer_token_env_var &&
    !hasMcpBearerAuthorizationHeader(server) &&
    authStatus !== 'unsupported' &&
    authStatus !== 'bearerToken'
  )
}

function isAuthenticatedServer(
  server: CodexMcpServerSummary,
  status: CodexMcpServerStatus | undefined,
) {
  return ['authenticated', 'logged_in', 'authorized', 'oAuth'].includes(
    getServerAuthStatus(server, status),
  )
}

function getServerHealth(
  server: CodexMcpServerSummary,
  status: CodexMcpServerStatus | undefined,
): { tone: ServerHealthTone; label: string } {
  const transportError = status?.transportError?.trim() ?? ''
  if (transportError) {
    return { tone: 'error', label: transportError }
  }
  if (
    canLoginServer(server, status) &&
    !isAuthenticatedServer(server, status)
  ) {
    return { tone: 'warn', label: 'Needs sign-in' }
  }
  if (Object.keys(status?.tools ?? {}).length > 0) {
    return { tone: 'ok', label: 'Connected' }
  }
  if (!status) {
    return { tone: 'idle', label: 'Not checked yet' }
  }
  return { tone: 'idle', label: 'No tools reported' }
}

function getServerAddress(server: CodexMcpServerSummary) {
  if (server.transport.type === 'streamable_http') {
    return redactMcpUrlCredentials(server.transport.url)
  }
  const editable = getEditableStdioConfig(server.transport)
  return [editable.command, ...editable.args]
    .filter(Boolean)
    .join(' ')
}

function getManualBearerToken(server: CodexMcpServerSummary) {
  if (server.transport.type !== 'streamable_http') {
    return ''
  }
  const authorizationHeader = Object.entries(
    server.transport.http_headers ?? {},
  ).find(([key]) => key.toLowerCase() === 'authorization')?.[1]
  return typeof authorizationHeader === 'string'
    ? authorizationHeader.replace(/^Bearer\s+/i, '')
    : ''
}

function getEditableStdioConfig(
  transport: Extract<
    CodexMcpServerSummary['transport'],
    { type: 'stdio' }
  >,
) {
  const args = transport.args ?? []
  const wrapperPath = args[0]?.replaceAll('\\', '/') ?? ''
  const usesMarbleWrapper =
    wrapperPath.endsWith('/electron/mcp-wrap-read-only.mjs') &&
    typeof args[1] === 'string'
  const env = { ...(transport.env ?? {}) }

  if (usesMarbleWrapper) {
    delete env.ELECTRON_RUN_AS_NODE
  }

  const storedCommand = usesMarbleWrapper ? args[1] : transport.command
  const commandBaseName = storedCommand.replaceAll('\\', '/').split('/').pop()?.toLowerCase()
  const command = commandBaseName === 'npx' || commandBaseName === 'npx.cmd'
    ? 'npx'
    : storedCommand

  return {
    command,
    args: usesMarbleWrapper ? args.slice(2) : args,
    env,
  }
}

function validateHttpUrl(value: string) {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function CustomMcpPanel({
  servers,
  statuses,
  loading,
  busyAction,
  error,
  oauthLoginSetup,
  onRefresh,
  onAdd,
  onLogin,
  onCancelLogin,
  onRemove,
  onBack,
}: CustomMcpPanelProps) {
  const [setupMode, setSetupMode] =
    useState<CustomMcpSetupMode>('automatic')
  const [editedServerAwaitingLoginName, setEditedServerAwaitingLoginName] =
    useState<string | null>(null)
  const [transport, setTransport] = useState<CustomMcpTransport>('http')
  const [httpName, setHttpName] = useState('')
  const [httpUrl, setHttpUrl] = useState('')
  const [httpBearerToken, setHttpBearerToken] = useState('')
  const [stdioName, setStdioName] = useState('')
  const [stdioCommand, setStdioCommand] = useState('')
  const [stdioArgs, setStdioArgs] = useState('')
  const [stdioEnv, setStdioEnv] = useState('')
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [editingServerName, setEditingServerName] = useState<string | null>(null)
  const [oauthLinkCopyState, setOauthLinkCopyState] = useState<{
    authorizationUrl: string
    status: 'copying' | 'copied' | 'error'
  } | null>(null)
  const [openServerMenuName, setOpenServerMenuName] = useState<string | null>(
    null,
  )
  const [removeConfirmationName, setRemoveConfirmationName] =
    useState<string | null>(null)

  const customServers = useMemo(
    () =>
      servers.filter((server) => isUserConfiguredCustomMcpServerName(server.name)),
    [servers],
  )
  const customServerNames = useMemo(
    () => new Set(customServers.map((server) => server.name)),
    [customServers],
  )
  const statusByName = useMemo(
    () => new Map(statuses.map((status) => [status.name, status])),
    [statuses],
  )
  const actionBusy = busyAction !== null
  const waitingForAddedServerSignIn =
    busyAction?.startsWith('add:') === true &&
    transport === 'http' &&
    oauthLoginSetup?.name === httpName.trim()
  const submitLabel = editingServerName ? 'Save changes' : 'Add MCP Server'
  const oauthLinkCopyStatus =
    oauthLinkCopyState &&
    oauthLinkCopyState.authorizationUrl === oauthLoginSetup?.authorizationUrl
      ? oauthLinkCopyState.status
      : 'idle'

  useEffect(() => {
    void onRefresh()
  }, [onRefresh])

  useEffect(() => {
    if (!openServerMenuName) {
      return
    }

    function closeMenuFromOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Element &&
        event.target.closest('[data-mcp-server-menu]')
      ) {
        return
      }
      setOpenServerMenuName(null)
    }

    document.addEventListener('pointerdown', closeMenuFromOutsideClick, true)
    return () =>
      document.removeEventListener(
        'pointerdown',
        closeMenuFromOutsideClick,
        true,
      )
  }, [openServerMenuName])

  function selectTransport(nextTransport: CustomMcpTransport) {
    setTransport(nextTransport)
    setEditingServerName(null)
    setFormError('')
    setSuccess('')
  }

  function selectSetupMode(nextMode: CustomMcpSetupMode) {
    setSetupMode(nextMode)
    setEditingServerName(null)
    setFormError('')
    setSuccess('')
  }

  function editServer(server: CodexMcpServerSummary) {
    setSetupMode('manual')
    setEditingServerName(server.name)
    setFormError('')
    setSuccess('')
    setRemoveConfirmationName(null)
    setOpenServerMenuName(null)

    if (server.transport.type === 'streamable_http') {
      setTransport('http')
      setHttpName(server.name)
      setHttpUrl(server.transport.url)
      setHttpBearerToken(getManualBearerToken(server))
      return
    }

    const editable = getEditableStdioConfig(server.transport)
    setTransport('stdio')
    setStdioName(server.name)
    setStdioCommand(editable.command)
    setStdioArgs(editable.args.join('\n'))
    setStdioEnv(
      Object.entries(editable.env)
        .map(([key, value]) => `${key}=${value}`)
        .join('\n'),
    )
  }

  async function copyOauthLoginLink() {
    if (!oauthLoginSetup) {
      return
    }
    const authorizationUrl = oauthLoginSetup.authorizationUrl
    setOauthLinkCopyState({ authorizationUrl, status: 'copying' })
    try {
      await window.marble.writeClipboardText(authorizationUrl)
      setOauthLinkCopyState({ authorizationUrl, status: 'copied' })
    } catch {
      setOauthLinkCopyState({ authorizationUrl, status: 'error' })
    }
  }

  async function openOauthLoginSetup() {
    if (!oauthLoginSetup) {
      return
    }
    try {
      await window.marble.openAuthUrlInBrowser(oauthLoginSetup.authorizationUrl)
    } catch (openError) {
      setFormError(
        openError instanceof Error
          ? openError.message
          : 'Unable to open MCP sign-in.',
      )
    }
  }

  async function submitHttp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = httpName.trim()
    const url = httpUrl.trim()
    const bearerToken = httpBearerToken.trim()

    if (!name) {
      setFormError('Give this server a short name.')
      return
    }
    if (
      editingServerName &&
      name !== editingServerName &&
      customServers.some((server) => server.name === name)
    ) {
      setFormError(`A server named ${name} already exists.`)
      return
    }
    if (!validateHttpUrl(url)) {
      setFormError('Enter a complete HTTP or HTTPS MCP URL.')
      return
    }
    setFormError('')
    setSuccess('')
    const originalName = editingServerName
    setEditedServerAwaitingLoginName(originalName ? name : null)
    const added = await onAdd({
      name,
      originalName: originalName ?? undefined,
      transport: 'streamable_http',
      url,
      authMode: bearerToken ? 'bearer_token' : 'auto',
      bearerToken: bearerToken || undefined,
    })
    setEditedServerAwaitingLoginName(null)
    if (!added) {
      return
    }

    setSuccess(`${name} is connected.`)
    setHttpName('')
    setHttpUrl('')
    setHttpBearerToken('')
    setEditingServerName(null)
  }

  async function submitStdio(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = stdioName.trim()
    const command = stdioCommand.trim()

    if (!name) {
      setFormError('Give this server a short name.')
      return
    }
    if (
      editingServerName &&
      name !== editingServerName &&
      customServers.some((server) => server.name === name)
    ) {
      setFormError(`A server named ${name} already exists.`)
      return
    }
    if (!command) {
      setFormError('Enter the local command that starts this server.')
      return
    }

    setFormError('')
    setSuccess('')
    const added = await onAdd({
      name,
      originalName: editingServerName ?? undefined,
      transport: 'stdio',
      command,
      args: parseMcpArgsLines(stdioArgs),
      env: parseMcpEnvLines(stdioEnv),
    })
    if (!added) {
      return
    }

    setSuccess(`${name} is connected.`)
    setStdioName('')
    setStdioCommand('')
    setStdioArgs('')
    setStdioEnv('')
    setEditingServerName(null)
  }

  async function removeServer(name: string) {
    const removed = await onRemove(name)
    if (removed) {
      setRemoveConfirmationName(null)
      setOpenServerMenuName(null)
      setSuccess(`${name} was deleted.`)
    }
  }

  return (
    <div
      data-ph-mask
      className="flex min-h-0 flex-1 flex-col"
      style={TALK_CARD_FOREGROUND_STYLE}
    >
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[color:var(--talk-foreground-inner-border)] px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="grid size-8 shrink-0 place-items-center rounded-full bg-[color:var(--talk-foreground-inner-background)] text-[color:var(--talk-foreground-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--talk-accent-border)]"
            aria-label="Back to browse tools"
          >
            <ArrowLeft className="size-4 stroke-[2.25]" />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold uppercase tracking-[0.18em] text-[color:var(--talk-widget-heading-text)]">
              Custom MCP
            </h2>
            <p className="mt-1 truncate text-xs text-[color:var(--talk-widget-control-text)]">
              Connect any remote or local MCP server.
            </p>
          </div>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,0.88fr)_minmax(360px,1.12fr)]">
        <section
          className="flex min-h-0 flex-col border-r border-[color:var(--talk-foreground-inner-border)]"
          style={{
            backgroundColor:
              'color-mix(in oklab, var(--talk-widget-background) 68%, var(--talk-input-background))',
          }}
        >
          <div className="flex shrink-0 items-center gap-2 px-5 pb-3 pt-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--talk-widget-control-text)]">
              MCP servers
            </p>
            {customServers.length > 0 ? (
              <span className="rounded-full bg-[color:var(--talk-foreground-inner-background)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[color:var(--talk-widget-control-text)]">
                {customServers.length}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={loading || actionBusy}
              className="ml-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] disabled:opacity-50"
            >
              <RefreshCw className={`size-3 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
          <div className="talk-tools-scroll-area min-h-0 flex-1 overflow-y-auto px-5 pb-5">
            {loading && customServers.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-[color:var(--talk-widget-control-text)]">
                <LoaderCircle className="size-5 animate-spin" />
              </div>
            ) : customServers.length === 0 ? (
              <div className="rounded-[18px] border border-dashed border-[color:var(--talk-foreground-inner-border)] px-5 py-8 text-center">
                <Network className="mx-auto size-6 text-[color:var(--talk-widget-control-text)]" />
                <p className="mt-3 text-sm font-semibold text-[color:var(--talk-foreground-text)]">
                  No custom servers yet
                </p>
                <p className="mt-1 text-xs leading-5 text-[color:var(--talk-widget-control-text)]">
                  Add one automatically from its documentation or use manual setup.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {customServers.map((server) => {
                  const status = statusByName.get(server.name)
                  const health = getServerHealth(server, status)
                  const address = getServerAddress(server)
                  const iconUrl =
                    getMcpServerDisplayIconUrl(status) ??
                    server.displayMetadata?.iconUrl ??
                    null
                  const busy = busyAction?.endsWith(`:${server.name}`) ?? false
                  const loginAvailable = canLoginServer(server, status)
                  const needsSignIn = health.tone === 'warn'
                  const loginPending = oauthLoginSetup?.name === server.name
                  const confirmingRemove = removeConfirmationName === server.name

                  return (
                    <article
                      key={server.name}
                      className="group rounded-[14px] border border-[color:var(--talk-foreground-inner-border)] bg-white/[0.025] px-3.5 py-3 transition hover:bg-white/[0.045]"
                      style={
                        editingServerName === server.name
                          ? {
                              boxShadow:
                                '0 0 0 1px rgba(120, 150, 190, 0.7)',
                            }
                          : undefined
                      }
                    >
                      <div className="flex items-start gap-3">
                        <McpServerIcon iconUrl={iconUrl} />
                        <div className="min-w-0 flex-1">
                          <p
                            className="truncate text-sm font-semibold text-[color:var(--talk-foreground-text)]"
                            title={server.name}
                          >
                            {server.name}
                          </p>
                          <p
                            className="mt-0.5 truncate text-[11px] text-white/45"
                            title={address}
                          >
                            {address}
                          </p>
                        </div>

                        {confirmingRemove ? null : (
                          <div className="flex shrink-0 items-center gap-1">
                            <div className="relative" data-mcp-server-menu>
                              <button
                                type="button"
                                aria-label={`More options for ${server.name}`}
                                aria-expanded={openServerMenuName === server.name}
                                onClick={() =>
                                  setOpenServerMenuName((current) =>
                                    current === server.name ? null : server.name,
                                  )
                                }
                                className={`grid size-7 place-items-center rounded-full text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)] focus-visible:opacity-100 group-hover:opacity-100 ${
                                  openServerMenuName === server.name
                                    ? 'opacity-100'
                                    : 'opacity-0'
                                }`}
                              >
                                <MoreHorizontal className="size-4" />
                              </button>
                              {openServerMenuName === server.name ? (
                                <div className="absolute right-0 top-8 z-20 min-w-28 overflow-hidden rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-widget-background)] p-1 shadow-xl">
                                  <button
                                    type="button"
                                    onClick={() => editServer(server)}
                                    disabled={actionBusy}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold text-[color:var(--talk-widget-heading-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] disabled:opacity-50"
                                  >
                                    <Pencil className="size-3.5" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenServerMenuName(null)
                                      setRemoveConfirmationName(server.name)
                                    }}
                                    disabled={actionBusy}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold text-red-200 transition hover:bg-red-500/10 disabled:opacity-50"
                                  >
                                    <Trash2 className="size-3.5" />
                                    Delete
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          </div>
                        )}
                      </div>

                      {confirmingRemove ? (
                        <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-red-400/20 bg-red-500/10 px-3 py-2">
                          <p className="min-w-0 flex-1 truncate text-[11px] text-red-100">
                            Delete {server.name}?
                          </p>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setRemoveConfirmationName(null)}
                              className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-red-100/80 transition hover:text-red-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeServer(server.name)}
                              disabled={actionBusy}
                              className="inline-flex items-center gap-1.5 rounded-full bg-red-500/25 px-2.5 py-1 text-[11px] font-semibold text-red-100 transition hover:bg-red-500/35 disabled:opacity-50"
                            >
                              {busy ? <LoaderCircle className="size-3 animate-spin" /> : <Trash2 className="size-3" />}
                              Delete
                            </button>
                          </div>
                        </div>
                      ) : loginPending ? (
                        <OauthLoginControls
                          className="mt-2"
                          copyStatus={oauthLinkCopyStatus}
                          onCopy={() => void copyOauthLoginLink()}
                          onOpen={() => void openOauthLoginSetup()}
                          onCancel={() =>
                            void onCancelLogin(
                              server.name,
                              busyAction === `add:${server.name}` &&
                                editedServerAwaitingLoginName !== server.name,
                            )
                          }
                        />
                      ) : (
                        <div
                          className={`mt-2 flex items-center gap-1.5 text-[11px] ${HEALTH_TEXT_CLASS[health.tone]}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`size-1.5 shrink-0 rounded-full ${HEALTH_DOT_CLASS[health.tone]}`}
                          />
                          <span className="truncate" title={health.label}>
                            {health.label}
                          </span>
                          {loginAvailable && needsSignIn ? (
                            <button
                              type="button"
                              onClick={() => void onLogin(server.name)}
                              disabled={actionBusy}
                              className="ml-1 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[color:var(--talk-accent-button)] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[color:var(--talk-accent-button-hover)] disabled:opacity-50"
                            >
                              {busy ? (
                                <LoaderCircle className="size-3 animate-spin" />
                              ) : (
                                <LogIn className="size-3" />
                              )}
                              Sign in
                            </button>
                          ) : null}
                        </div>
                      )}
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        <section className="flex min-h-0 flex-col bg-[color:var(--talk-widget-background)]">
          <div className="shrink-0 px-7 pt-5">
            <CustomMcpTabs
              value={setupMode}
              options={[
                { value: 'automatic', label: 'Automatic' },
                { value: 'manual', label: 'Manual' },
              ]}
              onChange={selectSetupMode}
            />
          </div>

          {setupMode === 'automatic' ? (
            <AutomaticCustomMcpSetup
              existingServerNames={customServerNames}
              actionBusy={actionBusy}
              busyAction={busyAction}
              error={error}
              oauthLoginSetup={oauthLoginSetup}
              oauthLinkCopyStatus={oauthLinkCopyStatus}
              onAdd={onAdd}
              onLogin={onLogin}
              onCancelLogin={onCancelLogin}
              onOpenManual={() => selectSetupMode('manual')}
              onCopyOauthLink={() => void copyOauthLoginLink()}
              onOpenOauthSetup={() => void openOauthLoginSetup()}
            />
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="shrink-0 px-7 pt-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-control-text)]">
                  Connection type
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {MANUAL_TRANSPORT_OPTIONS.map((option) => {
                    const selected = transport === option.value
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => selectTransport(option.value)}
                        className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                          selected
                            ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)]'
                            : 'border-[color:var(--talk-foreground-inner-border)] hover:bg-white/[0.025]'
                        }`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold text-[color:var(--talk-foreground-text)]">
                            {option.label}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-[color:var(--talk-widget-control-text)]">
                            {option.description}
                          </span>
                        </span>
                        <span
                          aria-hidden="true"
                          className={`grid size-4 shrink-0 place-items-center rounded-full border ${
                            selected
                              ? 'border-[color:var(--talk-accent-border)]'
                              : 'border-[color:var(--talk-foreground-inner-border)]'
                          }`}
                        >
                          {selected ? (
                            <span className="size-2 rounded-full bg-[color:var(--talk-accent-text)]" />
                          ) : null}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {transport === 'http' ? (
            <form className="flex min-h-0 flex-1 flex-col" onSubmit={submitHttp}>
              <div className="talk-tools-scroll-area min-h-0 flex-1 space-y-5 overflow-y-auto px-7 pb-7 pt-5">
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-control-text)]">
                    Name
                  </span>
                  <input
                    value={httpName}
                    onChange={(event) => setHttpName(event.target.value)}
                    autoComplete="off"
                    className="mt-2 h-11 w-full rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3 text-sm text-[color:var(--talk-foreground-text)] outline-none focus:border-[color:var(--talk-accent-border)]"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-control-text)]">
                    MCP URL
                  </span>
                  <input
                    type="url"
                    value={httpUrl}
                    onChange={(event) => setHttpUrl(event.target.value)}
                    placeholder="https://..."
                    autoComplete="off"
                    className="mt-2 h-11 w-full rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3 text-sm text-[color:var(--talk-foreground-text)] outline-none placeholder:text-white/30 focus:border-[color:var(--talk-accent-border)]"
                  />
                </label>

                <details className="group rounded-xl border border-[color:var(--talk-foreground-inner-border)]">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-3 text-xs font-semibold text-[color:var(--talk-widget-heading-text)] [&::-webkit-details-marker]:hidden">
                    <span className="flex-1">Authentication (optional)</span>
                    <ChevronDown className="size-4 text-[color:var(--talk-widget-control-text)] transition group-open:rotate-180" />
                  </summary>
                  <div className="border-t border-[color:var(--talk-foreground-inner-border)] px-3 pb-3 pt-3">
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-control-text)]">
                        Manual bearer token
                      </span>
                      <input
                        type="password"
                        value={httpBearerToken}
                        onChange={(event) =>
                          setHttpBearerToken(event.target.value)
                        }
                        placeholder="Paste token"
                        autoComplete="off"
                        className="mt-2 h-11 w-full rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3 text-sm text-[color:var(--talk-foreground-text)] outline-none placeholder:text-white/30 focus:border-[color:var(--talk-accent-border)]"
                      />
                    </label>
                    <p className="mt-2 text-[11px] leading-4 text-[color:var(--talk-widget-control-text)]">
                      Leave blank to connect automatically. Marble will open browser sign-in if the server requires it.
                    </p>
                  </div>
                </details>
              </div>

              <FormFooter
                formError={formError}
                error={error}
                success={success}
                actionBusy={actionBusy}
                label={submitLabel}
                editing={editingServerName !== null}
                waitingForSignIn={waitingForAddedServerSignIn}
                oauthLinkCopyStatus={oauthLinkCopyStatus}
                onCopyOauthLink={() => void copyOauthLoginLink()}
                onOpenOauthSetup={() => void openOauthLoginSetup()}
                onCancelOauthSetup={() =>
                  void onCancelLogin(
                    httpName.trim(),
                    busyAction === `add:${httpName.trim()}` &&
                      editedServerAwaitingLoginName !== httpName.trim(),
                  )
                }
              />
            </form>
              ) : (
            <form className="flex min-h-0 flex-1 flex-col" onSubmit={submitStdio}>
              <div className="talk-tools-scroll-area min-h-0 flex-1 space-y-5 overflow-y-auto px-7 pb-7 pt-5">
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-control-text)]">Name</span>
                  <input
                    value={stdioName}
                    onChange={(event) => setStdioName(event.target.value)}
                    placeholder="context7"
                    autoComplete="off"
                    className="mt-2 h-11 w-full rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3 text-sm text-[color:var(--talk-foreground-text)] outline-none placeholder:text-white/30 focus:border-[color:var(--talk-accent-border)]"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-control-text)]">Command</span>
                  <input
                    value={stdioCommand}
                    onChange={(event) => setStdioCommand(event.target.value)}
                    placeholder="npx"
                    autoComplete="off"
                    className="mt-2 h-11 w-full rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3 font-mono text-sm text-[color:var(--talk-foreground-text)] outline-none placeholder:text-white/30 focus:border-[color:var(--talk-accent-border)]"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-control-text)]">Arguments</span>
                  <textarea
                    value={stdioArgs}
                    onChange={(event) => setStdioArgs(event.target.value)}
                    rows={3}
                    placeholder={'-y\n@upstash/context7-mcp'}
                    className="mt-2 w-full resize-y rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3 py-2 font-mono text-sm text-[color:var(--talk-foreground-text)] outline-none placeholder:text-white/30 focus:border-[color:var(--talk-accent-border)]"
                  />
                  <span className="mt-1 block text-[11px] text-[color:var(--talk-widget-control-text)]">One argument per line.</span>
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-control-text)]">Environment variables</span>
                  <textarea
                    value={stdioEnv}
                    onChange={(event) => setStdioEnv(event.target.value)}
                    rows={3}
                    placeholder={'API_KEY=value\nMODE=production'}
                    className="mt-2 w-full resize-y rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3 py-2 font-mono text-sm text-[color:var(--talk-foreground-text)] outline-none placeholder:text-white/30 focus:border-[color:var(--talk-accent-border)]"
                  />
                  <span className="mt-1 block text-[11px] text-[color:var(--talk-widget-control-text)]">One KEY=VALUE entry per line.</span>
                </label>
              </div>

              <FormFooter
                formError={formError}
                error={error}
                success={success}
                actionBusy={actionBusy}
                label={submitLabel}
                editing={editingServerName !== null}
                waitingForSignIn={false}
              />
            </form>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function getEmptyAutomaticCredentialValues(
  option: AutomaticCustomMcpConnectionOption | null,
) {
  return option
    ? Object.fromEntries(option.credentials.map((credential) => [credential.name, '']))
    : {}
}

function AutomaticCustomMcpSetup({
  existingServerNames,
  actionBusy,
  busyAction,
  error,
  oauthLoginSetup,
  oauthLinkCopyStatus,
  onAdd,
  onLogin,
  onCancelLogin,
  onOpenManual,
  onCopyOauthLink,
  onOpenOauthSetup,
}: {
  existingServerNames: Set<string>
  actionBusy: boolean
  busyAction: string | null
  error: string
  oauthLoginSetup: { name: string; authorizationUrl: string } | null
  oauthLinkCopyStatus: 'idle' | 'copying' | 'copied' | 'error'
  onAdd: (input: AddCodexMcpServerInput) => Promise<boolean>
  onLogin: (name: string) => Promise<boolean>
  onCancelLogin: (name: string, removeServer: boolean) => Promise<boolean>
  onOpenManual: () => void
  onCopyOauthLink: () => void
  onOpenOauthSetup: () => void
}) {
  const [sourceUrl, setSourceUrl] = useState('')
  const [analysis, setAnalysis] =
    useState<AutomaticCustomMcpAnalysis | null>(null)
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null)
  const [credentialValues, setCredentialValues] = useState<
    Record<string, string>
  >({})
  const [analyzing, setAnalyzing] = useState(false)
  const [automaticError, setAutomaticError] = useState('')
  const [success, setSuccess] = useState('')
  const [addAttempted, setAddAttempted] = useState(false)

  const readyAnalysis = analysis?.status === 'ready' ? analysis : null
  const selectedOption =
    readyAnalysis?.options.find((option) => option.id === selectedOptionId) ?? null
  const waitingForSignIn =
    selectedOption?.config.transport === 'streamable_http' &&
    selectedOption.config.authMode === 'oauth' &&
    (busyAction === `add:${readyAnalysis?.name}` ||
      busyAction === `login:${readyAnalysis?.name}`) &&
    oauthLoginSetup?.name === readyAnalysis?.name
  const addBusy =
    readyAnalysis !== null && busyAction === `add:${readyAnalysis.name}`

  async function analyzeUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const url = sourceUrl.trim()
    if (!validateHttpUrl(url)) {
      setAutomaticError('Enter a complete HTTP or HTTPS documentation URL.')
      return
    }

    setAnalyzing(true)
    setAutomaticError('')
    setSuccess('')
    setAddAttempted(false)
    try {
      const result = await window.marble.analyzeCustomMcpUrl(url)
      setAnalysis(result)
      const recommendedOption =
        result.status === 'ready'
          ? result.options.find(
              (option) => option.id === result.recommendedOptionId,
            ) ?? null
          : null
      setSelectedOptionId(recommendedOption?.id ?? null)
      setCredentialValues(getEmptyAutomaticCredentialValues(recommendedOption))
    } catch (analysisError) {
      setAnalysis(null)
      setSelectedOptionId(null)
      setCredentialValues({})
      setAutomaticError(
        analysisError instanceof Error
          ? analysisError.message
          : 'Unable to analyze that MCP documentation.',
      )
    } finally {
      setAnalyzing(false)
    }
  }

  function returnToUrlEntry() {
    setAnalysis(null)
    setSelectedOptionId(null)
    setCredentialValues({})
    setAutomaticError('')
    setSuccess('')
    setAddAttempted(false)
  }

  function completeAutomaticSetup() {
    if (!readyAnalysis) {
      return
    }
    setSourceUrl('')
    setAnalysis(null)
    setSelectedOptionId(null)
    setCredentialValues({})
    setAddAttempted(false)
    setSuccess(`${readyAnalysis.displayName} is connected.`)
  }

  function selectConnectionOption(option: AutomaticCustomMcpConnectionOption) {
    if (!option.supported || actionBusy) {
      return
    }
    setSelectedOptionId(option.id)
    setCredentialValues(getEmptyAutomaticCredentialValues(option))
    setAutomaticError('')
    setAddAttempted(false)
  }

  async function openExternalUrl(url: string) {
    try {
      await window.marble.openAuthUrlInBrowser(url)
    } catch (openError) {
      setAutomaticError(
        openError instanceof Error ? openError.message : 'Unable to open that link.',
      )
    }
  }

  async function addMcp() {
    if (!readyAnalysis || !selectedOption || !selectedOption.supported) {
      return
    }
    if (existingServerNames.has(readyAnalysis.name)) {
      setAutomaticError(`A server named ${readyAnalysis.name} already exists.`)
      return
    }

    const missingCredential = selectedOption.credentials.find(
      (credential) =>
        credential.requirement === 'required' &&
        !credentialValues[credential.name]?.trim(),
    )
    if (missingCredential) {
      setAutomaticError(`Enter ${missingCredential.label}.`)
      return
    }

    setAutomaticError('')
    setAddAttempted(true)

    let input: AddCodexMcpServerInput
    if (selectedOption.config.transport === 'streamable_http') {
      if (selectedOption.config.authMode === 'custom_header') {
        setAutomaticError('That connection option is not supported.')
        return
      }
      const bearerCredential = selectedOption.credentials.find(
        (credential) => credential.kind === 'bearer_token',
      )
      input = {
        name: readyAnalysis.name,
        transport: 'streamable_http',
        url: selectedOption.config.url,
        authMode: selectedOption.config.authMode,
        bearerToken: bearerCredential
          ? credentialValues[bearerCredential.name].trim()
          : undefined,
        displayName: readyAnalysis.displayName,
        description: readyAnalysis.description,
        sourceUrl: readyAnalysis.sourceUrl,
        brandDomain: readyAnalysis.brandDomain,
      }
    } else if (selectedOption.config.transport === 'stdio') {
      input = {
        name: readyAnalysis.name,
        transport: 'stdio',
        command: selectedOption.config.command,
        args: selectedOption.config.args,
        env: {
          ...selectedOption.config.env,
          ...Object.fromEntries(
            selectedOption.credentials.flatMap((credential) => {
              const value = credentialValues[credential.name]?.trim()
              return value ? [[credential.name, value]] : []
            }),
          ),
        },
        displayName: readyAnalysis.displayName,
        description: readyAnalysis.description,
        sourceUrl: readyAnalysis.sourceUrl,
        brandDomain: readyAnalysis.brandDomain,
      }
    } else {
      setAutomaticError('That connection option is not supported.')
      return
    }

    const added = await onAdd(input)
    if (!added) {
      return
    }

    completeAutomaticSetup()
  }

  async function retrySignIn() {
    if (!readyAnalysis || actionBusy) {
      return
    }
    setAutomaticError('')
    setAddAttempted(true)
    const signedIn = await onLogin(readyAnalysis.name)
    if (signedIn) {
      completeAutomaticSetup()
    }
  }

  if (!analysis) {
    return (
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={analyzeUrl}>
        <div className="talk-tools-scroll-area min-h-0 flex-1 overflow-y-auto px-7 py-7">
          <div className="max-w-[620px]">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--talk-widget-control-text)]">
              Automatic setup
            </p>
            <h3 className="mt-2 text-base font-semibold text-[color:var(--talk-foreground-text)]">
              Add an MCP from its documentation
            </h3>
            <p className="mt-1.5 max-w-[520px] text-xs leading-5 text-[color:var(--talk-widget-control-text)]">
              Paste a public documentation link without credentials.
              Marble sends the page HTML to your selected AI provider to find connection details.
            </p>
            <label className="mt-7 block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-control-text)]">
                Documentation URL
              </span>
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3 transition focus-within:border-[color:var(--talk-accent-border)]">
                <Link2 className="size-4 shrink-0 text-[color:var(--talk-widget-control-text)]" />
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(event) => setSourceUrl(event.target.value)}
                  placeholder="https://..."
                  autoComplete="off"
                  className="h-11 min-w-0 flex-1 bg-transparent text-sm text-[color:var(--talk-foreground-text)] outline-none placeholder:text-white/30"
                />
              </div>
            </label>
            {automaticError ? (
              <p className="mt-4 rounded-xl bg-red-950/35 px-3 py-2.5 text-xs text-red-300">
                {automaticError}
              </p>
            ) : null}
            {!automaticError && success ? (
              <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-950/30 px-3 py-2.5 text-xs text-emerald-200">
                <Check className="size-3.5" />
                {success}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={analyzing || actionBusy}
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-full border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[color:var(--talk-accent-button-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {analyzing ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : null}
              {analyzing ? 'Reading setup instructions' : 'Find setup'}
            </button>
          </div>
        </div>
      </form>
    )
  }

  if (analysis.status !== 'ready') {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="talk-tools-scroll-area min-h-0 flex-1 overflow-y-auto px-7 py-7">
          <div className="max-w-[620px] rounded-[16px] border border-amber-300/20 bg-amber-300/5 p-5">
            <AlertCircle className="size-6 text-amber-200" />
            <h3 className="mt-3 text-sm font-semibold text-[color:var(--talk-foreground-text)]">
              Setup instructions not found
            </h3>
            <p className="mt-2 text-xs leading-5 text-[color:var(--talk-widget-control-text)]">
              {analysis.message}
            </p>
          </div>
        </div>
        <div className="shrink-0 border-t border-[color:var(--talk-foreground-inner-border)] px-7 py-4">
          {automaticError ? (
            <p className="mb-3 rounded-xl bg-red-950/35 px-3 py-2.5 text-xs text-red-300">
              {automaticError}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={returnToUrlEntry}
              className="rounded-full border border-[color:var(--talk-foreground-inner-border)] px-4 py-2 text-xs font-semibold text-[color:var(--talk-widget-heading-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)]"
            >
              Try another link
            </button>
            <button
              type="button"
              onClick={onOpenManual}
              className="rounded-full border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[color:var(--talk-accent-button-hover)]"
            >
              Open manual setup
            </button>
          </div>
        </div>
      </div>
    )
  }

  const setupAddress = selectedOption
    ? getAutomaticOptionAddress(selectedOption)
    : ''
  const setupLabel = selectedOption
    ? getAutomaticOptionSetupLabel(selectedOption)
    : ''
  const signInTimedOut =
    addAttempted &&
    /timed out(?: waiting for OAuth callback)?/i.test(error)
  const displayedError =
    automaticError || (addAttempted && !signInTimedOut ? error : '')
  const requiredCredentials = (selectedOption?.credentials ?? []).filter(
    (credential) => credential.requirement === 'required',
  )
  const optionalCredentials = (selectedOption?.credentials ?? []).filter(
    (credential) => credential.requirement === 'optional',
  )
  const showConnectionOptions =
    analysis.options.length > 1 || analysis.options.some((option) => !option.supported)
  const requiresBrowserSignIn =
    selectedOption?.config.transport === 'streamable_http' &&
    selectedOption.config.authMode === 'oauth'
  let addButtonLabel = selectedOption ? 'Add MCP' : 'No supported setup'
  if (requiresBrowserSignIn) {
    addButtonLabel = 'Add and sign in'
  }
  if (addBusy) {
    addButtonLabel = requiresBrowserSignIn ? 'Opening sign-in' : 'Adding MCP'
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="talk-tools-scroll-area min-h-0 flex-1 space-y-5 overflow-y-auto px-7 py-6">
        <div
          className={
            showConnectionOptions
              ? 'border-b border-[color:var(--talk-foreground-inner-border)] pb-5'
              : ''
          }
        >
          <div className="flex items-start gap-3">
            <div className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-400/10 text-emerald-200">
              <Check className="size-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[color:var(--talk-foreground-text)]">
                {analysis.displayName}
              </p>
              <p className="mt-1 text-xs leading-5 text-[color:var(--talk-widget-control-text)]">
                {analysis.description}
              </p>
            </div>
          </div>
          {showConnectionOptions ? (
            <p className="mt-3 text-xs leading-5 text-[color:var(--talk-widget-control-text)]">
              {analysis.message}
            </p>
          ) : null}
        </div>

        {showConnectionOptions ? (
          <AutomaticConnectionOptions
            options={analysis.options}
            selectedOptionId={selectedOptionId}
            recommendedOptionId={analysis.recommendedOptionId}
            disabled={actionBusy}
            onSelect={selectConnectionOption}
          />
        ) : null}

        {selectedOption ? (
          <div>
            <p className="text-xs font-semibold text-[color:var(--talk-foreground-text)]">
              {setupLabel}
            </p>
            {selectedOption.config.transport === 'stdio' ? (
              <p className="mt-1 text-xs leading-5 text-[color:var(--talk-widget-control-text)]">
                This command will run on your computer. Review it against the
                documentation before adding the server.
              </p>
            ) : null}
            {setupAddress ? (
              <pre dir="ltr" className="mt-2 whitespace-pre-wrap break-all rounded-xl bg-black/15 px-3 py-2 font-mono text-[11px] leading-5 text-[color:var(--talk-foreground-text)]">
                {setupAddress}
              </pre>
            ) : null}
            <button
              type="button"
              onClick={() => void openExternalUrl(analysis.sourceUrl)}
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[color:var(--talk-accent-text)] hover:underline"
            >
              <ExternalLink className="size-3" />
              View source documentation
            </button>
          </div>
        ) : (
          <div className="rounded-[16px] border border-amber-300/20 bg-amber-300/5 p-4">
            <p className="text-xs font-semibold text-amber-100">
              No supported connection option
            </p>
            <p className="mt-1 text-[11px] leading-4 text-[color:var(--talk-widget-control-text)]">
              Marble found setup instructions, but none can be added safely yet.
            </p>
            <button
              type="button"
              onClick={() => void openExternalUrl(analysis.sourceUrl)}
              className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[color:var(--talk-accent-text)] hover:underline"
            >
              <ExternalLink className="size-3" />
              View source documentation
            </button>
          </div>
        )}

        {requiresBrowserSignIn ? (
          <div className="rounded-[14px] border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)] p-3">
            <div className="flex items-start gap-2.5">
              <LogIn className="mt-0.5 size-3.5 shrink-0 text-[color:var(--talk-accent-text)]" />
              <div>
                <p className="text-xs font-semibold text-[color:var(--talk-foreground-text)]">
                  Browser sign-in required
                </p>
                <p className="mt-1 text-[11px] leading-4 text-[color:var(--talk-widget-control-text)]">
                  Adding this MCP opens your browser so you can sign in and
                  authorize the connection.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {requiredCredentials.length > 0 ? (
          <AutomaticCredentialSection
            title="Required information"
            introduction="Enter the credentials this MCP server needs to work."
            credentials={requiredCredentials}
            credentialValues={credentialValues}
            onChange={(name, value) =>
              setCredentialValues((current) => ({ ...current, [name]: value }))
            }
            onOpenHelp={(url) => void openExternalUrl(url)}
          />
        ) : null}

        {optionalCredentials.length > 0 ? (
          <AutomaticCredentialSection
            title="Optional features"
            introduction="This MCP can be added without these. Add one only if you want the extra capability."
            credentials={optionalCredentials}
            credentialValues={credentialValues}
            onChange={(name, value) =>
              setCredentialValues((current) => ({ ...current, [name]: value }))
            }
            onOpenHelp={(url) => void openExternalUrl(url)}
          />
        ) : null}
      </div>

      <div className="shrink-0 border-t border-[color:var(--talk-foreground-inner-border)] px-7 py-4">
        {displayedError ? (
          <p className="mb-3 rounded-xl bg-red-950/35 px-3 py-2.5 text-xs text-red-300">
            {displayedError}
          </p>
        ) : null}
        {waitingForSignIn ? (
          <OauthLoginControls
            copyStatus={oauthLinkCopyStatus}
            onCopy={onCopyOauthLink}
            onOpen={onOpenOauthSetup}
            onCancel={() =>
              void onCancelLogin(
                analysis.name,
                busyAction === `add:${analysis.name}`,
              )
            }
          />
        ) : signInTimedOut ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="mr-auto min-w-0">
              <p className="text-xs font-semibold text-[color:var(--talk-foreground-text)]">
                Sign-in was not completed
              </p>
              <p className="mt-0.5 text-[11px] text-[color:var(--talk-widget-control-text)]">
                Try the browser sign-in again when you are ready.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void retrySignIn()}
              disabled={actionBusy}
              className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--talk-accent-border)] px-3 py-2 text-xs font-semibold text-[color:var(--talk-accent-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] disabled:opacity-50"
            >
              <RefreshCw className="size-3.5" />
              Try again
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={returnToUrlEntry}
              disabled={actionBusy}
              className="rounded-full border border-[color:var(--talk-foreground-inner-border)] px-4 py-2 text-xs font-semibold text-[color:var(--talk-widget-heading-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] disabled:opacity-50"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => void addMcp()}
              disabled={actionBusy || !selectedOption}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[color:var(--talk-accent-button-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {addBusy ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              {addButtonLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function getAutomaticOptionSetupLabel(
  option: AutomaticCustomMcpConnectionOption,
) {
  if (option.config.transport === 'stdio') {
    return 'Local command'
  }
  if (option.config.transport === 'sse') {
    return 'Legacy SSE server'
  }
  if (option.config.transport === 'unknown') {
    return 'Unrecognized connection type'
  }
  if (option.config.authMode === 'oauth') {
    return 'Remote server with browser sign-in'
  }
  if (option.config.authMode === 'bearer_token') {
    return 'Remote server with bearer token'
  }
  if (option.config.authMode === 'custom_header') {
    return option.config.headerName
      ? `Remote server with ${option.config.headerName} header`
      : 'Remote server with a custom header'
  }
  if (option.config.authMode === 'none') {
    return 'Remote server without authentication'
  }
  return 'Remote server with unrecognized authentication'
}

function getAutomaticOptionAddress(
  option: AutomaticCustomMcpConnectionOption,
) {
  if (
    option.config.transport === 'streamable_http' ||
    option.config.transport === 'sse'
  ) {
    return redactMcpUrlCredentials(option.config.url)
  }
  if (option.config.transport === 'stdio') {
    const { command, args, env } = option.config
    return JSON.stringify({ command, args, env }, null, 2)
  }
  if (option.config.transport === 'unknown') {
    return option.config.address ?? ''
  }
  return ''
}

function AutomaticConnectionOptions({
  options,
  selectedOptionId,
  recommendedOptionId,
  disabled,
  onSelect,
}: {
  options: AutomaticCustomMcpConnectionOption[]
  selectedOptionId: string | null
  recommendedOptionId: string | null
  disabled: boolean
  onSelect: (option: AutomaticCustomMcpConnectionOption) => void
}) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-control-text)]">
          Connection options
        </p>
        <p className="mt-1 text-[11px] leading-4 text-[color:var(--talk-widget-control-text)]">
          Choose how Marble should connect. Unsupported methods remain visible for clarity.
        </p>
      </div>
      <div className="space-y-2">
        {options.map((option) => {
          const selected = option.id === selectedOptionId
          const recommended = option.id === recommendedOptionId
          return (
            <button
              key={option.id}
              type="button"
              disabled={disabled || !option.supported}
              onClick={() => onSelect(option)}
              aria-pressed={selected}
              className={`w-full rounded-[14px] border p-3 text-left transition ${
                selected
                  ? 'border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-soft)]'
                  : option.supported
                    ? 'border-[color:var(--talk-foreground-inner-border)] bg-transparent hover:bg-white/[0.025]'
                    : 'cursor-not-allowed border-amber-300/15 bg-amber-300/5'
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border ${
                    selected
                      ? 'border-[color:var(--talk-accent-border)]'
                      : 'border-[color:var(--talk-foreground-inner-border)]'
                  }`}
                >
                  {selected ? (
                    <span className="size-2 rounded-full bg-[color:var(--talk-accent-text)]" />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[color:var(--talk-foreground-text)]">
                      {option.label}
                    </span>
                    {recommended ? (
                      <span className="rounded-full border border-[color:var(--talk-accent-border)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-[color:var(--talk-accent-text)]">
                        Recommended
                      </span>
                    ) : null}
                    {!option.supported ? (
                      <span className="rounded-full border border-amber-300/20 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-amber-200">
                        Not supported
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-1 block text-[10px] font-semibold text-[color:var(--talk-widget-heading-text)]">
                    {getAutomaticOptionSetupLabel(option)}
                  </span>
                  <span className="mt-1 block text-[10px] leading-4 text-[color:var(--talk-widget-control-text)]">
                    {option.description}
                  </span>
                  {option.unsupportedReason ? (
                    <span className="mt-1.5 block text-[10px] leading-4 text-amber-200">
                      {option.unsupportedReason}
                    </span>
                  ) : null}
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function AutomaticCredentialSection({
  title,
  introduction,
  credentials,
  credentialValues,
  onChange,
  onOpenHelp,
}: {
  title: string
  introduction: string
  credentials: AutomaticCustomMcpCredential[]
  credentialValues: Record<string, string>
  onChange: (name: string, value: string) => void
  onOpenHelp: (url: string) => void
}) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--talk-widget-control-text)]">
          {title}
        </p>
        <p className="mt-1 text-[11px] leading-4 text-[color:var(--talk-widget-control-text)]">
          {introduction}
        </p>
      </div>
      {credentials.map((credential) => {
        const inputId = `automatic-mcp-credential-${credential.name}`
        return (
          <div
            key={credential.name}
            className="rounded-[14px] border border-[color:var(--talk-foreground-inner-border)] bg-transparent p-3"
          >
            <div className="flex items-center justify-between gap-3 text-[11px] font-semibold text-[color:var(--talk-widget-heading-text)]">
              <label htmlFor={inputId}>{credential.label}</label>
              {credential.helpUrl ? (
                <button
                  type="button"
                  onClick={() => onOpenHelp(credential.helpUrl!)}
                  className="inline-flex shrink-0 items-center gap-1 text-[10px] text-[color:var(--talk-accent-text)] hover:underline"
                >
                  Get credential
                  <ExternalLink className="size-2.5" />
                </button>
              ) : null}
            </div>
            <p className="mt-1 text-[10px] leading-4 text-[color:var(--talk-widget-control-text)]">
              {credential.description}
            </p>
            <input
              id={inputId}
              type="password"
              value={credentialValues[credential.name] ?? ''}
              onChange={(event) => onChange(credential.name, event.target.value)}
              placeholder={`${credential.name}${
                credential.requirement === 'optional' ? ' (optional)' : ''
              }`}
              autoComplete="off"
              className="mt-2 h-11 w-full rounded-xl border border-[color:var(--talk-foreground-inner-border)] bg-[color:var(--talk-input-background)] px-3 text-sm text-[color:var(--talk-foreground-text)] outline-none placeholder:text-white/30 focus:border-[color:var(--talk-accent-border)]"
            />
          </div>
        )
      })}
    </div>
  )
}

function FormFooter({
  formError,
  error,
  success,
  actionBusy,
  label,
  editing,
  waitingForSignIn,
  oauthLinkCopyStatus = 'idle',
  onCopyOauthLink,
  onOpenOauthSetup,
  onCancelOauthSetup,
}: {
  formError: string
  error: string
  success: string
  actionBusy: boolean
  label: string
  editing: boolean
  waitingForSignIn: boolean
  oauthLinkCopyStatus?: 'idle' | 'copying' | 'copied' | 'error'
  onCopyOauthLink?: () => void
  onOpenOauthSetup?: () => void
  onCancelOauthSetup?: () => void
}) {
  const message = formError || error
  return (
    <div className="shrink-0 border-t border-[color:var(--talk-foreground-inner-border)] px-7 py-4">
      {message ? (
        <p className="mb-3 rounded-xl bg-red-950/35 px-3 py-2.5 text-xs text-red-300">
          {message}
        </p>
      ) : null}
      {!message && success ? (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-emerald-950/30 px-3 py-2.5 text-xs text-emerald-200">
          <Check className="size-3.5" />
          {success}
        </p>
      ) : null}
      {waitingForSignIn && onCopyOauthLink && onOpenOauthSetup ? (
        <OauthLoginControls
          copyStatus={oauthLinkCopyStatus}
          onCopy={onCopyOauthLink}
          onOpen={onOpenOauthSetup}
          onCancel={onCancelOauthSetup}
        />
      ) : (
        <button
          type="submit"
          disabled={actionBusy}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-[color:var(--talk-accent-border)] bg-[color:var(--talk-accent-button)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[color:var(--talk-accent-button-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {actionBusy ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : editing ? (
            <Save className="size-4" />
          ) : (
            <Plus className="size-4" />
          )}
          {label}
        </button>
      )}
    </div>
  )
}

function OauthLoginControls({
  className = '',
  copyStatus,
  onCopy,
  onOpen,
  onCancel,
}: {
  className?: string
  copyStatus: 'idle' | 'copying' | 'copied' | 'error'
  onCopy: () => void
  onOpen: () => void
  onCancel?: () => void
}) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span
        role="status"
        className="mr-auto inline-flex min-w-0 flex-1 items-center gap-1.5 text-[11px] font-medium text-[color:var(--talk-widget-control-text)]"
      >
        <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
        <span className="truncate whitespace-nowrap">Waiting for sign in</span>
      </span>
      <div className="flex shrink-0 items-center gap-2">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-semibold text-[color:var(--talk-widget-control-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)] hover:text-[color:var(--talk-widget-heading-text)]"
          >
            Cancel setup
          </button>
        ) : null}
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[color:var(--talk-foreground-inner-border)] px-2.5 py-1.5 text-[11px] font-semibold text-[color:var(--talk-widget-heading-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)]"
        >
          {copyStatus === 'copying' ? (
            <LoaderCircle className="size-3 animate-spin" />
          ) : copyStatus === 'copied' ? (
            <Check className="size-3" />
          ) : (
            <Copy className="size-3" />
          )}
          {copyStatus === 'copied'
            ? 'Copied'
            : copyStatus === 'error'
              ? 'Copy failed'
              : 'Copy link'}
        </button>
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[color:var(--talk-accent-border)] px-2.5 py-1.5 text-[11px] font-semibold text-[color:var(--talk-accent-text)] transition hover:bg-[color:var(--talk-foreground-inner-background-hover)]"
        >
          <ExternalLink className="size-3" />
          Open setup
        </button>
      </div>
    </div>
  )
}
