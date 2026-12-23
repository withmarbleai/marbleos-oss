import assert from 'node:assert/strict'
import test from 'node:test'

import {
  LEGACY_GOOGLE_SEARCH_GROUP_ID,
  NATIVE_WEB_SEARCH_BUILTIN_ID,
  assertNativeWebSearchSupported,
  getCodexWebSearchMode,
  normalizeNativeWebSearchAppId,
  normalizeNativeWebSearchGroupId,
  supportsNativeWebSearch,
} from '../../shared/native-web-search.js'

test('maps the retired Google Search app id to native web search', () => {
  assert.equal(
    normalizeNativeWebSearchGroupId(LEGACY_GOOGLE_SEARCH_GROUP_ID),
    NATIVE_WEB_SEARCH_BUILTIN_ID,
  )
  assert.equal(normalizeNativeWebSearchGroupId(' reddit '), 'reddit')
})

test('maps legacy search inside composite and file-contextualized app ids', () => {
  assert.equal(
    normalizeNativeWebSearchAppId(
      `reddit+${LEGACY_GOOGLE_SEARCH_GROUP_ID}::prospects.csv`,
    ),
    `reddit+${NATIVE_WEB_SEARCH_BUILTIN_ID}::prospects.csv`,
  )
  assert.equal(
    normalizeNativeWebSearchAppId(
      `${LEGACY_GOOGLE_SEARCH_GROUP_ID}+${NATIVE_WEB_SEARCH_BUILTIN_ID}`,
    ),
    NATIVE_WEB_SEARCH_BUILTIN_ID,
  )
})

test('native web search support follows the provider contract', () => {
  assert.equal(supportsNativeWebSearch('marble'), true)
  assert.equal(supportsNativeWebSearch('openai'), true)
  assert.equal(supportsNativeWebSearch('claude'), false)
  assert.equal(supportsNativeWebSearch(null), false)
})

test('Codex web search mode follows provider support', () => {
  assert.equal(getCodexWebSearchMode('marble'), 'live')
  assert.equal(getCodexWebSearchMode('openai'), 'live')
  assert.equal(getCodexWebSearchMode('claude'), 'disabled')
})

test('unsupported providers cannot execute the native search builtin', () => {
  assert.doesNotThrow(() => {
    assertNativeWebSearchSupported([NATIVE_WEB_SEARCH_BUILTIN_ID], 'marble')
  })
  assert.doesNotThrow(() => {
    assertNativeWebSearchSupported([NATIVE_WEB_SEARCH_BUILTIN_ID], 'openai')
  })
  assert.doesNotThrow(() => {
    assertNativeWebSearchSupported(['__builtin_pdf'], 'claude')
  })
  assert.throws(
    () => assertNativeWebSearchSupported([NATIVE_WEB_SEARCH_BUILTIN_ID], 'claude'),
    /Google Search requires a ChatGPT account or an OpenAI API key/,
  )
  assert.throws(
    () =>
      assertNativeWebSearchSupported(
        [normalizeNativeWebSearchGroupId(LEGACY_GOOGLE_SEARCH_GROUP_ID)],
        'claude',
      ),
    /Google Search requires a ChatGPT account or an OpenAI API key/,
  )
})
