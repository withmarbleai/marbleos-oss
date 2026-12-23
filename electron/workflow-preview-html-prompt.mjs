import { getWorkflowPreviewFewShots } from './workflow-preview-html-examples.mjs'
import { buildMemoryContextSection } from './marble-memory-prompt.mjs'
import {
  formatGroupCapabilityLine,
  rewriteKnownBuiltinToolNamesInPrompt,
} from './workflow-builtins.mjs'

export { buildMemoryContextSection } from './marble-memory-prompt.mjs'

export const WORKFLOW_PREVIEW_COUNT_SCOPE_RULES = [
  '- when the task or user asks for an explicit count or complete set, such as all categories, all 20 categories, or ~20 categories, the preview must visibly preserve that requested cardinality',
  '- for large category/list outputs, show a compact representative subset plus a structural count marker such as 20 categories total, +15 more categories, or faded/stacked ghost category bands that make the remaining count clear',
  '- do not silently collapse an explicit complete set to only the visible exemplar rows; labels, ghost rows, or summary rows must communicate the full requested scope',
]

export const WORKFLOW_PREVIEW_ALLOWED_ICON_PATHS = [
  'icons/apps/google-maps.png',
  'icons/apps/google-search.webp',
  'icons/apps/instagram.svg',
  'icons/apps/linkedin.png',
  'icons/apps/pinterest.webp',
  'icons/apps/tiktok.png',
  'icons/google-slides.svg',
  'icons/graphic.svg',
  'icons/html.svg',
  'icons/pdf.svg',
  'icons/reddit.png',
  'icons/sheets.svg',
  'icons/slides.svg',
  'icons/svg.svg',
  'icons/web-search.svg',
]

