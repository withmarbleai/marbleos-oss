const FRONTMATTER_MATCH = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/

function decodeQuotedFrontmatterValue(value, quote) {
  let decoded = ''
  let escaping = false

  for (const character of value) {
    if (escaping) {
      if (character === quote || character === '\\') {
        decoded += character
      } else if (character === 'n' || character === 't') {
        decoded += ' '
      } else if (character !== 'r') {
        decoded += character
      }
      escaping = false
      continue
    }

    if (character === '\\') {
      escaping = true
      continue
    }

    decoded += character
  }

  if (escaping) {
    decoded += '\\'
  }

  return decoded.trim()
}

function parseFrontmatterStringValue(rawValue) {
  const value = typeof rawValue === 'string' ? rawValue.trim() : ''
  if (!value) {
    return null
  }

  const quote = value[0]
  if ((quote === '"' || quote === "'") && value.endsWith(quote) && value.length >= 2) {
    return decodeQuotedFrontmatterValue(value.slice(1, -1), quote)
  }

  return value
}

function readUpdatePrompt(frontmatter) {
  for (const line of frontmatter.split(/\r?\n/)) {
    const match = line.trim().match(/^updatePrompt\s*:\s*(.*)$/)
    if (!match) {
      continue
    }

    return parseFrontmatterStringValue(match[1])
  }

  return null
}

export function parseChangelogMarkdown(markdown) {
  const rawMarkdown = typeof markdown === 'string' ? markdown : ''
  const match = rawMarkdown.match(FRONTMATTER_MATCH)
  if (!match) {
    return {
      metadata: { updatePrompt: null },
      body: rawMarkdown,
    }
  }

  const updatePrompt = readUpdatePrompt(match[1] ?? '')
  return {
    metadata: { updatePrompt: updatePrompt || null },
    body: rawMarkdown.slice(match[0].length),
  }
}
