import { XMLParser } from 'fast-xml-parser'
import JSZip from 'jszip'
import type {
  BlockKind,
  BlockRun,
  DocumentBlock,
  DocumentBlockMeta,
  ParsedDocument,
} from '../core/types'

interface XmlNode {
  ':@'?: Record<string, string>
  '#text'?: string
  [tag: string]: unknown
}

const CAPTION_HEURISTIC_REGEX =
  /^(?:Figura|Fig\.|Tabela|Tab\.|Tabla|Quadro|Cuadro|Gráfico|Grafico|Equação|Equaçao|Eq\.|Ecuación|Ecuacion|Esquema|Scheme|Algoritmo|Algorithm|Apêndice|Apéndice|Appendix|Anexo|Annex|Figure|Table|Chart|Equation)\s+\(?(?:\d+|[A-Z])\)?\s*[-–—:.]/i

const HEADING_STYLE_REGEX = /^(?:heading|t[ií]?tulo|title|subtitle)\s*(\d*)$/i
const CAPTION_STYLE_REGEX = /^(?:caption|legenda)\b/i

const xmlParser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
})

function getTagName(node: XmlNode): string | undefined {
  for (const key of Object.keys(node)) {
    if (key !== ':@' && key !== '#text') {
      return key
    }
  }
  return undefined
}

function getChildren(node: XmlNode, tagName: string): XmlNode[] {
  const val = node[tagName]
  return Array.isArray(val) ? (val as XmlNode[]) : []
}

function getAttr(node: XmlNode, attrName: string): string | undefined {
  return node[':@']?.[attrName]
}

function findChild(children: readonly XmlNode[], tagName: string): XmlNode | undefined {
  for (const child of children) {
    if (tagName in child) {
      return child
    }
  }
  return undefined
}

function collectMathText(nodes: readonly XmlNode[], insideTextTag = false): string {
  let out = ''
  for (const node of nodes) {
    if (typeof node['#text'] === 'string') {
      if (insideTextTag) {
        out += node['#text']
      }
      continue
    }
    const tag = getTagName(node)
    if (!tag) continue
    // Skip math property/formatting containers that don't hold visible text
    if (tag === 'm:rPr' || tag === 'w:rPr' || tag === 'm:ctrlPr') continue
    const isTextTag = insideTextTag || tag === 'm:t' || tag === 'w:t'
    out += collectMathText(getChildren(node, tag), isTextTag)
  }
  return out
}

function getRunScript(rNode: XmlNode): 'sub' | 'sup' | undefined {
  const rChildren = getChildren(rNode, 'w:r')
  const rPr = findChild(rChildren, 'w:rPr')
  if (!rPr) return undefined
  const vertAlign = findChild(getChildren(rPr, 'w:rPr'), 'w:vertAlign')
  if (!vertAlign) return undefined
  const val = getAttr(vertAlign, '@_w:val')
  if (val === 'subscript') return 'sub'
  if (val === 'superscript') return 'sup'
  return undefined
}

function getParagraphStyle(pNode: XmlNode): string | undefined {
  const pChildren = getChildren(pNode, 'w:p')
  const pPr = findChild(pChildren, 'w:pPr')
  if (!pPr) return undefined
  const pStyle = findChild(getChildren(pPr, 'w:pPr'), 'w:pStyle')
  if (!pStyle) return undefined
  return getAttr(pStyle, '@_w:val')
}

function classifyParagraphKind(
  text: string,
  styleName: string | undefined,
  defaultKind: BlockKind,
): { kind: BlockKind; headingLevel?: number } {
  if (defaultKind === 'table-cell' || defaultKind === 'footnote') {
    return { kind: defaultKind }
  }

  if (styleName) {
    const headingMatch = HEADING_STYLE_REGEX.exec(styleName.trim())
    if (headingMatch) {
      const level = headingMatch[1] ? Number(headingMatch[1]) : 1
      return { kind: 'heading', headingLevel: level }
    }
    if (CAPTION_STYLE_REGEX.test(styleName.trim())) {
      return { kind: 'caption' }
    }
  }

  if (CAPTION_HEURISTIC_REGEX.test(text)) {
    return { kind: 'caption' }
  }

  return { kind: defaultKind }
}

