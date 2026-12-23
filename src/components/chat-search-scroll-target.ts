import { findChatEventElementByCallId } from './chat-event-anchors'
import type { ChatSearchMatchTarget } from './chat-search'

export function findChatSearchScrollTargetElement({
  scrollArea,
  target,
  turnSelector,
  turnIdAttribute,
}: {
  scrollArea: HTMLElement
  target: ChatSearchMatchTarget
  turnSelector: string
  turnIdAttribute: string
}) {
  const turnElements = Array.from(
    scrollArea.querySelectorAll<HTMLElement>(turnSelector),
  )
  const turnElement = target.turnId
    ? turnElements.find(
        (element) => element.getAttribute(turnIdAttribute) === target.turnId,
      ) ?? null
    : turnElements[0] ?? null

  if (!turnElement) {
    return null
  }

  if (!target.eventCallId) {
    return turnElement
  }

  return findChatEventElementByCallId(turnElement, target.eventCallId)
}
