import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { Check } from 'lucide-react'

import {
  compileWorkflowPromptDocument,
  formatPromptControlList,
  formatPromptControlValue,
  isWorkflowPromptColumnControl,
  isWorkflowPromptDimensionControl,
  updateWorkflowPromptDocumentControl,
  type WorkflowPromptDocument,
} from '../lib/workflow-prompt-document'

type WorkflowPromptDocumentEditorProps = {
  document: WorkflowPromptDocument
  onChange: (document: WorkflowPromptDocument, prompt: string) => void
  size?: 'default' | 'compact'
  testId?: string
}

type ControlProps<T extends WorkflowPromptTemplateControl> = {
  control: T
  onChange: (control: T) => void
}

type PreviewToggleProps = {
  previewOpen: boolean
  onPreviewOpenChange: (open: boolean) => void
}

type PreviewToggleState = {
  spreadsheet: PreviewToggleProps
  graphic: PreviewToggleProps
}

type SelectDropdownProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

type SelectControlState = {
  openControlId: string | null
  onOpenControlIdChange: (controlId: string | null) => void
}

const PROMPT_CONTROL_DROPDOWN_Z_INDEX = 10000

type PromptTemplatePart =
  | {
      type: 'text'
      key: string
      text: string
      start: number
      end: number
    }
  | {
      type: 'control'
      key: string
      id: string
      control: WorkflowPromptTemplateControl
    }

type DropdownPosition = {
  left: number
  top: number
}

function useCloseOnOutsideClick(
  refs: RefObject<HTMLElement | null>[],
  close: () => void,
  enabled: boolean,
) {
  useEffect(() => {
    if (!enabled) {
      return
    }

    const handler = (event: MouseEvent) => {
      const target = event.target as Node
      if (!refs.some((ref) => ref.current?.contains(target))) {
        close()
      }
    }

    globalThis.document.addEventListener('click', handler)
    return () => globalThis.document.removeEventListener('click', handler)
  }, [close, enabled, refs])
}

function getDropdownPosition(anchor: HTMLElement | null): DropdownPosition | null {
  if (!anchor) {
    return null
  }

  const rect = anchor.getBoundingClientRect()
  return {
    left: rect.left,
    top: rect.bottom + 6,
  }
}

function readPromptDocumentEditableText(element: HTMLElement) {
  return element.innerText.replace(/\r/g, '').replace(/\u00a0/g, ' ').replace(/\n$/, '')
}

function splitPromptTemplateParts(document: WorkflowPromptDocument): PromptTemplatePart[] {
  const parts: PromptTemplatePart[] = []
  const placeholderPattern = /\{([^}]+)\}/g
  let textStart = 0
  let match: RegExpExecArray | null = null

  while ((match = placeholderPattern.exec(document.template)) !== null) {
    const id = match[1]
    const control = document.controls[id]
    if (!control) {
      continue
    }

    parts.push({
      type: 'text',
      key: `text-${parts.length}-${textStart}`,
      text: document.template.slice(textStart, match.index),
      start: textStart,
      end: match.index,
    })
    parts.push({
      type: 'control',
      key: `control-${id}-${match.index}`,
      id,
      control,
    })
    textStart = placeholderPattern.lastIndex
  }

  parts.push({
    type: 'text',
    key: `text-${parts.length}-${textStart}`,
    text: document.template.slice(textStart),
    start: textStart,
    end: document.template.length,
  })

  return parts
}

function replacePromptTemplateTextPart(
  document: WorkflowPromptDocument,
  part: Extract<PromptTemplatePart, { type: 'text' }>,
  text: string,
): WorkflowPromptDocument {
  return {
    ...document,
    template: `${document.template.slice(0, part.start)}${text}${document.template.slice(part.end)}`,
  }
}

