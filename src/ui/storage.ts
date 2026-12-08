import {
  DEFAULT_AUDIT_CONFIG,
  DEFAULT_DOMAIN_PROFILES,
  DEFAULT_ENABLED_RULES,
  type AuditConfig,
} from '../core/types'

const PREFS_KEY = 'auditmat:config:v1'
const IGNORED_PREFIX = 'auditmat:ignored:v1:'

export type AuditPreferences = Omit<AuditConfig, 'ignoredTerms'>

function defaultPreferences(): AuditPreferences {
  const { ignoredTerms: _ignored, ...rest } = DEFAULT_AUDIT_CONFIG
  return {
    ...rest,
    enabledRules: { ...DEFAULT_ENABLED_RULES },
    domainProfiles: { ...DEFAULT_DOMAIN_PROFILES },
  }
}

export function loadSavedPreferences(): AuditPreferences {
  const defaults = defaultPreferences()
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as Partial<AuditPreferences>

    return {
      preset:
        parsed.preset === 'abnt' ||
        parsed.preset === 'ieee' ||
        parsed.preset === 'nature-elsevier' ||
        parsed.preset === 'iso-es' ||
        parsed.preset === 'custom'
          ? parsed.preset
          : defaults.preset,
      language:
        parsed.language === 'en-US' || parsed.language === 'es-ES' || parsed.language === 'pt-BR'
          ? parsed.language
          : defaults.language,
      celsiusSpace:
        parsed.celsiusSpace === 'no-space' || parsed.celsiusSpace === 'with-space'
          ? parsed.celsiusSpace
          : defaults.celsiusSpace,
      percentSpace:
        parsed.percentSpace === 'with-space' || parsed.percentSpace === 'no-space'
          ? parsed.percentSpace
          : defaults.percentSpace,
      angleDegreeSpace:
        parsed.angleDegreeSpace === 'with-space' || parsed.angleDegreeSpace === 'no-space'
          ? parsed.angleDegreeSpace
          : defaults.angleDegreeSpace,
      enforceMultiplicationSign:
        typeof parsed.enforceMultiplicationSign === 'boolean'
          ? parsed.enforceMultiplicationSign
          : defaults.enforceMultiplicationSign,
      preferredRangeStyle:
        parsed.preferredRangeStyle === 'en-dash' ||
        parsed.preferredRangeStyle === 'word' ||
        parsed.preferredRangeStyle === 'hyphen' ||
        parsed.preferredRangeStyle === 'any'
          ? parsed.preferredRangeStyle
          : defaults.preferredRangeStyle,
      ignoreReferencesSection:
        typeof parsed.ignoreReferencesSection === 'boolean'
          ? parsed.ignoreReferencesSection
          : defaults.ignoreReferencesSection,
      ignoreDirectQuotes:
        typeof parsed.ignoreDirectQuotes === 'boolean'
          ? parsed.ignoreDirectQuotes
          : defaults.ignoreDirectQuotes,
      ignoreFootnotes:
        typeof parsed.ignoreFootnotes === 'boolean'
          ? parsed.ignoreFootnotes
          : defaults.ignoreFootnotes,
      ignoreTables:
        typeof parsed.ignoreTables === 'boolean'
          ? parsed.ignoreTables
          : defaults.ignoreTables,
      enabledRules: {
        siUnits:
          typeof parsed.enabledRules?.siUnits === 'boolean'
            ? parsed.enabledRules.siUnits
            : DEFAULT_ENABLED_RULES.siUnits,
        decimals:
          typeof parsed.enabledRules?.decimals === 'boolean'
            ? parsed.enabledRules.decimals
            : DEFAULT_ENABLED_RULES.decimals,
        uncertainty:
          typeof parsed.enabledRules?.uncertainty === 'boolean'
            ? parsed.enabledRules.uncertainty
            : DEFAULT_ENABLED_RULES.uncertainty,
        crossRef:
          typeof parsed.enabledRules?.crossRef === 'boolean'
            ? parsed.enabledRules.crossRef
            : DEFAULT_ENABLED_RULES.crossRef,
        typography:
          typeof parsed.enabledRules?.typography === 'boolean'
            ? parsed.enabledRules.typography
            : DEFAULT_ENABLED_RULES.typography,
        acronyms:
          typeof parsed.enabledRules?.acronyms === 'boolean'
            ? parsed.enabledRules.acronyms
            : DEFAULT_ENABLED_RULES.acronyms,
        hygiene:
          typeof parsed.enabledRules?.hygiene === 'boolean'
            ? parsed.enabledRules.hygiene
            : DEFAULT_ENABLED_RULES.hygiene,
        citations:
          typeof parsed.enabledRules?.citations === 'boolean'
            ? parsed.enabledRules.citations
            : DEFAULT_ENABLED_RULES.citations,
      },
      domainProfiles: {
        ...DEFAULT_DOMAIN_PROFILES,
        ...(parsed.domainProfiles ?? {}),
      },
    }
  } catch {
    return defaults
  }
}

export function savePreferences(prefs: AuditPreferences): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore quota/storage errors in restricted browser contexts
  }
}

export function computeDocumentKey(sourceName: string, fingerprint: string): string {
  let hash = 2166136261
  const input = `${sourceName}::${fingerprint.slice(0, 2000)}`
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `${sourceName.replace(/[^a-zA-Z0-9_-]+/g, '_')}_${(hash >>> 0).toString(16)}`
}

export function loadIgnoredTerms(docKey: string): string[] {
  try {
    const raw = window.localStorage.getItem(`${IGNORED_PREFIX}${docKey}`)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string')
  } catch {
    return []
  }
}

export function saveIgnoredTerms(docKey: string, terms: readonly string[]): void {
  try {
    window.localStorage.setItem(`${IGNORED_PREFIX}${docKey}`, JSON.stringify(terms))
  } catch {
    // Ignore quota/storage errors in restricted browser contexts
  }
}
