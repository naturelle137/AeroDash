/**
 * Unit tests for the session-persistence Pinia store.
 *
 * localStorage is available via jsdom (the vitest environment for P3 tests).
 * The M&B store is real (backed by a fresh Pinia) but its math adapter is
 * mocked so no actual calculations run.
 */

import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { _resetIntegrityKeyForTest } from '@/shared/storage/at-rest-integrity'
import { useSessionPersistenceStore } from '../session-persistence.store'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import type { MathCoreResult } from '@/core/domain/mass-balance.math-types'
import type { AircraftContext } from '@/core/domain/aircraft.types'

// ── Mock the math adapter so no real calculations run ─────────────────────────

vi.mock('@/core/adapters/mass-balance.adapter', () => ({
  calculateMassBalance: vi.fn<() => MathCoreResult>(() => ({
    success: true,
    violations: [],
    zeroFuelCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
    takeoffCenterOfGravityPoint: { arm: 1.91, mass: 530, moment: 1012.3 },
    landingCenterOfGravityPoint: { arm: 1.9, mass: 500, moment: 950 },
    migrationPath: [],
  })),
}))

// ── Fixture data ──────────────────────────────────────────────────────────────

const MOCK_PROFILE_A: AircraftContext = {
  id: 'aircraft-uuid-A',
  registration: 'D-AAAA',
  manufacturer: 'Tecnam',
  model: 'P2008 JC',
  sourceUnit: 'kg',
  weighingReports: [
    { basicEmptyMass: 433, emptyCg: 1.877, weighingDate: '2025-01-01', validFrom: '2025-01-01' },
  ],
  loadPoints: [
    {
      name: 'Pilot',
      arm: 1.8,
      armLookup: [],
      operationalLimit: 200,
      defaultQuantity: 0,
      unit: 'kg',
      allowableCategories: ['Normal'],
      fuelTank: null,
    },
  ],
  certificationCategories: [
    {
      category: 'Normal',
      maxTakeoffMass: 630,
      maxZeroFuelMass: null,
      graphType: 'arm',
      envelope: [
        { armOrMoment: 1.6, mass: 300 },
        { armOrMoment: 2.2, mass: 300 },
        { armOrMoment: 2.2, mass: 700 },
        { armOrMoment: 1.6, mass: 700 },
      ],
    },
  ],
}

const MOCK_PROFILE_B: AircraftContext = {
  ...MOCK_PROFILE_A,
  id: 'aircraft-uuid-B',
  registration: 'D-BBBB',
}

// ── Setup / teardown ──────────────────────────────────────────────────────────

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  _resetIntegrityKeyForTest()
  setActivePinia(createPinia())
  localStorage.clear()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
})

// ── Helper ────────────────────────────────────────────────────────────────────

