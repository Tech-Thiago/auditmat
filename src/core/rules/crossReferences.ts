import type {
  AuditLanguage,
  AuditPresetId,
  AuditRule,
  BlockMaskInfo,
  DocumentRuleContext,
  LintIssue,
} from '../types'

type RefElementType =
  | 'figure'
  | 'table'
  | 'equation'
  | 'frame'
  | 'chart'
  | 'scheme'
  | 'algorithm'
  | 'appendix'
  | 'annex'

interface SpanRange {
  start: number
  end: number
}

interface RefOccurrence {
  type: RefElementType
  id: string
  orderValue: number
  blockId: string
  blockText: string
  start: number
  end: number
  matchedText: string
}

const CAPTION_LABEL_ALTERNATION =
  'Figura|Fig\\.|Figure|Tabela|Tab\\.|Table|Tabla|Equação|Equaçao|Eq\\.|Equation|Ecuación|Ecuacion|Quadro|Cuadro|Gráfico|Grafico|Chart|Esquema|Scheme|Algoritmo|Algorithm|Apêndice|Apéndice|Appendix|Anexo|Annex'

const CAPTION_HEADER_STRICT_REGEX = new RegExp(
  `^(${CAPTION_LABEL_ALTERNATION})\\s*\\(?(\\d+|[A-Z])\\)?\\s*[-–—:.]`,
  'i',
)

const CAPTION_BLOCK_START_REGEX = new RegExp(
  `^(${CAPTION_LABEL_ALTERNATION})\\s*\\(?(\\d+|[A-Z])\\)?(?:\\s*[-–—:.]|\\s|$)`,
  'i',
)

const INLINE_EQUATION_END_REGEX = /\((\d+)\)\s*$/

const CITATION_LABEL_ALTERNATION =
  'Figuras?|Figs?\\.|Figures?|Tabelas?|Tabs?\\.|Tables?|Tablas?|Equaç(?:ões|ão|ao)|Ecuaci(?:ones|ón|on)|Eqs?\\.|Equations?|Quadros?|Cuadros?|Gráficos?|Graficos?|Charts?|Esquemas?|Schemes?|Algoritmos?|Algorithms?|Apêndices?|Apéndices?|Appendic(?:es|e)|Appendix|Anexos?|Annex(?:es)?'

const CITATION_REGEX = new RegExp(
  `(?<![\\p{L}0-9_])(${CITATION_LABEL_ALTERNATION})\\s+(\\(?\\d+\\)?(?:\\s*(?:,|\\be\\b|\\band\\b|\\by\\b|\\ba\\b|\\bto\\b|[-–—])\\s*\\(?\\d+\\)?)*|\\(?[A-Z]\\)?(?:\\s*(?:,|\\be\\b|\\band\\b|\\by\\b|\\ba\\b|\\bto\\b|[-–—])\\s*\\(?[A-Z]\\)?)*)(?![\\p{L}0-9_])`,
  'gu',
)

const UNIT_AFTER_NUMBER_REGEX =
  /^\s*(?:°C|°|%|K|TPa|GPa|MPa|kPa|Pa|km|cm|mm|μm|µm|nm|m|kg|mg|g|ms|ns|min|s|h|kV|mV|V|mA|A|MW|kW|W|kJ|J|kN|N|GHz|MHz|kHz|Hz|mL|L|mol|bar|atm|rpm|eV|keV|MeV)(?![\p{L}0-9_])/u

function buildExcerpt(text: string, start: number, end: number): string {
  const left = Math.max(0, start - 24)
  const right = Math.min(text.length, end + 24)
  const prefix = left > 0 ? '...' : ''
  const suffix = right < text.length ? '...' : ''
  return `${prefix}${text.slice(left, right)}${suffix}`
}

function classifyLabel(label: string): RefElementType {
  const lower = label.toLowerCase()
  if (lower.startsWith('fig')) return 'figure'
  if (lower.startsWith('tab')) return 'table'
  if (lower.startsWith('eq') || lower.startsWith('ecu')) return 'equation'
  if (lower.startsWith('quadro') || lower.startsWith('cuadro')) return 'frame'
  if (lower.startsWith('gráf') || lower.startsWith('graf') || lower.startsWith('chart')) return 'chart'
  if (lower.startsWith('esquema') || lower.startsWith('scheme')) return 'scheme'
  if (lower.startsWith('algorit')) return 'algorithm'
  if (lower.startsWith('apênd') || lower.startsWith('apénd') || lower.startsWith('append')) return 'appendix'
  return 'annex'
}

