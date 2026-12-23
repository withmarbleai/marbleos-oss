import assert from 'node:assert/strict'
import test from 'node:test'

import {
  resolveDevelopmentAppIdentity,
  resolveDevelopmentProductName,
} from '../../shared/app-identity.js'

test('development product name is separate from production', () => {
  assert.equal(resolveDevelopmentProductName('MarbleOS'), 'MarbleOS Dev')
})

test('development app identity is separate from the production identity', () => {
  assert.deepEqual(
    resolveDevelopmentAppIdentity({
      appId: 'ai.withmarble.marbleos',
      productName: 'MarbleOS',
    }),
    {
      appId: 'ai.withmarble.marbleos.dev',
      productName: 'MarbleOS Dev',
    },
  )
})

test('development app identity requires the production identity', () => {
  assert.throws(
    () =>
      resolveDevelopmentAppIdentity({
        appId: '',
        productName: 'MarbleOS',
      }),
    /App ID is required/,
  )
  assert.throws(
    () =>
      resolveDevelopmentAppIdentity({
        appId: 'ai.withmarble.marbleos',
        productName: '',
      }),
    /Product name is required/,
  )
  assert.throws(
    () => resolveDevelopmentProductName(''),
    /Product name is required/,
  )
})
