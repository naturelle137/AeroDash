import type { MathCoreResult } from '@/core/domain/mass-balance.math-types'
import type { MassBalanceState } from '@/modules/mass-balance/stores/mass-balance.types'
import type { MassSource } from './poh-inspection'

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
    const landing: MassSource = { status: 'unavailable', reason: `No trip-arrival mass without a valid takeoff mass. ${takeoff.reason}` }
    return { takeoff, landing, ...(input.alternate ? { alternateLanding: { status: 'unavailable', reason: `No mass at the alternate without a valid takeoff mass. ${takeoff.reason}` } as MassSource } : {}) }
  }
  const landing = landingSource(input, takeoff)
  return { takeoff, landing, ...(input.alternate ? { alternateLanding: alternateSource(input, landing) } : {}) }
}

/** Arrival at the alternate: the destination arrival mass less the fuel flown to the alternate; never heavier than the destination arrival. */
function alternateSource(input: FlightPrepMassInput, destination: MassSource): MassSource {
  if (destination.status !== 'ready') return { status: 'unavailable', reason: `No mass at the alternate without the trip-arrival mass. ${destination.reason}` }
  // Battery energy use does not change the mass.
  if (input.electric) return { ...destination, origin: 'current Mass & Balance takeoff mass; electric energy use does not reduce mass' }
  const fuelKg = input.alternate?.fuelKg ?? null
  if (fuelKg === null) return { status: 'unavailable', reason: 'No mass at the alternate: the alternate fuel is not entered.' }
  const massKg = destination.massKg - fuelKg
  if (!Number.isFinite(massKg) || massKg <= 0) return { status: 'unavailable', reason: 'Mass at the alternate is not a positive value.' }
  return { status: 'ready', massKg, origin: 'takeoff mass minus trip fuel minus alternate fuel' }
}

function takeoffSource(input: FlightPrepMassInput): MassSource {
  const unavailable = (reason: string): MassSource => ({ status: 'unavailable', reason })
  if (!input.hasAircraft) return unavailable('Select an aircraft in the Aircraft section.')
  if (input.uiState === 'UNCONFIGURED') return unavailable('Complete every required Mass & Balance station in Load.')
  if (input.uiState === 'ERROR_CRITICAL' || input.hasErrorNotification) {
    return unavailable('Mass & Balance has an error or limit violation. Resolve it in Load.')
  }
  const result = input.lastResult
  if ((input.uiState !== 'VERIFIED_SAFE' && input.uiState !== 'WARNING') || !result?.success) {
    return unavailable('No valid current Mass & Balance result. Complete Load.')
  }
  if (result.violations.some((violation) => violation.type === 'STATION_LIMIT_EXCEEDED')) {
    return unavailable('A station limit is exceeded. Correct the loading in Load.')
  }
  const mass = result.takeoffCenterOfGravityPoint.mass
  if (!Number.isFinite(mass) || mass <= 0) return unavailable('Mass & Balance takeoff mass is not a positive value.')
  return { status: 'ready', massKg: mass, origin: 'current Mass & Balance takeoff mass' }
}

function landingSource(input: FlightPrepMassInput, takeoff: Extract<MassSource, { status: 'ready' }>): MassSource {
  if (input.electric) {
    // Takeoff is already valid here; battery energy use does not change mass.
    return { ...takeoff, origin: 'current Mass & Balance takeoff mass; electric energy use does not reduce mass' }
  }
  const arrival = input.arrival
  if (!arrival) {
    return { status: 'unavailable', reason: `No trip-arrival mass. ${input.fuelReason ?? 'Enter the trip in Fuel & Endurance.'} The all-usable-fuel-burned endpoint is not used for landing.` }
  }
  if (!arrival.ok) return { status: 'unavailable', reason: `Trip-arrival mass is invalid: ${arrival.reason}` }
  if (!Number.isFinite(arrival.arrivalMassKg) || arrival.arrivalMassKg <= 0) {
    return { status: 'unavailable', reason: 'Trip-arrival mass is not a positive value.' }
  }
  return { status: 'ready', massKg: arrival.arrivalMassKg, origin: 'current trip-arrival mass (takeoff mass minus trip fuel)' }
}
