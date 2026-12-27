import { keyed } from '@/shared/i18n/notification-text'
import { translate } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { evaluateVerificationFreshness } from '@/core/logic/profile-verification'
import { OPERATIONS } from '@/core/logic/performance.correction-sources'
import type { Notification } from '@/modules/mass-balance/stores/mass-balance.types'
import { OPERATION_LABELS } from '@/modules/performance/services/correction-source-messages'
import type { CorrectionInputs, SafetyFactorSelections } from '@/modules/performance/services/corrected-distances'
import type { ObstacleInput } from '@/modules/performance/services/obstacle-constraint'

/** Parameters that inherit the aircraft profile status. */
const profileParameters = ['aircraft.profile.status', 'massBalance.loading', 'fuel.entries', 'performance.entries']

/** A pilot-typed calculation parameter that has no verification control, so it is never verified. */
export type UnverifiedEntry = { parameter: 'performance.corrections' | 'performance.entries' | 'fuel.plan'; label: string; value: string; unit: string
  /** Label of the Performance input row that prints this value. */
  row?: string }

export const WIND_HEADING_ENTRY = 'Wind panel runway heading'

export function unverifiedEntries(input: {
  corrections: CorrectionInputs
  safetyFactors: SafetyFactorSelections
  /** Only the values the selected pressure-altitude method uses. */
  pressureAltitude: { method: string; direct: string; directUnit: string; elevation: string; elevationUnit: string; elevationVerified: boolean }
  obstacle: ObstacleInput
  /** Obstacles saved with the runway: pilot-entered, never verified. */
  runwayObstacles?: readonly { row: string; description: string; height: { value: number; unit: string }; distance: { value: number; unit: string } }[]
  /** Wind panel values that change the wind components. */
  wind: { runwayHeading: string; variation: string; variationDirection?: string }
  /** Combustion fuel plan; distance and speed only when they produced the duration. */
  fuel: {
    method: string; directTripFuel: string; directTripFuelUnit: string; consumption: string; consumptionUnit: string
    trip: string; reserve: string; reserveUnit: string; taxi: string; taxiUnit: string; extra: string; extraUnit: string; needsConsumption: boolean; distance: string; distanceUnit: string; speed: string; speedUnit: string
  } | null
}): UnverifiedEntry[] {
  const entries: UnverifiedEntry[] = []
  const add = (parameter: UnverifiedEntry['parameter'], label: string, value: string | undefined, unit: string, row?: string) => {
    if (value?.trim()) entries.push({ parameter, label, value: value.trim(), unit, ...(row ? { row } : {}) })
  }
  for (const operation of OPERATIONS) {
    const c = input.corrections[operation]
    const title = OPERATION_LABELS[operation]
    for (const [label, value, unit, rowKey] of [
      ['headwind component', c.headwind, 'kt', 'perf.in.headwind'], ['runway slope', c.slope, '%', 'perf.in.slope'],
      ['surface multiplier', c.surfaceFactor, '', 'perf.in.surfaceFactor'], ['additive surface correction', c.surfaceAddend, 'm', 'perf.in.surfaceAddend'],
      ['slope multiplier', c.slopeFactor, '', 'perf.in.slopeFactor'], ['additive slope correction', c.slopeAddend, 'm', 'perf.in.slopeAddend'],
      ['wind multiplier', c.windFactor, '', 'perf.in.windFactor'], ['additive wind correction', c.windAddend, 'm', 'perf.in.windAddend'],
    ] as const satisfies readonly (readonly [string, string | undefined, string, MessageKey])[]) add('performance.corrections', `${title} ${label}`, value, unit, translate(rowKey, { op: title }))
    const factor = input.safetyFactors[operation]
    if (factor.preset === 'custom') add('performance.corrections', `${title} custom safety factor`, factor.custom, '', translate('perf.in.safetyFactor', { op: title }))
  }
  const fuel = input.fuel
  if (fuel?.method === 'direct') {
    add('fuel.plan', 'Direct trip fuel', fuel.directTripFuel, fuel.directTripFuelUnit)
    add('fuel.plan', fuel.reserveUnit === 'min' ? 'Reserve duration' : 'Reserve fuel', fuel.reserve, fuel.reserveUnit)
    if (fuel.needsConsumption) add('fuel.plan', 'Fuel consumption', fuel.consumption, `${fuel.consumptionUnit}/h`)
  }
  if (fuel?.method === 'duration') {
    add('fuel.plan', 'Fuel consumption', fuel.consumption, `${fuel.consumptionUnit}/h`)
    add('fuel.plan', 'Trip duration', fuel.trip, 'min')
    add('fuel.plan', 'Reserve duration', fuel.reserve, 'min')
    add('fuel.plan', 'Trip distance', fuel.distance, fuel.distanceUnit)
    add('fuel.plan', 'Ground speed', fuel.speed, fuel.speedUnit)
  }
  if (fuel?.method) add('fuel.plan', 'Taxi fuel', fuel.taxi, fuel.taxiUnit)
  if (fuel?.method) add('fuel.plan', fuel.extraUnit === 'min' ? 'Extra duration' : 'Extra fuel', fuel.extra, fuel.extraUnit)
  const pa = input.pressureAltitude
  if (pa.method === 'direct') add('performance.entries', 'Pressure altitude', pa.direct, pa.directUnit, translate('perf.in.enteredPa'))
  if (pa.method === 'qnh-elevation' && !pa.elevationVerified) add('performance.entries', 'Field elevation', pa.elevation, pa.elevationUnit, translate('perf.in.elevation'))
  add('performance.entries', 'Obstacle height', input.obstacle.height, input.obstacle.heightUnit, translate('perf.obstacle.rowConstraint'))
  add('performance.entries', 'Obstacle distance', input.obstacle.distance, input.obstacle.distanceUnit, translate('perf.obstacle.rowConstraint'))
  for (const item of input.runwayObstacles ?? []) {
    add('performance.entries', `${item.description} height`, String(item.height.value), item.height.unit, item.row)
    add('performance.entries', `${item.description} distance`, String(item.distance.value), item.distance.unit, item.row)
  }
  add('performance.entries', WIND_HEADING_ENTRY, input.wind.runwayHeading, '°')
  add('performance.entries', 'Wind panel magnetic variation', input.wind.variation, `°${input.wind.variationDirection ? ` ${input.wind.variationDirection}` : ''}`)
  return entries
}

