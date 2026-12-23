import { useLayoutEffect, useRef } from 'react'

type PromptEditorSelection = {
  start: number
  end: number
}

function getPromptEditorSelection(
  root: HTMLElement,
): PromptEditorSelection | null {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) {
    return null
  }

  const range = selection.getRangeAt(0)
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return null
  }

  const getOffset = (container: Node, offset: number) => {
    let total = 0
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)

    while (walker.nextNode()) {
      const textNode = walker.currentNode
      const textLength = textNode.textContent?.length ?? 0

      if (textNode === container) {
        return total + Math.min(offset, textLength)
      }

      total += textLength
    }

    return total
  }

  return {
    start: getOffset(range.startContainer, range.startOffset),
    end: getOffset(range.endContainer, range.endOffset),
  }
}

function restorePromptEditorSelection(
  root: HTMLElement,
  selectionRange: PromptEditorSelection | null,
) {
  if (!selectionRange) {
    return
  }

  const resolvePosition = (targetOffset: number) => {
    let remaining = Math.max(0, targetOffset)
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    let lastTextNode: Node | null = null

    while (walker.nextNode()) {
      const textNode = walker.currentNode
      const textLength = textNode.textContent?.length ?? 0
      lastTextNode = textNode

      if (remaining <= textLength) {
        return { node: textNode, offset: remaining }
      }

      remaining -= textLength
    }

    if (lastTextNode) {
      return {
        node: lastTextNode,
        offset: lastTextNode.textContent?.length ?? 0,
      }
    }

    return { node: root, offset: root.childNodes.length }
  }

  const selection = window.getSelection()
  if (!selection) {
    return
  }

  const range = document.createRange()
  const start = resolvePosition(selectionRange.start)
  const end = resolvePosition(selectionRange.end)

  range.setStart(start.node, start.offset)
  range.setEnd(end.node, end.offset)
  selection.removeAllRanges()
  selection.addRange(range)
}

function readPromptEditorPlainText(root: HTMLElement) {
  return root.innerText.replace(/\r/g, '').replace(/\u00a0/g, ' ').replace(/\n$/, '')
}

function escapePromptEditorHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export type WorkflowPromptEditorProps = {
  value: string
  keywords?: string[]
  onChange?: (nextValue: string) => void
  placeholder?: string
  readOnly?: boolean
  wrapperClassName?: string
  editorClassName?: string
  placeholderClassName?: string
  ariaLabel?: string
  wrapperTestId?: string
  editorTestId?: string
}

export function WorkflowPromptEditor({
  value,
  onChange,
  placeholder,
  readOnly = false,
  wrapperClassName = '',
  editorClassName = '',
  placeholderClassName = '',
  ariaLabel = 'Prompt editor',
  wrapperTestId,
  editorTestId,
}: WorkflowPromptEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null)
  const editorHtmlRef = useRef('')
  const selectionRef = useRef<PromptEditorSelection | null>(null)

  useLayoutEffect(() => {
    const editor = editorRef.current
    if (!editor) {
      return
    }

    const nextHtml = escapePromptEditorHtml(value)
    const currentSelection =
      document.activeElement === editor
        ? getPromptEditorSelection(editor) ?? selectionRef.current
        : selectionRef.current

    if (editorHtmlRef.current === nextHtml && editor.innerHTML === nextHtml) {
      return
    }

    editor.innerHTML = nextHtml
    editorHtmlRef.current = nextHtml

    if (document.activeElement === editor) {
      restorePromptEditorSelection(editor, currentSelection)
    }
  }, [value])

  return (
    <div
      data-testid={wrapperTestId}
      className={
        wrapperClassName ||
        'relative rounded-xl border border-white/8 bg-[rgba(18,22,28,0.6)] transition focus-within:border-[#7aacca]/40 focus-within:bg-[rgba(18,22,28,0.8)]'
      }
    >
      {!value && placeholder ? (
        <div
          className={
            placeholderClassName ||
            'pointer-events-none absolute inset-x-0 top-0 px-3.5 py-3 text-[16px] leading-relaxed text-[#5a6575]'
          }
        >
          {placeholder}
        </div>
      ) : null}
      <div
        ref={editorRef}
        data-testid={editorTestId}
        contentEditable={!readOnly}
        suppressContentEditableWarning
        role="textbox"
        aria-label={ariaLabel}
        spellCheck={!readOnly}
        onInput={
          readOnly || !onChange
            ? undefined
            : (event) => {
                const editor = event.currentTarget
                selectionRef.current = getPromptEditorSelection(editor)
                onChange(readPromptEditorPlainText(editor))
              }
        }
        onPaste={
          readOnly || !onChange
            ? undefined
            : (event) => {
                event.preventDefault()
                const pastedText = event.clipboardData.getData('text/plain')
                document.execCommand('insertText', false, pastedText)
              }
        }
        onKeyUp={(event) => {
          selectionRef.current = getPromptEditorSelection(event.currentTarget)
        }}
        onMouseUp={(event) => {
          selectionRef.current = getPromptEditorSelection(event.currentTarget)
        }}
        className={
          editorClassName ||
          'min-h-[104px] max-h-[200px] overflow-y-auto whitespace-pre-wrap break-words px-3.5 py-3 text-[16px] leading-relaxed text-[#616E85] outline-none selection:bg-[#7aacca]/25'
        }
      />
    </div>
  )
}
