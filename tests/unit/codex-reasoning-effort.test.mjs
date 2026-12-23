import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import {
  normalizeCodexReasoningEffort,
} from '../../shared/codex-reasoning-effort.js'

test('reasoning keeps its existing shared default and accepted values', () => {
  assert.equal(normalizeCodexReasoningEffort(undefined), 'medium')
  assert.equal(normalizeCodexReasoningEffort('xhigh'), 'xhigh')
  assert.equal(normalizeCodexReasoningEffort('invalid'), 'medium')
})

const source = readFileSync(new URL('../../electron/main.mjs', import.meta.url), 'utf8')
function extractFunction(name) {
  const start = source.search(new RegExp(`^(?:async )?function ${name}\\(`, 'm'))
  assert.ok(start >= 0, `Missing function ${name}`)
  return source.slice(start, source.indexOf('\n}\n', start) + 2)
}

test('task launch uses the saved ChatGPT model, preserves BYOK, and passes the saved effort', () => {
  const start = source.indexOf('const DEFAULT_OPENAI_CODEX_MODEL =')
  const end = source.indexOf('const DEFAULT_CODEX_MODEL_VERBOSITY', start)
  const context = vm.createContext({
    process: { env: {} },
    settings: { reasoningEffort: 'medium' },
    getChatGptSelection: () => ({ model: 'account-model' }),
    buildCodexTomlString: JSON.stringify,
  })
  vm.runInContext(source.slice(start, end) + [
    'resolveChatGptCodexModel',
    'buildCodexModelArgs', 'resolveCodexAppServerModel',
    'isGptAiConnection', 'buildCodexReasoningEffortArgs',
  ].map(extractFunction).join('\n'), context)
  for (const [providerId, model] of [
    ['marble', 'account-model'], ['openai', 'gpt-5.4'],
  ]) {
    assert.equal(context.resolveCodexAppServerModel({ providerId }), model)
    assert.deepEqual(Array.from(context.buildCodexModelArgs({ providerId })), ['-m', model])
    assert.deepEqual(Array.from(context.buildCodexReasoningEffortArgs({ providerId })), [
      '-c', 'model_reasoning_effort="medium"',
    ])
  }
  assert.deepEqual(Array.from(context.buildCodexReasoningEffortArgs({ providerId: 'claude' })), [])
})
