import { chooseCompletedAssistantMessageText } from '../../shared/result-output.js'
import {
  appendReasoningSummaryDelta,
  readReasoningSummary,
} from './reasoning-summary.ts'

export type LiveAssistantMessage = {
  itemId: string
  message: string
}

export type LiveReasoningSummary = {
  itemId: string
  summary: string[]
}

export type LiveAgentItems = {
  assistantMessage: LiveAssistantMessage | null
  reasoningSummary: LiveReasoningSummary | null
}

type LiveAgentItemsListener = () => void
type ScheduleFrame = (callback: () => void) => void

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readAgentOutputMethod(event: AgentStreamEvent) {
  if (event.type !== 'agent.output' || !isRecord(event.parsed)) {
    return null
  }

  return typeof event.parsed.method === 'string' ? event.parsed.method : null
}

function readAgentOutputParams(event: AgentStreamEvent) {
  if (event.type !== 'agent.output' || !isRecord(event.parsed)) {
    return null
  }

  return isRecord(event.parsed.params) ? event.parsed.params : null
}

export function isAssistantMessageDeltaEvent(event: AgentStreamEvent) {
  return readAgentOutputMethod(event) === 'item/agentMessage/delta'
}

export function isReasoningSummaryDeltaEvent(event: AgentStreamEvent) {
  return readAgentOutputMethod(event) === 'item/reasoning/summaryTextDelta'
}

export function getRunArrayUpdatesForEvent(
  event: AgentStreamEvent,
  talkSurfaceVisible: boolean,
) {
  if (
    !isAssistantMessageDeltaEvent(event) &&
    !isReasoningSummaryDeltaEvent(event)
  ) {
    return { updateRuns: true, updateTalkRuns: true }
  }

  return {
    updateRuns: !talkSurfaceVisible,
    updateTalkRuns: false,
  }
}

export class LiveAgentItemsStore {
  private readonly items = new Map<string, LiveAgentItems>()
  private readonly listeners = new Map<string, Set<LiveAgentItemsListener>>()
  private readonly scheduledRunIds = new Set<string>()
  private readonly scheduleFrame: ScheduleFrame

  constructor(scheduleFrame: ScheduleFrame) {
    this.scheduleFrame = scheduleFrame
  }

  getSnapshot(runId: string | null) {
    return runId ? this.items.get(runId) ?? null : null
  }

  subscribe(runId: string | null, listener: LiveAgentItemsListener) {
    if (!runId) {
      return () => undefined
    }

    const runListeners = this.listeners.get(runId) ?? new Set()
    runListeners.add(listener)
    this.listeners.set(runId, runListeners)

    return () => {
      runListeners.delete(listener)
      if (runListeners.size === 0) {
        this.listeners.delete(runId)
      }
    }
  }

  getEventForRunState(runId: string, event: AgentStreamEvent) {
    const method = readAgentOutputMethod(event)
    const params = readAgentOutputParams(event)
    if (
      method !== 'item/completed' ||
      !params ||
      !isRecord(params.item) ||
      params.item.type !== 'agentMessage'
    ) {
      return event
    }

    const itemId = typeof params.item.id === 'string' ? params.item.id.trim() : ''
    const current = this.items.get(runId)?.assistantMessage
    if (!itemId || current?.itemId !== itemId) {
      return event
    }

    const completedMessage = typeof params.item.text === 'string' ? params.item.text : ''
    const mergedMessage = chooseCompletedAssistantMessageText(
      current.message,
      completedMessage,
    )
    if (mergedMessage === completedMessage || event.type !== 'agent.output') {
      return event
    }

    return {
      ...event,
      parsed: {
        ...(isRecord(event.parsed) ? event.parsed : {}),
        params: {
          ...params,
          item: {
            ...params.item,
            text: mergedMessage,
          },
        },
      },
    }
  }

