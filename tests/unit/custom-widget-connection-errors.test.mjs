import assert from 'node:assert/strict'
import test from 'node:test'

import { buildUnavailableCustomWidgetConnectionMessage } from '../../src/components/talk-mode/widgets/custom-widget-connection-errors.ts'

test('custom widget unavailable connection error names one known connection', () => {
  const message = buildUnavailableCustomWidgetConnectionMessage(
    ['mcp_playwrighta'],
    new Map([['mcp_playwrighta', 'Playwrighta']]),
  )

  assert.equal(
    message,
    'The selected connection "Playwrighta" is no longer available. Reconnect it or choose another connection.',
  )
})

test('custom widget unavailable connection error names every connection', () => {
  const message = buildUnavailableCustomWidgetConnectionMessage(
    ['composio_toolkit_gmail', 'mcp_playwrighta', 'mcp_slack'],
    new Map([
      ['composio_toolkit_gmail', 'Gmail'],
      ['mcp_playwrighta', 'Playwrighta'],
      ['mcp_slack', 'Slack'],
    ]),
  )

  assert.equal(
    message,
    'The selected connections "Gmail", "Playwrighta", and "Slack" are no longer available. Reconnect them or choose other connections.',
  )
})

test('custom widget unavailable connection error identifies an uncached MCP server', () => {
  const message = buildUnavailableCustomWidgetConnectionMessage(
    ['mcp_playwrighta'],
    new Map(),
  )

  assert.match(message ?? '', /"playwrighta"/)
})
