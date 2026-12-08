import type { AuditLanguage, AuditRule, LintIssue, RuleContext } from '../types'

interface Range {
  start: number
  end: number
}

const STANDARD_REF = 'Revisão Editorial · Ortografia Técnica'

const SPACE_BEFORE_PUNCT_REGEX =
  /([\p{L}0-9_-]+|[)\]}'"»”])([ \t\u00A0]+)([,.;:?!])/gu

const DOUBLE_SPACE_REGEX = /(?<=\S)( {2,})(?=\S)/g

const LIST_ITEM_PREFIX_REGEX = /^\s*(?:[a-zA-Z]|\d{1,3}|[ivxlcdm]+|[IVXLCDM]+)$/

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

function msg(lang: AuditLanguage, pt: string, en: string, es: string): string {
  if (lang === 'en-US') return en
  if (lang === 'es-ES') return es
  return pt
}

function findSurroundingTokenBounds(
  text: string,
  spaceStart: number,
  spaceEnd: number,
): { prevStart: number; nextEnd: number; prevWord: string; nextWord: string } {
  let prevStart = spaceStart
  while (prevStart > 0 && !/\s/.test(text[prevStart - 1])) {
    prevStart--
  }

  let nextEnd = spaceEnd
  while (nextEnd < text.length && !/\s/.test(text[nextEnd])) {
    nextEnd++
  }

  return {
    prevStart,
    nextEnd,
    prevWord: text.slice(prevStart, spaceStart),
    nextWord: text.slice(spaceEnd, nextEnd),
  }
}

