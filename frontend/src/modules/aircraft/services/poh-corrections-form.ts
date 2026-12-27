import { POH_SURFACE_CONDITIONS, type AircraftProfilePerformanceCorrections, type AircraftProfilePhaseCorrections } from '@/core/adapters/aircraft.schema'
import { translate } from '@/shared/i18n/translate'

/** Form mapping for the "POH corrections" step; the evaluation itself lives in P1. */

export type PohPhaseKey = 'takeoff' | 'landing'
export const POH_PHASES: readonly { key: PohPhaseKey }[] = [{ key: 'takeoff' }, { key: 'landing' }]

export type PohRuleKey = 'headwind' | 'tailwind' | 'uphill' | 'downhill' | `surface:${(typeof POH_SURFACE_CONDITIONS)[number]}`
export type PohRuleRow = {
  percent: number
  perUnits: number
  appliesTo: 'ground-roll' | 'total' | 'all'
  reference: string
}

/** Unit the per-units field counts: knots of wind, percent of slope; a surface step has none. */
export function ruleUnit(key: PohRuleKey): 'kt' | '%' | null {
  if (key === 'headwind' || key === 'tailwind') return 'kt'
  if (key === 'uphill' || key === 'downhill') return '%'
  return null
}

export const ALL_RULE_KEYS: readonly PohRuleKey[] = [
  'headwind', 'tailwind', 'uphill', 'downhill',
  ...POH_SURFACE_CONDITIONS.map((condition): PohRuleKey => `surface:${condition}`),
]

export function ruleOf(phase: AircraftProfilePhaseCorrections | undefined, key: PohRuleKey): PohRuleRow | undefined {
  if (!phase) return undefined
  if (key.startsWith('surface:')) {
    const row = phase.surfaces?.find((item) => `surface:${item.condition}` === key)
    return row ? { percent: row.percent, perUnits: 1, appliesTo: row.appliesTo, reference: row.reference } : undefined
  }
  return phase[key as 'headwind' | 'tailwind' | 'uphill' | 'downhill']
}

export function entered(phase: AircraftProfilePhaseCorrections | undefined): PohRuleKey[] {
  return ALL_RULE_KEYS.filter((key) => ruleOf(phase, key) !== undefined)
}

export function newRule(): PohRuleRow {
  return { percent: Number.NaN, perUnits: 1, appliesTo: 'ground-roll', reference: '' }
}

/** Phase with the rule for `key` set or removed; an empty phase becomes undefined. */
export function withRule(
  phase: AircraftProfilePhaseCorrections | undefined,
  key: PohRuleKey,
  rule: PohRuleRow | undefined,
): AircraftProfilePhaseCorrections | undefined {
  const next: AircraftProfilePhaseCorrections = { ...phase }
  if (key.startsWith('surface:')) {
    const condition = key.slice('surface:'.length) as (typeof POH_SURFACE_CONDITIONS)[number]
    const others = (phase?.surfaces ?? []).filter((row) => row.condition !== condition)
    const rows = rule ? [...others, { ...rule, condition, perUnits: 1 as const }] : others
    if (rows.length) next.surfaces = rows
    else delete next.surfaces
  } else {
    const name = key as 'headwind' | 'tailwind' | 'uphill' | 'downhill'
    if (rule) next[name] = rule
    else delete next[name]
  }
  return Object.keys(next).length ? next : undefined
}

export function withPhase(
  corrections: AircraftProfilePerformanceCorrections | undefined,
  phase: PohPhaseKey,
  value: AircraftProfilePhaseCorrections | undefined,
): AircraftProfilePerformanceCorrections | undefined {
  const next = { ...corrections }
  if (value) next[phase] = value
  else delete next[phase]
  return Object.keys(next).length ? next : undefined
}

export function pohCorrectionsSummary(corrections: AircraftProfilePerformanceCorrections | undefined): string {
  const count = POH_PHASES.reduce((sum, { key }) => sum + entered(corrections?.[key]).length, 0)
  if (count === 0) return translate('tbl.status.notEntered')
  return count === 1 ? translate('svc.poh.one') : translate('svc.poh.many', { count })
}
