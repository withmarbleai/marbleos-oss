import path from 'node:path'
import { pathToFileURL } from 'node:url'

export function buildDirectoryFileBaseHref(filePath) {
  const directoryPath = path.dirname(path.resolve(filePath))
  const directoryUrlPath = directoryPath.endsWith(path.sep)
    ? directoryPath
    : `${directoryPath}${path.sep}`

  return pathToFileURL(directoryUrlPath).toString()
}

export function injectBaseHrefIntoHtmlDocument(htmlDocument, baseHref) {
  const baseTag = `<base href="${baseHref}" />`
  const stripped = typeof htmlDocument === 'string' ? htmlDocument.trim() : ''
  const withoutBaseTag = stripped.replace(/<base\b[^>]*>\s*/gi, '')

  if (!withoutBaseTag) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  ${baseTag}
</head>
<body></body>
</html>`
  }

  if (/<head\b[^>]*>/i.test(withoutBaseTag)) {
    return withoutBaseTag.replace(/<head\b([^>]*)>/i, (match) => `${match}\n  ${baseTag}`)
  }

  if (/<html\b[^>]*>/i.test(withoutBaseTag)) {
    return withoutBaseTag.replace(
      /<html\b[^>]*>/i,
      (match) => `${match}\n<head>\n  ${baseTag}\n</head>`,
    )
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  ${baseTag}
</head>
<body>
${withoutBaseTag}
</body>
</html>`
}
