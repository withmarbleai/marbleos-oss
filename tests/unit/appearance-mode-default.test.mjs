import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const mainSource = readFileSync(new URL('../../electron/main.mjs', import.meta.url), 'utf8')

test('new and missing appearance settings default to dark', () => {
  assert.match(mainSource, /const DEFAULT_APPEARANCE_MODE = 'dark'/)
  assert.match(
    mainSource,
    /settings\.appearanceMode = VALID_APPEARANCE_MODES\.includes\(parsed\.appearanceMode\)[\s\S]*?: DEFAULT_APPEARANCE_MODE/,
  )
  assert.match(
    mainSource,
    /settings\.talkTheme = DEFAULT_TALK_THEME\n    settings\.appearanceMode = DEFAULT_APPEARANCE_MODE/,
  )
})
