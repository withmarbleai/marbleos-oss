import assert from 'node:assert/strict'
import test from 'node:test'

import { getWorkflowToolbarFallbackDescription } from '../../src/components/workflow-toolbar-tooltips.ts'

test('workflow toolbar fallback descriptions cover app rail groups', () => {
  const expectedDescriptionsByGroup = new Map([
    ['__builtin_sheets', 'Analyzes spreadsheet data.'],
    ['__builtin_svg', 'Shows tradeoffs visually.'],
    ['slack', 'Searches team messages.'],
    ['notion', 'Uses workspace notes.'],
    ['google_docs', 'Drafts documents.'],
    ['google_slides', 'Builds presentations.'],
    ['curated_app_pinterest', 'Finds visual inspiration.'],
    ['curated_app_linkedin', 'Finds professional leads.'],
  ])

  for (const [id, expectedDescription] of expectedDescriptionsByGroup) {
    assert.equal(
      getWorkflowToolbarFallbackDescription({ id, name: id }),
      expectedDescription,
      id,
    )
  }
})

test('workflow toolbar fallback descriptions infer obvious app names', () => {
  assert.equal(
    getWorkflowToolbarFallbackDescription({
      id: 'unknown_slack_connector',
      name: 'Slack',
    }),
    'Searches team messages.',
  )
  assert.equal(
    getWorkflowToolbarFallbackDescription({
      id: 'unknown_docs_connector',
      name: 'Google Docs',
    }),
    'Drafts documents.',
  )
})
