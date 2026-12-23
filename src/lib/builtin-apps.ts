export type BuiltinAppExample = {
  label: string
  prompt: string
}

export type BuiltinAppCapability = {
  displayName: string
  description: string
  examples: BuiltinAppExample[]
}

export type BuiltinAppDefinition = {
  id: string
  name: string
  iconPath: string
  color: string
  legacyToolNames: string[]
  runtime: {
    mode: 'provider' | 'postprocess_pdf' | 'structured-data' | 'prompt'
    outputFileName?: string
    intermediateSourceFileName?: string
  }
  capabilities: BuiltinAppCapability[]
}

type BuiltinAppsManifestModule = {
  listBuiltinAppDefinitions: () => BuiltinAppDefinition[]
  getBuiltinAppDefinition: (groupId: string) => BuiltinAppDefinition | null
  isBuiltinAppId: (groupId: string) => boolean
  listLegacyBuiltinPromptAliases: () => Array<{
    legacyToolName: string
    replacement: string
    groupId: string
  }>
}

// @ts-expect-error The shared builtin registry lives in electron/ for packaged runtime use.
import * as manifestModule from '../../electron/builtin-apps.mjs'

const manifest = manifestModule as BuiltinAppsManifestModule

export function listBuiltinAppDefinitions() {
  return manifest.listBuiltinAppDefinitions()
}

export function getBuiltinAppDefinition(groupId: string) {
  return manifest.getBuiltinAppDefinition(groupId)
}

export function isBuiltinAppId(groupId: string) {
  return manifest.isBuiltinAppId(groupId)
}

export function listLegacyBuiltinPromptAliases() {
  return manifest.listLegacyBuiltinPromptAliases()
}
