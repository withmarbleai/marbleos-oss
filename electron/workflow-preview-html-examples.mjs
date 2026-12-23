import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const MODULE_DIR = dirname(fileURLToPath(import.meta.url))
const PREVIEW_PROTOTYPE_DIR = resolve(MODULE_DIR, '..', 'preview-prototype')

export const WORKFLOW_PREVIEW_FEW_SHOTS = [
  {
    title: 'spreadsheet ranking premium cheese prospects',
    htmlFileName: 'index.html',
    input: `
Task: "Find pizza shops near Bernal Heights that are likely to buy premium cheese, rank them by potential, and put the results in a spreadsheet with contact info."
Prompt: "Find pizza shops in the Bernal Heights area and include their contact info, estimated size (number of Yelp reviews as a proxy for volume), and whether they advertise artisanal or specialty pizza (since those are more likely to buy premium cheese). Put it in a spreadsheet sorted by best prospects first."
Available tools: Google Search, spreadsheet
Expected output: spreadsheet
`.trim(),
  },
  {
    title: 'spreadsheet ranking TikTok creator hooks',
    htmlFileName: 'tiktok.html',
    input: `
Task: "Find TikTok creators getting traction with AI productivity content, rank them by what's working, and put the best hooks in a spreadsheet with view counts and why they landed."
Available tools: TikTok, spreadsheet
Expected output: spreadsheet
`.trim(),
  },
  {
    title: 'bar chart from Reddit moving-company complaints',
    htmlFileName: 'reddit.html',
    input: `
Task: "Figure out what frustrates people most about local moving companies by scanning Reddit complaints, group them by category, and chart which problems come up most."
Available tools: Reddit, chart
Expected output: chart
`.trim(),
  },
  {
    title: 'HTML report with embedded Instagram research chart',
    htmlFileName: 'instagram.html',
    input: `
Task: "Research SF fitness studio Instagram reels and make an HTML playbook with hooks, cadence, and themes"
Available tools: Instagram, HTML
Expected output: HTML report
`.trim(),
  },
  {
    title: 'slide deck refreshing a luxury concierge pitch',
    htmlFileName: 'slides.html',
    input: `
Task: "Modernize my luxury relocation concierge pitch deck against the top luxury concierges in the market. Research how leading concierges position themselves, then rebuild my deck with a sharper positioning slide, a services grid, social proof, and pricing tiers."
Available tools: Google Search, website crawler, Slides
Expected output: Slides
`.trim(),
  },
]

function normalizeExampleHtmlForPrompt(html) {
  return html
    .replaceAll('src="/public/icons/', 'src="icons/')
    .replaceAll('src="../public/icons/', 'src="icons/')
    .replaceAll("src='/public/icons/", "src='icons/")
    .replaceAll("src='../public/icons/", "src='icons/")
}

export function readWorkflowPreviewExampleHtml(example) {
  const examplePath = resolve(PREVIEW_PROTOTYPE_DIR, example.htmlFileName)

  try {
    return normalizeExampleHtmlForPrompt(readFileSync(examplePath, 'utf8').trim())
  } catch (error) {
    throw new Error(
      `Could not read task preview example HTML at ${examplePath}: ${error.message}`,
      { cause: error },
    )
  }
}

export function getWorkflowPreviewFewShots() {
  return WORKFLOW_PREVIEW_FEW_SHOTS.map((example) => ({
    ...example,
    output: readWorkflowPreviewExampleHtml(example),
  }))
}
