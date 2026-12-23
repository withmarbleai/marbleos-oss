import fs from 'node:fs/promises'

function normalizeToAscii(text) {
  return text
    .normalize('NFKD')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, '')
}

export async function readPdfTextWithMetadata(pdfPath, options = {}) {
  const maxChars =
    typeof options.maxChars === 'number' && Number.isFinite(options.maxChars)
      ? Math.max(1, Math.floor(options.maxChars))
      : null
  const appendTruncationNotice = options.appendTruncationNotice !== false
  const asciiOnly = options.asciiOnly !== false
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const data = new Uint8Array(await fs.readFile(pdfPath))
  const pdf = await getDocument({ data, useSystemFonts: true }).promise
  const pages = []
  let extractedTextContentCharCount = 0

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum)
    const content = await page.getTextContent()
    const rawPageText = content.items
      .map((item) => (typeof item.str === 'string' ? item.str : ''))
      .join(' ')
    const pageText = (asciiOnly ? normalizeToAscii(rawPageText) : rawPageText)
      .replace(/\s+/g, ' ')
      .trim()
    extractedTextContentCharCount += pageText.length
    pages.push(`--- PAGE ${pageNum} ---\n${pageText}`)
  }

  const joined = pages.join('\n\n')
  if (maxChars !== null && joined.length > maxChars) {
    const textWithoutNotice = joined.slice(0, maxChars)
    if (!appendTruncationNotice) {
      return {
        text: textWithoutNotice,
        pageCount: pdf.numPages,
        extractedCharCount: joined.length,
        extractedTextContentCharCount,
        returnedCharCount: textWithoutNotice.length,
        truncated: true,
        maxChars,
      }
    }

    const text = `${textWithoutNotice}\n\n[Truncated at ${maxChars} characters; PDF has ${pdf.numPages} pages total.]`
    return {
      text,
      pageCount: pdf.numPages,
      extractedCharCount: joined.length,
      extractedTextContentCharCount,
      returnedCharCount: text.length,
      truncated: true,
      maxChars,
    }
  }

  return {
    text: joined,
    pageCount: pdf.numPages,
    extractedCharCount: joined.length,
    extractedTextContentCharCount,
    returnedCharCount: joined.length,
    truncated: false,
    maxChars,
  }
}

export async function readPdfText(pdfPath, options = {}) {
  const result = await readPdfTextWithMetadata(pdfPath, options)
  return result.text
}
