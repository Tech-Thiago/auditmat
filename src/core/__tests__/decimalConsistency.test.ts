import { describe, expect, it } from 'vitest'
import { parsePlainText } from '../../parsers/plainTextParser'
import { auditDocument } from '../engine'
import { decimalConsistencyRule } from '../rules/decimalConsistency'
import { DEFAULT_AUDIT_CONFIG, type AuditConfig } from '../types'

function auditDecimals(text: string, overrides: Partial<AuditConfig> = {}) {
  const config: AuditConfig = { ...DEFAULT_AUDIT_CONFIG, ...overrides }
  const doc = parsePlainText(text)
  return auditDocument(doc, config, [decimalConsistencyRule])
}

describe('Decimal Consistency Rule', () => {
  describe('pt-BR mode', () => {
    it('flags decimal dots and suggests commas', () => {
      const issues = auditDecimals(
        'A densidade foi 192.8 kg/m³, com erro de 0.05, fração de 0.500, passo de 0.025 e média de 14.25.',
      )
      expect(issues).toHaveLength(5)
      expect(issues.every((i) => i.severity === 'error')).toBe(true)
      expect(issues.every((i) => i.category === 'decimals')).toBe(true)
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['192.8', '192,8'],
        ['0.05', '0,05'],
        ['0.500', '0,500'],
        ['0.025', '0,025'],
        ['14.25', '14,25'],
      ])
    })

    it('preserves pt-BR thousands separators', () => {
      const issues = auditDecimals(
        'O forno atingiu 1.200 °C após 10.000 ciclos e 1.500.000 iterações.',
      )
      expect(issues).toHaveLength(0)
    })

    it('ignores masked section numbers, dates, software versions, and DOIs', () => {
      const issues = auditDecimals(
        '## 2.1 Metodologia Experimental\n\nConforme descrito na Seção 2.1 e item 3.2.1, os ensaios de 12.05.2026 usaram ImageJ 1.54 e Python 3.11 (DOI 10.1016/j.actamat.2021.117234).',
      )
      expect(issues).toHaveLength(0)
    })
  })

  describe('en-US mode', () => {
    it('flags decimal commas and suggests dots', () => {
      const issues = auditDecimals(
        'The yield strength was 86,1 MPa, with 0,05 strain, 0,500 ratio, and 12,45 mm elongation.',
        { language: 'en-US' },
      )
      expect(issues).toHaveLength(4)
      expect(issues.every((i) => i.severity === 'error')).toBe(true)
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['86,1', '86.1'],
        ['0,05', '0.05'],
        ['0,500', '0.500'],
        ['12,45', '12.45'],
      ])
    })

    it('preserves en-US thousands separators', () => {
      const issues = auditDecimals(
        'Tested for 1,000 hours at 12,500 rpm and 1,250,000 cycles.',
        { language: 'en-US' },
      )
      expect(issues).toHaveLength(0)
    })
  })
})
