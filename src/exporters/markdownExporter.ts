import type { IssueCategory, LintIssue } from '../core/types'
import { CATEGORY_LABELS, SEVERITY_LABELS, type ExportReportInput } from './types'

const ORDERED_CATEGORIES: readonly IssueCategory[] = [
  'si-units',
  'decimals',
  'uncertainty',
  'cross-ref',
  'typography',
  'acronyms',
  'hygiene',
  'citations',
  'formatting',
  'terminology',
  'structure',
]

export function exportToMarkdown(report: ExportReportInput): string {
  const errorCount = report.issues.filter((i) => i.severity === 'error').length
  const warningCount = report.issues.filter((i) => i.severity === 'warning').length

  const lines: string[] = [
    `# Relatório de Auditoria Técnica — ${report.fileName}`,
    '',
    `- **Data da auditoria:** ${report.auditedAt}`,
    `- **Tempo de execução:** ${report.durationMs} ms`,
    `- **Total de alertas:** ${report.issues.length} (${errorCount} erro(s) técnico(s), ${warningCount} sugestão(ões) de padronização)`,
    '',
  ]

  if (report.issues.length === 0) {
    lines.push('Nenhum problema técnico encontrado com as regras atuais.')
    return lines.join('\n')
  }

  const grouped = new Map<IssueCategory, LintIssue[]>()
  for (const issue of report.issues) {
    const list = grouped.get(issue.category) ?? []
    list.push(issue)
    grouped.set(issue.category, list)
  }

  for (const category of ORDERED_CATEGORIES) {
    const items = grouped.get(category)
    if (!items || items.length === 0) continue

    const label = CATEGORY_LABELS[category] ?? category
    lines.push(`## ${label} (${items.length})`)
    lines.push('')

    for (const issue of items) {
      const sevLabel = SEVERITY_LABELS[issue.severity] ?? issue.severity
      const suggestionPart = issue.suggestion
        ? ` -> Sugestão: \`${issue.suggestion}\``
        : ''
      lines.push(
        `- [ ] **[${sevLabel}]** \`${issue.matchedText}\`${suggestionPart} — ${issue.message} *(${issue.blockId} · ${issue.standardRef})*`,
      )
    }

    lines.push('')
  }

  return lines.join('\n').trimEnd()
}
