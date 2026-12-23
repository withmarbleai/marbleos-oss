export type WorkflowPromptDocument = {
  version: 1
  template: string
  controls: Record<string, WorkflowPromptTemplateControl>
}

export function formatPromptControlList(values: string[]) {
  if (values.length === 0) return '...'
  if (values.length === 1) return values[0]
  if (values.length === 2) return `${values[0]} and ${values[1]}`
  return `${values.slice(0, -1).join(', ')}, and ${values[values.length - 1]}`
}

export function isWorkflowPromptColumnControl(control: WorkflowPromptTemplateControl) {
  return /\b(columns?|fields?)\b/i.test(`${control.id} ${control.label}`)
}

const GRAPHIC_DIMENSION_CONTROL_NAME_PATTERN =
  /\b(dimensions?|sizing|aspect(?:\s+ratio)?|(?:canvas|graphic|image|output|platform)\s+sizes?)\b/i

const GRAPHIC_DIMENSION_VALUE_PATTERN =
  /\b(\d{3,5}\s*(?:x|\u00d7)\s*\d{3,5}|\d{1,2}\s*:\s*\d{1,2}|instagram post|instagram portrait|instagram story|facebook cover|x \/ twitter post|twitter post|x post)\b/i

function getPromptControlCandidateValues(control: WorkflowPromptTemplateControl) {
  if (control.type === 'editable') {
    return [control.value]
  }

  return [...control.selected, ...control.options]
}

export function isWorkflowPromptDimensionControl(control: WorkflowPromptTemplateControl) {
  if (GRAPHIC_DIMENSION_CONTROL_NAME_PATTERN.test(`${control.id} ${control.label}`)) {
    return true
  }

  return getPromptControlCandidateValues(control).some((value) =>
    GRAPHIC_DIMENSION_VALUE_PATTERN.test(value),
  )
}

export function formatPromptControlValue(control: WorkflowPromptTemplateControl) {
  if (control.type === 'editable') {
    return control.value
  }

  if (control.type === 'multi-select') {
    return isWorkflowPromptColumnControl(control)
      ? control.selected.join(', ')
      : formatPromptControlList(control.selected)
  }

  return control.selected[0] ?? ''
}

export function buildWorkflowPromptDocument(
  result: GenerateWorkflowPromptTemplateResult,
): WorkflowPromptDocument | null {
  if (!result.template.trim() || result.controls.length === 0) {
    return null
  }

  const controls = result.controls.reduce<Record<string, WorkflowPromptTemplateControl>>(
    (acc, control) => {
      if (result.template.includes(`{${control.id}}`)) {
        acc[control.id] = control
      }
      return acc
    },
    {},
  )

  if (Object.keys(controls).length === 0) {
    return null
  }

  return {
    version: 1,
    template: result.template,
    controls,
  }
}

export function compileWorkflowPromptDocument(document: WorkflowPromptDocument) {
  return document.template.replace(/\{([^}]+)\}/g, (match, id: string) => {
    const control = document.controls[id]
    if (!control) {
      return match
    }

    return formatPromptControlValue(control)
  })
}

export function updateWorkflowPromptDocumentControl(
  document: WorkflowPromptDocument,
  controlId: string,
  control: WorkflowPromptTemplateControl,
): WorkflowPromptDocument {
  return {
    ...document,
    controls: {
      ...document.controls,
      [controlId]: control,
    },
  }
}
