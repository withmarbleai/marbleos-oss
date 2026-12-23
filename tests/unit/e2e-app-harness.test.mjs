import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { promisify } from 'node:util'

import {
  buildPackagedE2EBundleIdentifier,
  createFakeCodexBinary,
} from '../e2e/e2e-app-harness.mjs'

const execFileAsync = promisify(execFile)

test('packaged E2E copies use an isolated bundle identifier', () => {
  assert.equal(
    buildPackagedE2EBundleIdentifier('/tmp/marble-widget-test-Ab_12'),
    'ai.withmarble.marbleos.e2e.marble-widget-test-ab-12',
  )
})

test('fake Codex supports the startup MCP server list command', async () => {
  const tempRoot = await fsp.mkdtemp(
    path.join(os.tmpdir(), 'marble-fake-codex-test-'),
  )

  try {
    const codexPath = await createFakeCodexBinary(tempRoot)
    const args = ['-c', 'features.apps=false', 'mcp', 'list', '--json']
    // Windows batch files need cmd.exe. Keep the temp path out of its command line.
    const result = process.platform === 'win32'
      ? await execFileAsync('cmd.exe', ['/d', '/c', `.\\${path.basename(codexPath)}`, ...args], {
          cwd: path.dirname(codexPath),
        })
      : await execFileAsync(codexPath, args)

    assert.deepEqual(JSON.parse(result.stdout), [])
  } finally {
    await fsp.rm(tempRoot, { recursive: true, force: true })
  }
})
