type WorkflowPreviewRunContextInput = {
  workflow: {
    label: string
    summary?: string
  }
  previewHtml: string
  editHistory?: WorkflowPreviewPromptEditHistoryItem[]
}

const MAX_VISIBLE_TEXT_CHARS = 6000
const MAX_SUBHEADING_COUNT = 40
const MAX_EDIT_HISTORY_COUNT = 12

const HEADING_SELECTOR = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  '[role="heading"]',
  '[class*="heading" i]',
  '[class*="title" i]',
  '[class*="subtitle" i]',
  '[class*="section" i]',
  '[class*="label" i]',
  '[class*="caption" i]',
  '[class*="eyebrow" i]',
  '[class*="kicker" i]',
  '[id*="heading" i]',
  '[id*="title" i]',
  '[id*="section" i]',
].join(',')

function normalizePreviewText(value: string) {
  return value.replace(/\s+/g, ' ').trim()
}

function pushUnique(list: string[], value: string, maxCount = Number.POSITIVE_INFINITY) {
  const normalized = normalizePreviewText(value)
  if (!normalized || list.length >= maxCount) {
    return
  }

  const key = normalized.toLowerCase()
  if (list.some((item) => item.toLowerCase() === key)) {
    return
  }

  list.push(normalized)
}

function truncateText(value: string, maxChars: number) {
  if (value.length <= maxChars) {
    return value
  }

  return `${value.slice(0, maxChars).trim()}\n[truncated]`
}

function isLikelySubheading(value: string) {
  const normalized = normalizePreviewText(value)
  if (normalized.length < 3 || normalized.length > 90) {
    return false
  }

  const words = normalized.split(/\s+/)
  if (words.length > 10) {
    return false
  }

  if (/[.!?]$/.test(normalized)) {
    return false
  }

  const letters = normalized.match(/[A-Za-z]/g) ?? []
  if (letters.length < 3) {
    return false
  }

  const uppercaseLetters = letters.filter((letter) => letter === letter.toUpperCase())
  return uppercaseLetters.length / letters.length >= 0.55
}

function collectTextNodes(root: Node, values: string[]) {
  if (root.nodeType === Node.TEXT_NODE) {
    pushUnique(values, root.textContent ?? '')
    return
  }

  if (!(root instanceof Element)) {
    root.childNodes.forEach((child) => collectTextNodes(child, values))
    return
  }

  if (['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT'].includes(root.tagName)) {
    return
  }

  root.childNodes.forEach((child) => collectTextNodes(child, values))
}

function summarizePreviewHtml(previewHtml: string) {
  const titleValues: string[] = []
  const subheadings: string[] = []
  const visibleTextValues: string[] = []

  if (typeof DOMParser === 'undefined') {
    const strippedText = normalizePreviewText(
      previewHtml
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' '),
    )
    return {
      title: '',
      subheadings: [],
      visibleText: strippedText,
    }
  }

  const document = new DOMParser().parseFromString(previewHtml, 'text/html')
  document.querySelectorAll('script, style, template, noscript').forEach((element) => {
    element.remove()
  })

  document.querySelectorAll('title, h1').forEach((element) => {
    pushUnique(titleValues, element.textContent ?? '', 3)
  })

  document.querySelectorAll(HEADING_SELECTOR).forEach((element) => {
    pushUnique(subheadings, element.textContent ?? '', MAX_SUBHEADING_COUNT)
  })

  collectTextNodes(document.body || document.documentElement, visibleTextValues)
  visibleTextValues.forEach((value) => {
    if (isLikelySubheading(value)) {
      pushUnique(subheadings, value, MAX_SUBHEADING_COUNT)
    }
  })

  return {
    title: titleValues[0] ?? '',
    subheadings,
    visibleText: truncateText(visibleTextValues.join('\n'), MAX_VISIBLE_TEXT_CHARS),
  }
}

function buildPreviewEditHistorySection(editHistory: WorkflowPreviewPromptEditHistoryItem[]) {
  if (editHistory.length === 0) {
    return []
  }

  const lines = ['Preview edit history:']
  editHistory.slice(-MAX_EDIT_HISTORY_COUNT).forEach((edit, index) => {
    const targetText = edit.targetText ? `; target text: ${normalizePreviewText(edit.targetText)}` : ''
    lines.push(
      `${index + 1}. ${edit.scope}: ${normalizePreviewText(edit.instruction)}; target tag: ${edit.targetTag}${targetText}`,
    )
  })
  return lines
}

export function buildWorkflowPreviewRunContext(input: WorkflowPreviewRunContextInput) {
  const previewHtml = input.previewHtml.trim()
  if (!previewHtml) {
    return ''
  }

  const summary = summarizePreviewHtml(previewHtml)
  const lines = [
    'Advisory task preview context:',
    'This context comes from a lightweight task preview sketch.',
    'Treat it as a suggestion about the user\'s intended direction, not as a contract, screenshot, or rigid template.',
    'The runnable prompt, explicit user instructions, source data, and tool results take precedence when they conflict.',
    'Use the output form best suited to the task; do not force the output to match the preview if another format, structure, or level of detail fits better.',
    'Use these signals only for high-level output type, sections, labels, and user-applied preview edits.',
    'If an advisory preview image is attached, treat it with the same priority: useful inspiration, not a required final shape.',
    'Do not mention that hidden preview context was provided.',
    '',
    'Task:',
    `- Label: ${input.workflow.label}`,
  ]

  if (input.workflow.summary?.trim()) {
    lines.push(`- Summary: ${input.workflow.summary.trim()}`)
  }

  if (summary.title) {
    lines.push('', 'Preview title:', summary.title)
  }

  if (summary.subheadings.length > 0) {
    lines.push('', 'Preview subheadings and labels:')
    summary.subheadings.forEach((subheading) => {
      lines.push(`- ${subheading}`)
    })
  }

  if (summary.visibleText) {
    lines.push('', 'Preview visible text:', summary.visibleText)
  }

  lines.push(...['', ...buildPreviewEditHistorySection(input.editHistory ?? [])])

  return lines.join('\n').trim()
}
