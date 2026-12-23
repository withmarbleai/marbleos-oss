import path from 'node:path'
import { after } from 'node:test'
import { createServer } from 'vite'

export async function createTestViteServer() {
  const server = await createServer({
    appType: 'custom',
    configFile: false,
    envFile: false,
    logLevel: 'silent',
    root: path.resolve(import.meta.dirname, '../..'),
    server: { middlewareMode: true },
  })
  after(() => server.close())
  return server
}
