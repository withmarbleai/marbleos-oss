import { z } from 'zod'

export const ComposioToolkitSlugSchema = z.string().regex(/^[a-z0-9_][a-z0-9_-]{0,127}$/)

export const ComposioIntegrationDefinitionSchema = z.object({
  toolkitSlug: ComposioToolkitSlugSchema,
  name: z.string().min(1),
  description: z.string().min(1),
  logoUrl: z.string().url(),
}).strict()

export const ComposioIntegrationDetailSchema = ComposioIntegrationDefinitionSchema.extend({
  auth: z.discriminatedUnion('type', [
    z.object({ type: z.literal('managed') }).strict(),
    z.object({ type: z.literal('credentials'), scheme: z.enum(['API_KEY', 'BASIC']) }).strict(),
  ]),
}).strict()

export function selectComposioAuth(managedSchemes, schemes) {
  if (managedSchemes.length > 0) return { type: 'managed' }
  for (const mode of schemes) {
    const scheme = mode.toUpperCase()
    if (scheme === 'API_KEY') return { type: 'credentials', scheme }
    if (scheme === 'BASIC' || scheme === 'BASIC_AUTH') return { type: 'credentials', scheme: 'BASIC' }
  }
  return null
}