/** Verification state of the calculation parameters that do not come from the aircraft profile. */
export type UnverifiedSources = {
  loading: boolean
  runway: boolean
  weather: boolean
  energy: boolean
  entries: readonly UnverifiedEntry[]
}

/** CRIT-UI-001 for Save and non-Briefing-Pack Export; null when no calculation parameter is unverified. */
export function exportUnverifiedGate(profile: AircraftProfile | null, now: Date, sources: UnverifiedSources) {
  const freshness = profile ? evaluateVerificationFreshness(profile, now) : null
  const profileFresh = !!profile && freshness?.state === 'fresh'
  const parameters = [...new Set([
    ...(profileFresh ? [] : profileParameters),
    ...(sources.loading ? ['massBalance.loading'] : []),
    ...(sources.runway ? ['airport.runway'] : []),
    ...(sources.weather ? ['weather.inputs'] : []),
    ...(sources.energy ? ['energy.plan'] : []),
    ...sources.entries.map(entry => entry.parameter),
  ])]
  if (!parameters.length) return null
  const status = profileFresh ? 'entered values without pilot verification'
    : profile ? `${profile.status}; ${freshness?.state}` : 'no aircraft profile'
  const notification: Notification = { id: 'CRIT-UI-001', severity: 'CRITICAL', ...keyed('notif.export.unverified'),
    context: 'UI.Validation', persistent: true, dismissible: false,
    action: { label: 'Review', labelKey: 'notif.export.review', event: 'ui.review_unverified', payload: { parameters, canForceSave: true } } }
  return { notification, parameters, status }
}
