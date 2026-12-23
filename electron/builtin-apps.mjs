import { BUILTIN_APP_EXAMPLES_BY_ID } from './prompts/builtin-app-example-prompts.mjs'

const BUILTIN_APP_DEFINITIONS = Object.freeze({
  __builtin_web_search: Object.freeze({
    id: '__builtin_web_search',
    name: 'Google Search',
    iconPath: 'icons/apps/google-search.webp',
    color: '#4a90d9',
    legacyToolNames: Object.freeze(['web_search']),
    runtime: Object.freeze({
      mode: 'provider',
    }),
    capabilities: Object.freeze([
      Object.freeze({
        displayName: 'Search the Web',
        description:
          'Search the live web through Codex for current information, articles, documentation, or answers.',
        examples: BUILTIN_APP_EXAMPLES_BY_ID.__builtin_web_search,
      }),
    ]),
  }),
  __builtin_pdf: Object.freeze({
    id: '__builtin_pdf',
    name: 'PDF',
    iconPath: 'icons/pdf.svg',
    color: '#e74c3c',
    legacyToolNames: Object.freeze(['pdf_generate']),
    runtime: Object.freeze({
      mode: 'postprocess_pdf',
      outputFileName: 'document.pdf',
    }),
    capabilities: Object.freeze([
      Object.freeze({
        displayName: 'Generate PDF',
        description:
          'Create a formatted PDF document from workspace content through a print-ready HTML intermediate.',
        examples: BUILTIN_APP_EXAMPLES_BY_ID.__builtin_pdf,
      }),
    ]),
  }),
  __builtin_sheets: Object.freeze({
    id: '__builtin_sheets',
    name: 'Spreadsheet',
    iconPath: 'icons/sheets.svg',
    color: '#0f9d58',
    legacyToolNames: Object.freeze(['sheets_analyze']),
    runtime: Object.freeze({
      mode: 'structured-data',
      outputFileName: 'table.csv',
    }),
    capabilities: Object.freeze([
      Object.freeze({
        displayName: 'Analyze Spreadsheet',
        description:
          'Analyze, clean, transform, or summarize CSV and spreadsheet data.',
        examples: BUILTIN_APP_EXAMPLES_BY_ID.__builtin_sheets,
      }),
    ]),
  }),
  __builtin_svg: Object.freeze({
    id: '__builtin_svg',
    name: 'Graphic',
    iconPath: 'icons/graphic.svg',
    color: '#d97a2b',
    legacyToolNames: Object.freeze(['svg_render']),
    runtime: Object.freeze({
      mode: 'prompt',
      outputFileName: 'graphic.png',
    }),
    capabilities: Object.freeze([
      Object.freeze({
        displayName: 'Generate image',
        description:
          'Create generated image graphics such as visual summaries, concept art, icons, and other raster artwork.',
        examples: BUILTIN_APP_EXAMPLES_BY_ID.__builtin_svg,
      }),
    ]),
  }),
  __builtin_slides: Object.freeze({
    id: '__builtin_slides',
    name: 'Slides',
    iconPath: 'icons/slides.svg',
    color: '#f0c24a',
    legacyToolNames: Object.freeze(['slides_generate']),
    runtime: Object.freeze({
      mode: 'prompt',
      outputFileName: 'slides.pdf',
    }),
    capabilities: Object.freeze([
      Object.freeze({
        displayName: 'Build Slide Deck',
        description:
          'Create slide decks as fixed-size HTML/CSS pages that can be rendered to PDF or PNG.',
        examples: BUILTIN_APP_EXAMPLES_BY_ID.__builtin_slides,
      }),
    ]),
  }),
  __builtin_html: Object.freeze({
    id: '__builtin_html',
    name: 'HTML',
    iconPath: 'icons/html.svg',
    color: '#c96c42',
    legacyToolNames: Object.freeze(['html_generate']),
    runtime: Object.freeze({
      mode: 'prompt',
      outputFileName: 'index.html',
    }),
    capabilities: Object.freeze([
      Object.freeze({
        displayName: 'Build HTML App',
        description:
          'Create an interactive website using basic HTML and CSS, with optional JavaScript in script tags.',
        examples: BUILTIN_APP_EXAMPLES_BY_ID.__builtin_html,
      }),
    ]),
  }),
})

const BUILTIN_APP_IDS = Object.freeze(Object.keys(BUILTIN_APP_DEFINITIONS))

function cloneExample(example) {
  return {
    label: example.label,
    prompt: example.prompt,
  }
}

function cloneCapability(capability) {
  return {
    displayName: capability.displayName,
    description: capability.description,
    examples: capability.examples.map(cloneExample),
  }
}

function cloneDefinition(definition) {
  return {
    id: definition.id,
    name: definition.name,
    iconPath: definition.iconPath,
    color: definition.color,
    legacyToolNames: [...definition.legacyToolNames],
    runtime: {
      ...definition.runtime,
    },
    capabilities: definition.capabilities.map(cloneCapability),
  }
}

export function listBuiltinAppDefinitions() {
  return BUILTIN_APP_IDS.map((groupId) => cloneDefinition(BUILTIN_APP_DEFINITIONS[groupId]))
}

export function getBuiltinAppDefinition(groupId) {
  const normalizedGroupId =
    typeof groupId === 'string' ? groupId.trim() : ''
  const definition = BUILTIN_APP_DEFINITIONS[normalizedGroupId]
  return definition ? cloneDefinition(definition) : null
}

export function isBuiltinAppId(groupId) {
  const normalizedGroupId =
    typeof groupId === 'string' ? groupId.trim() : ''
  return normalizedGroupId in BUILTIN_APP_DEFINITIONS
}

export function listLegacyBuiltinPromptAliases() {
  return BUILTIN_APP_IDS.flatMap((groupId) => {
    const definition = BUILTIN_APP_DEFINITIONS[groupId]
    return definition.legacyToolNames.map((legacyToolName) => ({
      legacyToolName,
      replacement: definition.name,
      groupId,
    }))
  })
}
