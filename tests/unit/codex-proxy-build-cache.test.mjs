import assert from 'node:assert/strict'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

test('dev rebuilds stale provider binaries and reuses identical builds', { skip: process.platform === 'win32' }, () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'proxy-build-cache-'))
  const source = path.join(root, 'tools', 'codex-claude-proxy')
  mkdirSync(source, { recursive: true })
  mkdirSync(path.join(root, 'scripts'))
  const script = path.join(root, 'scripts', 'build-codex-claude-proxy.mjs')
  copyFileSync(new URL('../../scripts/build-codex-claude-proxy.mjs', import.meta.url), script)
  writeFileSync(path.join(source, 'main.go'), 'old source')
  writeFileSync(path.join(source, 'go.mod'), 'module test')
  const fakeGo = path.join(root, 'go')
  const quote = (value) => `'${value.replaceAll("'", "'\\''")}'`
  writeFileSync(fakeGo, `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(path.join(root, 'go.mjs'))} "$@"\n`)
  chmodSync(fakeGo, 0o755)
  writeFileSync(path.join(root, 'go.mjs'), `
    import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
    if (process.argv[2] === 'env') {
      console.log(JSON.stringify({ GOVERSION: process.env.TEST_GO_VERSION || 'go1', GOARCH: process.env.GOARCH }))
    } else {
      if (process.env.TEST_BUILD_FAIL === '1') process.exit(2)
      appendFileSync('../../builds.log', 'build\\n')
      writeFileSync(process.argv[4], readFileSync('main.go'))
    }
  `)
  const build = (overrides = {}, args = ['--if-needed']) => spawnSync(process.execPath, [script, ...args], {
    env: { ...process.env, GO_BINARY: fakeGo, GOOS: 'darwin', GOARCH: 'arm64', ...overrides }, encoding: 'utf8',
  })
  const count = () => readFileSync(path.join(root, 'builds.log'), 'utf8').trim().split('\n').length
  try {
    assert.equal(build().status, 0)
    assert.equal(count(), 1)
    assert.match(build().stdout, /is current/)
    assert.equal(count(), 1)
    writeFileSync(path.join(source, 'main.go'), 'new source with provider flag')
    assert.equal(build().status, 0)
    assert.equal(count(), 2)
    writeFileSync(path.join(root, 'resources', 'bin', 'codex-claude-proxy'), 'old binary copied from another branch')
    assert.equal(build().status, 0)
    assert.equal(count(), 3)
    assert.equal(build({ TEST_GO_VERSION: 'go2' }).status, 0)
    assert.equal(count(), 4)
    assert.equal(build({ TEST_GO_VERSION: 'go2' }, []).status, 0)
    assert.equal(count(), 5)
    writeFileSync(path.join(source, 'main.go'), 'another source change')
    assert.equal(build({ TEST_BUILD_FAIL: '1' }).status, 2)
    assert.equal(build().status, 0)
    assert.equal(count(), 6)
    assert.match(build().stdout, /is current/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
