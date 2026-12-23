import { app, BrowserWindow } from 'electron'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

// Isolated verification window; never touches a user's Marble profile.
app.setPath('userData', mkdtempSync(path.join(tmpdir(), 'marble-embed-test-')))
const target = process.argv.find((arg) => arg.startsWith('--widget-url='))?.slice('--widget-url='.length)
if (!target) throw new Error('Pass --widget-url with a local Storybook URL or file URL')
const url = new URL(target)
if (url.protocol !== 'file:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Widget harness only loads local test content')
app.whenReady().then(async () => {
  const window = new BrowserWindow({ width: 1000, height: 1000, show: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: false },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  await window.loadURL(target)
})
