import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'

import { navigateBrowserWindow } from '../../electron/browser-script-navigation.mjs'

function createFakeWindow(loadURL) {
  return {
    webContents: new EventEmitter(),
    loadURL,
  }
}

test('domcontentloaded navigation ignores loadURL ERR_ABORTED after dom-ready', async () => {
  const url = 'https://example.com/'
  const window = createFakeWindow(async () => {
    setImmediate(() => {
      window.webContents.emit('dom-ready')
    })
    throw new Error(`ERR_ABORTED (-3) loading '${url}'`)
  })

  await navigateBrowserWindow(window, url, 'domcontentloaded', 100)
})

test('domcontentloaded navigation waits through ERR_ABORTED before dom-ready', async () => {
  const url = 'https://example.com/redirected'
  const window = createFakeWindow(async () => {
    setImmediate(() => {
      window.webContents.emit('did-fail-load', {}, -3, 'ERR_ABORTED', url, true)
      setImmediate(() => {
        window.webContents.emit('dom-ready')
      })
    })
    throw new Error(`ERR_ABORTED (-3) loading '${url}'`)
  })

  await navigateBrowserWindow(window, url, 'domcontentloaded', 100)
})

test('domcontentloaded navigation still rejects non-abort failures', async () => {
  const url = 'https://missing.invalid/'
  const window = createFakeWindow(async () => {
    setImmediate(() => {
      window.webContents.emit(
        'did-fail-load',
        {},
        -105,
        'ERR_NAME_NOT_RESOLVED',
        url,
        true,
      )
    })
    throw new Error(`ERR_NAME_NOT_RESOLVED (-105) loading '${url}'`)
  })

  await assert.rejects(
    navigateBrowserWindow(window, url, 'domcontentloaded', 100),
    /ERR_NAME_NOT_RESOLVED/,
  )
})

test('networkidle navigation tolerates ERR_ABORTED before idle wait', async () => {
  const url = 'https://example.com/case-studies/'
  const window = createFakeWindow(async () => {
    setImmediate(() => {
      window.webContents.emit('did-fail-load', {}, -3, 'ERR_ABORTED', url, true)
      setImmediate(() => {
        window.webContents.emit('dom-ready')
      })
    })
    throw new Error(`ERR_ABORTED (-3) loading '${url}'`)
  })

  await navigateBrowserWindow(window, url, 'networkidle', 100)
})

test('domcontentloaded navigation timeout does not wait for stuck loadURL', async () => {
  const url = 'https://example.com/stuck'
  const window = createFakeWindow(() => new Promise(() => {}))

  await assert.rejects(
    navigateBrowserWindow(window, url, 'domcontentloaded', 10),
    /Timed out waiting for dom-ready/,
  )
})
