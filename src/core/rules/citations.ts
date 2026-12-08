import type {
  AuditLanguage,
  AuditPresetId,
  AuditRule,
  DocumentBlock,
  DocumentRuleContext,
  LintIssue,
} from '../types'

interface SpanRange {
  start: number
  end: number
}

interface ParsedRefEntry {
  index: number
  blockId: string
  blockText: string
  start: number
  end: number
  matchedText: string
  numericId?: number
  surnameVariants: string[]
  year?: string
  baseYear?: string
  cited: boolean
}

interface AuthorDateCitation {
  blockId: string
  blockText: string
  start: number
  end: number
  matchedText: string
  canonicalKey: string
  surnameVariants: string[]
  year: string
  displayLabel: string
}

const NOBILIARY_PARTICLES = new Set([
  'de',
  'da',
  'do',
  'dos',
  'das',
  'del',
  'della',
  'di',
  'du',
  'van',
  'von',
  'la',
  'le',
])

const MULTI_WORD_PARTICLES = ['van der ', 'van den ']

const GENERATIONAL_SUFFIXES = new Set([
  'junior',
  'jr',
  'filho',
  'neto',
  'sobrinho',
  'segundo',
  'terceiro',
])

const NON_SURNAME_WORDS = new Set([
  'figura',
  'fig',
  'figuras',
  'figs',
  'figure',
  'figures',
  'tabela',
  'tab',
  'tabelas',
  'tabs',
  'table',
  'tables',
  'tabla',
  'tablas',
  'quadro',
  'quadros',
  'cuadro',
  'cuadros',
  'grafico',
  'graficos',
  'chart',
  'charts',
  'equacao',
  'equacoes',
  'eq',
  'eqs',
  'equation',
  'equations',
  'ecuacion',
  'ecuaciones',
  'esquema',
  'scheme',
  'algoritmo',
  'algorithm',
  'secao',
  'secoes',
  'section',
  'sections',
  'seccion',
  'capitulo',
  'capitulos',
  'chapter',
  'chapters',
  'cap',
  'apendice',
  'appendix',
  'anexo',
  'annex',
  'ver',
  'veja',
  'see',
  'cf',
  'apud',
  'ex',
  'p',
  'pp',
  'v',
  'vol',
  'n',
  'no',
  'num',
  'ed',
  'et',
  'al',
  'janeiro',
  'fevereiro',
  'marco',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
  'feb',
  'apr',
  'aug',
  'sep',
  'oct',
  'dec',
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
  'ene',
  'abnt',
  'nbr',
  'iso',
  'astm',
  'din',
  'iec',
  'ieee',
  'ansi',
  'asme',
  'en',
  'jis',
  'une',
  'sae',
  'aisi',
])

const NARRATIVE_LEADING_STOPWORDS = new Set([
  'segundo',
  'conforme',
  'para',
  'como',
  'sobre',
  'entre',
  'apos',
  'antes',
  'depois',
  'durante',
  'mediante',
  'pelo',
  'pela',
  'pelos',
  'pelas',
  'por',
  'com',
  'sem',
  'em',
  'no',
  'na',
  'nos',
  'nas',
  'segun',
  'desde',
  'hacia',
  'according',
  'after',
  'before',
  'during',
  'from',
  'since',
  'while',
  'although',
  'however',
  'moreover',
  'furthermore',
  'unlike',
  'whereas',
  'see',
  'cf',
  'ver',
  'veja',
])

const STANDARD_CODE_BEFORE_YEAR_REGEX =
  /\b(?:ABNT|NBR|ISO|ASTM|DIN|IEC|IEEE|ANSI|ASME|EN|JIS|UNE|SAE|AISI)\s+[A-Z0-9./-]+(?:\s*[:/-]\s*\d+)?$/i

const DISCURSIVE_PREFIX_REGEX =
  /^(?:ver|veja|see|cf\.|apud|e\.g\.|ex\.|seg[uú]n|segundo|conforme|in)\s+/i

