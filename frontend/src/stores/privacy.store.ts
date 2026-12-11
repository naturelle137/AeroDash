import { defineStore } from 'pinia'
import { ref } from 'vue'
import { z } from 'zod'

// The `aerodash:` prefix puts the record under Delete-All-Data.
export const PRIVACY_STORAGE_KEY = 'aerodash:privacy:opt-in'
export const PRIVACY_PURPOSES = ['cloudSync', 'analytics'] as const
export type PrivacyPurpose = (typeof PRIVACY_PURPOSES)[number]

const RecordSchema = z
  .object({ schemaVersion: z.literal(1), cloudSync: z.boolean(), analytics: z.boolean() })
  .strict()
type OptInRecord = z.infer<typeof RecordSchema>

const ALL_OFF: OptInRecord = { schemaVersion: 1, cloudSync: false, analytics: false }

/** Anything other than a readable, valid record means nothing was opted in. */
function read(): OptInRecord {
  try {
    const raw = localStorage.getItem(PRIVACY_STORAGE_KEY)
    if (raw === null) return ALL_OFF
    const parsed = RecordSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : ALL_OFF
  } catch {
    return ALL_OFF
  }
}

export const usePrivacyStore = defineStore('privacy', () => {
  const optIn = ref(read())

  function reload(): void {
    optIn.value = read()
  }

  /**
   * Gate for any sync or analytics code. Reads storage on every call so a
   * withdrawal or erasure in another tab applies at once.
   */
  function allows(purpose: PrivacyPurpose): boolean {
    return read()[purpose]
  }

  /** Returns false when the choice could not be saved. */
  function setOptIn(purpose: PrivacyPurpose, value: boolean): boolean {
    let saved = true
    try {
      localStorage.setItem(PRIVACY_STORAGE_KEY, JSON.stringify({ ...read(), [purpose]: value }))
    } catch {
      saved = false
      // A refused withdrawal must not leave the old opt-in in force: removing
      // the record turns every purpose off.
      if (!value) {
        try {
          localStorage.removeItem(PRIVACY_STORAGE_KEY)
          saved = true
        } catch {
          // Storage is inaccessible; report the failure.
        }
      }
    }
    reload()
    return saved
  }

  window.addEventListener('storage', reload)

  return { optIn, reload, allows, setOptIn }
})
