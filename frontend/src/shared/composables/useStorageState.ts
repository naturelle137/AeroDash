/** Whether the browser may delete this app's data, and the one request to keep it. */
import { ref } from 'vue'

/** Set before the request, so a refusal or a dismissed prompt is not asked again. */
const ASKED_KEY = 'aerodash.storage-asked'

/** Null while unknown, and in browsers without the storage interface. */
const kept = ref<boolean | null>(null)

const storageApi = () => (typeof navigator !== 'undefined' && typeof navigator.storage?.persist === 'function' && typeof navigator.storage.persisted === 'function' ? navigator.storage : null)

/** Read each time: a browser may grant or withdraw it later without being asked. */
async function refresh(): Promise<void> {
  try {
    kept.value = (await storageApi()?.persisted()) ?? null
  } catch {
    kept.value = null
  }
}

/** Never throws and nothing waits for it: saving works the same when the browser refuses. */
export async function requestPersistenceOnce(): Promise<void> {
  const api = storageApi()
  if (!api) return
  try {
    if (localStorage.getItem(ASKED_KEY) !== null) return
    localStorage.setItem(ASKED_KEY, '1')
    kept.value = (await api.persisted()) || (await api.persist())
  } catch {
    await refresh()
  }
}

export function useStorageState() {
  return { kept, refresh }
}
