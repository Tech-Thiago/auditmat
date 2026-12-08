import type { IssueCategory } from '../core/types'

export const MVP_CATEGORIES: ReadonlyArray<{
  id: IssueCategory
  label: string
}> = [
  { id: 'si-units', label: 'Unidades SI' },
  { id: 'decimals', label: 'Decimais' },
  { id: 'uncertainty', label: 'Incertezas' },
  { id: 'cross-ref', label: 'Referências' },
  { id: 'typography', label: 'Tipografia' },
  { id: 'acronyms', label: 'Siglas' },
  { id: 'hygiene', label: 'Higiene textual' },
  { id: 'citations', label: 'Citações' },
]

export const SAMPLE_REPORT_TEXT = `# 2.1 Materiais e Procedimento Experimental

Foram preparados corpos de prova de aço SAE 1020, AISI 304L e liga Ti-6Al-4V (dimensões de 10 x 20 x 5 mm) conforme as normas ASTM E112 e ABNT NBR 14724. As amostras CP-01 e Amostra A1 foram sinterizadas entre 1100-1200 °C com pós de Al2O3 e Fe3C em 12.05.2026.

As micrografias obtidas em MEV-FEG e os difratogramas de DRX foram processados no ImageJ 1.54 e analisados em Python 3.11 (DOI: 10.1016/j.actamat.2021.117234). Na Seção 2.1, a microestrutura apresentou tamanho de grão de 25 um, limite de escoamento de 480MPa, tempo de patamar de 30 seg, massa de 2 kgs e porosidade de 12 %.

A dureza média medida foi de 74,345 ± 0,5 HV, com fração volumétrica de 0.05 e densidade de discordâncias de 2,5 x 10^-3. Os resultados são apresentados na Figura 1, na Tabela 1, na Tabela 3 e na Equação 2.

Figura 1 - Micrografia eletrônica de varredura (MEV-FEG) da liga Ti-6Al-4V.

Figura 2 - Espectro de difração de raios X (DRX) após tratamento térmico.

Tabela 1 - Composição química nominal dos aços SAE 1020 e AISI 304L.

Tabela 3 - Propriedades mecânicas obtidas no ensaio de tração.`
