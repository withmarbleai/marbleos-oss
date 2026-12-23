import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import test from 'node:test'

const projectRoot = new URL('../../', import.meta.url)

test('tasks, the widget workshop, and recommendations share conversation UI', async () => {
  const [taskPanel, workshop, recommendations] = await Promise.all([
    readFile(
      new URL('src/components/talk-mode/task-panel.tsx', projectRoot),
      'utf8',
    ),
    readFile(
      new URL(
        'src/components/talk-mode/widgets/custom-feed-widget-workshop.tsx',
        projectRoot,
      ),
      'utf8',
    ),
    readFile(new URL('src/components/talk-mode/widgets/custom-widget-recommendations.tsx', projectRoot), 'utf8'),
  ])

  assert.match(taskPanel, /TalkConversationTurn/)
  assert.match(workshop, /TalkConversationTurn/)
  assert.match(workshop, /TalkComposerTextInput/)
  assert.match(workshop, /inputId="talk-custom-widget-input"/)
  assert.match(workshop, /extractPastedTalkImageFiles/)
  assert.match(recommendations, /TalkConversationTurn/)
  assert.match(recommendations, /TalkComposerTextInput/)
  assert.doesNotMatch(recommendations, /<textarea|RotateCcw/)
})

test('the action-specific widget conversation component is removed', async () => {
  await assert.rejects(
    access(
      new URL(
        'src/components/talk-mode/widgets/custom-widget-conversation.tsx',
        projectRoot,
      ),
    ),
  )
})
