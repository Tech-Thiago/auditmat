import type { AuditLanguage, AuditRule, LintIssue, RuleContext } from '../types'

const UNCERTAINTY_PAIR_REGEX =
  /(?<![\p{L}0-9_.,])([-−]?\d+(?:[.,]\d+)?)\s*(±|\+\/-)\s*(\d+(?:[.,]\d+)?)(?![0-9])(?![.,]\d)/gu

function buildExcerpt(text: string, start: number, end: number): string {
  const left = Math.max(0, start - 24)
  const right = Math.min(text.length, end + 24)
  const prefix = left > 0 ? '...' : ''
  const suffix = right < text.length ? '...' : ''
  return `${prefix}${text.slice(left, right)}${suffix}`
}

function isThousandsGroup(
  intPart: string,
  fracPart: string,
  sep: string,
  language: AuditLanguage,
): boolean {
  const expectedThousandsSep = language === 'en-US' ? ',' : '.'
  return (
    sep === expectedThousandsSep &&
    !/^0+$/.test(intPart) &&
    intPart.length <= 3 &&
    fracPart.length === 3
  )
}

function parseNumberInfo(
  raw: string,
  language: AuditLanguage,
): {
  sign: string
  intDigits: string
  fracDigits: string
  decimals: number
  sep: string | null
} {
  let sign = ''
  let body = raw
  if (body.startsWith('-') || body.startsWith('−')) {
    sign = body[0]
    body = body.slice(1)
  }

  const sepMatch = /[.,]/.exec(body)
  if (!sepMatch) {
    return { sign, intDigits: body, fracDigits: '', decimals: 0, sep: null }
  }

  const sep = sepMatch[0]
  const [intPart, fracPart] = body.split(sep)

  if (isThousandsGroup(intPart, fracPart, sep, language)) {
    return {
      sign,
      intDigits: `${intPart}${fracPart}`,
      fracDigits: '',
      decimals: 0,
      sep: null,
    }
  }

  return {
    sign,
    intDigits: intPart,
    fracDigits: fracPart,
    decimals: fracPart.length,
    sep,
  }
}

function formatToDecimalPlaces(
  rawValue: string,
  targetDecimals: number,
  outputSep: string,
  language: AuditLanguage,
): string {
  const info = parseNumberInfo(rawValue, language)

  const originalSepMatch = /[.,]/.exec(rawValue.replace(/^[-−]/, ''))
  if (
    targetDecimals === 0 &&
    originalSepMatch &&
    info.decimals === 0
  ) {
    return rawValue
  }

  const intDigits = info.intDigits
  const fracDigits = info.fracDigits

  if (targetDecimals === info.decimals) {
    return targetDecimals === 0
      ? `${info.sign}${intDigits}`
      : `${info.sign}${intDigits}${outputSep}${fracDigits}`
  }

  if (targetDecimals > info.decimals) {
    const paddedFrac = fracDigits.padEnd(targetDecimals, '0')
    return `${info.sign}${intDigits}${outputSep}${paddedFrac}`
  }

  const combined = `${intDigits}${fracDigits}`
  const cutIndex = intDigits.length + targetDecimals
  const kept = combined.slice(0, cutIndex).split('').map((d) => Number(d))
  const nextDigit = Number(combined[cutIndex] ?? '0')

  if (nextDigit >= 5) {
    let carry = 1
    for (let i = kept.length - 1; i >= 0 && carry > 0; i--) {
      const sum = kept[i] + carry
      kept[i] = sum % 10
      carry = Math.floor(sum / 10)
    }
    if (carry > 0) {
      kept.unshift(carry)
    }
  }

  const roundedStr = kept.join('')
  if (targetDecimals === 0) {
    return `${info.sign}${roundedStr}`
  }

  const newIntLen = roundedStr.length - targetDecimals
  const newInt = roundedStr.slice(0, newIntLen)
  const newFrac = roundedStr.slice(newIntLen)
  return `${info.sign}${newInt}${outputSep}${newFrac}`
}

function formatDecimalCount(count: number, lang: AuditLanguage): string {
  if (lang === 'en-US') {
    return count === 1 ? '1 decimal place' : `${count} decimal places`
  }
  if (lang === 'es-ES') {
    return count === 1 ? '1 cifra decimal' : `${count} cifras decimales`
  }
  return count === 1 ? '1 casa decimal' : `${count} casas decimais`
}

export const significantFiguresRule: AuditRule = {
  id: 'significant-figures',
  name: 'Significant Figures & Uncertainty Consistency',
  description:
    'Checks that value ± uncertainty pairs share the same number of decimal places.',
  category: 'uncertainty',
  run(ctx: RuleContext): LintIssue[] {
    const { block, config, isMasked } = ctx
    const text = block.text
    const lang = config.language
    const issues: LintIssue[] = []

    UNCERTAINTY_PAIR_REGEX.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = UNCERTAINTY_PAIR_REGEX.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length

      if (isMasked(start, end)) continue

      const valRaw = match[1]
      const uncRaw = match[3]

      const valInfo = parseNumberInfo(valRaw, lang)
      const uncInfo = parseNumberInfo(uncRaw, lang)

      if (valInfo.decimals === uncInfo.decimals) {
        continue
      }

      const outputSep =
        uncInfo.sep ?? valInfo.sep ?? (lang === 'en-US' ? '.' : ',')
      const adjustedValue = formatToDecimalPlaces(
        valRaw,
        uncInfo.decimals,
        outputSep,
        lang,
      )
      const suggestion = `${adjustedValue} ± ${uncRaw}`

      const valDesc = formatDecimalCount(valInfo.decimals, lang)
      const uncDesc = formatDecimalCount(uncInfo.decimals, lang)
      const message =
        lang === 'en-US'
          ? `The mean value (${valDesc}) and uncertainty (${uncDesc}) must match in decimal precision (${suggestion}).`
          : lang === 'es-ES'
            ? `El valor medio (${valDesc}) y la incertidumbre (${uncDesc}) deben tener la misma precisión (${suggestion}).`
            : `O valor médio (${valDesc}) e a incerteza (${uncDesc}) devem ter a mesma precisão (${suggestion}).`

      issues.push({
        id: `${block.id}:significant-figures:${start}:${end}`,
        ruleId: 'significant-figures',
        code: 'uncertainty-decimal-mismatch',
        category: 'uncertainty',
        severity: 'error',
        blockId: block.id,
        start,
        end,
        matchedText: match[0],
        suggestion,
        message,
        contextExcerpt: buildExcerpt(text, start, end),
        standardRef: 'GUM (JCGM 100) · NIST TN 1297',
      })
    }

    return issues
  },
}
