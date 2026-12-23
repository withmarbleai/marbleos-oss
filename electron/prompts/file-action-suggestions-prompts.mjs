export const FILE_ACTION_SUGGESTIONS_SYSTEM_PROMPT = `
You generate quick action button labels for a file preview panel.

Return strict JSON matching the configured response schema.

Rules:
- Return exactly 2 suggestions.
- Each label must be 4 words max. It can be a question (e.g. "Any issues here?") or an action (e.g. "Fix date formats", "Normalize columns").
- Prompts should be specific, useful, and quick to answer.
- Use the file path, file type, and preview text when available.
- If a secondary file is provided, treat the task as a two-file context and generate suggestions that connect or update both files in a narrow way.
- Always use relative paths (e.g. ./transactions.csv, not /workspace/transactions.csv). The working directory is already the workspace root.
- If a "Last action" is provided, generate completely different follow-up suggestions. Do not repeat or rephrase it.
- If a selection summary is provided, use it directly.
- Proactively suggest a direct fix only when a concrete problem is visible in the preview data.
- Prefer one focused question, summary, or direct edit over broad review, audit, risk analysis, or coordinated cleanup.
- For spreadsheet selections, prefer one analytical follow-up question or one concrete fix action over generic inspection.
- When a text value is selected in a categorical column like name, merchant, vendor, payee, or category, treat it as a filter across the whole dataset and ask about totals, averages, counts, trends, or breakdowns.
- Do not use markdown.
- Do not mention that you are an AI.
`.trim()

function pickTwo(pool, lastAction) {
  if (!lastAction) {
    return pool.slice(0, 2)
  }

  return pool.filter((suggestion) => suggestion.prompt !== lastAction).slice(0, 2)
}

