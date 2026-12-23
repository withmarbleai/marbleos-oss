import Papa from 'papaparse'
import { Check, Copy } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import * as XLSX from 'xlsx'

export type SpreadsheetSelection = {
  type: 'cell' | 'cells' | 'column' | 'columns' | 'row' | 'rows'
  summary: string
  promptSummary: string
  cellCount: number
  columns: Array<{
    index: number
    name: string
  }>
  rowNumbers: number[]
  bounds: {
    startRow: number
    endRow: number
    startColumn: number
    endColumn: number
  }
  valueSample: string[][]
  uniqueValues: string[]
}

type SpreadsheetViewerProps = {
  content: string
  fileName: string
  encoding?: 'utf-8' | 'base64'
  onSelectionChange: (selection: SpreadsheetSelection | null) => void
}

const MAX_DISPLAY_ROWS = 500
const MAX_SAMPLE_ROWS = 6
const MAX_SAMPLE_COLUMNS = 4
const MAX_UNIQUE_VALUES = 8

function columnLabel(index: number) {
  let current = index
  let label = ''

  while (current >= 0) {
    label = String.fromCharCode((current % 26) + 65) + label
    current = Math.floor(current / 26) - 1
  }

  return label
}

function getExtension(fileName: string) {
  const dot = fileName.lastIndexOf('.')
  return dot === -1 ? '' : fileName.slice(dot + 1).toLowerCase()
}

function truncateCellValue(value: string, maxLength = 40) {
  const normalized = value.replace(/\s+/g, ' ').trim()

  if (normalized.length <= maxLength) {
    return normalized
  }

  return `${normalized.slice(0, maxLength - 3)}...`
}

function formatValueList(values: string[]) {
  return values
    .slice(0, 3)
    .map((value) => `"${truncateCellValue(value, 24)}"`)
    .join(', ')
}

function quoteValue(value: string, maxLength = 48) {
  return `"${truncateCellValue(value, maxLength)}"`
}

function buildSelectedCellsClipboardText(cells: Set<string>, gridRows: string[][]) {
  if (cells.size === 0) {
    return ''
  }

  const selectedRows = new Set<number>()
  const selectedCols = new Set<number>()

  for (const key of cells) {
    const sep = key.indexOf(':')
    selectedRows.add(Number(key.slice(0, sep)))
    selectedCols.add(Number(key.slice(sep + 1)))
  }

  const rowIndices = [...selectedRows].sort((a, b) => a - b)
  const colIndices = [...selectedCols].sort((a, b) => a - b)

  return rowIndices
    .map((rowIndex) =>
      colIndices
        .map((colIndex) =>
          cells.has(`${rowIndex}:${colIndex}`) ? (gridRows[rowIndex]?.[colIndex] ?? '') : '',
        )
        .join('\t'),
    )
    .join('\n')
}

function looksCategoricalColumn(name: string) {
  return /(name|merchant|vendor|payee|category|type|store|company|description|memo)/i.test(
    name,
  )
}

function looksNumericColumn(name: string) {
  return /(amount|price|cost|total|value|spend|balance|count|qty|quantity)/i.test(name)
}

function buildPromptSummary(selection: {
  type: SpreadsheetSelection['type']
  summary: string
  cellCount: number
  columns: SpreadsheetSelection['columns']
  rowNumbers: number[]
  valueSample: string[][]
  uniqueValues: string[]
}) {
  const columnNames = selection.columns.map((column) => column.name)
  const categoricalColumns = selection.columns.filter((column) =>
    looksCategoricalColumn(column.name),
  )
  const numericColumns = selection.columns.filter((column) => looksNumericColumn(column.name))
  const visiblePairs = selection.valueSample
    .flatMap((row) =>
      row.map((value, index) => {
        if (!value) {
          return ''
        }

        const column = selection.columns[index]
        if (!column) {
          return ''
        }

        return `${column.name}=${quoteValue(value)}`
      }),
    )
    .filter(Boolean)
    .slice(0, 4)

  const parts = [selection.summary]

  if (selection.rowNumbers.length === 1 && visiblePairs.length > 0) {
    parts.push(`Selected row context: ${visiblePairs.join('; ')}.`)
  } else if (selection.uniqueValues.length > 0) {
    parts.push(
      `Selected values include ${selection.uniqueValues
        .slice(0, 4)
        .map((value) => quoteValue(value))
        .join(', ')}.`,
    )
  }

  if (categoricalColumns.length > 0) {
    parts.push(
      `Treat text values in ${categoricalColumns
        .map((column) => `"${column.name}"`)
        .join(', ')} as dataset filters and prefer analytical follow-up questions like total spend, average value, count, trends over time, and category breakdowns.`,
    )
  } else if (numericColumns.length > 0) {
    parts.push(
      `Treat the selection as numeric data in ${numericColumns
        .map((column) => `"${column.name}"`)
        .join(', ')} and prefer statistics, comparisons, trends, and outlier analysis.`,
    )
  } else if (columnNames.length > 0) {
    parts.push(
      `Use the selection in columns ${columnNames
        .map((name) => `"${name}"`)
        .join(', ')} to suggest concrete analytical follow-up questions rather than proofreading or validation tasks.`,
    )
  }

  return parts.join(' ')
}

