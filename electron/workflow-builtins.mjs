import {
  getBuiltinAppDefinition,
  isBuiltinAppId,
  listBuiltinAppDefinitions,
  listLegacyBuiltinPromptAliases,
} from './builtin-apps.mjs'
import {
  buildBuiltinCapabilityPromptContextFromGroupIds,
} from './prompts/workflow-builtins-prompts.mjs'
import {
  normalizeNativeWebSearchGroupId,
} from '../shared/native-web-search.js'

const BUILTIN_PROMPT_ALIAS_GROUPS = Object.freeze(
  listBuiltinAppDefinitions().map((definition) => ({
    groupId: definition.id,
    aliases: Object.freeze(
      Array.from(new Set([definition.name, ...definition.legacyToolNames]))
        .filter((alias) => typeof alias === 'string' && alias.trim())
        .map((alias) => alias.trim())
        .sort((left, right) => right.length - left.length),
    ),
  })),
)

function getLegacyBuiltinPromptReplacement(groupId) {
  switch (groupId) {
    case '__builtin_web_search':
      return 'web search'
    case '__builtin_pdf':
      return 'PDF'
    case '__builtin_sheets':
      return 'spreadsheet'
    case '__builtin_svg':
      return 'graphic'
    case '__builtin_slides':
      return 'slides'
    case '__builtin_html':
      return 'HTML'
    default:
      return 'capability'
  }
}

const KNOWN_BUILTIN_TOOL_PROMPT_REPLACEMENTS = new Map(
  listLegacyBuiltinPromptAliases().map((alias) => [
    alias.legacyToolName.toLowerCase(),
    getLegacyBuiltinPromptReplacement(alias.groupId),
  ]),
)

const LEGACY_BUILTIN_PROMPT_REPLACEMENTS = [
  {
    pattern: /\b(?:the\s+)?Graphic\s+app\b/gi,
    replacement: 'graphic',
  },
]

const PDF_ARTIFACT_NOUN_PATTERN = `(?:${[
  'report',
  'document',
  'doc',
  'file',
  'export',
  'artifact',
  'invoice',
  'brief',
  'summary',
  'packet',
  'proposal',
  'deliverable',
  'handout',
  'worksheet',
  'one-pager',
  'one pager',
].join('|')})`
const PDF_ARTIFACT_STYLE_PATTERN = `(?:(?:${[
  'clean',
  'concise',
  'detailed',
  'formatted',
  'polished',
  'print-ready',
  'print ready',
  'professional',
  'client-ready',
  'client ready',
  'final',
  'short',
].join('|')})\\s+){0,4}`
const PDF_ARTIFACT_REQUEST_PATTERNS = Object.freeze([
  new RegExp(`\\bpdf\\s+${PDF_ARTIFACT_NOUN_PATTERN}\\b`, 'i'),
  new RegExp(
    `\\b(?:create|generate|build|produce|write|render|compose|make)\\s+(?:a|an|the)?\\s*${PDF_ARTIFACT_STYLE_PATTERN}pdf(?:\\s+${PDF_ARTIFACT_NOUN_PATTERN})?\\b`,
    'i',
  ),
  new RegExp(
    `\\b(?:create|generate|build|produce|write|render|compose|make)\\s+(?:a|an|the)?\\s*${PDF_ARTIFACT_STYLE_PATTERN}${PDF_ARTIFACT_NOUN_PATTERN}\\s+(?:as|to|into|in)\\s+(?:a|an|the)?\\s*${PDF_ARTIFACT_STYLE_PATTERN}pdf\\b`,
    'i',
  ),
  new RegExp(
    `\\b(?:as|to|into)\\s+(?:a|an|the)?\\s*${PDF_ARTIFACT_STYLE_PATTERN}pdf(?:\\s+${PDF_ARTIFACT_NOUN_PATTERN})?\\b`,
    'i',
  ),
  new RegExp(
    `\\b(?:export|save|download|print)\\b[^.\\n]{0,100}\\b(?:as|to|into)\\s+(?:a|an|the)?\\s*${PDF_ARTIFACT_STYLE_PATTERN}pdf\\b`,
    'i',
  ),
  new RegExp(
    `\\bconvert\\b[^.\\n]{0,100}\\b(?:to|into)\\s+(?:a|an|the)?\\s*${PDF_ARTIFACT_STYLE_PATTERN}pdf(?:\\s+${PDF_ARTIFACT_NOUN_PATTERN})?\\b`,
    'i',
  ),
  new RegExp(
    `\\b(?:turn|transform)\\b[^.\\n]{0,100}\\binto\\s+(?:a|an|the)?\\s*${PDF_ARTIFACT_STYLE_PATTERN}pdf(?:\\s+${PDF_ARTIFACT_NOUN_PATTERN})?\\b`,
    'i',
  ),
])

