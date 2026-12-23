export function normalizeGptImageEditSelection(selection, imageWidth, imageHeight) {
  if (!selection || typeof selection !== 'object') {
    throw new Error('selection is required when inputPath is provided.')
  }

  const x = selection.x
  const y = selection.y
  const width = selection.width
  const height = selection.height
  const values = { x, y, width, height }

  for (const [name, value] of Object.entries(values)) {
    if (!Number.isInteger(value)) {
      throw new Error(`selection.${name} must be an integer pixel value.`)
    }
  }

  if (x < 0 || y < 0 || width < 1 || height < 1) {
    throw new Error('selection must use non-negative x/y and positive width/height.')
  }

  if (x + width > imageWidth || y + height > imageHeight) {
    throw new Error(
      `selection must fit inside the source image (${imageWidth}x${imageHeight}).`,
    )
  }

  return { x, y, width, height }
}

export function createTransparentSelectionMaskPng({
  createCanvas,
  imageWidth,
  imageHeight,
  selection,
}) {
  const normalizedSelection = normalizeGptImageEditSelection(
    selection,
    imageWidth,
    imageHeight,
  )
  const maskCanvas = createCanvas(imageWidth, imageHeight)
  const maskContext = maskCanvas.getContext('2d')
  maskContext.fillStyle = 'rgba(0, 0, 0, 1)'
  maskContext.fillRect(0, 0, imageWidth, imageHeight)
  maskContext.clearRect(
    normalizedSelection.x,
    normalizedSelection.y,
    normalizedSelection.width,
    normalizedSelection.height,
  )

  return {
    width: imageWidth,
    height: imageHeight,
    maskMode: 'selection',
    selection: normalizedSelection,
    maskBuffer: maskCanvas.toBuffer('image/png'),
  }
}
