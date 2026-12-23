import { buildMemoryContextSection } from './marble-memory-prompt.mjs'

export function buildTalkModeConversationContextSections({
  memoryContext,
  history,
}) {
  const sections = []
  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    sections.push(['MARBLE MEMORY:', memorySection].join('\n'))
  }

  if (history.length > 0) {
    sections.push(
      [
        'CONVERSATION SO FAR:',
        ...history.map(
          (turn) => `${turn.role === 'marble' ? 'Marble' : 'User'}: ${turn.text}`,
        ),
      ].join('\n'),
    )
  }

  return sections
}