export function isBuiltinToolGroup(group) {
  return typeof group?.id === 'string' && isBuiltinAppId(group.id)
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getToolDescription(tool) {
  return typeof tool?.description === 'string' && tool.description.trim()
    ? tool.description.trim()
    : 'No description'
}

function getToolDisplayLabel(group, tool) {
  const displayNameCandidates = [tool?.displayName, tool?.name]

  for (const candidate of displayNameCandidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim()
    }
  }

  const groupName =
    typeof group?.name === 'string' && group.name.trim() ? group.name.trim() : ''
  if (groupName) {
    return `${groupName} capability`
  }

  return 'Capability'
}

export function formatGroupCapabilityLine(group, tool) {
  return `  - ${getToolDisplayLabel(group, tool)}: ${getToolDescription(tool)}`
}

function collectBuiltinToolPromptReplacements(groups) {
  const replacements = new Map(KNOWN_BUILTIN_TOOL_PROMPT_REPLACEMENTS)
  const normalizedGroups = Array.isArray(groups) ? groups : []

  for (const group of normalizedGroups) {
    if (!isBuiltinToolGroup(group)) {
      continue
    }

    const definition = getBuiltinAppDefinition(group.id)
    if (!definition) {
      continue
    }

    for (const legacyToolName of definition.legacyToolNames) {
      replacements.set(
        legacyToolName.toLowerCase(),
        getLegacyBuiltinPromptReplacement(definition.id),
      )
    }
  }

  return replacements
}

export function collectToolNameSet(groups) {
  const names = new Set()
  const normalizedGroups = Array.isArray(groups) ? groups : []

  for (const group of normalizedGroups) {
    if (isBuiltinToolGroup(group)) {
      const definition = getBuiltinAppDefinition(group.id)
      if (definition) {
        for (const legacyToolName of definition.legacyToolNames) {
          names.add(legacyToolName.toLowerCase())
        }
      }
    }

    if (!Array.isArray(group?.tools)) {
      continue
    }

    for (const tool of group.tools) {
      const toolName = typeof tool?.name === 'string' ? tool.name.trim() : ''
      if (toolName) {
        names.add(toolName.toLowerCase())
      }
    }
  }

  return names
}

function buildBuiltinPromptAliasPattern(aliases) {
  if (!Array.isArray(aliases) || aliases.length === 0) {
    return null
  }

  return aliases.map((alias) => escapeRegExp(alias)).join('|')
}

function rewriteBuiltinPromptCommands(prompt) {
  let nextPrompt = typeof prompt === 'string' ? prompt : ''

  for (const builtinGroup of BUILTIN_PROMPT_ALIAS_GROUPS) {
    const aliasPattern = buildBuiltinPromptAliasPattern(builtinGroup.aliases)
    if (!aliasPattern) {
      continue
    }

    const suffixPattern =
      '(?:\\s+(?:app(?:\\s+capability)?|capability|tooling?|tools?))?'
    const commandPattern = new RegExp(
      `\\buse\\s+(?:the\\s+)?(?:${aliasPattern})${suffixPattern}\\s+to\\s+`,
      'gi',
    )
    const usingPattern = new RegExp(
      `\\busing\\s+(?:the\\s+)?(?:${aliasPattern})${suffixPattern}\\s*,\\s*`,
      'gi',
    )

    if (builtinGroup.groupId === '__builtin_web_search') {
      nextPrompt = nextPrompt.replace(commandPattern, 'search the web to ')
      nextPrompt = nextPrompt.replace(usingPattern, 'searching the web, ')
      continue
    }

    nextPrompt = nextPrompt.replace(commandPattern, '')
    nextPrompt = nextPrompt.replace(usingPattern, '')
  }

  return nextPrompt
}

