import { describe, expect, it } from 'vitest'
import { parsePlainText } from '../../parsers/plainTextParser'
import { auditDocument } from '../engine'
import { maskBlock } from '../masker'
import { siUnitsRule } from '../rules/siUnits'
import { DEFAULT_AUDIT_CONFIG, type AuditConfig } from '../types'

function auditText(text: string, overrides: Partial<AuditConfig> = {}) {
  const config: AuditConfig = { ...DEFAULT_AUDIT_CONFIG, ...overrides }
  const doc = parsePlainText(text)
  return auditDocument(doc, config, [siUnitsRule])
}

describe('SI Units Rule & Whitelist Masker', () => {
  describe('1. Missing space between number and SI unit', () => {
    it('flags missing spaces in common engineering units', () => {
      const issues = auditText(
        'O limite de escoamento foi 480MPa, com espessura de 10mm, módulo de 2,5GPa, carga de 100kN, grão de 500nm e tensão de 20kV.',
      )
      expect(issues).toHaveLength(6)
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['480MPa', '480 MPa'],
        ['10mm', '10 mm'],
        ['2,5GPa', '2,5 GPa'],
        ['100kN', '100 kN'],
        ['500nm', '500 nm'],
        ['20kV', '20 kV'],
      ])
    })

    it('accepts properly spaced numbers and SI units', () => {
      const issues = auditText(
        'O limite de escoamento foi 480 MPa, espessura de 10 mm, módulo de 2,5 GPa, carga de 100 kN, grão de 500 nm e tensão de 20 kV.',
      )
      expect(issues).toHaveLength(0)
    })
  })

  describe('2. Incorrect or informal unit spelling', () => {
    it('flags Mpa, mpa, °K, seg, gr, Kg, Gpa', () => {
      const issues = auditText(
        'Tensão de 480 Mpa (ou 480mpa e 200 Gpa), temperatura de 300 °K ou 300°K, duração de 30 seg e 10 seg., massa de 50 gr e 2 Kg.',
      )
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['480 Mpa', '480 MPa'],
        ['480mpa', '480 MPa'],
        ['200 Gpa', '200 GPa'],
        ['300 °K', '300 K'],
        ['300°K', '300 K'],
        ['30 seg', '30 s'],
        ['10 seg.', '10 s'],
        ['50 gr', '50 g'],
        ['2 Kg', '2 kg'],
      ])
    })
  })

  describe('3. Illegal pluralization of SI units', () => {
    it('flags pluralized SI units such as mms, kgs, cms, MPas', () => {
      const issues = auditText(
        'Foram cortadas barras de 15 mms e 10 cms, com massa de 2 kgs e tensão de 300 MPas.',
      )
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['15 mms', '15 mm'],
        ['10 cms', '10 cm'],
        ['2 kgs', '2 kg'],
        ['300 MPas', '300 MPa'],
      ])
    })

    it('does not flag valid SI units ending in s (ms, ns, ps, s)', () => {
      const issues = auditText(
        'O pulso durou 10 ms, com resposta em 5 ns, decaimento de 20 ps e tempo total de 60 s.',
      )
      expect(issues).toHaveLength(0)
    })
  })

  describe('4. Micrometer "um" vs Portuguese indefinite article "um"', () => {
    it('flags "um" immediately after a number and suggests μm', () => {
      const issues = auditText(
        'A camada apresentou espessura de 25 um, poros de 3um e rugosidade de 0,5 um.',
      )
      expect(issues).toHaveLength(3)
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['25 um', '25 μm'],
        ['3um', '3 μm'],
        ['0,5 um', '0,5 μm'],
      ])
    })

    it('never flags the Portuguese indefinite article "um"', () => {
      const issues = auditText(
        'Foi realizado um ensaio de tração com um corpo de prova após um tratamento térmico em um forno tubular.',
      )
      expect(issues).toHaveLength(0)
    })
  })

  describe('5. Configurable °C and % spacing', () => {
    it('enforces with-space for °C and no-space for % by default', () => {
      const issues = auditText(
        'Tratamento a 650°C com rendimento de 95 % e 12 % de alongamento.',
      )
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['650°C', '650 °C'],
        ['95 %', '95%'],
        ['12 %', '12%'],
      ])

      const clean = auditText(
        'Tratamento a 650 °C com rendimento de 95% e 12% de alongamento.',
      )
      expect(clean).toHaveLength(0)
    })

    it('supports no-space for °C and with-space for % when configured', () => {
      const issues = auditText(
        'Tratamento a 650 °C com rendimento de 95% e 12% de alongamento.',
        { celsiusSpace: 'no-space', percentSpace: 'with-space' },
      )
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['650 °C', '650°C'],
        ['95%', '95 %'],
        ['12%', '12 %'],
      ])

      const clean = auditText(
        'Tratamento a 650°C com rendimento de 95 % e 12 % de alongamento.',
        { celsiusSpace: 'no-space', percentSpace: 'with-space' },
      )
      expect(clean).toHaveLength(0)
    })
  })

  describe('6. Whitelist protection (zero false positives)', () => {
    it('masks technical standards (ASTM, ISO, ABNT NBR, DIN, JIS, IEC, EN)', () => {
      const issues = auditText(
        'Ensaios conforme ASTM E112, ASTM E8/E8M, ISO 9001:2015, ABNT NBR 14724, NBR ISO 6892-1, DIN EN ISO 6507-1, JIS G 3101, IEC 60093 e EN 10002-1.',
      )
      expect(issues).toHaveLength(0)
    })

    it('masks metallic alloys, superalloys, and polymers', () => {
      const issues = auditText(
        'Foram comparados aços SAE 1020, AISI 304L, AISI 316L, ligas Al 6061-T6, Ti-6Al-4V, Co-28Cr-6Mo, Inconel 718 e polímeros PVC-U, PEAD, UHMWPE e PA66-GF30.',
      )
      expect(issues).toHaveLength(0)
    })

    it('masks chemical formulas and phases without overmasking normal prose', () => {
      const formulaIssues = auditText(
        'Identificaram-se fases de Al2O3, Fe3O4, SiO2, ZnO, TiO2, Fe3C, Si3N4, CaF2, H2S, Ca(OH)2 e CuSO4·5H2O.',
      )
      expect(formulaIssues).toHaveLength(0)

      // Ensure ordinary words like No, As, Os, ISO, Material, Base are not masked by chemistry
      const spans = maskBlock(
        'No ensaio, As amostras e Os resultados da ISO no Material de Base foram 10mm.',
        DEFAULT_AUDIT_CONFIG,
      )
      const chemistrySpans = spans.filter((s) => s.category === 'chemistry')
      expect(chemistrySpans).toHaveLength(0)

      const caughtAdjacent = auditText(
        'No ensaio, As amostras e Os resultados da ISO no Material de Base foram 10mm.',
      )
      expect(caughtAdjacent).toHaveLength(1)
      expect(caughtAdjacent[0].suggestion).toBe('10 mm')
    })

    it('masks equipment acronyms, sample codes, DOIs, URLs, and ignoredTerms', () => {
      const issues = auditText(
        'Análises por MEV-FEG, DRX, FTIR, DSC, TGA, EBSD e ICP-OES na Amostra A1, Amostra B2, CP-01 e M20. Referência: 10.1016/j.actamat.2021.117234, doi:10.1007/s11661-020-05912-4 e https://example.org/files/10mm-480MPa.pdf.',
      )
      expect(issues).toHaveLength(0)

      const ignoredIssues = auditText(
        'O código interno XPT-10mm não deve gerar alerta, mas a espessura de 5mm deve ser corrigida.',
        { ignoredTerms: ['XPT-10mm'] },
      )
      expect(ignoredIssues).toHaveLength(1)
      expect(ignoredIssues[0].matchedText).toBe('5mm')
      expect(ignoredIssues[0].suggestion).toBe('5 mm')
    })

    it('detects only real SI errors in a dense Materials Engineering paragraph', () => {
      const text =
        'A liga Ti-6Al-4V (ASTM E112) reforçada com Al2O3 e analisada por MEV-FEG na Amostra A1 (CP-01) apresentou tensão de 480MPa, grão de 25 um, tratamento a 650°C por 30 seg e 2 kgs de pó, conforme https://doi.org/10.1016/j.matdes.2020.108512.'
      const issues = auditText(text)
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['480MPa', '480 MPa'],
        ['25 um', '25 μm'],
        ['650°C', '650 °C'],
        ['30 seg', '30 s'],
        ['2 kgs', '2 kg'],
      ])
    })
  })
})
