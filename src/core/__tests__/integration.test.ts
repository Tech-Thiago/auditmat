import { describe, expect, it } from 'vitest'
import { parsePlainText } from '../../parsers/plainTextParser'
import { auditDocument } from '../engine'
import { DEFAULT_AUDIT_CONFIG } from '../types'

describe('Full Engine Integration Test (Materials Engineering Mini-Report)', () => {
  it('runs all 5 rules together on a realistic report without false positives on whitelisted tokens', () => {
    const report = [
      '# 2.1 Materiais e Métodos',
      'Foram preparados corpos de prova de Ti-6Al-4V e Al 6061-T6 (dimensões de 10 x 20 x 5 mm) conforme ASTM E8/E8M e ABNT NBR ISO 6892-1. As amostras CP-01 e Amostra A1 foram sinterizadas entre 1100-1200 °C com pós de Al2O3 e Fe3O4 em 12.05.2026.',
      'As imagens de MEV-FEG foram processadas no ImageJ 1.54 e os dados no Python 3.11 (DOI: 10.1016/j.actamat.2021.117234). Na Seção 2.1, a microestrutura apresentou grão médio de 25 um e tensão de 480MPa, com dureza de 74,345 ± 0,5 HV e fração de 0.05.',
      'Os resultados são discutidos na Figura 1 e na Tabela 2.',
      'Figura 1 - Micrografia MEV-FEG da liga Ti-6Al-4V.',
      'Tabela 1 - Composição química nominal.',
      'Tabela 2 - Propriedades mecânicas.',
    ].join('\n\n')

    const doc = parsePlainText(report, 'relatorio_ic.txt')
    const issues = auditDocument(doc, DEFAULT_AUDIT_CONFIG)

    const summary = issues.map((i) => ({
      ruleId: i.ruleId,
      code: i.code,
      severity: i.severity,
      matchedText: i.matchedText,
      suggestion: i.suggestion,
    }))

    expect(summary).toEqual([
      {
        ruleId: 'typography',
        code: 'typography-multiplication-sign',
        severity: 'warning',
        matchedText: '10 x 20 x 5',
        suggestion: '10 × 20 × 5',
      },
      {
        ruleId: 'typography',
        code: 'typography-range-style',
        severity: 'warning',
        matchedText: '1100-1200',
        suggestion: '1100–1200',
      },
      {
        ruleId: 'si-units',
        code: 'si-micrometer-um',
        severity: 'error',
        matchedText: '25 um',
        suggestion: '25 μm',
      },
      {
        ruleId: 'si-units',
        code: 'si-missing-space',
        severity: 'error',
        matchedText: '480MPa',
        suggestion: '480 MPa',
      },
      {
        ruleId: 'significant-figures',
        code: 'uncertainty-decimal-mismatch',
        severity: 'error',
        matchedText: '74,345 ± 0,5',
        suggestion: '74,3 ± 0,5',
      },
      {
        ruleId: 'decimal-consistency',
        code: 'decimal-dot-in-pt',
        severity: 'error',
        matchedText: '0.05',
        suggestion: '0,05',
      },
      {
        ruleId: 'cross-references',
        code: 'cross-ref-orphan-caption',
        severity: 'warning',
        matchedText: 'Tabela 1 -',
        suggestion: undefined,
      },
    ])
  })
})
