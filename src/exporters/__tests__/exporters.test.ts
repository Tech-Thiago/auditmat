import { describe, expect, it } from 'vitest'
import { DEFAULT_AUDIT_CONFIG, type LintIssue } from '../../core/types'
import { exportToCsv } from '../csvExporter'
import { exportToJson } from '../jsonExporter'
import { exportToMarkdown } from '../markdownExporter'
import type { ExportReportInput } from '../types'

const SAMPLE_ISSUES: LintIssue[] = [
  {
    id: 'block-1:si-missing-space:10:16',
    ruleId: 'si-units',
    code: 'si-missing-space',
    category: 'si-units',
    severity: 'error',
    blockId: 'block-1',
    start: 10,
    end: 16,
    matchedText: '480MPa',
    suggestion: '480 MPa',
    message: 'Insira um espaço entre o valor numérico e a unidade SI (480 MPa).',
    contextExcerpt: '...tensão de 480MPa na amostra...',
    standardRef: 'Inmetro / QGU · BIPM SI',
  },
  {
    id: 'block-2:typography-range-style:5:14',
    ruleId: 'typography',
    code: 'typography-range-style',
    category: 'typography',
    severity: 'warning',
    blockId: 'block-2',
    start: 5,
    end: 14,
    matchedText: '1100-1200',
    suggestion: '1100–1200',
    message: 'Para intervalos numéricos, utilize meia-risca "–" em vez de hífen.',
    contextExcerpt: '...entre 1100-1200 °C...',
    standardRef: 'ISO 80000-1 · Tipografia Técnica',
  },
  {
    id: 'block-3:cross-ref-orphan:table:1:0',
    ruleId: 'cross-references',
    code: 'cross-ref-orphan-caption',
    category: 'cross-ref',
    severity: 'warning',
    blockId: 'block-3',
    start: 0,
    end: 10,
    matchedText: 'Tabela 1 -',
    message: 'Legenda órfã: Tabela 1 foi definida, mas nunca é citada.',
    contextExcerpt: 'Tabela 1 - Composição...',
    standardRef: 'ABNT NBR 14724',
  },
  {
    id: 'block-4:acronym-undefined:DSC:0',
    ruleId: 'acronyms',
    code: 'acronym-undefined',
    category: 'acronyms',
    severity: 'warning',
    blockId: 'block-4',
    start: 0,
    end: 3,
    matchedText: 'DSC',
    ignorableTerm: 'DSC',
    message: 'A sigla "DSC" foi utilizada sem definição prévia por extenso.',
    contextExcerpt: 'DSC mostrou pico...',
    standardRef: 'ABNT NBR 14724 · Manual Editorial',
  },
  {
    id: 'block-5:hygiene-space-before-punctuation:6:8',
    ruleId: 'structural-hygiene',
    code: 'hygiene-space-before-punctuation',
    category: 'hygiene',
    severity: 'warning',
    blockId: 'block-5',
    start: 0,
    end: 8,
    matchedText: 'ensaio ,',
    suggestion: 'ensaio,',
    message: 'Remova o espaço antes do sinal de pontuação.',
    contextExcerpt: '...no ensaio , conforme...',
    standardRef: 'Revisão Editorial · Ortografia Técnica',
  },
]

const SAMPLE_REPORT: ExportReportInput = {
  fileName: 'relatorio_ic.docx',
  auditedAt: '2026-12-08T03:00:00.000Z',
  durationMs: 12.4,
  config: DEFAULT_AUDIT_CONFIG,
  issues: SAMPLE_ISSUES,
}

describe('Report Exporters', () => {
  it('exports structured JSON with metadata, summary counts, and issues', () => {
    const raw = exportToJson(SAMPLE_REPORT)
    const parsed = JSON.parse(raw)

    expect(parsed.fileName).toBe('relatorio_ic.docx')
    expect(parsed.auditedAt).toBe('2026-12-08T03:00:00.000Z')
    expect(parsed.durationMs).toBe(12.4)
    expect(parsed.summary).toEqual({
      total: 5,
      bySeverity: {
        error: 1,
        warning: 4,
        info: 0,
      },
      byCategory: {
        'si-units': 1,
        typography: 1,
        'cross-ref': 1,
        acronyms: 1,
        hygiene: 1,
      },
    })
    expect(parsed.issues).toHaveLength(5)
    expect(parsed.issues.every((i: LintIssue) => typeof i.standardRef === 'string' && i.standardRef.length > 0)).toBe(true)
    expect(parsed.issues[0].standardRef).toBe('Inmetro / QGU · BIPM SI')
  })

  it('exports CSV with UTF-8 BOM, semicolon delimiter, and proper escaping of quotes/semicolons/newlines', () => {
    const trickyReport: ExportReportInput = {
      ...SAMPLE_REPORT,
      issues: [
        {
          ...SAMPLE_ISSUES[0],
          matchedText: '480MPa; "teste"',
          message: 'Linha 1;\nLinha 2 "com aspas"',
        },
      ],
    }

    const csv = exportToCsv(trickyReport)
    expect(csv.startsWith('\uFEFF')).toBe(true)

    const withoutBom = csv.slice(1)
    const lines = withoutBom.split('\r\n')
    expect(lines[0]).toBe(
      'Severidade;Categoria;Regra;Norma de Referência;Bloco;Trecho;Sugestão;Explicação',
    )
    expect(lines[1]).toContain('Inmetro / QGU · BIPM SI')
    expect(withoutBom).toContain('"480MPa; ""teste"""')
    expect(withoutBom).toContain('"Linha 1;\nLinha 2 ""com aspas"""')
  })

  it('exports Markdown checklist grouped by category and handles empty issue lists', () => {
    const md = exportToMarkdown(SAMPLE_REPORT)
    expect(md).toContain('# Relatório de Auditoria Técnica — relatorio_ic.docx')
    expect(md).toContain('## Unidades SI (1)')
    expect(md).toContain('## Referências (1)')
    expect(md).toContain('## Tipografia (1)')
    expect(md).toContain('## Siglas (1)')
    expect(md).toContain('## Higiene textual (1)')
    expect(md).toContain('- [ ] **[Erro técnico]** `480MPa` -> Sugestão: `480 MPa`')
    expect(md).toContain('*(block-1 · Inmetro / QGU · BIPM SI)*')
    expect(md).toContain('- [ ] **[Padronização]** `Tabela 1 -` — Legenda órfã')
    expect(md).toContain('*(block-3 · ABNT NBR 14724)*')
    expect(md).toContain('*(block-4 · ABNT NBR 14724 · Manual Editorial)*')
    expect(md).toContain('*(block-5 · Revisão Editorial · Ortografia Técnica)*')
    expect(md).not.toContain('Sugestão: `undefined`')

    const emptyMd = exportToMarkdown({ ...SAMPLE_REPORT, issues: [] })
    expect(emptyMd).toContain('Nenhum problema técnico encontrado com as regras atuais.')
  })
})
