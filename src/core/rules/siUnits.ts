import type { AuditLanguage, AuditRule, LintIssue, RuleContext } from '../types'

interface Range {
  start: number
  end: number
}

const PLURAL_UNIT_MAP: Record<string, string> = {
  mms: 'mm',
  cms: 'cm',
  dms: 'dm',
  kms: 'km',
  mts: 'm',
  nms: 'nm',
  μms: 'μm',
  µms: 'μm',
  ums: 'μm',
  kgs: 'kg',
  Kgs: 'kg',
  mgs: 'mg',
  mLs: 'mL',
  mls: 'mL',
  lts: 'L',
  Lts: 'L',
  MPas: 'MPa',
  GPas: 'GPa',
  kPas: 'kPa',
  Pas: 'Pa',
  kNs: 'kN',
  kWs: 'kW',
  MWs: 'MW',
  kJs: 'kJ',
  kVs: 'kV',
  mVs: 'mV',
  mAs: 'mA',
  mols: 'mol',
  mmols: 'mmol',
}

const INVALID_SPELLING_MAP: Record<string, string> = {
  Mpa: 'MPa',
  mpa: 'MPa',
  MPA: 'MPa',
  Gpa: 'GPa',
  gpa: 'GPa',
  GPA: 'GPa',
  Kpa: 'kPa',
  KPa: 'kPa',
  kpa: 'kPa',
  KPA: 'kPa',
  pa: 'Pa',
  PA: 'Pa',
  '°K': 'K',
  'ºK': 'K',
  seg: 's',
  'seg.': 's',
  segs: 's',
  'segs.': 's',
  sec: 's',
  'sec.': 's',
  secs: 's',
  gr: 'g',
  'gr.': 'g',
  grs: 'g',
  'grs.': 'g',
  Kg: 'kg',
  KG: 'kg',
  kG: 'kg',
  Km: 'km',
  KM: 'km',
  Khz: 'kHz',
  khz: 'kHz',
  KHZ: 'kHz',
  Mhz: 'MHz',
  mhz: 'MHz',
  MHZ: 'MHz',
  Ghz: 'GHz',
  ghz: 'GHz',
  GHZ: 'GHz',
  hz: 'Hz',
  HZ: 'Hz',
  Kv: 'kV',
  kv: 'kV',
  KV: 'kV',
  Kw: 'kW',
  kw: 'kW',
  KW: 'kW',
  Mw: 'MW',
  Kj: 'kJ',
  kj: 'kJ',
  KJ: 'kJ',
  Kn: 'kN',
  kn: 'kN',
  KN: 'kN',
  hr: 'h',
  'hr.': 'h',
  hrs: 'h',
  hs: 'h',
  'hs.': 'h',
  mins: 'min',
  'min.': 'min',
}

