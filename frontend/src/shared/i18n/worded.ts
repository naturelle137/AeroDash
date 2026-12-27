import { computed, shallowRef, type ComputedRef } from 'vue'

/**
 * A message on screen, held as the function that words it, so switching the language re-words it.
 * `say(null)` removes it.
 */
export function useWorded(): [ComputedRef<string | null>, (message: (() => string) | null) => void] {
  const source = shallowRef<(() => string) | null>(null)
  return [computed(() => source.value?.() ?? null), (message) => { source.value = message }]
}
