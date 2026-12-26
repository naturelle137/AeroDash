/** When the last copy of all data was saved, and whether the data changed since. */
import { z } from 'zod'

export const LAST_COPY_KEY = 'aerodash.last-copy.v1'

const Schema = z.object({ at: z.string().datetime(), digest: z.string(), complete: z.boolean() })
export type LastCopy = z.infer<typeof Schema>

export function loadLastCopy(): LastCopy | null {
  try {
    return Schema.parse(JSON.parse(localStorage.getItem(LAST_COPY_KEY) ?? 'null'))
  } catch {
    return null
  }
}

export function keepLastCopy(copy: LastCopy): void {
  try { localStorage.setItem(LAST_COPY_KEY, JSON.stringify(copy)) } catch { /* The file is saved; only its date is lost. */ }
}
