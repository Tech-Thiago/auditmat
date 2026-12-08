import type {
  BlockKind,
  BlockRun,
  DocumentBlock,
  DocumentBlockMeta,
  ParsedDocument,
} from '../core/types'

type RefKind = 'figure' | 'table' | 'equation'

interface LabelEntry {
  kind: RefKind
  number: number
}

const TOKEN_PREFIX = '\uE000P'
const TOKEN_SUFFIX = '\uE001'
const TOKEN_REGEX = /\uE000P(\d+)\uE001/g

const UNWRAP_COMMANDS = new Set([
  'textbf',
  'textit',
  'emph',
  'underline',
  'textrm',
  'text',
  'texttt',
  'textsc',
  'textup',
  'textsl',
])

const CITE_COMMANDS = new Set([
  'cite',
  'citep',
  'citet',
  'citeonline',
  'autocite',
  'citeauthor',
  'citeyear',
])

const SIUNITX_COMMANDS = new Set(['SI', 'qty', 'num', 'ang'])

const STRIP_ARG_COMMANDS = new Set([
  'includegraphics',
  'vspace',
  'hspace',
  'label',
  'bibliographystyle',
  'bibliography',
  'pagestyle',
  'thispagestyle',
])

const STRIP_NOARG_COMMANDS = new Set([
  'centering',
  'noindent',
  'hline',
  'toprule',
  'midrule',
  'bottomrule',
  'newpage',
  'clearpage',
  'cleardoublepage',
  'pagebreak',
  'maketitle',
  'tableofcontents',
  'listoffigures',
  'listoftables',
])

const SECTION_HEADING_LEVELS: Record<string, number> = {
  chapter: 1,
  section: 1,
  subsection: 2,
  subsubsection: 3,
}

const CAPTION_PREFIX_REGEX =
  /^(?:Figura|Fig\.|Tabela|Tab\.|Tabla|Quadro|Cuadro|Equação|Equaçao|Eq\.|Figure|Table|Equation)\s+\d+/i

const PRECEDING_REF_WORD_REGEX =
  /(?:Figuras?|Figs?\.|Figures?|Tabelas?|Tabs?\.|Tables?|Tablas?|Equaç(?:ões|ão|ao)|Ecuaci(?:ones|ón|on)|Eqs?\.|Equations?)\s*$/i

function isEscaped(text: string, idx: number): boolean {
  let backslashes = 0
  let i = idx - 1
  while (i >= 0 && text[i] === '\\') {
    backslashes++
    i--
  }
  return backslashes % 2 === 1
}

function stripLatexComments(source: string): string {
  const normalized = source.replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  const kept: string[] = []

  for (const line of lines) {
    if (line.trimStart().startsWith('%')) {
      continue
    }

    let cutIdx = -1
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '%' && !isEscaped(line, i)) {
        cutIdx = i
        break
      }
    }

    kept.push(cutIdx >= 0 ? line.slice(0, cutIdx).trimEnd() : line)
  }

  return kept.join('\n')
}

function extractDocumentBody(cleaned: string): string {
  const beginMarker = '\\begin{document}'
  const beginIdx = cleaned.indexOf(beginMarker)
  if (beginIdx === -1) {
    return cleaned
  }

  const afterBegin = cleaned.slice(beginIdx + beginMarker.length)
  const endIdx = afterBegin.indexOf('\\end{document}')
  return endIdx === -1 ? afterBegin : afterBegin.slice(0, endIdx)
}

function skipWs(text: string, idx: number): number {
  let i = idx
  while (i < text.length && (text[i] === ' ' || text[i] === '\t' || text[i] === '\n')) {
    i++
  }
  return i
}

function findMatchingBrace(text: string, openIdx: number): number {
  if (text[openIdx] !== '{') return -1
  let depth = 1
  let i = openIdx + 1
  while (i < text.length) {
    const ch = text[i]
    if ((ch === '{' || ch === '}') && !isEscaped(text, i)) {
      if (ch === '{') depth++
      else depth--
      if (depth === 0) return i
    }
    i++
  }
  return -1
}

