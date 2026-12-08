import type { AuditRule, LintIssue, RuleContext } from '../types'

interface Range {
  start: number
  end: number
}

const MULTIPLICATION_CHAIN_REGEX =
  /(?<![\p{L}0-9_])(\d+(?:[.,]\d+)?(?:\s*[xX]\s*\d+(?:[.,]\d+)?(?:\^(?:[-+−]?\d+)|[⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)?)+)(?![0-9])(?![.,]\d)/gu

const RANGE_UNITS = [
  '°C',
  '%',
  'K',
  'TPa',
  'GPa',
  'MPa',
  'kPa',
  'Pa',
  'km',
  'cm',
  'mm',
  'μm',
  'µm',
  'nm',
  'm',
  'kg',
  'mg',
  'g',
  'ms',
  'ns',
  'min',
  's',
  'h',
  'horas?',
  'minutos?',
  'segundos?',
  'dias?',
  'ciclos?',
  'hours?',
  'days?',
  'cycles?',
  'rpm',
  'kV',
  'mV',
  'V',
  'mA',
  'A',
  'MW',
  'kW',
  'W',
  'kJ',
  'J',
  'kN',
  'N',
  'GHz',
  'MHz',
  'kHz',
  'Hz',
  'mL',
  'L',
  'mol',
  'bar',
  'atm',
  'eV',
  'keV',
  'MeV',
  'HV',
  'HRC',
  'HRB',
  'HB',
  'wt%',
  'at%',
].join('|')

const TIGHT_HYPHEN_RANGE_REGEX =
  /(?<![\p{L}0-9_.,^eE\-–—])(\d+(?:[.,]\d+)?)-(\d+(?:[.,]\d+)?)(?![\-–—0-9.,])/gu

const EN_DASH_RANGE_REGEX =
  /(?<![\p{L}0-9_.,^eE\-–—])(\d+(?:[.,]\d+)?)\s*–\s*(\d+(?:[.,]\d+)?)(?![\-–—0-9.,])/gu

const WORD_RANGE_REGEX = new RegExp(
  `(?<![\\p{L}0-9_.,])(\\d+(?:[.,]\\d+)?)\\s+(a|to)\\s+(\\d+(?:[.,]\\d+)?)(?=\\s*(?:${RANGE_UNITS})(?![\\p{L}0-9_]))`,
  'giu',
)

const PRECEDING_REF_WORD_REGEX =
  /(?:Figuras?|Figs?\.|Figures?|Tabelas?|Tabs?\.|Tables?|Tablas?|Equaç(?:ões|ão|ao)|Ecuaci(?:ones|ón|on)|Eqs?\.|Equations?|Quadros?|Cuadros?|Gráficos?|Graficos?|Charts?|Esquemas?|Schemes?|Algoritmos?|Algorithms?|Apêndices?|Apéndices?|Appendic(?:es|e)|Appendix|Anexos?|Annex(?:es)?|Seç(?:ões|ão|ao)|Secci(?:ones|ón|on)|Sections?|Cap[íi]tulos?|Chapters?)\s*$/i

function buildExcerpt(text: string, start: number, end: number): string {
  const left = Math.max(0, start - 24)
  const right = Math.min(text.length, end + 24)
  const prefix = left > 0 ? '...' : ''
  const suffix = right < text.length ? '...' : ''
  return `${prefix}${text.slice(left, right)}${suffix}`
}

function overlapsClaimed(claimed: readonly Range[], start: number, end: number): boolean {
  return claimed.some((r) => start < r.end && end > r.start)
}

export const typographyRule: AuditRule = {
  id: 'typography',
  name: 'Scientific Typography & Ranges',
  description:
    'Checks multiplication sign (×) in dimensions/scientific notation and numeric range standardization.',
  category: 'typography',
  run(ctx: RuleContext): LintIssue[] {
    const { block, config, isMasked } = ctx
    const text = block.text
    const lang = config.language
    const isPt = lang === 'pt-BR'
    const isEs = lang === 'es-ES'
    const issues: LintIssue[] = []
    const claimed: Range[] = []

    const msg = (pt: string, en: string, es: string) =>
      lang === 'en-US' ? en : isEs ? es : pt

    const pushIssue = (
      code: string,
      start: number,
      end: number,
      matchedText: string,
      suggestion: string,
      message: string,
    ) => {
      issues.push({
        id: `${block.id}:${code}:${start}:${end}`,
        ruleId: 'typography',
        code,
        category: 'typography',
        severity: 'warning',
        blockId: block.id,
        start,
        end,
        matchedText,
        suggestion,
        message,
        contextExcerpt: buildExcerpt(text, start, end),
        standardRef: 'ISO 80000-1 · Tipografia Técnica',
      })
      claimed.push({ start, end })
    }

    // 1. Multiplication sign (×)
    if (config.enforceMultiplicationSign) {
      MULTIPLICATION_CHAIN_REGEX.lastIndex = 0
      let match: RegExpExecArray | null
      while ((match = MULTIPLICATION_CHAIN_REGEX.exec(text)) !== null) {
        const matchedText = match[1]
        const start = match.index
        const end = start + matchedText.length

        if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
        // Skip hex literals such as 0x10 or 0XFF
        if (/^0[xX]/.test(matchedText)) continue

        const suggestion = matchedText.replace(/\s*[xX]\s*/g, ' × ')
        if (suggestion === matchedText) continue

        pushIssue(
          'typography-multiplication-sign',
          start,
          end,
          matchedText,
          suggestion,
          msg(
            `Utilize o sinal tipográfico de multiplicação "×" em vez de "x" (${suggestion}).`,
            `Use the typographic multiplication sign "×" instead of "x" (${suggestion}).`,
            `Utilice el signo tipográfico de multiplicación "×" en lugar de "x" (${suggestion}).`,
          ),
        )
      }
    }

    // 2. Numeric range standardization
    const style = config.preferredRangeStyle
    if (style !== 'any') {
      const rangeWord = isPt || isEs ? 'a' : 'to'

      if (style === 'en-dash') {
        TIGHT_HYPHEN_RANGE_REGEX.lastIndex = 0
        let match: RegExpExecArray | null
        while ((match = TIGHT_HYPHEN_RANGE_REGEX.exec(text)) !== null) {
          const start = match.index
          const end = start + match[0].length
          if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
          const suggestion = `${match[1]}–${match[2]}`
          pushIssue(
            'typography-range-style',
            start,
            end,
            match[0],
            suggestion,
            msg(
              `Para intervalos numéricos, utilize meia-risca "–" em vez de hífen (${suggestion}).`,
              `For numeric ranges, use an en-dash "–" instead of a hyphen (${suggestion}).`,
              `Para intervalos numéricos, utilice semirraya "–" en lugar de guion (${suggestion}).`,
            ),
          )
        }

        WORD_RANGE_REGEX.lastIndex = 0
        while ((match = WORD_RANGE_REGEX.exec(text)) !== null) {
          const start = match.index
          const end = start + match[0].length
          if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
          const prefix = text.slice(Math.max(0, start - 20), start)
          if (PRECEDING_REF_WORD_REGEX.test(prefix)) continue

          const suggestion = `${match[1]}–${match[3]}`
          pushIssue(
            'typography-range-style',
            start,
            end,
            match[0],
            suggestion,
            msg(
              `Padronize o intervalo numérico com meia-risca "–" (${suggestion}).`,
              `Standardize the numeric range with an en-dash "–" (${suggestion}).`,
              `Estandarice el intervalo numérico con semirraya "–" (${suggestion}).`,
            ),
          )
        }
      } else if (style === 'word') {
        TIGHT_HYPHEN_RANGE_REGEX.lastIndex = 0
        let match: RegExpExecArray | null
        while ((match = TIGHT_HYPHEN_RANGE_REGEX.exec(text)) !== null) {
          const start = match.index
          const end = start + match[0].length
          if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
          const suggestion = `${match[1]} ${rangeWord} ${match[2]}`
          pushIssue(
            'typography-range-style',
            start,
            end,
            match[0],
            suggestion,
            msg(
              `Padronize o intervalo numérico por extenso (${suggestion}).`,
              `Standardize the numeric range using "${rangeWord}" (${suggestion}).`,
              `Estandarice el intervalo numérico con "${rangeWord}" (${suggestion}).`,
            ),
          )
        }

        EN_DASH_RANGE_REGEX.lastIndex = 0
        while ((match = EN_DASH_RANGE_REGEX.exec(text)) !== null) {
          const start = match.index
          const end = start + match[0].length
          if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
          const suggestion = `${match[1]} ${rangeWord} ${match[2]}`
          pushIssue(
            'typography-range-style',
            start,
            end,
            match[0],
            suggestion,
            msg(
              `Padronize o intervalo numérico por extenso (${suggestion}).`,
              `Standardize the numeric range using "${rangeWord}" (${suggestion}).`,
              `Estandarice el intervalo numérico con "${rangeWord}" (${suggestion}).`,
            ),
          )
        }
      } else if (style === 'hyphen') {
        EN_DASH_RANGE_REGEX.lastIndex = 0
        let match: RegExpExecArray | null
        while ((match = EN_DASH_RANGE_REGEX.exec(text)) !== null) {
          const start = match.index
          const end = start + match[0].length
          if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
          const suggestion = `${match[1]}-${match[2]}`
          pushIssue(
            'typography-range-style',
            start,
            end,
            match[0],
            suggestion,
            msg(
              `Padronize o intervalo numérico com hífen (${suggestion}).`,
              `Standardize the numeric range with a hyphen (${suggestion}).`,
              `Estandarice el intervalo numérico con guion (${suggestion}).`,
            ),
          )
        }

        WORD_RANGE_REGEX.lastIndex = 0
        while ((match = WORD_RANGE_REGEX.exec(text)) !== null) {
          const start = match.index
          const end = start + match[0].length
          if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
          const prefix = text.slice(Math.max(0, start - 20), start)
          if (PRECEDING_REF_WORD_REGEX.test(prefix)) continue

          const suggestion = `${match[1]}-${match[3]}`
          pushIssue(
            'typography-range-style',
            start,
            end,
            match[0],
            suggestion,
            msg(
              `Padronize o intervalo numérico com hífen (${suggestion}).`,
              `Standardize the numeric range with a hyphen (${suggestion}).`,
              `Estandarice el intervalo numérico con guion (${suggestion}).`,
            ),
          )
        }
      }
    }

    return issues
  },
}
