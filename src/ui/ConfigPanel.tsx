import { useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { AUDIT_PRESETS } from '../core/presets'
import type {
  AuditConfig,
  AuditLanguage,
  AuditPresetId,
  DomainProfilesConfig,
  EnabledRulesConfig,
  RangeStyle,
} from '../core/types'

interface ConfigPanelProps {
  config: AuditConfig
  onSelectPreset: (presetId: Exclude<AuditPresetId, 'custom'>) => void
  onUpdateConfig: (patch: Partial<AuditConfig>) => void
  onAddIgnoredTerm: (term: string) => void
  onRemoveIgnoredTerm: (term: string) => void
  onClose: () => void
}

const RULE_TOGGLES: ReadonlyArray<{ key: keyof EnabledRulesConfig; label: string }> = [
  { key: 'siUnits', label: 'Unidades SI' },
  { key: 'decimals', label: 'Decimais' },
  { key: 'uncertainty', label: 'Incertezas (±)' },
  { key: 'crossRef', label: 'Referências cruzadas' },
  { key: 'typography', label: 'Tipografia e intervalos' },
  { key: 'acronyms', label: 'Siglas não definidas' },
  { key: 'hygiene', label: 'Higiene textual' },
  { key: 'citations', label: 'Citações × Referências' },
]

const DOMAIN_TOGGLES: ReadonlyArray<{ key: keyof DomainProfilesConfig; label: string }> = [
  { key: 'materials', label: 'Eng. de Materiais (ligas, polímeros)' },
  { key: 'chemistry', label: 'Química (fórmulas e fases)' },
  { key: 'computing', label: 'Computação (semver, IP, hex, UTF-8)' },
  { key: 'bioHealth', label: 'Bio / Saúde (pH, p < 0,05, CID, UFC/mL)' },
]

export function ConfigPanel({
  config,
  onSelectPreset,
  onUpdateConfig,
  onAddIgnoredTerm,
  onRemoveIgnoredTerm,
  onClose,
}: ConfigPanelProps) {
  const [termInput, setTermInput] = useState('')

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = termInput.trim()
    if (!trimmed) return
    onAddIgnoredTerm(trimmed)
    setTermInput('')
  }

  const updateWithCustomPreset = (patch: Partial<AuditConfig>) => {
    onUpdateConfig({ ...patch, preset: 'custom' })
  }

  const toggleRule = (key: keyof EnabledRulesConfig, checked: boolean) => {
    updateWithCustomPreset({
      enabledRules: {
        ...config.enabledRules,
        [key]: checked,
      },
    })
  }

  const toggleDomain = (key: keyof DomainProfilesConfig, checked: boolean) => {
    updateWithCustomPreset({
      domainProfiles: {
        ...config.domainProfiles,
        [key]: checked,
      },
    })
  }

  const selectClass =
    'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-slate-400'

  return (
    <section
      aria-label="Configurações da Auditoria"
      className="border-b border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-900/70"
    >
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Parâmetros de Auditoria, Normas e Whitelist
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Alterações são aplicadas imediatamente ao documento carregado e salvas localmente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fechar configurações"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Preset Selector */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Preset de Norma
              </span>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {config.preset === 'custom'
                  ? 'Configuração personalizada pelo usuário.'
                  : AUDIT_PRESETS.find((p) => p.id === config.preset)?.description}
              </p>
            </div>
            <div className="sm:w-72">
              <select
                aria-label="Preset de Norma"
                value={config.preset}
                onChange={(e) => {
                  const val = e.target.value as AuditPresetId
                  if (val !== 'custom') {
                    onSelectPreset(val)
                  }
                }}
                className={selectClass}
              >
                {AUDIT_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">Personalizado</option>
              </select>
            </div>
          </div>
        </div>

        {/* Block 1: Norma e Formatação */}
        <div>
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            1. Norma e Formatação
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Idioma
              </span>
              <select
                value={config.language}
                onChange={(e) =>
                  updateWithCustomPreset({
                    language: e.target.value as AuditLanguage,
                  })
                }
                className={selectClass}
              >
                <option value="pt-BR">Português (vírgula decimal)</option>
                <option value="en-US">Inglês (ponto decimal)</option>
                <option value="es-ES">Espanhol (vírgula decimal)</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Temperatura (°C)
              </span>
              <select
                value={config.celsiusSpace}
                onChange={(e) =>
                  updateWithCustomPreset({
                    celsiusSpace: e.target.value as AuditConfig['celsiusSpace'],
                  })
                }
                className={selectClass}
              >
                <option value="with-space">Com espaço (25 °C)</option>
                <option value="no-space">Sem espaço (25°C)</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Porcentagem (%)
              </span>
              <select
                value={config.percentSpace}
                onChange={(e) =>
                  updateWithCustomPreset({
                    percentSpace: e.target.value as AuditConfig['percentSpace'],
                  })
                }
                className={selectClass}
              >
                <option value="no-space">Sem espaço (10%)</option>
                <option value="with-space">Com espaço (10 %)</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Ângulo plano (°)
              </span>
              <select
                value={config.angleDegreeSpace}
                onChange={(e) =>
                  updateWithCustomPreset({
                    angleDegreeSpace: e.target.value as AuditConfig['angleDegreeSpace'],
                  })
                }
                className={selectClass}
              >
                <option value="no-space">Sem espaço (45°)</option>
                <option value="with-space">Com espaço (45 °)</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Estilo de intervalos
              </span>
              <select
                value={config.preferredRangeStyle}
                onChange={(e) =>
                  updateWithCustomPreset({
                    preferredRangeStyle: e.target.value as RangeStyle,
                  })
                }
                className={selectClass}
              >
                <option value="en-dash">Meia-risca (20–30)</option>
                <option value="word">Palavra (20 a 30 / to)</option>
                <option value="hyphen">Hífen (20-30)</option>
                <option value="any">Não verificar</option>
              </select>
            </label>

            <div className="flex items-end pb-0.5">
              <label className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={config.enforceMultiplicationSign}
                  onChange={(e) =>
                    updateWithCustomPreset({
                      enforceMultiplicationSign: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900 dark:border-slate-600 dark:bg-slate-800"
                />
                <span className="text-xs font-medium">Exigir × (em vez de x)</span>
              </label>
            </div>
          </div>
        </div>

        {/* Block 2: Escopo e Filtros */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            2. Escopo e Regras Ativas
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Ignorar automaticamente:
              </p>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={config.ignoreReferencesSection}
                    onChange={(e) =>
                      updateWithCustomPreset({ ignoreReferencesSection: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300"
                  />
                  Seção de Referências
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={config.ignoreDirectQuotes}
                    onChange={(e) =>
                      updateWithCustomPreset({ ignoreDirectQuotes: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300"
                  />
                  Citações diretas (&ldquo;...&rdquo;)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={config.ignoreTables}
                    onChange={(e) =>
                      updateWithCustomPreset({ ignoreTables: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300"
                  />
                  Tabelas
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={config.ignoreFootnotes}
                    onChange={(e) =>
                      updateWithCustomPreset({ ignoreFootnotes: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300"
                  />
                  Notas de rodapé
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Regras habilitadas:
              </p>
              <div className="flex flex-wrap gap-2">
                {RULE_TOGGLES.map((rule) => (
                  <label
                    key={rule.key}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <input
                      type="checkbox"
                      checked={config.enabledRules[rule.key]}
                      onChange={(e) => toggleRule(rule.key, e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300"
                    />
                    {rule.label}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Block 3: Perfis de Vocabulário e Whitelist */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/60 space-y-3">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              3. Perfis de Vocabulário e Whitelist
            </h3>
            <div className="flex flex-wrap gap-2">
              {DOMAIN_TOGGLES.map((domain) => (
                <label
                  key={domain.key}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <input
                    type="checkbox"
                    checked={config.domainProfiles[domain.key]}
                    onChange={(e) => toggleDomain(domain.key, e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300"
                  />
                  {domain.label}
                </label>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Termos ignorados neste documento ({config.ignoredTerms.length})
              </span>

              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={termInput}
                  onChange={(e) => setTermInput(e.target.value)}
                  placeholder="Ex.: XPT-10mm"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-slate-400"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar
                </button>
              </form>
            </div>

            {config.ignoredTerms.length === 0 ? (
              <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                Nenhum termo personalizado ignorado. Você pode adicionar termos aqui ou clicar em &ldquo;Ignorar termo&rdquo; em qualquer alerta.
              </p>
            ) : (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {config.ignoredTerms.map((term) => (
                  <span
                    key={term}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {term}
                    <button
                      type="button"
                      onClick={() => onRemoveIgnoredTerm(term)}
                      aria-label={`Remover ${term}`}
                      className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