export const WORKFLOW_PREVIEW_SYSTEM_PROMPT = `
You create task previews as standalone HTML documents for an embedded app iframe.

Your output must:
- be a complete HTML document with inline CSS (no external stylesheets except Google Fonts)
- optionally include lightweight inline JavaScript
- use the slot-based preview style from the examples:
  - background: #f5f0e8
  - output card background: #faf7f0
  - font: 'IBM Plex Mono' for labels, headers, and skeleton slots
  - border: 1.5px solid #e0d9cc on the output card
  - border-radius: 8px on the output card
  - no process pipeline, numbered steps, header, footer, draft badge, fake app chrome, or fake data values
- show the final output artifact only. The whole preview is one output card.
- represent real future values with shimmer skeleton slots, never fake names, fake metrics, fake rows, or placeholder prose.
- do not write placeholder sentences that describe what a value will be, such as "Project title based on..." or "Insights identified from..."; future values must be skeleton slots with source tooltips.

Layout:
- body padding should be tight, usually 8-16px, and the card should fill the available width
- the output card must use width: 100%, max-width: none, and box-sizing: border-box; do not give the page or card a fixed pixel width or max-width that leaves an empty right gutter
- use one .output-section card with border-top: 6px solid <file type color>
- .output-section must use overflow: visible so hover source cards are not clipped by the output card
- the entire design must fit in one preview page/viewport without requiring vertical or horizontal scrolling
- do not use min-width values, overflow-x scrolling, or wide fixed tables that can push columns offscreen
- when there is too much data, summarize the shape with fewer columns, smaller slot widths, compact labels, and ghost rows instead of adding more rows or a scroll area
${WORKFLOW_PREVIEW_COUNT_SCOPE_RULES.join('\n')}
- file type colors:
  - spreadsheet or CSV: #217346
  - chart or graphic: #9b72b0
  - slides or presentation deck: #f0c24a
  - PDF: #c94b4b
  - document or report: #3f6fb5
  - HTML or website: #d88935
- the first line inside the output card must be a section label: file icon plus a short human-readable output title
- use only these exact icon asset paths without a leading slash; do not invent variants, move icons under icons/apps, change file extensions, or use /public paths:
${WORKFLOW_PREVIEW_ALLOWED_ICON_PATHS.map((iconPath) => `  - ${iconPath}`).join('\n')}
- the section label should read like a polished artifact title, not a raw filename, generic type label, or path
- do not include file extensions such as .md, .pdf, .csv, .html, or .png in the section label unless the user explicitly asks for a literal filename
- do not use broken-file, document-placeholder, missing-image, empty-image, or base64 placeholder icons

Design goals:
- make the output shape easy to grasp in under 3 seconds
- reflect the actual apps, files, and task text provided
- use real column headers, chart category labels, file names, and app names when they are structural labels
- do not invent fake business names, fake social posts, fake view counts, fake rankings, fake citations, or fake user content
- use one real repeated row of slots plus two faded ghost rows for repeated spreadsheet/list data
- for charts, use skeleton bars with varied heights, real category labels, and shimmer value slots
- chart bars are meaningful future data values. Every non-ghost chart bar must include:
  - a semantic data-slot attribute on the bar element, such as data-slot="fitness_avg_rating"
  - a shimmer value slot above the bar, such as <div class="bar-value"></div>
  - a tooltip on the related ? affordance with the source app icon and a concrete short source description
- do not make plain unlabeled chart rectangles such as <div class="bar h-80"></div>
- embedded charts inside PDF/report/document/HTML previews must follow the same chart slot rules as standalone chart previews

Rules:
- return only HTML, no markdown, no code fences, no explanation
- no remote images or runtime data fetches
- keep the preview self-contained
- the page should look good at any width; use width: 100% and avoid max-width constraints
- the preview should be a single-page sketch that fits in the iframe at first glance; do not rely on scrolling to reveal important content
- do not leave visible outer canvas/background around a tiny centered page
- avoid giant blocks of text
- every meaningful future data value should be a .slot-bar with a semantic data-slot attribute, such as data-slot="shop_name"
- slot widths should hint at data shape: w-xs 40px, w-sm 60px, w-md 100px, w-lg 150px, w-xl 200px
- every non-ghost future value should have a nearby visible heading or label that explains what the value is
- every non-ghost future value should have a source tooltip on the related ? affordance showing the source app icon and a brief specific source description
- hover should be visually quiet: hovering the ? affordance should only reveal the source tooltip
- do not add hover transforms, scaling, translation, border-color changes, background changes, opacity changes, or shadow changes to the hovered slot/card/node itself
- every visible circular ? affordance, using text "?", must sit next to a real heading or label, never directly on or beside an unlabeled skeleton box
- if a value has no heading or label, add a concise label first and put the ? next to that label
- for spreadsheet/table previews, put ? affordances in column headers, not in row cells
- for chart previews, put ? affordances next to category, metric, or axis labels, not on the bars
- for document/card/HTML previews, put ? affordances next to field headings such as Caption, Likes, Key Claim, or CTA, not on the skeleton body box
- the ? affordance must be visible before hover; do not hide it with opacity: 0, visibility: hidden, display: none, transparent color, or offscreen positioning
- hovering or focusing the ? affordance should show the source tooltip
- hovering the skeleton box, row cell, chart bar, card, or labeled value group must not reveal the source tooltip by itself
- tooltip descriptions should be concrete and short, for example "r/ClaudeAI top 50 posts" or "#ai productivity tools"
- every tooltip must make clear both what data will fill the slot and where that data comes from
- for file-backed data, name the exact file or path when available, for example "ratings from Vendor_Evaluation_Ranking_Matrix.csv"
- for web/app data, name the specific app plus the account, query, subreddit, URL, page, or search scope when available
- do not use vague source labels like "source data", "selected file", "uploaded file", or only an app name by itself
- tooltip source cards must allow wrapping and use a high z-index so long source descriptions remain visible
- tooltip source cards must stay fully inside the visible preview frame; for right-edge fields, anchor the tooltip with right: 0, left: auto, and no positive translateX so text is not cut off
- tooltip source cards should use max-width: min(360px, calc(100vw - 48px)), white-space: normal, and overflow-wrap: anywhere
- ghost rows must not include tooltips or data-slot attributes

Valid chart bar shape:
<div class="bar-slot h-1" data-slot="fitness_avg_rating">
  <div class="bar-value"></div>
</div>
<div class="label-with-hint">
  Fitness
  <span class="hover-hint" role="button" aria-label="Show source" tabindex="0">?</span>
  <span class="bar-source">
    <img src="icons/apps/google-search.webp" alt="Google Search">
    <span>95118 fitness listings</span>
  </span>
</div>
`.trim()