function loadProfile(profile: AircraftContext): void {
  const mbStore = useMassBalanceStore()
  mbStore.loadProfile(profile)
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('useSessionPersistenceStore — restoreSession()', () => {
  it('returns null when localStorage is empty', async () => {
    const store = useSessionPersistenceStore()
    expect(await store.restoreSession()).toBeNull()
  })

  it('returns null and clears storage when JSON is malformed', async () => {
    localStorage.setItem('aerodash:session:payload', '{invalid json}')
    const store = useSessionPersistenceStore()
    expect(await store.restoreSession()).toBeNull()
    expect(localStorage.getItem('aerodash:session:payload')).toBeNull()
  })

  it('drops payload, clears storage, and emits INFO notification when version is from a future build', async () => {
    localStorage.setItem(
      'aerodash:session:payload',
      JSON.stringify({ version: 99, aircraftId: 'x', activeCategory: 'Normal', stations: [], savedAt: new Date().toISOString() }),
    )
    const store = useSessionPersistenceStore()
    expect(await store.restoreSession()).toBeNull()
    expect(localStorage.getItem('aerodash:session:payload')).toBeNull()

    const dropped = store.consumeDropNotification()
    expect(dropped).not.toBeNull()
    expect(dropped!.severity).toBe('INFO')
    expect(dropped!.code).toBe('INFO-SYS-001')
    expect(dropped!.reason).toBe('unsupported-future-version')
    expect(dropped!.storedVersion).toBe(99)
    // consume is idempotent — second drain returns null
    expect(store.consumeDropNotification()).toBeNull()
  })

  it('drops payload, clears storage, and emits INFO notification when schema is missing required fields', async () => {
    localStorage.setItem(
      'aerodash:session:payload',
      JSON.stringify({ version: 1, aircraftId: 'x' }), // missing required fields
    )
    const store = useSessionPersistenceStore()
    expect(await store.restoreSession()).toBeNull()
    expect(localStorage.getItem('aerodash:session:payload')).toBeNull()

    const dropped = store.consumeDropNotification()
    expect(dropped).not.toBeNull()
    expect(dropped!.severity).toBe('INFO')
    expect(dropped!.reason).toBe('corrupt')
  })

  it('clears any prior drop notification when restoring a valid payload', async () => {
    // Seed a corrupt payload first so a drop is emitted.
    localStorage.setItem('aerodash:session:payload', '{not json')
    const store = useSessionPersistenceStore()
    await store.restoreSession()
    expect(store.lastDropNotification).not.toBeNull()

    // Now seed a valid payload; restore must clear the prior drop.
    const validPayload = {
      version: 1,
      aircraftId: 'aircraft-uuid-A',
      activeCategory: 'Normal',
      stations: [],
      savedAt: new Date().toISOString(),
    }
    localStorage.setItem('aerodash:session:payload', JSON.stringify(validPayload))
    const restored = await store.restoreSession()
    expect(restored).not.toBeNull()
    expect(store.lastDropNotification).toBeNull()
  })

  it('emits no notification when localStorage is empty (clean session is not a drop)', async () => {
    const store = useSessionPersistenceStore()
    expect(await store.restoreSession()).toBeNull()
    expect(store.lastDropNotification).toBeNull()
  })

  it('returns parsed payload when valid JSON with correct schema is stored', async () => {
    const payload = {
      version: 1 as const,
      aircraftId: 'aircraft-uuid-A',
      activeCategory: 'Normal',
      stations: [{ index: 0, weight: 80, touched: true, verified: false }],
      savedAt: new Date().toISOString(),
    }
    localStorage.setItem('aerodash:session:payload', JSON.stringify(payload))

    const store = useSessionPersistenceStore()
    const restored = await store.restoreSession()

    expect(restored).not.toBeNull()
    expect(restored!.aircraftId).toBe('aircraft-uuid-A')
    expect(restored!.activeCategory).toBe('Normal')
    expect(restored!.stations).toHaveLength(1)
    expect(restored!.stations[0]!.weight).toBe(80)
    expect(restored!.version).toBe(1)
  })

  it('does not remove valid payload from storage after restore', async () => {
    const payload = {
      version: 1 as const,
      aircraftId: 'aircraft-uuid-A',
      activeCategory: 'Normal',
      stations: [],
      savedAt: new Date().toISOString(),
    }
    localStorage.setItem('aerodash:session:payload', JSON.stringify(payload))

    const store = useSessionPersistenceStore()
    await store.restoreSession()

    expect(localStorage.getItem('aerodash:session:payload')).not.toBeNull()
  })
})

describe('useSessionPersistenceStore — saveSession()', () => {
  it('does nothing when no aircraft is loaded', () => {
    const store = useSessionPersistenceStore()
    store.saveSession()
    expect(localStorage.getItem('aerodash:session:payload')).toBeNull()
  })

  it('writes a valid payload to localStorage after profile load', () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.saveSession()

    const raw = localStorage.getItem('aerodash:session:payload')
    expect(raw).not.toBeNull()

    const parsed = JSON.parse(raw!)
    expect(parsed.version).toBe(1)
    expect(parsed.aircraftId).toBe('aircraft-uuid-A')
    expect(parsed.activeCategory).toBe('Normal')
    expect(Array.isArray(parsed.stations)).toBe(true)
  })

  it('seals the saved payload and restores it', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.saveSession()
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem('aerodash:session:payload')!).integrity).toMatch(/^[0-9a-f]{64}$/))
    expect((await store.restoreSession())!.aircraftId).toBe('aircraft-uuid-A')
  })

  it('refuses a sealed payload edited outside the app, clears it and says why', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.saveSession()
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem('aerodash:session:payload')!).integrity).toBeDefined())
    const doc = JSON.parse(localStorage.getItem('aerodash:session:payload')!)
    doc.stations[0].weight = 1
    localStorage.setItem('aerodash:session:payload', JSON.stringify(doc))
    expect(await store.restoreSession()).toBeNull()
    expect(store.consumeDropNotification()?.reason).toBe('tampered')
    expect(localStorage.getItem('aerodash:session:payload')).toBeNull()
  })

  it('payload saved by saveSession() passes restoreSession() validation', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.saveSession()

    const restored = await store.restoreSession()
    expect(restored).not.toBeNull()
    expect(restored!.aircraftId).toBe('aircraft-uuid-A')
  })

  it('serialises station weights correctly', async () => {
    loadProfile(MOCK_PROFILE_A)
    const mbStore = useMassBalanceStore()
    mbStore.updateStationWeight(0, 75)

    const store = useSessionPersistenceStore()
    store.saveSession()

    const restored = await store.restoreSession()
    expect(restored!.stations[0]!.weight).toBe(75)
    expect(restored!.stations[0]!.touched).toBe(true)
  })
})

