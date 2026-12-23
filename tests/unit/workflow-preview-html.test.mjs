import assert from 'node:assert/strict'
import test from 'node:test'

import { parseWorkflowPreviewEditResponse } from '../../electron/workflow-preview-html-parser.mjs'
import { appendWorkflowPreviewOutputContractContextFile } from '../../electron/workflow-preview-html-prompt.mjs'

test('workflow preview appends its output contract after source files', () => {
  const existingContextFile = {
    fileName: 'book.pdf',
    relativePath: 'book.pdf',
    mimeType: 'application/pdf',
    data: Buffer.from('pdf bytes').toString('base64'),
    size: 9,
  }
  const contextFiles = appendWorkflowPreviewOutputContractContextFile([
    existingContextFile,
  ])
  const finalFile = contextFiles.at(-1)

  assert.equal(contextFiles.length, 2)
  assert.equal(contextFiles[0], existingContextFile)
  assert.equal(finalFile.fileName, 'marble-preview-output-contract.txt')
  assert.equal(finalFile.mimeType, 'text/plain')
})

test('workflow preview reserves one context file slot for its output contract', () => {
  const sourceContextFiles = Array.from({ length: 70 }, (_value, index) => ({
    fileName: `source-${index + 1}.txt`,
    relativePath: `source-${index + 1}.txt`,
    mimeType: 'text/plain',
    data: Buffer.from(`source ${index + 1}`).toString('base64'),
    size: 8,
  }))
  const contextFiles =
    appendWorkflowPreviewOutputContractContextFile(sourceContextFiles)
  const finalFile = contextFiles.at(-1)

  assert.equal(contextFiles.length, 64)
  assert.equal(contextFiles[0], sourceContextFiles[0])
  assert.equal(contextFiles[62], sourceContextFiles[62])
  assert.equal(finalFile.fileName, 'marble-preview-output-contract.txt')
})

test('workflow preview edit parser treats full documents as preview replacements', () => {
  const currentHtml = '<!DOCTYPE html><html><body><main>Old preview</main></body></html>'
  const target = {
    tagName: 'div',
    textContent: 'General qualitative notes',
    outerHTML: '<div class="slot">General qualitative notes</div>',
  }
  const replacementDocument = [
    'SCOPE:element',
    '<!DOCTYPE html>',
    '<html>',
    '<body>',
    '<main>Updated preview</main>',
    '</body>',
    '</html>',
  ].join('\n')

  const result = parseWorkflowPreviewEditResponse(
    replacementDocument,
    currentHtml,
    target,
  )

  assert.equal(result.scope, 'preview')
  assert.match(result.html, /<main>Updated preview<\/main>/)
})
