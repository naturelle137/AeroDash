/**
 * The sign-off an aircraft carried before it was restored from a file. It proves nothing on this
 * device: it only prefills the verification the pilot has to do once.
 */
import { z } from 'zod'

/** Erased by "Delete all local data" through the shared `aerodash` prefix. */
export const RESTORED_SIGNOFF_KEY = 'aerodash:restored-signoffs'

export const RestoredSignoffSchema = z.object({
  verifiedBy: z.string().min(1).max(100),
  pohRevision: z.string().min(1).max(200),
  verifiedOn: z.string().max(32),
})
export const RestoredSignoffsSchema = z.record(z.string(), RestoredSignoffSchema)
export type RestoredSignoff = z.infer<typeof RestoredSignoffSchema>

export function loadRestoredSignoffs(): Record<string, RestoredSignoff> {
  try {
    const parsed = RestoredSignoffsSchema.safeParse(JSON.parse(localStorage.getItem(RESTORED_SIGNOFF_KEY) ?? '{}'))
    return parsed.success ? parsed.data : {}
  } catch {
    return {}
  }
}

export function removeRestoredSignoff(aircraftId: string): void {
  const all = loadRestoredSignoffs()
  if (!(aircraftId in all)) return
  delete all[aircraftId]
  try {
    if (Object.keys(all).length === 0) localStorage.removeItem(RESTORED_SIGNOFF_KEY)
    else localStorage.setItem(RESTORED_SIGNOFF_KEY, JSON.stringify(all))
  } catch { /* A left-over prefill is harmless. */ }
}
