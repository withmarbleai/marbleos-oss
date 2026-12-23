import { getBuiltinAppDefinition } from '../builtin-apps.mjs'

const WRITABLE_SANDBOX_MODES = new Set(['workspace-write', 'danger-full-access'])

function buildBuiltinPromptSection(groupId, sandboxMode) {
  const canWriteArtifacts = WRITABLE_SANDBOX_MODES.has(sandboxMode)

  switch (groupId) {
    case '__builtin_web_search':
      return [
        '- Google Search means Marble\'s built-in live web research capability.',
        '- Use the available web search tooling directly when current information or citations are needed.',
        '- Do not refer to fake app or function identifiers in your response.',
      ]

    case '__builtin_pdf': {
      if (!canWriteArtifacts) {
        return [
          '- PDF means Marble\'s built-in PDF export capability.',
          '- Because this sandbox is read-only, you cannot persist a PDF artifact.',
          '- Return a complete print-ready HTML document instead of raw PDF bytes.',
          '- Keep the HTML self-contained with inline CSS and no remote assets.',
        ]
      }

      return [
        '- PDF means Marble\'s built-in PDF export capability.',
        '- Create complete, print-ready HTML instead of trying to emit raw PDF bytes yourself.',
        '- Invoke the MCP tool named `write_pdf_from_html` from the `marble_tools` server with either HTML or an HTML file path and the chosen workspace-relative PDF path as `outputPath`.',
        '- For fixed-size visual pages, slide-style decks, or exports where PNG/PDF parity matters, invoke the MCP tool named `render_html_css_pages` from the `marble_tools` server instead.',
        '- When visual QA matters for that render, request `format: "png"` or `format: "both"` so `pageImages` are available.',
        '- After `render_html_css_pages`, call native `view_image` for any `pageImages[].path` whose rendered layout, typography, or visual details you need to rely on.',
        '- If an attached PDF or deck is a visual/style reference, invoke the MCP tool named `render_pdf_pages` from the `marble_tools` server to render all pages and view the contact-sheet overview.',
        '- After `render_pdf_pages`, call native `view_image` for any `pageImages[].path` whose layout, typography, or visual details you need to rely on.',
        '- Do not type `marble_tools.*` names into a shell; they are MCP tools, not command-line programs.',
        '- For large documents or already-written HTML, pass `htmlPath` to the tool instead of sending the whole document as tool input.',
        '- Use only inline assets, data URLs, or workspace-relative asset paths.',
        '- Prefer CSS that prints cleanly, including `@page` when page size or margins matter.',
      ]
    }

    case '__builtin_sheets': {
      return [
        '- Spreadsheet means Marble\'s built-in structured table capability.',
        '- Use `marble_tools.list_table_sheets` before reading workbook data when you need to inspect available sheet names.',
        '- Use `marble_tools.read_table` to inspect CSV, TSV, XLSX, or XLS data instead of treating spreadsheets as opaque files.',
        '- Use `marble_tools.write_table` when you need to save a cleaned or transformed table.',
        ...(canWriteArtifacts
          ? ['- Prefer CSV output unless the task specifically needs multiple workbook sheets or Excel formatting.']
          : ['- Because this sandbox is read-only, analyze the table data without trying to write new files.']),
      ]
    }

    case '__builtin_svg': {
      if (!canWriteArtifacts) {
        return [
          '- Graphic means Marble\'s built-in GPT Image generation capability.',
          '- Do not open, browse to, or mention any external app, website, or product named Graphic.',
          '- Because this sandbox is read-only, fail clearly and explain that Graphic needs workspace write access to save the generated image.',
          '- Do not fall back to generating SVG markup directly.',
        ]
      }

      return [
        '- Graphic means Marble\'s built-in GPT Image generation capability.',
        '- Do not open, browse to, or mention any external app, website, or product named Graphic.',
        '- Call `marble_tools.generate_graphic_with_gpt_image` with a clear image prompt and the chosen workspace-relative image path as `outputPath`.',
        '- Do not use the Codex `imagegen` skill for this built-in capability.',
        '- Always use the GPT Image tool for Graphic output.',
      ]
    }

    case '__builtin_slides': {
      return [
        '- Slides means Marble\'s built-in presentation deck capability.',
        '- Create fixed-size slide pages with HTML/CSS.',
        ...(canWriteArtifacts
          ? [
              '- Invoke the MCP tool named `render_html_css_pages` from the `marble_tools` server with `mode: "deck"` and the intended slide width and height to render or export the deck.',
              '- When visual QA matters, render with `format: "png"` or `format: "both"` so `pageImages` are available.',
              '- After rendering, call native `view_image` for any `pageImages[].path` whose rendered layout, typography, or visual details you need to rely on.',
              '- Use PDF, PNG, or both based on what the user requested and what they would benefit from seeing.',
              '- Do not type `marble_tools.*` names into a shell; they are MCP tools, not command-line programs.',
            ]
          : ['- Because this sandbox is read-only, return the complete self-contained deck HTML/CSS in a fenced `html` code block.']),
      ]
    }

    case '__builtin_html': {
      return [
        '- HTML means Marble\'s built-in standalone HTML capability.',
        '- Create a complete self-contained HTML document with inline CSS and only lightweight inline JavaScript when needed.',
        ...(canWriteArtifacts
          ? [
              '- For visual QA of website-like HTML, invoke the MCP tool named `render_html_css_pages` from the `marble_tools` server with `mode: "viewport"` so the page is captured as normal browser-flow HTML instead of paginated print output.',
              '- Request `format: "png"` or `format: "both"` so `pageImages` are available for visual QA.',
              '- After rendering, call native `view_image` for any `pageImages[].path` whose rendered layout, typography, or visual details you need to rely on.',
              '- Use `mode: "deck"` only for fixed artboards, slides, posters, and other deliberately fixed-size canvases.',
              '- Do not type `marble_tools.*` names into a shell; they are MCP tools, not command-line programs.',
            ]
          : ['- Because this sandbox is read-only, return the complete HTML in a fenced `html` code block.']),
      ]
    }

    default:
      return []
  }
}

export function buildBuiltinCapabilityPromptContextFromGroupIds({
  groupIds = [],
  sandboxMode,
} = {}) {
  if (groupIds.length === 0) {
    return ''
  }

  const lines = ['Builtin capability context:']

  for (const groupId of groupIds) {
    const definition = getBuiltinAppDefinition(groupId)
    if (!definition) {
      continue
    }

    const sectionLines = buildBuiltinPromptSection(
      groupId,
      sandboxMode,
    )
    if (sectionLines.length === 0) {
      continue
    }

    if (lines.length > 1) {
      lines.push('')
    }

    lines.push(`- ${definition.name}:`)
    for (const line of sectionLines) {
      lines.push(`  ${line}`)
    }
  }

  return lines.join('\n')
}
