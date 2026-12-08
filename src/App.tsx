import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  BookMarked,
  Clock,
  Download,
  FilePlus2,
  FileText,
  Loader2,
  MessageSquarePlus,
  XCircle,
} from 'lucide-react'
import { applyPreset } from './core/presets'
import type {
  AuditConfig,
  AuditPresetId,
  AuditStats,
  LintIssue,
  ParsedDocument,
} from './core/types'
import { exportToCsv } from './exporters/csvExporter'
import { exportAnnotatedDocx } from './exporters/docxAnnotator'
import {
  buildAnnotatedDocxFileName,
  buildExportFileName,
  downloadBlob,
  downloadFile,
} from './exporters/download'
import { exportToJson } from './exporters/jsonExporter'
import { exportToMarkdown } from './exporters/markdownExporter'
import { ConfigPanel } from './ui/ConfigPanel'
import { ConfirmDialog } from './ui/ConfirmDialog'
import { DocumentViewer } from './ui/DocumentViewer'
import { Header } from './ui/Header'
import { InputView } from './ui/InputView'
import { IssuesPanel } from './ui/IssuesPanel'
import {
  computeDocumentKey,
  loadIgnoredTerms,
  loadSavedPreferences,
  saveIgnoredTerms,
  savePreferences,
} from './ui/storage'
import { applyTheme, getInitialTheme, saveTheme, type ThemeMode } from './ui/theme'
import { AuditWorkerClient, createAuditClient } from './worker/auditClient'

function isSupersededError(err: unknown): boolean {
  return (
    err instanceof Error &&
    err.message === 'Auditoria substituída por uma nova solicitação.'
  )
}