function findMatchingBracket(text: string, openIdx: number): number {
  if (text[openIdx] !== '[') return -1
  let bracketDepth = 1
  let braceDepth = 0
  let i = openIdx + 1
  while (i < text.length) {
    const ch = text[i]
    if (!isEscaped(text, i)) {
      if (ch === '{') braceDepth++
      else if (ch === '}' && braceDepth > 0) braceDepth--
      else if (braceDepth === 0) {
        if (ch === '[') bracketDepth++
        else if (ch === ']') {
          bracketDepth--
          if (bracketDepth === 0) return i
        }
      }
    }
    i++
  }
  return -1
}

function findEnvironmentEnd(text: string, afterBeginIdx: number, envName: string): number {
  const beginTag = `\\begin{${envName}}`
  const endTag = `\\end{${envName}}`
  let depth = 1
  let pos = afterBeginIdx

  while (pos < text.length) {
    const nextBegin = text.indexOf(beginTag, pos)
    const nextEnd = text.indexOf(endTag, pos)
    if (nextEnd === -1) return -1

    if (nextBegin !== -1 && nextBegin < nextEnd) {
      depth++
      pos = nextBegin + beginTag.length
    } else {
      depth--
      if (depth === 0) return nextEnd
      pos = nextEnd + endTag.length
    }
  }
  return -1
}

function buildLabelMap(body: string): Map<string, LabelEntry> {
  const map = new Map<string, LabelEntry>()
  const envRegex =
    /\\begin\{(figure\*?|table\*?|equation\*?|align\*?|eqnarray\*?)\}/g

  let figureCount = 0
  let tableCount = 0
  let equationCount = 0

  let match: RegExpExecArray | null
  while ((match = envRegex.exec(body)) !== null) {
    const envName = match[1]
    const contentStart = match.index + match[0].length
    const contentEnd = findEnvironmentEnd(body, contentStart, envName)
    if (contentEnd === -1) continue

    const inner = body.slice(contentStart, contentEnd)
    const isStarred = envName.endsWith('*')
    let kind: RefKind
    let number: number | undefined

    if (envName.startsWith('figure')) {
      figureCount++
      kind = 'figure'
      number = figureCount
    } else if (envName.startsWith('table')) {
      tableCount++
      kind = 'table'
      number = tableCount
    } else {
      kind = 'equation'
      if (!isStarred || /\\label\{/.test(inner)) {
        equationCount++
        number = equationCount
      }
    }

    if (number !== undefined) {
      const labelRegex = /\\label\{([^}]+)\}/g
      let lblMatch: RegExpExecArray | null
      while ((lblMatch = labelRegex.exec(inner)) !== null) {
        const key = lblMatch[1].trim()
        if (key && !map.has(key)) {
          map.set(key, { kind, number })
        }
      }
    }

    envRegex.lastIndex = contentEnd + `\\end{${envName}}`.length
  }

  return map
}

function formatSiunitxUnit(rawUnit: string): string {
  return rawUnit
    .replace(/\\micro\b/g, 'μ')
    .replace(/\\ohm\b/g, 'Ω')
    .replace(/\\degree\b/g, '°')
    .replace(/\\celsius\b/g, '°C')
    .replace(/\\percent\b/g, '%')
    .replace(/\\per\b/g, '/')
    .replace(/\\squared\b/g, '²')
    .replace(/\\cubed\b/g, '³')
    .replace(/\\/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, '')
    .trim()
}

function formatSiunitxReadable(cmd: string, arg1: string, arg2?: string): string {
  if ((cmd === 'SI' || cmd === 'qty') && arg2 !== undefined) {
    const val = arg1.trim()
    const unit = formatSiunitxUnit(arg2)
    return unit ? `${val} ${unit}` : val
  }
  if (cmd === 'ang') {
    return `${arg1.trim()}°`
  }
  return arg1.trim()
}

function getKindPrefix(kind: RefKind): string {
  if (kind === 'figure') return 'Figura'
  if (kind === 'table') return 'Tabela'
  return 'Equação'
}

