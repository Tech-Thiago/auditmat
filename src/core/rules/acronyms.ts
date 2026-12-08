import type {
  AuditLanguage,
  AuditRule,
  DocumentRuleContext,
  LintIssue,
  ProtectedSpan,
} from '../types'

const ACRONYM_REGEX = /(?<![\p{L}0-9_-])([A-Z]{3,8})(?![\p{L}0-9_-])/gu

const PURE_ROMAN_NUMERAL_REGEX = /^(?:X{0,3})(?:IX|IV|V?I{0,3})$/

const EXEMPT_ACRONYMS = new Set([
  'DNA',
  'RNA',
  'ONU',
  'OMS',
  'UNESCO',
  'IBGE',
  'INMETRO',
  'ABNT',
  'NBR',
  'ASTM',
  'ISO',
  'IEC',
  'DIN',
  'IEEE',
  'SAE',
  'AISI',
  'UNS',
  'PDF',
  'CSV',
  'JSON',
  'HTML',
  'CSS',
  'HTTP',
  'HTTPS',
  'URL',
  'DOI',
  'ISSN',
  'ISBN',
  'USB',
  'CPU',
  'GPU',
  'LED',
  'PVC',
  'PET',
  'UFG',
  'USP',
  'MEC',
  'CAPES',
  'CNPQ',
  'SUS',
  'CPF',
  'CNPJ',
  'EUA',
  'USA',
  'BIPM',
  'NIST',
  'ASCII',
  'UTF',
  'XML',
  'SQL',
  'API',
  'RAM',
  'ROM',
  'LCD',
  'OLED',
  'GPS',
  'RGB',
  'CMYK',
  'PNG',
  'SVG',
  'ZIP',
  'ANSI',
  'ASME',
  'IUPAC',
  'WHO',
  'NASA',
  'CERN',
  'MIT',
])

const PREPOSITIONS_AND_CONJUNCTIONS = new Set([
  'de',
  'do',
  'da',
  'dos',
  'das',
  'em',
  'no',
  'na',
  'nos',
  'nas',
  'por',
  'com',
  'para',
  'e',
  'ou',
  'a',
  'o',
  'as',
  'os',
  'of',
  'in',
  'by',
  'for',
  'with',
  'and',
  'or',
  'to',
  'the',
  'en',
  'con',
  'y',
  'o',
  'del',
  'la',
  'el',
  'las',
  'los',
])

const CROSS_REF_MARKER_REGEX =
  /^(?:ver|veja|see|cf\.|fig\.?|figura|figure|tab\.?|tabela|table|tabla|eq\.?|equa[çc]|ecuac)/i

function buildExcerpt(text: string, start: number, end: number): string {
  const left = Math.max(0, start - 24)
  const right = Math.min(text.length, end + 24)
  const prefix = left > 0 ? '...' : ''
  const suffix = right < text.length ? '...' : ''
  return `${prefix}${text.slice(left, right)}${suffix}`
}

function isMaskedExcludingEquipment(
  spans: readonly ProtectedSpan[],
  start: number,
  end: number,
): boolean {
  for (const span of spans) {
    if (span.start >= end) break
    if (span.category === 'equipment') continue
    if (start < span.end && end > span.start) {
      return true
    }
  }
  return false
}

function isAbntAuthorCitation(text: string, end: number): boolean {
  const after = text.slice(end)
  return (
    /^\s*,\s*(?:(?:19|20)\d{2}\b|[A-Z]\.)/.test(after) ||
    /^\s+et\s+al\./i.test(after) ||
    /^\s*;\s*[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,}/.test(after)
  )
}

function hasLowercaseLetter(value: string): boolean {
  return /\p{Ll}/u.test(value)
}

