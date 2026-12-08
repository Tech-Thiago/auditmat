import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, EyeOff } from 'lucide-react'
import type { IssueCategory, IssueSeverity, LintIssue } from '../core/types'
import { CATEGORY_LABELS, SEVERITY_LABELS } from '../exporters/types'
import { MVP_CATEGORIES } from './constants'

interface IssuesPanelProps {
  issues: readonly LintIssue[]
  selectedIssueId: string | null
  scrollTarget: 'document' | 'issues' | null
  onSelectIssue: (issueId: string) => void
  onIgnoreTerm: (term: string) => void
}

export function IssuesPanel({
  issues,
  selectedIssueId,
  scrollTarget,
  onSelectIssue,
  onIgnoreTerm,
}: IssuesPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<'all' | IssueSeverity>('all')
  const [categoryFilter, setCategoryFilter] = useState<'all' | IssueCategory>('all')
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map())

  useEffect(() => {
    if (scrollTarget === 'issues' && selectedIssueId) {
      const el = cardRefs.current.get(selectedIssueId)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      }
    }
  }, [selectedIssueId, scrollTarget])

  const filteredIssues = useMemo(() => {
    return issues.filter((issue) => {
      if (severityFilter !== 'all' && issue.severity !== severityFilter) {
        return false
      }
      if (categoryFilter !== 'all' && issue.category !== categoryFilter) {
        return false
      }
      return true
    })
  }, [issues, severityFilter, categoryFilter])

  const errorCount = issues.filter((i) => i.severity === 'error').length
  const warningCount = issues.filter((i) => i.severity === 'warning').length

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Alertas Encontrados ({filteredIssues.length})
          </h2>
          {issues.length > 0 && (severityFilter !== 'all' || categoryFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSeverityFilter('all')
                setCategoryFilter('all')
              }}
              className="text-xs font-medium text-slate-600 underline hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Limpar filtros
            </button>
          )}
        </div>

        {issues.length > 0 && (
          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSeverityFilter('all')}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  severityFilter === 'all'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                Todos ({issues.length})
              </button>
              <button
                type="button"
                onClick={() => setSeverityFilter('error')}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  severityFilter === 'error'
                    ? 'bg-red-600 text-white dark:bg-red-500'
                    : 'bg-red-50 text-red-800 hover:bg-red-100 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25'
                }`}
              >
                Erros ({errorCount})
              </button>
              <button
                type="button"
                onClick={() => setSeverityFilter('warning')}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  severityFilter === 'warning'
                    ? 'bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25'
                }`}
              >
                Padronização ({warningCount})
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                  categoryFilter === 'all'
                    ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                Todas categorias
              </button>
              {MVP_CATEGORIES.map((cat) => {
                const count = issues.filter((i) => i.category === cat.id).length
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                      categoryFilter === cat.id
                        ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {cat.label} ({count})
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <div className="max-h-[70vh] overflow-y-auto p-4">
        {issues.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50/70 px-6 py-12 text-center dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <CheckCircle2 className="mb-3 h-10 w-10 text-emerald-600 dark:text-emerald-400" />
            <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-200">
              Nenhum problema técnico encontrado com as regras atuais
            </p>
            <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300/80">
              Unidades SI, separadores decimais, incertezas, referências, tipografia, siglas, higiene textual e citações estão em conformidade.
            </p>
          </div>
        ) : filteredIssues.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Nenhum alerta corresponde aos filtros selecionados.
          </p>
        ) : (
          <div className="space-y-2.5">
            {filteredIssues.map((issue) => {
              const isSelected = issue.id === selectedIssueId
              const isError = issue.severity === 'error'
              return (
                <div
                  key={issue.id}
                  ref={(el) => {
                    if (el) {
                      cardRefs.current.set(issue.id, el)
                    } else {
                      cardRefs.current.delete(issue.id)
                    }
                  }}
                  onClick={() => onSelectIssue(issue.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onSelectIssue(issue.id)
                    }
                  }}
                  className={`cursor-pointer rounded-xl border p-3.5 transition ${
                    isSelected
                      ? 'border-slate-900 bg-slate-50 ring-2 ring-slate-900/15 dark:border-slate-300 dark:bg-slate-800/80 dark:ring-slate-100/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          isError
                            ? 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                        }`}
                      >
                        {SEVERITY_LABELS[issue.severity] ?? issue.severity}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {CATEGORY_LABELS[issue.category] ?? issue.category}
                      </span>
                      {issue.standardRef && (
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                          {issue.standardRef}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onIgnoreTerm(issue.ignorableTerm ?? issue.matchedText)
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                    >
                      <EyeOff className="h-3 w-3" />
                      Ignorar termo
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs">
                    <span
                      className={`whitespace-pre rounded px-1.5 py-0.5 font-semibold ${
                        isError
                          ? 'bg-red-50 text-red-900 dark:bg-red-500/20 dark:text-red-200'
                          : 'bg-amber-50 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                      }`}
                    >
                      {issue.matchedText}
                    </span>
                    {issue.suggestion && (
                      <>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                        <span className="whitespace-pre rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
                          {issue.suggestion}
                        </span>
                      </>
                    )}
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {issue.message}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
