import { describe, expect, it } from 'vitest'
import { parsePlainText } from '../../parsers/plainTextParser'
import { auditDocument } from '../engine'
import { typographyRule } from '../rules/typography'
import { DEFAULT_AUDIT_CONFIG, type AuditConfig } from '../types'

function auditTypography(text: string, overrides: Partial<AuditConfig> = {}) {
  const config: AuditConfig = { ...DEFAULT_AUDIT_CONFIG, ...overrides }
  const doc = parsePlainText(text)
  return auditDocument(doc, config, [typographyRule])
}

describe('Typography Rule', () => {
  it('flags x/X used as multiplication sign in dimensions and scientific notation', () => {
    const issues = auditTypography(
      'Corpos de prova de 10 x 20 x 50 mm e densidade de discordâncias de 2,5 x 10^-3, 2,5 x 10⁻³ e 1,2 X 10^4.',
    )
    expect(issues).toHaveLength(4)
    expect(issues.every((i) => i.severity === 'warning')).toBe(true)
    expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
      ['10 x 20 x 50', '10 × 20 × 50'],
      ['2,5 x 10^-3', '2,5 × 10^-3'],
      ['2,5 x 10⁻³', '2,5 × 10⁻³'],
      ['1,2 X 10^4', '1,2 × 10^4'],
    ])
  })

  it('standardizes ranges to en-dash by default', () => {
    const issues = auditTypography(
      'Sinterização entre 1100-1200 °C por 2 a 4 h e patamar de 20 a 30 °C.',
    )
    expect(issues).toHaveLength(3)
    expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
      ['1100-1200', '1100–1200'],
      ['2 a 4', '2–4'],
      ['20 a 30', '20–30'],
    ])
  })

  it('supports word range style in pt-BR and en-US and "any" to disable range checks', () => {
    const ptIssues = auditTypography('Faixa de 1100-1200 °C e 800–850 °C.', {
      preferredRangeStyle: 'word',
    })
    expect(ptIssues.map((i) => [i.matchedText, i.suggestion])).toEqual([
      ['1100-1200', '1100 a 1200'],
      ['800–850', '800 a 850'],
    ])

    const enIssues = auditTypography('Range of 1100-1200 °C and 800–850 °C.', {
      language: 'en-US',
      preferredRangeStyle: 'word',
    })
    expect(enIssues.map((i) => [i.matchedText, i.suggestion])).toEqual([
      ['1100-1200', '1100 to 1200'],
      ['800–850', '800 to 850'],
    ])

    const anyIssues = auditTypography('Faixa de 1100-1200 °C e 2 a 4 h.', {
      preferredRangeStyle: 'any',
    })
    expect(anyIssues).toHaveLength(0)
  })

  it('does not flag masked alloys, standards, dates, sample codes, or negative numbers', () => {
    const issues = auditTypography(
      'A liga Ti-6Al-4V (Al 6061-T6, ISO 6892-1) foi testada na amostra CP-01 em 2026-05-12 a -20 °C com 10 × 20 mm e faixa 100–200 MPa.',
    )
    expect(issues).toHaveLength(0)
  })
})
