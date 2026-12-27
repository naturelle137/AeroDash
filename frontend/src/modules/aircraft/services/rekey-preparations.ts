/**
 * Verifying an aircraft creates its snapshot under a new id. Everything stored for the old id
 * moves with it, so a saved or restored preparation is still there afterwards.
 */
import { inspect, seal } from '@/shared/storage/at-rest-integrity'

type Stored = Record<string, unknown>

const isObject = (value: unknown): value is Stored => typeof value === 'object' && value !== null && !Array.isArray(value)

async function rewrite(key: string, change: (value: unknown) => unknown): Promise<void> {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return
    const next = await change(JSON.parse(raw))
    if (next !== undefined) localStorage.setItem(key, JSON.stringify(next))
  } catch {
    // Unreadable or unavailable storage: leave it as it is.
  }
}

export async function rekeyPreparations(from: string, to: string): Promise<void> {
  const moved = (entry: unknown) => (isObject(entry) && entry.aircraftId === from ? { ...entry, aircraftId: to } : entry)
  const movedKey = (entries: unknown): Stored | undefined => {
    if (!isObject(entries) || !(from in entries)) return undefined
    const { [from]: entry, ...rest } = entries
    return { ...rest, [to]: moved(entry) }
  }
  await rewrite('aerodash:session:payload', async (value) => {
    // A record changed outside the app keeps its wrong seal and is rejected as before.
    const { state, body } = await inspect(value)
    if (state === 'tampered' || !isObject(body) || body.aircraftId !== from) return undefined
    return seal(moved(body) as Stored)
  })
  await rewrite('aerodash:session:by-aircraft', movedKey)
  await rewrite('aerodash:flightprep:draft', (value) => {
    if (!isObject(value)) return undefined
    const drafts = movedKey(value.drafts)
    return drafts ? { ...value, drafts } : undefined
  })
  await rewrite('aerodash.return-slot.v1', (value) => {
    if (!isObject(value) || !isObject(value.session) || value.session.aircraftId !== from) return undefined
    return { ...value, session: moved(value.session), entries: moved(value.entries) }
  })
  await rewrite('aerodash:annotations:v1', (value) => (Array.isArray(value) && value.some((note) => isObject(note) && note.aircraftId === from) ? value.map(moved) : undefined))
}