const NUMERIC_CITATION_REGEX =
  /\[(\s*\d{1,4}(?:\s*(?:[-–—]|,)\s*\d{1,4})*\s*)\]/g

const PAREN_GROUP_REGEX = /\(([^()\n]{4,240})\)/g

const NARRATIVE_CITATION_REGEX =
  /(?<![\p{L}0-9_])((?:(?:de|da|do|dos|das|del|della|di|du|van|von|la|le|De|Da|Do|Dos|Das|Del|Della|Di|Du|Van|Von|La|Le)\s+)?[\p{Lu}][\p{L}'’-]+(?:\s+[\p{Lu}][\p{L}'’-]+)?)\s*(?:et\s+al\.?|(?:e|and|y|&)\s+(?:(?:de|da|do|dos|das|del|della|di|du|van|von|la|le|De|Da|Do|Dos|Das|Del|Della|Di|Du|Van|Von|La|Le)\s+)?[\p{Lu}][\p{L}'’-]+)?\s*\(\s*((?:19|20)\d{2}[a-z]?)(?:\s*,\s*(?:p\.|pp\.|f\.|cap\.|v\.|n\.)[^()\n]*)?\s*\)/gu

export function normalizeSurname(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function expandSurnameVariants(raw: string): string[] {
  const normalized = normalizeSurname(raw)
  if (!normalized) return []

  const variants = new Set<string>([normalized])

  for (const multi of MULTI_WORD_PARTICLES) {
    if (normalized.startsWith(multi)) {
      const rest = normalized.slice(multi.length).trim()
      if (rest) variants.add(rest)
    }
  }

  const words = normalized.split(' ')
  if (words.length > 1 && NOBILIARY_PARTICLES.has(words[0])) {
    const rest = words.slice(1).join(' ')
    if (rest) variants.add(rest)
  }

  if (words.length > 1 && GENERATIONAL_SUFFIXES.has(words[words.length - 1])) {
    const base = words.slice(0, -1).join(' ')
    if (base) variants.add(base)
  }

  return Array.from(variants)
}

function getStandardRef(preset: AuditPresetId): string {
  switch (preset) {
    case 'abnt':
      return 'ABNT NBR 10520 · NBR 6023'
    case 'ieee':
      return 'IEEE Reference Guide'
    case 'nature-elsevier':
      return 'APA / Elsevier Guide'
    case 'iso-es':
      return 'ISO 690 · Citas y Referencias'
    case 'custom':
    default:
      return 'ISO 690 · Padrão de Citações'
  }
}

function buildExcerpt(text: string, start: number, end: number): string {
  const left = Math.max(0, start - 24)
  const right = Math.min(text.length, end + 24)
  const prefix = left > 0 ? '...' : ''
  const suffix = right < text.length ? '...' : ''
  return `${prefix}${text.slice(left, right)}${suffix}`
}

function overlapsRange(ranges: readonly SpanRange[], start: number, end: number): boolean {
  return ranges.some((r) => start < r.end && end > r.start)
}

function msg(lang: AuditLanguage, pt: string, en: string, es: string): string {
  if (lang === 'en-US') return en
  if (lang === 'es-ES') return es
  return pt
}

function extractPublicationYear(rawEntry: string): { year: string; baseYear: string } | null {
  const cleaned = rawEntry
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\bdoi:\s*\S+/gi, ' ')
    .replace(/\b10\.\d{4,9}\/\S+/gi, ' ')
    .replace(/(?:acesso\s+em|dispon[ií]vel\s+em|accessed(?:\s+on)?|retrieved(?:\s+on)?)\s*:?.*$/i, ' ')

  const parenMatch = /\(((?:19|20)\d{2}[a-z]?)\)/i.exec(cleaned)
  if (parenMatch) {
    const y = parenMatch[1].toLowerCase()
    return { year: y, baseYear: y.slice(0, 4) }
  }

  const yearRegex = /(?<![\d/.-])((?:19|20)\d{2}[a-z]?)(?![\d/-])/gi
  let match: RegExpExecArray | null
  let lastValid: string | null = null

  while ((match = yearRegex.exec(cleaned)) !== null) {
    const prefix = cleaned.slice(Math.max(0, match.index - 12), match.index)
    if (/(?:p\.|pp\.|ISBN|ISSN|v\.|vol\.|n\.|:)\s*$/i.test(prefix)) {
      continue
    }
    lastValid = match[1].toLowerCase()
  }

  if (!lastValid) return null
  return { year: lastValid, baseYear: lastValid.slice(0, 4) }
}

function extractRefAuthorSurname(bodyAfterPrefix: string): string | null {
  const commaMatch =
    /^(?:(?:[A-Z]\.\s*)+)?([\p{L}'’-]+(?:\s+[\p{L}'’-]+){0,3})\s*,/u.exec(bodyAfterPrefix)
  if (commaMatch) {
    const candidate = commaMatch[1].trim()
    if (candidate.length >= 2 && !/\d/.test(candidate)) {
      return candidate
    }
  }

  const periodMatch =
    /^([A-ZÁÉÍÓÚÂÊÔÃÕÇ][\p{L}'’-]+(?:\s+[\p{L}'’-]+){0,2})\./u.exec(bodyAfterPrefix)
  if (periodMatch) {
    const candidate = periodMatch[1].trim()
    if (candidate.length >= 2 && !/\d/.test(candidate)) {
      return candidate
    }
  }

  return null
}