export function parseLatex(source: string, fileName = 'document.tex'): ParsedDocument {
  const withoutComments = stripLatexComments(source)
  const body = extractDocumentBody(withoutComments)
  const labelMap = buildLabelMap(body)

  const protectedTokens: string[] = []
  const makeProtected = (readable: string): string => {
    const id = protectedTokens.length
    protectedTokens.push(readable)
    return `${TOKEN_PREFIX}${id}${TOKEN_SUFFIX}`
  }

  const blocks: DocumentBlock[] = []

  const materializeBlock = (
    rawText: string,
    kind: BlockKind,
    meta?: DocumentBlockMeta,
  ) => {
    let expanded = ''
    const rawRuns: BlockRun[] = []
    let lastIdx = 0

    TOKEN_REGEX.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = TOKEN_REGEX.exec(rawText)) !== null) {
      expanded += rawText.slice(lastIdx, m.index)
      const tokenId = Number(m[1])
      const replacement = protectedTokens[tokenId] ?? ''
      const start = expanded.length
      expanded += replacement
      const end = expanded.length
      if (end > start) {
        rawRuns.push({ start, end, isEquation: true })
      }
      lastIdx = m.index + m[0].length
    }
    expanded += rawText.slice(lastIdx)

    const trimmed = expanded.trim()
    if (!trimmed) return

    const leadingTrim = expanded.length - expanded.trimStart().length
    const runs: BlockRun[] = []
    for (const r of rawRuns) {
      const start = Math.max(0, r.start - leadingTrim)
      const end = Math.min(trimmed.length, r.end - leadingTrim)
      if (end > start) {
        runs.push({ start, end, isEquation: true })
      }
    }

    const index = blocks.length
    blocks.push({
      id: `block-${index + 1}`,
      kind,
      text: trimmed,
      index,
      ...(runs.length > 0 ? { runs } : {}),
      ...(meta ? { meta } : {}),
    })
  }

  const cleanInline = (input: string, extractedFootnotes?: string[]): string => {
    let out = ''
    let i = 0

    while (i < input.length) {
      const ch = input[i]

      // Display math $$...$$
      if (ch === '$' && input[i + 1] === '$' && !isEscaped(input, i)) {
        const end = input.indexOf('$$', i + 2)
        if (end !== -1) {
          const math = input.slice(i + 2, end).trim()
          out += makeProtected(math)
          i = end + 2
          continue
        }
      }

      // Inline math $...$
      if (ch === '$' && !isEscaped(input, i)) {
        let j = i + 1
        let foundEnd = -1
        while (j < input.length) {
          if (input[j] === '$' && !isEscaped(input, j)) {
            foundEnd = j
            break
          }
          j++
        }
        if (foundEnd !== -1) {
          const math = input.slice(i + 1, foundEnd).trim()
          out += makeProtected(math)
          i = foundEnd + 1
          continue
        }
      }

      if (ch === '\\') {
        const next = input[i + 1]

        // \( ... \) and \[ ... \]
        if (next === '(') {
          const end = input.indexOf('\\)', i + 2)
          if (end !== -1) {
            out += makeProtected(input.slice(i + 2, end).trim())
            i = end + 2
            continue
          }
        }
        if (next === '[') {
          const end = input.indexOf('\\]', i + 2)
          if (end !== -1) {
            out += makeProtected(input.slice(i + 2, end).trim())
            i = end + 2
            continue
          }
        }

        // Escaped single-char symbols
        if (next === '%') {
          out += '%'
          i += 2
          continue
        }
        if (next === '_') {
          out += '_'
          i += 2
          continue
        }
        if (next === '&') {
          out += '&'
          i += 2
          continue
        }
        if (next === '$') {
          out += '$'
          i += 2
          continue
        }
        if (next === '#') {
          out += '#'
          i += 2
          continue
        }
        if (next === '{' || next === '}') {
          out += next
          i += 2
          continue
        }
        if (next === ',' || next === ' ') {
          out += ' '
          i += 2
          continue
        }
        if (next === '\\') {
          out += ' '
          i += 2
          if (input[i] === '[') {
            const brEnd = findMatchingBracket(input, i)
            if (brEnd !== -1) i = brEnd + 1
          }
          continue
        }

        // Command name \cmd
        const cmdMatch = /^\\([A-Za-z]+)(\*?)/.exec(input.slice(i))
        if (cmdMatch) {
          const cmd = cmdMatch[1]
          let cursor = i + cmdMatch[0].length

          if (cmd === 'par') {
            out += '\n\n'
            i = cursor
            continue
          }

          if (cmd === 'pm') {
            out += '±'
            i = cursor
            continue
          }

          if (cmd === 'item') {
            let after = skipWs(input, cursor)
            if (input[after] === '[') {
              const brEnd = findMatchingBracket(input, after)
              if (brEnd !== -1) after = brEnd + 1
            }
            out += '\n\n'
            i = after
            continue
          }

          if (STRIP_NOARG_COMMANDS.has(cmd)) {
            i = cursor
            continue
          }

          if (cmd === 'footnote' && extractedFootnotes) {
            const braceStart = skipWs(input, cursor)
            if (input[braceStart] === '{') {
              const braceEnd = findMatchingBrace(input, braceStart)
              if (braceEnd !== -1) {
                const fnRaw = input.slice(braceStart + 1, braceEnd)
                extractedFootnotes.push(cleanInline(fnRaw))
                cursor = braceEnd + 1
                // Avoid leaving a stray space before trailing punctuation
                if (
                  out.endsWith(' ') &&
                  cursor < input.length &&
                  /^[,.;:?!]/.test(input[cursor])
                ) {
                  out = out.slice(0, -1)
                }
                i = cursor
                continue
              }
            }
          }

          if (UNWRAP_COMMANDS.has(cmd)) {
            const braceStart = skipWs(input, cursor)
            if (input[braceStart] === '{') {
              const braceEnd = findMatchingBrace(input, braceStart)
              if (braceEnd !== -1) {
                out += cleanInline(input.slice(braceStart + 1, braceEnd), extractedFootnotes)
                i = braceEnd + 1
                continue
              }
            }
          }

          if (SIUNITX_COMMANDS.has(cmd)) {
            let pos = skipWs(input, cursor)
            if (input[pos] === '[') {
              const brEnd = findMatchingBracket(input, pos)
              if (brEnd !== -1) pos = skipWs(input, brEnd + 1)
            }
            if (input[pos] === '{') {
              const arg1End = findMatchingBrace(input, pos)
              if (arg1End !== -1) {
                const arg1 = input.slice(pos + 1, arg1End)
                let after = arg1End + 1
                if (cmd === 'SI' || cmd === 'qty') {
                  const pos2 = skipWs(input, after)
                  if (input[pos2] === '{') {
                    const arg2End = findMatchingBrace(input, pos2)
                    if (arg2End !== -1) {
                      const arg2 = input.slice(pos2 + 1, arg2End)
                      out += makeProtected(formatSiunitxReadable(cmd, arg1, arg2))
                      i = arg2End + 1
                      continue
                    }
                  }
                }
                out += makeProtected(formatSiunitxReadable(cmd, arg1))
                i = after
                continue
              }
            }
          }

          if (CITE_COMMANDS.has(cmd)) {
            let pos = skipWs(input, cursor)
            while (input[pos] === '[') {
              const brEnd = findMatchingBracket(input, pos)
              if (brEnd === -1) break
              pos = skipWs(input, brEnd + 1)
            }
            if (input[pos] === '{') {
              const braceEnd = findMatchingBrace(input, pos)
              if (braceEnd !== -1) {
                const keys = input.slice(pos + 1, braceEnd).trim()
                out += makeProtected(`[${keys}]`)
                i = braceEnd + 1
                continue
              }
            }
          }

          if (cmd === 'ref' || cmd === 'autoref' || cmd === 'eqref') {
            const braceStart = skipWs(input, cursor)
            if (input[braceStart] === '{') {
              const braceEnd = findMatchingBrace(input, braceStart)
              if (braceEnd !== -1) {
                const key = input.slice(braceStart + 1, braceEnd).trim()
                const entry = labelMap.get(key)
                if (entry) {
                  if (cmd === 'eqref') {
                    out += `(${entry.number})`
                  } else if (cmd === 'autoref') {
                    if (PRECEDING_REF_WORD_REGEX.test(out)) {
                      out += String(entry.number)
                    } else {
                      out += `${getKindPrefix(entry.kind)} ${entry.number}`
                    }
                  } else {
                    out += String(entry.number)
                  }
                } else {
                  out += makeProtected(key)
                }
                i = braceEnd + 1
                continue
              }
            }
          }

          if (STRIP_ARG_COMMANDS.has(cmd)) {
            let pos = skipWs(input, cursor)
            if (input[pos] === '[') {
              const brEnd = findMatchingBracket(input, pos)
              if (brEnd !== -1) pos = skipWs(input, brEnd + 1)
            }
            if (input[pos] === '{') {
              const braceEnd = findMatchingBrace(input, pos)
              if (braceEnd !== -1) {
                i = braceEnd + 1
                continue
              }
            }
          }
        }
      }

      if (ch === '~') {
        out += ' '
        i++
        continue
      }

      if (ch === '-' && input[i + 1] === '-' && input[i + 2] === '-') {
        out += '—'
        i += 3
        continue
      }

      if (ch === '-' && input[i + 1] === '-') {
        out += '–'
        i += 2
        continue
      }

      out += ch
      i++
    }

    return out
  }

  const flushParagraphBuffer = (buffer: string) => {
    if (!buffer.trim()) return
    const extractedFootnotes: string[] = []
    const cleaned = cleanInline(buffer, extractedFootnotes)

    const paragraphs = cleaned.split(/\n[ \t]*\n+/)
    for (const para of paragraphs) {
      const collapsed = para.replace(/[ \t]*\n[ \t]*/g, ' ').replace(/[ \t]+$/g, '')
      materializeBlock(collapsed, 'body')
    }

    for (const fnText of extractedFootnotes) {
      const collapsedFn = fnText.replace(/[ \t]*\n[ \t]*/g, ' ').trim()
      materializeBlock(collapsedFn, 'footnote')
    }
  }

  // Main structural pass over document body
  let figureCounter = 0
  let tableCounter = 0
  let equationCounter = 0
  let buffer = ''
  let pos = 0

  while (pos < body.length) {
    // Skip math spans so \begin{...} inside math isn't misread
    if (body[pos] === '$' && !isEscaped(body, pos)) {
      if (body[pos + 1] === '$') {
        const end = body.indexOf('$$', pos + 2)
        if (end !== -1) {
          buffer += body.slice(pos, end + 2)
          pos = end + 2
          continue
        }
      } else {
        let j = pos + 1
        while (j < body.length && !(body[j] === '$' && !isEscaped(body, j))) {
          j++
        }
        if (j < body.length) {
          buffer += body.slice(pos, j + 1)
          pos = j + 1
          continue
        }
      }
    }

    // \[ ... \] display math
    if (body[pos] === '\\' && body[pos + 1] === '[') {
      const end = body.indexOf('\\]', pos + 2)
      if (end !== -1) {
        flushParagraphBuffer(buffer)
        buffer = ''
        const inner = body.slice(pos + 2, end).trim()
        materializeBlock(makeProtected(inner), 'body')
        pos = end + 2
        continue
      }
    }

    // \begin{...}
    if (body.startsWith('\\begin{', pos)) {
      const nameEnd = body.indexOf('}', pos + 7)
      if (nameEnd !== -1) {
        const envName = body.slice(pos + 7, nameEnd)
        const contentStart = nameEnd + 1
        const contentEnd = findEnvironmentEnd(body, contentStart, envName)

        if (contentEnd !== -1) {
          const endTagLen = `\\end{${envName}}`.length
          const envInner = body.slice(contentStart, contentEnd)

          if (
            envName === 'equation' ||
            envName === 'equation*' ||
            envName === 'align' ||
            envName === 'align*' ||
            envName === 'eqnarray' ||
            envName === 'eqnarray*'
          ) {
            flushParagraphBuffer(buffer)
            buffer = ''
            const isStarred = envName.endsWith('*')
            const hasLabel = /\\label\{/.test(envInner)
            let eqSuffix = ''
            if (!isStarred || hasLabel) {
              equationCounter++
              eqSuffix = ` (${equationCounter})`
            }
            const cleanMath = envInner.replace(/\\label\{[^}]+\}/g, '').trim()
            materializeBlock(`${makeProtected(cleanMath)}${eqSuffix}`, 'body')
            pos = contentEnd + endTagLen
            continue
          }

          if (envName === 'figure' || envName === 'figure*' || envName === 'table' || envName === 'table*') {
            flushParagraphBuffer(buffer)
            buffer = ''
            const isFigure = envName.startsWith('figure')
            const num = isFigure ? ++figureCounter : ++tableCounter
            const labelPrefix = isFigure ? `Figura ${num}` : `Tabela ${num}`

            const capMatch = /\\caption\b/.exec(envInner)
            if (capMatch) {
              let capPos = skipWs(envInner, capMatch.index + capMatch[0].length)
              if (envInner[capPos] === '[') {
                const brEnd = findMatchingBracket(envInner, capPos)
                if (brEnd !== -1) capPos = skipWs(envInner, brEnd + 1)
              }
              if (envInner[capPos] === '{') {
                const braceEnd = findMatchingBrace(envInner, capPos)
                if (braceEnd !== -1) {
                  const capRaw = envInner.slice(capPos + 1, braceEnd)
                  const capCleaned = cleanInline(capRaw)
                    .replace(/[ \t]*\n[ \t]*/g, ' ')
                    .trim()
                  const finalCaption = CAPTION_PREFIX_REGEX.test(capCleaned)
                    ? capCleaned
                    : `${labelPrefix} - ${capCleaned}`
                  materializeBlock(finalCaption, 'caption')
                }
              }
            }

            pos = contentEnd + endTagLen
            continue
          }

          if (envName === 'thebibliography') {
            flushParagraphBuffer(buffer)
            buffer = ''
            materializeBlock('Referências', 'heading', { headingLevel: 1 })

            let bibPos = skipWs(envInner, 0)
            if (envInner[bibPos] === '{') {
              const widthEnd = findMatchingBrace(envInner, bibPos)
              if (widthEnd !== -1) bibPos = widthEnd + 1
            }

            const bibBody = envInner.slice(bibPos)
            const parts = bibBody.split(/\\bibitem(?:\[[^\]]*\])?\{[^}]+\}/)
            for (const part of parts) {
              const cleanedRef = cleanInline(part)
                .replace(/[ \t]*\n[ \t]*/g, ' ')
                .trim()
              if (cleanedRef) {
                materializeBlock(cleanedRef, 'body')
              }
            }

            pos = contentEnd + endTagLen
            continue
          }

          if (
            envName === 'itemize' ||
            envName === 'enumerate' ||
            envName === 'center' ||
            envName === 'abstract' ||
            envName === 'quote' ||
            envName === 'minipage'
          ) {
            flushParagraphBuffer(buffer)
            buffer = ''
            flushParagraphBuffer(envInner)
            pos = contentEnd + endTagLen
            continue
          }
        }
      }
    }

    // \chapter / \section / \subsection / \subsubsection
    const secMatch = /^\\(chapter|section|subsection|subsubsection)\*?/.exec(
      body.slice(pos),
    )
    if (secMatch) {
      let secPos = skipWs(body, pos + secMatch[0].length)
      if (body[secPos] === '[') {
        const brEnd = findMatchingBracket(body, secPos)
        if (brEnd !== -1) secPos = skipWs(body, brEnd + 1)
      }
      if (body[secPos] === '{') {
        const braceEnd = findMatchingBrace(body, secPos)
        if (braceEnd !== -1) {
          flushParagraphBuffer(buffer)
          buffer = ''
          const titleRaw = body.slice(secPos + 1, braceEnd)
          const titleCleaned = cleanInline(titleRaw)
            .replace(/[ \t]*\n[ \t]*/g, ' ')
            .trim()
          materializeBlock(titleCleaned, 'heading', {
            headingLevel: SECTION_HEADING_LEVELS[secMatch[1]] ?? 1,
          })
          pos = braceEnd + 1
          continue
        }
      }
    }

    buffer += body[pos]
    pos++
  }

  flushParagraphBuffer(buffer)

  return {
    sourceName: fileName,
    format: 'tex',
    blocks,
    rawText: source,
  }
}
