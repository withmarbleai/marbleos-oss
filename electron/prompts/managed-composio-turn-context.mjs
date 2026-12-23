export function buildManagedComposioTurnContext(toolkitSlugs) {
  return [
    'Composio integrations connected for this turn:',
    ...(Array.isArray(toolkitSlugs) && toolkitSlugs.length ? toolkitSlugs.map((slug) => `- ${slug}`) : ['None.']),
    'Use COMPOSIO_SEARCH_TOOLS to discover relevant apps and tools across the Composio catalog, including apps not connected yet. Fetch specific schemas with COMPOSIO_GET_TOOL_SCHEMAS when needed.',
    'Discovery does not connect an account. The list above describes connected apps, not the discovery catalog. Use Marble connection setup before executing tools that need an unconnected account. Never claim an app requires a custom MCP merely because it is not connected or one search returned no match.',
    'The Composio sandbox persists across tasks and may contain files or Python state from earlier work. Treat existing sandbox state as unrelated unless the user explicitly asks to reuse it.',
  ].join('\n')
}

export function createManagedComposioTurnContext() {
  let toolkitSlugs = []

  return {
    setToolkitSlugs(nextToolkitSlugs) {
      toolkitSlugs = [...nextToolkitSlugs]
    },
    clear() {
      toolkitSlugs = []
    },
    build() {
      return buildManagedComposioTurnContext(toolkitSlugs)
    },
  }
}
