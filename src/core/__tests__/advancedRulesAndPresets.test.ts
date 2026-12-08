import { describe, expect, it } from 'vitest'
import { parsePlainText } from '../../parsers/plainTextParser'
import { auditDocument, auditDocumentDetailed } from '../engine'
import { applyPreset } from '../presets'
import { DEFAULT_AUDIT_CONFIG, type AuditConfig, type DocumentBlock } from '../types'

function auditTextDetailed(text: string, overrides: Partial<AuditConfig> = {}) {
  const config: AuditConfig = { ...DEFAULT_AUDIT_CONFIG, ...overrides }
  const doc = parsePlainText(text)
  return auditDocumentDetailed(doc, config)
}

describe('Advanced Rules, Multi-Domain Masker, References Cutoff & Presets', () => {
  describe('1. References section cutoff without affecting Theoretical Framework', () => {
    it('skips References/Bibliography blocks and resumes at Appendix/Annex, while still auditing Referencial Teórico', () => {
      const text = [
        '# 2. Referencial Teórico',
        'Na Revisão Bibliográfica inicial observou-se tensão de 480MPa (ver Apêndice A).',
        '# 2.1 Revisão de Literatura',
        'Outro trabalho registrou espessura de 10mm.',
        '# 6. Referências Bibliográficas',
        'SILVA, J. Ensaios em 25 um e 192.8 MPa. Editora X, 2020.',
        'DOE, J. Fatigue at 1100-1200 °C, 0.05 strain. Journal Y, 2021.',
        '# Apêndice A - Dados Complementares',
        'A amostra complementar apresentou dureza de 74,345 ± 0,5 HV.',
      ].join('\n\n')

      const { issues, stats } = auditTextDetailed(text)

      expect(stats.skippedReferencesBlocks).toBe(3)
      const nonCitationIssues = issues.filter((i) => i.category !== 'citations')
      expect(nonCitationIssues.map((i) => i.matchedText)).toEqual([
        '480MPa',
        '10mm',
        '74,345 ± 0,5',
      ])

      const citationIssues = issues.filter((i) => i.category === 'citations')
      expect(citationIssues).toHaveLength(2)
      expect(citationIssues.every((i) => i.code === 'citation-uncited-reference')).toBe(true)
    })

    it('audits References section when ignoreReferencesSection is false', () => {
      const text = [
        '# References',
        'SILVA, J. Ensaios em 25 um.',
      ].join('\n\n')

      const { issues, stats } = auditTextDetailed(text, {
        ignoreReferencesSection: false,
      })
      expect(stats.skippedReferencesBlocks).toBe(0)
      expect(
        issues.filter((i) => i.category !== 'citations').map((i) => i.matchedText),
      ).toEqual(['25 um'])
    })
  })

  describe('2. Direct quotes protection', () => {
    it('ignores errors inside "...", “...”, and «...» when ignoreDirectQuotes is true, and flags when false', () => {
      const text =
        'Segundo o autor, "a amostra tinha 10mm", “tensão de 480MPa” e «erro de 0.05», mas fora das aspas houve 20mm.'

      const masked = auditTextDetailed(text, { ignoreDirectQuotes: true }).issues
      expect(masked.map((i) => i.matchedText)).toEqual(['20mm'])

      const unmasked = auditTextDetailed(text, { ignoreDirectQuotes: false }).issues
      expect(unmasked.map((i) => i.matchedText)).toEqual([
        '10mm',
        '480MPa',
        '0.05',
        '20mm',
      ])
    })
  })

  describe('3. Presets & Spanish (es-ES) support', () => {
    it('supports iso-es preset with comma decimals, 10 %, word ranges with "a", and Spanish cross-references', () => {
      const config = applyPreset('iso-es')
      const text = [
        'Como se muestra en la Tabla 1, el Cuadro 1 y la Ecuación 1, el rendimiento fue 10% con fracción 0.05.',
        'Tabla 1 - Composición química.',
        'Cuadro 1: Condiciones experimentales.',
        'Ecuación 1 - Balance de masa.',
      ].join('\n\n')

      const doc = parsePlainText(text)
      const issues = auditDocument(doc, config)
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['10%', '10 %'],
        ['0.05', '0,05'],
      ])

      const wordConfig: AuditConfig = { ...config, preferredRangeStyle: 'word' }
      const rangeIssues = auditDocument(
        parsePlainText('Rango de 1100-1200 °C.'),
        wordConfig,
      )
      expect(rangeIssues.map((i) => i.suggestion)).toEqual(['1100 a 1200'])
    })

    it('supports ieee and nature-elsevier presets with dot decimals', () => {
      const ieee = applyPreset('ieee')
      const nature = applyPreset('nature-elsevier')
      expect(ieee.language).toBe('en-US')
      expect(nature.language).toBe('en-US')

      const issues = auditDocument(
        parsePlainText('The yield strength was 86,1 MPa at 45 °.'),
        ieee,
      )
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['86,1', '86.1'],
        ['45 °', '45°'],
      ])
    })
  })

  describe('4. Expanded cross-references', () => {
    it('tracks Quadro, Gráfico, Algoritmo, Apêndice (letter/number) and detects gaps', () => {
      const text = [
        'Veja o Quadro 1, o Gráfico 1, o Algoritmo 1, o Apêndice A e o Apêndice C.',
        'Quadro 1 - Materiais.',
        'Gráfico 1: Curva de aquecimento.',
        'Algoritmo 1 - Segmentação.',
        '# Apêndice A - Código fonte',
        '# Apêndice C - Dados brutos',
      ].join('\n\n')

      const { issues } = auditTextDetailed(text)
      expect(issues.map((i) => [i.code, i.matchedText])).toEqual([
        ['cross-ref-numbering-gap', 'Apêndice C -'],
      ])
    })
  })

  describe('5. Computing & Bio/Health Masker profiles + compound SI units & plane angles', () => {
    it('masks computing and bio-health tokens without false positives and flags compound SI units & angles', () => {
      const text =
        'O script Python v2.1.0 (UTF-8, #1A2B3C, servidor 192.168.0.1, arquivo dados.csv) analisou cultura com pH 7,4, p < 0,05, R² = 0,98, código CID-10 e 100 UFC/mL. Densidade de 7,8g/cm³, taxa de 10°C/min, frequência de 50 khz, pressão de 200 KPa e ângulo de 45 ° a 650 °C.'

      const { issues } = auditTextDetailed(text)
      expect(issues.map((i) => [i.matchedText, i.suggestion])).toEqual([
        ['7,8g/cm³', '7,8 g/cm³'],
        ['10°C/min', '10 °C/min'],
        ['50 khz', '50 kHz'],
        ['200 KPa', '200 kPa'],
        ['45 °', '45°'],
      ])
    })
  })

  describe('6. Granular rule, table, and footnote toggles', () => {
    it('respects enabledRules, ignoreTables, and ignoreFootnotes', () => {
      const blocks: DocumentBlock[] = [
        { id: 'b1', kind: 'body', text: 'Tensão 480MPa e fração 0.05.', index: 0 },
        { id: 'b2', kind: 'table-cell', text: '10mm', index: 1 },
        { id: 'b3', kind: 'footnote', text: '25 um', index: 2 },
      ]
      const doc = { sourceName: 'doc.docx', format: 'docx' as const, blocks }

      const res = auditDocumentDetailed(doc, {
        ...DEFAULT_AUDIT_CONFIG,
        ignoreTables: true,
        ignoreFootnotes: true,
        enabledRules: {
          ...DEFAULT_AUDIT_CONFIG.enabledRules,
          decimals: false,
        },
      })

      expect(res.stats.skippedTableBlocks).toBe(1)
      expect(res.stats.skippedFootnoteBlocks).toBe(1)
      expect(res.issues.map((i) => i.matchedText)).toEqual(['480MPa'])
    })
  })
})
