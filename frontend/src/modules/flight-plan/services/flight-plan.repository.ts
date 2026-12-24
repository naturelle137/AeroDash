import { z } from 'zod'
import { WIND_REFERENCES } from '@/core/logic/wind-components'

export const FLIGHT_PLAN_KEY = 'aerodash.flight-plan.v1'

const text = z.string().max(64)
export const AerodromeRef = z.object({ aerodrome: text, designator: text }).strict()
const Conditions = z.object({
  temperature: text,
  temperatureUnit: z.enum(['°C', '°F']),
  wind: z.object({ windDirection: text, windSpeed: text, unit: text, gustSpeed: text }).strict(),
  /** Absent in plans saved before the choice existed: not stated. */
  windReference: z.enum(WIND_REFERENCES).optional(),
  qnh: z.object({ qnh: text, qnhUnit: text }).strict(),
}).strict()

export const FlightPlanSchema = z.object({
  version: z.literal(1),
  dateTime: z.string().max(32),
  local: z.boolean(),
  destination: AerodromeRef.nullable(),
  alternate: AerodromeRef.nullable(),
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

/** Without a stored plan the flight is local: destination is the departure. */
export function emptyFlightPlan(): StoredFlightPlan {
  return { version: 1, dateTime: '', local: true, destination: null, alternate: null, alternateMinutes: '', alternateFuel: '', alternateFuelUnit: null, destinationConditions: structuredClone(EMPTY_CONDITIONS), alternateConditions: structuredClone(EMPTY_CONDITIONS) }
}

export type FlightPlanLoad = { status: 'empty' | 'loaded'; plan: StoredFlightPlan } | { status: 'error'; plan: StoredFlightPlan; message: string }

export function loadFlightPlan(): FlightPlanLoad {
  try {
    const raw = localStorage.getItem(FLIGHT_PLAN_KEY)
    if (raw === null) return { status: 'empty', plan: emptyFlightPlan() }
    const parsed = FlightPlanSchema.safeParse(JSON.parse(raw))
    if (parsed.success) return { status: 'loaded', plan: parsed.data }
    return { status: 'error', plan: emptyFlightPlan(), message: 'The stored flight plan was not readable and is ignored; the flight is treated as local.' }
  } catch {
    return { status: 'error', plan: emptyFlightPlan(), message: 'The stored flight plan could not be read and is ignored; the flight is treated as local.' }
  }
}

export function saveFlightPlan(plan: StoredFlightPlan): boolean {
  try {
    localStorage.setItem(FLIGHT_PLAN_KEY, JSON.stringify(plan))
    return true
  } catch { return false }
}