function isPluralLabel(label: string): boolean {
  const lower = label.toLowerCase()
  return (
    lower.startsWith('figuras') ||
    lower.startsWith('figs') ||
    lower.startsWith('figures') ||
    lower.startsWith('tabelas') ||
    lower.startsWith('tabs') ||
    lower.startsWith('tables') ||
    lower.startsWith('tablas') ||
    lower.startsWith('equações') ||
    lower.startsWith('ecuaciones') ||
    lower.startsWith('eqs') ||
    lower.startsWith('equations') ||
    lower.startsWith('quadros') ||
    lower.startsWith('cuadros') ||
    lower.startsWith('gráficos') ||
    lower.startsWith('graficos') ||
    lower.startsWith('charts') ||
    lower.startsWith('esquemas') ||
    lower.startsWith('schemes') ||
    lower.startsWith('algoritmos') ||
    lower.startsWith('algorithms') ||
    lower.startsWith('apêndices') ||
    lower.startsWith('apéndices') ||
    lower.startsWith('appendices') ||
    lower.startsWith('anexos') ||
    lower.startsWith('annexes')
  )
}

function getElementName(type: RefElementType, lang: AuditLanguage): string {
  const names: Record<RefElementType, Record<AuditLanguage, string>> = {
    figure: { 'pt-BR': 'Figura', 'en-US': 'Figure', 'es-ES': 'Figura' },
    table: { 'pt-BR': 'Tabela', 'en-US': 'Table', 'es-ES': 'Tabla' },
    equation: { 'pt-BR': 'Equação', 'en-US': 'Equation', 'es-ES': 'Ecuación' },
    frame: { 'pt-BR': 'Quadro', 'en-US': 'Frame', 'es-ES': 'Cuadro' },
    chart: { 'pt-BR': 'Gráfico', 'en-US': 'Chart', 'es-ES': 'Gráfico' },
    scheme: { 'pt-BR': 'Esquema', 'en-US': 'Scheme', 'es-ES': 'Esquema' },
    algorithm: { 'pt-BR': 'Algoritmo', 'en-US': 'Algorithm', 'es-ES': 'Algoritmo' },
    appendix: { 'pt-BR': 'Apêndice', 'en-US': 'Appendix', 'es-ES': 'Apéndice' },
    annex: { 'pt-BR': 'Anexo', 'en-US': 'Annex', 'es-ES': 'Anexo' },
  }
  return names[type][lang]
}

function toOrderValue(id: string): number {
  if (/^\d+$/.test(id)) return Number(id)
  return id.charCodeAt(0)
}

function parseIdList(expr: string, type: RefElementType): string[] {
  const ids: string[] = []
  const cleaned = expr.replace(/[()]/g, '').trim()

  const segments = cleaned.split(/\s*(?:,|\be\b|\band\b|\by\b)\s*/i)
  for (const seg of segments) {
    const trimmed = seg.trim()
    if (!trimmed) continue

    const numRange = /^(\d+)\s*(?:[-–—]|\ba\b|\bto\b)\s*(\d+)$/i.exec(trimmed)
    if (numRange) {
      const startNum = Number(numRange[1])
      const endNum = Number(numRange[2])
      if (endNum > startNum && endNum - startNum <= 20) {
        for (let n = startNum; n <= endNum; n++) {
          ids.push(String(n))
        }
      } else {
        ids.push(String(startNum), String(endNum))
      }
      continue
    }

    const alphaRange = /^([A-Z])\s*(?:[-–—]|\ba\b|\bto\b)\s*([A-Z])$/i.exec(trimmed)
    if (alphaRange && (type === 'appendix' || type === 'annex')) {
      const startCode = alphaRange[1].toUpperCase().charCodeAt(0)
      const endCode = alphaRange[2].toUpperCase().charCodeAt(0)
      if (endCode > startCode && endCode - startCode <= 26) {
        for (let c = startCode; c <= endCode; c++) {
          ids.push(String.fromCharCode(c))
        }
      } else {
        ids.push(alphaRange[1].toUpperCase(), alphaRange[2].toUpperCase())
      }
      continue
    }

    if (/^\d+$/.test(trimmed)) {
      ids.push(trimmed)
    } else if (/^[A-Z]$/.test(trimmed) && (type === 'appendix' || type === 'annex')) {
      ids.push(trimmed)
    }
  }

  return ids
}

