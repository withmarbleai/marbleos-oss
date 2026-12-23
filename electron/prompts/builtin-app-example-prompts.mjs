export const BUILTIN_APP_EXAMPLES_BY_ID = Object.freeze({
  __builtin_web_search: Object.freeze([
    Object.freeze({
      label: 'Look something up',
      prompt: 'Search the web and summarize what you find about...',
    }),
    Object.freeze({
      label: 'Find documentation',
      prompt: 'Search for the official documentation for a tool or library I specify.',
    }),
  ]),
  __builtin_pdf: Object.freeze([
    Object.freeze({
      label: 'Create a PDF',
      prompt: 'Create a professional PDF document from the data files in my workspace.',
    }),
    Object.freeze({
      label: 'Export as PDF',
      prompt: 'Convert the selected workspace file into a clean, formatted PDF document.',
    }),
  ]),
  __builtin_sheets: Object.freeze([
    Object.freeze({
      label: 'Summarize data',
      prompt:
        'Analyze the spreadsheet data and provide a summary with key insights.',
    }),
    Object.freeze({
      label: 'Create pivot table',
      prompt:
        'Create a pivot table summary from the CSV data in this workspace.',
    }),
  ]),
  __builtin_svg: Object.freeze([
    Object.freeze({
      label: 'Create a chart',
      prompt: 'Create a generated image chart from the data in this workspace.',
    }),
    Object.freeze({
      label: 'Draw a graphic',
      prompt: 'Create a generated image graphic that clearly explains this concept.',
    }),
  ]),
  __builtin_slides: Object.freeze([
    Object.freeze({
      label: 'Draft slides',
      prompt: 'Create a presentation deck for the topic I describe.',
    }),
    Object.freeze({
      label: 'Convert doc to slides',
      prompt:
        'Turn the relevant workspace content into a presentation deck with clear slide layouts.',
    }),
  ]),
  __builtin_html: Object.freeze([
    Object.freeze({
      label: 'Prototype a page',
      prompt: 'Build a simple HTML prototype for the idea I describe.',
    }),
    Object.freeze({
      label: 'Make it interactive',
      prompt:
        'Create an interactive HTML page with CSS and script tags for the behavior.',
    }),
  ]),
})
