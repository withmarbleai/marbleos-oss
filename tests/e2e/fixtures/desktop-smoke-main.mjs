import { subscribe } from 'node:diagnostics_channel'
import { app } from 'electron'

// Install observers before startup so requests made before firstWindow()
// are included. Only retain hostnames, never request bodies or headers.
const network = { externalHosts: [], loadedRenderer: false }
globalThis.smokeNetwork = network
function recordHost(hostname) {
  if (['127.0.0.1', 'localhost', '[::1]'].includes(hostname)) return false
  network.externalHosts.push(hostname)
  return true
}

subscribe('undici:request:create', ({ request }) => {
  recordHost(new URL(request.origin).hostname)
})
subscribe('http.client.request.start', ({ request }) => {
  recordHost(request.host)
})
app.on('web-contents-created', (_event, contents) => {
  contents.session.webRequest.onBeforeRequest((details, callback) => {
    const url = new URL(details.url)
    if (details.resourceType === 'mainFrame' && url.protocol === 'file:') {
      network.loadedRenderer = true
    }
    const remote = ['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)
    callback({ cancel: remote && recordHost(url.hostname) })
  })
})

await import('../../../electron/main.mjs')
