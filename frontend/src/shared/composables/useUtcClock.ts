import { onScopeDispose, ref, type Ref } from 'vue'

const DAY_MS = 86_400_000

/**
 * Reactive "now" that is refreshed shortly after each UTC midnight and whenever
 * the page becomes visible again (timers are throttled or frozen while hidden
 * or asleep). Read-only: it never writes any stored state.
 */
export function useUtcClock(): Ref<Date> {
  const now = ref(new Date())
  let timer: ReturnType<typeof setTimeout> | null = null

  function schedule(): void {
    const t = Date.now()
    const nextMidnight = (Math.floor(t / DAY_MS) + 1) * DAY_MS
    timer = setTimeout(refresh, nextMidnight - t + 1000)
  }

  function refresh(): void {
    if (timer !== null) clearTimeout(timer)
    now.value = new Date()
    schedule()
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'visible') refresh()
  }

  schedule()
  document.addEventListener('visibilitychange', onVisibilityChange)
  onScopeDispose(() => {
    if (timer !== null) clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  })
  return now
}
