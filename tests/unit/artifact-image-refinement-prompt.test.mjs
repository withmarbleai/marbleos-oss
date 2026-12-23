import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildArtifactImageRefinementHiddenImages,
  withGraphicCapabilityAppId,
} from '../../src/lib/artifact-image-refinement-prompt.ts'

const selection = {
  x: 273,
  y: 188,
  width: 420,
  height: 252,
  imageWidth: 1024,
  imageHeight: 1536,
  normalizedX: 0.2666,
  normalizedY: 0.1224,
  normalizedWidth: 0.4102,
  normalizedHeight: 0.1641,
}

const imageContext = {
  dataUrl: 'data:image/png;base64,AA==',
  mimeType: 'image/png',
  width: 1024,
  height: 1536,
  byteSize: 1,
  capturedAt: '2026-06-26T00:00:00.000Z',
}

test('image refinement hidden images preserve full and selected context order', () => {
  const hiddenImages = buildArtifactImageRefinementHiddenImages({
    artifactPath: 'marble-output/pins/pin.png',
    artifactTitle: 'DoorTagHQ pin',
    prompt: 'restore the logo',
    selection,
    fullImage: { ...imageContext, displayName: 'full' },
    selectedImage: { ...imageContext, displayName: 'selected' },
  })

  assert.equal(hiddenImages.length, 2)
  assert.equal(hiddenImages[0].displayName, 'full')
  assert.equal(hiddenImages[1].displayName, 'selected')
})

test('image refinement keeps Graphic capability selected', () => {
  assert.equal(withGraphicCapabilityAppId(null), '__builtin_svg')
  assert.equal(
    withGraphicCapabilityAppId('__builtin_pdf+__builtin_svg'),
    '__builtin_pdf+__builtin_svg',
  )
})