describe('useSessionPersistenceStore — clearSession()', () => {
  it('removes the payload from localStorage', () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.saveSession()

    expect(localStorage.getItem('aerodash:session:payload')).not.toBeNull()

    store.clearSession()
    expect(localStorage.getItem('aerodash:session:payload')).toBeNull()
  })

  it('is idempotent — no error when storage is already empty', () => {
    const store = useSessionPersistenceStore()
    expect(() => store.clearSession()).not.toThrow()
  })
})

describe('useSessionPersistenceStore — clearStash()', () => {
  it('removes stashed per-aircraft payloads so they are not restored later', () => {
    localStorage.setItem('aerodash:session:by-aircraft', JSON.stringify({ a: {} }))
    useSessionPersistenceStore().clearStash()
    expect(localStorage.getItem('aerodash:session:by-aircraft')).toBeNull()
  })
})

describe('useSessionPersistenceStore — cancelPendingSave()', () => {
  it('cancels a pending debounced save but leaves the persisted payload in place', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.startWatching()

    const mbStore = useMassBalanceStore()
    // First edit → persist a baseline (weight 90) via the debounced save.
    mbStore.updateStationWeight(0, 90)
    await nextTick()
    vi.runAllTimers()
    expect((await store.restoreSession())!.stations[0]!.weight).toBe(90)

    // Second edit schedules another save; cancel it before the timer fires.
    mbStore.updateStationWeight(0, 55)
    await nextTick()
    store.cancelPendingSave()
    vi.runAllTimers()

    // The cancelled save did not run (weight 55 not persisted) ...
    const restored = await store.restoreSession()
    expect(restored).not.toBeNull()
    expect(restored!.stations[0]!.weight).toBe(90)
    // ... and the key is still present for a Delete-All-Data sweep to clear.
    expect(localStorage.getItem('aerodash:session:payload')).not.toBeNull()
  })

  it('is a no-op when no save is pending', () => {
    const store = useSessionPersistenceStore()
    expect(() => store.cancelPendingSave()).not.toThrow()
  })
})