const RAW_SI_UNITS = [
  // Compound units (longest first)
  'W/(m·K)', 'W/(m.K)',
  '°C/min', 'K/min', 'mm/min', 'mm/s', 'm/s²', 'm/s2', 'm/s',
  'g/cm³', 'g/cm3', 'kg/m³', 'kg/m3',
  'J/cm²', 'J/cm2', 'J/m²', 'J/m2', 'N/mm²', 'N/mm2',
  'kJ/mol', 'J/mol', 'mmol/L', 'mol/L', 'mg/L', 'g/L',
  'wt.%', 'vol.%', 'at.%', 'wt%', 'vol%', 'at%',
  // Pressure / stress
  'TPa', 'GPa', 'MPa', 'kPa', 'hPa', 'mPa', 'μPa', 'µPa', 'Pa',
  // Frequency
  'GHz', 'MHz', 'kHz', 'Hz',
  // Energy & power
  'GeV', 'MeV', 'keV', 'eV',
  'PW', 'TW', 'GW', 'MW', 'kW', 'mW', 'μW', 'µW', 'nW', 'pW', 'W',
  'GJ', 'MJ', 'kJ', 'mJ', 'μJ', 'µJ', 'nJ', 'J',
  // Force & mechanics
  'MN', 'kN', 'mN', 'μN', 'µN', 'nN', 'N',
  // Electrical & magnetic
  'MV', 'kV', 'mV', 'μV', 'µV', 'nV', 'V',
  'kA', 'mA', 'μA', 'µA', 'nA', 'pA', 'fA', 'A',
  'GΩ', 'MΩ', 'kΩ', 'mΩ', 'μΩ', 'µΩ', 'Ω',
  'mF', 'μF', 'µF', 'nF', 'pF', 'fF', 'F',
  'kC', 'mC', 'μC', 'µC', 'nC', 'C',
  'mH', 'μH', 'µH', 'nH', 'H',
  'mS', 'μS', 'µS', 'S',
  'mT', 'μT', 'µT', 'nT', 'T', 'Wb',
  // Length
  'km', 'dm', 'cm', 'mm', 'μm', 'µm', 'nm', 'pm', 'fm', 'm',
  // Mass & amount
  'kg', 'dg', 'cg', 'mg', 'μg', 'µg', 'ng', 'pg', 'fg', 'g',
  'kmol', 'mmol', 'μmol', 'µmol', 'nmol', 'pmol', 'mol',
  // Time
  'ms', 'μs', 'µs', 'ns', 'ps', 'fs', 'min', 's', 'h',
  // Volume & temperature
  'mL', 'μL', 'µL', 'nL', 'dL', 'cL', 'L',
  'mK', 'K',
  // Photometry, radiation, catalysis, angles
  'rad', 'sr', 'lm', 'lx', 'kBq', 'MBq', 'GBq', 'Bq', 'mGy', 'Gy', 'mSv', 'μSv', 'µSv', 'Sv', 'kat', 'cd', 'Å',
  // Accepted technical & materials units
  'mbar', 'bar', 'atm', 'rpm', 'kDa', 'MDa', 'Da', 'HV', 'HRC', 'HRB', 'HB', 'dB', 'ppm', 'ppb', 't',
].sort((a, b) => b.length - a.length)

