import type {
  AuditConfig,
  IssueCategory,
  IssueSeverity,
  LintIssue,
} from '../core/types'

export interface ExportReportInput {
  fileName: string
  auditedAt: string
  durationMs: number
  config: AuditConfig
  issues: readonly LintIssue[]
}

export const CATEGORY_LABELS: Record<IssueCategory, string> = {
  'si-units': 'Unidades SI',
  decimals: 'Decimais',
  uncertainty: 'Incertezas',
  'cross-ref': 'Referências',
  typography: 'Tipografia',
  acronyms: 'Siglas',
  hygiene: 'Higiene textual',
  formatting: 'Formatação',
  terminology: 'Terminologia',
  citations: 'Citações',
  structure: 'Estrutura',
}

export const SEVERITY_LABELS: Record<IssueSeverity, string> = {
  error: 'Erro técnico',
  warning: 'Padronização',
  info: 'Informativo',
}
