import assert from 'node:assert/strict'
import test from 'node:test'

import { parseChangelogMarkdown } from '../../shared/changelog.js'

test('changelog parser extracts a quoted update prompt', () => {
  const parsed = parseChangelogMarkdown(`---
updatePrompt: "Talk mode now keeps task cards scoped to the right workspace."
---

# MarbleOS v0.0.140

- Fixed Talk workspace switching.
`)

  assert.equal(
    parsed.metadata.updatePrompt,
    'Talk mode now keeps task cards scoped to the right workspace.',
  )
  assert.equal(
    parsed.body.trim(),
    '# MarbleOS v0.0.140\n\n- Fixed Talk workspace switching.',
  )
})

test('changelog parser extracts an unquoted update prompt', () => {
  const parsed = parseChangelogMarkdown(`---
updatePrompt: Image refinement now fails earlier with clearer errors.
---
# MarbleOS v0.0.141
`)

  assert.equal(
    parsed.metadata.updatePrompt,
    'Image refinement now fails earlier with clearer errors.',
  )
  assert.equal(parsed.body.trim(), '# MarbleOS v0.0.141')
})

test('changelog parser extracts a single-quoted update prompt', () => {
  const parsed = parseChangelogMarkdown(`---
updatePrompt: 'Marble\\'s update prompt can use single quotes.'
---
# MarbleOS v0.0.142
`)

  assert.equal(
    parsed.metadata.updatePrompt,
    "Marble's update prompt can use single quotes.",
  )
  assert.equal(parsed.body.trim(), '# MarbleOS v0.0.142')
})

test('changelog parser leaves markdown without frontmatter unchanged', () => {
  const markdown = '# MarbleOS v0.0.143\n\nNo frontmatter here.'
  const parsed = parseChangelogMarkdown(markdown)

  assert.equal(parsed.metadata.updatePrompt, null)
  assert.equal(parsed.body, markdown)
})

test('changelog parser ignores an unclosed frontmatter block', () => {
  const markdown = '---\nupdatePrompt: Missing close\n\n# MarbleOS v0.0.144'
  const parsed = parseChangelogMarkdown(markdown)

  assert.equal(parsed.metadata.updatePrompt, null)
  assert.equal(parsed.body, markdown)
})
