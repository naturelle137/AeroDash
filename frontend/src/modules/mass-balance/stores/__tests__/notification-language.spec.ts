import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useMassBalanceStore } from '../mass-balance.store'
import { useLocale } from '@/shared/i18n/locale'
import { notificationActionLabel, notificationText } from '@/shared/i18n/notification-text'
import { usePwaUpdateStore } from '@/stores/pwa-update.store'
import { useNotificationsStore } from '@/stores/notifications.store'
import type { AircraftContext } from '@/core/domain/aircraft.types'

const profile = (validFrom: string): AircraftContext => ({
  id: 'x', registration: 'D-ELUX', manufacturer: 'T', model: 'P', sourceUnit: 'kg',
  weighingReports: [{ basicEmptyMass: 433, emptyCg: 1.877, weighingDate: validFrom, validFrom }],
  loadPoints: [{ name: 'Pilot', arm: 1.8, armLookup: [], operationalLimit: 200, defaultQuantity: 0, unit: 'kg', allowableCategories: ['Normal'], fuelTank: null }],
  certificationCategories: [{ category: 'Normal', maxTakeoffMass: 630, maxZeroFuelMass: null, graphType: 'arm',
    envelope: [{ armOrMoment: 1.84, mass: 433 }, { armOrMoment: 1.84, mass: 630 }, { armOrMoment: 1.98, mass: 630 }, { armOrMoment: 1.98, mass: 433 }] }],
} as AircraftContext)

describe('notifications follow the app language', () => {
  const { setLocale } = useLocale()
  beforeEach(() => { setActivePinia(createPinia()); setLocale('en') })
  afterEach(() => { vi.useRealTimers(); setLocale('en') })

  it('re-renders a mass-balance store notification in German after the switch, message stays English', () => {
    vi.useFakeTimers({ now: new Date('2026-03-01T10:00:00Z') })
    const store = useMassBalanceStore()
    store.loadProfile(profile('2026-04-01'))
    const note = store.notifications.find((n) => n.id === 'CRIT-SYS-001')!
    expect(note.message).toBe('No valid weighing report found: the first report is valid from 2026-04-01')
    expect(notificationText(note)).toBe(note.message)
    setLocale('de')
    expect(notificationText(note)).toBe('Kein gültiger Wägebericht gefunden: der erste Bericht gilt ab 2026-04-01')
    expect(note.message).toContain('No valid weighing report')
  })

  it('translates the action label of the update notice and keeps stored text for unkeyed entries', () => {
    usePwaUpdateStore().onNeedsRefresh()
    const note = useNotificationsStore().forModules(['appUpdate'])[0]!
    setLocale('de')
    expect(notificationText(note)).toBe('Eine neue Version von AeroDash ist verfügbar.')
    expect(notificationActionLabel(note.action!)).toBe('Zum Aktualisieren neu laden')
    expect(notificationText({ message: 'Plain' })).toBe('Plain')
  })
})
