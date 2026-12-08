import { describe, expect, it } from 'vitest'
import { parsePlainText } from '../../parsers/plainTextParser'
import { auditDocument } from '../engine'
import { significantFiguresRule } from '../rules/significantFigures'
import { DEFAULT_AUDIT_CONFIG, type AuditConfig } from '../types'

function auditUncertainty(text: string, overrides: Partial<AuditConfig> = {}) {
  const config: AuditConfig = { ...DEFAULT_AUDIT_CONFIG, ...overrides }
  const doc = parsePlainText(text)
  return auditDocument(doc, config, [significantFiguresRule])
}

describe('Significant Figures & Uncertainty Rule', () => {
  it('flags mismatched decimal places with deterministic rounding and zero-padding', () => {
    const issues = auditUncertainty(
      'Dureza de 74,345 ± 0,5 HV, rugosidade de 1,2 ± 0,04 μm, resistência de 150,4 ± 5 MPa e módulo de 210,75 +/- 0,2 GPa.',
    )
    expect(issues).toHaveLength(4)
    expect(issues.every((i) => i.severity === 'error')).toBe(true)
    expect(issues.every((i) => i.category === 'uncertainty')).toBe(true)
    expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
      ['74,345 ± 0,5', '74,3 ± 0,5'],
      ['1,2 ± 0,04', '1,20 ± 0,04'],
      ['150,4 ± 5', '150 ± 5'],
      ['210,75 +/- 0,2', '210,8 ± 0,2'],
    ])
  })

  it('handles negative values and en-US decimal notation', () => {
    const issues = auditUncertainty(
      'Thermal shift was -12.345 +/- 0.1 K and 74.35 ± 0.5 MPa.',
      { language: 'en-US' },
    )
    expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
      ['-12.345 +/- 0.1', '-12.3 ± 0.1'],
      ['74.35 ± 0.5', '74.4 ± 0.5'],
    ])
  })

  it('returns zero alerts for consistent value ± uncertainty pairs', () => {
    const issues = auditUncertainty(
      'Resistência de 312,4 ± 4,2 MPa, alongamento de 18,50 ± 0,25%, módulo de 150 ± 5 GPa e temperatura de 1.200 ± 10 °C.',
    )
    expect(issues).toHaveLength(0)
  })
})
