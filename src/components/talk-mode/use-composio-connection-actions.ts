import { useCallback, useEffect, useRef, useState } from 'react'
import { reconcilePolledConnections, upsertConnection } from './integration-picker-model'

const CONNECTION_POLL_INTERVAL_MS = 5_000
const CONNECTION_POLL_TIMEOUT_MS = 10 * 60 * 1_000
const CONNECTION_LINK_COPY_CONFIRMATION_MS = 5_000

type ConnectionLinkCopyState = {
  toolkitSlug: string
  status: 'copying' | 'copied' | 'error'
}

export type ComposioConnectionActions = ReturnType<typeof useComposioConnectionActions>

export function useComposioConnectionActions({
  configured, connections, connectionsReady, syncError, onConnectionsChange, onConnectionStarted,
}: {
  configured: boolean
  syncError: string
  connections: ComposioIntegration[]
  connectionsReady: boolean
  onConnectionsChange: (connections: ComposioIntegration[]) => void
  onConnectionStarted: (toolkitSlug: string) => void
}) {
  const activeRef = useRef(configured)
  activeRef.current = configured
  const activeActionsRef = useRef(new Set<string>())
  useEffect(() => {
    activeRef.current = configured
    return () => { activeRef.current = false }
  }, [configured])
  const [busyToolkitSlugs, setBusyToolkitSlugs] = useState<Set<string>>(
    () => new Set(),
  )
  const [connectionLinkCopyState, setConnectionLinkCopyState] =
    useState<ConnectionLinkCopyState | null>(null)
  const [connectionError, setConnectionError] = useState('')
  const [pollingToolkitSlugs, setPollingToolkitSlugs] = useState<string[]>([])
  const [pollAttempt, setPollAttempt] = useState(0)
  const pollingStartedAtByToolkitRef = useRef(new Map<string, number>())
  const connectionGenerationRef = useRef(0)
  const connectionsRef = useRef<ComposioIntegration[]>([])
  connectionsRef.current = connections
  const connectionLinkCopyBusy = connectionLinkCopyState?.status === 'copying'
  const commitConnections = useCallback((next: ComposioIntegration[]) => {
    connectionsRef.current = next
    onConnectionsChange(next)
  }, [onConnectionsChange])

  const configureConnectionPolling = useCallback(
    (
      nextConnections: ComposioIntegration[],
      restartedToolkitSlug?: string,
    ) => {
      const nextToolkitSlugs = nextConnections
        .filter(
          (integration) => integration.connectionStatus === 'connecting',
        )
        .map((integration) => integration.toolkitSlug)
        .sort()
      const nextToolkitSlugSet = new Set(nextToolkitSlugs)
      const startedAtByToolkit = pollingStartedAtByToolkitRef.current
      for (const toolkitSlug of startedAtByToolkit.keys()) {
        if (!nextToolkitSlugSet.has(toolkitSlug)) {
          startedAtByToolkit.delete(toolkitSlug)
        }
      }
      const now = Date.now()
      for (const toolkitSlug of nextToolkitSlugs) {
        if (
          toolkitSlug === restartedToolkitSlug ||
          !startedAtByToolkit.has(toolkitSlug)
        ) {
          startedAtByToolkit.set(toolkitSlug, now)
        }
      }
      setPollingToolkitSlugs((current) =>
        current.length === nextToolkitSlugs.length &&
        current.every(
          (toolkitSlug, index) => toolkitSlug === nextToolkitSlugs[index],
        )
          ? current
          : nextToolkitSlugs,
      )
    },
    [],
  )

  const setToolkitBusy = useCallback(
    (toolkitSlug: string, busy: boolean) => {
      setBusyToolkitSlugs((current) => {
        const next = new Set(current)
        if (busy) {
          next.add(toolkitSlug)
        } else {
          next.delete(toolkitSlug)
        }
        return next
      })
    },
    [],
  )

  const synchronizeConnections = useCallback(
    async (_nextConnections: ComposioIntegration[], generation: number) => {
      await window.marble.syncManagedComposioSession()
      if (
        !activeRef.current ||
        connectionGenerationRef.current !== generation
      ) {
        return false
      }
      return true
    },
    [],
  )

  const pollConnections = useCallback(
    async (toolkitSlugs: string[]) => {
      const generation = ++connectionGenerationRef.current
      try {
        const states = await Promise.all(
          toolkitSlugs.map((toolkitSlug) =>
            window.marble.readComposioConnectionState(toolkitSlug),
          ),
        )
        if (
          !activeRef.current ||
          connectionGenerationRef.current !== generation
        ) {
          return
        }
        const result = await reconcilePolledConnections(
          connectionsRef.current,
          states,
          (nextConnections) =>
            synchronizeConnections(nextConnections, generation),
        )
        if (
          !activeRef.current ||
          connectionGenerationRef.current !== generation
        ) {
          return
        }
        commitConnections(result.connections)
        configureConnectionPolling(result.connections)
        setConnectionError('')
      } catch (pollError) {
        if (
          !activeRef.current ||
          connectionGenerationRef.current !== generation
        ) {
          return
        }
        setConnectionError(
          pollError instanceof Error
            ? pollError.message
            : 'Marble could not check this integration connection.',
        )
      }
    },
    [
      commitConnections,
      configureConnectionPolling,
      synchronizeConnections,
    ],
  )

  useEffect(() => {
    connectionGenerationRef.current += 1
    pollingStartedAtByToolkitRef.current.clear()
    setPollingToolkitSlugs([])
    setBusyToolkitSlugs(new Set())
    setConnectionLinkCopyState(null)
    setConnectionError('')
    setPollAttempt(0)
  }, [configured])

  useEffect(() => {
    if (!configured || !connectionsReady) {
      return
    }
    configureConnectionPolling(connections)
  }, [
    configured,
    configureConnectionPolling,
    connections,
    connectionsReady,
  ])

  useEffect(() => {
    if (connectionLinkCopyState?.status !== 'copied') {
      return
    }
    const copiedState = connectionLinkCopyState
    const timer = window.setTimeout(() => {
      setConnectionLinkCopyState((current) =>
        current === copiedState ? null : current,
      )
    }, CONNECTION_LINK_COPY_CONFIRMATION_MS)
    return () => window.clearTimeout(timer)
  }, [connectionLinkCopyState])

  useEffect(() => {
    if (
      !configured ||
      busyToolkitSlugs.size > 0 ||
      connectionLinkCopyBusy ||
      pollingToolkitSlugs.length === 0
    ) {
      return
    }
    const activePollingToolkitSlugs = pollingToolkitSlugs.filter(
      (toolkitSlug) =>
        connections.some(
          (integration) =>
            integration.toolkitSlug === toolkitSlug &&
            integration.connectionStatus === 'connecting',
        ),
    )
    if (activePollingToolkitSlugs.length === 0) {
      return
    }

    const now = Date.now()
    const expiredToolkitSlugs = new Set(
      activePollingToolkitSlugs.filter((toolkitSlug) => {
        const startedAt =
          pollingStartedAtByToolkitRef.current.get(toolkitSlug) ?? now
        pollingStartedAtByToolkitRef.current.set(toolkitSlug, startedAt)
        return now - startedAt >= CONNECTION_POLL_TIMEOUT_MS
      }),
    )
    if (expiredToolkitSlugs.size > 0) {
      const nextConnections = connections.map((integration) =>
        expiredToolkitSlugs.has(integration.toolkitSlug)
          ? { ...integration, connectionStatus: 'expired' as const }
          : integration,
      )
      commitConnections(nextConnections)
      configureConnectionPolling(nextConnections)
      return
    }

    const nextTimeoutMs = Math.min(
      ...activePollingToolkitSlugs.map((toolkitSlug) => {
        const startedAt =
          pollingStartedAtByToolkitRef.current.get(toolkitSlug) ?? now
        return CONNECTION_POLL_TIMEOUT_MS - (now - startedAt)
      }),
    )
    const timer = window.setTimeout(() => {
      void pollConnections(activePollingToolkitSlugs).finally(() => {
        if (activeRef.current) {
          setPollAttempt((current) => current + 1)
        }
      })
    }, Math.min(CONNECTION_POLL_INTERVAL_MS, nextTimeoutMs))
    return () => window.clearTimeout(timer)
  }, [
    configured,
    busyToolkitSlugs,
    connectionLinkCopyBusy,
    commitConnections,
    configureConnectionPolling,
    connections,
    pollAttempt,
    pollConnections,
    pollingToolkitSlugs,
  ])

  async function handleConnect(integration: ComposioIntegration) {
    const { toolkitSlug } = integration
    if (!configured || !connectionsReady || activeActionsRef.current.has(toolkitSlug)) return
    activeActionsRef.current.add(toolkitSlug)
    connectionGenerationRef.current += 1
    setToolkitBusy(toolkitSlug, true)
    setConnectionLinkCopyState(null)
    setConnectionError('')
    try {
      await window.marble.connectComposioIntegration(toolkitSlug)
      if (!activeRef.current) return
      onConnectionStarted(toolkitSlug)
      const nextConnections = upsertConnection(
        connectionsRef.current,
        connectionsRef.current.find((connection) => connection.toolkitSlug === toolkitSlug && connection.connectionStatus === 'connected')
          ?? { ...integration, connectionStatus: 'connecting' },
      )
      commitConnections(nextConnections)
      configureConnectionPolling(nextConnections, toolkitSlug)
    } catch (connectError) {
      if (!activeRef.current) {
        return
      }
      setConnectionError(
        connectError instanceof Error
          ? connectError.message
          : 'Marble could not start this connection.',
      )
    } finally {
      activeActionsRef.current.delete(toolkitSlug)
      if (activeRef.current) {
        setToolkitBusy(toolkitSlug, false)
      }
    }
  }

  async function handleCopyConnectionLink(toolkitSlug: string) {
    if (!configured) return
    setConnectionLinkCopyState({ toolkitSlug, status: 'copying' })
    try {
      const result = await window.marble.copyComposioConnectionLink(toolkitSlug)
      if (!activeRef.current) {
        return
      }
      if (result.createdNewLink) {
        pollingStartedAtByToolkitRef.current.set(toolkitSlug, Date.now())
      }
      setConnectionLinkCopyState({ toolkitSlug, status: 'copied' })
    } catch {
      if (activeRef.current) {
        setConnectionLinkCopyState({ toolkitSlug, status: 'error' })
      }
    }
  }

  async function handleDisconnect(toolkitSlug: string) {
    if (!configured || activeActionsRef.current.has(toolkitSlug)) return
    activeActionsRef.current.add(toolkitSlug)
    connectionGenerationRef.current += 1
    setToolkitBusy(toolkitSlug, true)
    setConnectionError('')
    try {
      await window.marble.disconnectComposioIntegration(
        toolkitSlug,
      )
      if (!activeRef.current) {
        return
      }
      const nextConnections = connectionsRef.current.filter(
        (integration) => integration.toolkitSlug !== toolkitSlug,
      )
      commitConnections(nextConnections)
      configureConnectionPolling(nextConnections)
    } catch (disconnectError) {
      if (!activeRef.current) {
        return
      }
      setConnectionError(
        disconnectError instanceof Error
          ? disconnectError.message
          : 'Marble could not disconnect this integration.',
      )
    } finally {
      activeActionsRef.current.delete(toolkitSlug)
      if (activeRef.current) {
        setToolkitBusy(toolkitSlug, false)
      }
    }
  }

  return {
    connections, connectionsReady, busyToolkitSlugs, connectionLinkCopyState,
    configured, connectionLinkCopyBusy, connectionError: syncError || connectionError,
    connect: handleConnect, copyLink: handleCopyConnectionLink, disconnect: handleDisconnect,
  }
}
