import {
  WORKFLOW_PREVIEW_COUNT_SCOPE_RULES,
  WORKFLOW_PREVIEW_SYSTEM_PROMPT,
  buildGroupSection,
  buildWorkflowPreviewFewShotExamplesSection,
  buildWorkspaceContextSection,
  normalizeWorkspaceContext,
  uniqueGroupList,
} from '../workflow-preview-html-prompt.mjs'
import {
  rewriteKnownBuiltinToolNamesInPrompt,
} from '../workflow-builtins.mjs'

export const WORKFLOW_PREVIEW_ACTIONS_SYSTEM_PROMPT = `
You generate contextual action ideas for a selected HTML element inside a generated task preview.

Return strict JSON matching the configured response schema.

Rules:
- no markdown
- no code fences
- no explanation
- labels should feel like clickable actions in a compact floating menu
- prompts should be short and concrete
- include actions that make sense for the selected element and the task context
- when relevant, include one action that changes an input or data source in a way that would likely require rerendering the whole preview
- always include at least one action with type "custom"
- do not include delete; the UI already provides a delete action
`.trim()

export const WORKFLOW_PREVIEW_EDIT_SYSTEM_PROMPT = `
You edit a generated task preview from either a selected HTML element or a whole-preview instruction.

You must first decide the scope of the requested change, then return only raw HTML.

Your response must start with exactly one of these prefixes on its own line:
SCOPE:element
SCOPE:preview
SCOPE:remove

Rules:
- do not return markdown
- do not return code fences
- do not return explanations
- if the scope is element, return only replacement HTML for the selected element
- if the scope is preview, return a complete standalone HTML document for the whole preview
- if the scope is remove, do not return any more content after the prefix
- choose SCOPE:preview when the requested change should affect multiple coordinated parts of the scene, especially source data, labels, data source, or output artifacts
- choose SCOPE:element when the requested change is local to the selected part
- preserve the surrounding visual style as much as possible when editing locally
- when returning SCOPE:preview, make the requested change while preserving the existing preview's visual grammar unless the user explicitly asks to restyle it
- when returning SCOPE:preview, the HTML after the scope prefix must follow the same initial preview style contract and examples provided in the user message
- when a whole-preview edit changes source scope, categories, item counts, or the requested completeness of a list, preserve that scope visibly in the returned preview
${WORKFLOW_PREVIEW_COUNT_SCOPE_RULES.join('\n')}
- prefer inline styles when adding or changing styling for element-level edits
- use only supported local icon paths in img src attributes
- for website, browser, official website, or web page source chips, use icons/web-search.svg
- never invent website icon paths such as icons/browser.svg, icons/website.svg, or icons/apps/website.png
- when editing a tooltip/source chip, replace the existing source chip instead of adding a second slot-source, bar-source, or reel-source element
`.trim()

export const WORKFLOW_PREVIEW_FALLBACK_ACTIONS = Object.freeze([
  Object.freeze({
    label: 'Restyle',
    prompt: 'Make this part of the preview feel more polished and dramatic.',
    type: 'quick',
  }),
  Object.freeze({
    label: 'Enhance',
    prompt: 'Add richer detail and make this part more informative.',
    type: 'quick',
  }),
  Object.freeze({
    label: 'Rethink',
    prompt: 'Reimagine this part of the preview in a different way.',
    type: 'custom',
  }),
])

export function buildWorkflowPreviewMalformedRetryUserMessage(userMessage) {
  return [
    userMessage,
    '',
    'MALFORMED OUTPUT RETRY:',
    'The previous response could not be parsed as preview HTML.',
    'Return only one complete standalone HTML document.',
    'Start with <!DOCTYPE html> and end with </html>.',
    'Do not include markdown, code fences, or prose before or after the HTML.',
  ].join('\n')
}

export function buildWorkflowPreviewActionsUserMessage({
  workflow,
  target,
  groups,
  fileContexts,
  workspaceContext,
}) {
  const lines = []
  const normalizedGroups = uniqueGroupList(Array.isArray(groups) ? groups : [])
  const normalizedFileContexts = Array.isArray(fileContexts)
    ? fileContexts.filter((fileContext) => fileContext?.fileName)
    : []
  const normalizedWorkspaceContext = normalizeWorkspaceContext(workspaceContext)
  const normalizedWorkflowPrompt = rewriteKnownBuiltinToolNamesInPrompt(workflow.prompt)

  lines.push('WORKFLOW CONTEXT:')
  lines.push(`Label: ${workflow.label}`)
  if (workflow.summary) {
    lines.push(`Summary: ${workflow.summary}`)
  }
  lines.push(`Prompt: ${normalizedWorkflowPrompt}`)
  lines.push('')
  lines.push('SELECTED ELEMENT:')
  lines.push(`Tag: ${target.tagName}`)
  if (target.textContent?.trim()) {
    lines.push(`Text: ${target.textContent.trim().slice(0, 240)}`)
  }
  lines.push('Current HTML:')
  lines.push(target.outerHTML)

  if (normalizedGroups.length > 0) {
    lines.push('')
    lines.push(buildGroupSection('APPS / TOOLS USED:', normalizedGroups))
  }

  if (normalizedFileContexts.length > 0) {
    lines.push('')
    lines.push('SELECTED FILES:')
    for (const file of normalizedFileContexts.slice(0, 3)) {
      lines.push(`- ${file.fileName}`)
    }
  }

  const workspaceSection = buildWorkspaceContextSection(normalizedWorkspaceContext)
  if (workspaceSection) {
    lines.push('')
    lines.push(workspaceSection)
  }

  lines.push('')
  lines.push('ACTION STYLE:')
  lines.push('- Suggest things a person would plausibly want to do to this specific part of the preview.')
  lines.push('- Balance direct visual edits with one or two semantic or data-shifting actions when relevant.')
  lines.push('- Use quick actions that feel like compact menu items, not long commands.')

  return lines.join('\n')
}

