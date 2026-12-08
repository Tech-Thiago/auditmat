import { describe, expect, it } from 'vitest'
import { parsePlainText } from '../../parsers/plainTextParser'
import { auditDocument } from '../engine'
import { applyPreset } from '../presets'
import { citationsRule } from '../rules/citations'
import { DEFAULT_AUDIT_CONFIG, type AuditConfig } from '../types'

function auditCitations(text: string, overrides: Partial<AuditConfig> = {}) {
  const config: AuditConfig = { ...DEFAULT_AUDIT_CONFIG, ...overrides }
  const doc = parsePlainText(text)
  return auditDocument(doc, config, [citationsRule])
}

describe('Citations & References Cross-Check Rule', () => {
  it('passes with zero alerts when ABNT/APA author-date citations match the References list', () => {
    const text = [
      '# 1. Introdução',
      'Conforme observado anteriormente (SILVA, 2023), a microestrutura altera a tenacidade. Estudos recentes de Souza et al. (2022) e análises comparativas (PEREIRA; LIMA, 2021) confirmam essa tendência, assim como Smith & Jones (2019) e trabalhos posteriores (SILVA, 2020, p. 15; PEREIRA, 2021). Dados complementares também aparecem em estudos recentes (SILVA, 2023a).',
      '# Referências',
      'PEREIRA, A.; LIMA, C. Análise estrutural de ligas metálicas. Revista Matéria, 2021.',
      'SILVA, J. Fundamentos de metalurgia física. Editora A, 2020.',
      'SILVA, J. Ensaios mecânicos avançados. Editora B, 2023.',
      'SILVA, J. Caracterização térmica de compósitos. Editora B, 2023a.',
      'SMITH, R.; JONES, T. Fracture mechanics of alloys. Journal of Materials, 2019.',
      'SOUZA, M. et al. Tratamentos térmicos em aços inoxidáveis. Congresso ABM, 2022.',
    ].join('\n\n')

    expect(auditCitations(text)).toHaveLength(0)
  })

  it('flags missing reference in body citation as error with ABNT standardRef', () => {
    const text = [
      'A hipótese foi corroborada por estudos recentes (MENDES, 2024) e repetida depois (MENDES, 2024).',
      '# Referências',
      'SILVA, J. Manual de ensaios. Editora X, 2020.',
    ].join('\n\n')

    const issues = auditCitations(text)
    const missing = issues.filter((i) => i.code === 'citation-missing-reference')
    expect(missing).toHaveLength(1)
    expect(missing[0]).toMatchObject({
      ruleId: 'citations',
      category: 'citations',
      severity: 'error',
      matchedText: 'MENDES, 2024',
      standardRef: 'ABNT NBR 10520 · NBR 6023',
    })
  })

  it('flags uncited reference in References list as warning pointing to the reference block', () => {
    const text = [
      'Segundo Silva (2023), o processo é estável.',
      '# Referências',
      'COSTA, R. Tratamento superficial de titânio. Editora Y, 2019.',
      'SILVA, J. Estabilidade térmica de ligas. Editora X, 2023.',
    ].join('\n\n')

    const issues = auditCitations(text)
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({
      ruleId: 'citations',
      code: 'citation-uncited-reference',
      category: 'citations',
      severity: 'warning',
      blockId: 'block-3',
      standardRef: 'ABNT NBR 10520 · NBR 6023',
    })
    expect(issues[0].matchedText).toContain('COSTA, R.')
  })

  it('matches accented and compound nobiliary surnames without false positives', () => {
    const text = [
      'De acordo com Araújo (2021), a taxa de corrosão diminuiu. Resultados semelhantes foram obtidos por Souza (2020) e confirmados por De Souza (2020).',
      '# Referências',
      'ARAÚJO, L. Corrosão em meios salinos. Editora Z, 2021.',
      'DE SOUZA, M. Passivação de aços. Editora W, 2020.',
    ].join('\n\n')

    expect(auditCitations(text)).toHaveLength(0)
  })

  it('supports IEEE numeric citations, range expansion, missing entries, orphan entries, and ignores years in brackets', () => {
    const ieeeConfig = applyPreset('ieee')
    const text = [
      'The tensile properties [1] and fatigue resistance [2–4] were evaluated against [5], considering data from [2024].',
      '# References',
      '[1] W. D. Callister, Materials Science and Engineering, 2018.',
      '[2] M. Ashby, Materials Selection in Mechanical Design, 2016.',
      '[3] G. E. Dieter, Mechanical Metallurgy, 1986.',
      '[4] R. E. Reed-Hill, Physical Metallurgy Principles, 2009.',
      '[6] J. Doe, Uncited Reference Study, 2022.',
    ].join('\n\n')

    const issues = auditCitations(text, ieeeConfig)
    expect(
      issues.map((i) => ({
        code: i.code,
        severity: i.severity,
        matchedText: i.matchedText,
        standardRef: i.standardRef,
      })),
    ).toEqual([
      {
        code: 'citation-missing-reference',
        severity: 'error',
        matchedText: '[5]',
        standardRef: 'IEEE Reference Guide',
      },
      {
        code: 'citation-uncited-reference',
        severity: 'warning',
        matchedText: '[6]',
        standardRef: 'IEEE Reference Guide',
      },
    ])
  })

  it('returns zero alerts when the document has no References section', () => {
    const text =
      'Trecho colado sem lista final: conforme (SILVA, 2023) e [1], os resultados foram satisfatórios.'
    expect(auditCitations(text)).toHaveLength(0)
  })

  it('does not confuse technical standards or non-author parentheticals with author-date citations, even when ignoreReferencesSection is false', () => {
    const text = [
      'Os ensaios seguiram ABNT NBR 14724, ISO 9001:2015, (ISO 9001:2015), (Figura 1, 2023) e o período (2020–2024), conforme Silva (2023).',
      '# Referências',
      'SILVA, J. Metodologia normalizada. Editora X, 2023.',
    ].join('\n\n')

    expect(auditCitations(text, { ignoreReferencesSection: false })).toHaveLength(0)
  })
})
