import { CATEGORY_LABELS, SEVERITY_LABELS, type ExportReportInput } from './types'

const CSV_HEADER = [
  'Severidade',
  'Categoria',
  'Regra',
  'Norma de Referência',
  'Bloco',
  'Trecho',
  'Sugestão',
  'Explicação',
]

function escapeCsvCell(value: string): string {
  if (/[;"\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export function exportToCsv(report: ExportReportInput): string {
  const rows: string[] = [CSV_HEADER.map(escapeCsvCell).join(';')]

  for (const issue of report.issues) {
    const cells = [
      SEVERITY_LABELS[issue.severity] ?? issue.severity,
      CATEGORY_LABELS[issue.category] ?? issue.category,
      issue.code ?? issue.ruleId,
      issue.standardRef,
      issue.blockId,
      issue.matchedText,
      issue.suggestion ?? '',
      issue.message,
    ]
    rows.push(cells.map(escapeCsvCell).join(';'))
  }

  return `\uFEFF${rows.join('\r\n')}`
}