export function App() {
  const clientRef = useRef<AuditWorkerClient | null>(null)

  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme())
  const [config, setConfig] = useState<AuditConfig>(() => ({
    ...loadSavedPreferences(),
    ignoredTerms: [],
  }))
  const [isConfigOpen, setIsConfigOpen] = useState(false)
  const [isConfirmHomeOpen, setIsConfirmHomeOpen] = useState(false)
  const [isAuditing, setIsAuditing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [doc, setDoc] = useState<ParsedDocument | null>(null)
  const [docKey, setDocKey] = useState<string | null>(null)
  const [originalDocxBytes, setOriginalDocxBytes] = useState<Uint8Array | null>(
    null,
  )
  const [isExportingDocx, setIsExportingDocx] = useState(false)
  const [issues, setIssues] = useState<LintIssue[]>([])
  const [auditStats, setAuditStats] = useState<AuditStats | null>(null)
  const [durationMs, setDurationMs] = useState<number>(0)
  const [auditedAt, setAuditedAt] = useState<string>('')

  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null)
  const [scrollTarget, setScrollTarget] = useState<'document' | 'issues' | null>(
    null,
  )

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    const client = createAuditClient()
    clientRef.current = client
    return () => {
      client.dispose()
      clientRef.current = null
    }
  }, [])

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    saveTheme(next)
  }

  const applyConfigAndReaudit = async (
    nextConfig: AuditConfig,
    targetDoc: ParsedDocument | null = doc,
  ) => {
    setConfig(nextConfig)
    const { ignoredTerms, ...prefs } = nextConfig
    savePreferences(prefs)
    if (docKey) {
      saveIgnoredTerms(docKey, ignoredTerms)
    }

    if (!targetDoc || !clientRef.current) return

    setIsAuditing(true)
    setErrorMessage(null)
    try {
      const result = await clientRef.current.reauditDocument(targetDoc, nextConfig)
      setDoc(result.document)
      setIssues(result.issues)
      setAuditStats(result.stats)
      setDurationMs(result.durationMs)
      setAuditedAt(new Date().toISOString())
      setSelectedIssueId(null)
    } catch (err) {
      if (!isSupersededError(err)) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Erro ao reauditar o documento.',
        )
      }
    } finally {
      setIsAuditing(false)
    }
  }

  const handleSelectPreset = (presetId: Exclude<AuditPresetId, 'custom'>) => {
    const nextConfig = applyPreset(presetId, config.ignoredTerms)
    void applyConfigAndReaudit(nextConfig)
  }

  const handleUpdateConfig = (patch: Partial<AuditConfig>) => {
    const nextConfig: AuditConfig = { ...config, ...patch }
    void applyConfigAndReaudit(nextConfig)
  }

  const handleAddIgnoredTerm = (term: string) => {
    const trimmed = term.trim()
    if (!trimmed) return
    const exists = config.ignoredTerms.some(
      (t) => t.toLowerCase() === trimmed.toLowerCase(),
    )
    if (exists) return

    const nextConfig: AuditConfig = {
      ...config,
      ignoredTerms: [...config.ignoredTerms, trimmed],
    }
    void applyConfigAndReaudit(nextConfig)
  }

  const handleRemoveIgnoredTerm = (term: string) => {
    const nextConfig: AuditConfig = {
      ...config,
      ignoredTerms: config.ignoredTerms.filter((t) => t !== term),
    }
    void applyConfigAndReaudit(nextConfig)
  }

  const handleAuditFile = async (file: File) => {
    if (!clientRef.current) return
    setIsAuditing(true)
    setErrorMessage(null)

    try {
      const key = computeDocumentKey(
        file.name,
        `${file.size}:${file.lastModified}`,
      )
      const savedIgnored = loadIgnoredTerms(key)
      const nextConfig: AuditConfig = {
        ...config,
        ignoredTerms: savedIgnored,
      }

      setDocKey(key)
      setOriginalDocxBytes(null)
      setConfig(nextConfig)

      const isTex = file.name.toLowerCase().endsWith('.tex')
      let result
      if (isTex) {
        setOriginalDocxBytes(null)
        result = await clientRef.current.auditLatex(
          await file.text(),
          file.name,
          nextConfig,
        )
      } else {
        const buffer = await file.arrayBuffer()
        setOriginalDocxBytes(new Uint8Array(buffer.slice(0)))
        result = await clientRef.current.auditDocx(
          buffer,
          file.name,
          nextConfig,
        )
      }
      setDoc(result.document)
      setIssues(result.issues)
      setAuditStats(result.stats)
      setDurationMs(result.durationMs)
      setAuditedAt(new Date().toISOString())
      setSelectedIssueId(null)
      setScrollTarget(null)
    } catch (err) {
      if (!isSupersededError(err)) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Não foi possível ler o arquivo selecionado.',
        )
      }
    } finally {
      setIsAuditing(false)
    }
  }

  const handleAuditText = async (
    text: string,
    sourceName = 'texto_colado.txt',
  ) => {
    if (!clientRef.current) return
    setIsAuditing(true)
    setErrorMessage(null)

    try {
      const key = computeDocumentKey(sourceName, text)
      const savedIgnored = loadIgnoredTerms(key)
      const nextConfig: AuditConfig = {
        ...config,
        ignoredTerms: savedIgnored,
      }

      setDocKey(key)
      setOriginalDocxBytes(null)
      setConfig(nextConfig)

      const result = await clientRef.current.auditText(
        text,
        nextConfig,
        sourceName,
      )
      setDoc(result.document)
      setIssues(result.issues)
      setAuditStats(result.stats)
      setDurationMs(result.durationMs)
      setAuditedAt(new Date().toISOString())
      setSelectedIssueId(null)
      setScrollTarget(null)
    } catch (err) {
      if (!isSupersededError(err)) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Erro ao auditar o texto.',
        )
      }
    } finally {
      setIsAuditing(false)
    }
  }

  const handleResetDocument = () => {
    setDoc(null)
    setDocKey(null)
    setOriginalDocxBytes(null)
    setIsExportingDocx(false)
    setIssues([])
    setAuditStats(null)
    setDurationMs(0)
    setAuditedAt('')
    setSelectedIssueId(null)
    setScrollTarget(null)
    setErrorMessage(null)
    setConfig((prev) => ({ ...prev, ignoredTerms: [] }))
  }

  const handleRequestGoHome = () => {
    if (doc !== null) {
      setIsConfirmHomeOpen(true)
      return
    }
    setIsConfigOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleConfirmGoHome = () => {
    setIsConfirmHomeOpen(false)
    handleResetDocument()
  }

  const handleExport = (format: 'md' | 'csv' | 'json') => {
    if (!doc) return
    const report = {
      fileName: doc.sourceName,
      auditedAt: auditedAt || new Date().toISOString(),
      durationMs,
      config,
      issues,
    }

    if (format === 'json') {
      downloadFile(
        exportToJson(report),
        buildExportFileName(doc.sourceName, 'json'),
        'application/json;charset=utf-8',
      )
    } else if (format === 'csv') {
      downloadFile(
        exportToCsv(report),
        buildExportFileName(doc.sourceName, 'csv'),
        'text/csv;charset=utf-8',
      )
    } else {
      downloadFile(
        exportToMarkdown(report),
        buildExportFileName(doc.sourceName, 'md'),
        'text/markdown;charset=utf-8',
      )
    }
  }

  const handleExportAnnotatedDocx = async () => {
    if (!doc || !originalDocxBytes || issues.length === 0) return
    setIsExportingDocx(true)
    setErrorMessage(null)
    try {
      const { blob } = await exportAnnotatedDocx(
        originalDocxBytes,
        doc,
        issues,
      )
      downloadBlob(blob, buildAnnotatedDocxFileName(doc.sourceName))
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o arquivo .docx anotado.',
      )
    } finally {
      setIsExportingDocx(false)
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length
  const warningCount = issues.filter((i) => i.severity === 'warning').length

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Header
        isConfigOpen={isConfigOpen}
        onToggleConfig={() => setIsConfigOpen((prev) => !prev)}
        ignoredCount={config.ignoredTerms.length}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        hasDocument={doc !== null}
        onRequestGoHome={handleRequestGoHome}
      />

      {isConfigOpen && (
        <ConfigPanel
          config={config}
          onSelectPreset={handleSelectPreset}
          onUpdateConfig={handleUpdateConfig}
          onAddIgnoredTerm={handleAddIgnoredTerm}
          onRemoveIgnoredTerm={handleRemoveIgnoredTerm}
          onClose={() => setIsConfigOpen(false)}
        />
      )}

      <main>
        {!doc ? (
          <InputView
            isAuditing={isAuditing}
            errorMessage={errorMessage}
            onAuditFile={handleAuditFile}
            onAuditText={handleAuditText}
            onClearError={() => setErrorMessage(null)}
          />
        ) : (
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            {/* Summary Bar */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-slate-600 dark:text-slate-400" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {doc.sourceName}
                    </p>
                    <p className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                      <Clock className="h-3 w-3" />
                      Auditado em {durationMs.toFixed(1)} ms
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-800 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
                    <XCircle className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                    {errorCount} {errorCount === 1 ? 'Erro técnico' : 'Erros técnicos'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    {warningCount}{' '}
                    {warningCount === 1
                      ? 'Sugestão de padronização'
                      : 'Sugestões de padronização'}
                  </span>
                  {auditStats && auditStats.skippedReferencesBlocks > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <BookMarked className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                      {auditStats.skippedReferencesBlocks}{' '}
                      {auditStats.skippedReferencesBlocks === 1
                        ? 'bloco de Referências ignorado'
                        : 'blocos de Referências ignorados'}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExport('md')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Markdown
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('csv')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('json')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  JSON
                </button>
                {originalDocxBytes !== null && issues.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportAnnotatedDocx}
                    disabled={isExportingDocx}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
                  >
                    {isExportingDocx ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                    )}
                    DOCX anotado
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRequestGoHome}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  Novo documento
                </button>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200"
              >
                {errorMessage}
              </div>
            )}

            {/* Two-column results workspace */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <DocumentViewer
                  document={doc}
                  issues={issues}
                  selectedIssueId={selectedIssueId}
                  scrollTarget={scrollTarget}
                  onSelectIssue={(id) => {
                    setSelectedIssueId(id)
                    setScrollTarget('issues')
                  }}
                />
              </div>

              <div className="lg:col-span-5">
                <IssuesPanel
                  issues={issues}
                  selectedIssueId={selectedIssueId}
                  scrollTarget={scrollTarget}
                  onSelectIssue={(id) => {
                    setSelectedIssueId(id)
                    setScrollTarget('document')
                  }}
                  onIgnoreTerm={handleAddIgnoredTerm}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      <ConfirmDialog
        open={isConfirmHomeOpen}
        title="Voltar para a tela inicial?"
        description="O documento atual e os resultados desta auditoria serão fechados. Suas configurações e termos ignorados continuam salvos no navegador."
        cancelLabel="Continuar revisando"
        confirmLabel="Sim, voltar ao início"
        onCancel={() => setIsConfirmHomeOpen(false)}
        onConfirm={handleConfirmGoHome}
      />
    </div>
  )
}

export default App
