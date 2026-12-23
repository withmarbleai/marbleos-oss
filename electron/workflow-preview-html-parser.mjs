export function stripCodeFences(rawText) {
  if (typeof rawText !== 'string') {
    return ''
  }

  const fencedMatch = rawText.match(/```(?:html)?\s*([\s\S]*?)```/i)
  if (fencedMatch) {
    return fencedMatch[1].trim()
  }

  return rawText.trim()
}

export function extractHtmlDocument(rawText) {
  const stripped = stripCodeFences(rawText)
  if (!stripped) {
    return ''
  }

  const explicitDocument = extractExplicitHtmlDocument(stripped)
  if (explicitDocument) {
    return explicitDocument
  }

  if (/^</.test(stripped)) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body>
${stripped}
</body>
</html>`
  }

  return ''
}

function extractExplicitHtmlDocument(rawText) {
  const stripped = stripCodeFences(rawText)
  if (!stripped) {
    return ''
  }

  const doctypeMatch = stripped.match(/<!doctype html[\s\S]*<\/html>/i)
  if (doctypeMatch) {
    return doctypeMatch[0].trim()
  }

  const htmlMatch = stripped.match(/<html[\s\S]*<\/html>/i)
  if (htmlMatch) {
    return `<!DOCTYPE html>\n${htmlMatch[0].trim()}`
  }

  return ''
}

function sanitizeReplacementHtml(rawText) {
  const stripped = stripCodeFences(rawText)
  if (!stripped) {
    return ''
  }

  const bodyMatch = stripped.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  if (bodyMatch) {
    return bodyMatch[1].trim()
  }

  const htmlMatch = stripped.match(/<html[\s\S]*<\/html>/i)
  if (htmlMatch) {
    return htmlMatch[0]
      .replace(/<!doctype[^>]*>/gi, '')
      .replace(/<html[^>]*>/i, '')
      .replace(/<\/html>/i, '')
      .replace(/<head[\s\S]*?<\/head>/i, '')
      .trim()
  }

  return stripped
}

export function parseWorkflowPreviewEditResponse(rawText, currentHtml, target) {
  const stripped = stripCodeFences(rawText)
  if (!stripped) {
    return { scope: 'element', html: target.outerHTML }
  }

  let scope = 'element'
  let remainder = stripped

  if (/^SCOPE:preview\b/i.test(remainder)) {
    scope = 'preview'
    remainder = remainder.replace(/^SCOPE:preview\b\s*/i, '')
  } else if (/^SCOPE:room\b/i.test(remainder)) {
    scope = 'preview'
    remainder = remainder.replace(/^SCOPE:room\b\s*/i, '')
  } else if (/^SCOPE:remove\b/i.test(remainder)) {
    scope = 'remove'
    remainder = remainder.replace(/^SCOPE:remove\b\s*/i, '')
  } else if (/^SCOPE:element\b/i.test(remainder)) {
    scope = 'element'
    remainder = remainder.replace(/^SCOPE:element\b\s*/i, '')
  }

  if (scope === 'remove') {
    return { scope, html: '' }
  }

  if (scope === 'preview') {
    const html = extractHtmlDocument(remainder)
    return { scope, html: html || currentHtml }
  }

  const explicitPreviewHtml = extractExplicitHtmlDocument(remainder)
  if (explicitPreviewHtml) {
    return { scope: 'preview', html: explicitPreviewHtml }
  }

  const html = sanitizeReplacementHtml(remainder)
  return { scope, html: html.trim() ? html : target.outerHTML }
}