describe('useSessionPersistenceStore — startWatching() debounced auto-save', () => {
  it('does not save immediately on startWatching — waits for debounce', () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.startWatching()

    const mbStore = useMassBalanceStore()
    mbStore.updateStationWeight(0, 80)

    // Nothing saved yet (debounce pending)
    expect(localStorage.getItem('aerodash:session:payload')).toBeNull()
  })

  it('saves after debounce timeout elapses', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.startWatching()

    const mbStore = useMassBalanceStore()
    mbStore.updateStationWeight(0, 90)

    // Flush Vue reactivity queue so watchers schedule the debounced save,
    // then advance fake timers past the debounce window.
    await nextTick()
    vi.runAllTimers()

    const restored = await store.restoreSession()
    expect(restored).not.toBeNull()
    expect(restored!.stations[0]!.weight).toBe(90)
  })

  it('writes an edit still waiting for the debounce when the page is left', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.startWatching()
    store.saveSession()

    useMassBalanceStore().updateStationWeight(0, 95)
    await nextTick()
    window.dispatchEvent(new Event('pagehide'))

    expect((await store.restoreSession())!.stations[0]!.weight).toBe(95)
    store.$dispose()
  })

  it('does not write on page leave after the pending save was cancelled', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.startWatching()

    useMassBalanceStore().updateStationWeight(0, 95)
    await nextTick()
    store.cancelPendingSave()
    window.dispatchEvent(new Event('pagehide'))

    expect(localStorage.getItem('aerodash:session:payload')).toBeNull()
    store.$dispose()
  })

  it('clears prior aircraft session when aircraft is switched', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.startWatching()
    store.saveSession() // persist aircraft A session

    const rawBefore = localStorage.getItem('aerodash:session:payload')
    expect(rawBefore).not.toBeNull()
    expect(JSON.parse(rawBefore!).aircraftId).toBe('aircraft-uuid-A')

    // Switch aircraft — watcher should clear the prior (aircraft A) session.
    const mbStore = useMassBalanceStore()
    mbStore.loadProfile(MOCK_PROFILE_B)

    // Flush Vue reactivity queue so the id-change watcher fires before the
    // debounced save watcher. At this point prior session must be cleared.
    await nextTick()

    // Aircraft A session is no longer in storage.
    const rawAfterSwitch = localStorage.getItem('aerodash:session:payload')
    expect(rawAfterSwitch === null || JSON.parse(rawAfterSwitch!).aircraftId !== 'aircraft-uuid-A').toBe(true)
  })

  it('clearProfile on mass-balance store evicts the persisted session payload', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.startWatching()
    store.saveSession()

    expect(localStorage.getItem('aerodash:session:payload')).not.toBeNull()

    // Aircraft hot-swap path — active-aircraft.store.setActiveProfile calls
    // clearProfile when the airframe changes; the watcher on aircraft.id must
    // treat `undefined` as a swap and evict the saved payload.
    useMassBalanceStore().clearProfile()
    await nextTick()

    expect(localStorage.getItem('aerodash:session:payload')).toBeNull()
  })
})

describe('useSessionPersistenceStore — startWatching() idempotency', () => {
  it('does not stack watchers when called multiple times', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()

    // Simulate a view remount that calls startWatching again.
    store.startWatching()
    store.startWatching()
    store.startWatching()

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem')

    const mbStore = useMassBalanceStore()
    mbStore.updateStationWeight(0, 77)

    await nextTick()
    vi.runAllTimers()

    // A single mutation must produce a single persisted write, not three.
    const aerodashWrites = setItemSpy.mock.calls.filter(
      ([key]) => key === 'aerodash:session:payload',
    )
    expect(aerodashWrites).toHaveLength(1)

    setItemSpy.mockRestore()
  })
})

describe('useSessionPersistenceStore — round-trip save → restore', () => {
  it('restores all station fields correctly after a full save/restore cycle', async () => {
    loadProfile(MOCK_PROFILE_A)
    const mbStore = useMassBalanceStore()
    mbStore.updateStationWeight(0, 85)

    const store = useSessionPersistenceStore()
    store.saveSession()

    // Simulate a fresh page load: read from localStorage
    const restored = await store.restoreSession()

    expect(restored).not.toBeNull()
    expect(restored!.version).toBe(1)
    expect(restored!.aircraftId).toBe('aircraft-uuid-A')
    expect(restored!.activeCategory).toBe('Normal')
    expect(restored!.stations).toHaveLength(1)
    expect(restored!.stations[0]).toMatchObject({
      index: 0,
      weight: 85,
      touched: true,
      verified: false,
    })
  })
})

describe('useSessionPersistenceStore — demo', () => {
  it('keeps the stored plan byte-for-byte unchanged when a demo is entered and discarded', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.startWatching()
    const mbStore = useMassBalanceStore()
    store.saveSession()
    const before = localStorage.getItem('aerodash:session:payload')
    expect(before).not.toBeNull()

    vi.setSystemTime(new Date(Date.now() + 60_000))
    mbStore.enterDemo()
    mbStore.stations[0]!.weight = 99
    await nextTick()
    vi.advanceTimersByTime(1000)
    mbStore.exitDemo()
    await nextTick()
    vi.advanceTimersByTime(1000)

    expect(localStorage.getItem('aerodash:session:payload')).toBe(before)
  })

  it('still saves a pending edit made before the demo started', async () => {
    loadProfile(MOCK_PROFILE_A)
    const store = useSessionPersistenceStore()
    store.startWatching()
    const mbStore = useMassBalanceStore()
    store.saveSession()

    mbStore.stations[0]!.weight = 77
    await nextTick()
    mbStore.enterDemo()
    vi.advanceTimersByTime(1000)
    mbStore.exitDemo()
    await nextTick()
    vi.advanceTimersByTime(1000)

    expect(JSON.parse(localStorage.getItem('aerodash:session:payload')!).stations[0].weight).toBe(77)
  })
})

