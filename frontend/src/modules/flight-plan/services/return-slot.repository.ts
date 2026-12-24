import { z } from 'zod'
import { FlightPrepDraftSchema } from '@/core/domain/flightprep-draft.schema'
import { SessionPayloadSchema } from '@/core/domain/session.schema'
import { TrainingPlanSchema } from '@/core/domain/training-review.schema'
import { AerodromeRef, FlightPlanSchema } from './flight-plan.repository'

export const RETURN_SLOT_KEY = 'aerodash.return-slot.v1'

/** The preparation of the other direction, kept complete so the pilot can switch back to it. */
export const ReturnSlotSchema = z.object({
  version: z.literal(1),
  holds: z.enum(['outbound', 'return']),
  departure: AerodromeRef,
  plan: FlightPlanSchema,
  session: SessionPayloadSchema,
  entries: FlightPrepDraftSchema,
  wind: TrainingPlanSchema.shape.windPanel,
}).strict()

export type ReturnSlot = z.infer<typeof ReturnSlotSchema>

/** Null when nothing is stored or the stored slot is not readable. */
export function loadReturnSlot(): ReturnSlot | null {
  try {
    const raw = localStorage.getItem(RETURN_SLOT_KEY)
    if (raw === null) return null
    const parsed = ReturnSlotSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** False when the slot could not be stored; a null slot removes it. */
export function saveReturnSlot(slot: ReturnSlot | null): boolean {
  try {
    if (slot === null) localStorage.removeItem(RETURN_SLOT_KEY)
    else localStorage.setItem(RETURN_SLOT_KEY, JSON.stringify(ReturnSlotSchema.parse(slot)))
    return true
  } catch {
    return false
  }
}
