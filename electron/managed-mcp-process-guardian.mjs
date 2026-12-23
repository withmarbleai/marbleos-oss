import { execFile, spawn } from 'node:child_process'
import process from 'node:process'

const [, , childCommand, ...childArgs] = process.argv
const FORCE_STOP_DELAY_MS = 1_500

if (!childCommand) {
  console.error('managed-mcp-process-guardian: missing child command')
  process.exit(2)
}

const child = spawn(childCommand, childArgs, {
  detached: process.platform !== 'win32',
  env: process.env,
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
})

child.stdout.pipe(process.stdout)
child.stderr.pipe(process.stderr)

let stopping = false

function killWindowsProcessTree(force) {
  const args = ['/PID', String(child.pid), '/T']
  if (force) {
    args.push('/F')
  }
  execFile('taskkill.exe', args, { windowsHide: true }, () => {})
}

function signalChild(signal) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return
  }

  if (process.platform === 'win32') {
    killWindowsProcessTree(signal === 'SIGKILL')
    return
  }

  try {
    process.kill(-child.pid, signal)
  } catch (error) {
    if (!error || error.code !== 'ESRCH') {
      throw error
    }
  }
}

function stop() {
  if (stopping) {
    return
  }
  stopping = true
  signalChild('SIGTERM')
  const forceTimer = setTimeout(() => signalChild('SIGKILL'), FORCE_STOP_DELAY_MS)
  forceTimer.unref()
}

child.once('error', (error) => {
  console.error(
    `managed-mcp-process-guardian: failed to spawn child: ${error instanceof Error ? error.message : String(error)}`,
  )
  process.exitCode = 1
})

child.once('close', (exitCode, signal) => {
  process.exitCode = typeof exitCode === 'number' ? exitCode : signal ? 1 : 0
  process.stdin.pause()
})

process.stdin.resume()
process.stdin.once('end', stop)
process.stdin.once('close', stop)
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
process.once('SIGHUP', stop)
process.once('exit', () => {
  if (child.exitCode === null && child.signalCode === null) {
    signalChild('SIGKILL')
  }
})
