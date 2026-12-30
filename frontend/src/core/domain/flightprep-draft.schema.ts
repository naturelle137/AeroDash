import { z } from 'zod'
import { TEMPERATURE_UNITS } from './units'
import { DIRECTION_RANGE } from '../logic/wind-components'
import { LENGTH_UNITS } from '../logic/unit-preferences'
import { FUEL_ENTRY_UNITS } from '../logic/fuel-mass'
import { QNH_UNITS } from '../logic/pressure-altitude'
import { TRIP_DISTANCE_UNITS, TRIP_SPEED_UNITS } from '../logic/trip-time'

/**
 * Per-aircraft draft of the fuel and performance inputs of a flight preparation.
 *
 * Only what the pilot typed or selected is stored, as the same raw text the
 * forms hold, so restored values pass through the normal input validation.
 * Acknowledgements (extrapolation, disclaimer, manual-configuration choice)
 * and every computed result are deliberately absent.
 */
export const CURRENT_FLIGHTPREP_DRAFT_VERSION = 1 as const

const text = z.string().max(40)
/** Whether a reserve or extra entry is an amount of fuel or a flight time at the planned consumption. */
export const FUEL_AMOUNT_KINDS = ['fuel', 'time'] as const
export type FuelAmountKind = (typeof FUEL_AMOUNT_KINDS)[number]
const tripHelper = z.object({ distance: text, distanceUnit: z.enum(TRIP_DISTANCE_UNITS), speed: text, speedUnit: z.enum(TRIP_SPEED_UNITS) }).strict().optional()
const operation = <T extends z.ZodRawShape>(shape: T) => z.object({ takeoff: z.object(shape), landing: z.object(shape) })

export const FlightPrepDraftSchema = z.object({
  aircraftId: z.string().min(1),
  savedAt: z.string().datetime(),
  fuel: z.object({
    method: z.enum(['', 'duration', 'direct']),
    sequence: text,
    directTripFuel: text,
    directTripFuelUnit: z.enum(FUEL_ENTRY_UNITS).optional(),
    consumption: text,
    consumptionUnit: z.enum(FUEL_ENTRY_UNITS).optional(),
    trip: text,
    tripHelper,
    reserve: text,
    // Absent in drafts saved before these entries existed. The reserve kind applies to direct trip fuel only.
    reserveKind: z.enum(FUEL_AMOUNT_KINDS).optional(),
    reserveUnit: z.enum(FUEL_ENTRY_UNITS).optional(),
    extra: text.optional(),
    extraKind: z.enum(FUEL_AMOUNT_KINDS).optional(),
    extraUnit: z.enum(FUEL_ENTRY_UNITS).optional(),
    taxi: text.optional(),
    taxiUnit: z.enum(FUEL_ENTRY_UNITS).optional(),
  }),
  electric: z.object({ available: text, power: text, minutes: text, tripHelper, reserveMinutes: text }).strict().optional(),
  weather: z.object({ temperature: text, temperatureUnit: z.enum(TEMPERATURE_UNITS).optional(), source: z.string().max(1000).optional() }).strict().optional(),
  weatherDetails: z.object({
    wind: z.object({ windDirection: text, windSpeed: text, unit: text, gustSpeed: text, directionRange: z.string().regex(DIRECTION_RANGE).optional() }).strict(),
    windReference: z.enum(['true', 'magnetic', 'not-stated']).optional(),
    qnh: z.object({ qnh: text, qnhUnit: text }).strict(),
    sources: z.object({ wind: z.object({ source: z.string().max(1000), value: z.string().max(1000) }).strict().optional(), qnh: z.object({ source: z.string().max(1000), value: z.string().max(1000) }).strict().optional() }).strict(),
    verified: z.object({ temperature: z.boolean().optional(), qnh: z.boolean().optional(), windDirection: z.boolean().optional(), windSpeed: z.boolean().optional(), gustSpeed: z.boolean().optional() }).strict(),
  }).strict().optional(),
  performance: z.object({
    temperature: text,
    temperatureUnit: z.enum(TEMPERATURE_UNITS).optional(),
    pressureAltitude: z.object({
      method: z.enum(['', 'direct', 'qnh-elevation']),
      direct: text,
      // Absent in drafts saved before the unit selector; those were always ft.
      directUnit: z.enum(LENGTH_UNITS).optional(),
      qnh: text,
      qnhUnit: z.enum(QNH_UNITS),
      elevation: text,
      elevationUnit: z.enum(LENGTH_UNITS),
    }),
    corrections: operation({ headwind: text, slope: text }),
    safetyFactors: operation({
      preset: z.enum(['poh-afm', 'easa-standard', 'short-field', 'custom']),
      custom: text,
    }),
    obstacle: z.object({
      height: text,
      heightUnit: z.enum(['ft', 'm']),
      distance: text,
      distanceUnit: z.enum(['ft', 'm']),
    }),
  }),
})

export type FlightPrepDraft = z.infer<typeof FlightPrepDraftSchema>

/** Stored container; entries are validated one by one so one bad aircraft cannot hide the others. */
export const FlightPrepDraftStoreSchema = z.object({
  version: z.literal(CURRENT_FLIGHTPREP_DRAFT_VERSION),
  drafts: z.record(z.string(), z.unknown()),
})
