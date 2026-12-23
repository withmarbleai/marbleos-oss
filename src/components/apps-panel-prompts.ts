type AppsPanelPromptExample = {
  label: string
  prompt: string
}

export const FOCUSED_PROMPT_CONTEXT_RECONCILIATION_LABEL =
  'Selected apps and files changed'

export const FOCUSED_PROMPT_CONTEXT_RECONCILIATION_INSTRUCTION =
  'Update this task prompt so it matches the selected apps and files.'

export function joinWorkflowHiddenContexts(
  ...contexts: Array<string | null | undefined>
) {
  const trimmedContexts = contexts
    .map((context) => (typeof context === 'string' ? context.trim() : ''))
    .filter(Boolean)

  return trimmedContexts.length > 0 ? trimmedContexts.join('\n\n') : null
}

export const MCP_SERVER_TOOL_EXAMPLES_BY_SERVER = {
  reddit: {
    get_frontpage_posts: [
      {
        label: 'Frontpage pulse',
        prompt: 'Use Reddit to summarize the current hot posts from Reddit frontpage.',
      },
    ],
    get_subreddit_hot_posts: [
      {
        label: 'Scan a subreddit',
        prompt: 'Use Reddit to show the hottest posts in the subreddit I name.',
      },
    ],
    get_post_comments: [
      {
        label: 'Summarize discussion',
        prompt:
          'Use Reddit to pull the comments for a post and summarize the main arguments or reactions.',
      },
    ],
  },
} satisfies Record<string, Record<string, AppsPanelPromptExample[]>>
