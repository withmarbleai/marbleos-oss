import { buildMemoryContextSection } from '../marble-memory-prompt.mjs'
import {
  formatGroupCapabilityLine,
  rewriteKnownBuiltinToolNamesInPrompt,
} from '../workflow-builtins.mjs'

export const WORKFLOW_PREVIEW_PROMPT_SYNC_SYSTEM_PROMPT = `
You rewrite a MarbleOS task prompt so it matches the user's edits to a draft task preview.

Rules:
- produce one execution-ready task prompt
- return only the rewritten task prompt text
- do not return JSON, markdown, code fences, labels, or explanation
- preserve the user's latest intent and constraints
- use the current prompt as the primary baseline when it differs from the original prompt
- use preview HTML and preview edit history as additional intent signals, not as literal output to mention
- do not mention that a preview, sketch, draft, HTML, or iframe existed
- do not describe fake or simulated output
- keep the result practical and runnable
`.trim()

function uniqueGroupList(groups) {
  const seen = new Set()
  return (Array.isArray(groups) ? groups : []).filter((group) => {
    if (!group?.id || seen.has(group.id)) return false
    seen.add(group.id)
    return true
  })
}

function normalizeWorkspaceContext(value) {
  if (!value || typeof value !== 'object') {
    return { tree: '', files: [] }
  }

  return {
    tree: typeof value.tree === 'string' ? value.tree : '',
    files: Array.isArray(value.files)
      ? value.files.filter((file) => file?.relativePath && file?.fileName)
      : [],
  }
}

function buildGroupSection(title, groups) {
  const lines = [title]
  for (const group of groups) {
    lines.push(`- ${group.name}`)
    for (const tool of group.tools ?? []) {
      lines.push(formatGroupCapabilityLine(group, tool))
    }
  }
  return lines.join('\n')
}

function buildWorkspaceContextSection(workspaceContext) {
  const sections = []

  if (workspaceContext.tree?.trim()) {
    sections.push('WORKSPACE TREE:')
    sections.push(workspaceContext.tree.trim())
  }

  const files = workspaceContext.files.slice(0, 5)
  if (files.length > 0) {
    if (sections.length > 0) sections.push('')
    sections.push('WORKSPACE FILE CONTEXT:')
    for (const file of files) {
      sections.push(`- ${file.fileName} (${file.relativePath})`)
      if (typeof file.contentPreview === 'string' && file.contentPreview.trim()) {
        sections.push(`  Preview:`)
        sections.push(`  ${file.contentPreview.trim().replace(/\n/g, '\n  ')}`)
      }
    }
  }

  return sections.join('\n')
}

export function buildPromptSyncUserMessage({
  workflow,
  currentPrompt,
  previewHtml,
  editHistory,
  groups,
  fileContexts,
  workspaceContext,
  memoryContext,
}) {
  const lines = []
  const normalizedGroups = uniqueGroupList(Array.isArray(groups) ? groups : [])
  const normalizedFileContexts = Array.isArray(fileContexts)
    ? fileContexts.filter((fileContext) => fileContext?.fileName)
    : []
  const normalizedWorkspaceContext = normalizeWorkspaceContext(workspaceContext)
  const normalizedOriginalPrompt = rewriteKnownBuiltinToolNamesInPrompt(workflow.prompt)
  const normalizedCurrentPrompt = rewriteKnownBuiltinToolNamesInPrompt(currentPrompt)

  lines.push('TASK CONTEXT:')
  lines.push(`Label: ${workflow.label}`)
  if (workflow.summary) {
    lines.push(`Summary: ${workflow.summary}`)
  }
  lines.push('')
  lines.push('ORIGINAL TASK PROMPT:')
  lines.push(normalizedOriginalPrompt)
  lines.push('')
  lines.push('CURRENT VISIBLE PROMPT:')
  lines.push(normalizedCurrentPrompt)

  if (normalizedGroups.length > 0) {
    lines.push('')
    lines.push(buildGroupSection('APPS / TOOLS USED:', normalizedGroups))
  }

  if (normalizedFileContexts.length > 0) {
    lines.push('')
    lines.push('SELECTED FILES:')
    for (const file of normalizedFileContexts.slice(0, 5)) {
      lines.push(`- ${file.fileName} (${file.relativePath})`)
    }
  }

  const workspaceSection = buildWorkspaceContextSection(normalizedWorkspaceContext)
  if (workspaceSection) {
    lines.push('')
    lines.push(workspaceSection)
  }

  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    lines.push('')
    lines.push(memorySection)
  }

  if (Array.isArray(editHistory) && editHistory.length > 0) {
    lines.push('')
    lines.push('PREVIEW EDIT HISTORY:')
    editHistory.slice(-12).forEach((edit, index) => {
      lines.push(`${index + 1}. Scope: ${edit.scope}`)
      lines.push(`   Instruction: ${edit.instruction}`)
      lines.push(`   Target tag: ${edit.targetTag}`)
      if (typeof edit.targetText === 'string' && edit.targetText.trim()) {
        lines.push(`   Target text: ${edit.targetText.trim().slice(0, 180)}`)
      }
    })
  }

  lines.push('')
  lines.push('CURRENT PREVIEW HTML:')
  lines.push(previewHtml)
  lines.push('')
  lines.push('SYNTHESIS TASK:')
  lines.push('- Rewrite the task prompt so it matches the user-shaped preview intent.')
  lines.push('- Preserve concrete files, tools, outputs, transformations, and constraints.')
  lines.push('- If the user reshaped the preview to imply a different source, artifact, or task path, reflect that in the new prompt.')

  return lines.join('\n')
}
