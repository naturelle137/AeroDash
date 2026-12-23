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
  /** Present when an alternate is planned; `fuelKg` is its fuel, null while it cannot be computed. */
  alternate?: { fuelKg: number | null }
}

/**
 * Takeoff uses the current valid Mass & Balance takeoff mass; combustion landing
 * uses only the current trip-arrival mass, electric landing the takeoff mass. The fuel-burn endpoint (all usable fuel burned)
 * is never a landing mass, and an invalid takeoff mass invalidates the arrival.
 */
export function flightPrepMassSources(input: FlightPrepMassInput): { takeoff: MassSource; landing: MassSource; alternateLanding?: MassSource } {
  const takeoff = takeoffSource(input)
  if (takeoff.status === 'unavailable') {
    const landing: MassSource = { status: 'unavailable', reason: translate('perf.mass.noArrivalWithoutTakeoff', { reason: takeoff.reason }) }
    return { takeoff, landing, ...(input.alternate ? { alternateLanding: { status: 'unavailable', reason: translate('perf.mass.noAlternateWithoutTakeoff', { reason: takeoff.reason }) } as MassSource } : {}) }
  }
  const landing = landingSource(input, takeoff)
  return { takeoff, landing, ...(input.alternate ? { alternateLanding: alternateSource(input, landing) } : {}) }
}

/** Arrival at the alternate: the destination arrival mass less the fuel flown to the alternate; never heavier than the destination arrival. */
function alternateSource(input: FlightPrepMassInput, destination: MassSource): MassSource {
  if (destination.status !== 'ready') return { status: 'unavailable', reason: translate('perf.mass.noAlternateWithoutArrival', { reason: destination.reason }) }
  // Battery energy use does not change the mass.
  if (input.electric) return { ...destination, origin: translate('perf.mass.alternateElectricOrigin') }
  const fuelKg = input.alternate?.fuelKg ?? null
  if (fuelKg === null) return { status: 'unavailable', reason: translate('perf.mass.alternateFuelMissing') }
  const massKg = destination.massKg - fuelKg
  if (!Number.isFinite(massKg) || massKg <= 0) return { status: 'unavailable', reason: translate('perf.mass.alternateNotPositive') }
  return { status: 'ready', massKg, origin: translate('perf.mass.alternateOrigin') }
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