function extractParagraph(
  pNode: XmlNode,
  defaultKind: BlockKind,
  blockIndex: number,
  extraMeta?: DocumentBlockMeta,
  docxParagraphIndex?: number,
): DocumentBlock | null {
  const pChildren = getChildren(pNode, 'w:p')
  const styleName = getParagraphStyle(pNode)

  let rawText = ''
  const rawRuns: BlockRun[] = []

  const appendRunText = (chunk: string, script?: 'sub' | 'sup') => {
    if (chunk.length === 0) return
    const start = rawText.length
    rawText += chunk
    const end = rawText.length

    if (script) {
      const prev = rawRuns[rawRuns.length - 1]
      if (prev && prev.script === script && prev.end === start && !prev.isEquation) {
        prev.end = end
      } else {
        rawRuns.push({ start, end, script })
      }
    }
  }

  const walkRunChildren = (nodes: readonly XmlNode[], script?: 'sub' | 'sup') => {
    for (const child of nodes) {
      const tag = getTagName(child)
      if (!tag) continue

      if (tag === 'w:t') {
        const tNodes = getChildren(child, 'w:t')
        for (const tn of tNodes) {
          if (typeof tn['#text'] === 'string') {
            appendRunText(tn['#text'], script)
          }
        }
      } else if (tag === 'w:tab') {
        appendRunText('\t', script)
      } else if (tag === 'w:br' || tag === 'w:cr') {
        appendRunText('\n', script)
      } else if (tag === 'w:noBreakHyphen') {
        appendRunText('-', script)
      } else if (
        tag === 'w:instrText' ||
        tag === 'w:delText' ||
        tag === 'w:footnoteReference' ||
        tag === 'w:rPr'
      ) {
        continue
      }
    }
  }

  const walkParagraphChildren = (nodes: readonly XmlNode[]) => {
    for (const child of nodes) {
      const tag = getTagName(child)
      if (!tag) continue

      if (tag === 'w:r') {
        const script = getRunScript(child)
        walkRunChildren(getChildren(child, 'w:r'), script)
      } else if (tag === 'm:oMath' || tag === 'm:oMathPara') {
        const start = rawText.length
        const mathText = collectMathText(getChildren(child, tag))
        rawText += mathText
        const end = rawText.length
        if (end > start) {
          rawRuns.push({ start, end, isEquation: true })
        }
      } else if (
        tag === 'w:hyperlink' ||
        tag === 'w:ins' ||
        tag === 'w:smartTag' ||
        tag === 'w:fldSimple'
      ) {
        walkParagraphChildren(getChildren(child, tag))
      } else if (tag === 'w:sdt') {
        const sdtContent = findChild(getChildren(child, 'w:sdt'), 'w:sdtContent')
        if (sdtContent) {
          walkParagraphChildren(getChildren(sdtContent, 'w:sdtContent'))
        }
      } else if (tag === 'w:del' || tag === 'w:pPr') {
        continue
      }
    }
  }

  walkParagraphChildren(pChildren)

  const trimmed = rawText.trim()
  if (trimmed.length === 0) {
    return null
  }

  const leadingTrim = rawText.length - rawText.trimStart().length
  const normalizedRuns: BlockRun[] = []
  for (const run of rawRuns) {
    const start = Math.max(0, run.start - leadingTrim)
    const end = Math.min(trimmed.length, run.end - leadingTrim)
    if (end > start) {
      normalizedRuns.push({
        start,
        end,
        ...(run.script ? { script: run.script } : {}),
        ...(run.isEquation ? { isEquation: true } : {}),
      })
    }
  }

  const { kind, headingLevel } = classifyParagraphKind(trimmed, styleName, defaultKind)
  const meta: DocumentBlockMeta | undefined =
    extraMeta || headingLevel !== undefined
      ? {
          ...extraMeta,
          ...(headingLevel !== undefined ? { headingLevel } : {}),
        }
      : undefined

  return {
    id: `block-${blockIndex + 1}`,
    kind,
    text: trimmed,
    index: blockIndex,
    ...(docxParagraphIndex !== undefined ? { docxParagraphIndex } : {}),
    ...(normalizedRuns.length > 0 ? { runs: normalizedRuns } : {}),
    ...(meta ? { meta } : {}),
  }
}

