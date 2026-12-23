import assert from 'node:assert/strict'
import test from 'node:test'

import {
  isChatGptUsageLimitTurnError,
} from '../../shared/codex-run-events.js'

test('ChatGPT turn errors identify only the Codex usage limit code', () => {
  assert.equal(
    isChatGptUsageLimitTurnError({ codexErrorInfo: 'usageLimitExceeded' }),
    true,
  )
  assert.equal(isChatGptUsageLimitTurnError({ codexErrorInfo: 'unauthorized' }), false)
  assert.equal(isChatGptUsageLimitTurnError('usageLimitExceeded'), false)
  assert.equal(isChatGptUsageLimitTurnError(null), false)
})

test('plan usage errors distinguish quota from temporary unavailability', () => {
  assert.equal(isChatGptUsageLimitTurnError({ code: 'subscription_sharing_usage_limit_exceeded' }), true)
  assert.equal(isChatGptUsageLimitTurnError({ code: 'subscription_sharing_usage_unavailable' }), false)
})
