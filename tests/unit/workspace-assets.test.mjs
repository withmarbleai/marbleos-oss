import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildWorkspaceAssetBaseHref,
  decodeWorkspaceAssetUrl,
} from '../../shared/workspace-assets.js'

test('workspace asset base href uses a stable host', () => {
  assert.equal(
    buildWorkspaceAssetBaseHref('marble-output/seasonal-dessert-post/recipe-post.html'),
    'marble-workspace://workspace/marble-output/seasonal-dessert-post/',
  )
})

test('workspace asset decoder resolves stable-host URLs', () => {
  assert.equal(
    decodeWorkspaceAssetUrl(
      'marble-workspace://workspace/marble-output/seasonal-dessert-post/milins-kitchen-logo.png',
    ),
    'marble-output/seasonal-dessert-post/milins-kitchen-logo.png',
  )
})

test('workspace asset decoder preserves legacy host-as-path URLs', () => {
  assert.equal(
    decodeWorkspaceAssetUrl(
      'marble-workspace://marble-output/seasonal-dessert-post/milins-kitchen-logo.png',
    ),
    'marble-output/seasonal-dessert-post/milins-kitchen-logo.png',
  )
})
