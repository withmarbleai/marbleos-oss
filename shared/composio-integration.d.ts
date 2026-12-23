import type { ZodType } from 'zod'

export const ComposioToolkitSlugSchema: ZodType<string>
export const ComposioIntegrationDefinitionSchema: ZodType<ComposioIntegrationDefinition>
export const ComposioIntegrationDetailSchema: ZodType<ComposioIntegrationDetail>
export function selectComposioAuth(
  managedSchemes: string[],
  schemes: string[],
): ComposioIntegrationDetail['auth'] | null
