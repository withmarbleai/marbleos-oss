function findClosingBracket(text, startIndex, openChar, closeChar) {
  let depth = 0
  for (let index = startIndex; index < text.length; index += 1) {
    const char = text[index]
    if (char === '\\') {
      index += 1
      continue
    }

    if (char === openChar) {
      depth += 1
      continue
    }

    if (char === closeChar) {
      depth -= 1
      if (depth === 0) {
        return index
      }
    }
  }

  return -1
}

function parseMarkdownLinkAt(text, openBracketIndex) {
  const closeBracketIndex = findClosingBracket(text, openBracketIndex, '[', ']')
  if (closeBracketIndex === -1) {
    return null
  }

  const label = text.slice(openBracketIndex + 1, closeBracketIndex)
  const targetStartIndex = closeBracketIndex + 1
  if (text[targetStartIndex] === '(') {
    const targetEndIndex = findClosingBracket(text, targetStartIndex, '(', ')')
    if (targetEndIndex === -1) {
      return null
    }

    return {
      label,
      target: text.slice(targetStartIndex + 1, targetEndIndex),
      endIndex: targetEndIndex + 1,
    }
  }

  if (text[targetStartIndex] === '[') {
    const referenceEndIndex = findClosingBracket(text, targetStartIndex, '[', ']')
    if (referenceEndIndex === -1) {
      return null
    }

    return {
      label,
      reference: text.slice(targetStartIndex + 1, referenceEndIndex),
      endIndex: referenceEndIndex + 1,
    }
  }

  return null
}

function normalizeMarkdownReferenceId(value) {
  return value.trim().replace(/[ \t\n]+/g, ' ').toLowerCase()
}

function collectMarkdownReferenceTargets(text) {
  const targets = new Map()
  const definitionPattern =
    /^[ \t]{0,3}\[([^\]\n]+)\]:[ \t]*(?:<([^>\n]+)>|(\S+))/gm

  for (const match of text.matchAll(definitionPattern)) {
    targets.set(normalizeMarkdownReferenceId(match[1]), match[2] || match[3])
  }

  return targets
}

