import type { BlockKind, DocumentBlock, ParsedDocument } from '../core/types'

const CAPTION_REGEX =
  /^(?:Figura|Fig\.|Tabela|Tab\.|Tabla|Quadro|Cuadro|Gráfico|Grafico|Equação|Equaçao|Eq\.|Ecuación|Ecuacion|Esquema|Scheme|Algoritmo|Algorithm|Apêndice|Apéndice|Appendix|Anexo|Annex|Figure|Table|Chart|Equation)\s+\(?(?:\d+|[A-Z])\)?\s*[-–—:.]/i

const MARKDOWN_HEADING_REGEX = /^(#{1,6})\s+(.+)$/
const NUMBERED_HEADING_REGEX = /^\d+(?:\.\d+)*\.?\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/

function inferBlockKind(text: string): { kind: BlockKind; headingLevel?: number } {
  const trimmed = text.trim()

  const mdMatch = MARKDOWN_HEADING_REGEX.exec(trimmed)
  if (mdMatch) {
    return { kind: 'heading', headingLevel: mdMatch[1].length }
  }

  if (CAPTION_REGEX.test(trimmed)) {
    return { kind: 'caption' }
  }

  if (
    trimmed.length <= 100 &&
    !trimmed.includes('\n') &&
    !/[.;!?]$/.test(trimmed) &&
    NUMBERED_HEADING_REGEX.test(trimmed)
  ) {
    return { kind: 'heading', headingLevel: 1 }
  }

  return { kind: 'body' }
}

/**
 * Parses raw plain-text input into structured DocumentBlocks separated by blank lines.
 */
export function parsePlainText(
  text: string,
  sourceName = 'document.txt',
): ParsedDocument {
  const normalized = text.replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')

  const blocks: DocumentBlock[] = []
  let currentLines: string[] = []
  let blockStartLine = 1

  const flushBlock = (endLine: number) => {
    if (currentLines.length === 0) return
    const blockText = currentLines.join('\n').trim()
    if (blockText.length > 0) {
      const { kind, headingLevel } = inferBlockKind(blockText)
      const index = blocks.length
      blocks.push({
        id: `block-${index + 1}`,
        kind,
        text: blockText,
        index,
        meta: {
          lineStart: blockStartLine,
          lineEnd: endLine,
          ...(headingLevel !== undefined ? { headingLevel } : {}),
        },
      })
    }
    currentLines = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const lineNumber = i + 1

    if (line.trim() === '') {
      flushBlock(lineNumber - 1)
      blockStartLine = lineNumber + 1
    } else {
      if (currentLines.length === 0) {
        blockStartLine = lineNumber
      }
      currentLines.push(line)
    }
  }

  flushBlock(lines.length)

  return {
    sourceName,
    format: 'plain-text',
    blocks,
    rawText: text,
  }
}
