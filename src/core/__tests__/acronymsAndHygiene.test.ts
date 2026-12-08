import { describe, expect, it } from 'vitest'
import { parsePlainText } from '../../parsers/plainTextParser'
import { auditDocument } from '../engine'
import { applyPreset } from '../presets'
import { acronymsRule } from '../rules/acronyms'
import { significantFiguresRule } from '../rules/significantFigures'
import { structuralHygieneRule } from '../rules/structuralHygiene'
import { DEFAULT_AUDIT_CONFIG, type AuditConfig, type DocumentBlock } from '../types'

function auditAcronyms(text: string, overrides: Partial<AuditConfig> = {}) {
  const config: AuditConfig = { ...DEFAULT_AUDIT_CONFIG, ...overrides }
  const doc = parsePlainText(text)
  return auditDocument(doc, config, [acronymsRule])
}

function auditHygiene(text: string, overrides: Partial<AuditConfig> = {}) {
  const config: AuditConfig = { ...DEFAULT_AUDIT_CONFIG, ...overrides }
  const doc = parsePlainText(text)
  return auditDocument(doc, config, [structuralHygieneRule])
}

describe('Acronyms Rule, Structural Hygiene Rule, Plural Concordance & StandardRef', () => {
  describe('1. Acronyms defined on first occurrence', () => {
    it('does not flag acronyms defined as "Termo por Extenso (SIGLA)" and reused later', () => {
      const text = [
        'A morfologia foi analisada por Microscopia Eletrônica de Varredura (MEV) com alto contraste.',
        'Nas imagens de MEV observou-se distribuição homogênea de partículas.',
      ].join('\n\n')

      expect(auditAcronyms(text)).toHaveLength(0)
    })

    it('accepts definitions in SIGLA (Termo), SIGLA — Termo, and SIGLA: Termo formats', () => {
      const text = [
        'A técnica de DRX (Difração de Raios X) identificou fases cristalinas.',
        'TGA — Análise Termogravimétrica foi conduzida sob atmosfera inerte.',
        'LGPD: Lei Geral de Proteção de Dados aplica-se aos registros clínicos.',
        'Os dados de DRX, TGA e LGPD foram consolidados na seção seguinte.',
      ].join('\n\n')

      expect(auditAcronyms(text)).toHaveLength(0)
    })
  })

  describe('2. Undefined acronyms deduplication & block scope', () => {
    it('emits only 1 warning for an undefined acronym even if it appears 3 times', () => {
      const text = [
        'As curvas de DSC mostraram transição vítrea.',
        'Na segunda corrida de DSC o pico exotérmico deslocou-se.',
        'Portanto, o ensaio de DSC confirmou a cristalização.',
      ].join('\n\n')

      const issues = auditAcronyms(text)
      expect(issues).toHaveLength(1)
      expect(issues[0]).toMatchObject({
        ruleId: 'acronyms',
        category: 'acronyms',
        severity: 'warning',
        matchedText: 'DSC',
        ignorableTerm: 'DSC',
        standardRef: 'ABNT NBR 14724 · Manual Editorial',
      })
    })

    it('ignores headings and table-cells while auditing body and footnote blocks', () => {
      const blocks: DocumentBlock[] = [
        { id: 'h1', kind: 'heading', text: 'Caracterização por MEV e DRX', index: 0 },
        { id: 't1', kind: 'table-cell', text: 'TGA', index: 1 },
        { id: 'b1', kind: 'body', text: 'O método TDAH foi avaliado.', index: 2 },
        { id: 'f1', kind: 'footnote', text: 'Ver dados do PIB regional.', index: 3 },
      ]
      const doc = { sourceName: 'doc.docx', format: 'docx' as const, blocks }
      const issues = auditDocument(doc, DEFAULT_AUDIT_CONFIG, [acronymsRule])

      expect(issues.map((i) => i.matchedText)).toEqual(['TDAH', 'PIB'])
    })
  })

  describe('3. Exempt universal acronyms, ignoredTerms & ABNT citations', () => {
    it('does not flag universal acronyms (DNA, ABNT, PDF), ignoredTerms, or ABNT author citations', () => {
      const text = [
        'O protocolo seguiu normas da ABNT para extração de DNA e geração de PDF.',
        'Segundo SILVA, J. e conforme (SANTOS, 2022), a sigla CUSTOM não deve falhar quando ignorada.',
      ].join('\n\n')

      const issues = auditAcronyms(text, { ignoredTerms: ['CUSTOM'] })
      expect(issues).toHaveLength(0)
    })
  })

  describe('4. Structural hygiene rule', () => {
    it('flags unbalanced parentheses/brackets, double spaces, and spaces before punctuation while preserving list items', () => {
      const text = [
        'a) Primeiro item da lista com texto válido.',
        '1) Segundo item válido.',
        'O ensaio , conforme descrito (ver método [1), apresentou  duplo espaço.',
        '    Indentação inicial com 4 espaços não deve ser sinalizada.',
      ].join('\n\n')

      const issues = auditHygiene(text)
      expect(
        issues.map((i) => ({
          code: i.code,
          matchedText: i.matchedText,
          suggestion: i.suggestion,
          standardRef: i.standardRef,
        })),
      ).toEqual([
        {
          code: 'hygiene-space-before-punctuation',
          matchedText: 'ensaio ,',
          suggestion: 'ensaio,',
          standardRef: 'Revisão Editorial · Ortografia Técnica',
        },
        {
          code: 'hygiene-unbalanced-delimiter',
          matchedText: '[',
          suggestion: undefined,
          standardRef: 'Revisão Editorial · Ortografia Técnica',
        },
        {
          code: 'hygiene-double-space',
          matchedText: 'apresentou  duplo',
          suggestion: 'apresentou duplo',
          standardRef: 'Revisão Editorial · Ortografia Técnica',
        },
      ])
    })

    it('respects masked spans such as direct quotes', () => {
      const text = 'O autor citou "texto  com espaço , e (parêntese" na obra.'
      const issues = auditHygiene(text, { ignoreDirectQuotes: true })
      expect(issues).toHaveLength(0)
    })
  })

  describe('5. Exact singular/plural agreement in significantFigures.ts', () => {
    it('uses exact singular/plural in pt-BR, en-US, and es-ES', () => {
      const pt = auditDocument(
        parsePlainText('Dureza de 74,345 ± 0,5 HV.'),
        DEFAULT_AUDIT_CONFIG,
        [significantFiguresRule],
      )
      expect(pt[0].message).toContain('3 casas decimais')
      expect(pt[0].message).toContain('1 casa decimal')
      expect(pt[0].message).not.toContain('casa(s)')

      const en = auditDocument(
        parsePlainText('Hardness of 74.345 ± 0.5 HV.'),
        applyPreset('ieee'),
        [significantFiguresRule],
      )
      expect(en[0].message).toContain('3 decimal places')
      expect(en[0].message).toContain('1 decimal place')
      expect(en[0].message).not.toContain('place(s)')

      const es = auditDocument(
        parsePlainText('Dureza de 74,345 ± 0,5 HV.'),
        applyPreset('iso-es'),
        [significantFiguresRule],
      )
      expect(es[0].message).toContain('3 cifras decimales')
      expect(es[0].message).toContain('1 cifra decimal')
      expect(es[0].message).not.toContain('decimal(es)')
    })
  })

  describe('6. standardRef across all 7 rules and presets', () => {
    it('attaches non-empty standardRef to every issue from all 7 rules', () => {
      const text = [
        'O ensaio de DSC  apresentou 480MPa , fração de 0.05, dureza de 74,345 ± 0,5 HV, dimensão 10 x 20 mm e ver Figura 1.',
        'Tabela 1 - Dados não citados.',
      ].join('\n\n')

      const abntIssues = auditDocument(parsePlainText(text), DEFAULT_AUDIT_CONFIG)
      expect(abntIssues.length).toBeGreaterThanOrEqual(7)
      expect(
        abntIssues.every(
          (i) => typeof i.standardRef === 'string' && i.standardRef.trim().length > 0,
        ),
      ).toBe(true)

      const refsByRule = new Map(abntIssues.map((i) => [i.ruleId, i.standardRef]))
      expect(refsByRule.get('si-units')).toBe('Inmetro / QGU · BIPM SI')
      expect(refsByRule.get('decimal-consistency')).toBe('ISO 80000-1 · CGPM (Res. 10)')
      expect(refsByRule.get('significant-figures')).toBe('GUM (JCGM 100) · NIST TN 1297')
      expect(refsByRule.get('cross-references')).toBe('ABNT NBR 14724')
      expect(refsByRule.get('typography')).toBe('ISO 80000-1 · Tipografia Técnica')
      expect(refsByRule.get('acronyms')).toBe('ABNT NBR 14724 · Manual Editorial')
      expect(refsByRule.get('structural-hygiene')).toBe('Revisão Editorial · Ortografia Técnica')

      // Check preset-dependent standardRefs
      const ieeeIssues = auditDocument(
        parsePlainText('Stress was 480MPa. See Figure 1.'),
        applyPreset('ieee'),
      )
      expect(ieeeIssues.find((i) => i.ruleId === 'si-units')?.standardRef).toBe(
        'BIPM / SI (9ª ed.) · ISO 80000',
      )
      expect(ieeeIssues.find((i) => i.ruleId === 'cross-references')?.standardRef).toBe(
        'IEEE / ASME Style',
      )

      const natureIssues = auditDocument(
        parsePlainText('See Figure 1.'),
        applyPreset('nature-elsevier'),
      )
      expect(natureIssues.find((i) => i.ruleId === 'cross-references')?.standardRef).toBe(
        'Elsevier / Springer Guide',
      )

      const isoEsIssues = auditDocument(
        parsePlainText('Ver Figura 1.'),
        applyPreset('iso-es'),
      )
      expect(isoEsIssues.find((i) => i.ruleId === 'cross-references')?.standardRef).toBe(
        'ISO / UNE',
      )

      const customIssues = auditDocument(parsePlainText('Ver Figura 1.'), {
        ...DEFAULT_AUDIT_CONFIG,
        preset: 'custom',
      })
      expect(customIssues.find((i) => i.ruleId === 'cross-references')?.standardRef).toBe(
        'Padrão Editorial Acadêmico',
      )
    })
  })
})
