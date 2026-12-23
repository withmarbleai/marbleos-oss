import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildActiveWidgetPreviewToolResponse,
  getEditableWidgetDefinition,
  getVisibleWidgetCaptureRect,
  replaceActiveWidgetDefinition,
  readWidgetPreviewFields,
} from '../../src/components/talk-mode/widgets/custom-widget-builder-tools.ts'

const CURRENT_WIDGET = {
  id: 'widget-1',
  templateId: 'template-1',
  name: 'Campaigns',
  instructions: 'Show campaign performance.',
  connectionIds: ['brevo'],
  display: 'numbers-grid',
  layout: 'numbers-grid',
}

const CONNECTIONS = [{ id: 'brevo', name: 'Brevo', tools: [] }]
test('preview plans derive chart presentation from the active format', () => {
  const fields = [{ label: 'Pageviews' }, { label: 'Downloads' }]
  assert.deepEqual(readWidgetPreviewFields({ fields }, 'line-charts'), fields.map(field => ({ ...field, chart: 'line' })))
  assert.deepEqual(readWidgetPreviewFields({ fields }, 'numbers-grid'), fields.map(field => ({ ...field, chart: null })))
  assert.deepEqual(readWidgetPreviewFields({ fields: fields.slice(0, 1) }, 'bar-chart'), [{ label: 'Pageviews', chart: 'bar' }])
  assert.deepEqual(readWidgetPreviewFields({}, 'numbers-grid'), [])
  assert.throws(() => readWidgetPreviewFields({ fields }, 'bar-chart'))
  assert.throws(() => readWidgetPreviewFields({ fields: [{ label: '' }] }, 'numbers-grid'))
  assert.throws(() => readWidgetPreviewFields({ fields: [{ label: 'Visits', chart: 'line' }] }, 'numbers-grid'))
  assert.throws(() => readWidgetPreviewFields({ fields: 'Visits' }, 'line-charts'))
})
test('builder tools expose only model-editable widget fields', () => {
  assert.deepEqual(getEditableWidgetDefinition(CURRENT_WIDGET), {
    name: 'Campaigns',
    instructions: 'Show campaign performance.',
    connectionIds: ['brevo'],
    display: 'numbers-grid',
    layout: 'numbers-grid',
  })
})

test('replace_active_widget changes editable fields and preserves identity', () => {
  const result = replaceActiveWidgetDefinition(
    CURRENT_WIDGET,
    {
      widget: {
        name: 'Latest campaigns',
        instructions: 'Show the latest four campaigns.',
        connectionIds: ['brevo'],
        display: 'numbers-grid',
        layout: 'numbers-grid',
      },
    },
    CONNECTIONS,
  )

  assert.equal(result.id, CURRENT_WIDGET.id)
  assert.equal(result.templateId, CURRENT_WIDGET.templateId)
  assert.equal(result.name, 'Latest campaigns')
})

test('replace_active_widget can keep an incomplete draft while asking a question', () => {
  const result = replaceActiveWidgetDefinition(
    CURRENT_WIDGET,
    {
      widget: {
        name: 'Campaigns',
        instructions: '',
        connectionIds: [],
        display: 'numbers-grid',
        layout: 'numbers-grid',
      },
    },
    CONNECTIONS,
  )

  assert.equal(result.instructions, '')
  assert.deepEqual(result.connectionIds, [])
})

test('replace_active_widget rejects unavailable connections and invalid layouts', () => {
  assert.throws(
    () =>
      replaceActiveWidgetDefinition(
        CURRENT_WIDGET,
        {
          widget: {
            name: 'Latest campaigns',
            instructions: 'Show campaigns.',
            connectionIds: ['missing'],
            display: 'numbers-grid',
            layout: 'numbers-grid',
          },
        },
        CONNECTIONS,
      ),
    /not available/,
  )
  assert.throws(
    () =>
      replaceActiveWidgetDefinition(
        CURRENT_WIDGET,
        {
          widget: {
            name: 'Latest campaigns',
            instructions: 'Show campaigns.',
            connectionIds: ['brevo'],
            display: 'calendar',
            layout: 'numbers-grid',
          },
        },
        CONNECTIONS,
      ),
    /not valid/,
  )
})

test('preview tool fails when the execution submits no widget result', () => {
  assert.deepEqual(
    buildActiveWidgetPreviewToolResponse({
      result: null,
      assistantMessage: 'Azure requires sign-in.',
    }),
    {
      success: false,
      contentItems: [
        { type: 'inputText', text: 'Azure requires sign-in.' },
      ],
    },
  )

  assert.equal(
    buildActiveWidgetPreviewToolResponse({
      result: {
        display: 'numbers',
        updatedAt: '2026-09-03T20:00:00.000Z',
        groups: [],
      },
      assistantMessage: 'The preview contains current spend figures.',
    }).success,
    true,
  )
})

test('view_active_widget captures the full visible pixel rectangle', () => {
  assert.deepEqual(
    getVisibleWidgetCaptureRect(
      {
        left: 10.25,
        top: 20.5,
        right: 310.75,
        bottom: 260.25,
        width: 300.5,
        height: 239.75,
      },
      { width: 1200, height: 800 },
    ),
    { x: 10, y: 20, width: 301, height: 241 },
  )
  assert.throws(
    () =>
      getVisibleWidgetCaptureRect(
        {
          left: 10,
          top: 20,
          right: 310,
          bottom: 820,
          width: 300,
          height: 800,
        },
        { width: 1200, height: 800 },
      ),
    /full widget preview must be visible/,
  )
})