function PromptTemplateTextSegment({
  text,
  onChange,
}: {
  text: string
  onChange: (text: string) => void
}) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const lastInputValueRef = useRef<string | null>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }

    if (
      globalThis.document.activeElement === element &&
      text === lastInputValueRef.current
    ) {
      return
    }

    if (element.textContent !== text) {
      element.textContent = text
    }

    lastInputValueRef.current = text
  }, [text])

  return (
    <span
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label="Prompt text"
      spellCheck
      onInput={(event) => {
        const value = readPromptDocumentEditableText(event.currentTarget)
        lastInputValueRef.current = value
        onChange(value)
      }}
      onPaste={(event) => {
        event.preventDefault()
        const pastedText = event.clipboardData.getData('text/plain')
        globalThis.document.execCommand('insertText', false, pastedText)
      }}
      className="whitespace-pre-wrap break-words outline-none"
    />
  )
}

function EditableControl({
  control,
  onChange,
}: ControlProps<Extract<WorkflowPromptTemplateControl, { type: 'editable' }>>) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const lastInputValueRef = useRef<string | null>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }

    if (
      globalThis.document.activeElement === element &&
      control.value === lastInputValueRef.current
    ) {
      return
    }

    if (element.textContent !== control.value) {
      element.textContent = control.value
    }

    lastInputValueRef.current = control.value
  }, [control.value])

  return (
    <span
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={control.label}
      spellCheck
      onInput={(event) => {
        const value = event.currentTarget.textContent ?? ''
        lastInputValueRef.current = value
        onChange({ ...control, value })
      }}
      onKeyDown={(event: ReactKeyboardEvent<HTMLSpanElement>) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }}
      className="border-b border-dashed border-[#3a3f4c] px-0.5 text-[color:var(--talk-foreground-text,#e0e4ec)] outline-none transition focus:border-[#7ea4ff]"
    />
  )
}

