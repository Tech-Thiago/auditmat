import { ArrowLeft, Moon, ShieldCheck, SlidersHorizontal, Sun } from 'lucide-react'
import type { ThemeMode } from './theme'

interface HeaderProps {
  isConfigOpen: boolean
  onToggleConfig: () => void
  ignoredCount: number
  theme: ThemeMode
  onToggleTheme: () => void
  hasDocument?: boolean
  onRequestGoHome?: () => void
}

export function Header({
  isConfigOpen,
  onToggleConfig,
  ignoredCount,
  theme,
  onToggleTheme,
  hasDocument = false,
  onRequestGoHome,
}: HeaderProps) {
  const isDark = theme === 'dark'
  const themeLabel = isDark ? 'Ativar modo claro' : 'Ativar modo escuro'

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRequestGoHome}
            title="Voltar para a tela inicial"
            className="group flex cursor-pointer items-center gap-3 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
          >
            <svg
              viewBox="0 0 64 64"
              fill="none"
              aria-hidden="true"
              className="h-10 w-10 shrink-0 rounded-xl shadow-sm transition group-hover:opacity-95 dark:ring-1 dark:ring-slate-700"
            >
              <rect width="64" height="64" rx="14" fill="#0f172a" />
              <path
                d="M32 10 L43 17 L50 24 L50 42 L32 53 L14 42 L14 21 Z"
                stroke="#10b981"
                strokeWidth="4"
                strokeLinejoin="round"
              />
              <path
                d="M43 17 V24 H50"
                stroke="#10b981"
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
              <path
                d="M23 33.5 L29.5 40 L42 26.5"
                stroke="#34d399"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 transition group-hover:text-slate-700 dark:text-slate-100 dark:group-hover:text-white">
                AuditMat
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Auditor Técnico para Engenharia de Materiais
              </p>
            </div>
          </button>
          <span className="hidden self-start rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 sm:inline-flex sm:items-center sm:gap-1 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            Processamento 100% local no navegador
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 sm:hidden dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <ShieldCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
            100% local
          </span>

          {hasDocument && (
            <button
              type="button"
              onClick={onRequestGoHome}
              title="Voltar para a tela inicial"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="sm:hidden">Início</span>
              <span className="hidden sm:inline">Voltar ao início</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={themeLabel}
            title={themeLabel}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-slate-700" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleConfig}
            aria-expanded={isConfigOpen}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition ${
              isConfigOpen
                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Configurações da Auditoria</span>
            {ignoredCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs font-semibold ${
                  isConfigOpen
                    ? 'bg-emerald-400/20 text-emerald-200 dark:bg-slate-900/15 dark:text-slate-900'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {ignoredCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  )
}
