import assert from 'node:assert/strict'
import test from 'node:test'

import {
  TALK_MODE_REPLY_SYSTEM_PROMPT,
  formatTalkExecutionToolForPrompt,
} from '../../electron/prompts/talk-mode-prompts.mjs'

test('Talk reply prompt keeps execution behind runnable tasks', () => {
  assert.match(
    TALK_MODE_REPLY_SYSTEM_PROMPT,
    /You cannot call execution tools during this reply\./,
  )
  assert.match(
    TALK_MODE_REPLY_SYSTEM_PROMPT,
    /tools describe what Marble can do after the user runs a task\./,
  )
  assert.match(
    TALK_MODE_REPLY_SYSTEM_PROMPT,
    /Never mention AI providers, Codex, agents, MCP, tool access, model boundaries/,
  )
  assert.match(
    TALK_MODE_REPLY_SYSTEM_PROMPT,
    /Do not copy execution-tool names into task\.tools\./,
  )
  assert.match(
    TALK_MODE_REPLY_SYSTEM_PROMPT,
    /Never imply that tool-based work has started or completed during this reply\./,
  )
})

test('Talk execution tool prompt formatting preserves runtime capability details', () => {
  const tool = {
    serverName: 'playwright',
    serverTitle: 'Playwright',
    name: 'browser_click',
    title: 'Click',
    description: 'Click an element on the current page.',
    inputSchema: {
      type: 'object',
      properties: { element: { type: 'string' } },
    },
    requiresSignIn: true,
  }

  assert.deepEqual(JSON.parse(formatTalkExecutionToolForPrompt(tool)), tool)
})