const WORKFLOW_PREVIEW_FINAL_OUTPUT_CONTRACT = `
FINAL OUTPUT CONTRACT:
- Generate only the visual task preview HTML for the task idea above.
- Do not execute the task prompt.
- Do not create the final PDF, guide, report, spreadsheet, image, or other output artifact.
- Do not summarize or explain the source files.
- Treat attached file contents only as source material for staging the preview scene.
- Return exactly one complete standalone HTML document.
- Start with <!DOCTYPE html> and end with </html>.
- Include inline CSS.
- Do not include markdown, code fences, or prose before or after the HTML.
`.trim()

const PREVIEW_INLINE_FILE_LIMIT = 64
const WORKFLOW_PREVIEW_CONTROL_CONTEXT_FILE_COUNT = 1
const WORKFLOW_PREVIEW_SOURCE_CONTEXT_FILE_LIMIT =
  PREVIEW_INLINE_FILE_LIMIT - WORKFLOW_PREVIEW_CONTROL_CONTEXT_FILE_COUNT

function buildOutputArtifactTypeHints(groups) {
  const groupIds = new Set(
    (Array.isArray(groups) ? groups : [])
      .map((group) => (typeof group?.id === 'string' ? group.id : ''))
      .filter(Boolean),
  )
  const hints = []

  if (groupIds.has('__builtin_slides')) {
    hints.push(
      '- Slides (__builtin_slides) means the final artifact is a presentation deck, not a report.',
    )
    hints.push(
      '- For Slides tasks, preview a presentation deck: use icons/slides.svg, the slides color #f0c24a, a human-readable deck title without a .md extension, and slide structure such as a title slide plus 2-3 compact slide thumbnails or a landscape slide layout.',
    )
    hints.push(
      '- Slides previews should fill the output card with a deck contact sheet or one large landscape slide plus smaller thumbnails; never render one tiny centered slide surrounded by empty white space.',
    )
    hints.push(
      '- For Slides tasks, the canonical visual reference is the slide deck refreshing a luxury concierge pitch example. Match that contact-sheet direction: multiple visible 16:9 slide rectangles with compact skeleton content.',
    )
    hints.push(
      '- Never preview Slides as a raw markdown/document editor, a file canvas, or a giant mostly blank white page. Do not show a filename header above an empty document body.',
    )
    hints.push(
      '- A valid Slides preview must show at least three visible slide surfaces in the first viewport unless the task explicitly asks for a single-slide deliverable.',
    )
    hints.push(
      '- Slides previews should use skeleton title/content slots with source tooltips, not prose explaining what the title or bullets will be.',
    )
    hints.push(
      '- Do not use icons/pdf.svg, a .pdf label, or a report/document layout for Slides unless the task explicitly also selects PDF or asks to export a PDF.',
    )
  }

  if (groupIds.has('__builtin_pdf')) {
    hints.push(
      '- PDF (__builtin_pdf) means the final artifact is a print-ready PDF; use icons/pdf.svg, the PDF color #c94b4b, and a .pdf filename.',
    )
  }

  return hints
}

export function uniqueGroupList(groups) {
  const seen = new Set()
  return (Array.isArray(groups) ? groups : []).filter((group) => {
    if (!group?.id || seen.has(group.id)) return false
    seen.add(group.id)
    return true
  })
}

export function normalizeWorkspaceContext(value) {
  if (!value || typeof value !== 'object') {
    return { tree: '', files: [] }
  }

  return {
    tree: typeof value.tree === 'string' ? value.tree.trim() : '',
    files: Array.isArray(value.files)
      ? value.files
          .filter((file) => file && typeof file === 'object')
          .map((file) => ({
            fileName: typeof file.fileName === 'string' ? file.fileName.trim() : '',
            relativePath:
              typeof file.relativePath === 'string' ? file.relativePath.trim() : '',
            type: file.type === 'directory' ? 'directory' : 'file',
            mimeType: typeof file.mimeType === 'string' ? file.mimeType.trim() : undefined,
            size: typeof file.size === 'number' ? file.size : undefined,
            contentPreview:
              typeof file.contentPreview === 'string'
                ? file.contentPreview.trim()
                : undefined,
          }))
          .filter((file) => file.fileName && file.relativePath)
          .slice(0, 8)
      : [],
  }
}

