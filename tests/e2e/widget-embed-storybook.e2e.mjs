import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Test React lifecycle without depending on provider availability or playback.
const baseUrl = process.env.STORYBOOK_URL || 'http://localhost:6006'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route(/^https:\/\/www\.(youtube|tiktok)\.com\/(embed|player)\//,
    (route) => route.fulfill({ contentType: 'text/html', body: '<p>Provider test document</p>' }))
  await page.goto(`${baseUrl}/iframe.html?id=marble-widgets-visual-experiments--real-video-embeds&viewMode=story`)
  const frame = page.locator('iframe')
  await frame.waitFor()
  assert.equal(await frame.count(), 1)
  assert.equal(await frame.getAttribute('title'), 'youtube embedded video')
  assert.equal(new URL(await frame.getAttribute('src')).searchParams.get('autoplay'), '0')
  assert.equal(await page.getByRole('button', { name: /^(Load .* player|Unload player)$/ }).count(), 0)
  const initial = await frame.elementHandle()
  await page.getByRole('button', { name: 'Next embedded video' }).click()
  assert.equal(await initial.evaluate((element) => element.isConnected), false)
  assert.equal(await frame.count(), 1)
  assert.equal(await frame.getAttribute('title'), 'tiktok embedded video')
  assert.equal(new URL(await frame.getAttribute('src')).searchParams.get('autoplay'), '0')
  await page.getByRole('button', { name: 'Collapse Embed playback test' }).click()
  assert.equal(await frame.count(), 0)
  await page.getByRole('button', { name: 'Expand Embed playback test' }).click()
  await frame.waitFor()
  assert.equal(await frame.count(), 1)
  assert.equal(await frame.getAttribute('title'), 'tiktok embedded video')
  assert.deepEqual(errors, [])
  console.log('PASS: automatic active player, autoplay off, navigation teardown, collapse and re-expand')
} finally {
  await browser.close()
}