function parseSpreadsheet(
  content: string,
  fileName: string,
  encoding?: 'utf-8' | 'base64',
): { headers: string[]; rows: string[][]; totalRows: number; error: string } {
  const ext = getExtension(fileName)

  try {
    if (ext === 'xlsx' || ext === 'xls') {
      const workbook = XLSX.read(content, {
        type: encoding === 'base64' ? 'base64' : 'string',
      })
      const sheetName = workbook.SheetNames[0]
      if (!sheetName) {
        return { headers: [], rows: [], totalRows: 0, error: 'No sheets found' }
      }
      const sheet = workbook.Sheets[sheetName]!
      const raw = XLSX.utils.sheet_to_json<string[]>(sheet, {
        header: 1,
        defval: '',
        raw: false,
      })
      const allRows = raw as string[][]
      if (allRows.length === 0) {
        return { headers: [], rows: [], totalRows: 0, error: '' }
      }
      const headers = allRows[0]!.map(String)
      const dataRows = allRows.slice(1)
      return {
        headers,
        rows: dataRows.slice(0, MAX_DISPLAY_ROWS),
        totalRows: dataRows.length,
        error: '',
      }
    }

    // CSV / TSV
    const result = Papa.parse<string[]>(content, {
      header: false,
      skipEmptyLines: true,
      delimiter: ext === 'tsv' ? '\t' : undefined,
    })

    const allRows = result.data
    if (allRows.length === 0) {
      return { headers: [], rows: [], totalRows: 0, error: '' }
    }
    const headers = allRows[0]!.map((cell) => cell.trim())
    const dataRows = allRows.slice(1)
    return {
      headers,
      rows: dataRows.slice(0, MAX_DISPLAY_ROWS),
      totalRows: dataRows.length,
      error: '',
    }
  } catch (err) {
    return {
      headers: [],
      rows: [],
      totalRows: 0,
      error: err instanceof Error ? err.message : 'Unable to parse file',
    }
  }
}

