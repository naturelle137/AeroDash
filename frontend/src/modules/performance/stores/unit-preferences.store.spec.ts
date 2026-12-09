import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { UNIT_PREFERENCES_STORAGE_KEY } from './unit-preferences.store'
import { useUnitPreferencesStore } from './unit-preferences.store'

describe('unit preferences fuel volume persistence', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

  it('does not persist or reload an unchosen fuel volume as a choice', () => {
    useUnitPreferencesStore().set('fieldElevation', 'm')
    expect(localStorage.getItem(UNIT_PREFERENCES_STORAGE_KEY)).not.toContain('fuelVolume')
    setActivePinia(createPinia())
    const reloaded = useUnitPreferencesStore()
    reloaded.load()
    expect(reloaded.fuelVolumeChosen).toBe(false)
    expect(reloaded.preferences.fieldElevation).toBe('m')
  })

  it('keeps a chosen fuel volume across reload', () => {
    useUnitPreferencesStore().set('fuelVolume', 'USG')
    setActivePinia(createPinia())
    const reloaded = useUnitPreferencesStore()
    reloaded.load()
    expect(reloaded.fuelVolumeChosen).toBe(true)
    expect(reloaded.preferences.fuelVolume).toBe('USG')
  })
})