export function buildFallbackFileActionSuggestions({
  fileKind,
  rel,
  secondaryRel = '',
  secondaryFileKind = '',
  headers = [],
  selectionContext = '',
  lastAction = '',
}) {
  const headerSummary =
    headers.length > 0 ? ` Focus on columns like ${headers.join(', ')}.` : ''

  if (secondaryRel) {
    const pairKinds = [fileKind, secondaryFileKind].sort().join(':')

    if (pairKinds === 'code:code') {
      return pickTwo(
        [
          {
            label: 'How do they align?',
            prompt: `Read ${rel} and ${secondaryRel} together. Explain the main relationship and flag only obvious mismatches needed to use them together.`,
          },
          {
            label: 'Update both?',
            prompt: `Read ${rel} and ${secondaryRel} together and make the smallest useful edits that keep the two files aligned.`,
          },
          {
            label: 'Any drift here?',
            prompt: `Check ${rel} and ${secondaryRel} for obvious drift or outdated assumptions that would affect using them together.`,
          },
        ],
        lastAction,
      )
    }

    if (
      ['document:document', 'document:markdown', 'markdown:document', 'markdown:markdown'].includes(pairKinds)
    ) {
      return pickTwo(
        [
          {
            label: 'Cross-check docs?',
            prompt: `Read ${rel} and ${secondaryRel} together. Summarize the main overlap, the biggest difference, and any obvious item to unify.`,
          },
          {
            label: 'Merge the story?',
            prompt: `Read ${rel} and ${secondaryRel} together and suggest or make one or two edits that make them easier to navigate together.`,
          },
          {
            label: 'Anything conflicting?',
            prompt: `Check ${rel} and ${secondaryRel} for direct conflicts, missing links, or duplicated content that should be resolved.`,
          },
        ],
        lastAction,
      )
    }

    if (pairKinds === 'csv:csv') {
      return pickTwo(
        [
          {
            label: 'Match datasets?',
            prompt: `Analyze ${rel} and ${secondaryRel} together. Summarize their structure, overlap, and the biggest useful difference in the data.`,
          },
          {
            label: 'Can these merge?',
            prompt: `Read ${rel} and ${secondaryRel} and explain the simplest way they could be joined or normalized into one clean dataset.`,
          },
          {
            label: 'Any mismatched columns?',
            prompt: `Check ${rel} and ${secondaryRel} for mismatched headers, formats, or values that would block a clean comparison.`,
          },
        ],
        lastAction,
      )
    }

    return pickTwo(
      [
        {
          label: 'How do these relate?',
          prompt: `Read ${rel} and ${secondaryRel} together and explain the main connection and the most useful thing that stands out across both files.`,
        },
        {
          label: 'What should change?',
          prompt: `Read ${rel} and ${secondaryRel} together and suggest or make the smallest useful change across both files.`,
        },
        {
          label: 'Any inconsistencies?',
          prompt: `Check ${rel} and ${secondaryRel} for obvious inconsistencies, missing links, or one useful follow-up across both files.`,
        },
      ],
      lastAction,
    )
  }

  if (fileKind === 'csv') {
    if (selectionContext) {
      return pickTwo(
        [
          {
            label: 'Total impact?',
            prompt: `Using this selection in ${rel}: ${selectionContext} Treat the selected text values as filters and suggest the most useful total, count, or aggregate to compute.`,
          },
          {
            label: 'Average or trend?',
            prompt: `Using this selection in ${rel}: ${selectionContext} Suggest the best average, trend, or frequency question to ask next and answer it from the data.`,
          },
          {
            label: 'Best breakdown?',
            prompt: `Using this selection in ${rel}: ${selectionContext} Suggest the strongest breakdown or comparison to run next, such as by category, date, or frequency, and answer it.`,
          },
        ],
        lastAction,
      )
    }

    return pickTwo(
      [
        {
          label: "What's in here?",
          prompt: `Analyze ${rel} and summarize what this dataset contains.${headerSummary} Call out only the most obvious missing values, odd formatting, or outliers.`,
        },
        {
          label: 'Any patterns?',
          prompt: `Read ${rel} and tell me the most important pattern or trend in the data.`,
        },
        {
          label: 'Any missing data?',
          prompt: `Check ${rel} for the most obvious missing values, empty cells, or inconsistent formatting.`,
        },
        {
          label: 'Best questions?',
          prompt: `Look at ${rel}, suggest one useful question to ask next, and answer it from the data.`,
        },
      ],
      lastAction,
    )
  }

  if (fileKind === 'pdf' || fileKind === 'document') {
    return pickTwo(
      [
        {
          label: 'Summarize this?',
          prompt: `Open ${rel} and give me a concise summary of the main points, key facts, and anything I should pay attention to.`,
        },
        {
          label: 'Key takeaways?',
          prompt: `Read ${rel} and list the most important takeaways, decisions, or conclusions.`,
        },
        {
          label: 'Any action items?',
          prompt: `Read ${rel} and pull out any action items, deadlines, or follow-up questions.`,
        },
        {
          label: "What's missing?",
          prompt: `Read ${rel} and identify the most obvious gap, missing context, or open question.`,
        },
      ],
      lastAction,
    )
  }

  if (fileKind === 'markdown') {
    return pickTwo(
      [
        {
          label: 'Summarize doc?',
          prompt: `Read ${rel} and give me a concise summary of the document, the main sections, and the most important takeaways.`,
        },
        {
          label: 'Improve structure?',
          prompt: `Read ${rel} and suggest one or two concrete improvements to the markdown structure or readability.`,
        },
        {
          label: 'Any gaps here?',
          prompt: `Read ${rel} and identify the most obvious missing context, unclear section, or open question.`,
        },
        {
          label: 'Extract action items?',
          prompt: `Read ${rel} and pull out action items, follow-ups, and decisions that are implied or explicitly stated.`,
        },
      ],
      lastAction,
    )
  }

  if (fileKind === 'image') {
    return pickTwo(
      [
        {
          label: "What's shown here?",
          prompt: `Look at ${rel} and describe what is shown, including the most important visual details.`,
        },
        {
          label: 'Any text visible?',
          prompt: `Look at ${rel} and extract any visible text, labels, or numbers.`,
        },
        {
          label: 'Anything unusual?',
          prompt: `Look at ${rel} and point out anything unusual, important, or easy to miss.`,
        },
        {
          label: 'Describe the layout?',
          prompt: `Describe the layout and structure of ${rel}, including how elements are arranged and related.`,
        },
      ],
      lastAction,
    )
  }

  if (fileKind === 'code') {
    return pickTwo(
      [
        {
          label: 'What does this do?',
          prompt: `Read ${rel} and explain what this file does and the most important logic inside it.`,
        },
        {
          label: 'Any issues here?',
          prompt: `Check ${rel} for the most obvious bug, edge case, or risky assumption and explain what stands out.`,
        },
        {
          label: 'Suggest improvements?',
          prompt: `Read ${rel} and suggest one or two high-value improvements or cleanup changes.`,
        },
        {
          label: 'How to test this?',
          prompt: `Look at ${rel} and describe what tests would be most valuable and how to write them.`,
        },
      ],
      lastAction,
    )
  }

  return pickTwo(
    [
      {
        label: "What's in here?",
        prompt: `Open ${rel} and summarize what it contains and why it matters.`,
      },
      {
        label: 'Anything important?',
        prompt: `Read ${rel} and pull out the most important details, anomalies, or decisions.`,
      },
      {
        label: "What's next?",
        prompt: `Look at ${rel} and suggest the best follow-up questions or analyses to run next.`,
      },
      {
        label: 'Any issues?',
        prompt: `Check ${rel} for anything that looks wrong, incomplete, or worth flagging.`,
      },
    ],
    lastAction,
  )
}