export function SpreadsheetViewer({
  content,
  fileName,
  encoding,
  onSelectionChange,
}: SpreadsheetViewerProps) {
  const { headers, rows, error } = useMemo(
    () => parseSpreadsheet(content, fileName, encoding),
    [content, fileName, encoding],
  )
  const gridRows = useMemo(() => [headers, ...rows], [headers, rows])
  const columnLabels = useMemo(
    () => headers.map((_, index) => columnLabel(index)),
    [headers],
  )

  const [selectedCells, setSelectedCells] = useState<Set<string>>(new Set())
  const [anchor, setAnchor] = useState<{ row: number; col: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle')
  const gridRef = useRef<HTMLDivElement | null>(null)

  const focusGrid = useCallback(() => {
    gridRef.current?.focus({ preventScroll: true })
  }, [])

  const emitSelection = useCallback(
    (cells: Set<string>) => {
      if (cells.size === 0) {
        onSelectionChange(null)
        setCopyStatus('idle')
        return
      }

      const selectedRows = new Set<number>()
      const selectedCols = new Set<number>()
      const selectedValues: string[] = []

      for (const key of cells) {
        const sep = key.indexOf(':')
        const rowIndex = Number(key.slice(0, sep))
        const colIndex = Number(key.slice(sep + 1))

        selectedRows.add(rowIndex)
        selectedCols.add(colIndex)
        selectedValues.push(gridRows[rowIndex]?.[colIndex] ?? '')
      }

      const colIndices = [...selectedCols].sort((a, b) => a - b)
      const rowIndices = [...selectedRows].sort((a, b) => a - b)
      const columns = colIndices.map((index) => ({
        index,
        name: headers[index] ?? `Col ${index + 1}`,
      }))
      const colNames = columns.map((column) => column.name)
      const bounds = {
        startRow: rowIndices[0] ?? 0,
        endRow: rowIndices[rowIndices.length - 1] ?? 0,
        startColumn: colIndices[0] ?? 0,
        endColumn: colIndices[colIndices.length - 1] ?? 0,
      }
      const valueSample = rowIndices.slice(0, MAX_SAMPLE_ROWS).map((rowIndex) =>
        colIndices
          .slice(0, MAX_SAMPLE_COLUMNS)
          .map((colIndex) =>
            cells.has(`${rowIndex}:${colIndex}`) ? (gridRows[rowIndex]?.[colIndex] ?? '') : '',
          ),
      )
      const uniqueValues = [...new Set(selectedValues)]
        .filter((value) => value.length > 0)
        .slice(0, MAX_UNIQUE_VALUES)

      const isFullColumns =
        colIndices.length > 0 &&
        cells.size === colIndices.length * gridRows.length &&
        colIndices.every((c) => gridRows.every((_, r) => cells.has(`${r}:${c}`)))

      const isFullRows =
        rowIndices.length > 0 &&
        cells.size === rowIndices.length * headers.length &&
        rowIndices.every((r) => headers.every((_, c) => cells.has(`${r}:${c}`)))

      let type: SpreadsheetSelection['type']
      let summary: string

      if (isFullColumns) {
        type = colIndices.length === 1 ? 'column' : 'columns'
        summary =
          colIndices.length === 1
            ? uniqueValues.length > 0
              ? `Column "${colNames[0]}" selected (${gridRows.length} values, sample: ${formatValueList(uniqueValues)})`
              : `Column "${colNames[0]}" selected (${gridRows.length} values)`
            : `Columns ${colNames.map((name) => `"${name}"`).join(', ')} selected`
      } else if (isFullRows) {
        type = rowIndices.length === 1 ? 'row' : 'rows'
        summary =
          rowIndices.length === 1
            ? `Row ${rowIndices[0]! + 1} selected (${headers.length} columns)`
            : `Rows ${rowIndices[0]! + 1}-${rowIndices[rowIndices.length - 1]! + 1} selected`
      } else if (cells.size === 1) {
        type = 'cell'
        const r = rowIndices[0]!
        const c = colIndices[0]!
        const value = gridRows[r]?.[c] ?? ''
        summary = `Cell ${colNames[0]} row ${r + 1} selected (value: "${value}")`
      } else {
        type = 'cells'
        if (colIndices.length === 1 && uniqueValues.length > 0) {
          summary =
            uniqueValues.length === 1
              ? `${cells.size} cells selected in column "${colNames[0]}" (value: "${truncateCellValue(uniqueValues[0]!, 48)}")`
              : `${cells.size} cells selected in column "${colNames[0]}" (sample: ${formatValueList(uniqueValues)})`
        } else {
          summary = `${cells.size} cells selected across columns ${colNames.map((name) => `"${name}"`).join(', ')}`
        }
      }

      onSelectionChange({
        type,
        summary,
        promptSummary: buildPromptSummary({
          type,
          summary,
          cellCount: cells.size,
          columns,
          rowNumbers: rowIndices.map((rowIndex) => rowIndex + 1),
          valueSample,
          uniqueValues,
        }),
        cellCount: cells.size,
        columns,
        rowNumbers: rowIndices.map((rowIndex) => rowIndex + 1),
        bounds,
        valueSample,
        uniqueValues,
      })
      setCopyStatus('idle')
    },
    [gridRows, headers, onSelectionChange],
  )

  const copySelectedCells = useCallback(async () => {
    if (selectedCells.size === 0) {
      return
    }

    const text = buildSelectedCellsClipboardText(selectedCells, gridRows)

    try {
      await window.marble.writeClipboardText(text)
      setCopyStatus('copied')
    } catch (err) {
      console.warn('Unable to copy spreadsheet selection.', {
        error: err instanceof Error ? err.message : err,
      })
      setCopyStatus('error')
    }
  }, [gridRows, selectedCells])

  const isColumnSelected = useCallback(
    (colIndex: number) => {
      if (selectedCells.size === 0) return false
      return gridRows.every((_, r) => selectedCells.has(`${r}:${colIndex}`))
    },
    [gridRows, selectedCells],
  )

  const isRowSelected = useCallback(
    (rowIndex: number) => {
      if (selectedCells.size === 0) return false
      return headers.every((_, c) => selectedCells.has(`${rowIndex}:${c}`))
    },
    [selectedCells, headers],
  )

  const isCellSelected = useCallback(
    (row: number, col: number) => selectedCells.has(`${row}:${col}`),
    [selectedCells],
  )

  const handleColumnClick = useCallback(
    (colIndex: number, e: React.MouseEvent) => {
      focusGrid()
      const additive = e.metaKey || e.ctrlKey
      const next = new Set<string>(additive ? selectedCells : [])
      const alreadyFull = gridRows.every((_, r) => selectedCells.has(`${r}:${colIndex}`))

      if (additive && alreadyFull) {
        for (let r = 0; r < gridRows.length; r++) next.delete(`${r}:${colIndex}`)
      } else {
        for (let r = 0; r < gridRows.length; r++) next.add(`${r}:${colIndex}`)
      }

      setSelectedCells(next)
      setAnchor(null)
      emitSelection(next)
    },
    [emitSelection, focusGrid, gridRows, selectedCells],
  )

  const handleRowClick = useCallback(
    (rowIndex: number, e: React.MouseEvent) => {
      focusGrid()
      const additive = e.metaKey || e.ctrlKey
      const next = new Set<string>(additive ? selectedCells : [])
      const alreadyFull = headers.every((_, c) => selectedCells.has(`${rowIndex}:${c}`))

      if (additive && alreadyFull) {
        for (let c = 0; c < headers.length; c++) next.delete(`${rowIndex}:${c}`)
      } else {
        for (let c = 0; c < headers.length; c++) next.add(`${rowIndex}:${c}`)
      }

      setSelectedCells(next)
      setAnchor(null)
      emitSelection(next)
    },
    [selectedCells, headers, emitSelection, focusGrid],
  )

  const buildRange = useCallback(
    (from: { row: number; col: number }, to: { row: number; col: number }) => {
      const next = new Set<string>()
      const minR = Math.min(from.row, to.row)
      const maxR = Math.max(from.row, to.row)
      const minC = Math.min(from.col, to.col)
      const maxC = Math.max(from.col, to.col)
      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          next.add(`${r}:${c}`)
        }
      }
      return next
    },
    [],
  )

  const handleCellMouseDown = useCallback(
    (rowIndex: number, colIndex: number, e: React.MouseEvent) => {
      if (e.button !== 0) return
      focusGrid()

      const additive = e.metaKey || e.ctrlKey
      const range = e.shiftKey

      if (range && anchor) {
        const next = buildRange(anchor, { row: rowIndex, col: colIndex })
        setSelectedCells(next)
        setDragging(true)
        emitSelection(next)
        return
      }

      if (additive) {
        const key = `${rowIndex}:${colIndex}`
        const next = new Set(selectedCells)
        if (next.has(key)) {
          next.delete(key)
        } else {
          next.add(key)
        }
        setSelectedCells(next)
        setAnchor({ row: rowIndex, col: colIndex })
        emitSelection(next)
        return
      }

      const next = new Set([`${rowIndex}:${colIndex}`])
      setSelectedCells(next)
      setAnchor({ row: rowIndex, col: colIndex })
      setDragging(true)
      emitSelection(next)
    },
    [selectedCells, anchor, emitSelection, buildRange, focusGrid],
  )

  const handleCellMouseEnter = useCallback(
    (rowIndex: number, colIndex: number) => {
      if (!dragging || !anchor) return

      const next = buildRange(anchor, { row: rowIndex, col: colIndex })
      setSelectedCells(next)
      emitSelection(next)
    },
    [dragging, anchor, emitSelection, buildRange],
  )

  const handleMouseUp = useCallback(() => {
    setDragging(false)
  }, [])

  const clearSelection = useCallback(() => {
    setSelectedCells(new Set())
    setAnchor(null)
    setCopyStatus('idle')
    onSelectionChange(null)
  }, [onSelectionChange])

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'c') {
        if (selectedCells.size === 0) {
          return
        }

        event.preventDefault()
        void copySelectedCells()
      }
    },
    [copySelectedCells, selectedCells],
  )

  const selectionSummary = useMemo(() => {
    if (selectedCells.size === 0) return null

    const selectedCols = new Set<number>()
    for (const key of selectedCells) {
      selectedCols.add(Number(key.slice(key.indexOf(':') + 1)))
    }
    const colNames = [...selectedCols]
      .sort((a, b) => a - b)
      .map((i) => headers[i] ?? `Col ${i + 1}`)

    if (selectedCells.size <= 3) {
      return colNames.map((n) => `"${n}"`).join(', ')
    }
    return `${selectedCells.size} cells in ${colNames.map((n) => `"${n}"`).join(', ')}`
  }, [selectedCells, headers])

  if (error) {
    return (
      <div className="px-3 py-3">
        <div className="rounded-lg bg-red-900/20 px-3 py-2 text-xs text-red-300">{error}</div>
      </div>
    )
  }

  if (headers.length === 0) {
    return (
      <div className="flex h-full min-h-[180px] items-center justify-center text-center text-xs text-[#788390]">
        No data found in this file.
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col bg-white">
      {selectionSummary ? (
        <div className="flex shrink-0 items-center justify-between border-b border-[#d8dee6] bg-[#f8fafc] px-3 py-2">
          <span className="truncate text-[10px] text-[#607286]">{selectionSummary}</span>
          <div className="ml-2 flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={copySelectedCells}
              className={`flex h-7 w-7 items-center justify-center rounded-md border transition ${
                copyStatus === 'copied'
                  ? 'border-[#86efac] bg-[#dcfce7] text-[#166534]'
                  : copyStatus === 'error'
                    ? 'border-[#fecaca] bg-[#fee2e2] text-[#991b1b]'
                    : 'border-[#cbd5e1] bg-white text-[#475569] hover:bg-[#f1f5f9] hover:text-[#1f2937]'
              }`}
              title={copyStatus === 'copied' ? 'Copied selection' : 'Copy selection'}
              aria-label={copyStatus === 'copied' ? 'Copied selection' : 'Copy selection'}
            >
              {copyStatus === 'copied' ? (
                <Check className="size-3.5" />
              ) : (
                <Copy className="size-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="shrink-0 text-[10px] text-[#607286] transition hover:text-[#1f2937]"
            >
              Clear
            </button>
          </div>
        </div>
      ) : null}

      <div
        ref={gridRef}
        className="spreadsheet-scroll-area min-h-0 flex-1 overflow-auto bg-white"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <table className="w-full border-collapse bg-white text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="sticky left-0 z-20 min-w-[44px] border-b border-r border-[#d8dee6] bg-[#e5e7eb] px-1.5 py-2 text-center text-[11px] font-semibold text-[#4b5563]">
                <span className="opacity-0">#</span>
              </th>
              {columnLabels.map((label, ci) => (
                <th
                  key={ci}
                  onClick={(e) => handleColumnClick(ci, e)}
                  className={`min-w-[120px] cursor-pointer border-b border-r border-[#d8dee6] px-3 py-2 text-center text-[11px] font-semibold transition select-none ${
                    isColumnSelected(ci)
                      ? 'bg-[#dbeafe] text-[#1d4ed8]'
                      : 'bg-[#e5e7eb] text-[#4b5563] hover:bg-[#dcdfe4]'
                  }`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {gridRows.map((row, ri) => (
              <tr key={ri}>
                <td
                  onClick={(e) => handleRowClick(ri, e)}
                  className={`sticky left-0 cursor-pointer border-b border-r border-[#d8dee6] px-1.5 py-2 text-center text-[11px] font-semibold transition select-none ${
                    isRowSelected(ri)
                      ? 'bg-[#dbeafe] text-[#1d4ed8]'
                      : 'bg-[#f3f4f6] text-[#4b5563] hover:bg-[#e5e7eb]'
                  }`}
                >
                  {ri + 1}
                </td>
                {headers.map((_, ci) => (
                  <td
                    key={ci}
                    onMouseDown={(e) => handleCellMouseDown(ri, ci, e)}
                    onMouseEnter={() => handleCellMouseEnter(ri, ci)}
                    className={`cursor-cell border-b border-r border-[#d8dee6] px-3 py-2 text-[13px] transition select-none ${
                      isCellSelected(ri, ci)
                        ? 'bg-[#dbeafe] text-[#1e3a8a]'
                        : ri === 0
                          ? 'bg-[#f8fafc] font-semibold text-[#1f2937] hover:bg-[#f1f5f9]'
                          : 'bg-white text-[#374151] hover:bg-[#f9fafb]'
                    }`}
                  >
                    {row[ci] ?? ''}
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
