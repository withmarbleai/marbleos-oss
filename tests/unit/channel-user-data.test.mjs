import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'

import {
  resolveDevelopmentUserDataPath,
  resolveUserDataPathOverride,
} from '../../electron/channel-user-data.mjs'

test('resolveUserDataPathOverride resolves a non-empty override', () => {
  assert.equal(
    resolveUserDataPathOverride('  test-user-data  '),
    path.resolve('test-user-data'),
  )
})

test('resolveUserDataPathOverride ignores missing and empty overrides', () => {
  assert.equal(resolveUserDataPathOverride(undefined), null)
  assert.equal(resolveUserDataPathOverride('   '), null)
})

test('resolveDevelopmentUserDataPath uses the development directory name', () => {
  const appDataPath = path.resolve('application-support')
  assert.equal(
    resolveDevelopmentUserDataPath({ appDataPath }),
    path.join(appDataPath, 'MarbleOS OSS Dev'),
  )
})