export function buildWorkflowPreviewEditUserMessage({
  workflow,
  instruction,
  target,
  currentHtml,
  groups,
  fileContexts,
  workspaceContext,
  forceScope,
}) {
  const lines = []
  const normalizedGroups = uniqueGroupList(Array.isArray(groups) ? groups : [])
  const normalizedFileContexts = Array.isArray(fileContexts)
    ? fileContexts.filter((fileContext) => fileContext?.fileName)
    : []
  const normalizedWorkspaceContext = normalizeWorkspaceContext(workspaceContext)
  const normalizedWorkflowPrompt = rewriteKnownBuiltinToolNamesInPrompt(workflow.prompt)

  lines.push('WORKFLOW CONTEXT:')
  lines.push(`Label: ${workflow.label}`)
  if (workflow.summary) {
    lines.push(`Summary: ${workflow.summary}`)
  }
  lines.push(`Prompt: ${normalizedWorkflowPrompt}`)
  lines.push('')
  lines.push(`USER INSTRUCTION: ${instruction.trim()}`)
  lines.push('')
  if (forceScope === 'preview') {
    lines.push('EDIT TARGET: Whole preview document')
    lines.push('')
    lines.push('WHOLE-PREVIEW STYLE LOCK:')
    lines.push('- Apply the user instruction as a semantic or structural edit to the current preview.')
    lines.push('- Preserve the existing preview theme, typography, tooltip behavior, slot system, spacing density, and output-card visual language.')
    lines.push('- Do not convert skeleton slots into prose-heavy explanations or invented example values.')
    lines.push('- Do not add dark tooltip styling, new font families, fake metrics, footers, or extra app chrome unless the current preview already uses them or the user explicitly asks for them.')
    lines.push('- Keep visible ? affordances next to non-ghost value headings or labels, never directly on unlabeled skeleton boxes.')
    lines.push('- The SCOPE prefix protocol from the edit system prompt takes precedence over any contract line below that says to return only HTML.')
    lines.push('')
    lines.push('INITIAL PREVIEW STYLE CONTRACT:')
    lines.push(WORKFLOW_PREVIEW_SYSTEM_PROMPT)
    lines.push('')
    lines.push('INITIAL PREVIEW STYLE EXAMPLES:')
    lines.push(buildWorkflowPreviewFewShotExamplesSection())
  } else {
    lines.push('SELECTED ELEMENT:')
    lines.push(`Tag: ${target.tagName}`)
    if (target.textContent?.trim()) {
      lines.push(`Text: ${target.textContent.trim().slice(0, 240)}`)
    }
    lines.push('Current HTML:')
    lines.push(target.outerHTML)
  }
  lines.push('')
  lines.push('CURRENT PREVIEW HTML:')
  lines.push(currentHtml)

  if (normalizedGroups.length > 0) {
    lines.push('')
    lines.push(buildGroupSection('APPS / TOOLS USED:', normalizedGroups))
  }

  if (normalizedFileContexts.length > 0) {
    lines.push('')
    lines.push('SELECTED FILES:')
    for (const file of normalizedFileContexts.slice(0, 3)) {
      lines.push(`- ${file.fileName}`)
    }
  }

  const workspaceSection = buildWorkspaceContextSection(normalizedWorkspaceContext)
  if (workspaceSection) {
    lines.push('')
    lines.push(workspaceSection)
  }

  lines.push('')
  lines.push('DECISION RULE:')
  if (forceScope === 'preview') {
    lines.push('- The caller explicitly requested a whole-preview edit.')
    lines.push('- You must choose SCOPE:preview and return a complete standalone HTML document for the whole preview.')
  } else {
    lines.push('- If the instruction changes the meaning of the scene, the data source, the room/world, or the output artifact, regenerate the whole preview.')
    lines.push('- If the instruction only changes the clicked part locally, return replacement HTML for that element only.')
    lines.push('- If the instruction is effectively removing the clicked part, choose SCOPE:remove.')
  }

  return lines.join('\n')
}
