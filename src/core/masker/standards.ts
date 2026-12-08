import type { ProtectedSpan } from '../types'

const STANDARD_PREFIXES = [
  'ABNT NBR ISO/IEC',
  'ABNT NBR ISO',
  'ABNT NBR',
  'NBR ISO/IEC',
  'NBR ISO',
  'NBR',
  'DIN EN ISO',
  'DIN EN',
  'EN ISO',
  'ISO/IEC',
  'ISO/TR',
  'ISO/TS',
  'ISO/ASTM',
  'ASTM',
  'ISO',
  'DIN',
  'JIS',
  'IEC',
  'EN',
]

const STANDARDS_REGEX = new RegExp(
  `(?<![A-Za-z0-9_])(?:${STANDARD_PREFIXES.join('|')})\\s+(?:[A-Z]{1,4}\\s?)?\\d+(?:[./:-][A-Za-z0-9]+)*(?:\\s*\\(\\d{4}\\))?(?![A-Za-z0-9_])`,
  'g',
)

/**
 * Maps technical standards (ASTM, ISO, ABNT NBR, DIN, JIS, IEC, EN) to protected spans.
 * Matching is intentionally case-sensitive so lowercase words like "en" are never matched.
 */
export function maskStandards(text: string): ProtectedSpan[] {
  const spans: ProtectedSpan[] = []
  STANDARDS_REGEX.lastIndex = 0

  let match: RegExpExecArray | null
  while ((match = STANDARDS_REGEX.exec(text)) !== null) {
    const matchedText = match[0]
    spans.push({
      start: match.index,
      end: match.index + matchedText.length,
      text: matchedText,
      category: 'standard',
      reason: 'Technical standard designation',
    })
  }

  return spans
}
