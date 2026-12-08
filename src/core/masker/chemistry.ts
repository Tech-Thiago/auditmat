import type { ProtectedSpan } from '../types'

/**
 * Complete set of all 118 IUPAC periodic table element symbols.
 */
export const PERIODIC_ELEMENTS: ReadonlySet<string> = new Set([
  'H', 'He',
  'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne',
  'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar',
  'K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr',
  'Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe',
  'Cs', 'Ba', 'La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu',
  'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn',
  'Fr', 'Ra', 'Ac', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es', 'Fm', 'Md', 'No', 'Lr',
  'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og',
])

const HOMONUCLEAR_WHITELIST = new Set([
  'H2', 'N2', 'O2', 'F2', 'Cl2', 'Br2', 'I2', 'O3', 'P4', 'S8',
  'H₂', 'N₂', 'O₂', 'F₂', 'Cl₂', 'Br₂', 'I₂', 'O₃', 'P₄', 'S₈',
])

const SAFE_BINARY_ALL_CAPS = new Set(['CO', 'BN', 'WC', 'VC', 'HF', 'CN'])

const NON_CHEMISTRY_HOMOGRAPHS = new Set(['KPa'])

const CANDIDATE_FORMULA_REGEX =
  /(?<![\p{L}0-9_])[A-Z](?:[A-Za-z0-9₀-₉·•]|\([A-Za-z0-9₀-₉()]+\))*(?![\p{L}0-9_])/gu

interface FormulaParseResult {
  valid: boolean
  elementCount: number
  hasDigits: boolean
  hasTwoLetterElement: boolean
}

function isDigitChar(ch: string): boolean {
  return (ch >= '0' && ch <= '9') || (ch >= '₀' && ch <= '₉')
}

function parseFormulaSegment(
  segment: string,
): { valid: boolean; elements: string[]; hasDigits: boolean; hasTwoLetterElement: boolean } {
  const elements: string[] = []
  let hasDigits = false
  let hasTwoLetterElement = false
  let i = 0

  while (i < segment.length) {
    const ch = segment[i]

    if (ch === '(') {
      let depth = 1
      let j = i + 1
      while (j < segment.length && depth > 0) {
        if (segment[j] === '(') depth++
        else if (segment[j] === ')') depth--
        j++
      }
      if (depth !== 0) {
        return { valid: false, elements: [], hasDigits: false, hasTwoLetterElement: false }
      }
      const inner = segment.slice(i + 1, j - 1)
      if (inner.length === 0) {
        return { valid: false, elements: [], hasDigits: false, hasTwoLetterElement: false }
      }
      const innerParsed = parseFormulaSegment(inner)
      if (!innerParsed.valid) {
        return { valid: false, elements: [], hasDigits: false, hasTwoLetterElement: false }
      }
      elements.push(...innerParsed.elements)
      if (innerParsed.hasDigits) hasDigits = true
      if (innerParsed.hasTwoLetterElement) hasTwoLetterElement = true

      i = j
      while (i < segment.length && isDigitChar(segment[i])) {
        hasDigits = true
        i++
      }
      continue
    }

    if (ch >= 'A' && ch <= 'Z') {
      const twoLetter = i + 1 < segment.length ? segment.slice(i, i + 2) : ''
      if (
        twoLetter.length === 2 &&
        twoLetter[1] >= 'a' &&
        twoLetter[1] <= 'z' &&
        PERIODIC_ELEMENTS.has(twoLetter)
      ) {
        elements.push(twoLetter)
        hasTwoLetterElement = true
        i += 2
      } else if (PERIODIC_ELEMENTS.has(ch)) {
        elements.push(ch)
        i += 1
      } else {
        return { valid: false, elements: [], hasDigits: false, hasTwoLetterElement: false }
      }

      // Optional stoichiometric count (digits, or decimal like 0.5 / 1.5? keep integer/subscript counts)
      while (i < segment.length && isDigitChar(segment[i])) {
        hasDigits = true
        i++
      }
      continue
    }

    return { valid: false, elements: [], hasDigits: false, hasTwoLetterElement: false }
  }

  return {
    valid: elements.length > 0,
    elements,
    hasDigits,
    hasTwoLetterElement,
  }
}

function parseChemicalFormula(token: string): FormulaParseResult {
  const parts = token.split(/[·•]/)
  let totalElements = 0
  let hasDigits = false
  let hasTwoLetterElement = false

  for (let idx = 0; idx < parts.length; idx++) {
    let part = parts[idx]
    if (part.length === 0) {
      return { valid: false, elementCount: 0, hasDigits: false, hasTwoLetterElement: false }
    }

    // Hydrate prefix stoichiometry after dot (e.g., 5H2O in CuSO4·5H2O)
    if (idx > 0) {
      let leadDigits = 0
      while (leadDigits < part.length && isDigitChar(part[leadDigits])) {
        hasDigits = true
        leadDigits++
      }
      part = part.slice(leadDigits)
      if (part.length === 0) {
        return { valid: false, elementCount: 0, hasDigits: false, hasTwoLetterElement: false }
      }
    }

    const parsed = parseFormulaSegment(part)
    if (!parsed.valid) {
      return { valid: false, elementCount: 0, hasDigits: false, hasTwoLetterElement: false }
    }

    totalElements += parsed.elements.length
    if (parsed.hasDigits) hasDigits = true
    if (parsed.hasTwoLetterElement) hasTwoLetterElement = true
  }

  return {
    valid: totalElements > 0,
    elementCount: totalElements,
    hasDigits,
    hasTwoLetterElement,
  }
}

function isLikelyChemicalFormula(token: string, parsed: FormulaParseResult): boolean {
  if (!parsed.valid || NON_CHEMISTRY_HOMOGRAPHS.has(token)) return false

  if (parsed.elementCount >= 2 && parsed.hasDigits) {
    return true
  }

  if (HOMONUCLEAR_WHITELIST.has(token)) {
    return true
  }

  if (parsed.elementCount >= 2 && !parsed.hasDigits && parsed.hasTwoLetterElement) {
    return true
  }

  if (SAFE_BINARY_ALL_CAPS.has(token)) {
    return true
  }

  return false
}

/**
 * Identifies and masks chemical formulas and crystalline/intermetallic phases
 * (e.g., Al2O3, Fe3O4, SiO2, ZnO, TiO2, Fe3C, Ca(OH)2, CuSO4·5H2O)
 * while validating every atom against the IUPAC periodic table to avoid false positives.
 */
export function maskChemistry(text: string): ProtectedSpan[] {
  const spans: ProtectedSpan[] = []
  CANDIDATE_FORMULA_REGEX.lastIndex = 0

  let match: RegExpExecArray | null
  while ((match = CANDIDATE_FORMULA_REGEX.exec(text)) !== null) {
    const token = match[0]
    const parsed = parseChemicalFormula(token)
    if (isLikelyChemicalFormula(token, parsed)) {
      spans.push({
        start: match.index,
        end: match.index + token.length,
        text: token,
        category: 'chemistry',
        reason: 'Chemical formula or phase',
      })
    }
  }

  return spans
}