function MultiSelectControl({
  control,
  onChange,
  open,
  onOpenChange,
}: ControlProps<Extract<WorkflowPromptTemplateControl, { type: 'multi-select' }>> &
  SelectDropdownProps) {
  const [adding, setAdding] = useState('')
  const ref = useRef<HTMLSpanElement | null>(null)
  const triggerRef = useRef<HTMLSpanElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [menuPosition, setMenuPosition] = useState<DropdownPosition | null>(null)
  useCloseOnOutsideClick([ref, menuRef], () => onOpenChange(false), open)

  useEffect(() => {
    if (!open) {
      return
    }

    const updatePosition = () => {
      setMenuPosition(getDropdownPosition(triggerRef.current))
    }

    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)

    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])

  const toggle = (option: string) => {
    const selected = new Set(control.selected)
    if (selected.has(option)) {
      if (selected.size > 1) {
        selected.delete(option)
      }
    } else {
      selected.add(option)
    }
    onChange({ ...control, selected: [...selected] })
  }

  const remove = (option: string) => {
    const options = control.options.filter((item) => item !== option)
    const selected = control.selected.filter((item) => item !== option)
    if (selected.length === 0 && options.length > 0) {
      selected.push(options[0])
    }
    onChange({ ...control, options, selected })
  }

  const add = () => {
    const value = adding.trim()
    if (!value || control.options.includes(value)) {
      return
    }

    onChange({
      ...control,
      options: [...control.options, value],
      selected: [...control.selected, value],
    })
    setAdding('')
  }

  return (
    <span ref={ref} className="relative inline">
      <span
        ref={triggerRef}
        role="button"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation()
          if (!open) {
            setMenuPosition(getDropdownPosition(event.currentTarget))
          }
          onOpenChange(!open)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') {
            return
          }

          event.preventDefault()
          event.stopPropagation()
          if (!open) {
            setMenuPosition(getDropdownPosition(event.currentTarget))
          }
          onOpenChange(!open)
        }}
        className="inline cursor-pointer whitespace-normal break-words border-0 border-b border-dashed border-[#4a5a80] bg-transparent px-px text-left text-[18px] leading-[2.4] text-[#7ea4ff] transition hover:border-[#7ea4ff] focus:border-[#7ea4ff] focus:outline-none"
      >
        {formatPromptControlList(control.selected)}
      </span>
      {open && menuPosition
        ? createPortal(
            <div
              ref={menuRef}
              className="fixed min-w-[200px] rounded-lg border border-[#2a3040] bg-[#1a1e28] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
              style={{
                left: menuPosition.left,
                top: menuPosition.top,
                zIndex: PROMPT_CONTROL_DROPDOWN_Z_INDEX,
              }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="px-2 pb-0.5 pt-1 text-[10px] uppercase tracking-[0.1em] text-[#4a5060]">
                {control.label}
              </div>
              {control.options.map((option) => {
                const selected = control.selected.includes(option)
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => toggle(option)}
                    className={`flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[12px] transition hover:bg-[#252a38] ${
                      selected ? 'text-[#7ea4ff]' : 'text-[#c8cdd8]'
                    }`}
                  >
                    <span
                      className={`flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] text-[9px] ${
                        selected
                          ? 'border-[#7ea4ff] bg-[#7ea4ff20] text-[#7ea4ff]'
                          : 'border-[#3a4050] text-transparent'
                      }`}
                    >
                      <Check className="size-2.5" />
                    </span>
                    <span className="flex-1">{option}</span>
                    {control.options.length > 1 ? (
                      <span
                        role="button"
                        tabIndex={-1}
                        onClick={(event) => {
                          event.stopPropagation()
                          remove(option)
                        }}
                        className="ml-auto rounded px-1.5 py-0.5 text-[11px] text-[#5a3a3a] transition hover:bg-[#2a1e1e] hover:text-[#ff6b6b]"
                      >
                        x
                      </span>
                    ) : null}
                  </button>
                )
              })}
              {control.addable ? (
                <>
                  <div className="my-1 h-px bg-[#2a3040]" />
                  <div className="flex gap-1 p-1">
                    <input
                      value={adding}
                      onChange={(event) => setAdding(event.currentTarget.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          add()
                        }
                      }}
                      placeholder="add option"
                      className="min-w-0 flex-1 rounded-[5px] border border-[#2a3040] bg-[#12151c] px-2 py-1.5 text-[12px] text-[#c8cdd8] outline-none transition placeholder:text-[#3a4050] focus:border-[#4a5a80]"
                    />
                    <button
                      type="button"
                      onClick={add}
                      className="rounded-[5px] border border-[#2a3040] bg-[#252a38] px-2.5 py-1 text-[14px] text-[#7ea4ff] transition hover:bg-[#2a3048]"
                    >
                      +
                    </button>
                  </div>
                </>
              ) : null}
            </div>,
          globalThis.document.body,
        )
        : null}
    </span>
  )
}

function parseColumnText(value: string) {
  return value
    .split(',')
    .map((column) => column.trim())
    .filter(Boolean)
    .slice(0, 12)
}