function parseSingleReferenceSegment(
  block: DocumentBlock,
  segStart: number,
  segEnd: number,
  index: number,
): ParsedRefEntry | null {
  const rawSegment = block.text.slice(segStart, segEnd)
  const leadingWs = rawSegment.length - rawSegment.trimStart().length
  const trimmed = rawSegment.trim()
  if (!trimmed) return null

  const absStart = segStart + leadingWs
  let numericId: number | undefined
  let afterPrefix = trimmed

  const bracketNumMatch = /^\[(\d{1,4})\](?:\s+|$)/.exec(trimmed)
  const dotNumMatch = /^(\d{1,4})[.)]\s+(?=\S)/.exec(trimmed)

  if (bracketNumMatch) {
    const num = Number(bracketNumMatch[1])
    if (num >= 1 && num <= 999) {
      numericId = num
      afterPrefix = trimmed.slice(bracketNumMatch[0].length).trimStart()
    }
  } else if (dotNumMatch) {
    const num = Number(dotNumMatch[1])
    if (num >= 1 && num <= 999) {
      numericId = num
      afterPrefix = trimmed.slice(dotNumMatch[0].length).trimStart()
    }
  }

  const rawSurname = extractRefAuthorSurname(afterPrefix)
  const surnameVariants = rawSurname ? expandSurnameVariants(rawSurname) : []
  const yearInfo = extractPublicationYear(afterPrefix)

  if (numericId === undefined && (surnameVariants.length === 0 || !yearInfo)) {
    return null
  }

  // Short highlight span at the beginning of the reference entry
  let highlightLen = Math.min(trimmed.length, 32)
  if (bracketNumMatch) {
    highlightLen = bracketNumMatch[1].length + 2
  } else if (dotNumMatch) {
    highlightLen = dotNumMatch[1].length + 1
  } else {
    const firstPeriod = trimmed.indexOf('.')
    if (firstPeriod > 0 && firstPeriod <= 40) {
      highlightLen = firstPeriod + 1
    }
  }

  const highlightEnd = Math.min(absStart + highlightLen, absStart + trimmed.length)

  return {
    index,
    blockId: block.id,
    blockText: block.text,
    start: absStart,
    end: highlightEnd,
    matchedText: block.text.slice(absStart, highlightEnd),
    numericId,
    surnameVariants,
    year: yearInfo?.year,
    baseYear: yearInfo?.baseYear,
    cited: false,
  }
}

