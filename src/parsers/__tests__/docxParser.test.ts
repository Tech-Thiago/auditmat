import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { auditDocument } from '../../core/engine'
import { DEFAULT_AUDIT_CONFIG } from '../../core/types'
import { parseDocx } from '../docxParser'

async function buildSyntheticDocx(
  bodyXml: string,
  footnotesXml?: string,
): Promise<Uint8Array> {
  const zip = new JSZip()
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="xml" ContentType="application/xml"/>
</Types>`,
  )
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
  <w:body>
    ${bodyXml}
  </w:body>
</w:document>`,
  )

  if (footnotesXml) {
    zip.file(
      'word/footnotes.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  ${footnotesXml}
</w:footnotes>`,
    )
  }

  return zip.generateAsync({ type: 'uint8array' })
}

describe('DOCX Parser', () => {
  it('extracts headings, body paragraphs, and captions (by style and heuristic), skipping empty paragraphs', async () => {
    const bytes = await buildSyntheticDocx(`
      <w:p>
        <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
        <w:r><w:t>1. Introdução</w:t></w:r>
      </w:p>
      <w:p>
        <w:pPr><w:pStyle w:val="Titulo2"/></w:pPr>
        <w:r><w:t>1.1 Materiais</w:t></w:r>
      </w:p>
      <w:p>
        <w:r><w:t>   </w:t></w:r>
      </w:p>
      <w:p>
        <w:r><w:t>A liga Ti-6Al-4V foi analisada na Figura 1 e na Tabela 1.</w:t></w:r>
      </w:p>
      <w:p>
        <w:pPr><w:pStyle w:val="Caption"/></w:pPr>
        <w:r><w:t>Figura 1 - Micrografia da amostra.</w:t></w:r>
      </w:p>
      <w:p>
        <w:r><w:t>Tabela 1: Propriedades mecânicas.</w:t></w:r>
      </w:p>
    `)

    const doc = await parseDocx(bytes, 'ensaio.docx')
    expect(doc.format).toBe('docx')
    expect(doc.sourceName).toBe('ensaio.docx')
    expect(doc.blocks.map((b) => [b.kind, b.text])).toEqual([
      ['heading', '1. Introdução'],
      ['heading', '1.1 Materiais'],
      ['body', 'A liga Ti-6Al-4V foi analisada na Figura 1 e na Tabela 1.'],
      ['caption', 'Figura 1 - Micrografia da amostra.'],
      ['caption', 'Tabela 1: Propriedades mecânicas.'],
    ])
    expect(doc.blocks[0].meta?.headingLevel).toBe(1)
    expect(doc.blocks[1].meta?.headingLevel).toBe(2)
  })

  it('preserves subscript and superscript runs (e.g., Al2O3 and mm2)', async () => {
    const bytes = await buildSyntheticDocx(`
      <w:p>
        <w:r><w:t>Fase Al</w:t></w:r>
        <w:r><w:rPr><w:vertAlign w:val="subscript"/></w:rPr><w:t>2</w:t></w:r>
        <w:r><w:t>O</w:t></w:r>
        <w:r><w:rPr><w:vertAlign w:val="subscript"/></w:rPr><w:t>3</w:t></w:r>
        <w:r><w:t> com área de 10 mm</w:t></w:r>
        <w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>2</w:t></w:r>
        <w:r><w:t>.</w:t></w:r>
      </w:p>
    `)

    const doc = await parseDocx(bytes)
    expect(doc.blocks).toHaveLength(1)
    const block = doc.blocks[0]
    expect(block.text).toBe('Fase Al2O3 com área de 10 mm2.')
    expect(block.runs).toEqual([
      { start: 7, end: 8, script: 'sub' },
      { start: 9, end: 10, script: 'sub' },
      { start: 28, end: 29, script: 'sup' },
    ])
    expect(block.text.slice(7, 8)).toBe('2')
    expect(block.text.slice(9, 10)).toBe('3')
    expect(block.text.slice(28, 29)).toBe('2')
  })

  it('extracts table cells with kind "table-cell" and cell metadata', async () => {
    const bytes = await buildSyntheticDocx(`
      <w:tbl>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Amostra</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>480 MPa</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:t>CP-01</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>510MPa</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    `)

    const doc = await parseDocx(bytes)
    expect(doc.blocks).toHaveLength(4)
    expect(doc.blocks.every((b) => b.kind === 'table-cell')).toBe(true)
    expect(doc.blocks.map((b) => [b.text, b.meta])).toEqual([
      ['Amostra', { tableIndex: 0, rowIndex: 0, colIndex: 0 }],
      ['480 MPa', { tableIndex: 0, rowIndex: 0, colIndex: 1 }],
      ['CP-01', { tableIndex: 0, rowIndex: 1, colIndex: 0 }],
      ['510MPa', { tableIndex: 0, rowIndex: 1, colIndex: 1 }],
    ])
  })

  it('extracts real footnotes from word/footnotes.xml and skips separators', async () => {
    const bytes = await buildSyntheticDocx(
      `<w:p><w:r><w:t>Texto principal com nota.</w:t></w:r></w:p>`,
      `
      <w:footnote w:type="separator" w:id="-1">
        <w:p><w:r><w:t>---</w:t></w:r></w:p>
      </w:footnote>
      <w:footnote w:type="continuationSeparator" w:id="0">
        <w:p><w:r><w:t>===</w:t></w:r></w:p>
      </w:footnote>
      <w:footnote w:id="1">
        <w:p><w:r><w:t>Nota de rodapé com 25 um.</w:t></w:r></w:p>
      </w:footnote>
      `,
    )

    const doc = await parseDocx(bytes)
    expect(doc.blocks.map((b) => [b.kind, b.text])).toEqual([
      ['body', 'Texto principal com nota.'],
      ['footnote', 'Nota de rodapé com 25 um.'],
    ])
  })

  it('masks native Word equations (<m:oMath>) so they do not trigger false positives while flagging adjacent errors', async () => {
    const bytes = await buildSyntheticDocx(`
      <w:p>
        <w:r><w:t>A relação </w:t></w:r>
        <m:oMath>
          <m:r><m:t>x=2.5a+10mm</m:t></m:r>
        </m:oMath>
        <w:r><w:t> resultou em 480MPa e fração 0.05.</w:t></w:r>
      </w:p>
    `)

    const doc = await parseDocx(bytes)
    expect(doc.blocks).toHaveLength(1)
    const block = doc.blocks[0]
    expect(block.text).toBe('A relação x=2.5a+10mm resultou em 480MPa e fração 0.05.')
    expect(block.runs).toEqual([{ start: 10, end: 21, isEquation: true }])
    expect(block.text.slice(10, 21)).toBe('x=2.5a+10mm')

    const issues = auditDocument(doc, DEFAULT_AUDIT_CONFIG)
    expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
      ['480MPa', '480 MPa'],
      ['0.05', '0,05'],
    ])
  })

  it('throws a clear Portuguese error for corrupted or non-docx buffers', async () => {
    const invalidBytes = new Uint8Array([1, 2, 3, 4, 5])
    await expect(parseDocx(invalidBytes, 'corrompido.docx')).rejects.toThrow(
      /inválido ou corrompido/i,
    )

    const emptyZip = new JSZip()
    emptyZip.file('other.txt', 'hello')
    const zipWithoutDoc = await emptyZip.generateAsync({ type: 'uint8array' })
    await expect(parseDocx(zipWithoutDoc, 'sem_doc.docx')).rejects.toThrow(
      /word\/document\.xml/i,
    )
  })
})
