export type BlockKind =
  | 'body'
  | 'heading'
  | 'caption'
  | 'table-cell'
  | 'footnote'

export type DocumentFormat = 'plain-text' | 'docx' | 'tex'

export interface DocumentBlockMeta {
  lineStart?: number
  lineEnd?: number
  headingLevel?: number
  tableIndex?: number
  rowIndex?: number
  colIndex?: number
}

export interface BlockRun {
  start: number
  end: number
  script?: 'sub' | 'sup'
  isEquation?: boolean
}

export interface DocumentBlock {
  id: string
  kind: BlockKind
  text: string
  index: number
  docxParagraphIndex?: number
  runs?: BlockRun[]
  meta?: DocumentBlockMeta
}

export interface ParsedDocument {
  sourceName: string
  format: DocumentFormat
  blocks: DocumentBlock[]
  rawText?: string
  metadata?: Record<string, string>
}

export type MaskCategory =
  | 'equation'
  | 'quote'
  | 'standard'
  | 'alloy-material'
  | 'chemistry'
  | 'computing'
  | 'bio-health'
  | 'doi'
  | 'url'
  | 'equipment'
  | 'sample-code'
  | 'section-number'
  | 'date'
  | 'software-version'
  | 'ignored-term'

export interface ProtectedSpan {
  start: number
  end: number
  text: string
  category: MaskCategory
  reason?: string
}

export type IssueSeverity = 'error' | 'warning' | 'info'

export type IssueCategory =
  | 'si-units'
  | 'decimals'
  | 'uncertainty'
  | 'cross-ref'
  | 'typography'
  | 'acronyms'
  | 'hygiene'
  | 'formatting'
  | 'terminology'
  | 'citations'
  | 'structure'

export interface LintIssue {
  id: string
  ruleId: string
  code?: string
  category: IssueCategory
  severity: IssueSeverity
  blockId: string
  start: number
  end: number
  matchedText: string
  suggestion?: string
  message: string
  contextExcerpt: string
  standardRef: string
  ignorableTerm?: string
}

export type RangeStyle = 'en-dash' | 'word' | 'hyphen' | 'any'

export type AuditPresetId =
  | 'abnt'
  | 'ieee'
  | 'nature-elsevier'
  | 'iso-es'
  | 'custom'

export type AuditLanguage = 'pt-BR' | 'en-US' | 'es-ES'

export interface EnabledRulesConfig {
  siUnits: boolean
  decimals: boolean
  uncertainty: boolean
  crossRef: boolean
  typography: boolean
  acronyms: boolean
  hygiene: boolean
  citations: boolean
}

export interface DomainProfilesConfig {
  materials: boolean
  chemistry: boolean
  computing: boolean
  bioHealth: boolean
}

export interface AuditConfig {
  preset: AuditPresetId
  language: AuditLanguage
  celsiusSpace: 'with-space' | 'no-space'
  percentSpace: 'with-space' | 'no-space'
  angleDegreeSpace: 'no-space' | 'with-space'
  enforceMultiplicationSign: boolean
  preferredRangeStyle: RangeStyle
  ignoreReferencesSection: boolean
  ignoreDirectQuotes: boolean
  ignoreFootnotes: boolean
  ignoreTables: boolean
  enabledRules: EnabledRulesConfig
  domainProfiles: DomainProfilesConfig
  ignoredTerms: string[]
}

export const DEFAULT_ENABLED_RULES: EnabledRulesConfig = {
  siUnits: true,
  decimals: true,
  uncertainty: true,
  crossRef: true,
  typography: true,
  acronyms: true,
  hygiene: true,
  citations: true,
}

export const DEFAULT_DOMAIN_PROFILES: DomainProfilesConfig = {
  materials: true,
  chemistry: true,
  computing: true,
  bioHealth: true,
}

export const DEFAULT_AUDIT_CONFIG: AuditConfig = {
  preset: 'abnt',
  language: 'pt-BR',
  celsiusSpace: 'with-space',
  percentSpace: 'no-space',
  angleDegreeSpace: 'no-space',
  enforceMultiplicationSign: true,
  preferredRangeStyle: 'en-dash',
  ignoreReferencesSection: true,
  ignoreDirectQuotes: true,
  ignoreFootnotes: false,
  ignoreTables: false,
  enabledRules: { ...DEFAULT_ENABLED_RULES },
  domainProfiles: { ...DEFAULT_DOMAIN_PROFILES },
  ignoredTerms: [],
}

export interface AuditStats {
  totalBlocks: number
  auditedBlocks: number
  skippedReferencesBlocks: number
  skippedTableBlocks: number
  skippedFootnoteBlocks: number
}

export interface AuditExecutionResult {
  issues: LintIssue[]
  stats: AuditStats
}

export interface RuleContext {
  document: ParsedDocument
  block: DocumentBlock
  config: AuditConfig
  protectedSpans: readonly ProtectedSpan[]
  isMasked: (start: number, end?: number) => boolean
}

export interface BlockMaskInfo {
  block: DocumentBlock
  protectedSpans: readonly ProtectedSpan[]
  isMasked: (start: number, end?: number) => boolean
}

export interface DocumentRuleContext {
  document: ParsedDocument
  config: AuditConfig
  blocks: readonly BlockMaskInfo[]
  referenceBlocks: DocumentBlock[]
}

export interface AuditRule {
  id: string
  name: string
  description: string
  category: IssueCategory
  run?: (ctx: RuleContext) => LintIssue[]
  runDocument?: (ctx: DocumentRuleContext) => LintIssue[]
}
