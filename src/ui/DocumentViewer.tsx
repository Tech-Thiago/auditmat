import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import type { BlockRun, DocumentBlock, LintIssue, ParsedDocument } from '../core/types'

interface DocumentViewerProps {
  document: ParsedDocument
  issues: readonly LintIssue[]
  selectedIssueId: string | null
  scrollTarget: 'document' | 'issues' | null
  onSelectIssue: (issueId: string) => void
}

interface TextSegment {
  start: number
  end: number
  script?: 'sub' | 'sup'
  isEquation?: boolean
  issue?: LintIssue
}

function buildBlockSegments(
  text: string,
  runs: readonly BlockRun[] | undefined,
  blockIssues: readonly LintIssue[],
): TextSegment[] {
  const boundaries = new Set<number>([0, text.length])

  if (runs) {
    for (const run of runs) {
      if (run.start >= 0 && run.end <= text.length && run.end > run.start) {
        boundaries.add(run.start)
        boundaries.add(run.end)
      }
    }
  }

  for (const issue of blockIssues) {
    if (issue.start >= 0 && issue.end <= text.length && issue.end > issue.start) {
      boundaries.add(issue.start)
      boundaries.add(issue.end)
    }
  }

  const sortedPoints = Array.from(boundaries).sort((a, b) => a - b)
  const segments: TextSegment[] = []

  for (let i = 0; i < sortedPoints.length - 1; i++) {
    const start = sortedPoints[i]
    const end = sortedPoints[i + 1]
    if (end <= start) continue

    const activeRun = runs?.find((r) => r.start <= start && r.end >= end)
    // Prefer error severity if multiple issues overlap
    const overlapping = blockIssues.filter(
      (iss) => iss.start <= start && iss.end >= end,
    )
    const activeIssue =
      overlapping.find((iss) => iss.severity === 'error') ?? overlapping[0]

    segments.push({
      start,
      end,
      script: activeRun?.script,
      isEquation: activeRun?.isEquation,
      issue: activeIssue,
    })
  }

  return segments
}

