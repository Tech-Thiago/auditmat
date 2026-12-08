import type { ProtectedSpan } from '../types'

const SEMVER_REGEX =
  /(?<![\p{L}0-9_.,])v?\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.]+)?(?![\p{L}0-9_.,])/gu

const IPV4_REGEX =
  /(?<![\p{L}0-9_.,])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?::\d{1,5})?(?![\p{L}0-9_.,])/gu

const HEX_CODE_REGEX =
  /(?<![\p{L}0-9_])(?:#[0-9A-Fa-f]{3,8}|0[xX][0-9A-Fa-f]+)(?![\p{L}0-9_])/gu

const COMPUTING_STANDARDS_REGEX =
  /(?<![\p{L}0-9_])(?:UTF-(?:8|16|32)|ASCII|ISO-8859-\d{1,2}|SHA-(?:1|256|384|512)|MD5|AES-(?:128|192|256)|RSA-\d{3,4}|HTTP\/[123](?:\.\d)?|TLS\s+\d\.\d|x86_64|amd64|arm64|aarch64|IEEE\s+754|IPv[46]|TCP\/IP|UDP\/IP)(?![\p{L}0-9_])/gu

const FILE_EXTENSION_REGEX =
  /(?:(?<![\p{L}0-9_])[\w-]+)?\.(?:docx|doc|xlsx|xls|pptx|pdf|csv|tsv|json|ya?ml|xml|toml|ini|env|py|ts|tsx|js|jsx|mjs|cjs|rs|go|java|cpp|hpp|c|h|cs|rb|php|sh|bat|ps1|sql|tex|bib|md|txt|log|png|jpe?g|svg|webp|gif|zip|tar\.gz|gz)(?![\p{L}0-9_])/giu

const PH_SCALE_REGEX =
  /(?<![\p{L}0-9_])(?:pH|pKa|pKb|pI)\s*(?:=|≈|~|:)?\s*\d+(?:[.,]\d+)?(?![\p{L}0-9_.,])/gu

const BIO_STATS_REGEX =
  /(?<![\p{L}0-9_])(?:[pP]\s*(?:[<≤>≥=]|<=|>=)\s*0[.,]\d+|R[²2]\s*=\s*\d+(?:[.,]\d+)?)(?![\p{L}0-9_.,])/gu

const CLINICAL_CODES_REGEX =
  /(?<![\p{L}0-9_])(?:CID-1[01](?:-[A-Z0-9]+)?|ICD-1[01](?:-[A-Z0-9]+)?|DSM-(?:IV|5(?:-TR)?)|IC50|EC50|LD50|HbA1c|COVID-19|SARS-CoV-2)(?![\p{L}0-9_])/gu

const BIO_UNITS_REGEX =
  /(?<![\p{L}0-9_])(?:\d+(?:[.,]\d+)?\s*)?(?:UFC\/mL|CFU\/mL|UI\/mL|IU\/mL|mmHg|cmH2O|cmH₂O|mEq\/L|mg\/dL|mmol\/L|μg\/mL|µg\/mL|ng\/mL|pg\/mL)(?![\p{L}0-9_])/gu

const DIRECT_QUOTES_REGEX = /"[^"\n]+"|“[^”\n]+”|«[^»\n]+»/gu

function collectMatches(
  text: string,
  regex: RegExp,
  category: ProtectedSpan['category'],
  reason: string,
): ProtectedSpan[] {
  const spans: ProtectedSpan[] = []
  regex.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    spans.push({
      start: match.index,
      end: match.index + match[0].length,
      text: match[0],
      category,
      reason,
    })
  }
  return spans
}

/**
 * Masks computing & software engineering tokens (semver, IPv4, hex, encodings, file extensions).
 */
export function maskComputingTokens(text: string): ProtectedSpan[] {
  return [
    ...collectMatches(text, SEMVER_REGEX, 'computing', 'Semantic version'),
    ...collectMatches(text, IPV4_REGEX, 'computing', 'IPv4 address'),
    ...collectMatches(text, HEX_CODE_REGEX, 'computing', 'Hexadecimal code'),
    ...collectMatches(text, COMPUTING_STANDARDS_REGEX, 'computing', 'Computing standard or encoding'),
    ...collectMatches(text, FILE_EXTENSION_REGEX, 'computing', 'File name or extension'),
  ]
}

/**
 * Masks biology, chemistry-bio, and health sciences tokens (pH, p-value, R², ICD/CID codes, bio units).
 */
export function maskBioHealthTokens(text: string): ProtectedSpan[] {
  return [
    ...collectMatches(text, PH_SCALE_REGEX, 'bio-health', 'pH or acidity scale'),
    ...collectMatches(text, BIO_STATS_REGEX, 'bio-health', 'Statistical indicator'),
    ...collectMatches(text, CLINICAL_CODES_REGEX, 'bio-health', 'Clinical classification or assay code'),
    ...collectMatches(text, BIO_UNITS_REGEX, 'bio-health', 'Biological/clinical unit'),
  ]
}

/**
 * Masks literal direct quotes enclosed in "...", “...”, or «...» within the same block.
 */
export function maskDirectQuotes(text: string): ProtectedSpan[] {
  return collectMatches(text, DIRECT_QUOTES_REGEX, 'quote', 'Direct quotation')
}