function escapeRegex(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const SI_UNITS_ALTERNATION = RAW_SI_UNITS.map(escapeRegex).join('|')

const MICROMETER_UM_REGEX =
  /(?<![\p{L}0-9_])(\d+(?:[.,]\d+)?)[ \t\u00A0]?um(?![\p{L}0-9_])/gu

const ILLEGAL_PLURAL_REGEX = new RegExp(
  `(?<![\\p{L}0-9_])(\\d+(?:[.,]\\d+)?)[ \\t\\u00A0]*(${Object.keys(PLURAL_UNIT_MAP).join('|')})(?![\\p{L}0-9_])`,
  'gu',
)

const INVALID_SPELLING_TOKENS = Object.keys(INVALID_SPELLING_MAP)
  .sort((a, b) => b.length - a.length)
  .map(escapeRegex)
  .join('|')

const INVALID_SPELLING_REGEX = new RegExp(
  `(?<![\\p{L}0-9_])(\\d+(?:[.,]\\d+)?)[ \\t\\u00A0]*(${INVALID_SPELLING_TOKENS})(?![\\p{L}0-9_])`,
  'gu',
)

const STANDALONE_KELVIN_DEGREE_REGEX = /(?<![\p{L}0-9_])[°º]K(?![\p{L}0-9_])/gu

const MISSING_SPACE_REGEX = new RegExp(
  `(?<![\\p{L}0-9_])(\\d+(?:[.,]\\d+)?(?:[eE][+-]?\\d+)?)(${SI_UNITS_ALTERNATION})(?![\\p{L}0-9_])`,
  'gu',
)

const CELSIUS_REGEX =
  /(?<![\p{L}0-9_])(\d+(?:[.,]\d+)?)([ \t\u00A0]*)°C(?![\p{L}0-9_/])/gu

const PERCENT_REGEX =
  /(?<![\p{L}0-9_])(\d+(?:[.,]\d+)?)([ \t\u00A0]*)%(?![\p{L}0-9_])/gu

const ANGLE_DEGREE_REGEX =
  /(?<![\p{L}0-9_])(\d+(?:[.,]\d+)?)([ \t\u00A0]*)°(?![CFKR\p{L}0-9_/])/gu

function buildExcerpt(text: string, start: number, end: number): string {
  const left = Math.max(0, start - 24)
  const right = Math.min(text.length, end + 24)
  const prefix = left > 0 ? '...' : ''
  const suffix = right < text.length ? '...' : ''
  return `${prefix}${text.slice(left, right)}${suffix}`
}

function overlapsClaimed(claimed: readonly Range[], start: number, end: number): boolean {
  return claimed.some((r) => start < r.end && end > r.start)
}

function msg(
  lang: AuditLanguage,
  pt: string,
  en: string,
  es: string,
): string {
  if (lang === 'en-US') return en
  if (lang === 'es-ES') return es
  return pt
}

export const siUnitsRule: AuditRule = {
  id: 'si-units',
  name: 'SI Units & Scientific Notation',
  description:
    'Validates spacing, canonical spelling, pluralization, micrometer symbol, °C, %, and plane angle conventions.',
  category: 'si-units',
  run(ctx: RuleContext): LintIssue[] {
    const { block, config, isMasked } = ctx
    const text = block.text
    const lang = config.language
    const standardRef =
      config.preset === 'abnt'
        ? 'Inmetro / QGU · BIPM SI'
        : 'BIPM / SI (9ª ed.) · ISO 80000'
    const issues: LintIssue[] = []
    const claimed: Range[] = []

    const pushIssue = (
      code: string,
      start: number,
      end: number,
      matchedText: string,
      suggestion: string,
      message: string,
    ) => {
      issues.push({
        id: `${block.id}:${code}:${start}:${end}`,
        ruleId: 'si-units',
        code,
        category: 'si-units',
        severity: 'error',
        blockId: block.id,
        start,
        end,
        matchedText,
        suggestion,
        message,
        contextExcerpt: buildExcerpt(text, start, end),
        standardRef,
      })
      claimed.push({ start, end })
    }

    // 1. Micrometer written as "um" immediately after a number
    MICROMETER_UM_REGEX.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = MICROMETER_UM_REGEX.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
      const num = match[1]
      const suggestion = `${num} μm`
      pushIssue(
        'si-micrometer-um',
        start,
        end,
        match[0],
        suggestion,
        msg(
          lang,
          `Use o símbolo "μm" em vez de "um" para micrômetro (${suggestion}).`,
          `Use the symbol "μm" instead of "um" for micrometer (${suggestion}).`,
          `Use el símbolo "μm" en lugar de "um" para micrómetro (${suggestion}).`,
        ),
      )
    }

    // 2. Illegal pluralization of SI units
    ILLEGAL_PLURAL_REGEX.lastIndex = 0
    while ((match = ILLEGAL_PLURAL_REGEX.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
      const num = match[1]
      const unit = match[2]
      const canonical = PLURAL_UNIT_MAP[unit]
      if (!canonical) continue
      const suggestion = `${num} ${canonical}`
      pushIssue(
        'si-illegal-plural',
        start,
        end,
        match[0],
        suggestion,
        msg(
          lang,
          `Unidades do SI são invariáveis e não recebem plural ("${unit}" -> "${canonical}").`,
          `SI unit symbols do not take plural forms ("${unit}" -> "${canonical}").`,
          `Las unidades del SI son invariables y no llevan plural ("${unit}" -> "${canonical}").`,
        ),
      )
    }

    // 3. Incorrect / informal SI unit spelling
    INVALID_SPELLING_REGEX.lastIndex = 0
    while ((match = INVALID_SPELLING_REGEX.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
      const num = match[1]
      const unit = match[2]
      const canonical = INVALID_SPELLING_MAP[unit]
      if (!canonical) continue
      const suggestion = `${num} ${canonical}`
      pushIssue(
        'si-invalid-spelling',
        start,
        end,
        match[0],
        suggestion,
        msg(
          lang,
          `Grafia incorreta ou informal da unidade SI ("${unit}" -> "${canonical}").`,
          `Incorrect or informal SI unit spelling ("${unit}" -> "${canonical}").`,
          `Grafía incorrecta o informal de la unidad SI ("${unit}" -> "${canonical}").`,
        ),
      )
    }

    // Standalone °K / ºK
    STANDALONE_KELVIN_DEGREE_REGEX.lastIndex = 0
    while ((match = STANDALONE_KELVIN_DEGREE_REGEX.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
      pushIssue(
        'si-invalid-spelling',
        start,
        end,
        match[0],
        'K',
        msg(
          lang,
          'A unidade Kelvin no SI não utiliza símbolo de grau ("°K" -> "K").',
          'Kelvin in SI does not use a degree symbol ("°K" -> "K").',
          'La unidad Kelvin en el SI no utiliza símbolo de grado ("°K" -> "K").',
        ),
      )
    }

    // 4. Missing space between number and SI/technical unit
    MISSING_SPACE_REGEX.lastIndex = 0
    while ((match = MISSING_SPACE_REGEX.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
      const num = match[1]
      const unit = match[2]
      const suggestion = `${num} ${unit}`
      pushIssue(
        'si-missing-space',
        start,
        end,
        match[0],
        suggestion,
        msg(
          lang,
          `Insira um espaço entre o valor numérico e a unidade (${suggestion}).`,
          `Insert a space between the numeric value and the unit (${suggestion}).`,
          `Inserte un espacio entre el valor numérico y la unidad (${suggestion}).`,
        ),
      )
    }

    // 5a. Configurable °C spacing
    CELSIUS_REGEX.lastIndex = 0
    while ((match = CELSIUS_REGEX.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
      const num = match[1]
      const ws = match[2]
      if (config.celsiusSpace === 'with-space' && (ws.length === 0 || ws.length > 1)) {
        const suggestion = `${num} °C`
        pushIssue(
          'si-celsius-spacing',
          start,
          end,
          match[0],
          suggestion,
          msg(
            lang,
            `Padronize a grafia de graus Celsius com espaço (${suggestion}).`,
            `Standardize degrees Celsius spacing with a space (${suggestion}).`,
            `Estandarice grados Celsius con espacio (${suggestion}).`,
          ),
        )
      } else if (config.celsiusSpace === 'no-space' && ws.length > 0) {
        const suggestion = `${num}°C`
        pushIssue(
          'si-celsius-spacing',
          start,
          end,
          match[0],
          suggestion,
          msg(
            lang,
            `Padronize a grafia de graus Celsius sem espaço (${suggestion}).`,
            `Standardize degrees Celsius spacing without a space (${suggestion}).`,
            `Estandarice grados Celsius sin espacio (${suggestion}).`,
          ),
        )
      }
    }

    // 5b. Configurable % spacing
    PERCENT_REGEX.lastIndex = 0
    while ((match = PERCENT_REGEX.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
      const num = match[1]
      const ws = match[2]
      if (config.percentSpace === 'with-space' && (ws.length === 0 || ws.length > 1)) {
        const suggestion = `${num} %`
        pushIssue(
          'si-percent-spacing',
          start,
          end,
          match[0],
          suggestion,
          msg(
            lang,
            `Padronize o símbolo de porcentagem com espaço (${suggestion}).`,
            `Standardize percentage spacing with a space (${suggestion}).`,
            `Estandarice el símbolo de porcentaje con espacio (${suggestion}).`,
          ),
        )
      } else if (config.percentSpace === 'no-space' && ws.length > 0) {
        const suggestion = `${num}%`
        pushIssue(
          'si-percent-spacing',
          start,
          end,
          match[0],
          suggestion,
          msg(
            lang,
            `Padronize o símbolo de porcentagem sem espaço (${suggestion}).`,
            `Standardize percentage spacing without a space (${suggestion}).`,
            `Estandarice el símbolo de porcentaje sin espacio (${suggestion}).`,
          ),
        )
      }
    }

    // 5c. Configurable plane angle degree spacing (45° vs 45 °)
    ANGLE_DEGREE_REGEX.lastIndex = 0
    while ((match = ANGLE_DEGREE_REGEX.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      if (isMasked(start, end) || overlapsClaimed(claimed, start, end)) continue
      const num = match[1]
      const ws = match[2]
      if (config.angleDegreeSpace === 'no-space' && ws.length > 0) {
        const suggestion = `${num}°`
        pushIssue(
          'si-angle-spacing',
          start,
          end,
          match[0],
          suggestion,
          msg(
            lang,
            `No SI, o símbolo de grau de ângulo plano é grafado sem espaço (${suggestion}).`,
            `In SI, the plane angle degree symbol is written without a space (${suggestion}).`,
            `En el SI, el símbolo de grado angular se escribe sin espacio (${suggestion}).`,
          ),
        )
      } else if (config.angleDegreeSpace === 'with-space' && (ws.length === 0 || ws.length > 1)) {
        const suggestion = `${num} °`
        pushIssue(
          'si-angle-spacing',
          start,
          end,
          match[0],
          suggestion,
          msg(
            lang,
            `Padronize o símbolo de grau angular com espaço (${suggestion}).`,
            `Standardize the angle degree symbol with a space (${suggestion}).`,
            `Estandarice el símbolo de grado angular con espacio (${suggestion}).`,
          ),
        )
      }
    }

    return issues
  },
}
