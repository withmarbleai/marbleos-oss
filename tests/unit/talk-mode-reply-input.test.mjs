import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildGenerateTalkModeReplyInput,
  getGenerateTalkModeReplyCurrentTask,
} from '../../electron/talk-mode-reply-input.mjs'

test('talk reply main input builder carries selected chat references', () => {
  const currentTask = {
    label: 'Plan outreach',
    summary: 'Draft a next step.',
    prompt: 'Use the selected task output.',
  }
  const selectedChats = [
    {
      id: 'task-card-1',
      label: 'Prior influencer scan',
      summary: 'Collected accounts from TikTok.',
      status: 'completed',
      startedAgo: '5 minutes ago',
      lastUpdatedAgo: '1 minute ago',
      latestAssistantOutput: 'Found 12 promising creators.',
      artifactPreviews: [
        {
          path: 'marble-output/influencers/report.md',
          preview: 'Top creators by audience fit.',
        },
      ],
    },
  ]
  const payload = {
    message: 'Compare this with the selected chat.',
    history: [{ role: 'user', text: 'I need social research.' }],
    currentTask,
    activeCards: [{ cardId: 'task-card-2', label: 'Competitor scan' }],
    selectedChats,
    selectedTools: [{ id: 'curated_app_tiktok_scraper', name: 'TikTok' }],
    availableTools: [{ id: 'curated_app_tiktok_scraper', name: 'TikTok' }],
    executionTools: [
      {
        serverName: 'marble_tools',
        name: 'run_browser_script',
        description: 'Load a page and run browser-side JavaScript.',
      },
    ],
    attachedFiles: [{ fileName: 'brief.md', relativePath: 'brief.md' }],
  }
  const attachmentContextFiles = [
    {
      name: 'pasted-image.png',
      mimeType: 'image/png',
      dataUrl: 'data:image/png;base64,abc',
    },
  ]
  const memoryContext = { global: null, workspace: null }

  const input = buildGenerateTalkModeReplyInput({
    payload,
    currentTask: getGenerateTalkModeReplyCurrentTask(payload),
    attachmentContextFiles,
    workspaceRoot: '/tmp/marble-workspace',
    memoryContext,
  })

  assert.equal(input.message, payload.message)
  assert.equal(input.currentTask, currentTask)
  assert.equal(input.selectedChats, selectedChats)
  assert.equal(input.selectedTools, payload.selectedTools)
  assert.equal(input.availableTools, payload.availableTools)
  assert.equal(input.executionTools, payload.executionTools)
  assert.equal(input.attachedFiles, payload.attachedFiles)
  assert.equal(input.attachmentContextFiles, attachmentContextFiles)
  assert.equal(input.workspaceRoot, '/tmp/marble-workspace')
  assert.equal(input.memoryContext, memoryContext)
})

test('talk reply main input builder defaults missing collection fields to empty arrays', () => {
  const input = buildGenerateTalkModeReplyInput({
    payload: {
      message: 'Hello',
      history: null,
      selectedChats: null,
      selectedTools: null,
    },
    currentTask: null,
    attachmentContextFiles: null,
    workspaceRoot: null,
    memoryContext: null,
  })

  assert.deepEqual(input.history, [])
  assert.deepEqual(input.activeCards, [])
  assert.deepEqual(input.selectedChats, [])
  assert.deepEqual(input.selectedTools, [])
  assert.deepEqual(input.availableTools, [])
  assert.deepEqual(input.executionTools, [])
  assert.deepEqual(input.attachedFiles, [])
  assert.deepEqual(input.attachmentContextFiles, [])
  assert.equal(input.workspaceRoot, '')
  assert.equal(input.holdingEnabled, false)
  assert.equal(input.activeHoldingContext, null)
})
