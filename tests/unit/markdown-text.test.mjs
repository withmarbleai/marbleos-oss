import assert from 'node:assert/strict'
import test from 'node:test'

import {
  normalizeMarkdownCopyText,
  normalizeVisibleMarkdownText,
} from '../../shared/markdown-text.js'

test('visible text keeps link labels and removes link targets', () => {
  assert.equal(
    normalizeVisibleMarkdownText(
      [
        'Open [the report](https://example.com/report).',
        'See ![updated image](marble-output/image.png).',
        '<a href="https://example.com">the site</a>',
        'https://example.com/raw',
        'www.example.com/raw',
      ].join('\n'),
    ),
    ['Open the report.', 'See updated image.', 'the site'].join('\n'),
  )
})

test('visible text strips common markdown formatting', () => {
  assert.equal(
    normalizeVisibleMarkdownText(
      [
        '# Heading',
        '',
        '- **First** item',
        '- [ ] `Second` item',
        '1. <strong>Third</strong> item',
        '> Quoted _note_',
        '',
        '| Name | Value |',
        '| --- | --- |',
        '| Alpha | Beta |',
      ].join('\n'),
    ),
    [
      'Heading',
      '',
      'First item',
      'Second item',
      'Third item',
      'Quoted note',
      '',
      'Name Value',
      'Alpha Beta',
    ].join('\n'),
  )
})

test('copy text keeps list markers and Markdown links', () => {
  assert.equal(
    normalizeMarkdownCopyText(
      [
        '1. **First** item',
        '2) [Second](https://example.com/second) item',
        '- `Third` item',
        '* Fourth item',
      ].join('\n'),
    ),
    [
      '1. First item',
      '2) [Second](https://example.com/second) item',
      '- Third item',
      '- Fourth item',
    ].join('\n'),
  )
})

test('copy text keeps visible link text and targets', () => {
  assert.equal(
    normalizeMarkdownCopyText(
      [
        'Open [the **interview**](https://example.com/interview).',
        'Read [the report][report].',
        '<a href="https://example.com/site">the site</a>',
        'https://example.com/raw',
        '',
        '[report]: docs/report.md',
      ].join('\n'),
    ),
    [
      'Open [the interview](https://example.com/interview).',
      'Read [the report](docs/report.md).',
      '[the site](https://example.com/site)',
      'https://example.com/raw',
    ].join('\n'),
  )
})

test('copy text preserves literal code, filenames, and autolinks', () => {
  assert.equal(
    normalizeMarkdownCopyText(
      [
        'Download report_final_v2.pdf and use _carefully_.',
        'Run `cat app_log.txt | grep request_id`.',
        '```sh',
        'echo "**literal**" | tee output_file.txt',
        '```',
        'Open <https://example.com/docs>.',
      ].join('\n'),
    ),
    [
      'Download report_final_v2.pdf and use carefully.',
      'Run cat app_log.txt | grep request_id.',
      'echo "**literal**" | tee output_file.txt',
      'Open [https://example.com/docs](https://example.com/docs).',
    ].join('\n'),
  )
})

test('copy text preserves comparisons and shell redirection', () => {
  assert.equal(
    normalizeMarkdownCopyText(
      [
        'Use x < y and y > z.',
        'Keep the generic type <Result> intact.',
        'Run command < input.txt > output.txt.',
        'Remove <strong>HTML emphasis</strong>.',
      ].join('\n'),
    ),
    [
      'Use x < y and y > z.',
      'Keep the generic type <Result> intact.',
      'Run command < input.txt > output.txt.',
      'Remove HTML emphasis.',
    ].join('\n'),
  )
})

test('copy text only removes pipes from Markdown table rows', () => {
  assert.equal(
    normalizeMarkdownCopyText(
      [
        '| Name | Value |',
        '| --- | --- |',
        '| Alpha | Beta |',
        'cat app.log | grep request_id',
      ].join('\n'),
    ),
    ['Name Value', 'Alpha Beta', 'cat app.log | grep request_id'].join('\n'),
  )
})

test('visible text removes reference definitions and footnotes', () => {
  assert.equal(
    normalizeVisibleMarkdownText(
      [
        'Open [the report][report] with context[^1].',
        '',
        '[report]: docs/report.md',
        '[^1]: Internal citation details.',
      ].join('\n'),
    ),
    'Open the report with context.',
  )
})