function splitReferenceBlockLines(
  block: DocumentBlock,
): Array<{ start: number; end: number }> {
  const lines = block.text.split('\n')
  if (lines.length <= 1) {
    return [{ start: 0, end: block.text.length }]
  }

  const nonEmptyLines: Array<{ text: string; start: number; end: number }> = []
  let pos = 0
  for (const line of lines) {
    const start = pos
    const end = pos + line.length
    if (line.trim().length > 0) {
      nonEmptyLines.push({ text: line, start, end })
    }
    pos = end + 1
  }

  if (nonEmptyLines.length <= 1) {
    return [{ start: 0, end: block.text.length }]
  }

  const numberedLineCount = nonEmptyLines.filter((l) =>
    /^\s*(?:\[\d{1,4}\]|\d{1,4}[.)]\s+\S)/.test(l.text),
  ).length

  const authorYearLineCount = nonEmptyLines.filter((l) => {
    const trimmed = l.text.trim()
    return (
      extractRefAuthorSurname(trimmed) !== null &&
      extractPublicationYear(trimmed) !== null
    )
  }).length

  if (
    numberedLineCount === nonEmptyLines.length ||
    authorYearLineCount === nonEmptyLines.length
  ) {
    return nonEmptyLines.map((l) => ({ start: l.start, end: l.end }))
  }

  return [{ start: 0, end: block.text.length }]
}

function parseReferenceBlocks(referenceBlocks: readonly DocumentBlock[]): ParsedRefEntry[] {
  const entries: ParsedRefEntry[] = []
  let idx = 0

  for (const block of referenceBlocks) {
    const segments = splitReferenceBlockLines(block)
    for (const seg of segments) {
      const parsed = parseSingleReferenceSegment(block, seg.start, seg.end, idx++)
      if (parsed) {
        entries.push(parsed)
      }
    }
  }

  return entries
}

function expandNumericList(expr: string): number[] | null {
  const numbers: number[] = []
  const parts = expr.split(',')

  for (const rawPart of parts) {
    const part = rawPart.trim()
    if (!part) return null

    const rangeMatch = /^(\d{1,4})\s*[-–—]\s*(\d{1,4})$/.exec(part)
    if (rangeMatch) {
      const startNum = Number(rangeMatch[1])
      const endNum = Number(rangeMatch[2])
      if (
        startNum < 1 ||
        startNum > 999 ||
        endNum < 1 ||
        endNum > 999 ||
        endNum < startNum ||
        endNum - startNum > 50
      ) {
        return null
      }
      for (let n = startNum; n <= endNum; n++) {
        numbers.push(n)
      }
      continue
    }

    if (!/^\d{1,4}$/.test(part)) return null
    const single = Number(part)
    if (single < 1 || single > 999) return null
    numbers.push(single)
  }

  return numbers.length > 0 ? numbers : null
}

function isValidAuthorName(candidate: string): boolean {
  if (!candidate || /\d/.test(candidate)) return false
  const words = candidate.split(/\s+/).filter(Boolean)
  if (words.length === 0 || words.length > 3) return false

  const firstNorm = normalizeSurname(words[0])
  if (!firstNorm || NON_SURNAME_WORDS.has(firstNorm)) return false

  let hasUppercaseContentWord = false
  for (const word of words) {
    const norm = normalizeSurname(word)
    if (!norm) return false
    if (NOBILIARY_PARTICLES.has(norm)) continue
    if (!/^\p{Lu}/u.test(word)) return false
    if (NON_SURNAME_WORDS.has(norm)) return false
    hasUppercaseContentWord = true
  }

  return hasUppercaseContentWord
}

function extractYearsFromClauseTail(tail: string): string[] {
  const beforePage = tail.split(/,\s*(?:p\.|pp\.|f\.|cap\.|v\.|n\.)/i)[0]
  const years: string[] = []
  const regex = /(?<![\d/.-])((?:19|20)\d{2}[a-z]?)(?![\d/-])/gi
  let match: RegExpExecArray | null

  while ((match = regex.exec(beforePage)) !== null) {
    const before = beforePage.slice(0, match.index)
    if (/[-–—]\s*$/.test(before)) continue
    years.push(match[1].toLowerCase())
  }

  return years
}

