// Chat surfaces scroll to a search match through the data-chat-event-call-id
// attribute that RunEventStream (chat-event-stream.tsx) stamps on each
// rendered assistant-message block.
export function findChatEventElementByCallId(
  container: HTMLElement,
  callId: string,
) {
  return (
    Array.from(
      container.querySelectorAll<HTMLElement>('[data-chat-event-call-id]'),
    ).find((element) => element.dataset.chatEventCallId === callId) ?? null
  )
}
