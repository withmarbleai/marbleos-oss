import assert from 'node:assert/strict'
import test from 'node:test'

import {
  MAX_BROWSER_SCRIPT_DIAGNOSTIC_EVENTS,
  createBrowserScriptDiagnosticLimiter,
} from '../../electron/browser-script-diagnostics.mjs'

test('browser script diagnostics are capped at 1000 events', () => {
  const limiter = createBrowserScriptDiagnosticLimiter()

  for (let index = 0; index < MAX_BROWSER_SCRIPT_DIAGNOSTIC_EVENTS; index += 1) {
    assert.equal(limiter.tryReserveEvent(), true)
  }

  assert.equal(limiter.getCount(), MAX_BROWSER_SCRIPT_DIAGNOSTIC_EVENTS)
  assert.equal(limiter.isTruncated(), false)
  assert.equal(limiter.tryReserveEvent(), false)
  assert.equal(limiter.getCount(), MAX_BROWSER_SCRIPT_DIAGNOSTIC_EVENTS)
  assert.equal(limiter.isTruncated(), true)
})