function isExpandedTermDefinition(text: string, start: number, end: number): boolean {
  const before = text.slice(0, start)
  const after = text.slice(end)

  // 1. Termo por Extenso (SIGLA)
  const parenBeforeMatch =
    /\(\s*(?:(?:em|do)\s+inglês,?\s*|in\s+English,?\s*|en\s+inglés,?\s*)?$/i.exec(before)
  if (parenBeforeMatch && /^\s*[),;]/.test(after)) {
    const clauseStart = Math.max(
      before.lastIndexOf('\n'),
      before.lastIndexOf('.'),
      before.lastIndexOf(';'),
      before.lastIndexOf('!'),
      before.lastIndexOf('?'),
    )
    const phraseBeforeParen = before
      .slice(clauseStart + 1, parenBeforeMatch.index)
      .trim()
    const words = phraseBeforeParen.match(/\p{L}+/gu) ?? []
    if (words.length >= 2 && hasLowercaseLetter(phraseBeforeParen)) {
      const lastWord = words[words.length - 1].toLowerCase()
      if (!PREPOSITIONS_AND_CONJUNCTIONS.has(lastWord)) {
        return true
      }
    }
  }

  // 2. SIGLA (Termo por Extenso)
  const parenAfterMatch = /^\s*\(([^()\n]{4,120})\)/.exec(after)
  if (parenAfterMatch) {
    const inside = parenAfterMatch[1].trim()
    if (!CROSS_REF_MARKER_REGEX.test(inside)) {
      const words = inside.match(/\p{L}{2,}/gu) ?? []
      if (words.length >= 2 && hasLowercaseLetter(inside)) {
        return true
      }
    }
  }

  // 3. SIGLA — Termo / SIGLA – Termo / SIGLA - Termo / SIGLA: Termo
  const dashOrColonMatch = /^\s*(?:[—–:]|\s-\s)\s*([^\n.;!?]{4,120})/.exec(after)
  if (dashOrColonMatch) {
    const rhs = dashOrColonMatch[1].trim()
    const words = rhs.match(/\p{L}{2,}/gu) ?? []
    if (
      hasLowercaseLetter(rhs) &&
      (words.length >= 2 || (words.length === 1 && words[0].length >= 5))
    ) {
      return true
    }
  }

  return false
}

function formatMessage(acronym: string, lang: AuditLanguage): string {
  if (lang === 'en-US') {
    return `Acronym "${acronym}" is used without prior definition in full (e.g., "Full Term (${acronym})").`
  }
  if (lang === 'es-ES') {
    return `La sigla "${acronym}" se utiliza sin definición previa por extenso (ej.: "Término Completo (${acronym})").`
  }
  return `A sigla "${acronym}" foi utilizada sem definição prévia por extenso (ex.: "Termo por Extenso (${acronym})").`
}

export const acronymsRule: AuditRule = {
  id: 'acronyms',
  name: 'Undefined Acronyms',
  description:
    'Flags the first occurrence of uppercase acronyms (3-8 letters) used in body or footnote text without prior full-term definition.',
  category: 'acronyms',
  runDocument(ctx: DocumentRuleContext): LintIssue[] {
    const { config, blocks } = ctx
    const lang = config.language
    const standardRef =
      config.preset === 'abnt' || lang === 'pt-BR'
        ? 'ABNT NBR 14724 · Manual Editorial'
        : 'Academic Style Guide'

    const ignoredSet = new Set(
      config.ignoredTerms.map((t) => t.trim().toUpperCase()).filter(Boolean),
    )
    const definedAcronyms = new Set<string>()
    const reportedAcronyms = new Set<string>()
    const issues: LintIssue[] = []

    for (const info of blocks) {
      const { block, protectedSpans } = info
      const text = block.text

      ACRONYM_REGEX.lastIndex = 0
      let match: RegExpExecArray | null
      while ((match = ACRONYM_REGEX.exec(text)) !== null) {
        const acronym = match[1]
        const start = match.index
        const end = start + acronym.length

        if (isMaskedExcludingEquipment(protectedSpans, start, end)) {
          continue
        }

        if (isExpandedTermDefinition(text, start, end)) {
          definedAcronyms.add(acronym)
          continue
        }

        if (block.kind !== 'body' && block.kind !== 'footnote') {
          continue
        }

        if (
          EXEMPT_ACRONYMS.has(acronym.toUpperCase()) ||
          PURE_ROMAN_NUMERAL_REGEX.test(acronym) ||
          ignoredSet.has(acronym.toUpperCase()) ||
          isAbntAuthorCitation(text, end) ||
          definedAcronyms.has(acronym) ||
          reportedAcronyms.has(acronym)
        ) {
          continue
        }

        reportedAcronyms.add(acronym)
        issues.push({
          id: `${block.id}:acronym-undefined:${acronym}:${start}`,
          ruleId: 'acronyms',
          code: 'acronym-undefined',
          category: 'acronyms',
          severity: 'warning',
          blockId: block.id,
          start,
          end,
          matchedText: acronym,
          ignorableTerm: acronym,
          message: formatMessage(acronym, lang),
          contextExcerpt: buildExcerpt(text, start, end),
          standardRef,
        })
      }
    }

    return issues
  },
}
