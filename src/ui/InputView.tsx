import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import {
  AlertCircle,
  FileText,
  FileUp,
  Loader2,
  Sparkles,
} from 'lucide-react'
import { SAMPLE_REPORT_TEXT } from './constants'

interface InputViewProps {
  isAuditing: boolean
  errorMessage: string | null
  onAuditFile: (file: File) => void
  onAuditText: (text: string, sourceName?: string) => void
  onClearError: () => void
}

export function InputView({
  isAuditing,
  errorMessage,
  onAuditFile,
  onAuditText,
  onClearError,
}: InputViewProps) {
  const [activeTab, setActiveTab] = useState<'docx' | 'text'>('docx')
  const [plainText, setPlainText] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const displayedError = localError ?? errorMessage

  const validateAndSubmitFile = (file: File | undefined) => {
    if (!file) return
    setLocalError(null)
    onClearError()

    const lowerName = file.name.toLowerCase()
    if (!lowerName.endsWith('.docx') && !lowerName.endsWith('.tex')) {
      setLocalError(
        'Formato não suportado. Selecione um arquivo Word (.docx) ou LaTeX (.tex).',
      )
      return
    }

    onAuditFile(file)
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    validateAndSubmitFile(file)
    e.target.value = ''
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    validateAndSubmitFile(file)
  }

  const handleLoadSample = () => {
    setLocalError(null)
    onClearError()
    setActiveTab('text')
    setPlainText(SAMPLE_REPORT_TEXT)
    onAuditText(SAMPLE_REPORT_TEXT, 'exemplo_relatorio_materiais.txt')
  }

  const handleSubmitText = () => {
    if (!plainText.trim()) {
      setLocalError('Cole ou digite um texto técnico antes de iniciar a auditoria.')
      return
    }
    setLocalError(null)
    onClearError()
    onAuditText(plainText, 'texto_colado.txt')
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Auditar documento científico
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Verificação determinística de unidades SI, decimais, incertezas, referências cruzadas e tipografia.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadSample}
          disabled={isAuditing}
          className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
        >
          <Sparkles className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          Carregar texto de exemplo
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex border-b border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={() => {
              setActiveTab('docx')
              setLocalError(null)
            }}
            className={`flex flex-1 items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition ${
              activeTab === 'docx'
                ? 'border-b-2 border-slate-900 bg-white text-slate-900 dark:border-slate-100 dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <FileUp className="h-4 w-4" />
            Enviar .docx ou .tex
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('text')
              setLocalError(null)
            }}
            className={`flex flex-1 items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition ${
              activeTab === 'text'
                ? 'border-b-2 border-slate-900 bg-white text-slate-900 dark:border-slate-100 dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="h-4 w-4" />
            Colar texto
          </button>
        </div>

        <div className="p-6">
          {displayedError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <span>{displayedError}</span>
            </div>
          )}

          {activeTab === 'docx' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition ${
                isDragging
                  ? 'border-slate-900 bg-slate-50 dark:border-slate-200 dark:bg-slate-800/60'
                  : 'border-slate-300 bg-slate-50/40 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-950/50 dark:hover:border-slate-500'
              }`}
            >
              {isAuditing ? (
                <div className="flex flex-col items-center gap-3">
                  <Loader2 className="h-8 w-8 animate-spin text-slate-700 dark:text-slate-300" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Processando XML e executando regras localmente...
                  </p>
                </div>
              ) : (
                <>
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <FileUp className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Arraste e solte seu arquivo{' '}
                    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs dark:bg-slate-800 dark:text-slate-200">
                      .docx
                    </code>{' '}
                    ou{' '}
                    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs dark:bg-slate-800 dark:text-slate-200">
                      .tex
                    </code>{' '}
                    aqui
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Relatórios de IC, TCCs, dissertações ou artigos — nenhum dado sai do seu navegador.
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".docx,.tex,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/x-tex,text/x-tex"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                  >
                    Selecionar arquivo .docx ou .tex
                  </button>
                </>
              )}
            </div>
          ) : (
            <div>
              <textarea
                value={plainText}
                onChange={(e) => setPlainText(e.target.value)}
                rows={12}
                placeholder="Cole aqui o texto do seu relatório, TCC ou artigo científico..."
                className="w-full rounded-xl border border-slate-300 bg-white p-4 font-sans text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-slate-400"
              />
              <div className="mt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleSubmitText}
                  disabled={isAuditing}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  {isAuditing && <Loader2 className="h-4 w-4 animate-spin" />}
                  Auditar texto
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
