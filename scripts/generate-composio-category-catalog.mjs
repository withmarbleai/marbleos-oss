import { writeFile } from 'node:fs/promises'
import process from 'node:process'

import { selectComposioAuth } from '../shared/composio-integration.js'
import { COMPOSIO_TOOLKIT_CATEGORIES } from '../src/components/talk-mode/integration-picker-model.ts'

const OUTPUT_PATH = new URL(
  '../src/components/talk-mode/composio-category-catalog.json',
  import.meta.url,
)
const COMPOSIO_API_ORIGIN = 'https://backend.composio.dev'
const COMPOSIO_SITE_ORIGIN = 'https://composio.dev'

async function readApiKey() {
  if (process.stdin.isTTY) {
    process.stderr.write('Composio project API key: ')
    process.stdin.setRawMode(true)
  }

  let apiKey = ''
  for await (const chunk of process.stdin) {
    apiKey += chunk
    if (process.stdin.isTTY && /[\r\n]/.test(apiKey)) {
      break
    }
  }

  if (process.stdin.isTTY) {
    process.stdin.setRawMode(false)
    process.stderr.write('\n')
  }

  apiKey = apiKey.trim()
  if (!apiKey) {
    throw new Error('A Composio project API key is required through stdin.')
  }
  return apiKey
}

async function fetchJson(url, apiKey) {
  const response = await fetch(url, {
    headers: { 'x-api-key': apiKey },
  })
  if (!response.ok) {
    throw new Error(`Composio returned ${response.status} for ${url.pathname}.`)
  }
  return response.json()
}

async function fetchToolkitCatalog(apiKey) {
  const toolkits = []
  let cursor = null

  do {
    const url = new URL('/api/v3.1/toolkits', COMPOSIO_API_ORIGIN)
    url.searchParams.set('limit', '1000')
    url.searchParams.set('sort_by', 'usage')
    if (cursor) {
      url.searchParams.set('cursor', cursor)
    }
    const page = await fetchJson(url, apiKey)
    toolkits.push(...page.items)
    cursor = page.next_cursor ?? null
  } while (cursor)

  return toolkits
}

function extractToolkitSlugs(html) {
  return [...html.matchAll(/href="\/toolkits\/([^"/?#]+)"/g)].map(
    (match) => match[1],
  )
}

function readLastCategoryPage(html, categoryId) {
  const escapedCategoryId = categoryId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pagePattern = new RegExp(
    `/category/${escapedCategoryId}\\?page=(\\d+)`,
    'g',
  )
  return Math.max(
    1,
    ...[...html.matchAll(pagePattern)].map((match) => Number(match[1])),
  )
}

async function fetchCategorySlugs(categoryId) {
  const firstUrl = new URL(`/category/${categoryId}`, COMPOSIO_SITE_ORIGIN)
  const firstResponse = await fetch(firstUrl)
  if (!firstResponse.ok) {
    throw new Error(
      `Composio returned ${firstResponse.status} for ${firstUrl.pathname}.`,
    )
  }

  const firstPage = await firstResponse.text()
  const pageCount = readLastCategoryPage(firstPage, categoryId)
  const pages = [firstPage]
  for (let page = 2; page <= pageCount; page += 1) {
    const url = new URL(`/category/${categoryId}`, COMPOSIO_SITE_ORIGIN)
    url.searchParams.set('page', String(page))
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`Composio returned ${response.status} for ${url.pathname}.`)
    }
    pages.push(await response.text())
  }

  return [...new Set(pages.flatMap(extractToolkitSlugs))]
}

function normalizeToolkit(toolkit) {
  return {
    toolkitSlug: toolkit.slug,
    name: toolkit.name,
    description: toolkit.meta?.description ?? '',
    logoUrl: toolkit.meta?.logo ?? '',
  }
}

async function main() {
  const apiKey = await readApiKey()
  const toolkits = await fetchToolkitCatalog(apiKey)
  const compatibleToolkits = toolkits.filter((toolkit) =>
    selectComposioAuth(toolkit.composio_managed_auth_schemes, toolkit.auth_schemes),
  )
  const compatibleToolkitBySlug = new Map(
    compatibleToolkits.map((toolkit) => [
      toolkit.slug,
      normalizeToolkit(toolkit),
    ]),
  )

  const categories = []
  for (const category of COMPOSIO_TOOLKIT_CATEGORIES) {
    const publicSlugs = await fetchCategorySlugs(category.id)
    const toolkitSlugs = publicSlugs.filter((slug) =>
      compatibleToolkitBySlug.has(slug),
    )
    categories.push({ id: category.id, toolkitSlugs })
  }

  const output = {
    allToolkitSlugs: compatibleToolkits.map((toolkit) => toolkit.slug),
    integrations: Object.fromEntries(compatibleToolkitBySlug),
    categories,
  }
  await writeFile(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8')
  process.stdout.write(
    `Saved ${categories.length} categories and ${compatibleToolkits.length} compatible toolkits.\n`,
  )
}

await main()
