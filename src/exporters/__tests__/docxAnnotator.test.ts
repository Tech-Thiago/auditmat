import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { auditDocument } from '../../core/engine'
import { DEFAULT_AUDIT_CONFIG } from '../../core/types'
import { parseDocx } from '../../parsers/docxParser'
import { exportAnnotatedDocx } from '../docxAnnotator'

interface SyntheticDocxOptions {
  bodyXml: string
  footnotesXml?: string
  commentsXml?: string
  includeCommentsOverride?: boolean
  includeCommentsRel?: boolean
  existingRelsXml?: string
}

async function buildSyntheticDocx(opts: SyntheticDocxOptions): Promise<Uint8Array> {
  const zip = new JSZip()

  const overrideEntry = opts.includeCommentsOverride
    ? '\n  <Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>'
    : ''

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${overrideEntry}
</Types>`,
  )

  const relsEntry = opts.includeCommentsRel
    ? '\n  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>'
    : ''

  zip.file(
    'word/_rels/document.xml.rels',
    opts.existingRelsXml ??
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsEntry}
</Relationships>`,
  )

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
  <w:body>
    ${opts.bodyXml}
  </w:body>
</w:document>`,
  )

  if (opts.footnotesXml) {
    zip.file(
      'word/footnotes.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  ${opts.footnotesXml}
</w:footnotes>`,
    )
  }

  if (opts.commentsXml) {
    zip.file('word/comments.xml', opts.commentsXml)
  }

  return zip.generateAsync({ type: 'uint8array' })
}

