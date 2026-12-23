import { normalizeTalkTaskContext } from '../task-context-contract.mjs'

function formatTurns(turns) {
  return turns.map(
    (turn) => `${turn.role === 'marble' ? 'Marble' : 'User'}: ${turn.text}`,
  )
}

export function buildTaskContextGenerationSection(value) {
  if (!value) {
    return ''
  }

  const context = normalizeTalkTaskContext(value)
  return [
    'DISCUSSION THAT PRODUCED THIS TASK:',
    ...formatTurns(context.turns),
    '',
    'SELECTED FILES:',
    JSON.stringify(context.files, null, 2),
    '',
    'SELECTED TOOLS:',
    JSON.stringify(context.tools, null, 2),
    '',
    'SELECTED IMAGES:',
    JSON.stringify(context.images, null, 2),
    '',
    'SELECTED TASKS:',
    JSON.stringify(context.selectedTasks, null, 2),
  ].join('\n')
}
