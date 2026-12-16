import { z } from 'zod'

/**
 * Payload of a Member's own flight plan in an organization workspace.
 *
 * Only what the pilot typed is stored: the aircraft by registration, the M&B station weights and the
 * raw text of the fuel, weather and performance entries. No computed result, acknowledgement,
 * passenger name or cost is part of it, and the envelope is strict so a client cannot add one.
 * The frontend validates the entry fields further with its own input schema; the server enforces
 * the envelope and the size bound.
 */
export const FLIGHT_PLAN_DATA_VERSION = 1 as const
export const MAX_FLIGHT_PLAN_DATA_BYTES = 64 * 1024

const entryGroup = z.record(z.string(), z.unknown())

export const FlightPlanDataSchema = z
  .object({
    version: z.literal(FLIGHT_PLAN_DATA_VERSION),
    aircraft: z.object({ registration: z.string().min(1).max(20) }).strict(),
    /** Digest of the calculation-relevant aircraft data the plan was saved with; used only to say it changed. */
    profileDigest: z.string().regex(/^[0-9a-f]{64}$/),
    massBalance: z
      .object({
        activeCategory: z.string().min(1).max(100),
        stations: z
          .array(
            z
              .object({
                name: z.string().max(100),
                unit: z.string().min(1).max(40),
                weight: z.number().nonnegative().max(1_000_000),
                touched: z.boolean(),
              })
              .strict(),
          )
          .max(50),
      })
      .strict(),
    entries: z
      .object({
        fuel: entryGroup,
        electric: entryGroup.optional(),
        weather: entryGroup.optional(),
        performance: entryGroup,
      })
      .strict(),
  })
  .strict()
  .refine((data) => new TextEncoder().encode(JSON.stringify(data)).byteLength <= MAX_FLIGHT_PLAN_DATA_BYTES, {
    message: 'flight plan is too large',
  })

export type FlightPlanData = z.infer<typeof FlightPlanDataSchema>

export const FlightPlanNameSchema = z.string().trim().min(1).max(200)
