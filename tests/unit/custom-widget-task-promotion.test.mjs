import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildCustomWidgetTaskPromotion,
  getCustomWidgetTaskContextForFirstFollowUp,
} from '../../src/components/talk-mode/widgets/custom-widget-task-promotion.ts'
import { buildTalkTaskDiscussionHiddenContext } from '../../src/prompts/talk-task-context.ts'
import { TalkTaskContextSchema } from '../../electron/task-context-contract.mjs'

function buildPromotion() {
  return {
    widgetId: 'brevo-emails',
    widgetName: 'Brevo Emails',
    instructions: 'Show recent campaign results.',
    connections: [
      {
        id: 'brevo',
        name: 'Brevo',
        mcpServerName: 'brevo',
      },
    ],
    result: {
      display: 'metrics',
      updatedAt: '2026-08-21T18:00:00.000Z',
      groups: [
        {
          title: 'Waitlist',
          columns: 2,
          metrics: [
            {
              label: 'Sent',
              value: '124',
              detail: null,
              actions: ['View recipients', 'Check delivery gaps'],
            },
            {
              label: 'Clicks',
              value: '21',
              detail: null,
              actions: ['View clicked links', 'Find top clickers'],
            },
          ],
        },
      ],
    },
    selections: [
      { kind: 'metric-value', groupIndex: 0, metricIndex: 1 },
    ],
    history: [
      {
        question: 'How many clicks did the waitlist email get?',
        answer: 'The waitlist email received 21 clicks.',
      },
      {
        question: 'Who clicked it?',
        answer: 'The visible result does not contain recipient identities.',
      },
    ],
  }
}

test('custom widget task promotion copies completed answers without starting a run', () => {
  const ids = ['thread-1', 'message-1', 'run-1', 'message-2', 'run-2']
  const snapshot = buildCustomWidgetTaskPromotion({
    promotion: buildPromotion(),
    appId: 'brevo',
    x: 320,
    y: 180,
    createdAtMs: Date.parse('2026-08-21T18:05:00.000Z'),
    createId: () => ids.shift(),
  })

  assert.equal(snapshot.runs.length, 2)
  assert.equal(snapshot.card.threadRootId, 'thread-1')
  assert.equal(snapshot.card.label, 'Who clicked it?')
  assert.deepEqual(snapshot.card.toolIds, ['brevo'])
  assert.deepEqual(
    snapshot.runs.map((run) => run.prompt),
    ['How many clicks did the waitlist email get?', 'Who clicked it?'],
  )
  assert.ok(snapshot.runs.every((run) => run.status === 'completed'))
  assert.ok(
    snapshot.runs.every((run) =>
      run.events.every((event) => event.type !== 'session.started'),
    ),
  )
  assert.equal(snapshot.runs[0].taskContext.source, 'custom_widget')
  assert.equal(snapshot.runs[0].taskContext.customWidget.widgetName, 'Brevo Emails')
  assert.deepEqual(
    TalkTaskContextSchema.parse(snapshot.runs[0].taskContext),
    snapshot.runs[0].taskContext,
  )
  assert.equal(snapshot.runs[1].taskContext, undefined)
})

test('custom widget task context rejects selections outside its result snapshot', () => {
  const ids = ['thread-1', 'message-1', 'run-1', 'message-2', 'run-2']
  const snapshot = buildCustomWidgetTaskPromotion({
    promotion: buildPromotion(),
    appId: 'brevo',
    x: 320,
    y: 180,
    createdAtMs: Date.parse('2026-08-21T18:05:00.000Z'),
    createId: () => ids.shift(),
  })

  assert.throws(() =>
    TalkTaskContextSchema.parse({
      ...snapshot.runs[0].taskContext,
      customWidget: {
        ...snapshot.runs[0].taskContext.customWidget,
        selections: [
          { kind: 'metric-value', groupIndex: 0, metricIndex: 5 },
        ],
      },
    }),
  )
})

test('custom widget task context adds empty actions to older result snapshots', () => {
  const ids = ['thread-1', 'message-1', 'run-1', 'message-2', 'run-2']
  const snapshot = buildCustomWidgetTaskPromotion({
    promotion: buildPromotion(),
    appId: 'brevo',
    x: 320,
    y: 180,
    createdAtMs: Date.parse('2026-08-21T18:05:00.000Z'),
    createId: () => ids.shift(),
  })
  const olderTaskContext = structuredClone(snapshot.runs[0].taskContext)
  delete olderTaskContext.customWidget.result.groups[0].metrics[0].actions
  olderTaskContext.customWidget.result.groups[0].metrics[1].actions = [
    'Show which links were clicked',
  ]

  const parsedContext = TalkTaskContextSchema.parse(olderTaskContext)

  assert.deepEqual(
    parsedContext.customWidget.result.groups[0].metrics.map(
      (metric) => metric.actions,
    ),
    [[], []],
  )
})

test('custom widget task context accepts Calendar event selections', () => {
  const ids = ['thread-1', 'message-1', 'run-1', 'message-2', 'run-2']
  const snapshot = buildCustomWidgetTaskPromotion({
    promotion: buildPromotion(),
    appId: 'brevo',
    x: 320,
    y: 180,
    createdAtMs: Date.parse('2026-08-21T18:05:00.000Z'),
    createId: () => ids.shift(),
  })
  const context = structuredClone(snapshot.runs[0].taskContext)
  context.customWidget = {
    ...context.customWidget,
      widgetId: 'upcoming-schedule',
      widgetName: 'Upcoming schedule',
      instructions: 'Show upcoming meetings.',
      connections: [
        {
          id: 'google-calendar',
          name: 'Google Calendar',
          mcpServerName: 'google-calendar',
        },
      ],
      result: {
        display: 'calendar',
        updatedAt: '2026-09-01T18:00:00.000Z',
        events: [
          {
            title: 'Product review',
            startsAt: '2026-09-02T14:30:00-07:00',
            endsAt: '2026-09-02T15:30:00-07:00',
            allDay: false,
            location: 'Studio',
            description: null,
            url: null,
          },
        ],
      },
      selections: [{ kind: 'calendar-event', eventIndex: 0 }],
  }

  const parsedContext = TalkTaskContextSchema.parse(context)

  assert.deepEqual(
    parsedContext.customWidget.result.events[0].actions,
    [],
  )
})

test('custom widget context is sent only before the first real task turn', () => {
  const ids = ['thread-1', 'message-1', 'run-1', 'message-2', 'run-2']
  const snapshot = buildCustomWidgetTaskPromotion({
    promotion: buildPromotion(),
    appId: 'brevo',
    x: 320,
    y: 180,
    createdAtMs: Date.parse('2026-08-21T18:05:00.000Z'),
    createId: () => ids.shift(),
  })
  const importedTurns = snapshot.runs.map((run) => ({
    taskContext: run.taskContext,
    events: [],
  }))
  const context = getCustomWidgetTaskContextForFirstFollowUp(importedTurns)

  assert.equal(context, snapshot.runs[0].taskContext)
  assert.match(
    buildTalkTaskDiscussionHiddenContext(context),
    /Widget result snapshot:.*"Clicks","value":"21"/,
  )
  assert.equal(
    getCustomWidgetTaskContextForFirstFollowUp([
      ...importedTurns,
      { events: [{ kind: 'session-started' }] },
    ]),
    null,
  )
})
