import { useCallback, useEffect, useRef, useState } from 'react'
import { getComposioIntegrationsFromConnectionStates } from './composio-static-catalog'
import { subscribeToComposioStartupSync } from './integration-picker-model'

const EMPTY_COMPOSIO_CONNECTIONS: ComposioIntegration[] = []

export function useComposioConnections(configured: boolean) {
  const revisionRef = useRef(0)
  const [connections, setConnections] = useState<ComposioIntegration[] | null>(null)
  const [syncError, setSyncError] = useState('')
  const commitConnections = useCallback((next: ComposioIntegration[]) => {
    revisionRef.current += 1
    setConnections(next)
    setSyncError('')
  }, [])

  useEffect(() => {
    if (!configured) return

    function reportConnectionSyncError(error: unknown) {
      setSyncError(error instanceof Error ? error.message : String(error))
      setConnections(null)
    }

    async function applyStartupSync(result: ComposioStartupSyncEvent) {
      const currentRevision = ++revisionRef.current
      if (result.error) {
        reportConnectionSyncError(new Error(result.error))
        return
      }
      try {
        const connections = await getComposioIntegrationsFromConnectionStates(
          result.connections,
          window.marble.readComposioIntegration,
        )
        if (revisionRef.current === currentRevision) {
          commitConnections(connections)
        }
      } catch (error) {
        if (revisionRef.current === currentRevision) reportConnectionSyncError(error)
      }
    }

    const unsubscribe = subscribeToComposioStartupSync(
      window.marble,
      applyStartupSync,
      reportConnectionSyncError,
    )

    return () => {
      revisionRef.current += 1
      unsubscribe()
      setConnections(null)
      setSyncError('')
    }
  }, [configured, commitConnections])

  return {
    connections: configured && connections ? connections : EMPTY_COMPOSIO_CONNECTIONS,
    connectionsReady: !configured || connections !== null,
    syncError: configured ? syncError : '',
    commitConnections,
  }
}
