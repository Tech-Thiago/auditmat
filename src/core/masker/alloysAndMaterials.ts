import type { ProtectedSpan } from '../types'
import { PERIODIC_ELEMENTS } from './chemistry'

const POLYMERS_AND_COMPOSITES = [
  'UHMWPE',
  'PEUAPM',
  'PVC-HI',
  'PVC-U',
  'PVC-C',
  'PVC-P',
  'PVC',
  'PEAD',
  'PEBD',
  'PELBD',
  'HDPE',
  'LDPE',
  'LLDPE',
  'XLPE',
  'PEX',
  'PP-H',
  'PP-R',
  'PP',
  'HIPS',
  'EPS',
  'PS',
  'PC/ABS',
  'ABS',
  'SAN',
  'PMMA',
  'PETG',
  'PET',
  'PBT',
  'PC',
  'PA6,6',
  'PA66',
  'PA46',
  'PA12',
  'PA11',
  'PA6',
  'POM',
  'PTFE',
  'PVDF',
  'FEP',
  'PFA',
  'PEEK',
  'PEKK',
  'PEI',
  'PES',
  'PSU',
  'PPS',
  'PLLA',
  'PLGA',
  'PLA',
  'PGA',
  'PCL',
  'PHBV',
  'PHB',
  'PBAT',
  'TPU',
  'PU',
  'EVOH',
  'EVA',
  'PVOH',
  'PVA',
  'PAN',
  'PEG',
  'PEO',
  'PVP',
  'PDMS',
  'EPDM',
  'SBR',
  'FKM',
  'CFRP',
  'GFRP',
  'AFRP',
  'FRP',
  'PRFC',
  'PRFV',
]

const ALLOY_PATTERNS: readonly RegExp[] = [
  // Steels & UNS designations (e.g., SAE 1020, AISI 304L, AISI/SAE 4140, UNS S30400)
  /(?<![\p{L}0-9_])(?:AISI(?:\/SAE)?|SAE(?:\/AISI)?)\s+[A-Z]?\d{3,4}[A-Z]{0,2}(?:-\d+)?(?![\p{L}0-9_])/gu,
  /(?<![\p{L}0-9_])UNS\s+[A-Z]\d{5}(?![\p{L}0-9_])/gu,
  /(?<![\p{L}0-9_])(?:Superduplex\s+2507|Duplex\s+2205|304L|316L|317L|304H|316H|316Ti|17-4PH|15-5PH)(?![\p{L}0-9_])/gu,

  // Aluminum & Magnesium alloys (e.g., Al 6061-T6, AA 7075-T651, 6061-T6, AZ31B, AZ91D)
  /(?<![\p{L}0-9_])(?:Al|AA)\s*\d{3,4}[A-Z]?(?:-[TFHO]\d{1,4}[A-Z0-9]*)?(?![\p{L}0-9_])/gu,
  /(?<![\p{L}0-9_])[1-8]\d{3}-[TFHO]\d{1,4}[A-Z0-9]*(?![\p{L}0-9_])/gu,
  /(?<![\p{L}0-9_])(?:AZ31B|AZ91D|WE43|ZK60|AM60B)(?![\p{L}0-9_])/gu,

  // Superalloys (e.g., Inconel 718, Hastelloy C-276, Monel 400)
  /(?<![\p{L}0-9_])(?:Inconel\s+\d{3}[A-Z]?|Hastelloy\s+[A-Z]-?\d{1,4}[A-Z]?|Monel\s+[A-Z]?-?\d{3}|Stellite\s+\d+|Nimonic\s+\d+|Maraging\s+\d{3})(?![\p{L}0-9_])/gu,

  // Polymers & composites with optional reinforcement suffix (e.g., PVC-U, PEAD, UHMWPE, PA66-GF30)
  new RegExp(
    `(?<![\\p{L}0-9_])(?:${POLYMERS_AND_COMPOSITES.join('|')})(?:-(?:GF|CF|MD|TD|GB)\\d{1,2})?(?![\\p{L}0-9_])`,
    'gu',
  ),
]

// Composition-based alloys (e.g., Ti-6Al-4V, Ti-6Al-4V ELI, Co-28Cr-6Mo, Al-7Si-0.3Mg, Ni-20Cr)
const COMPOSITION_ALLOY_REGEX =
  /(?<![\p{L}0-9_])([A-Z][a-z]?)(?:-\d+(?:[.,]\d+)?[A-Z][a-z]?)+(?:\s+ELI)?(?![\p{L}0-9_])/gu

const ELEMENT_TOKEN_REGEX = /([A-Z][a-z]?)/g

function collectCompositionAlloys(text: string): ProtectedSpan[] {
  const spans: ProtectedSpan[] = []
  COMPOSITION_ALLOY_REGEX.lastIndex = 0

  let match: RegExpExecArray | null
  while ((match = COMPOSITION_ALLOY_REGEX.exec(text)) !== null) {
    const token = match[0]
    const core = token.replace(/\s+ELI$/, '')
    const elements = core.match(ELEMENT_TOKEN_REGEX) ?? []
    if (elements.length >= 2 && elements.every((el) => PERIODIC_ELEMENTS.has(el))) {
      spans.push({
        start: match.index,
        end: match.index + token.length,
        text: token,
        category: 'alloy-material',
        reason: 'Composition-based alloy designation',
      })
    }
  }

  return spans
}

/**
 * Maps metallic alloys, superalloys, polymers, and composite designations to protected spans.
 */
export function maskAlloysAndMaterials(text: string): ProtectedSpan[] {
  const spans: ProtectedSpan[] = []

  for (const regex of ALLOY_PATTERNS) {
    regex.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = regex.exec(text)) !== null) {
      spans.push({
        start: match.index,
        end: match.index + match[0].length,
        text: match[0],
        category: 'alloy-material',
        reason: 'Alloy, polymer, or material designation',
      })
    }
  }

  spans.push(...collectCompositionAlloys(text))

  return spans
}