function ColumnTextControl({
  control,
  onChange,
  previewOpen,
  onPreviewOpenChange,
}: ControlProps<WorkflowPromptTemplateControl> & PreviewToggleProps) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const value = formatPromptControlValue(control)

  useEffect(() => {
    const element = ref.current
    if (!element || globalThis.document.activeElement === element) {
      return
    }

    if (element.textContent !== value) {
      element.textContent = value
    }
  }, [value])

  const updateValue = (nextValue: string) => {
    if (control.type === 'editable') {
      onChange({ ...control, value: nextValue })
      return
    }

    if (control.type === 'multi-select') {
      const columns = parseColumnText(nextValue)
      onChange({
        ...control,
        options: columns.length > 0 ? columns : control.options,
        selected: columns,
      })
      return
    }

    if (control.type === 'single-select') {
      onChange({
        ...control,
        options: nextValue.trim() ? [nextValue.trim()] : control.options,
        selected: nextValue.trim() ? [nextValue.trim()] : [],
      })
    }
  }

  return (
    <>
      <span
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-label={control.label}
        spellCheck
        onInput={(event) => updateValue(event.currentTarget.textContent ?? '')}
        onKeyDown={(event: ReactKeyboardEvent<HTMLSpanElement>) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            event.currentTarget.blur()
          }
        }}
        className="border-b border-dashed border-[#4a5a80] px-0.5 text-[#7ea4ff] outline-none transition focus:border-[#7ea4ff]"
      />
      <button
        type="button"
        aria-label={previewOpen ? 'Hide spreadsheet preview' : 'Show spreadsheet preview'}
        onClick={() => onPreviewOpenChange(!previewOpen)}
        className="ml-1 inline-flex size-5 align-middle items-center justify-center rounded-[4px] border-0 bg-transparent text-[10px] leading-none text-[#4a5060] transition hover:bg-[#1a1e28] hover:text-[#7ea4ff] focus:outline-none"
      >
        {previewOpen ? '▲' : '▼'}
      </button>
    </>
  )
}

function GraphicDimensionControl({
  control,
  onChange,
  open,
  onOpenChange,
  previewOpen,
  onPreviewOpenChange,
}: ControlProps<WorkflowPromptTemplateControl> &
  SelectDropdownProps &
  PreviewToggleProps) {
  return (
    <>
      {control.type === 'single-select' ? (
        <SingleSelectControl
          control={control}
          onChange={onChange as (control: Extract<WorkflowPromptTemplateControl, { type: 'single-select' }>) => void}
          open={open}
          onOpenChange={onOpenChange}
        />
      ) : control.type === 'multi-select' ? (
        <MultiSelectControl
          control={control}
          onChange={onChange as (control: Extract<WorkflowPromptTemplateControl, { type: 'multi-select' }>) => void}
          open={open}
          onOpenChange={onOpenChange}
        />
      ) : (
        <EditableControl
          control={control}
          onChange={onChange as (control: Extract<WorkflowPromptTemplateControl, { type: 'editable' }>) => void}
        />
      )}
      <button
        type="button"
        aria-label={previewOpen ? 'Hide graphic size preview' : 'Show graphic size preview'}
        onClick={() => onPreviewOpenChange(!previewOpen)}
        className="ml-1 inline-flex size-5 align-middle items-center justify-center rounded-[4px] border-0 bg-transparent text-[10px] leading-none text-[#4a5060] transition hover:bg-[#1a1e28] hover:text-[#7ea4ff] focus:outline-none"
      >
        {previewOpen ? '▲' : '▼'}
      </button>
    </>
  )
}