export function DocumentViewer({
  document,
  issues,
  selectedIssueId,
  scrollTarget,
  onSelectIssue,
}: DocumentViewerProps) {
  const issueRefs = useRef<Map<string, HTMLButtonElement>>(new Map())

  const issuesByBlock = useMemo(() => {
    const map = new Map<string, LintIssue[]>()
    for (const issue of issues) {
      const list = map.get(issue.blockId) ?? []
      list.push(issue)
      map.set(issue.blockId, list)
    }
    return map
  }, [issues])

  useEffect(() => {
    if (scrollTarget === 'document' && selectedIssueId) {
      const el = issueRefs.current.get(selectedIssueId)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }
  }, [selectedIssueId, scrollTarget])

  const renderBlockContent = (block: DocumentBlock): ReactNode => {
    const blockIssues = issuesByBlock.get(block.id) ?? []
    const segments = buildBlockSegments(block.text, block.runs, blockIssues)
    const seenPrimaryIds = new Set<string>()

    return segments.map((seg) => {
      const slice = block.text.slice(seg.start, seg.end)
      let inner: ReactNode = slice

      if (seg.script === 'sub') {
        inner = <sub>{slice}</sub>
      } else if (seg.script === 'sup') {
        inner = <sup>{slice}</sup>
      }

      if (seg.isEquation) {
        inner = (
          <span
            title="Equação nativa do Word protegida"
            className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.9em] text-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {inner}
          </span>
        )
      }

      if (!seg.issue) {
        return <span key={`${block.id}:${seg.start}-${seg.end}`}>{inner}</span>
      }

      const iss = seg.issue
      const isSelected = iss.id === selectedIssueId
      const isPrimarySegment = !seenPrimaryIds.has(iss.id)
      if (isPrimarySegment) {
        seenPrimaryIds.add(iss.id)
      }

      const colorClasses =
        iss.severity === 'error'
          ? 'bg-red-100/90 text-red-950 border-b-2 border-red-500 hover:bg-red-200/80 dark:bg-red-500/25 dark:text-red-200 dark:border-red-400 dark:hover:bg-red-500/35'
          : 'bg-amber-100/90 text-amber-950 border-b-2 border-amber-500 hover:bg-amber-200/80 dark:bg-amber-500/25 dark:text-amber-200 dark:border-amber-400 dark:hover:bg-amber-500/35'

      return (
        <button
          key={`${block.id}:${seg.start}-${seg.end}:${iss.id}`}
          type="button"
          ref={(el) => {
            if (!isPrimarySegment) return
            if (el) {
              issueRefs.current.set(iss.id, el)
            } else {
              issueRefs.current.delete(iss.id)
            }
          }}
          onClick={() => onSelectIssue(iss.id)}
          title={iss.message}
          className={`inline cursor-pointer rounded-xs px-0.5 text-left transition ${colorClasses} ${
            isSelected
              ? 'ring-2 ring-slate-900 ring-offset-1 dark:ring-slate-100 dark:ring-offset-slate-900'
              : ''
          }`}
        >
          {inner}
        </button>
      )
    })
  }

  // Group consecutive table-cell blocks sharing the same tableIndex into HTML tables
  const renderedItems: ReactNode[] = []
  const blocks = document.blocks
  let idx = 0

  while (idx < blocks.length) {
    const block = blocks[idx]

    if (block.kind === 'table-cell' && block.meta?.tableIndex !== undefined) {
      const tableIdx = block.meta.tableIndex
      const tableBlocks: DocumentBlock[] = []
      while (
        idx < blocks.length &&
        blocks[idx].kind === 'table-cell' &&
        blocks[idx].meta?.tableIndex === tableIdx
      ) {
        tableBlocks.push(blocks[idx])
        idx++
      }

      const rowsMap = new Map<number, DocumentBlock[]>()
      for (const cellBlock of tableBlocks) {
        const rIdx = cellBlock.meta?.rowIndex ?? 0
        const rowList = rowsMap.get(rIdx) ?? []
        rowList.push(cellBlock)
        rowsMap.set(rIdx, rowList)
      }

      const sortedRows = Array.from(rowsMap.entries()).sort((a, b) => a[0] - b[0])

      renderedItems.push(
        <div key={`table-${tableIdx}-${tableBlocks[0].id}`} className="my-4 overflow-x-auto">
          <table className="w-full border-collapse rounded-lg border border-slate-200 text-xs dark:border-slate-700">
            <tbody>
              {sortedRows.map(([rowIdx, rowCells]) => (
                <tr
                  key={`row-${rowIdx}`}
                  className="border-b border-slate-200 last:border-b-0 dark:border-slate-700"
                >
                  {rowCells.map((cell) => (
                    <td
                      key={cell.id}
                      className="border-r border-slate-200 px-3 py-2 align-top text-slate-700 last:border-r-0 dark:border-slate-700 dark:text-slate-300"
                    >
                      {renderBlockContent(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      )
      continue
    }

    if (block.kind === 'heading') {
      const level = block.meta?.headingLevel ?? 1
      const sizeClass =
        level === 1
          ? 'text-lg font-bold text-slate-900 dark:text-slate-100 mt-5 first:mt-0'
          : 'text-base font-semibold text-slate-800 dark:text-slate-200 mt-4 first:mt-0'
      renderedItems.push(
        <div key={block.id} className={`${sizeClass} leading-snug whitespace-pre-wrap`}>
          {renderBlockContent(block)}
        </div>,
      )
    } else if (block.kind === 'caption') {
      renderedItems.push(
        <div
          key={block.id}
          className="my-2 rounded-lg border-l-4 border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 whitespace-pre-wrap dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-300"
        >
          {renderBlockContent(block)}
        </div>,
      )
    } else if (block.kind === 'footnote') {
      renderedItems.push(
        <div
          key={block.id}
          className="mt-3 border-t border-slate-200 pt-2 text-xs text-slate-500 whitespace-pre-wrap dark:border-slate-800 dark:text-slate-400"
        >
          <span className="mr-1.5 font-semibold text-slate-600 dark:text-slate-300">
            Nota:
          </span>
          {renderBlockContent(block)}
        </div>,
      )
    } else {
      renderedItems.push(
        <p
          key={block.id}
          className="my-3 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap dark:text-slate-200"
        >
          {renderBlockContent(block)}
        </p>,
      )
    }

    idx++
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Visualizador do Documento
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {document.blocks.length} bloco(s)
        </span>
      </div>

      <div className="max-h-[70vh] overflow-y-auto px-6 py-5">
        {renderedItems.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Nenhum bloco de texto encontrado neste documento.
          </p>
        ) : (
          renderedItems
        )}
      </div>
    </div>
  )
}
