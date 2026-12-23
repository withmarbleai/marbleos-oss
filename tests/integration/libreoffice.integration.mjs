import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import XLSX from 'xlsx'
import { renderOfficePdf } from '../../electron/libreoffice.mjs'
import { readPdfText } from '../../electron/read-pdf-text.mjs'

test('bundled LibreOffice renders a document and a workbook concurrently', async () => {
  const workbook = XLSX.utils.book_new()
  const sheet = XLSX.utils.aoa_to_sheet([['Widget'], [12345]])
  XLSX.utils.book_append_sheet(workbook, sheet, 'Inventory')
  const inputs = [
    ['brief.rtf', Buffer.from(String.raw`{\rtf1\ansi Overview}`), /Overview/],
    ['inventory.xlsx', XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }), /12345/],
  ]
  const pdfs = await Promise.all(inputs.map(([name, source]) => renderOfficePdf(source, name)))
  const directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'office integration '))
  try {
    for (const [index, [name, , expected]] of inputs.entries()) {
      const pdfPath = path.join(directory, `${name}.pdf`)
      await fsp.writeFile(pdfPath, pdfs[index])
      assert.match(await readPdfText(pdfPath), expected)
    }
  } finally {
    await fsp.rm(directory, { recursive: true, force: true })
  }
})
