import { describe, expect, it } from 'vitest'
import { parsePlainText } from '../../parsers/plainTextParser'
import { auditDocument } from '../engine'
import { crossReferencesRule } from '../rules/crossReferences'
import { DEFAULT_AUDIT_CONFIG, type AuditConfig } from '../types'

function auditCrossRefs(text: string, overrides: Partial<AuditConfig> = {}) {
  const config: AuditConfig = { ...DEFAULT_AUDIT_CONFIG, ...overrides }
  const doc = parsePlainText(text)
  return auditDocument(doc, config, [crossReferencesRule])
}

describe('Cross-References Rule', () => {
  it('passes when all figures, tables, and equations are properly defined and cited', () => {
    const text = [
      'A microestrutura é apresentada na Fig. 1 e nas Figuras 2 a 3, enquanto os parâmetros constam na Tabela 1 e na Eq. (1).',
      'Figura 1 - Micrografia eletrônica da liga Ti-6Al-4V.',
      'Figura 2: Análise de EDS da matriz.',
      'Figura 3: Mapeamento de fases por EBSD.',
      'Tabela 1 - Composição química nominal.',
      'σ = E · ε   (1)',
    ].join('\n\n')

    const issues = auditCrossRefs(text)
    expect(issues).toHaveLength(0)
  })

  it('flags missing captions (error), orphan captions (warning), and numbering gaps (warning)', () => {
    const text = [
      'Os dados estão na Figura 1, na Tabela 1 e na Tabela 3, além da Equação 2.',
      'Figura 1: Curva tensão-deformação.',
      'Figura 2: Espectro de DRX nunca citado.',
      'Tabela 1 - Propriedades mecânicas.',
      'Tabela 3 - Ensaios de dureza.',
    ].join('\n\n')

    const issues = auditCrossRefs(text)
    expect(issues.map((i) => [i.code, i.severity, i.matchedText])).toEqual([
      ['cross-ref-missing-caption', 'error', 'Equação 2'],
      ['cross-ref-orphan-caption', 'warning', 'Figura 2:'],
      ['cross-ref-numbering-gap', 'warning', 'Tabela 3 -'],
    ])
  })

  it('supports English labels and avoids false range expansion before units', () => {
    const text = [
      'As shown in Figure 1 at 200 °C and Table 1, no extra figures are referenced.',
      'Figure 1: Thermal profile.',
      'Table 1: Summary.',
    ].join('\n\n')

    const issues = auditCrossRefs(text, { language: 'en-US' })
    expect(issues).toHaveLength(0)
  })
})
