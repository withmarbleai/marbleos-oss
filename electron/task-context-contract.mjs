import { z } from 'zod'
import { migrateCustomWidgetSuggestedActions } from '../shared/custom-widget-actions.js'
import {
  MAX_CUSTOM_WIDGET_SELECTIONS,
  CustomFeedWidgetConnectionSchema,
  CustomFeedWidgetResultSchema,
  CustomWidgetSelectionSchema,
  addCustomWidgetSelectionIssues,
} from './custom-feed-widget.mjs'

const TalkTaskCustomWidgetContextSchema = z.preprocess(
  (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return value
    }
    return {
      ...value,
      result: migrateCustomWidgetSuggestedActions(value.result),
    }
  },
  z
    .object({
      widgetId: z.string().trim().min(1).max(200),
      widgetName: z.string().trim().min(1).max(160),
      instructions: z.string().trim().min(1).max(8_000),
      connections: z.array(CustomFeedWidgetConnectionSchema).min(1).max(20),
      result: CustomFeedWidgetResultSchema,
      selections: z
        .array(CustomWidgetSelectionSchema)
        .max(MAX_CUSTOM_WIDGET_SELECTIONS),
    })
    .strict()
    .superRefine((input, context) => {
      addCustomWidgetSelectionIssues(input, context)
    }),
)

export const TalkTaskContextTurnSchema = z.object({
  id: z.string().optional(),
  role: z.enum(['user', 'marble']),
  text: z.string(),
})

export const TalkTaskContextSchema = z.object({
  version: z.literal(1),
  capturedAt: z.string(),
  source: z.enum(['talk', 'holding', 'custom_widget']),
  turns: z.array(TalkTaskContextTurnSchema),
  files: z.array(
    z.object({
      fileName: z.string(),
      relativePath: z.string(),
      type: z.enum(['file', 'directory']).optional(),
      mimeType: z.string().optional(),
      size: z.number().optional(),
    }),
  ),
  tools: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
    }),
  ),
  images: z.array(
    z.object({
      id: z.string(),
      displayName: z.string(),
      mimeType: z.string(),
      byteSize: z.number(),
      createdAt: z.string(),
      source: z.literal('pasted-chat-image'),
    }),
  ),
  selectedTasks: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      summary: z.string().optional(),
      status: z.enum(['running', 'completed', 'failed']),
      startedAgo: z.string().optional(),
      lastUpdatedAgo: z.string().optional(),
      latestAssistantOutput: z.string().optional(),
      artifactPreviews: z
        .array(
          z.object({
            path: z.string(),
            preview: z.string(),
          }),
        )
        .optional(),
    }),
  ),
  holdingIntentionId: z.string().optional(),
  holdingDiscussionId: z.string().optional(),
  customWidget: TalkTaskCustomWidgetContextSchema.optional(),
}).superRefine((contextValue, context) => {
  if (contextValue.source === 'custom_widget' && !contextValue.customWidget) {
    context.addIssue({
      code: 'custom',
      path: ['customWidget'],
      message: 'Custom widget task context is required for this source.',
    })
  }
  if (contextValue.source !== 'custom_widget' && contextValue.customWidget) {
    context.addIssue({
      code: 'custom',
      path: ['customWidget'],
      message: 'Custom widget task context requires the custom widget source.',
    })
  }
})

export function normalizeTalkTaskContext(value) {
  return TalkTaskContextSchema.parse(value)
}
