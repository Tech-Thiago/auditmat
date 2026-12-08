import type { AuditConfig, BlockRun, MaskCategory, ProtectedSpan } from '../types'
import { maskAlloysAndMaterials } from './alloysAndMaterials'
import { maskChemistry } from './chemistry'
import {
  maskBioHealthTokens,
  maskComputingTokens,
  maskDirectQuotes,
} from './computingAndBio'
import { maskStandards } from './standards'
import { maskTechnicalTokens } from './technicalTokens'

const CATEGORY_PRIORITY: Record<MaskCategory, number> = {
  equation: 15,
  quote: 14,
  url: 13,
  doi: 12,
  'ignored-term': 11,
  standard: 10,
  date: 9,
  'software-version': 8,
  'section-number': 7,
  computing: 6,
  'bio-health': 5,
  'alloy-material': 4,
  chemistry: 3,
  equipment: 2,
  'sample-code': 1,
}

/**
 * Runs all active whitelist maskers on a block's text and returns sorted, deduplicated protected spans.
 */
export function maskBlock(
  text: string,
  config: AuditConfig,
  runs?: readonly BlockRun[],
): ProtectedSpan[] {
  const rawSpans: ProtectedSpan[] = [
    ...maskStandards(text),
    ...maskTechnicalTokens(text, config.ignoredTerms),
  ]

  if (config.ignoreDirectQuotes) {
    rawSpans.push(...maskDirectQuotes(text))
  }

  if (config.domainProfiles.materials) {
    rawSpans.push(...maskAlloysAndMaterials(text))
  }

  if (config.domainProfiles.chemistry) {
    rawSpans.push(...maskChemistry(text))
  }

  if (config.domainProfiles.computing) {
    rawSpans.push(...maskComputingTokens(text))
  }

  if (config.domainProfiles.bioHealth) {
    rawSpans.push(...maskBioHealthTokens(text))
  }

  if (runs) {
    for (const run of runs) {
      if (run.isEquation && run.end > run.start && run.start >= 0 && run.end <= text.length) {
        rawSpans.push({
          start: run.start,
          end: run.end,
          text: text.slice(run.start, run.end),
          category: 'equation',
          reason: 'Native Word equation (OMML)',
        })
      }
    }
  }

  rawSpans.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start
    const lenDiff = b.end - b.start - (a.end - a.start)
    if (lenDiff !== 0) return lenDiff
    return CATEGORY_PRIORITY[b.category] - CATEGORY_PRIORITY[a.category]
  })

  const deduped: ProtectedSpan[] = []
  for (const span of rawSpans) {
    const containedInExisting = deduped.some(
      (existing) => existing.start <= span.start && existing.end >= span.end,
    )
    if (!containedInExisting) {
      deduped.push(span)
    }
  }

  return deduped
}

/**
 * Returns a predicate that checks whether a character range [start, end)
 * overlaps with any protected span.
 */
export function createIsMasked(
  spans: readonly ProtectedSpan[],
): (start: number, end?: number) => boolean {
  return (start: number, end?: number): boolean => {
    const rangeEnd = end !== undefined && end > start ? end : start + 1
    for (const span of spans) {
      if (span.start >= rangeEnd) break
      if (start < span.end && rangeEnd > span.start) {
        return true
      }
    }
    return false
  }
}

export { maskAlloysAndMaterials } from './alloysAndMaterials'
export { maskChemistry, PERIODIC_ELEMENTS } from './chemistry'
export {
  maskBioHealthTokens,
  maskComputingTokens,
  maskDirectQuotes,
} from './computingAndBio'
export { maskStandards } from './standards'
export { maskTechnicalTokens } from './technicalTokens'
