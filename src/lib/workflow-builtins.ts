type WorkflowBuiltinsModule = {
  rewriteKnownBuiltinToolNamesInPrompt: (prompt: string) => string
}

// @ts-expect-error The shared builtin prompt helpers live in electron/ for packaged runtime use.
import * as workflowBuiltinsModule from '../../electron/workflow-builtins.mjs'

const workflowBuiltins = workflowBuiltinsModule as WorkflowBuiltinsModule

export function rewriteKnownBuiltinToolNamesInPrompt(prompt: string) {
  return workflowBuiltins.rewriteKnownBuiltinToolNamesInPrompt(prompt)
}