function stripInlineMarkdownFormatting(text) {
  return text
    .replace(/<\/?[^>\n]+>/g, '')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/\\([\\`*_[\]{}()#+\-.!>|])/g, '$1')
}

const COPY_HTML_FORMATTING_TAG_PATTERN =
  /<\/?(?:a|abbr|b|blockquote|br|code|del|details|div|em|h[1-6]|hr|i|kbd|li|mark|ol|p|pre|q|s|samp|small|span|strong|sub|summary|sup|table|tbody|td|tfoot|th|thead|tr|u|ul|var)(?:\s[^<>\n]*)?\s*\/?>/gi

function stripInlineMarkdownFormattingForCopy(text) {
  return text
    .replace(COPY_HTML_FORMATTING_TAG_PATTERN, '')
    .replace(/(^|[\s([{"'])\*\*(?=\S)(.*?\S)\*\*(?=$|[\s)\]}"'.,!?;:])/g, '$1$2')
    .replace(/(^|[\s([{"'])__(?=\S)(.*?\S)__(?=$|[\s)\]}"'.,!?;:])/g, '$1$2')
    .replace(/(^|[\s([{"'])\*(?!\*)(?=\S)(.*?\S)\*(?!\*)(?=$|[\s)\]}"'.,!?;:])/g, '$1$2')
    .replace(/(^|[\s([{"'])_(?!_)(?=\S)(.*?\S)_(?!_)(?=$|[\s)\]}"'.,!?;:])/g, '$1$2')
    .replace(/~~(?=\S)(.*?\S)~~/g, '$1')
    .replace(/\\([\\`*_[\]{}()#+\-.!>|])/g, '$1')
}

function createMarkdownCopyProtection() {
  const protectedSegments = []

  return {
    protect(value) {
      const token = `\x1eMARBLECOPYSEGMENT${protectedSegments.length}\x1f`
      protectedSegments.push(value)
      return token
    },
    restore(value) {
      let output = value
      for (let pass = 0; pass <= protectedSegments.length; pass += 1) {
        const restored = output.replace(
          /\x1eMARBLECOPYSEGMENT(\d+)\x1f/g,
          (_match, segmentIndex) => protectedSegments[Number(segmentIndex)],
        )
        if (restored === output) {
          return output
        }
        output = restored
      }
      return output
    },
  }
}

function protectFencedMarkdownCodeForCopy(text, protect) {
  const lines = text.split('\n')
  const output = []

  for (let index = 0; index < lines.length; index += 1) {
    const openingFence = lines[index].match(/^[ \t]{0,3}(`{3,}|~{3,})[^\n]*$/)
    if (!openingFence) {
      output.push(lines[index])
      continue
    }

    const fenceCharacter = openingFence[1][0]
    const closingFencePattern = new RegExp(
      `^[ \\t]{0,3}${fenceCharacter}{${openingFence[1].length},}[ \\t]*$`,
    )
    let closingIndex = index + 1
    while (
      closingIndex < lines.length &&
      !closingFencePattern.test(lines[closingIndex])
    ) {
      closingIndex += 1
    }

    if (closingIndex === lines.length) {
      output.push(lines[index])
      continue
    }

    output.push(protect(lines.slice(index + 1, closingIndex).join('\n')))
    index = closingIndex
  }

  return output.join('\n')
}

function findClosingBacktickRun(text, startIndex, runLength) {
  let index = startIndex
  while (index < text.length) {
    const openingIndex = text.indexOf('`', index)
    if (openingIndex === -1) {
      return -1
    }

    let closingIndex = openingIndex
    while (text[closingIndex] === '`') {
      closingIndex += 1
    }
    if (closingIndex - openingIndex === runLength) {
      return openingIndex
    }
    index = closingIndex
  }

  return -1
}

function protectInlineMarkdownCodeForCopy(text, protect) {
  let output = ''
  let index = 0

  while (index < text.length) {
    if (text[index] !== '`') {
      output += text[index]
      index += 1
      continue
    }

    let delimiterEndIndex = index
    while (text[delimiterEndIndex] === '`') {
      delimiterEndIndex += 1
    }
    const delimiterLength = delimiterEndIndex - index
    const closingIndex = findClosingBacktickRun(
      text,
      delimiterEndIndex,
      delimiterLength,
    )
    if (closingIndex === -1) {
      output += text.slice(index, delimiterEndIndex)
      index = delimiterEndIndex
      continue
    }

    let code = text.slice(delimiterEndIndex, closingIndex).replace(/\n/g, ' ')
    if (code.startsWith(' ') && code.endsWith(' ') && /\S/.test(code)) {
      code = code.slice(1, -1)
    }
    output += protect(code)
    index = closingIndex + delimiterLength
  }

  return output
}

function protectMarkdownLinksForCopy(text, protect) {
  const referenceTargets = collectMarkdownReferenceTargets(text)
  const protectLink = (label, target) => {
    return protect(
      `[${stripInlineMarkdownFormattingForCopy(label)}](${target})`,
    )
  }

  let markdownOutput = ''
  let index = 0
  while (index < text.length) {
    const char = text[index]
    const imageLinkStart = char === '!' && text[index + 1] === '['
    const regularLinkStart = char === '['

    if (imageLinkStart || regularLinkStart) {
      const openBracketIndex = imageLinkStart ? index + 1 : index
      const link = parseMarkdownLinkAt(text, openBracketIndex)
      if (link) {
        const referenceId = normalizeMarkdownReferenceId(
          link.reference || link.label,
        )
        const target = link.target || referenceTargets.get(referenceId)
        markdownOutput += target
          ? protectLink(link.label, target)
          : stripInlineMarkdownFormatting(link.label)
        index = link.endIndex
        continue
      }
    }

    markdownOutput += char
    index += 1
  }

  const textWithProtectedAnchors = markdownOutput.replace(
    /<a\s+[^>]*href=(['"])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi,
    (_match, _quote, target, label) => protectLink(label, target),
  )

  return textWithProtectedAnchors.replace(
    /<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^<>\s]+|[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?)>/g,
    (_match, target) => {
      const href = target.includes(':') ? target : `mailto:${target}`
      return protectLink(target, href)
    },
  )
}

function protectMarkdownContentForCopy(text) {
  const protection = createMarkdownCopyProtection()
  const withoutFences = protectFencedMarkdownCodeForCopy(
    text,
    protection.protect,
  )
  const withProtectedCode = protectInlineMarkdownCodeForCopy(
    withoutFences,
    protection.protect,
  )

  return {
    text: protectMarkdownLinksForCopy(withProtectedCode, protection.protect),
    restore: protection.restore,
  }
}

function replaceMarkdownLinksWithLabels(text) {
  let output = ''
  let index = 0

  while (index < text.length) {
    const char = text[index]
    const imageLinkStart = char === '!' && text[index + 1] === '['
    const regularLinkStart = char === '['

    if (imageLinkStart || regularLinkStart) {
      const openBracketIndex = imageLinkStart ? index + 1 : index
      const link = parseMarkdownLinkAt(text, openBracketIndex)
      if (link) {
        output += link.label
        index = link.endIndex
        continue
      }
    }

    output += char
    index += 1
  }

  return output
}

function replaceHtmlAnchorsWithLabels(text) {
  return text.replace(
    /<a\s+[^>]*>([\s\S]*?)<\/a>/gi,
    (_match, label) => String(label).replace(/<[^>\n]+>/g, ''),
  )
}

function stripMarkdownTables(line, preserveLiteralPipes) {
  const trimmed = line.trim()
  if (!trimmed.includes('|')) {
    return line
  }

  if (/^\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed)) {
    return null
  }

  if (
    preserveLiteralPipes &&
    (!trimmed.startsWith('|') || !trimmed.endsWith('|'))
  ) {
    return line
  }

  return trimmed.replace(/^\|+|\|+$/g, '').replace(/\|+/g, ' ')
}

const MARKDOWN_LIST_PREFIX_PATTERN =
  /^[ \t]*([-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/

function normalizeMarkdownListPrefix(line, preserveListMarkers) {
  if (!preserveListMarkers) {
    return line.replace(MARKDOWN_LIST_PREFIX_PATTERN, '')
  }

  return line.replace(MARKDOWN_LIST_PREFIX_PATTERN, (_match, marker) => {
    const visibleMarker = /^\d/.test(marker) ? marker : '-'
    return `${visibleMarker} `
  })
}

function normalizeMarkdownLine(
  line,
  { preserveListMarkers, preserveLiteralPipes },
) {
  const withoutTableFormatting = stripMarkdownTables(
    line,
    preserveLiteralPipes,
  )
  if (withoutTableFormatting === null) {
    return null
  }

  const withoutBlockFormatting = withoutTableFormatting
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/g, '')
    .replace(/^[ \t]*>[ \t]?/g, '')

  return normalizeMarkdownListPrefix(
    withoutBlockFormatting,
    preserveListMarkers,
  )
    .replace(/[ \t]+/g, ' ')
    .trim()
}

function normalizeMarkdownText(
  value,
  { preserveListMarkers, preserveMarkdownLinks },
) {
  const rawText = typeof value === 'string' ? value : ''
  const normalizedLineEndings = rawText.replace(/\r\n?/g, '\n')
  const copyContent = preserveMarkdownLinks
    ? protectMarkdownContentForCopy(normalizedLineEndings)
    : null
  const normalizedLinks = copyContent
    ? copyContent.text
    : replaceMarkdownLinksWithLabels(
        replaceHtmlAnchorsWithLabels(normalizedLineEndings),
      )
  const withoutReferenceMetadata = normalizedLinks
    .replace(/^[ \t]{0,3}\[[^\]\n]+]:[^\n]*(?:\n[ \t]+[^\n]*)*/gm, '')
    .replace(/^[ \t]{0,3}\[\^[^\]\n]+]:[^\n]*(?:\n[ \t]+[^\n]*)*/gm, '')
  const withoutBareUrls = preserveMarkdownLinks
    ? withoutReferenceMetadata
    : withoutReferenceMetadata
        .replace(/\bhttps?:\/\/[^\s<>)\]]+/gi, '')
        .replace(/\bwww\.[^\s<>)\]]+/gi, '')
  const text = withoutBareUrls
    .replace(/^\s*(```|~~~).*$/gm, '')
    .replace(/\uE200cite(?:[\s\S]*?)\uE201/g, '')
    .replace(/\bcite(?:\s+turn\d+(?:search|view)\d+)+\b/g, '')
    .replace(/\[\^[^\]\n]+\]/g, '')
  const withoutInlineFormatting = preserveMarkdownLinks
    ? stripInlineMarkdownFormattingForCopy(text)
    : stripInlineMarkdownFormatting(text)

  const normalizedText = withoutInlineFormatting
    .split('\n')
    .map((line) =>
      normalizeMarkdownLine(line, {
        preserveListMarkers,
        preserveLiteralPipes: preserveMarkdownLinks,
      }),
    )
    .filter((line) => line !== null)
    .join('\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return copyContent ? copyContent.restore(normalizedText) : normalizedText
}

export function normalizeVisibleMarkdownText(value) {
  return normalizeMarkdownText(value, {
    preserveListMarkers: false,
    preserveMarkdownLinks: false,
  })
}

export function normalizeMarkdownCopyText(value) {
  return normalizeMarkdownText(value, {
    preserveListMarkers: true,
    preserveMarkdownLinks: true,
  })
}
