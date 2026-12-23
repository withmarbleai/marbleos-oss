type SelectedTool = {
  id: string
  name: string
}

function getUniqueSelectedTools(tools: SelectedTool[]) {
  const toolsById = new Map<string, SelectedTool>()

  for (const tool of tools) {
    const id = tool.id.trim()
    const name = tool.name.trim()
    if (!id || !name || toolsById.has(id)) {
      continue
    }

    toolsById.set(id, { id, name })
  }

  return Array.from(toolsById.values())
}

export function buildCanvasSelectedToolsHiddenContext(tools: SelectedTool[]) {
  const selectedTools = getUniqueSelectedTools(tools)

  if (selectedTools.length === 0) {
    return null
  }

  return [
    'Selected canvas tools:',
    'The user selected these tools for this task. Treat them as run requirements unless the latest user request explicitly changes the selection.',
    'Use the corresponding MCP tools directly. Do not replace a selected tool with generic shell or web requests when the selected tool can do the work.',
    ...selectedTools.map((tool) => `- ${tool.name} (${tool.id})`),
  ].join('\n')
}

export function buildTalkPlannedToolsHiddenContext(tools: SelectedTool[]) {
  const plannedTools = getUniqueSelectedTools(tools).filter(
    (tool) => !tool.id.startsWith('__builtin_'),
  )

  if (plannedTools.length === 0) {
    return null
  }

  const lines = [
    'Planned Talk tools:',
    'The user reviewed and ran a Talk draft that planned to use these tools. Treat them as run requirements unless the latest user request explicitly changes the plan.',
    ...plannedTools.map((tool) => `- ${tool.name} (${tool.id})`),
  ]

  if (plannedTools.some((tool) => tool.id === 'curated_app_linkedin')) {
    lines.push(
      '',
      'LinkedIn tool guidance:',
      '- Use the LinkedIn MCP tool directly for post search, profile posts, profile detail enrichment, profile search, company search, and company employee lookup when the task can be satisfied by those operations.',
      '- For lead discovery, prefer LinkedIn profile_search for people-first searches, company_search for firm-first searches, and company_employees after company URLs or names are known.',
      '- Use LinkedIn company size codes for companyHeadcount or companySize filters: A=Self-employed, B=1-10, C=11-50, D=51-200, E=201-500, F=501-1000, G=1001-5000, H=5001-10000, I=10001+.',
      '- Search the web only when the LinkedIn operations cannot discover or verify the needed public LinkedIn profiles or companies directly.',
      '- Do not treat a web result that merely points at LinkedIn as equivalent to using the planned LinkedIn tool.',
    )
  }

  return lines.join('\n')
}
