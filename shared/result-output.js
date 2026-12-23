import {
  normalizeMarkdownCopyText,
  normalizeVisibleMarkdownText,
} from './markdown-text.js'

export const RESULT_OUTPUT_OPEN_TAG = '<result_output>'
export const RESULT_OUTPUT_CLOSE_TAG = '</result_output>'

function normalizeLinkDestination(destination) {
  const trimmed = destination.trim()
  if (!trimmed) {
    return trimmed
  }

  try {
    return encodeURI(decodeURI(trimmed))
  } catch {
    try {
      return encodeURI(trimmed)
    } catch {
      return trimmed
    }
  }
}

function convertInlineAnchorsToMarkdown(message) {
  return message.replace(
    /<a\s+[^>]*href=(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi,
    (_match, _quote, rawHref, rawText) => {
      const href = rawHref.trim()
      if (!href) {
        return rawText
      }

      const text = rawText.replace(/<[^>]+>/g, '').trim() || href
      return `[${text}](${href})`
    },
  )
}

function normalizeMarkdownLinkDestinations(message) {
  return message.replace(
    /\[([^\]]+)\]\(([^)\n]+)\)/g,
    (match, text, rawDestination) => {
      const destination = rawDestination.trim()
      if (!destination) {
        return match
      }

      const withTitle = destination.match(
        /^(\S+)\s+("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^)\\]|\\.)*\))$/,
      )
      const urlPart = withTitle ? withTitle[1] : destination
      const titlePart = withTitle ? ` ${withTitle[2]}` : ''

      const wrappedInAngles = urlPart.startsWith('<') && urlPart.endsWith('>')
      const bareUrl = wrappedInAngles ? urlPart.slice(1, -1).trim() : urlPart
      if (!bareUrl) {
        return match
      }

      const normalizedBareUrl = normalizeLinkDestination(bareUrl)
      const normalizedUrl = wrappedInAngles
        ? `<${normalizedBareUrl}>`
        : normalizedBareUrl

      return `[${text}](${normalizedUrl}${titlePart})`
    },
  )
}

function resolveCitationHandleToUrl(handle) {
  const normalized = handle.trim()
  if (!normalized) {
    return null
  }

  if (/^https?:\/\//i.test(normalized)) {
    return normalized
  }

  const embeddedUrl = normalized.match(/https?:\/\/[^\s\uE200\uE201\uE202]+/i)
  return embeddedUrl ? embeddedUrl[0] : null
}

function formatCitationReplacement(handles) {
  const urls = handles
    .map(resolveCitationHandleToUrl)
    .filter(Boolean)
    .filter((url, index, allUrls) => allUrls.indexOf(url) === index)

  if (urls.length === 0) {
    return ''
  }

  return ` ${urls
    .map((url, index) => `[${index + 1}](${url})`)
    .join(' ')}`
}

function normalizeOpenAiCitationMarkup(message) {
  const withoutStructuredCitations = message.replace(
    /\uE200cite((?:\uE202[^\uE200\uE201\uE202]+)+)\uE201/g,
    (_match, rawHandles) =>
      formatCitationReplacement(
        rawHandles
          .split('\uE202')
          .map((handle) => handle.trim())
          .filter(Boolean),
      ),
  )

  return withoutStructuredCitations
    .replace(/\uE200cite(?:\uE202[^\uE200\uE201\uE202]*)*$/g, '')
    .replace(
      /(^|[\s([{])cite((?:\s+turn\d+(?:search|view)\d+)+)(?=$|[\s)\]}.,;:!?])/g,
      (_match, prefix, rawHandles) =>
        `${prefix}${formatCitationReplacement(
          rawHandles
            .trim()
            .split(/\s+/)
            .map((handle) => handle.trim())
            .filter(Boolean),
        )}`,
    )
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
}

export function normalizeAssistantMarkdown(message) {
  const text = typeof message === 'string' ? message : ''
  const withoutRawCitations = normalizeOpenAiCitationMarkup(text)
  const withMarkdownAnchors = convertInlineAnchorsToMarkdown(withoutRawCitations)
  return normalizeMarkdownLinkDestinations(withMarkdownAnchors)
}