describe('useSessionPersistenceStore — per-aircraft stash', () => {
  it('keeps the switched-away aircraft entries and restores them once', () => {
    const mb = useMassBalanceStore()
    const store = useSessionPersistenceStore()
    mb.loadProfile(MOCK_PROFILE_A)
    mb.updateStationWeight(0, 80)
    store.stashCurrent()
    mb.loadProfile(MOCK_PROFILE_B)
    expect(store.takeStashed('aircraft-uuid-B')).toBeNull()
    mb.loadProfile(MOCK_PROFILE_A)
    const payload = store.takeStashed('aircraft-uuid-A')
    expect(payload?.stations[0]?.weight).toBe(80)
    mb.applyRestoredSession(payload!)
    expect(mb.stations[0]?.weight).toBe(80)
    expect(store.takeStashed('aircraft-uuid-A')).toBeNull()
    expect(localStorage.getItem('aerodash:session:by-aircraft')).toBeNull()
  })

  it('drops a stashed entry that is invalid or belongs to another aircraft', () => {
    const store = useSessionPersistenceStore()
    const valid = { version: 1, aircraftId: 'aircraft-uuid-A', activeCategory: 'Normal', stations: [], savedAt: new Date().toISOString() }
    localStorage.setItem('aerodash:session:by-aircraft', JSON.stringify({
      'aircraft-uuid-A': { ...valid, stations: [{ index: 0, weight: -5, touched: true, verified: false }] },
      'aircraft-uuid-B': valid,
    }))
    expect(store.takeStashed('aircraft-uuid-A')).toBeNull()
    expect(store.takeStashed('aircraft-uuid-B')).toBeNull()
  })

  it('ignores an unreadable stash', () => {
    localStorage.setItem('aerodash:session:by-aircraft', '{nope')
    expect(useSessionPersistenceStore().takeStashed('aircraft-uuid-A')).toBeNull()
  })
})

describe('useSessionPersistenceStore — an empty or rejected station entry', () => {
  const TWO: AircraftContext = {
    ...MOCK_PROFILE_A,
    loadPoints: [MOCK_PROFILE_A.loadPoints[0]!, { ...MOCK_PROFILE_A.loadPoints[0]!, name: 'Passenger' }],
  }

  function enter(): void {
    loadProfile(TWO)
    const mbStore = useMassBalanceStore()
    mbStore.updateStationWeight(0, Number.NaN)
    mbStore.updateStationWeight(1, 82)
    mbStore.markFieldVerified(1)
  }

  it('restores the other stations, category and marks after a reload and never fills the entry with a number', async () => {
    enter()
    useSessionPersistenceStore().saveSession()
    await vi.waitFor(() => expect(localStorage.getItem('aerodash:session:payload')).toContain('integrity'))

    setActivePinia(createPinia())
    const persistence = useSessionPersistenceStore()
    const payload = await persistence.restoreSession()
    expect(persistence.consumeDropNotification()).toBeNull()
    loadProfile(TWO)
    const mbStore = useMassBalanceStore()
    mbStore.applyRestoredSession(payload!)

    expect(mbStore.stations[0]!.weight).toBeNaN()
    expect(mbStore.stations[0]!.touched).toBe(true)
    expect(mbStore.stations[1]).toMatchObject({ weight: 82, verified: true })
    expect(mbStore.activeCategory).toBe('Normal')
  })

  it('keeps the entries across an aircraft switch and back', () => {
    enter()
    const persistence = useSessionPersistenceStore()
    persistence.stashCurrent()
    const stashed = persistence.takeStashed(TWO.id)
    expect(stashed!.stations.map((s) => s.weight)).toEqual([null, 82])
  })
})
