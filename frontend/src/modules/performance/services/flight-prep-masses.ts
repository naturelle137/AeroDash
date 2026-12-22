import type { MathCoreResult } from '@/core/domain/mass-balance.math-types'
import type { MassBalanceState } from '@/modules/mass-balance/stores/mass-balance.types'
import type { MassSource } from './poh-inspection'
import { translate } from '@/shared/i18n/translate'

export type FlightPrepMassInput = {
  hasAircraft: boolean
  uiState: MassBalanceState
  lastResult: MathCoreResult | null
  hasErrorNotification: boolean
  electric: boolean
  /** Current trip arrival from Fuel & Endurance; null when unconfigured. */
  arrival: { ok: true; arrivalMassKg: number } | { ok: false; reason: string } | null
  /** Fuel planning reason when no arrival exists. */
  fuelReason: string | null
}

/**
 * Takeoff uses the current valid Mass & Balance takeoff mass; combustion landing
 * uses only the current trip-arrival mass, electric landing the takeoff mass. The fuel-burn endpoint (all usable fuel burned)
 * is never a landing mass, and an invalid takeoff mass invalidates the arrival.
 */
export function flightPrepMassSources(input: FlightPrepMassInput): { takeoff: MassSource; landing: MassSource } {
  const takeoff = takeoffSource(input)
  if (takeoff.status === 'unavailable') {
    return { takeoff, landing: { status: 'unavailable', reason: translate('perf.mass.noArrivalWithoutTakeoff', { reason: takeoff.reason }) } }
  }
  return { takeoff, landing: landingSource(input, takeoff) }
}

function takeoffSource(input: FlightPrepMassInput): MassSource {
  const unavailable = (reason: string): MassSource => ({ status: 'unavailable', reason })
  if (!input.hasAircraft) return unavailable(translate('perf.selectAircraft'))
  if (input.uiState === 'UNCONFIGURED') return unavailable(translate('perf.mass.completeStations'))
  if (input.uiState === 'ERROR_CRITICAL' || input.hasErrorNotification) {
    return unavailable(translate('perf.mass.error'))
  }
  const result = input.lastResult
  if ((input.uiState !== 'VERIFIED_SAFE' && input.uiState !== 'WARNING') || !result?.success) {
    return unavailable(translate('perf.mass.noResult'))
  }
  if (result.violations.some((violation) => violation.type === 'STATION_LIMIT_EXCEEDED')) {
    return unavailable(translate('perf.mass.stationLimit'))
  }
  const mass = result.takeoffCenterOfGravityPoint.mass
  if (!Number.isFinite(mass) || mass <= 0) return unavailable(translate('perf.mass.takeoffNotPositive'))
  return { status: 'ready', massKg: mass, origin: translate('perf.mass.originTakeoff') }
}

function landingSource(input: FlightPrepMassInput, takeoff: Extract<MassSource, { status: 'ready' }>): MassSource {
  if (input.electric) {
    // Takeoff is already valid here; battery energy use does not change mass.
    return { ...takeoff, origin: translate('perf.mass.originElectric') }
  }
  const arrival = input.arrival
  if (!arrival) {
    return { status: 'unavailable', reason: translate('perf.mass.noArrival', { reason: input.fuelReason ?? translate('perf.mass.enterTrip') }) }
  }
  if (!arrival.ok) return { status: 'unavailable', reason: translate('perf.mass.arrivalInvalid', { reason: arrival.reason }) }
  if (!Number.isFinite(arrival.arrivalMassKg) || arrival.arrivalMassKg <= 0) {
    return { status: 'unavailable', reason: translate('perf.mass.arrivalNotPositive') }
  }
  return { status: 'ready', massKg: arrival.arrivalMassKg, origin: translate('perf.mass.originArrival') }
}