function SingleSelectControl({
  control,
  onChange,
  open,
  onOpenChange,
}: ControlProps<Extract<WorkflowPromptTemplateControl, { type: 'single-select' }>> &
  SelectDropdownProps) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const triggerRef = useRef<HTMLSpanElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [menuPosition, setMenuPosition] = useState<DropdownPosition | null>(null)
  useCloseOnOutsideClick([ref, menuRef], () => onOpenChange(false), open)
  const selectedValue = control.selected[0] ?? control.options[0] ?? ''

  useEffect(() => {
    if (!open) {
      return
    }

    const updatePosition = () => {
      setMenuPosition(getDropdownPosition(triggerRef.current))
    }

    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)

    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])

  return (
    <span ref={ref} className="relative inline">
      <span
        ref={triggerRef}
        role="button"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation()
          if (!open) {
            setMenuPosition(getDropdownPosition(event.currentTarget))
          }
          onOpenChange(!open)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') {
            return
          }

          event.preventDefault()
          event.stopPropagation()
          if (!open) {
            setMenuPosition(getDropdownPosition(event.currentTarget))
          }
          onOpenChange(!open)
        }}
        className="inline cursor-pointer whitespace-normal break-words border-0 border-b border-dashed border-[#4a5a80] bg-transparent px-px text-left text-[18px] leading-[2.4] text-[#7ea4ff] transition hover:border-[#7ea4ff] focus:border-[#7ea4ff] focus:outline-none"
      >
        {selectedValue}
      </span>
      {open && menuPosition
        ? createPortal(
            <div
              ref={menuRef}
              className="fixed min-w-[200px] rounded-lg border border-[#2a3040] bg-[#1a1e28] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
              style={{
                left: menuPosition.left,
                top: menuPosition.top,
                zIndex: PROMPT_CONTROL_DROPDOWN_Z_INDEX,
              }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="px-2 pb-0.5 pt-1 text-[10px] uppercase tracking-[0.1em] text-[#4a5060]">
                {control.label}
              </div>
              <div className="max-h-44 overflow-y-auto">
                {control.options.map((option) => {
                  const selected = option === selectedValue
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        onChange({ ...control, selected: [option] })
                        onOpenChange(false)
                      }}
                      className={`flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[12px] transition hover:bg-[#252a38] ${
                        selected ? 'text-[#7ea4ff]' : 'text-[#c8cdd8]'
                      }`}
                    >
                      <span
                        className={`flex size-3.5 shrink-0 items-center justify-center rounded-full border-[1.5px] ${
                          selected ? 'border-[#7ea4ff]' : 'border-[#3a4050]'
                        }`}
                      >
                        {selected ? (
                          <span className="size-1.5 rounded-full bg-[#7ea4ff]" />
                        ) : null}
                      </span>
                      {option}
                    </button>
                  )
                })}
              </div>
            </div>,
          globalThis.document.body,
        )
        : null}
    </span>
  )
}

function renderControl(
  renderKey: string,
  id: string,
  control: WorkflowPromptTemplateControl,
  onControlChange: (id: string, control: WorkflowPromptTemplateControl) => void,
  previewState: PreviewToggleState,
  selectControlState: SelectControlState,
) {
  if (isWorkflowPromptDimensionControl(control)) {
    return (
      <GraphicDimensionControl
        key={renderKey}
        control={control}
        onChange={(nextControl) => onControlChange(id, nextControl)}
        open={selectControlState.openControlId === id}
        onOpenChange={(open) => selectControlState.onOpenControlIdChange(open ? id : null)}
        previewOpen={previewState.graphic.previewOpen}
        onPreviewOpenChange={previewState.graphic.onPreviewOpenChange}
      />
    )
  }

  if (isWorkflowPromptColumnControl(control)) {
    return (
      <ColumnTextControl
        key={renderKey}
        control={control}
        onChange={(nextControl) => onControlChange(id, nextControl)}
        previewOpen={previewState.spreadsheet.previewOpen}
        onPreviewOpenChange={previewState.spreadsheet.onPreviewOpenChange}
      />
    )
  }

  if (control.type === 'editable') {
    return (
      <EditableControl
        key={renderKey}
        control={control}
        onChange={(nextControl) => onControlChange(id, nextControl)}
      />
    )
  }

  if (control.type === 'multi-select') {
    return (
      <MultiSelectControl
        key={renderKey}
        control={control}
        onChange={(nextControl) => onControlChange(id, nextControl)}
        open={selectControlState.openControlId === id}
        onOpenChange={(open) => selectControlState.onOpenControlIdChange(open ? id : null)}
      />
    )
  }

  return (
    <SingleSelectControl
      key={renderKey}
      control={control}
      onChange={(nextControl) => onControlChange(id, nextControl)}
      open={selectControlState.openControlId === id}
      onOpenChange={(open) => selectControlState.onOpenControlIdChange(open ? id : null)}
    />
  )
}

function getControlColumnValues(control: WorkflowPromptTemplateControl) {
  return parseColumnText(formatPromptControlValue(control)).slice(0, 8)
}

