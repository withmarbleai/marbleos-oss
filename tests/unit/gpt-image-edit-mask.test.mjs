import assert from 'node:assert/strict'
import test from 'node:test'

import { createCanvas, loadImage } from '@napi-rs/canvas'

import {
  createTransparentSelectionMaskPng,
  normalizeGptImageEditSelection,
} from '../../electron/gpt-image-edit-mask.mjs'

async function readMaskPixels(maskBuffer) {
  const image = await loadImage(maskBuffer)
  const canvas = createCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  context.drawImage(image, 0, 0)
  return {
    width: image.width,
    height: image.height,
    pixels: context.getImageData(0, 0, image.width, image.height).data,
  }
}

function getAlpha(mask, x, y) {
  return mask.pixels[(y * mask.width + x) * 4 + 3]
}

test('creates a same-size transparent-region PNG mask', async () => {
  const result = createTransparentSelectionMaskPng({
    createCanvas,
    imageWidth: 4,
    imageHeight: 3,
    selection: { x: 1, y: 1, width: 2, height: 1 },
  })

  assert.equal(result.width, 4)
  assert.equal(result.height, 3)
  assert.deepEqual(result.selection, { x: 1, y: 1, width: 2, height: 1 })

  const mask = await readMaskPixels(result.maskBuffer)
  assert.equal(mask.width, 4)
  assert.equal(mask.height, 3)
  assert.equal(getAlpha(mask, 0, 0), 255)
  assert.equal(getAlpha(mask, 1, 1), 0)
  assert.equal(getAlpha(mask, 2, 1), 0)
  assert.equal(getAlpha(mask, 3, 2), 255)
})

test('rejects selections outside the source image', () => {
  assert.throws(
    () =>
      normalizeGptImageEditSelection(
        { x: 3, y: 0, width: 2, height: 1 },
        4,
        3,
      ),
    /selection must fit inside the source image/,
  )
})
