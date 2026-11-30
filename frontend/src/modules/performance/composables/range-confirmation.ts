import { computed, ref, watch } from 'vue'

/**
 * A pilot's confirmation of one out-of-range entry. It is bound to the exact subject
 * (value, unit, source and aircraft) and held in memory only: any change of subject
 * forgets it, so returning to an earlier value never restores it.
 */
export function useRangeConfirmation(subject: () => string | null) {
  const confirmedFor = ref<string | null>(null)
  watch(subject, () => { confirmedFor.value = null }, { flush: 'sync' })
  const confirmed = computed(() => { const current = subject(); return current !== null && confirmedFor.value === current })
  function confirm(): void { confirmedFor.value = subject() }
  function clear(): void { confirmedFor.value = null }
  return { confirmed, confirm, clear }
}