function collectBlocksFromContainer(
  nodes: readonly XmlNode[],
  blocks: DocumentBlock[],
  tableCounter: { value: number },
  paragraphCounter: { value: number },
): void {
  for (const node of nodes) {
    const tag = getTagName(node)
    if (!tag) continue

    if (tag === 'w:p') {
      const docxParagraphIndex = paragraphCounter.value++
      const block = extractParagraph(node, 'body', blocks.length, undefined, docxParagraphIndex)
      if (block) blocks.push(block)
    } else if (tag === 'w:tbl') {
      const tableIndex = tableCounter.value++
      const rows = getChildren(node, 'w:tbl').filter((n) => 'w:tr' in n)
      for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
        const cells = getChildren(rows[rowIndex], 'w:tr').filter((n) => 'w:tc' in n)
        for (let colIndex = 0; colIndex < cells.length; colIndex++) {
          collectTableCellBlocks(
            getChildren(cells[colIndex], 'w:tc'),
            blocks,
            tableCounter,
            paragraphCounter,
            { tableIndex, rowIndex, colIndex },
          )
        }
      }
    } else if (tag === 'w:sdt') {
      const sdtContent = findChild(getChildren(node, 'w:sdt'), 'w:sdtContent')
      if (sdtContent) {
        collectBlocksFromContainer(
          getChildren(sdtContent, 'w:sdtContent'),
          blocks,
          tableCounter,
          paragraphCounter,
        )
      }
    }
  }
}

function collectTableCellBlocks(
  cellChildren: readonly XmlNode[],
  blocks: DocumentBlock[],
  tableCounter: { value: number },
  paragraphCounter: { value: number },
  cellMeta: DocumentBlockMeta,
): void {
  for (const node of cellChildren) {
    const tag = getTagName(node)
    if (!tag) continue

    if (tag === 'w:p') {
      const docxParagraphIndex = paragraphCounter.value++
      const block = extractParagraph(node, 'table-cell', blocks.length, cellMeta, docxParagraphIndex)
      if (block) blocks.push(block)
    } else if (tag === 'w:tbl') {
      collectBlocksFromContainer([node], blocks, tableCounter, paragraphCounter)
    } else if (tag === 'w:sdt') {
      const sdtContent = findChild(getChildren(node, 'w:sdt'), 'w:sdtContent')
      if (sdtContent) {
        collectTableCellBlocks(
          getChildren(sdtContent, 'w:sdtContent'),
          blocks,
          tableCounter,
          paragraphCounter,
          cellMeta,
        )
      }
    }
  }
}

function extractFootnotes(xmlContent: string, blocks: DocumentBlock[]): void {
  const parsed = xmlParser.parse(xmlContent) as XmlNode[]
  const footnotesRoot = findChild(parsed, 'w:footnotes')
  if (!footnotesRoot) return

  const footnoteNodes = getChildren(footnotesRoot, 'w:footnotes').filter(
    (n) => 'w:footnote' in n,
  )

  for (const fnNode of footnoteNodes) {
    const fnType = getAttr(fnNode, '@_w:type')
    if (
      fnType === 'separator' ||
      fnType === 'continuationSeparator' ||
      fnType === 'continuationNotice'
    ) {
      continue
    }

    const fnChildren = getChildren(fnNode, 'w:footnote')
    for (const child of fnChildren) {
      if ('w:p' in child) {
        const block = extractParagraph(child, 'footnote', blocks.length)
        if (block) blocks.push(block)
      }
    }
  }
}

/**
 * Parses a .docx (OOXML) buffer directly in-memory using JSZip and fast-xml-parser,
 * extracting headings, body paragraphs, captions, table cells, footnotes,
 * subscript/superscript runs, and native Word equations (OMML).
 */
export async function parseDocx(
  input: ArrayBuffer | Uint8Array,
  fileName = 'document.docx',
): Promise<ParsedDocument> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(input)
  } catch {
    throw new Error('Arquivo .docx inválido ou corrompido.')
  }

  const documentFile = zip.file('word/document.xml')
  if (!documentFile) {
    throw new Error(
      'Arquivo .docx inválido ou corrompido: word/document.xml não encontrado.',
    )
  }

  const documentXml = await documentFile.async('string')
  const parsedDoc = xmlParser.parse(documentXml) as XmlNode[]
  const wDocument = findChild(parsedDoc, 'w:document')
  if (!wDocument) {
    throw new Error(
      'Arquivo .docx inválido ou corrompido: estrutura <w:document> ausente.',
    )
  }

  const wBody = findChild(getChildren(wDocument, 'w:document'), 'w:body')
  if (!wBody) {
    throw new Error(
      'Arquivo .docx inválido ou corrompido: estrutura <w:body> ausente.',
    )
  }

  const blocks: DocumentBlock[] = []
  const tableCounter = { value: 0 }
  const paragraphCounter = { value: 0 }

  collectBlocksFromContainer(
    getChildren(wBody, 'w:body'),
    blocks,
    tableCounter,
    paragraphCounter,
  )

  const footnotesFile = zip.file('word/footnotes.xml')
  if (footnotesFile) {
    const footnotesXml = await footnotesFile.async('string')
    extractFootnotes(footnotesXml, blocks)
  }

  return {
    sourceName: fileName,
    format: 'docx',
    blocks,
  }
}