describe('DOCX Native Comments Annotator (docxAnnotator)', () => {
  it('generates word/comments.xml, OOXML metadata, and matching comment anchors in word/document.xml', async () => {
    const original = await buildSyntheticDocx({
      bodyXml: `
        <w:p>
          <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
          <w:r><w:t>1. Introdução</w:t></w:r>
        </w:p>
        <w:p>
          <w:r><w:t>   </w:t></w:r>
        </w:p>
        <w:p>
          <w:r><w:t>A tensão de escoamento foi de </w:t></w:r>
          <w:r><w:rPr><w:b/></w:rPr><w:t>480MPa</w:t></w:r>
          <w:r><w:t> na amostra.</w:t></w:r>
        </w:p>
      `,
    })

    const parsedDoc = await parseDocx(original, 'ensaio.docx')
    const issues = auditDocument(parsedDoc, DEFAULT_AUDIT_CONFIG)
    expect(issues).toHaveLength(1)

    const { blob, insertedCount, skippedCount } = await exportAnnotatedDocx(
      original,
      parsedDoc,
      issues,
    )

    expect(insertedCount).toBe(1)
    expect(skippedCount).toBe(0)

    const outZip = await JSZip.loadAsync(await blob.arrayBuffer())
    const commentsXml = await outZip.file('word/comments.xml')?.async('string')
    const documentXml = await outZip.file('word/document.xml')?.async('string')
    const contentTypesXml = await outZip.file('[Content_Types].xml')?.async('string')
    const relsXml = await outZip.file('word/_rels/document.xml.rels')?.async('string')

    expect(commentsXml).toBeDefined()
    expect(commentsXml).toContain('w:id="0"')
    expect(commentsXml).toContain('w:author="AuditMat"')
    expect(commentsXml).toContain('w:initials="AM"')
    expect(commentsXml).toContain('[Erro técnico · Unidades SI]')
    expect(commentsXml).toContain('Trecho: &quot;480MPa&quot; -&gt; Sugestão: &quot;480 MPa&quot;')
    expect(commentsXml).toContain('Norma: Inmetro / QGU · BIPM SI')

    expect(documentXml).toContain('<w:commentRangeStart w:id="0"/>')
    expect(documentXml).toContain('<w:commentRangeEnd w:id="0"/>')
    expect(documentXml).toContain('<w:commentReference w:id="0"/>')
    // Preserves bold formatting inside the targeted run without splitting <w:t>
    expect(documentXml).toContain('<w:b/>')
    expect(documentXml).toContain('480MPa')

    expect(contentTypesXml).toContain(
      'PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"',
    )
    expect(relsXml).toContain(
      'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"',
    )
  })

  it('preserves existing comments (w:id="0" and "1") and numbers new ones from 2 without duplicating OOXML entries', async () => {
    const existingCommentsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:comment w:id="0" w:author="Orientador" w:initials="OR" w:date="2026-10-01T10:00:00Z">
    <w:p><w:r><w:t>Comentário prévio 0</w:t></w:r></w:p>
  </w:comment>
  <w:comment w:id="1" w:author="Orientador" w:initials="OR" w:date="2026-10-01T10:05:00Z">
    <w:p><w:r><w:t>Comentário prévio 1</w:t></w:r></w:p>
  </w:comment>
</w:comments>`

    const original = await buildSyntheticDocx({
      bodyXml: `
        <w:p>
          <w:commentRangeStart w:id="0"/>
          <w:r><w:t>Texto revisado</w:t></w:r>
          <w:commentRangeEnd w:id="0"/>
          <w:r><w:commentReference w:id="0"/></w:r>
          <w:r><w:t> com tensão de 480MPa.</w:t></w:r>
        </w:p>
      `,
      commentsXml: existingCommentsXml,
      includeCommentsOverride: true,
      includeCommentsRel: true,
    })

    const parsedDoc = await parseDocx(original)
    const issues = auditDocument(parsedDoc, DEFAULT_AUDIT_CONFIG)
    expect(issues).toHaveLength(1)

    const { blob, insertedCount } = await exportAnnotatedDocx(
      original,
      parsedDoc,
      issues,
    )
    expect(insertedCount).toBe(1)

    const outZip = await JSZip.loadAsync(await blob.arrayBuffer())
    const commentsXml = await outZip.file('word/comments.xml')?.async('string')
    const documentXml = await outZip.file('word/document.xml')?.async('string')
    const contentTypesXml = await outZip.file('[Content_Types].xml')?.async('string')
    const relsXml = await outZip.file('word/_rels/document.xml.rels')?.async('string')

    expect(commentsXml).toContain('Comentário prévio 0')
    expect(commentsXml).toContain('Comentário prévio 1')
    expect(commentsXml).toContain('w:id="2"')
    expect(documentXml).toContain('<w:commentRangeStart w:id="2"/>')
    expect(documentXml).toContain('<w:commentReference w:id="2"/>')

    // No duplicate Override or Relationship
    expect(contentTypesXml?.match(/\/word\/comments\.xml/g)).toHaveLength(1)
    expect(relsXml?.match(/relationships\/comments/g)).toHaveLength(1)
  })

  it('produces a valid .docx that can be re-parsed by parseDocx without losing text', async () => {
    const original = await buildSyntheticDocx({
      bodyXml: `
        <w:p><w:r><w:t>Amostra tratada a 650°C com fração de 0.05.</w:t></w:r></w:p>
      `,
    })

    const parsedBefore = await parseDocx(original, 'reparse.docx')
    const issues = auditDocument(parsedBefore, DEFAULT_AUDIT_CONFIG)
    expect(issues).toHaveLength(2)

    const { blob, insertedCount } = await exportAnnotatedDocx(
      original,
      parsedBefore,
      issues,
    )
    expect(insertedCount).toBe(2)

    const parsedAfter = await parseDocx(await blob.arrayBuffer(), 'reparse_auditado.docx')
    expect(parsedAfter.blocks.map((b) => b.text)).toEqual(
      parsedBefore.blocks.map((b) => b.text),
    )
  })

  it('inserts comments accurately inside table cell paragraphs (w:tbl)', async () => {
    const original = await buildSyntheticDocx({
      bodyXml: `
        <w:p><w:r><w:t>Tabela de resultados:</w:t></w:r></w:p>
        <w:tbl>
          <w:tr>
            <w:tc><w:p><w:r><w:t>Amostra</w:t></w:r></w:p></w:tc>
            <w:tc><w:p><w:r><w:t>510MPa</w:t></w:r></w:p></w:tc>
          </w:tr>
        </w:tbl>
      `,
    })

    const parsedDoc = await parseDocx(original)
    const issues = auditDocument(parsedDoc, DEFAULT_AUDIT_CONFIG)
    expect(issues).toHaveLength(1)

    const { blob, insertedCount } = await exportAnnotatedDocx(
      original,
      parsedDoc,
      issues,
    )
    expect(insertedCount).toBe(1)

    const outZip = await JSZip.loadAsync(await blob.arrayBuffer())
    const documentXml = await outZip.file('word/document.xml')?.async('string')
    expect(documentXml).toContain(
      '<w:tc><w:p><w:commentRangeStart w:id="0"/><w:r><w:t>510MPa</w:t></w:r><w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r></w:p></w:tc>',
    )
  })

  it('counts footnote issues in skippedCount without failing export', async () => {
    const original = await buildSyntheticDocx({
      bodyXml: `<w:p><w:r><w:t>Corpo com 480MPa.</w:t></w:r></w:p>`,
      footnotesXml: `
        <w:footnote w:id="1">
          <w:p><w:r><w:t>Nota de rodapé com 25 um.</w:t></w:r></w:p>
        </w:footnote>
      `,
    })

    const parsedDoc = await parseDocx(original)
    const issues = auditDocument(parsedDoc, DEFAULT_AUDIT_CONFIG)
    expect(issues).toHaveLength(2)

    const { insertedCount, skippedCount } = await exportAnnotatedDocx(
      original,
      parsedDoc,
      issues,
    )
    expect(insertedCount).toBe(1)
    expect(skippedCount).toBe(1)
  })
})