function getSpreadsheetPreviewColumns(document: WorkflowPromptDocument) {
  const prompt = compileWorkflowPromptDocument(document).toLowerCase()
  if (!/\b(spreadsheet|sheet|sheets|table|csv|xlsx|excel)\b/.test(prompt)) {
    return []
  }

  for (const control of Object.values(document.controls)) {
    if (!isWorkflowPromptColumnControl(control)) {
      continue
    }

    const columns = getControlColumnValues(control)
    if (columns.length > 0) {
      return columns
    }
  }

  return []
}

function SpreadsheetPreview({ columns }: { columns: string[] }) {
  return (
    <div className="mt-5 max-h-[220px] max-w-full overflow-hidden opacity-100 transition-[max-height,opacity] duration-300">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] border-collapse text-[11px]">
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  className="whitespace-nowrap border-b border-[#1e222e] px-2.5 py-1.5 text-left text-[10px] font-medium uppercase tracking-[0.08em] text-[#5a6070]"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 3 }, (_, rowIndex) => (
              <tr key={rowIndex}>
                {columns.map((column) => (
                  <td
                    key={`${rowIndex}-${column}`}
                    className="border-b border-[#181b22] px-2.5 py-2 text-[#2a3040]"
                  >
                    -
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

type GraphicDimensionPreset = {
  label: string
  width: number
  height: number
}

const GRAPHIC_DIMENSION_PRESETS: GraphicDimensionPreset[] = [
  { label: 'Instagram Post', width: 1080, height: 1080 },
  { label: 'Instagram Portrait', width: 1080, height: 1350 },
  { label: 'Instagram Story', width: 1080, height: 1920 },
  { label: 'Facebook Cover', width: 1640, height: 924 },
  { label: 'X / Twitter Post', width: 1600, height: 900 },
]

function parseGraphicDimensionValue(value: string): GraphicDimensionPreset | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }

  const lowerValue = trimmed.toLowerCase()
  const exactPreset = GRAPHIC_DIMENSION_PRESETS.find(
    (preset) =>
      lowerValue.includes(preset.label.toLowerCase()) ||
      lowerValue.includes(`${preset.width}x${preset.height}`) ||
      lowerValue.includes(`${preset.width}×${preset.height}`),
  )
  if (exactPreset) {
    return exactPreset
  }

  const match = trimmed.match(/\b(\d{3,5})\s*[x×]\s*(\d{3,5})\b/)
  if (!match) {
    return null
  }

  return {
    label: trimmed.replace(/\s*\([^)]*\)\s*$/, '') || 'Custom Size',
    width: Number(match[1]),
    height: Number(match[2]),
  }
}

function getGraphicDimensionPreview(document: WorkflowPromptDocument) {
  const prompt = compileWorkflowPromptDocument(document).toLowerCase()
  if (!/\b(graphic|image|visual|mood board|moodboard|social post|instagram)\b/.test(prompt)) {
    return null
  }

  for (const control of Object.values(document.controls)) {
    if (!isWorkflowPromptDimensionControl(control)) {
      continue
    }

    const dimension = parseGraphicDimensionValue(formatPromptControlValue(control))
    if (dimension) {
      return dimension
    }
  }

  return null
}

function GraphicDimensionPreview({ dimension }: { dimension: GraphicDimensionPreset }) {
  const maxWidth = 120
  const maxHeight = 120
  const scale = Math.min(maxWidth / dimension.width, maxHeight / dimension.height)
  const previewWidth = Math.max(18, Math.round(dimension.width * scale))
  const previewHeight = Math.max(18, Math.round(dimension.height * scale))

  return (
    <div className="mt-5 flex items-center gap-5 overflow-hidden py-1">
      <div
        className="flex shrink-0 items-center justify-center rounded-[4px] border border-[#526176] transition-[width,height] duration-300"
        style={{ width: previewWidth, height: previewHeight }}
      >
        <div className="px-2 text-center text-[9px] leading-[1.4] text-[#8793a6]">
          {dimension.width}x{dimension.height}
        </div>
      </div>
      <div className="text-[11px] leading-5 text-[color:var(--talk-foreground-text-subtle,#8692a4)]">
        <span className="block text-[13px] text-[color:var(--talk-foreground-text-muted,#98a4b5)]">{dimension.label}</span>
        {dimension.width} x {dimension.height}px
      </div>
    </div>
  )
}

export function WorkflowPromptDocumentEditor({
  document,
  onChange,
  size = 'default',
  testId,
}: WorkflowPromptDocumentEditorProps) {
  const templateParts = useMemo(() => splitPromptTemplateParts(document), [document])
  const [spreadsheetPreviewOpen, setSpreadsheetPreviewOpen] = useState(true)
  const [graphicPreviewOpen, setGraphicPreviewOpen] = useState(true)
  const [openSelectControlId, setOpenSelectControlId] = useState<string | null>(null)
  const activeSelectControlId =
    openSelectControlId && document.controls[openSelectControlId] ? openSelectControlId : null
  const spreadsheetPreviewColumns = useMemo(
    () => getSpreadsheetPreviewColumns(document),
    [document],
  )
  const graphicDimensionPreview = useMemo(
    () => getGraphicDimensionPreview(document),
    [document],
  )

  const onControlChange = (id: string, control: WorkflowPromptTemplateControl) => {
    const nextDocument = updateWorkflowPromptDocumentControl(document, id, control)
    onChange(nextDocument, compileWorkflowPromptDocument(nextDocument))
  }

  const onTextSegmentChange = (
    part: Extract<PromptTemplatePart, { type: 'text' }>,
    text: string,
  ) => {
    const nextDocument = replacePromptTemplateTextPart(document, part, text)
    onChange(nextDocument, compileWorkflowPromptDocument(nextDocument))
  }

  return (
    <div
      data-testid={testId}
      className={
        size === 'compact'
          ? 'relative h-full min-h-0 flex-1 overflow-y-auto px-6 pb-10 pt-3 text-[color:var(--talk-foreground-text-muted,#c8cdd8)]'
          : 'relative h-full min-h-0 flex-1 overflow-y-auto px-10 pb-24 pt-14 text-[#c8cdd8] sm:px-12 xl:px-14'
      }
    >
      <div className="w-full max-w-[920px]">
        <div
          className={
            size === 'compact'
              ? 'whitespace-pre-wrap break-words text-[14px] leading-[2.1] text-[color:var(--talk-foreground-text,#e0e4ec)]'
              : 'whitespace-pre-wrap break-words text-[18px] leading-[2.4] text-[#e0e4ec]'
          }
        >
          {templateParts.map((part) => {
            if (part.type === 'text') {
              return (
                <PromptTemplateTextSegment
                  key={part.key}
                  text={part.text}
                  onChange={(text) => onTextSegmentChange(part, text)}
                />
              )
            }

            return renderControl(
              part.key,
              part.id,
              part.control,
              onControlChange,
              {
                spreadsheet: {
                  previewOpen: spreadsheetPreviewOpen,
                  onPreviewOpenChange: setSpreadsheetPreviewOpen,
                },
                graphic: {
                  previewOpen: graphicPreviewOpen,
                  onPreviewOpenChange: setGraphicPreviewOpen,
                },
              },
              {
                openControlId: activeSelectControlId,
                onOpenControlIdChange: setOpenSelectControlId,
              },
            )
          })}
        </div>
        {spreadsheetPreviewOpen && spreadsheetPreviewColumns.length > 0 ? (
          <SpreadsheetPreview columns={spreadsheetPreviewColumns} />
        ) : null}
        {graphicPreviewOpen && graphicDimensionPreview ? (
          <GraphicDimensionPreview dimension={graphicDimensionPreview} />
        ) : null}
      </div>
    </div>
  )
}