export const structuralHygieneRule: AuditRule = {
  id: 'structural-hygiene',
  name: 'Structural & Editorial Hygiene',
  description:
    'Detects unbalanced parentheses/brackets, spaces before punctuation, and repeated spaces between words.',
  category: 'hygiene',
  run(ctx: RuleContext): LintIssue[] {
    const { block, config, isMasked } = ctx
    const text = block.text
    const lang = config.language
    const issues: LintIssue[] = []
    const claimed: Range[] = []

    // 1. Unbalanced parentheses and brackets
    const parenStack: number[] = []
    const bracketStack: number[] = []
    let lineStart = 0

    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (ch === '\n') {
        lineStart = i + 1
        continue
      }

      if (isMasked(i, i + 1)) continue

      if (ch === '(') {
        parenStack.push(i)
      } else if (ch === ')') {
        if (parenStack.length > 0) {
          parenStack.pop()
        } else {
          const linePrefix = text.slice(lineStart, i)
          if (LIST_ITEM_PREFIX_REGEX.test(linePrefix)) {
            continue
          }
          issues.push({
            id: `${block.id}:hygiene-unbalanced-delimiter:close-paren:${i}`,
            ruleId: 'structural-hygiene',
            code: 'hygiene-unbalanced-delimiter',
            category: 'hygiene',
            severity: 'warning',
            blockId: block.id,
            start: i,
            end: i + 1,
            matchedText: ')',
            message: msg(
              lang,
              'Parêntese de fechamento ")" sem abertura correspondente.',
              'Closing parenthesis ")" has no matching opening parenthesis.',
              'Paréntesis de cierre ")" sin apertura correspondiente.',
            ),
            contextExcerpt: buildExcerpt(text, i, i + 1),
            standardRef: STANDARD_REF,
          })
        }
      } else if (ch === '[') {
        bracketStack.push(i)
      } else if (ch === ']') {
        if (bracketStack.length > 0) {
          bracketStack.pop()
        } else {
          issues.push({
            id: `${block.id}:hygiene-unbalanced-delimiter:close-bracket:${i}`,
            ruleId: 'structural-hygiene',
            code: 'hygiene-unbalanced-delimiter',
            category: 'hygiene',
            severity: 'warning',
            blockId: block.id,
            start: i,
            end: i + 1,
            matchedText: ']',
            message: msg(
              lang,
              'Colchete de fechamento "]" sem abertura correspondente.',
              'Closing bracket "]" has no matching opening bracket.',
              'Corchete de cierre "]" sin apertura correspondiente.',
            ),
            contextExcerpt: buildExcerpt(text, i, i + 1),
            standardRef: STANDARD_REF,
          })
        }
      }
    }

    for (const openIdx of parenStack) {
      issues.push({
        id: `${block.id}:hygiene-unbalanced-delimiter:open-paren:${openIdx}`,
        ruleId: 'structural-hygiene',
        code: 'hygiene-unbalanced-delimiter',
        category: 'hygiene',
        severity: 'warning',
        blockId: block.id,
        start: openIdx,
        end: openIdx + 1,
        matchedText: '(',
        message: msg(
          lang,
          'Parêntese de abertura "(" sem fechamento correspondente neste bloco.',
          'Opening parenthesis "(" has no matching closing parenthesis in this block.',
          'Paréntesis de apertura "(" sin cierre correspondiente en este bloque.',
        ),
        contextExcerpt: buildExcerpt(text, openIdx, openIdx + 1),
        standardRef: STANDARD_REF,
      })
    }

    for (const openIdx of bracketStack) {
      issues.push({
        id: `${block.id}:hygiene-unbalanced-delimiter:open-bracket:${openIdx}`,
        ruleId: 'structural-hygiene',
        code: 'hygiene-unbalanced-delimiter',
        category: 'hygiene',
        severity: 'warning',
        blockId: block.id,
        start: openIdx,
        end: openIdx + 1,
        matchedText: '[',
        message: msg(
          lang,
          'Colchete de abertura "[" sem fechamento correspondente neste bloco.',
          'Opening bracket "[" has no matching closing bracket in this block.',
          'Corchete de apertura "[" sin cierre correspondiente en este bloque.',
        ),
        contextExcerpt: buildExcerpt(text, openIdx, openIdx + 1),
        standardRef: STANDARD_REF,
      })
    }

    // 2. Space before punctuation
    SPACE_BEFORE_PUNCT_REGEX.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = SPACE_BEFORE_PUNCT_REGEX.exec(text)) !== null) {
      const prefix = match[1]
      const punct = match[3]
      const start = match.index
      const end = start + match[0].length
      const spaceStart = start + prefix.length

      if (punct === '.' && (text[end] === '.' || /\d/.test(text[end] ?? ''))) {
        continue
      }

      if (isMasked(spaceStart, end) || overlapsClaimed(claimed, spaceStart, end)) {
        continue
      }

      const suggestion = `${prefix}${punct}`
      issues.push({
        id: `${block.id}:hygiene-space-before-punctuation:${spaceStart}:${end}`,
        ruleId: 'structural-hygiene',
        code: 'hygiene-space-before-punctuation',
        category: 'hygiene',
        severity: 'warning',
        blockId: block.id,
        start,
        end,
        matchedText: match[0],
        suggestion,
        message: msg(
          lang,
          `Remova o espaço antes do sinal de pontuação ("${match[0]}" -> "${suggestion}").`,
          `Remove the space before punctuation ("${match[0]}" -> "${suggestion}").`,
          `Elimine el espacio antes del signo de puntuación ("${match[0]}" -> "${suggestion}").`,
        ),
        contextExcerpt: buildExcerpt(text, start, end),
        standardRef: STANDARD_REF,
      })
      claimed.push({ start: spaceStart, end })
    }

    // 3. Double or multiple spaces between words
    DOUBLE_SPACE_REGEX.lastIndex = 0
    while ((match = DOUBLE_SPACE_REGEX.exec(text)) !== null) {
      const spaceStart = match.index
      const spaceEnd = spaceStart + match[1].length

      if (isMasked(spaceStart, spaceEnd) || overlapsClaimed(claimed, spaceStart, spaceEnd)) {
        continue
      }

      const { prevStart, nextEnd, prevWord, nextWord } = findSurroundingTokenBounds(
        text,
        spaceStart,
        spaceEnd,
      )
      const matchedText = text.slice(prevStart, nextEnd)
      const suggestion = `${prevWord} ${nextWord}`

      issues.push({
        id: `${block.id}:hygiene-double-space:${spaceStart}:${spaceEnd}`,
        ruleId: 'structural-hygiene',
        code: 'hygiene-double-space',
        category: 'hygiene',
        severity: 'warning',
        blockId: block.id,
        start: prevStart,
        end: nextEnd,
        matchedText,
        suggestion,
        message: msg(
          lang,
          `Substitua espaços múltiplos entre palavras por um único espaço ("${suggestion}").`,
          `Replace multiple spaces between words with a single space ("${suggestion}").`,
          `Reemplace los espacios múltiples entre palabras por un solo espacio ("${suggestion}").`,
        ),
        contextExcerpt: buildExcerpt(text, prevStart, nextEnd),
        standardRef: STANDARD_REF,
      })
      claimed.push({ start: spaceStart, end: spaceEnd })
    }

    return issues
  },
}
