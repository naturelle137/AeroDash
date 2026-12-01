import { computed, inject, provide, reactive, type ComputedRef, type InjectionKey } from 'vue'

/**
 * Tracks which DecimalInput instances currently hold text that is not a valid
 * number. A form that provides it opts its fields into strict entry and can
 * block save/continue while any field is invalid. Entries are keyed per input
 * instance (not per row index), so removing or reordering rows cannot move an
 * error onto another row.
 */
export interface DecimalValidityRegistry {
  set(key: symbol, invalid: boolean): void
  remove(key: symbol): void
}

const KEY: InjectionKey<DecimalValidityRegistry> = Symbol('decimal-validity')

export function provideDecimalValidity(): { hasInvalid: ComputedRef<boolean> } {
  const invalid = reactive(new Set<symbol>())
  provide(KEY, {
    set: (key, bad) => {
      if (bad) invalid.add(key)
      else invalid.delete(key)
    },
    remove: (key) => {
      invalid.delete(key)
    },
  })
  return { hasInvalid: computed(() => invalid.size > 0) }
}

export function useDecimalValidity(): DecimalValidityRegistry | null {
  return inject(KEY, null)
}
