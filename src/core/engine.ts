import { createIsMasked, maskBlock } from './masker'
import { acronymsRule } from './rules/acronyms'
import { citationsRule } from './rules/citations'
import { crossReferencesRule } from './rules/crossReferences'
import { decimalConsistencyRule } from './rules/decimalConsistency'
import { significantFiguresRule } from './rules/significantFigures'
import { siUnitsRule } from './rules/siUnits'
import { structuralHygieneRule } from './rules/structuralHygiene'
import { typographyRule } from './rules/typography'
import type {
  AuditConfig,
  AuditExecutionResult,
  AuditRule,
  AuditStats,
  BlockMaskInfo,
  DocumentBlock,
  LintIssue,
  ParsedDocument,
} from './types'

export const DEFAULT_RULES: readonly AuditRule[] = [
  siUnitsRule,
  decimalConsistencyRule,
  significantFiguresRule,
  crossReferencesRule,
  typographyRule,
  acronymsRule,
  structuralHygieneRule,
  citationsRule,
]

const REFERENCES_TITLES = new Set([
  'referências',
  'referencias',
  'referências bibliográficas',
  'referencias bibliográficas',
  'referências bibliograficas',
  'referencias bibliograficas',
  'bibliografia',
  'bibliografía',
  'references',
  'bibliography',
  'works cited',
])

const POST_TEXT_RESUME_REGEX =
  /^(?:apêndice|apêndices|apéndice|apéndices|anexo|anexos|appendix|appendices|annex|annexes|supplementary\s+material|material\s+suplementar)\b/i

function normalizeSectionTitle(text: string): string {
  return text
    .trim()
    .replace(/^#{1,6}\s+/, '')
    .replace(/^(?:[IVXLCDM]+|\d+(?:\.\d+)*)[.)-]?\s+/i, '')
    .replace(/[:.\s]+$/, '')
    .toLowerCase()
}

function isStandaloneSectionCandidate(block: DocumentBlock): boolean {
  if (block.kind === 'heading') return true
  if (block.kind !== 'body') return false
  const trimmed = block.text.trim()
  return trimmed.length > 0 && trimmed.length <= 80 && !trimmed.includes('\n')
}

function isReferencesHeading(block: DocumentBlock): boolean {
  if (!isStandaloneSectionCandidate(block)) return false
  const normalized = normalizeSectionTitle(block.text)
  return REFERENCES_TITLES.has(normalized)
}

function isPostTextResumeHeading(block: DocumentBlock): boolean {
  if (!isStandaloneSectionCandidate(block)) return false
  const normalized = normalizeSectionTitle(block.text)
  return POST_TEXT_RESUME_REGEX.test(normalized)
}

function isRuleEnabled(ruleId: string, config: AuditConfig): boolean {
  switch (ruleId) {
    case 'si-units':
      return config.enabledRules.siUnits
    case 'decimal-consistency':
      return config.enabledRules.decimals
    case 'significant-figures':
      return config.enabledRules.uncertainty
    case 'cross-references':
      return config.enabledRules.crossRef
    case 'typography':
      return config.enabledRules.typography
    case 'acronyms':
      return config.enabledRules.acronyms
    case 'structural-hygiene':
      return config.enabledRules.hygiene
    case 'citations':
      return config.enabledRules.citations
    default:
      return true
  }
}

/**
 * Audits a parsed document deterministically and returns both issues and execution stats
 * (including skipped blocks in References, tables, or footnotes).
 */
export function auditDocumentDetailed(
  doc: ParsedDocument,
  config: AuditConfig,
  rules: readonly AuditRule[] = DEFAULT_RULES,
): AuditExecutionResult {
  const issues: LintIssue[] = []
  const blockIndexById = new Map<string, number>()
  const blockMaskInfos: BlockMaskInfo[] = []
  const referenceBlocks: DocumentBlock[] = []
  const referenceSectionBlockIds = new Set<string>()

  const stats: AuditStats = {
    totalBlocks: doc.blocks.length,
    auditedBlocks: 0,
    skippedReferencesBlocks: 0,
    skippedTableBlocks: 0,
    skippedFootnoteBlocks: 0,
  }

  let insideReferences = false

  for (const block of doc.blocks) {
    blockIndexById.set(block.id, block.index)

    if (!insideReferences && isReferencesHeading(block)) {
      insideReferences = true
      referenceSectionBlockIds.add(block.id)
      if (config.ignoreReferencesSection) {
        stats.skippedReferencesBlocks++
        continue
      }
    } else if (insideReferences) {
      if (isPostTextResumeHeading(block)) {
        insideReferences = false
      } else {
        referenceBlocks.push(block)
        referenceSectionBlockIds.add(block.id)
        if (config.ignoreReferencesSection) {
          stats.skippedReferencesBlocks++
          continue
        }
      }
    }

    if (config.ignoreTables && block.kind === 'table-cell') {
      stats.skippedTableBlocks++
      continue
    }

    if (config.ignoreFootnotes && block.kind === 'footnote') {
      stats.skippedFootnoteBlocks++
      continue
    }

    stats.auditedBlocks++
    const protectedSpans = maskBlock(block.text, config, block.runs)
    const isMasked = createIsMasked(protectedSpans)
    blockMaskInfos.push({ block, protectedSpans, isMasked })
  }

  const activeRules = rules.filter((rule) => isRuleEnabled(rule.id, config))
  const bodyBlocksForCitations = blockMaskInfos.filter(
    (info) => !referenceSectionBlockIds.has(info.block.id),
  )

  for (const rule of activeRules) {
    if (rule.runDocument) {
      issues.push(
        ...rule.runDocument({
          document: doc,
          config,
          blocks: rule.id === 'citations' ? bodyBlocksForCitations : blockMaskInfos,
          referenceBlocks,
        }),
      )
    }

    if (rule.run) {
      for (const info of blockMaskInfos) {
        issues.push(
          ...rule.run({
            document: doc,
            block: info.block,
            config,
            protectedSpans: info.protectedSpans,
            isMasked: info.isMasked,
          }),
        )
      }
    }
  }

  issues.sort((a, b) => {
    const blockDiff =
      (blockIndexById.get(a.blockId) ?? 0) - (blockIndexById.get(b.blockId) ?? 0)
    if (blockDiff !== 0) return blockDiff
    if (a.start !== b.start) return a.start - b.start
    return a.end - b.end
  })

  return { issues, stats }
}

/**
 * Audits a parsed document deterministically using the masker whitelist
 * followed by all active block-level and document-level audit rules.
 */
export function auditDocument(
  doc: ParsedDocument,
  config: AuditConfig,
  rules: readonly AuditRule[] = DEFAULT_RULES,
): LintIssue[] {
  return auditDocumentDetailed(doc, config, rules).issues
}