  applyEvent(runId: string, event: AgentStreamEvent) {
    const method = readAgentOutputMethod(event)
    const params = readAgentOutputParams(event)

    if (method === 'item/agentMessage/delta' && params) {
      const itemId = typeof params.itemId === 'string' ? params.itemId.trim() : ''
      const delta = typeof params.delta === 'string' ? params.delta : ''
      if (!itemId || !delta) {
        return
      }

      const runItems = this.items.get(runId)
      const current = runItems?.assistantMessage
      const message = current?.itemId === itemId
        ? current.message + delta
        : delta
      this.items.set(runId, {
        assistantMessage: { itemId, message },
        reasoningSummary: runItems?.reasoningSummary ?? null,
      })
      this.scheduleNotification(runId)
      return
    }

    if (method === 'item/reasoning/summaryTextDelta' && params) {
      const itemId = typeof params.itemId === 'string' ? params.itemId.trim() : ''
      const summaryIndex = params.summaryIndex
      const delta = typeof params.delta === 'string' ? params.delta : null
      if (
        !itemId ||
        typeof summaryIndex !== 'number' ||
        !Number.isInteger(summaryIndex) ||
        summaryIndex < 0 ||
        delta === null
      ) {
        return
      }

      const runItems = this.items.get(runId)
      const current = runItems?.reasoningSummary
      const summary = current?.itemId === itemId ? current.summary : []
      this.items.set(runId, {
        assistantMessage: runItems?.assistantMessage ?? null,
        reasoningSummary: {
          itemId,
          summary: appendReasoningSummaryDelta(summary, summaryIndex, delta),
        },
      })
      this.scheduleNotification(runId)
      return
    }

    if (
      (method === 'item/started' || method === 'item/updated') &&
      params &&
      isRecord(params.item) &&
      params.item.type === 'agentMessage'
    ) {
      const itemId = typeof params.item.id === 'string' ? params.item.id.trim() : ''
      if (!itemId) {
        return
      }

      const runItems = this.items.get(runId)
      this.items.set(runId, {
        assistantMessage: {
          itemId,
          message: typeof params.item.text === 'string' ? params.item.text : '',
        },
        reasoningSummary: runItems?.reasoningSummary ?? null,
      })
      return
    }

    if (
      (method === 'item/started' || method === 'item/updated') &&
      params &&
      isRecord(params.item) &&
      params.item.type === 'reasoning'
    ) {
      const itemId = typeof params.item.id === 'string' ? params.item.id.trim() : ''
      if (!itemId) {
        return
      }

      const runItems = this.items.get(runId)
      this.items.set(runId, {
        assistantMessage: runItems?.assistantMessage ?? null,
        reasoningSummary: {
          itemId,
          summary: readReasoningSummary(params.item.summary),
        },
      })
      return
    }

    if (
      method === 'item/completed' &&
      params &&
      isRecord(params.item) &&
      params.item.type === 'agentMessage'
    ) {
      const itemId = typeof params.item.id === 'string' ? params.item.id.trim() : ''
      const runItems = this.items.get(runId)
      const current = runItems?.assistantMessage
      if (itemId && runItems && current?.itemId === itemId) {
        if (runItems.reasoningSummary) {
          this.items.set(runId, {
            assistantMessage: null,
            reasoningSummary: runItems.reasoningSummary,
          })
        } else {
          this.items.delete(runId)
        }
      }
      return
    }

    if (
      method === 'item/completed' &&
      params &&
      isRecord(params.item) &&
      params.item.type === 'reasoning'
    ) {
      const itemId = typeof params.item.id === 'string' ? params.item.id.trim() : ''
      const runItems = this.items.get(runId)
      if (itemId && runItems?.reasoningSummary?.itemId === itemId) {
        if (runItems.assistantMessage) {
          this.items.set(runId, {
            assistantMessage: runItems.assistantMessage,
            reasoningSummary: null,
          })
        } else {
          this.items.delete(runId)
        }
      }
      return
    }

    if (event.type === 'session.complete' || event.type === 'session.error') {
      this.items.delete(runId)
    }
  }

  clearAll() {
    const runIds = [...this.items.keys()]
    this.items.clear()
    for (const runId of runIds) {
      this.scheduleNotification(runId)
    }
  }

  private scheduleNotification(runId: string) {
    if (!this.listeners.has(runId) || this.scheduledRunIds.has(runId)) {
      return
    }

    this.scheduledRunIds.add(runId)
    this.scheduleFrame(() => {
      this.scheduledRunIds.delete(runId)
      for (const listener of this.listeners.get(runId) ?? []) {
        listener()
      }
    })
  }
}

export const liveAgentItemsStore = new LiveAgentItemsStore((callback) => {
  window.requestAnimationFrame(callback)
})
