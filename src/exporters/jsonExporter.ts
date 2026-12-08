import type { IssueCategory, IssueSeverity } from '../core/types'
import type { ExportReportInput } from './types'

export function exportToJson(report: ExportReportInput): string {
  const bySeverity: Record<IssueSeverity, number> = {
    error: 0,
    warning: 0,
    info: 0,
  }
  const byCategory: Partial<Record<IssueCategory, number>> = {}

  for (const issue of report.issues) {
    bySeverity[issue.severity] = (bySeverity[issue.severity] ?? 0) + 1
    byCategory[issue.category] = (byCategory[issue.category] ?? 0) + 1
  }

  const payload = {
    fileName: report.fileName,
    auditedAt: report.auditedAt,
    durationMs: report.durationMs,
    config: report.config,
    summary: {
      total: report.issues.length,
      bySeverity,
      byCategory,
    },
    issues: report.issues,
  }

  return JSON.stringify(payload, null, 2)
}
