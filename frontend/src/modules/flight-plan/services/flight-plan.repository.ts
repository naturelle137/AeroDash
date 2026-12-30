import { z } from 'zod'
import { WIND_REFERENCES, DIRECTION_RANGE } from '@/core/logic/wind-components'
import { MANUAL_RUNWAY_STORAGE_KEY } from '@/modules/airport/services/manual-runway.repository'
import type { MessageKey } from '@/shared/i18n/catalogue'

export const FLIGHT_PLAN_KEY = 'aerodash.flight-plan.v1'

const text = z.string().max(64)
export const AerodromeRef = z.object({ aerodrome: text, designator: text }).strict()
const Source = z.object({ source: z.string().max(1000), value: z.string().max(1000) }).strict()
const Conditions = z.object({
  temperature: text,
  temperatureUnit: z.enum(['°C', '°F']),
  wind: z.object({ windDirection: text, windSpeed: text, unit: text, gustSpeed: text, directionRange: z.string().regex(DIRECTION_RANGE).optional() }).strict(),
  /** Absent in plans saved before the choice existed: not stated. */
  windReference: z.enum(WIND_REFERENCES).optional(),
  qnh: z.object({ qnh: text, qnhUnit: text }).strict(),
  /** Where retrieved values came from; absent when every value was typed. */
  sources: z.object({ wind: Source.optional(), temperature: Source.optional(), qnh: Source.optional() }).strict().optional(),
}).strict()

export const FlightPlanSchema = z.object({
  version: z.literal(1),
  dateTime: z.string().max(32),
  /** Planned arrival as typed; used only while no trip time is entered. */
  arrivalTime: z.string().max(32).optional(),
  local: z.boolean(),
  destination: AerodromeRef.nullable(),
  alternate: AerodromeRef.nullable(),
  /** Set when the pilot names the direction as the runway in use; absent: every direction of the aerodrome. */
  destinationFixed: z.boolean().optional(),
  alternateFixed: z.boolean().optional(),
  /** Fuel entries for the alternate; kept as typed, blank is unconfigured. */
  alternateMinutes: text.default(''),
  alternateFuel: text.default(''),
  alternateFuelUnit: z.enum(['kg', 'lb', 'L', 'USG']).nullable().default(null),
  destinationConditions: Conditions,
  alternateConditions: Conditions,
  /** Conditions taken over from the outbound flight and the time that flight was planned for ('' when none was entered). */
  carried: z.object({ enteredFor: z.string().max(32), departure: Conditions, alternate: Conditions.nullable() }).strict().optional(),
}).strict()

export type AerodromeRefValue = z.infer<typeof AerodromeRef>
export type LegConditions = z.infer<typeof Conditions>
export type StoredFlightPlan = z.infer<typeof FlightPlanSchema>

export const EMPTY_CONDITIONS: LegConditions = {
  temperature: '', temperatureUnit: '°C',
  wind: { windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' },
  qnh: { qnh: '', qnhUnit: 'hPa' },
}

/** A new preparation is a cross-country flight; a local flight is the pilot's explicit choice. */
export function emptyFlightPlan(): StoredFlightPlan {
  return { version: 1, dateTime: '', local: false, destination: null, alternate: null, alternateMinutes: '', alternateFuel: '', alternateFuelUnit: null, destinationConditions: structuredClone(EMPTY_CONDITIONS), alternateConditions: structuredClone(EMPTY_CONDITIONS) }
}

export type FlightPlanLoad = { status: 'empty' | 'loaded'; plan: StoredFlightPlan } | { status: 'error'; plan: StoredFlightPlan; message: MessageKey }

export function loadFlightPlan(): FlightPlanLoad {
  try {
    const raw = localStorage.getItem(FLIGHT_PLAN_KEY)
    if (raw === null) return { status: 'empty', plan: emptyFlightPlan() }
    const parsed = FlightPlanSchema.safeParse(JSON.parse(raw))
    if (parsed.success) return { status: 'loaded', plan: parsed.data }
    return { status: 'error', plan: emptyFlightPlan(), message: 'svc.plan.unreadableFormat' }
  } catch {
    return { status: 'error', plan: emptyFlightPlan(), message: 'svc.plan.unreadable' }
  }
}

/**
 * Stores the local-flight choice of a device that has none yet. Call once at app start, before the pilot can
 * enter anything: a runway saved by then belongs to a preparation from before the default changed, which was local.
 */
export function settleStoredFlightPlan(): void {
  try {
    if (localStorage.getItem(FLIGHT_PLAN_KEY) !== null) return
    saveFlightPlan({ ...emptyFlightPlan(), local: localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY) !== null })
  } catch { /* Unavailable storage: the flight plan store reports it. */ }
}

export function saveFlightPlan(plan: StoredFlightPlan): boolean {
  try {
    localStorage.setItem(FLIGHT_PLAN_KEY, JSON.stringify(plan))
    return true
  } catch { return false }
}
