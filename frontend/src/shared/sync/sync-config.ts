/**
 * Sync is opt-in at build time: without `VITE_SYNC_API_URL` the app makes no
 * sync network call and shows no sign-in UI. Every sync entry point must go
 * through this function so the switch has one source.
 */
export function getSyncApiUrl(env: { VITE_SYNC_API_URL?: string } = import.meta.env): string | null {
  const raw = env.VITE_SYNC_API_URL?.trim()
  if (!raw) return null
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null
  } catch {
    return null
  }
}
