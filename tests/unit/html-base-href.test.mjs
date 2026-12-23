import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'

import {
  buildDirectoryFileBaseHref,
  injectBaseHrefIntoHtmlDocument,
} from '../../electron/html-base-href.mjs'

test('builds a directory base href for resolving sibling assets', () => {
  const htmlPath = path.resolve('marble-output', 'task', '.tmp', 'deck.html')
  const baseHref = buildDirectoryFileBaseHref(htmlPath)
  const expectedAssetHref = pathToFileURL(
    path.join(path.dirname(htmlPath), 'logo.png'),
  ).toString()

  assert.equal(new URL('logo.png', baseHref).href, expectedAssetHref)
})

test('injects base href into an existing head', () => {
  const html = '<!doctype html><html><head><title>Deck</title></head><body></body></html>'
  const result = injectBaseHrefIntoHtmlDocument(html, 'file:///tmp/task/.tmp/')

  assert.match(result, /<head>\n  <base href="file:\/\/\/tmp\/task\/\.tmp\/" \/>/)
  assert.match(result, /<title>Deck<\/title>/)
})

test('wraps html fragments with a base href document', () => {
  const result = injectBaseHrefIntoHtmlDocument(
    '<section><img src="logo.png"></section>',
    'file:///tmp/task/.tmp/',
  )

  assert.match(result, /<base href="file:\/\/\/tmp\/task\/\.tmp\/" \/>/)
  assert.match(result, /<body>\n<section><img src="logo\.png"><\/section>\n<\/body>/)
})
