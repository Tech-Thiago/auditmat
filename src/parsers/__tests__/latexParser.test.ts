import { describe, expect, it } from 'vitest'
import { auditDocumentDetailed } from '../../core/engine'
import { DEFAULT_AUDIT_CONFIG } from '../../core/types'
import { parseLatex } from '../latexParser'

describe('LaTeX (.tex) Parser & Pipeline Integration', () => {
  it('ignores preamble and % comments while preserving escaped \\% as %', () => {
    const tex = String.raw`
\documentclass[12pt]{article}
\usepackage[utf8]{inputenc}
\usepackage{siunitx}
% Erro comentado no preambulo: 999MPa

\begin{document}
A porosidade foi de 10\% na amostra. % comentário com 10mm e 0.05
O ensaio continuou na linha seguinte.
\end{document}
    `

    const doc = parseLatex(tex, 'artigo.tex')
    expect(doc.format).toBe('tex')
    expect(doc.sourceName).toBe('artigo.tex')
    expect(doc.blocks).toHaveLength(1)
    expect(doc.blocks[0].text).toBe(
      'A porosidade foi de 10% na amostra. O ensaio continuou na linha seguinte.',
    )

    const { issues } = auditDocumentDetailed(doc, DEFAULT_AUDIT_CONFIG)
    expect(issues).toHaveLength(0)
  })

  it('masks math blocks and siunitx commands via isEquation runs while catching real errors in prose', () => {
    const tex = String.raw`
\begin{document}
Considerando $x=2.5+10mm$ e a pressão controlada de \SI{50}{\MPa}, obteve-se a relação:

\begin{equation}
\sigma = 192.8 \cdot \varepsilon + 10mm
\end{equation}

No texto corrido, a tensão foi de 480MPa, com fração de 192.8 e dureza de 74,345 \pm 0,5 HV.
\end{document}
    `

    const doc = parseLatex(tex)
    const { issues } = auditDocumentDetailed(doc, DEFAULT_AUDIT_CONFIG)

    expect(
      issues.map((i) => ({
        ruleId: i.ruleId,
        matchedText: i.matchedText,
        suggestion: i.suggestion,
      })),
    ).toEqual([
      {
        ruleId: 'si-units',
        matchedText: '480MPa',
        suggestion: '480 MPa',
      },
      {
        ruleId: 'decimal-consistency',
        matchedText: '192.8',
        suggestion: '192,8',
      },
      {
        ruleId: 'significant-figures',
        matchedText: '74,345 ± 0,5',
        suggestion: '74,3 ± 0,5',
      },
    ])
  })

  it('extracts \\section as heading, \\footnote as separate footnote block, and \\caption as caption', () => {
    const tex = String.raw`
\section{Metodologia Experimental}

Os ensaios foram conduzidos em temperatura ambiente\footnote{Medida com termopar calibrado a 25 °C.}.

\begin{figure}[htbp]
\centering
\includegraphics[width=0.8\linewidth]{fig1.png}
\caption[Curva de tração]{Curva tensão-deformação da liga ensaiada.}
\label{fig:tracao}
\end{figure}
    `

    const doc = parseLatex(tex)
    expect(doc.blocks.map((b) => ({ kind: b.kind, text: b.text }))).toEqual([
      { kind: 'heading', text: 'Metodologia Experimental' },
      { kind: 'body', text: 'Os ensaios foram conduzidos em temperatura ambiente.' },
      { kind: 'footnote', text: 'Medida com termopar calibrado a 25 °C.' },
      { kind: 'caption', text: 'Figura 1 - Curva tensão-deformação da liga ensaiada.' },
    ])
  })

  it('resolves \\label and \\ref/\\autoref/\\eqref for crossReferencesRule and flags orphan captions', () => {
    const tex = String.raw`
\begin{document}
Os resultados constam na Figura~\ref{fig:micro}, na \autoref{tab:comp} e na Equação~\eqref{eq:tensao}.

\begin{equation}\label{eq:tensao}
\sigma = E \cdot \varepsilon
\end{equation}

\begin{figure}[h]
\caption{Micrografia eletrônica.}
\label{fig:micro}
\end{figure}

\begin{figure}[h]
\caption{Gráfico nunca citado no texto.}
\label{fig:orfa}
\end{figure}

\begin{table}[h]
\caption{Composição química nominal.}
\label{tab:comp}
\end{table}
\end{document}
    `

    const doc = parseLatex(tex)
    const { issues } = auditDocumentDetailed(doc, DEFAULT_AUDIT_CONFIG)

    const crossRefIssues = issues.filter((i) => i.category === 'cross-ref')
    expect(crossRefIssues).toHaveLength(1)
    expect(crossRefIssues[0]).toMatchObject({
      code: 'cross-ref-orphan-caption',
      severity: 'warning',
      matchedText: 'Figura 2 -',
    })
  })

  it('recognizes \\begin{thebibliography} as References section and skips SI/decimal/typography rules inside it', () => {
    const tex = String.raw`
\begin{document}
\section{Introdução}
Os dados iniciais seguem a literatura \cite{silva2020}.

\begin{thebibliography}{9}
\bibitem{silva2020} SILVA, J. Ensaios em 25 um e 192.8 MPa entre 1100-1200 °C. Editora X, 2020.
\end{thebibliography}
\end{document}
    `

    const doc = parseLatex(tex)
    const { issues, stats } = auditDocumentDetailed(doc, DEFAULT_AUDIT_CONFIG)

    expect(stats.skippedReferencesBlocks).toBe(2)
    expect(issues.filter((i) => i.category !== 'citations')).toHaveLength(0)
  })
})
