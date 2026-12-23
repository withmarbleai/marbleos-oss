import assert from 'node:assert/strict'
import test from 'node:test'

import { buildWorkflowPreviewRunContext } from '../../src/lib/workflow-preview-run-context.ts'

test('task preview run context is advisory and omits raw preview HTML', () => {
  const context = buildWorkflowPreviewRunContext({
    workflow: {
      label: 'Draft launch deck',
      summary: 'Prepare a concise customer launch presentation.',
    },
    previewHtml: `
      <!doctype html>
      <html>
        <head>
          <style>.hero { color: red; }</style>
          <script>window.previewOnly = true</script>
        </head>
        <body>
          <main class="hero">
            <h1>Launch Story</h1>
            <section data-layout="two-column">
              <h2>Customer Proof</h2>
              <p>Use customer quotes and adoption signals.</p>
            </section>
          </main>
        </body>
      </html>
    `,
    editHistory: [
      {
        scope: 'preview',
        instruction: 'Make it feel more like an enterprise board deck.',
        targetTag: 'main',
        targetText: 'Launch Story',
      },
    ],
  })

  assert.match(context, /Launch Story/)
  assert.match(context, /Customer Proof/)
  assert.match(context, /enterprise board deck/)
  assert.doesNotMatch(context, /Preview HTML:/)
  assert.doesNotMatch(context, /<main/)
  assert.doesNotMatch(context, /data-layout/)
  assert.doesNotMatch(context, /window\.previewOnly/)
})