function parseParentheticalClause(
  clauseText: string,
  clauseStart: number,
  block: DocumentBlock,
): AuthorDateCitation[] {
  const trimmed = clauseText.trim()
  if (!trimmed) return []

  const withoutPrefix = trimmed.replace(DISCURSIVE_PREFIX_REGEX, '').trim()
  if (!withoutPrefix) return []

  const firstYearMatch =
    /(?:,\s*|\bet\s+al\.?\s*,?\s*)((?:19|20)\d{2}[a-z]?)(?![\d/-])/i.exec(withoutPrefix)
  if (!firstYearMatch) return []

  const beforeYear = withoutPrefix.slice(0, firstYearMatch.index).trim()
  if (!beforeYear || STANDARD_CODE_BEFORE_YEAR_REGEX.test(beforeYear)) {
    return []
  }

  const firstAuthorChunk = beforeYear
    .split(/\s*(?:;|&|\be\b|\band\b|\by\b|\bet\s+al\.?)\s*/i)[0]
    .replace(/,\s*(?:[A-Z]\.\s*)+$/, '')
    .trim()

  if (!isValidAuthorName(firstAuthorChunk)) {
    return []
  }

  const years = extractYearsFromClauseTail(withoutPrefix.slice(firstYearMatch.index))
  if (years.length === 0) return []

  const variants = expandSurnameVariants(firstAuthorChunk)
  const canonical = variants[variants.length - 1] ?? normalizeSurname(firstAuthorChunk)
  const leadingWs = clauseText.length - clauseText.trimStart().length
  const absStart = clauseStart + leadingWs
  const absEnd = absStart + trimmed.length

  return years.map((year) => ({
    blockId: block.id,
    blockText: block.text,
    start: absStart,
    end: absEnd,
    matchedText: trimmed,
    canonicalKey: `${canonical}:${year}`,
    surnameVariants: variants,
    year,
    displayLabel: `${firstAuthorChunk}, ${year}`,
  }))
}

function extractParentheticalCitations(
  block: DocumentBlock,
  isMasked: (start: number, end?: number) => boolean,
): { citations: AuthorDateCitation[]; spans: SpanRange[] } {
  const citations: AuthorDateCitation[] = []
  const spans: SpanRange[] = []
  const text = block.text

  PAREN_GROUP_REGEX.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = PAREN_GROUP_REGEX.exec(text)) !== null) {
    const inner = match[1]
    const innerStart = match.index + 1

    const rawSegments = inner.split(';')
    let segOffset = innerStart
    let buffer = ''
    let bufferStart = innerStart

    const flushBuffer = () => {
      if (!buffer) return
      const bufferEnd = bufferStart + buffer.length
      if (!isMasked(bufferStart, bufferEnd)) {
        const parsed = parseParentheticalClause(buffer, bufferStart, block)
        if (parsed.length > 0) {
          citations.push(...parsed)
          spans.push({ start: match!.index, end: match!.index + match![0].length })
        }
      }
      buffer = ''
    }

    for (let i = 0; i < rawSegments.length; i++) {
      const seg = rawSegments[i]
      if (buffer === '') {
        bufferStart = segOffset
        buffer = seg
      } else {
        buffer += `;${seg}`
      }

      if (/(?<!\d)(?:19|20)\d{2}[a-z]?(?!\d)/i.test(buffer)) {
        flushBuffer()
      }
      segOffset += seg.length + 1
    }

    if (buffer) {
      flushBuffer()
    }
  }

  return { citations, spans }
}

