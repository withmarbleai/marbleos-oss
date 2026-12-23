import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Runs against an already-running Storybook; no connection or model calls.
const baseUrl = process.env.STORYBOOK_URL || 'http://localhost:6006'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`${baseUrl}/iframe.html?id=marble-widgets--daily-bars&viewMode=story`)
  const peak = page.getByRole('button', { name: 'Spend before credits, 2026-09-01: $54.12 (highest)', exact: true })
  await peak.click()
  await page.getByRole('menuitem', { name: 'Explain daily spend', exact: true }).click()
  await page.getByText(/Selected context:/).waitFor()
  assert.match(await page.locator('body').innerText(), /"kind":"metric-point","groupIndex":0,"metricIndex":0,"pointIndex":3/)
  await page.getByRole('button', { name: 'Close widget answer' }).click()
  await page.getByRole('button', { name: 'Pick something from this widget' }).first().click()
  await peak.click()
  const first = page.getByRole('button', { name: 'Spend before credits, 2026-08-29: $18.21', exact: true })
  await first.click()
  assert.equal(await peak.getAttribute('aria-pressed'), 'true')
  assert.equal(await first.getAttribute('aria-pressed'), 'true')
  assert.equal(await page.getByRole('button', { name: /Remove .* from selected widget context/ }).count(), 2)
  assert.equal(await page.locator('.custom-metric-bar[data-highlighted="true"]').count(), 1)
  await page.getByText('No daily measurements available', { exact: true }).waitFor()
  await page.setViewportSize({ width: 375, height: 1000 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await page.screenshot({ path: '/tmp/marble-daily-bars-mobile.png', fullPage: true })
  await page.goto(`${baseUrl}/iframe.html?id=marble-widgets-visual-experiments--summary-and-videos&viewMode=story`)
  await page.getByText('Across these 3 videos', { exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS: bar actions, date context, multi-selection, maximum, empty, mobile, summary story')
} finally {
  await browser.close()
}
