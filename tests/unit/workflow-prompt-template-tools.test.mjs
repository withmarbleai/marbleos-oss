import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildWorkflowPromptTemplateUserMessage,
  WORKFLOW_PROMPT_TEMPLATE_SYSTEM_PROMPT,
} from '../../electron/prompts/app-workflow-suggestions-prompts.mjs'

test('prompt-template requests identify tools that are already attached', () => {
  const message = buildWorkflowPromptTemplateUserMessage({
    prompt: 'Fetch my open issues from Linear.',
    attachedToolNames: ['Linear'],
    memoryContext: {
      workspace: {
        text: 'Earlier Marble suggested exporting a CSV file.',
      },
    },
  })

  assert.match(message, /^Attached tools: Linear\n/)
  assert.match(message, /Task prompt:\nFetch my open issues from Linear\.$/)
  assert.doesNotMatch(message, /Connected services:/)
})

test('prompt-template instructions do not replace attached tools with manual inputs', () => {
  assert.match(
    WORKFLOW_PROMPT_TEMPLATE_SYSTEM_PROMPT,
    /Attached tools are already available to the task\./,
  )
  assert.match(
    WORKFLOW_PROMPT_TEMPLATE_SYSTEM_PROMPT,
    /Do not create a control\s+asking for a URL, file, export, credentials, or alternative data source/,
  )
})
