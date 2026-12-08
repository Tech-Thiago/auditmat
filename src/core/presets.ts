import {
  DEFAULT_DOMAIN_PROFILES,
  DEFAULT_ENABLED_RULES,
  type AuditConfig,
  type AuditPresetId,
} from './types'

export type PresetDefinition = {
  id: Exclude<AuditPresetId, 'custom'>
  label: string
  description: string
  config: Omit<AuditConfig, 'ignoredTerms'>
}

export const AUDIT_PRESETS: ReadonlyArray<PresetDefinition> = [
  {
    id: 'abnt',
    label: 'ABNT (Brasil)',
    description: 'Português (vírgula decimal), 25 °C, 10%, 45°, meia-risca e ×.',
    config: {
      preset: 'abnt',
      language: 'pt-BR',
      celsiusSpace: 'with-space',
      percentSpace: 'no-space',
      angleDegreeSpace: 'no-space',
      enforceMultiplicationSign: true,
      preferredRangeStyle: 'en-dash',
      ignoreReferencesSection: true,
      ignoreDirectQuotes: true,
      ignoreFootnotes: false,
      ignoreTables: false,
      enabledRules: { ...DEFAULT_ENABLED_RULES },
      domainProfiles: { ...DEFAULT_DOMAIN_PROFILES },
    },
  },
  {
    id: 'ieee',
    label: 'IEEE / ASME (EUA)',
    description: 'Inglês (ponto decimal), 25 °C, 10%, 45°, meia-risca e ×.',
    config: {
      preset: 'ieee',
      language: 'en-US',
      celsiusSpace: 'with-space',
      percentSpace: 'no-space',
      angleDegreeSpace: 'no-space',
      enforceMultiplicationSign: true,
      preferredRangeStyle: 'en-dash',
      ignoreReferencesSection: true,
      ignoreDirectQuotes: true,
      ignoreFootnotes: false,
      ignoreTables: false,
      enabledRules: { ...DEFAULT_ENABLED_RULES },
      domainProfiles: { ...DEFAULT_DOMAIN_PROFILES },
    },
  },
  {
    id: 'nature-elsevier',
    label: 'Nature / Elsevier / Springer',
    description: 'Inglês internacional (ponto decimal), 25 °C, 10%, 45°, meia-risca.',
    config: {
      preset: 'nature-elsevier',
      language: 'en-US',
      celsiusSpace: 'with-space',
      percentSpace: 'no-space',
      angleDegreeSpace: 'no-space',
      enforceMultiplicationSign: true,
      preferredRangeStyle: 'en-dash',
      ignoreReferencesSection: true,
      ignoreDirectQuotes: true,
      ignoreFootnotes: false,
      ignoreTables: false,
      enabledRules: { ...DEFAULT_ENABLED_RULES },
      domainProfiles: { ...DEFAULT_DOMAIN_PROFILES },
    },
  },
  {
    id: 'iso-es',
    label: 'Acadêmico Espanhol (ISO/UNE)',
    description: 'Espanhol (vírgula decimal), 25 °C, 10 %, 45°, meia-risca e ×.',
    config: {
      preset: 'iso-es',
      language: 'es-ES',
      celsiusSpace: 'with-space',
      percentSpace: 'with-space',
      angleDegreeSpace: 'no-space',
      enforceMultiplicationSign: true,
      preferredRangeStyle: 'en-dash',
      ignoreReferencesSection: true,
      ignoreDirectQuotes: true,
      ignoreFootnotes: false,
      ignoreTables: false,
      enabledRules: { ...DEFAULT_ENABLED_RULES },
      domainProfiles: { ...DEFAULT_DOMAIN_PROFILES },
    },
  },
]

export function applyPreset(
  presetId: Exclude<AuditPresetId, 'custom'>,
  ignoredTerms: readonly string[] = [],
): AuditConfig {
  const found = AUDIT_PRESETS.find((p) => p.id === presetId) ?? AUDIT_PRESETS[0]
  return {
    ...found.config,
    enabledRules: { ...found.config.enabledRules },
    domainProfiles: { ...found.config.domainProfiles },
    ignoredTerms: [...ignoredTerms],
  }
}
