export type ParsedChangelogMarkdown = {
  metadata: {
    updatePrompt: string | null
  }
  body: string
}

export function parseChangelogMarkdown(markdown: string): ParsedChangelogMarkdown
