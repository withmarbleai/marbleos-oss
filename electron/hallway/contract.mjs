import { z } from 'zod'
import { TalkTaskContextSchema } from '../task-context-contract.mjs'
import {
  TALK_MODE_TASK_RESPONSE_SCHEMA,
  TalkModeTaskSchema,
} from '../talk-task-contract.mjs'

export const HALLWAY_INTENTION_STATUSES = ['held', 'done']
export const HALLWAY_INTENTION_EXECUTION_STATUSES = ['doing', 'found', 'failed']
export const HALLWAY_MOVE_STATUSES = ['pending', 'running', 'completed', 'failed']
export const HALLWAY_JSON_PATCH_OPS = ['add', 'replace', 'remove']
export const HALLWAY_REPLY_PATCH_REPLACE_FIELDS = [
  'title',
  'dueText',
  'holdingNote',
  'details',
]
export const HALLWAY_PATCH_REPLACE_FIELDS = [
  ...HALLWAY_REPLY_PATCH_REPLACE_FIELDS,
  'execution',
]

export const HallwayIntentionExecutionSchema = z.object({
  status: z.enum(HALLWAY_INTENTION_EXECUTION_STATUSES),
  taskCardId: z.string().optional(),
  threadRootId: z.string().optional(),
  doingSummary: z.string().optional(),
  foundSummary: z.string().optional(),
  resultViewedAt: z.string().optional(),
})

export const HallwayMoveSchema = z.object({
  id: z.string(),
  label: z.string(),
  status: z.enum(HALLWAY_MOVE_STATUSES),
  taskCardId: z.string().optional(),
  threadRootId: z.string().optional(),
  doingSummary: z.string().optional(),
  resultSummary: z.string().optional(),
  resultText: z.string().optional(),
  completedAt: z.string().optional(),
  resultViewedAt: z.string().optional(),
})

export const HallwayTaskDraftSchema = TalkModeTaskSchema

export const HallwayIntentionSchema = z.object({
  id: z.string(),
  title: z.string(),
  dueText: z.string(),
  firstMove: z.string(),
  holdingNote: z.string(),
  details: z.array(z.string()),
  status: z.enum(HALLWAY_INTENTION_STATUSES),
  moves: z.array(HallwayMoveSchema),
  taskDraft: HallwayTaskDraftSchema.optional(),
  taskContext: TalkTaskContextSchema.optional(),
  execution: HallwayIntentionExecutionSchema.optional(),
})

export const HallwayIntentionsDocumentSchema = z.object({
  intentionsById: z.record(z.string(), HallwayIntentionSchema),
  intentionOrder: z.array(z.string()),
})

export const HallwayJsonPatchOperationSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('add'),
    path: z.string(),
    value: z.unknown(),
  }),
  z.object({
    op: z.literal('replace'),
    path: z.string(),
    value: z.unknown(),
  }),
  z.object({
    op: z.literal('remove'),
    path: z.string(),
  }),
])

export const HALLWAY_REPLY_PATCH_VALUE_RESPONSE_SCHEMA = {
  anyOf: [
    { type: 'string' },
    {
      type: 'object',
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        dueText: { type: 'string' },
        firstMove: { type: 'string' },
        holdingNote: { type: 'string' },
        details: {
          type: 'array',
          items: { type: 'string' },
        },
        status: { type: 'string', enum: ['held'] },
        moves: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              status: { type: 'string', enum: HALLWAY_MOVE_STATUSES },
              taskCardId: { type: 'string' },
              threadRootId: { type: 'string' },
              doingSummary: { type: 'string' },
              resultSummary: { type: 'string' },
              resultText: { type: 'string' },
              completedAt: { type: 'string' },
              resultViewedAt: { type: 'string' },
            },
            required: ['id', 'label', 'status'],
            propertyOrdering: [
              'id',
              'label',
              'status',
              'taskCardId',
              'threadRootId',
              'doingSummary',
              'resultSummary',
              'resultText',
              'completedAt',
              'resultViewedAt',
            ],
          },
        },
        taskDraft: TALK_MODE_TASK_RESPONSE_SCHEMA,
        execution: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              enum: HALLWAY_INTENTION_EXECUTION_STATUSES,
            },
            taskCardId: { type: 'string' },
            threadRootId: { type: 'string' },
            doingSummary: { type: 'string' },
            foundSummary: { type: 'string' },
            resultViewedAt: { type: 'string' },
          },
          required: ['status'],
          propertyOrdering: [
            'status',
            'taskCardId',
            'threadRootId',
            'doingSummary',
            'foundSummary',
            'resultViewedAt',
          ],
        },
      },
      required: [
        'id',
        'title',
        'dueText',
        'firstMove',
        'holdingNote',
        'details',
        'status',
      ],
      propertyOrdering: [
        'id',
        'title',
        'dueText',
        'firstMove',
        'holdingNote',
        'details',
        'status',
        'moves',
        'taskDraft',
      ],
    },
    {
      type: 'array',
      items: { type: 'string' },
    },
  ],
}

export const HALLWAY_REPLY_PATCH_ADD_OPERATION_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    op: { type: 'string', enum: ['add'] },
    path: { type: 'string' },
    value: HALLWAY_REPLY_PATCH_VALUE_RESPONSE_SCHEMA,
  },
  required: ['op', 'path', 'value'],
  propertyOrdering: ['op', 'path', 'value'],
}

export const HALLWAY_REPLY_PATCH_REPLACE_OPERATION_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    op: { type: 'string', enum: ['replace'] },
    path: { type: 'string' },
    value: HALLWAY_REPLY_PATCH_VALUE_RESPONSE_SCHEMA,
  },
  required: ['op', 'path', 'value'],
  propertyOrdering: ['op', 'path', 'value'],
}

export const HALLWAY_REPLY_PATCH_REMOVE_OPERATION_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    op: { type: 'string', enum: ['remove'] },
    path: { type: 'string' },
  },
  required: ['op', 'path'],
  propertyOrdering: ['op', 'path'],
}

export const HALLWAY_REPLY_PATCH_OPERATION_RESPONSE_SCHEMA = {
  anyOf: [
    HALLWAY_REPLY_PATCH_ADD_OPERATION_RESPONSE_SCHEMA,
    HALLWAY_REPLY_PATCH_REPLACE_OPERATION_RESPONSE_SCHEMA,
    HALLWAY_REPLY_PATCH_REMOVE_OPERATION_RESPONSE_SCHEMA,
  ],
}

export function buildHallwayReplyPatchOperationResponseSchema(intentionIds = []) {
  const replacePaths = intentionIds.flatMap((intentionId) =>
    HALLWAY_REPLY_PATCH_REPLACE_FIELDS.map(
      (field) => `/intentionsById/${intentionId}/${field}`,
    ),
  )
  const operationSchemas = [HALLWAY_REPLY_PATCH_ADD_OPERATION_RESPONSE_SCHEMA]

  if (replacePaths.length > 0) {
    operationSchemas.push({
      ...HALLWAY_REPLY_PATCH_REPLACE_OPERATION_RESPONSE_SCHEMA,
      properties: {
        ...HALLWAY_REPLY_PATCH_REPLACE_OPERATION_RESPONSE_SCHEMA.properties,
        path: { type: 'string', enum: replacePaths },
      },
    })
  }

  operationSchemas.push(HALLWAY_REPLY_PATCH_REMOVE_OPERATION_RESPONSE_SCHEMA)

  return { anyOf: operationSchemas }
}