function overlapsRange(ranges: readonly SpanRange[], start: number, end: number): boolean {
  return ranges.some((r) => start < r.end && end > r.start)
}

function getLineOffsets(text: string): Array<{ line: string; start: number; end: number }> {
  const result: Array<{ line: string; start: number; end: number }> = []
  let pos = 0
  const lines = text.split('\n')
  for (const line of lines) {
    const start = pos
    const end = pos + line.length
    result.push({ line, start, end })
    pos = end + 1
  }
  return result
}

function getCrossRefStandardRef(preset: AuditPresetId): string {
  switch (preset) {
    case 'abnt':
      return 'ABNT NBR 14724'
    case 'ieee':
      return 'IEEE / ASME Style'
    case 'nature-elsevier':
      return 'Elsevier / Springer Guide'
    case 'iso-es':
      return 'ISO / UNE'
    case 'custom':
    default:
      return 'Padrão Editorial Acadêmico'
  }
}

export const crossReferencesRule: AuditRule = {
  id: 'cross-references',
  name: 'Cross-Reference & Caption Integrity',
  description:
    'Validates that all cited figures, tables, equations, charts, schemes, algorithms, appendices, and annexes have captions, detects orphans, and flags numbering gaps.',
  category: 'cross-ref',
  runDocument(ctx: DocumentRuleContext): LintIssue[] {
    const { config, blocks } = ctx
    const lang = config.language
    const standardRef = getCrossRefStandardRef(config.preset)

    const definitions = new Map<string, RefOccurrence>()
    const definitionLinesByBlock = new Map<string, SpanRange[]>()
    const inlineEquationCandidates: RefOccurrence[] = []
    const citations: RefOccurrence[] = []
    const citedKeys = new Set<string>()

    const makeKey = (type: RefElementType, id: string) => `${type}:${id}`

    // Pass 1: Collect caption/heading definitions & inline equation candidates
    for (const info of blocks) {
      const { block } = info
      const lineOffsets = getLineOffsets(block.text)
      const defRanges: SpanRange[] = []

      for (let idx = 0; idx < lineOffsets.length; idx++) {
        const { line, start: lineStart } = lineOffsets[idx]
        const trimmed = line.trimStart()
        const trimOffset = line.length - trimmed.length
        const cleanHeading =
          block.kind === 'heading' ? trimmed.replace(/^#{1,6}\s+/, '') : trimmed
        const headingStripOffset = trimmed.length - cleanHeading.length

        const regex =
          (block.kind === 'caption' || block.kind === 'heading') && idx === 0
            ? CAPTION_BLOCK_START_REGEX
            : CAPTION_HEADER_STRICT_REGEX

        const capMatch = regex.exec(cleanHeading)
        if (capMatch) {
          const type = classifyLabel(capMatch[1])
          const rawId = capMatch[2]
          // Single-letter IDs are only valid for appendix/annex and must be uppercase
          if (/^[a-zA-Z]$/.test(rawId) && (type !== 'appendix' && type !== 'annex' || rawId !== rawId.toUpperCase())) {
            continue
          }

          const matchStart = lineStart + trimOffset + headingStripOffset
          const matchEnd = matchStart + capMatch[0].length
          const key = makeKey(type, rawId)

          if (!definitions.has(key)) {
            definitions.set(key, {
              type,
              id: rawId,
              orderValue: toOrderValue(rawId),
              blockId: block.id,
              blockText: block.text,
              start: matchStart,
              end: matchEnd,
              matchedText: capMatch[0].trimEnd(),
            })
          }
          defRanges.push({ start: lineStart, end: lineStart + line.length })
          continue
        }

        if (block.kind !== 'caption') {
          const eqEndMatch = INLINE_EQUATION_END_REGEX.exec(line)
          if (eqEndMatch) {
            const id = eqEndMatch[1]
            const matchStart = lineStart + eqEndMatch.index
            const matchEnd = matchStart + eqEndMatch[0].trimEnd().length
            if (!info.isMasked(matchStart, matchEnd)) {
              inlineEquationCandidates.push({
                type: 'equation',
                id,
                orderValue: Number(id),
                blockId: block.id,
                blockText: block.text,
                start: matchStart,
                end: matchEnd,
                matchedText: `(${id})`,
              })
            }
          }
        }
      }

      if (defRanges.length > 0) {
        definitionLinesByBlock.set(block.id, defRanges)
      }
    }

    // Pass 2: Collect citations in non-caption blocks
    for (const info of blocks) {
      const { block, isMasked } = info
      if (block.kind === 'caption') continue

      const defRanges = definitionLinesByBlock.get(block.id) ?? []
      CITATION_REGEX.lastIndex = 0

      let match: RegExpExecArray | null
      while ((match = CITATION_REGEX.exec(block.text)) !== null) {
        let fullMatch = match[0]
        const label = match[1]
        let idExpr = match[2]
        const start = match.index
        let end = start + fullMatch.length

        if (isMasked(start, end) || overlapsRange(defRanges, start, end)) {
          continue
        }

        const type = classifyLabel(label)

        // Guard against false range expansion like "na Figura 1 a 200 °C"
        if (!isPluralLabel(label)) {
          const trailingRangeMatch = /\s+(?:a|to)\s+\d+$/i.exec(idExpr)
          if (trailingRangeMatch) {
            const afterText = block.text.slice(end)
            if (UNIT_AFTER_NUMBER_REGEX.test(afterText)) {
              idExpr = idExpr.slice(0, trailingRangeMatch.index)
              fullMatch = `${label} ${idExpr}`
              end = start + fullMatch.length
            }
          }
        }

        const ids = parseIdList(idExpr, type)
        for (const id of ids) {
          const key = makeKey(type, id)
          citedKeys.add(key)
          citations.push({
            type,
            id,
            orderValue: toOrderValue(id),
            blockId: block.id,
            blockText: block.text,
            start,
            end,
            matchedText: fullMatch,
          })
        }
      }
    }

    // Promote inline "(N)" equation definitions when cited as an equation
    for (const candidate of inlineEquationCandidates) {
      const key = makeKey('equation', candidate.id)
      if (citedKeys.has(key) && !definitions.has(key)) {
        definitions.set(key, candidate)
      }
    }

    const issues: LintIssue[] = []
    const emittedMissing = new Set<string>()

    // 1. Missing captions
    for (const cit of citations) {
      const key = makeKey(cit.type, cit.id)
      if (!definitions.has(key)) {
        const dedupKey = `${cit.blockId}:${cit.start}:${key}`
        if (emittedMissing.has(dedupKey)) continue
        emittedMissing.add(dedupKey)

        const elemName = getElementName(cit.type, lang)
        const message =
          lang === 'en-US'
            ? `${elemName} ${cit.id} is cited in the text, but has no corresponding caption/definition.`
            : lang === 'es-ES'
              ? `${elemName} ${cit.id} se cita en el texto, pero no tiene leyenda/definición correspondiente.`
              : `${elemName} ${cit.id} é citada no texto, mas não possui legenda/definição correspondente.`

        issues.push({
          id: `${cit.blockId}:cross-ref-missing:${key}:${cit.start}`,
          ruleId: 'cross-references',
          code: 'cross-ref-missing-caption',
          category: 'cross-ref',
          severity: 'error',
          blockId: cit.blockId,
          start: cit.start,
          end: cit.end,
          matchedText: cit.matchedText,
          message,
          contextExcerpt: buildExcerpt(cit.blockText, cit.start, cit.end),
          standardRef,
        })
      }
    }

    // 2. Orphan captions
    for (const [key, def] of definitions.entries()) {
      if (!citedKeys.has(key)) {
        const elemName = getElementName(def.type, lang)
        const message =
          lang === 'en-US'
            ? `Orphan caption: ${elemName} ${def.id} is defined, but is never cited in the body text.`
            : lang === 'es-ES'
              ? `Leyenda huérfana: ${elemName} ${def.id} está definida, pero nunca se cita en el cuerpo del texto.`
              : `Legenda órfã: ${elemName} ${def.id} foi definida, mas nunca é citada no corpo do texto.`

        issues.push({
          id: `${def.blockId}:cross-ref-orphan:${key}:${def.start}`,
          ruleId: 'cross-references',
          code: 'cross-ref-orphan-caption',
          category: 'cross-ref',
          severity: 'warning',
          blockId: def.blockId,
          start: def.start,
          end: def.end,
          matchedText: def.matchedText,
          message,
          contextExcerpt: buildExcerpt(def.blockText, def.start, def.end),
          standardRef,
        })
      }
    }

    // 3. Numbering/lettering gaps
    const byType = new Map<RefElementType, RefOccurrence[]>()
    for (const def of definitions.values()) {
      const list = byType.get(def.type) ?? []
      list.push(def)
      byType.set(def.type, list)
    }

    for (const [type, list] of byType.entries()) {
      const numericSorted = list
        .filter((d) => /^\d+$/.test(d.id))
        .sort((a, b) => a.orderValue - b.orderValue)

      for (let i = 0; i < numericSorted.length - 1; i++) {
        const curr = numericSorted[i]
        const next = numericSorted[i + 1]
        if (next.orderValue > curr.orderValue + 1) {
          const missingIds: string[] = []
          for (let n = curr.orderValue + 1; n < next.orderValue; n++) {
            missingIds.push(String(n))
          }
          const elemName = getElementName(type, lang)
          const missingList = missingIds.join(', ')
          const message =
            lang === 'en-US'
              ? `Numbering gap for ${elemName}: ${elemName} ${missingList} missing before ${elemName} ${next.id}.`
              : lang === 'es-ES'
                ? `Salto en la numeración de ${elemName}: falta ${elemName} ${missingList} antes de ${elemName} ${next.id}.`
                : `Pulo na numeração de ${elemName}: ${elemName} ${missingList} ausente antes de ${elemName} ${next.id}.`

          issues.push({
            id: `${next.blockId}:cross-ref-gap:${type}:${next.id}`,
            ruleId: 'cross-references',
            code: 'cross-ref-numbering-gap',
            category: 'cross-ref',
            severity: 'warning',
            blockId: next.blockId,
            start: next.start,
            end: next.end,
            matchedText: next.matchedText,
            message,
            contextExcerpt: buildExcerpt(next.blockText, next.start, next.end),
            standardRef,
          })
        }
      }

      const alphaSorted = list
        .filter((d) => /^[A-Z]$/.test(d.id))
        .sort((a, b) => a.orderValue - b.orderValue)

      for (let i = 0; i < alphaSorted.length - 1; i++) {
        const curr = alphaSorted[i]
        const next = alphaSorted[i + 1]
        if (next.orderValue > curr.orderValue + 1) {
          const missingIds: string[] = []
          for (let c = curr.orderValue + 1; c < next.orderValue; c++) {
            missingIds.push(String.fromCharCode(c))
          }
          const elemName = getElementName(type, lang)
          const missingList = missingIds.join(', ')
          const message =
            lang === 'en-US'
              ? `Sequence gap for ${elemName}: ${elemName} ${missingList} missing before ${elemName} ${next.id}.`
              : lang === 'es-ES'
                ? `Salto en la secuencia de ${elemName}: falta ${elemName} ${missingList} antes de ${elemName} ${next.id}.`
                : `Pulo na sequência de ${elemName}: ${elemName} ${missingList} ausente antes de ${elemName} ${next.id}.`

          issues.push({
            id: `${next.blockId}:cross-ref-gap:${type}:${next.id}`,
            ruleId: 'cross-references',
            code: 'cross-ref-numbering-gap',
            category: 'cross-ref',
            severity: 'warning',
            blockId: next.blockId,
            start: next.start,
            end: next.end,
            matchedText: next.matchedText,
            message,
            contextExcerpt: buildExcerpt(next.blockText, next.start, next.end),
            standardRef,
          })
        }
      }
    }

    return issues
  },
}

export type { BlockMaskInfo }