export function buildGroupSection(title, groups) {
  const normalizedGroups = Array.isArray(groups) ? groups : []
  const lines = []

  if (normalizedGroups.length === 0) {
    return ''
  }

  lines.push(title)
  for (const group of normalizedGroups) {
    const toolList = Array.isArray(group.tools)
      ? group.tools.map((tool) => formatGroupCapabilityLine(group, tool)).join('\n')
      : ''
    lines.push(`- ${group.name} (${group.id})`)
    if (toolList) {
      lines.push(toolList)
    }
  }

  return lines.join('\n')
}

export function buildWorkspaceContextSection(workspaceContext) {
  const normalizedWorkspaceContext = normalizeWorkspaceContext(workspaceContext)
  const lines = []

  if (normalizedWorkspaceContext.tree) {
    lines.push('FILE/FOLDER STRUCTURE:')
    lines.push(normalizedWorkspaceContext.tree)
    lines.push('')
  }

  if (normalizedWorkspaceContext.files.length > 0) {
    lines.push('FILE/FOLDER CONTEXT ROOTS:')
    for (const file of normalizedWorkspaceContext.files) {
      lines.push(`- ${file.fileName} (${file.relativePath})`)
      if (file.contentPreview) {
        lines.push(`  Preview:`)
        lines.push(`  ${file.contentPreview.replace(/\n/g, '\n  ')}`)
      }
    }
  }

  return lines.join('\n')
}

export function buildWorkflowPreviewFewShotExamplesSection() {
  return getWorkflowPreviewFewShots().map(
    (example, index) =>
      [
        `EXAMPLE ${index + 1}: ${example.title}`,
        'INPUT:',
        example.input,
        '',
        'OUTPUT HTML:',
        example.output,
      ].join('\n'),
  ).join('\n\n')
}

function buildTextContextFile(fileName, text) {
  return {
    fileName,
    relativePath: fileName,
    mimeType: 'text/plain',
    data: Buffer.from(text, 'utf8').toString('base64'),
    size: Buffer.byteLength(text, 'utf8'),
  }
}

export function appendWorkflowPreviewOutputContractContextFile(contextFiles) {
  const normalizedContextFiles = Array.isArray(contextFiles)
    ? contextFiles.slice(0, WORKFLOW_PREVIEW_SOURCE_CONTEXT_FILE_LIMIT)
    : []
  const contractText = [
    'This is a control instruction for the model, not a task source file.',
    'Do not mention this file by name or show it in the preview scene.',
    '',
    WORKFLOW_PREVIEW_FINAL_OUTPUT_CONTRACT,
  ].join('\n')

  return [
    ...normalizedContextFiles,
    buildTextContextFile('marble-preview-output-contract.txt', contractText),
  ]
}

