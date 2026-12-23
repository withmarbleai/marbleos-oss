import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const talkModeSource = fs.readFileSync(
  new URL('../../src/components/talk-mode.tsx', import.meta.url),
  'utf8',
)

test('opening a Talk search result preserves an existing task draft', () => {
  const effectStart = talkModeSource.indexOf(
    'const targetCardId = openTaskCardId?.trim()',
  )
  const effectEnd = talkModeSource.indexOf('useEffect(() => {', effectStart)
  assert.notEqual(effectStart, -1)
  assert.notEqual(effectEnd, -1)

  const searchOpenEffect = talkModeSource.slice(effectStart, effectEnd)
  assert.match(searchOpenEffect, /if \(task\)/)
  assert.match(searchOpenEffect, /Task draft kept while searched task chat opened/)
  assert.doesNotMatch(searchOpenEffect, /setTask\(null\)/)
  assert.doesNotMatch(searchOpenEffect, /clearDraftTaskPromptDocument\(\)/)
})
