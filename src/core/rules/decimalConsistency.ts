import type { AuditRule, LintIssue, RuleContext } from '../types'

const COMMA_DECIMAL_DOT_REGEX = /(?<![\p{L}0-9_.,])(\d+(?:\.\d+)+)(?![0-9])(?![.,]\d)/gu
const DOT_DECIMAL_COMMA_REGEX = /(?<![\p{L}0-9_.,])(\d+(?:,\d+)+)(?![0-9])(?![.,]\d)/gu

function buildExcerpt(text: string, start: number, end: number): string {
  const left = Math.max(0, start - 24)
  const right = Math.min(text.length, end + 24)
  const prefix = left > 0 ? '...' : ''
  const suffix = right < text.length ? '...' : ''
  return `${prefix}${text.slice(left, right)}${suffix}`
}

function isValidThousandsGroup(intPart: string, fracPart: string): boolean {
  return !/^0+$/.test(intPart) && intPart.length <= 3 && fracPart.length === 3
}

function isLeadingHeadingNumber(
  ctx: RuleContext,
  start: number,
): boolean {
  if (ctx.block.kind !== 'heading') return false
  const before = ctx.block.text.slice(0, start).trim()
  return before === '' || /^#{1,6}$/.test(before)
}

export const decimalConsistencyRule: AuditRule = {
  id: 'decimal-consistency',
  name: 'Decimal Separator Consistency',
  description:
    'Enforces comma decimal separator in pt-BR/es-ES and dot decimal separator in en-US while preserving thousands separators.',
  category: 'decimals',
  run(ctx: RuleContext): LintIssue[] {
    const { block, config, isMasked } = ctx
    const text = block.text
    const usesCommaDecimal = config.language === 'pt-BR' || config.language === 'es-ES'
    const regex = usesCommaDecimal ? COMMA_DECIMAL_DOT_REGEX : DOT_DECIMAL_COMMA_REGEX
    const sep = usesCommaDecimal ? '.' : ','
    const targetSep = usesCommaDecimal ? ',' : '.'

    const issues: LintIssue[] = []
    regex.lastIndex = 0

    let match: RegExpExecArray | null
    while ((match = regex.exec(text)) !== null) {
      const matchedText = match[1]
      const start = match.index
      const end = start + matchedText.length

      if (isMasked(start, end)) continue
      if (isLeadingHeadingNumber(ctx, start)) continue

      const parts = matchedText.split(sep)
      if (parts.length > 2) {
        continue
      }

      const [intPart, decPart] = parts
      if (isValidThousandsGroup(intPart, decPart)) {
        continue
      }

      const suggestion = `${intPart}${targetSep}${decPart}`
      const message =
        config.language === 'en-US'
          ? `In English (en-US), use a period as the decimal separator ("${matchedText}" -> "${suggestion}").`
          : config.language === 'es-ES'
            ? `En español (es-ES), utilice coma como separador decimal ("${matchedText}" -> "${suggestion}").`
            : `Em português (pt-BR), utilize vírgula como separador decimal ("${matchedText}" -> "${suggestion}").`

      issues.push({
        id: `${block.id}:decimal-consistency:${start}:${end}`,
        ruleId: 'decimal-consistency',
        code:
          config.language === 'en-US'
            ? 'decimal-comma-in-en'
            : config.language === 'es-ES'
              ? 'decimal-dot-in-es'
              : 'decimal-dot-in-pt',
        category: 'decimals',
        severity: 'error',
        blockId: block.id,
        start,
        end,
        matchedText,
        suggestion,
        message,
        contextExcerpt: buildExcerpt(text, start, end),
        standardRef: 'ISO 80000-1 · CGPM (Res. 10)',
      })
    }

    return issues
  },
}