function extractNarrativeCitations(
  block: DocumentBlock,
  isMasked: (start: number, end?: number) => boolean,
  excludedSpans: readonly SpanRange[],
): AuthorDateCitation[] {
  const citations: AuthorDateCitation[] = []
  const text = block.text

  NARRATIVE_CITATION_REGEX.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = NARRATIVE_CITATION_REGEX.exec(text)) !== null) {
    let rawAuthor = match[1].trim()
    const year = match[2].toLowerCase()
    let start = match.index
    const end = start + match[0].length

    const leadingParticleMatch =
      /^(de|da|do|dos|das|del|della|di|du|van|von|la|le)\s+(.+)$/.exec(rawAuthor)

    if (leadingParticleMatch) {
      const particleLen = leadingParticleMatch[1].length + 1
      start += particleLen
      rawAuthor = leadingParticleMatch[2].trim()
    } else {
      const words = rawAuthor.split(/\s+/)
      if (words.length > 1 && NARRATIVE_LEADING_STOPWORDS.has(normalizeSurname(words[0]))) {
        const dropLen = words[0].length + 1
        start += dropLen
        rawAuthor = rawAuthor.slice(dropLen).trimStart()
      }
    }

    const variants = expandSurnameVariants(
      leadingParticleMatch ? `${leadingParticleMatch[1]} ${rawAuthor}` : rawAuthor,
    )

    if (isMasked(start, end) || overlapsRange(excludedSpans, start, end)) {
      continue
    }

    const prefixBefore = text.slice(Math.max(0, start - 20), start)
    if (STANDARD_CODE_BEFORE_YEAR_REGEX.test(`${prefixBefore}${rawAuthor}`)) {
      continue
    }

    if (!isValidAuthorName(rawAuthor)) {
      continue
    }

    const canonical = variants[variants.length - 1] ?? normalizeSurname(rawAuthor)
    citations.push({
      blockId: block.id,
      blockText: text,
      start,
      end,
      matchedText: text.slice(start, end),
      canonicalKey: `${canonical}:${year}`,
      surnameVariants: variants,
      year,
      displayLabel: `${rawAuthor} (${year})`,
    })
  }

  return citations
}

