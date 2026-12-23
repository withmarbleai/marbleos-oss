import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const talkModeSource = readFileSync(
  new URL('../../src/components/talk-mode.tsx', import.meta.url),
  'utf8',
)
const hallwayControllerSource = readFileSync(
  new URL(
    '../../src/components/hallway-mode/use-hallway-controller.ts',
    import.meta.url,
  ),
  'utf8',
)

test('new task discussions receive the earlier active conversation turns', () => {
  assert.equal(
    talkModeSource.match(/priorTurns: historySnapshot/g)?.length,
    2,
  )
  assert.equal(
    hallwayControllerSource.match(/priorTurns: historySnapshot/g)?.length,
    1,
  )
})