function stripResultOutputTags(text) {
  return text
    .replaceAll(RESULT_OUTPUT_OPEN_TAG, '')
    .replaceAll(RESULT_OUTPUT_CLOSE_TAG, '')
}

export function markdownToVisibleText(message) {
  return normalizeVisibleMarkdownText(message)
}

function pushChunk(chunks, kind, rawText) {
  const text = kind === 'text' ? stripResultOutputTags(rawText) : rawText
  if (!text) {
    return
  }

  const previous = chunks.at(-1)
  if (previous && previous.kind === kind) {
    previous.text += text
    return
  }

  chunks.push({ kind, text })
}

export function splitResultOutputChunks(message) {
  const text = typeof message === 'string' ? message : ''
  const chunks = []
  let cursor = 0

  while (cursor < text.length) {
    const openIndex = text.indexOf(RESULT_OUTPUT_OPEN_TAG, cursor)
    if (openIndex === -1) {
      pushChunk(chunks, 'text', text.slice(cursor))
      break
    }

    pushChunk(chunks, 'text', text.slice(cursor, openIndex))

    const contentStart = openIndex + RESULT_OUTPUT_OPEN_TAG.length
    const closeIndex = text.indexOf(RESULT_OUTPUT_CLOSE_TAG, contentStart)
    if (closeIndex === -1) {
      pushChunk(chunks, 'text', text.slice(contentStart))
      break
    }

    pushChunk(chunks, 'result_output', text.slice(contentStart, closeIndex))
    cursor = closeIndex + RESULT_OUTPUT_CLOSE_TAG.length
  }

  return chunks
}

export function getResultOutputTexts(message) {
  return splitResultOutputChunks(message)
    .filter((chunk) => chunk.kind === 'result_output')
    .map((chunk) => markdownToVisibleText(chunk.text).trim())
    .filter(Boolean)
}

export function hasCompleteResultOutput(message) {
  return getResultOutputTexts(message).length > 0
}

export function stripResultOutputMarkup(message) {
  return stripResultOutputTags(typeof message === 'string' ? message : '')
}

function normalizeCompletionComparisonText(message) {
  return markdownToVisibleText(stripResultOutputMarkup(message))
    .replace(/\s+/g, ' ')
    .trim()
}

export function chooseCompletedAssistantMessageText(streamedMessage, completedMessage) {
  const streamed = typeof streamedMessage === 'string' ? streamedMessage : ''
  const completed = typeof completedMessage === 'string' ? completedMessage : ''

  if (!streamed.trim()) {
    return completed
  }

  if (!hasCompleteResultOutput(streamed)) {
    return completed
  }

  if (!completed.trim()) {
    return streamed
  }

  if (hasCompleteResultOutput(completed)) {
    return completed
  }

  const streamedText = normalizeCompletionComparisonText(streamed)
  const completedText = normalizeCompletionComparisonText(completed)
  return streamedText === completedText ? streamed : completed
}

export function buildVisibleTextFromAssistantMessages(messages) {
  return buildNormalizedAssistantText(messages, markdownToVisibleText)
}

export function buildClipboardTextFromAssistantMessages(messages) {
  return buildNormalizedAssistantText(
    messages.map((message) => ({
      message: normalizeAssistantMarkdown(message?.message),
      running: message?.running,
    })),
    normalizeMarkdownCopyText,
  )
}

function buildNormalizedAssistantText(messages, normalizeText) {
  const resultTexts = []
  let fallbackText = ''

  for (const message of messages) {
    const text = typeof message?.message === 'string' ? message.message : ''
    resultTexts.push(
      ...splitResultOutputChunks(text)
        .filter((chunk) => chunk.kind === 'result_output')
        .map((chunk) => normalizeText(chunk.text).trim())
        .filter(Boolean),
    )

    if (!message?.running && text.trim()) {
      fallbackText = normalizeText(stripResultOutputMarkup(text)).trim()
    }
  }

  if (resultTexts.length > 0) {
    return resultTexts.join('\n\n').trim()
  }

  return fallbackText
}
