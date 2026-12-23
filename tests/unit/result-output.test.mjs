import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildClipboardTextFromAssistantMessages,
  buildVisibleTextFromAssistantMessages,
  chooseCompletedAssistantMessageText,
  hasCompleteResultOutput,
  markdownToVisibleText,
  normalizeAssistantMarkdown,
  splitResultOutputChunks,
  stripResultOutputMarkup,
} from '../../shared/result-output.js'

test('result output parser splits one tagged chunk', () => {
  assert.deepEqual(
    splitResultOutputChunks('Intro <result_output>read this</result_output> outro'),
    [
      { kind: 'text', text: 'Intro ' },
      { kind: 'result_output', text: 'read this' },
      { kind: 'text', text: ' outro' },
    ],
  )
})

test('visible text joins multiple result chunks across a turn', () => {
  assert.equal(
    buildVisibleTextFromAssistantMessages([
      {
        message: '<result_output>First important output.</result_output>',
        running: false,
      },
      { message: 'Tool narration', running: false },
      {
        message: '<result_output>Second important output.</result_output>',
        running: false,
      },
    ]),
    'First important output.\n\nSecond important output.',
  )
})

test('visible text uses visible markdown link labels in result chunks', () => {
  assert.equal(
    buildVisibleTextFromAssistantMessages([
      {
        message:
          '<result_output>You can check it here: [updated image](marble-output/white-bed.png)</result_output>',
        running: false,
      },
    ]),
    'You can check it here: updated image',
  )
})

test('visible text fallback uses visible markdown link labels', () => {
  assert.equal(
    buildVisibleTextFromAssistantMessages([
      {
        message: 'You can check it here: [updated image](marble-output/white-bed.png)',
        running: false,
      },
    ]),
    'You can check it here: updated image',
  )
})

test('markdown visible text keeps labels and drops reference definitions', () => {
  assert.equal(
    markdownToVisibleText('Open [the report][report].\n\n[report]: docs/report.md'),
    'Open the report.',
  )
})

test('visible text strips markdown formatting and bare links', () => {
  assert.equal(
    buildVisibleTextFromAssistantMessages([
      {
        message:
          '<result_output># Done\n\n- **Saved** [the file](marble-output/report.pdf)\n- https://example.com/raw</result_output>',
        running: false,
      },
    ]),
    'Done\n\nSaved the file',
  )
})

test('clipboard text preserves ordered and unordered list markers', () => {
  assert.equal(
    buildClipboardTextFromAssistantMessages([
      {
        message: [
          '<result_output>A better plan is:',
          '',
          '1. **Find viral accounts first.** Use broad discovery.',
          '2. Measure each account\'s outliers.',
          '',
          '- Find hashtags and profiles',
          '- Pull posts and Reels',
          '</result_output>',
        ].join('\n'),
        running: false,
      },
    ]),
    [
      'A better plan is:',
      '',
      '1. Find viral accounts first. Use broad discovery.',
      '2. Measure each account\'s outliers.',
      '',
      '- Find hashtags and profiles',
      '- Pull posts and Reels',
    ].join('\n'),
  )
})

test('clipboard text preserves Markdown link labels and targets', () => {
  assert.equal(
    buildClipboardTextFromAssistantMessages([
      {
        message:
          '<result_output>Read the [Inc. interview](https://example.com/interview).</result_output>',
        running: false,
      },
    ]),
    'Read the [Inc. interview](https://example.com/interview).',
  )
})

test('clipboard text preserves web citation links shown in the response', () => {
  const message =
    '<result_output>Verified source.\uE200cite\uE202https://example.com/source\uE201</result_output>'

  assert.equal(
    normalizeAssistantMarkdown(message),
    '<result_output>Verified source. [1](https://example.com/source)</result_output>',
  )
  assert.equal(
    buildClipboardTextFromAssistantMessages([{ message, running: false }]),
    'Verified source. [1](https://example.com/source)',
  )
})

test('clipboard text preserves literal command and filename characters', () => {
  assert.equal(
    buildClipboardTextFromAssistantMessages([
      {
        message:
          '<result_output>Run `cat app_log.txt | grep request_id` and open <https://example.com/docs>.</result_output>',
        running: false,
      },
    ]),
    'Run cat app_log.txt | grep request_id and open [https://example.com/docs](https://example.com/docs).',
  )
})

test('visible text falls back to the last completed assistant message', () => {
  assert.equal(
    buildVisibleTextFromAssistantMessages([
      { message: 'Earlier answer', running: false },
      { message: 'Still streaming', running: true },
      { message: 'Final answer', running: false },
    ]),
    'Final answer',
  )
})

test('incomplete result tag is not read as result output', () => {
  assert.equal(
    buildVisibleTextFromAssistantMessages([
      { message: 'Before <result_output>unfinished result', running: false },
    ]),
    'Before unfinished result',
  )
})

test('result output tag literals are removed from visible text', () => {
  assert.equal(
    stripResultOutputMarkup('A <result_output>tagged</result_output> answer'),
    'A tagged answer',
  )
})

test('result output detector requires a complete tagged chunk', () => {
  assert.equal(hasCompleteResultOutput('<result_output>ready</result_output>'), true)
  assert.equal(hasCompleteResultOutput('<result_output>unfinished'), false)
})

test('completed assistant text preserves matching streamed result tags', () => {
  const streamed =
    'Done.\n\n<result_output>You can check it here: [updated image](marble-output/white-bed.png)</result_output>'
  const completed =
    'Done.\n\nYou can check it here: [updated image](marble-output/white-bed.png)'

  assert.equal(chooseCompletedAssistantMessageText(streamed, completed), streamed)
})

test('completed assistant text wins when it has result tags', () => {
  const streamed = 'Done.\n\nYou can check it here: updated image'
  const completed = '<result_output>Done.\n\nYou can check it here: updated image</result_output>'

  assert.equal(chooseCompletedAssistantMessageText(streamed, completed), completed)
})

test('completed assistant text wins when visible content differs', () => {
  const streamed = '<result_output>The draft is saved.</result_output>'
  const completed = 'The final report is saved.'

  assert.equal(chooseCompletedAssistantMessageText(streamed, completed), completed)
})

test('completed assistant text stays authoritative without streamed result tags', () => {
  assert.equal(chooseCompletedAssistantMessageText('Plain streamed text', ''), '')
})
