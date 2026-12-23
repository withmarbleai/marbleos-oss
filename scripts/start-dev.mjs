import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import process from 'node:process'

const DEFAULT_DEV_PORT = 5173

function parseDevPort(args) {
  let portValue = null

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]
    let nextPortValue = null

    if (argument === '--port') {
      nextPortValue = args[index + 1] ?? null
      index += 1
    } else if (argument.startsWith('--port=')) {
      nextPortValue = argument.slice('--port='.length)
    } else {
      throw new Error(`Unknown dev argument: ${argument}`)
    }

    if (portValue !== null) {
      throw new Error('The dev port can only be specified once.')
    }
    portValue = nextPortValue
  }

  if (portValue === null) {
    return DEFAULT_DEV_PORT
  }
  if (!/^\d+$/.test(portValue)) {
    throw new Error(`Invalid dev port: ${portValue}`)
  }

  const port = Number(portValue)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid dev port: ${portValue}`)
  }
  return port
}

const port = parseDevPort(process.argv.slice(2))
const rendererUrl = `http://127.0.0.1:${port}`
const require = createRequire(import.meta.url)
const concurrentlyPackagePath = require.resolve('concurrently/package.json')
const concurrentlyPackage = require(concurrentlyPackagePath)
const concurrentlyCliPath = path.resolve(
  path.dirname(concurrentlyPackagePath),
  concurrentlyPackage.bin.concurrently,
)
const child = spawn(
  process.execPath,
  [
    concurrentlyCliPath,
    '-k',
    `vite --host 127.0.0.1 --port ${port} --strictPort`,
    `wait-on tcp:${port} && node scripts/start-electron-dev.mjs`,
  ],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      ELECTRON_RENDERER_URL: rendererUrl,
    },
    stdio: 'inherit',
  },
)

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    child.kill(signal)
  })
}

child.on('error', (error) => {
  console.error(error)
  process.exitCode = 1
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }

  process.exitCode = code ?? 1
})