export const citationsRule: AuditRule = {
  id: 'citations',
  name: 'Citations & References Cross-Check',
  description:
    'Cross-checks numeric and author-date in-text citations against the final References list.',
  category: 'citations',
  runDocument(ctx: DocumentRuleContext): LintIssue[] {
    const { config, blocks, referenceBlocks } = ctx
    if (referenceBlocks.length === 0) {
      return []
    }

    const lang = config.language
    const standardRef = getStandardRef(config.preset)
    const parsedRefs = parseReferenceBlocks(referenceBlocks)
    if (parsedRefs.length === 0) {
      return []
    }

    const refBlockIds = new Set(referenceBlocks.map((b) => b.id))
    const bodyBlocks = blocks.filter(
      (info) =>
        !refBlockIds.has(info.block.id) &&
        (info.block.kind === 'body' ||
          info.block.kind === 'caption' ||
          info.block.kind === 'footnote'),
    )

    const numericRefs = new Map<number, ParsedRefEntry>()
    for (const ref of parsedRefs) {
      if (ref.numericId !== undefined && !numericRefs.has(ref.numericId)) {
        numericRefs.set(ref.numericId, ref)
      }
    }

    const issues: LintIssue[] = []
    const missingNumericReported = new Set<number>()
    const missingAuthorDateReported = new Set<string>()
    const numericBodySpansByBlock = new Map<string, SpanRange[]>()

    // A. Numeric citation system (active only when numbered entries exist in References)
    if (numericRefs.size > 0) {
      for (const info of bodyBlocks) {
        const { block, isMasked } = info
        const spans: SpanRange[] = []
        NUMERIC_CITATION_REGEX.lastIndex = 0

        let match: RegExpExecArray | null
        while ((match = NUMERIC_CITATION_REGEX.exec(block.text)) !== null) {
          const start = match.index
          const end = start + match[0].length
          if (isMasked(start, end)) continue

          const expanded = expandNumericList(match[1])
          if (!expanded) continue

          spans.push({ start, end })
          for (const num of expanded) {
            const target = numericRefs.get(num)
            if (target) {
              target.cited = true
            } else if (!missingNumericReported.has(num)) {
              missingNumericReported.add(num)
              issues.push({
                id: `${block.id}:citation-missing-num:${num}:${start}`,
                ruleId: 'citations',
                code: 'citation-missing-reference',
                category: 'citations',
                severity: 'error',
                blockId: block.id,
                start,
                end,
                matchedText: match[0],
                message: msg(
                  lang,
                  `Citação numérica [${num}] sem entrada correspondente na seção de Referências.`,
                  `Numeric citation [${num}] has no corresponding entry in the References section.`,
                  `La cita numérica [${num}] no tiene entrada correspondiente en la sección de Referencias.`,
                ),
                contextExcerpt: buildExcerpt(block.text, start, end),
                standardRef,
              })
            }
          }
        }

        if (spans.length > 0) {
          numericBodySpansByBlock.set(block.id, spans)
        }
      }
    }

    // B. Author-Date citation system (ABNT / APA / ISO 690)
    for (const info of bodyBlocks) {
      const { block, isMasked } = info
      const { citations: parenCitations, spans: parenSpans } =
        extractParentheticalCitations(block, isMasked)
      const numericSpans = numericBodySpansByBlock.get(block.id) ?? []
      const narrativeCitations = extractNarrativeCitations(block, isMasked, [
        ...parenSpans,
        ...numericSpans,
      ])

      const allCitations = [...parenCitations, ...narrativeCitations]
      for (const cit of allCitations) {
        const matchingRefs = parsedRefs.filter((ref) => {
          if (!ref.year || !ref.baseYear) return false
          const yearMatches =
            cit.year.length === 5
              ? ref.year === cit.year
              : ref.year === cit.year || ref.baseYear === cit.year
          if (!yearMatches) return false
          return cit.surnameVariants.some((v) => ref.surnameVariants.includes(v))
        })

        if (matchingRefs.length > 0) {
          for (const ref of matchingRefs) {
            ref.cited = true
          }
        } else if (!missingAuthorDateReported.has(cit.canonicalKey)) {
          missingAuthorDateReported.add(cit.canonicalKey)
          issues.push({
            id: `${cit.blockId}:citation-missing-ad:${cit.canonicalKey}:${cit.start}`,
            ruleId: 'citations',
            code: 'citation-missing-reference',
            category: 'citations',
            severity: 'error',
            blockId: cit.blockId,
            start: cit.start,
            end: cit.end,
            matchedText: cit.matchedText,
            message: msg(
              lang,
              `Citação "${cit.displayLabel}" sem entrada correspondente na seção de Referências.`,
              `Citation "${cit.displayLabel}" has no corresponding entry in the References section.`,
              `La cita "${cit.displayLabel}" no tiene entrada correspondiente en la sección de Referencias.`,
            ),
            contextExcerpt: buildExcerpt(cit.blockText, cit.start, cit.end),
            standardRef,
          })
        }
      }
    }

    // C. Uncited (orphan) references
    for (const ref of parsedRefs) {
      if (!ref.cited) {
        issues.push({
          id: `${ref.blockId}:citation-uncited:${ref.index}:${ref.start}`,
          ruleId: 'citations',
          code: 'citation-uncited-reference',
          category: 'citations',
          severity: 'warning',
          blockId: ref.blockId,
          start: ref.start,
          end: ref.end,
          matchedText: ref.matchedText,
          message: msg(
            lang,
            'Referência bibliográfica listada, mas não citada no corpo do texto.',
            'Reference entry is listed, but never cited in the body text.',
            'Referencia bibliográfica listada, pero nunca citada en el cuerpo del texto.',
          ),
          contextExcerpt: buildExcerpt(ref.blockText, ref.start, ref.end),
          standardRef,
        })
      }
    }

    return issues
  },
}
