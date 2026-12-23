import assert from 'node:assert/strict'
import test from 'node:test'

import {
  doesPromptRequestPdfArtifact,
  normalizeBuiltinPromptGroupIdsForPrompt,
  rewriteKnownBuiltinToolNamesInPrompt,
} from '../../electron/workflow-builtins.mjs'

test('keeps prompt casing when no builtin rewrite is needed', () => {
  assert.equal(rewriteKnownBuiltinToolNamesInPrompt('keep going'), 'keep going')
})

test('does not capitalize prompts after removing builtin command prefixes', () => {
  assert.equal(
    rewriteKnownBuiltinToolNamesInPrompt('Use PDF to summarize the report.'),
    'summarize the report.',
  )
})

test('does not treat a PDF source document as a PDF export request', () => {
  const prompt =
    'Scrape the Instagram profiles of vendors identified in the AI Optimization Vendor Coordination PDF to assess their public brand presence.'

  assert.equal(doesPromptRequestPdfArtifact(prompt), false)
  assert.deepEqual(
    normalizeBuiltinPromptGroupIdsForPrompt(
      ['__builtin_pdf', '__builtin_web_search'],
      prompt,
    ),
    ['__builtin_web_search'],
  )
})

test('maps the retired Google Search connector before saved task execution', () => {
  assert.deepEqual(
    normalizeBuiltinPromptGroupIdsForPrompt(
      [
        'curated_app_google_search_results',
        'reddit',
      ],
      'Research current vendor pricing.',
    ),
    ['__builtin_web_search'],
  )
})

test('keeps PDF when the prompt asks for a generated PDF artifact', () => {
  const prompts = [
    'Create a professional PDF report from the data files in my workspace.',
    'Summarize the contents of this workspace into a concise PDF document.',
    'Convert the selected workspace file into a clean, formatted PDF document.',
    'Save the final findings as a PDF.',
  ]

  for (const prompt of prompts) {
    assert.equal(doesPromptRequestPdfArtifact(prompt), true, prompt)
    assert.deepEqual(
      normalizeBuiltinPromptGroupIdsForPrompt(['__builtin_pdf'], prompt),
      ['__builtin_pdf'],
    )
  }
})

test('infers PDF output when another builtin was selected for a PDF prompt', () => {
  const prompt =
    'Build a ranked vendor list for this property. Create a PDF with your findings.'

  assert.deepEqual(
    normalizeBuiltinPromptGroupIdsForPrompt(['__builtin_html'], prompt),
    ['__builtin_pdf'],
  )
  assert.deepEqual(
    normalizeBuiltinPromptGroupIdsForPrompt([], prompt),
    ['__builtin_pdf'],
  )
  assert.deepEqual(
    normalizeBuiltinPromptGroupIdsForPrompt(
      ['__builtin_web_search', '__builtin_html'],
      prompt,
    ),
    ['__builtin_web_search', '__builtin_pdf'],
  )
})

test('does not keep PDF when the prompt asks to transform a PDF into another output', () => {
  const prompt = 'Turn the selected PDF into slides with a clear executive summary.'

  assert.equal(doesPromptRequestPdfArtifact(prompt), false)
  assert.deepEqual(
    normalizeBuiltinPromptGroupIdsForPrompt(
      ['__builtin_pdf', '__builtin_slides'],
      prompt,
    ),
    ['__builtin_slides'],
  )
})
