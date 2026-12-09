import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import {
  DEFAULT_UNIT_PREFERENCES,
  FUEL_VOLUME_UNITS,
  recoverUnitPreferences,
  type UnitPreferences,
} from '@/core/logic/unit-preferences'

/** Erased by "Delete all local data" through the shared `aerodash` prefix. */
export const UNIT_PREFERENCES_STORAGE_KEY = 'aerodash.preferences.units.v1'

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/**
 * Persisted display-unit preferences. Only unit choices persist; QNH, pressure
 * altitude and other numeric Performance inputs stay session-only.
 */
export const useUnitPreferencesStore = defineStore('unitPreferences', () => {
  const preferences = ref<UnitPreferences>({ ...DEFAULT_UNIT_PREFERENCES })
  /** `default` until the pilot explicitly saves a choice. */
  const origin = ref<'default' | 'saved'>('default')
  /** Fuel volume display and entry follow the preference only once the pilot has chosen it; a missing value reads as L but changes nothing. */
  const fuelVolumeChosen = ref(false)
  const notice = ref<string | null>(null)
  const loaded = ref(false)
  const massBalance = useMassBalanceStore()
  let original: { preferences: UnitPreferences; origin: 'default' | 'saved'; fuelVolumeChosen: boolean; notice: string | null } | null = null

  watch(() => massBalance.isDemoActive, (active) => {
    if (active) {
      if (!loaded.value) load()
      original = { preferences: { ...preferences.value }, origin: origin.value, fuelVolumeChosen: fuelVolumeChosen.value, notice: notice.value }
    } else if (original) {
      preferences.value = original.preferences
      origin.value = original.origin
      fuelVolumeChosen.value = original.fuelVolumeChosen
      notice.value = original.notice
      original = null
    }
  }, { flush: 'sync', immediate: true })

  function load(): void {
    loaded.value = true
    notice.value = null
    let raw: string | null = null
    try {
      const store = storage()
      if (!store) throw new Error('unavailable')
      raw = store.getItem(UNIT_PREFERENCES_STORAGE_KEY)
    } catch {
      notice.value = 'Browser storage is unavailable. Unit preferences use hPa / °C / ft / m and are not saved.'
    }
    const recovered = recoverUnitPreferences(raw)
    if (recovered.status === 'loaded') {
      preferences.value = recovered.preferences
      origin.value = 'saved'
      fuelVolumeChosen.value = FUEL_VOLUME_UNITS.some(unit => raw!.includes(`"fuelVolume":"${unit}"`))
      return
    }
    preferences.value = { ...DEFAULT_UNIT_PREFERENCES }
    origin.value = 'default'
    fuelVolumeChosen.value = false
    if (recovered.status === 'invalid') {
      notice.value = 'Saved unit preferences were invalid or unsupported and were not used. Defaults hPa / °C / ft / m apply until you choose again.'
    }
  }

  function set<F extends keyof Omit<UnitPreferences, 'schemaVersion' | 'qnh'>>(
    field: F,
    unit: UnitPreferences[F],
  ): void {
    preferences.value = { ...preferences.value, [field]: unit }
    if (field === 'fuelVolume') fuelVolumeChosen.value = true
    if (massBalance.isDemoActive) return
    origin.value = 'saved'
    try {
      const store = storage()
      if (!store) throw new Error('unavailable')
      // An unchosen fuel volume stays absent so a later load does not read the default as a choice.
      const { fuelVolume, ...withoutFuel } = preferences.value
      store.setItem(UNIT_PREFERENCES_STORAGE_KEY, JSON.stringify(fuelVolumeChosen.value ? { ...withoutFuel, fuelVolume } : withoutFuel))
      notice.value = null
    } catch {
      notice.value = 'Could not save unit preferences to browser storage. They apply to this page only.'
    }
  }

  return { preferences, origin, fuelVolumeChosen, notice, loaded, load, set }
})

/** Loads persisted preferences once per app session. */
export function useLoadedUnitPreferences() {
  const store = useUnitPreferencesStore()
  if (!store.loaded) store.load()
  return store
}
