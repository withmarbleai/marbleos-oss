import { z } from 'zod'

export const TalkModeAttachedFileSchema = z.object({
  fileName: z.string(),
  relativePath: z.string(),
  type: z.enum(['file', 'directory']).optional(),
  mimeType: z.string().optional(),
  size: z.number().optional(),
})

export const TalkModeAttachmentSchema = z
  .object({
    id: z.string(),
    displayName: z.string(),
    mimeType: z.string(),
    byteSize: z.number(),
    createdAt: z.string(),
    source: z.literal('pasted-chat-image'),
  })
  .strict()

export const TalkModeTaskToolSchema = z.object({
  id: z.string(),
  name: z.string(),
})

export const TalkModeTaskSchema = z.object({
  label: z.string(),
  summary: z.string(),
  prompt: z.string(),
  tools: z.array(TalkModeTaskToolSchema),
  attachedFiles: z.array(TalkModeAttachedFileSchema),
  attachments: z.array(TalkModeAttachmentSchema).optional(),
  requestedSkillNames: z.array(z.string()).optional(),
})

export const TALK_MODE_TASK_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    label: { type: 'string' },
    summary: { type: 'string' },
    prompt: { type: 'string' },
    tools: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
        },
        required: ['id', 'name'],
        propertyOrdering: ['id', 'name'],
      },
    },
    attachedFiles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          fileName: { type: 'string' },
          relativePath: { type: 'string' },
          type: { type: 'string' },
          mimeType: { type: 'string' },
          size: { type: 'number' },
        },
        required: ['fileName', 'relativePath', 'type'],
        propertyOrdering: [
          'fileName',
          'relativePath',
          'type',
          'mimeType',
          'size',
        ],
      },
    },
  },
  required: ['label', 'summary', 'prompt', 'tools', 'attachedFiles'],
  propertyOrdering: ['label', 'summary', 'prompt', 'tools', 'attachedFiles'],
}
