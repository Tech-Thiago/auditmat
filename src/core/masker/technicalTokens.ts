import type { ProtectedSpan } from '../types'

const URL_REGEX = /(?<![\p{L}0-9_])(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+/giu

const DOI_REGEX =
  /(?<![\p{L}0-9_])(?:(?:https?:\/\/(?:dx\.)?doi\.org\/)|doi:\s*)?10\.\d{4,9}\/[^\s<>"{}|\\^`[\]]+/giu

const EQUIPMENT_ACRONYMS = [
  'MEV-FEG',
  'MEV-EDS',
  'MEV-EBSD',
  'MEV',
  'MET-AR',
  'MET',
  'MFA',
  'FEG-SEM',
  'SEM-FEG',
  'FE-SEM',
  'SEM-EDS',
  'SEM-EBSD',
  'FIB-SEM',
  'SEM',
  'HRTEM',
  'STEM',
  'TEM',
  'AFM',
  'STM',
  'EBSD',
  'EDS',
  'EDX',
  'WDS',
  'FIB',
  'DRX',
  'XRD',
  'SAXS',
  'WAXS',
  'FRX',
  'XRF',
  'XPS',
  'FTIR-ATR',
  'ATR-FTIR',
  'FT-IR',
  'FTIR',
  'UV-Vis',
  'UV-VIS',
  'NMR',
  'RMN',
  'ICP-OES',
  'ICP-MS',
  'ICP-AES',
  'GD-OES',
  'AAS',
  'TGA',
  'DTG',
  'DTA',
  'DSC',
  'DMTA',
  'DMA',
  'TMA',
  'STA',
  'GPC',
  'HPLC',
  'GC-MS',
  'BET',
  'DLS',
  'SPS',
  'HIP',
  'PECVD',
  'PVD',
  'CVD',
  'ALD',
  'SLM',
  'LPBF',
  'EBM',
  'WAAM',
]

const EQUIPMENT_REGEX = new RegExp(
  `(?<![\\p{L}0-9_])(?:${EQUIPMENT_ACRONYMS.join('|')})(?![\\p{L}0-9_])`,
  'gu',
)

// Sample code patterns:
// 1. Keyword (case-insensitive) + strict alphanumeric code (e.g., "Amostra A1", "Corpo de prova CP-01", "Lote 04")
// Note: requires a letter prefix or # before digits, or at least one separator, OR standalone 1-4 digits only when preceded by Lote/Batch/Amostra #
const SAMPLE_KEYWORD_REGEX =
  /(?<![\p{L}0-9_])(?:[Aa]mostras?|[Ss]amples?|[Cc]orpos?\s+de\s+prova|[Ss]pecimens?|[Ll]otes?|[Bb]atch)\s+(?:[A-Z]{1,4}[-_]?\d{1,4}[A-Za-z0-9_-]*|#\d{1,4}(?:[-_][A-Za-z0-9]+)*)(?![\p{L}0-9_])/gu

// 2. Explicit sample prefixes (e.g., CP-01, CP01, AM-02, SP-12A, REF-01, CTRL-03)
const SAMPLE_PREFIX_CODE_REGEX =
  /(?<![\p{L}0-9_])(?:CP|AM|SP|SMP|REF|CTRL)[-_]?\d{1,4}[A-Z]?(?![\p{L}0-9_])/gu

// 3. Compact alphanumeric sample/specimen codes (e.g., M20, A1, B2, S03)
const COMPACT_SAMPLE_CODE_REGEX =
  /(?<![\p{L}0-9_])[A-Z]{1,3}[-_]?\d{1,4}(?:[-_][A-Za-z0-9]{1,4})?(?![\p{L}0-9_])/gu

// Dates: DD.MM.YYYY, DD/MM/YYYY, YYYY-MM-DD, YYYY.MM.DD
const DATE_REGEX =
  /(?<![\p{L}0-9_.,])(?:\d{2}[./]\d{2}[./]\d{4}|\d{4}[.-]\d{2}[.-]\d{2})(?![\p{L}0-9_])(?![.,]\d)/gu

// Software versions
const SOFTWARE_NAMES = [
  'HighScore\\s+Plus',
  'ImageJ',
  'Fiji',
  'Python',
  'MATLAB',
  'OriginPro',
  'Origin',
  'SolidWorks',
  'AutoCAD',
  'ANSYS',
  'Abaqus',
  'COMSOL',
  'Thermo-Calc',
  'JMatPro',
  'Pandat',
  'GSAS-II',
  'GSAS',
  'FullProf',
  'MAUD',
  'VESTA',
  'LAMMPS',
  'VASP',
  'OVITO',
  'ParaView',
  'Gwyddion',
  'CasaXPS',
  'OPUS',
  'OMNIC',
  'TRIOS',
  'Proteus',
  'Minitab',
  'SPSS',
  'RStudio',
  'Excel',
  'Word',
  'LaTeX',
  'LibreOffice',
  'Zotero',
  'Mendeley',
  'Windows',
  'Ubuntu',
  'macOS',
  'NumPy',
  'SciPy',
  'Pandas',
  'Matplotlib',
  'TensorFlow',
  'PyTorch',
]

const SOFTWARE_VERSION_REGEX = new RegExp(
  `(?<![\\p{L}0-9_])(?:${SOFTWARE_NAMES.join('|')})\\s+v?\\d+(?:\\.\\d+)+(?:[a-z]\\d*)?(?![\\p{L}0-9_])(?![.,]\\d)`,
  'giu',
)

const EXPLICIT_VERSION_REGEX =
  /(?<![\p{L}0-9_])(?:(?:vers[ãa]o|version|ver\.|rev\.|release)\s+v?\d+(?:\.\d+)+(?:[a-z]\d*)?|v\d+(?:\.\d+)+(?:[a-z]\d*)?)(?![\p{L}0-9_])(?![.,]\d)/giu

// Section numbers: keyword-prefixed ("Seção 2.1"), standalone multi-level ("3.2.1"), or markdown heading prefix ("## 2.1")
const SECTION_KEYWORD_REGEX =
  /(?<![\p{L}0-9_])(?:seç(?:ão|ões|ao)|subseç(?:ão|ões)|cap[íi]tulo|cap\.|itens?|anexo|ap[êe]ndice|sections?|subsections?|chapters?|ch\.)\s+\d+(?:\.\d+)+(?![\p{L}0-9_])(?![.,]\d)/giu

const MULTILEVEL_SECTION_REGEX =
  /(?<![\p{L}0-9_.,])\d{1,2}\.\d{1,2}\.\d{1,2}(?:\.\d{1,2})*(?![\p{L}0-9_])(?![.,]\d)/gu

const HEADING_SECTION_PREFIX_REGEX =
  /^#{1,6}\s+\d{1,2}(?:\.\d{1,2})+\.?(?=\s|$)/gmu

function trimTrailingPunctuation(raw: string): string {
  let result = raw.replace(/[.,;:!?]+$/, '')
  // Trim unmatched closing parentheses or brackets
  while (result.endsWith(')') || result.endsWith(']')) {
    const close = result[result.length - 1]
    const open = close === ')' ? '(' : '['
    const opens = result.split(open).length - 1
    const closes = result.split(close).length - 1
    if (closes > opens) {
      result = result.slice(0, -1).replace(/[.,;:!?]+$/, '')
    } else {
      break
    }
  }
  return result
}

function escapeRegex(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function isWordChar(ch: string): boolean {
  return /[\p{L}0-9_]/u.test(ch)
}

function collectRegexMatches(
  text: string,
  regex: RegExp,
  category: ProtectedSpan['category'],
  reason: string,
  trimPunct = false,
): ProtectedSpan[] {
  const spans: ProtectedSpan[] = []
  regex.lastIndex = 0

  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    const raw = match[0]
    const cleaned = trimPunct ? trimTrailingPunctuation(raw) : raw
    if (cleaned.length === 0) continue

    spans.push({
      start: match.index,
      end: match.index + cleaned.length,
      text: cleaned,
      category,
      reason,
    })
  }

  return spans
}

/**
 * Maps DOIs, URLs, characterization/processing equipment acronyms,
 * sample codes, and user-configured ignored terms to protected spans.
 */
export function maskTechnicalTokens(
  text: string,
  ignoredTerms: readonly string[] = [],
): ProtectedSpan[] {
  const spans: ProtectedSpan[] = []

  spans.push(
    ...collectRegexMatches(text, DOI_REGEX, 'doi', 'Digital Object Identifier (DOI)', true),
    ...collectRegexMatches(text, URL_REGEX, 'url', 'Web URL', true),
    ...collectRegexMatches(text, EQUIPMENT_REGEX, 'equipment', 'Characterization or processing equipment'),
    ...collectRegexMatches(text, SAMPLE_KEYWORD_REGEX, 'sample-code', 'Named sample or specimen code'),
    ...collectRegexMatches(text, SAMPLE_PREFIX_CODE_REGEX, 'sample-code', 'Sample identifier code'),
    ...collectRegexMatches(text, COMPACT_SAMPLE_CODE_REGEX, 'sample-code', 'Alphanumeric sample/grade code'),
    ...collectRegexMatches(text, DATE_REGEX, 'date', 'Calendar date'),
    ...collectRegexMatches(text, SOFTWARE_VERSION_REGEX, 'software-version', 'Software version'),
    ...collectRegexMatches(text, EXPLICIT_VERSION_REGEX, 'software-version', 'Explicit version string'),
    ...collectRegexMatches(text, SECTION_KEYWORD_REGEX, 'section-number', 'Section number reference'),
    ...collectRegexMatches(text, MULTILEVEL_SECTION_REGEX, 'section-number', 'Multi-level section number'),
    ...collectRegexMatches(text, HEADING_SECTION_PREFIX_REGEX, 'section-number', 'Heading section number'),
  )

  for (const rawTerm of ignoredTerms) {
    const term = rawTerm.trim()
    if (term.length === 0) continue

    const startBound = isWordChar(term[0]) ? '(?<![\\p{L}0-9_])' : ''
    const endBound = isWordChar(term[term.length - 1]) ? '(?![\\p{L}0-9_])' : ''
    const termRegex = new RegExp(`${startBound}${escapeRegex(term)}${endBound}`, 'giu')

    spans.push(
      ...collectRegexMatches(text, termRegex, 'ignored-term', 'User-ignored term'),
    )
  }

  return spans
}