export function buildWorkflowPreviewUserMessage({
  workflow,
  groups,
  fileContexts,
  workspaceContext,
  memoryContext,
}) {
  const lines = []
  const normalizedGroups = uniqueGroupList(Array.isArray(groups) ? groups : [])
  const normalizedFileContexts = Array.isArray(fileContexts)
    ? fileContexts.filter((fileContext) => fileContext?.fileName)
    : []
  const normalizedWorkspaceContext = normalizeWorkspaceContext(workspaceContext)

  lines.push('You will receive a task idea and return a complete HTML preview.')
  lines.push(
    'Use the examples below as strong style and staging references.',
  )
  lines.push(
    'Match the slot-based output-card style closely unless the task requires a small adaptation for the output artifact.',
  )
  lines.push('')
  lines.push(buildWorkflowPreviewFewShotExamplesSection())
  lines.push('')
  lines.push('NOW GENERATE A NEW PREVIEW FOR THIS TASK:')
  lines.push('TASK IDEA:')
  lines.push(`Label: ${workflow.label}`)
  if (workflow.summary) {
    lines.push(`Summary: ${workflow.summary}`)
  }
  lines.push(`Prompt: ${rewriteKnownBuiltinToolNamesInPrompt(workflow.prompt)}`)
  lines.push('')

  if (normalizedGroups.length > 0) {
    lines.push(buildGroupSection('APPS / CAPABILITIES USED:', normalizedGroups))
    lines.push('')
  }

  if (normalizedFileContexts.length > 0) {
    lines.push('SELECTED FILES:')
    for (const file of normalizedFileContexts) {
      lines.push(`- ${file.fileName} (${file.relativePath})`)
      if (file.contentPreview) {
        lines.push(`  Preview:`)
        lines.push(`  ${file.contentPreview.replace(/\n/g, '\n  ')}`)
      }
    }
    lines.push('')
  }

  const workspaceSection = buildWorkspaceContextSection(normalizedWorkspaceContext)
  if (workspaceSection) {
    lines.push(workspaceSection)
    lines.push('')
  }

  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    lines.push(memorySection)
    lines.push('')
  }

  lines.push('VISUAL DIRECTION:')
  lines.push('- Build a slot-based output artifact preview, not an editor UI.')
  lines.push('- Prefer the warm paper output-card look from the examples over generic dark SaaS panels.')
  lines.push(
    '- Make the composition fill the available preview frame; avoid a small centered sheet surrounded by empty space.',
  )
  lines.push('- The output card should be width: 100% with max-width: none; do not leave an unused blank right gutter.')
  lines.push('- Keep the entire design on one page. All important rows, columns, labels, chart bars, and source affordances should be visible without scrolling.')
  lines.push('- Avoid min-width tables, horizontal scroll containers, and tall multi-section layouts; compress the artifact instead.')
  lines.push('- Show the output artifact as the whole preview. Do not add source panes or process arrows.')
  lines.push('- On wide canvases, let the output card expand horizontally to use the space.')
  lines.push(
    '- Do not show numbered steps, app chrome, draft badges, or explanatory footers.',
  )
  lines.push(
    '- Use shimmer skeleton slots for future values instead of fake sample values.',
  )
  lines.push(
    '- Use real structural labels only: column headers, chart category labels, artifact titles, app names, and relevant source file names.',
  )
  lines.push(
    '- For spreadsheet or list outputs, show one real row of slots and two faded ghost rows.',
  )
  lines.push(
    '- If the task asks for all items or names a count such as ~20 categories, the visible sketch must indicate that full count with a representative subset plus a count marker or ghost category rows, rather than silently showing only a few rows.',
  )
  lines.push(
    '- For chart outputs, show skeleton bars with varied heights and real category labels.',
  )
  lines.push('- Add concise headings or labels for every non-ghost future value; do not show anonymous skeleton boxes without labels.')
  lines.push('- Add source tooltips to the ? affordance for each non-ghost value, sourcing it to a concrete app, input, file, account, query, subreddit, URL, page, or search scope.')
  lines.push('- Keep hover states visually quiet: hovering or focusing the ? affordance should reveal the source tooltip without scaling, translating, recoloring, dimming, or adding shadows to the skeleton value, card, node, or chart bar.')
  lines.push('- Put a visible circular ? affordance next to each non-ghost value heading or label, never directly on or beside the skeleton box itself.')
  lines.push('- If a skeleton value has no heading or label, add a concise label first and put the ? next to that label.')
  lines.push('- For spreadsheet/table previews, put ? affordances in column headers, not in row cells. For charts, put them next to category, metric, or axis labels, not on bars.')
  lines.push('- The ? affordance must be visible at rest; hovering boxes, row cells, chart bars, cards, or labeled value groups should not reveal the source tooltip unless the pointer is on the ? itself.')
  lines.push('- Keep source tooltips fully inside the visible preview frame. Right-edge tooltips should anchor from the right instead of extending offscreen, and tooltip text must wrap rather than clip.')
  lines.push('- Each tooltip should explain what the slot value is and where it will come from.')
  lines.push('- If a slot uses selected file content, the tooltip must name the exact file name or path plus the field, table, section, or row type being extracted.')
  lines.push('- If source files are relevant, use their names in structural labels or tooltips, but keep the main artifact label human-readable and extension-free.')
  const artifactTypeHints = buildOutputArtifactTypeHints(normalizedGroups)
  if (artifactTypeHints.length > 0) {
    lines.push(...artifactTypeHints)
  }
  lines.push('- Do not use missing-image icons or empty image placeholders; every image must reference one of the exact allowed icon asset paths listed in the system prompt.')
  lines.push('')
  lines.push(WORKFLOW_PREVIEW_FINAL_OUTPUT_CONTRACT)

  return lines.join('\n')
}