function normalizePromptDisplayText(prompt) {
  let nextPrompt = typeof prompt === 'string' ? prompt : ''
  nextPrompt = nextPrompt.replace(/[ \t]{2,}/g, ' ')
  nextPrompt = nextPrompt.replace(/\s+([,.;:!?])/g, '$1')
  nextPrompt = nextPrompt.replace(/,\s*,/g, ', ')
  nextPrompt = nextPrompt.replace(/\(\s*\)/g, '')
  return nextPrompt.trim()
}

function rewritePromptWithToolReplacements(prompt, replacements) {
  const originalPrompt = typeof prompt === 'string' ? prompt : ''
  let nextPrompt = rewriteBuiltinPromptCommands(originalPrompt)
  let changed = nextPrompt !== originalPrompt

  for (const [toolName, replacement] of replacements) {
    const pattern = new RegExp(
      `\\b(?:the\\s+)?${escapeRegExp(toolName)}(?:\\s+tools?)?\\b`,
      'gi',
    )
    const replacedPrompt = nextPrompt.replace(pattern, replacement)
    if (replacedPrompt !== nextPrompt) {
      changed = true
      nextPrompt = replacedPrompt
    }
  }

  for (const { pattern, replacement } of LEGACY_BUILTIN_PROMPT_REPLACEMENTS) {
    const replacedPrompt = nextPrompt.replace(pattern, replacement)
    if (replacedPrompt !== nextPrompt) {
      changed = true
      nextPrompt = replacedPrompt
    }
  }

  return changed ? normalizePromptDisplayText(nextPrompt) : originalPrompt
}

export function normalizeBuiltinPromptGroupIds(groupIds) {
  if (!Array.isArray(groupIds)) {
    return []
  }

  return Array.from(
    new Set(
      groupIds
        .map((groupId) => normalizeNativeWebSearchGroupId(groupId))
        .filter((groupId) => isBuiltinAppId(groupId)),
    ),
  )
}

export function doesPromptRequestPdfArtifact(prompt) {
  const text = typeof prompt === 'string' ? prompt.replace(/\s+/g, ' ').trim() : ''

  if (!text || !/\bpdf\b/i.test(text)) {
    return false
  }

  return PDF_ARTIFACT_REQUEST_PATTERNS.some((pattern) => pattern.test(text))
}

export function normalizeBuiltinPromptGroupIdsForPrompt(groupIds, prompt) {
  const normalizedGroupIds = normalizeBuiltinPromptGroupIds(groupIds)
  const requestsPdfArtifact = doesPromptRequestPdfArtifact(prompt)

  if (
    normalizedGroupIds.includes('__builtin_pdf') &&
    !requestsPdfArtifact
  ) {
    return normalizedGroupIds.filter((groupId) => groupId !== '__builtin_pdf')
  }

  if (
    requestsPdfArtifact &&
    !normalizedGroupIds.includes('__builtin_pdf')
  ) {
    return [
      ...normalizedGroupIds.filter((groupId) => groupId !== '__builtin_html'),
      '__builtin_pdf',
    ]
  }

  return normalizedGroupIds
}

export function buildBuiltinCapabilityPromptContext({
  groupIds = [],
  sandboxMode,
} = {}) {
  const normalizedGroupIds = normalizeBuiltinPromptGroupIds(groupIds)
  return buildBuiltinCapabilityPromptContextFromGroupIds({
    groupIds: normalizedGroupIds,
    sandboxMode,
  })
}

export function rewriteKnownBuiltinToolNamesInPrompt(prompt) {
  return rewritePromptWithToolReplacements(
    prompt,
    KNOWN_BUILTIN_TOOL_PROMPT_REPLACEMENTS,
  )
}

export function rewriteBuiltinToolNamesInPrompt(prompt, groups) {
  return rewritePromptWithToolReplacements(
    prompt,
    collectBuiltinToolPromptReplacements(groups),
  )
}
