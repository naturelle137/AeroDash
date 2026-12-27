/**
 * Integration tests for fleet.repository.ts schemaVersion migration registry.
 *
 * Exercises the on-read migration path documented in
 * `frontend/src/core/logic/profile-migrations.ts` against a real (faked) IndexedDB,
 * specifically the two scenarios called out by the v0.3.0-alpha audit:
 *
 *   1. Downgrade after PWA cache rollback — IDB holds a document whose
 *      `schemaVersion` is greater than the running build can read.
 *   2. Mid-migration crash recovery — IDB holds a mix of migrated and
 *      not-yet-migrated documents because a prior load was interrupted.
 *
 * @see frontend/src/modules/aircraft/services/fleet.repository.ts
 * @see frontend/src/core/logic/profile-migrations.ts
 */


import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import {
  _resetFleetDbHandleForTest,
  create,
  restoreBatch,
  update,
  findById,
  findAll,
  findAllWithDiagnostics,
  findByIdWithDiagnostics,
} from '../services/fleet.repository'
import { CURRENT_PROFILE_SCHEMA_VERSION } from '@/core/logic/profile-migrations'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'

beforeEach(() => {
  Object.defineProperty(globalThis, 'indexedDB', {
    value: new IDBFactory(),
    writable: true,
    configurable: true,
  })
  _resetFleetDbHandleForTest()
})

/** Minimal valid AircraftProfile fixture. */
function buildProfile(overrides: Partial<AircraftProfile> = {}): AircraftProfile {
  return {
    id: '00000000-0000-4000-a000-000000000001',
    ownerId: 'user-test',
    registration: 'D-EBPN',
    manufacturer: 'Tecnam',
    model: 'P2008 JC',
    icaoTypeDesignator: 'P208',
    sourceUnit: 'kg',
    referenceDatumDescription: 'Leading edge',
    referenceDatumLocation: 'Station 0',
    shareCode: null,
    status: 'draft',
    schemaVersion: 1,
    powertrain: 'combustion',
    passengerProfiles: [],
    weighingReports: [
      { bem: 432, emptyCg: 1.882, weighingDate: '2025-01-01', validFrom: '2025-01-01' },
    ],
    loadPoints: [
      {
        name: 'Pilot',
        arm: 1.8,
        armLookup: [],
        operationalLimit: 110,
        defaultQuantity: 0,
        unit: 'kg',
        allowableCategories: null,
        fuelTank: null,
      },
    ],
    certificationCategories: [
      {
        category: 'Normal',
        mtom: 650,
        maxZeroFuelMass: null,
        graphType: 'arm',
        envelope: [
          { armOrMoment: 1.841, mass: 432 },
          { armOrMoment: 1.841, mass: 650 },
          { armOrMoment: 1.978, mass: 650 },
          { armOrMoment: 1.978, mass: 432 },
        ],
      },
    ],
    ...overrides,
  }
}

/**
 * A "raw" document seeded into the fleet store before the production write
 * path's Zod gate runs — used to recreate the partial-corruption and future-
 * version scenarios the repository must recover from. Typed as `object` so
 * callers can pass real `AircraftProfile`s plus arbitrary extra fields without
 * a `as unknown as Record<string, unknown>` ladder.
 */
type RawFleetDoc = object

/**
 * Write a raw document directly into the canonical fleet store, bypassing the
 * repository's `create()` Zod gate. This is the only way to seed test
 * scenarios that the production write path explicitly forbids — namely a
 * `schemaVersion` from the future and a structurally broken record.
 */
async function seedRaw(doc: RawFleetDoc, dbVersion = 2): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('aerodash-fleet', dbVersion)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('aircraft_profiles')) {
        const store = db.createObjectStore('aircraft_profiles', { keyPath: 'id' })
        store.createIndex('ownerId', 'ownerId', { unique: false })
        store.createIndex('registration', 'registration', { unique: false })
      }
    }
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction('aircraft_profiles', 'readwrite')
      const store = tx.objectStore('aircraft_profiles')
      const putReq = store.put(doc)
      putReq.onsuccess = () => undefined
      putReq.onerror = () => reject(putReq.error)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => reject(tx.error)
    }
    req.onerror = () => reject(req.error)
  })
}

// ─── Downgrade scenarios (PWA cache rollback) ─────────────────────────────────

describe('fleetRepository — downgrade after PWA cache rollback', () => {
  it('drops a single document whose schemaVersion is from a future build', async () => {
    const futureId = '00000000-0000-4000-a000-0000000000f0'
    const futureDoc = {
      ...buildProfile({ id: futureId, registration: 'D-FUTR' }),
      // Pretend a future build stamped this profile with v2, plus a field that
      // doesn't exist in today's schema. We must NOT silently drop the field
      // and parse the document as if it were valid.
      schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION + 1,
      futureField: { nested: 'data' },
    }

    await seedRaw(futureDoc)

    const { profiles, diagnostics } = await findAllWithDiagnostics()
    expect(profiles).toHaveLength(0)

    expect(diagnostics).toHaveLength(1)
    expect(diagnostics[0]!.id).toBe(futureId)
    expect(diagnostics[0]!.reason).toBe('unsupported-future-version')
    expect(diagnostics[0]!.storedVersion).toBe(CURRENT_PROFILE_SCHEMA_VERSION + 1)
  })

  it('returns undefined and emits a future-version diagnostic for findByIdWithDiagnostics', async () => {
    const futureId = '00000000-0000-4000-a000-0000000000f1'
    await seedRaw({
      ...buildProfile({ id: futureId, registration: 'D-F1ND' }),
      schemaVersion: 42,
    })

    const { profile, diagnostics } = await findByIdWithDiagnostics(futureId)
    expect(profile).toBeUndefined()

    expect(diagnostics).toHaveLength(1)
    expect(diagnostics[0]!.reason).toBe('unsupported-future-version')
    expect(diagnostics[0]!.storedVersion).toBe(42)
  })

  it('keeps readable v1 profiles when one v-future doc is present (partial load)', async () => {
    const goodId = '00000000-0000-4000-a000-0000000000a0'
    const futureId = '00000000-0000-4000-a000-0000000000f2'

    await create(buildProfile({ id: goodId, registration: 'D-OK01' }))

    await seedRaw({
      ...buildProfile({ id: futureId, registration: 'D-FU02' }),
      schemaVersion: 99,
    })

    const { profiles, diagnostics } = await findAllWithDiagnostics()
    expect(profiles).toHaveLength(1)
    expect(profiles[0]!.registration).toBe('D-OK01')

    expect(diagnostics).toHaveLength(1)
    expect(diagnostics[0]!.reason).toBe('unsupported-future-version')
    expect(diagnostics[0]!.id).toBe(futureId)
  })
})

// ─── Corruption / partial-migration recovery ─────────────────────────────────

describe('fleetRepository — corruption + partial-migration crash recovery', () => {
  it('drops a structurally invalid document and emits a corrupt diagnostic', async () => {
    const badId = '00000000-0000-4000-a000-0000000000b0'
    await seedRaw({
      id: badId,
      schemaVersion: 1,
      // Almost all required fields missing — simulates partial write before crash.
      registration: 'D-CRPT',
    })

    const { profiles, diagnostics } = await findAllWithDiagnostics()
    expect(profiles).toHaveLength(0)

    expect(diagnostics).toHaveLength(1)
    expect(diagnostics[0]!.id).toBe(badId)
    expect(diagnostics[0]!.reason).toBe('corrupt')
  })

  it('recovers cleanly from a mid-migration state (mix of v0 legacy + v1 docs)', async () => {
    // Simulates a build that wrote some docs through `create()` (v1) and was
    // interrupted before stamping older legacy records. On the next load the
    // on-read migration walker must repair the v0 records without dropping
    // the already-migrated v1 records.
    const legacyId = '00000000-0000-4000-a000-0000000000c0'
    const v1Id = '00000000-0000-4000-a000-0000000000c1'

    // v1 doc via the normal write path
    await create(buildProfile({ id: v1Id, registration: 'D-V101' }))

    // Legacy v0 doc seeded raw — schemaVersion field is *missing*
    const legacyDoc: Partial<AircraftProfile> & { schemaVersion?: number } = buildProfile({
      id: legacyId,
      registration: 'D-LEG0',
    })
    delete legacyDoc.schemaVersion
    await seedRaw(legacyDoc)

    const { profiles, diagnostics } = await findAllWithDiagnostics()
    expect(profiles).toHaveLength(2)
    const byReg = Object.fromEntries(profiles.map((p) => [p.registration, p]))
    expect(byReg['D-V101']!.schemaVersion).toBe(CURRENT_PROFILE_SCHEMA_VERSION)
    expect(byReg['D-LEG0']!.schemaVersion).toBe(CURRENT_PROFILE_SCHEMA_VERSION)

    // The legacy doc must have been forward-stamped by the migration walker
    // even though the bytes on disk still carry no version field.
    expect(diagnostics).toHaveLength(0)
  })

  it('handles a fleet with a corrupt doc, a future-version doc, and a healthy doc together', async () => {
    const okId = '00000000-0000-4000-a000-0000000000d0'
    const corruptId = '00000000-0000-4000-a000-0000000000d1'
    const futureId = '00000000-0000-4000-a000-0000000000d2'

    await create(buildProfile({ id: okId, registration: 'D-OK99' }))

    await seedRaw({
      id: corruptId,
      schemaVersion: 1,
      registration: 'D-CR99',
      // missing required structure → Zod fails
    })

    await seedRaw({
      ...buildProfile({ id: futureId, registration: 'D-FU99' }),
      schemaVersion: 7,
    })

    const { profiles, diagnostics } = await findAllWithDiagnostics()
    expect(profiles).toHaveLength(1)
    expect(profiles[0]!.registration).toBe('D-OK99')

    expect(diagnostics).toHaveLength(2)
    const reasons = diagnostics.map((d) => d.reason).sort()
    expect(reasons).toEqual(['corrupt', 'unsupported-future-version'])
  })

  it('diagnostics are per-call — interleaved findAll / findById do not cross-contaminate', async () => {
    // Before the per-call refactor, a single module
    // buffer could mix diagnostics from two concurrent loads. With the tuple
    // API each call's diagnostics are returned in its own promise resolution.
    const futureId = '00000000-0000-4000-a000-0000000000e0'
    const corruptId = '00000000-0000-4000-a000-0000000000e1'

    await seedRaw({
      ...buildProfile({ id: futureId, registration: 'D-FU99' }),
      schemaVersion: 50,
    })
    await seedRaw({
      id: corruptId,
      schemaVersion: 1,
      registration: 'D-CR99',
    })

    const [allResult, byIdResult] = await Promise.all([
      findAllWithDiagnostics(),
      findByIdWithDiagnostics(futureId),
    ])

    // findAll sees both dropped docs; findById sees only the future one.
    expect(allResult.diagnostics).toHaveLength(2)
    expect(byIdResult.diagnostics).toHaveLength(1)
    expect(byIdResult.diagnostics[0]!.reason).toBe('unsupported-future-version')
    expect(byIdResult.profile).toBeUndefined()
  })

  it('back-compat findAll / findById silently discard diagnostics for callers that opt out', async () => {
    await seedRaw({
      ...buildProfile({ id: '00000000-0000-4000-a000-0000000000ea', registration: 'D-DR01' }),
      schemaVersion: 50,
    })

    const all = await findAll()
    expect(all).toHaveLength(0)
    const one = await findById('00000000-0000-4000-a000-0000000000ea')
    expect(one).toBeUndefined()
  })
})

// ─── Envelope round-trip with migration ──────────────────────────────────────

describe('fleetRepository — exchange envelope import back-compat', () => {
  it('a profile imported from a legacy bare-profile JSON persists with schemaVersion=1', async () => {
    // This is the migration story across the export/import surface: a bare-
    // profile JSON file produced by an older build is still imported, and
    // round-trips through the repository as a current-schema document.
    const { importProfileFromJson } = await import('../services/profile.import')
    const legacyJson = JSON.stringify({
      ...buildProfile({ registration: 'D-LEG1' }),
      // Older exports may not have stamped schemaVersion at all.
      schemaVersion: undefined,
    })

    const imported = importProfileFromJson(legacyJson)
    expect(imported.schemaVersion).toBe(CURRENT_PROFILE_SCHEMA_VERSION)
    await create(imported)

    const found = await findById(imported.id)
    expect(found).toBeDefined()
    expect(found!.registration).toBe('D-LEG1')
    expect(found!.schemaVersion).toBe(CURRENT_PROFILE_SCHEMA_VERSION)
  })
})


describe('persisted legacy lookup fuel correction', () => {
  it('loads, saves unrelated data, then persists an explicit unit without rewriting source values', async () => {
    const tank = {
      name: 'Synthetic lookup tank', arm: null,
      armLookup: [{ massOrVolume: 0, moment: 0 }, { massOrVolume: 50, moment: 150 }],
      operationalLimit: null, defaultQuantity: 30, unit: '', allowableCategories: null,
      fuelTank: { unusableFuel: 10, permissibleFuelTypes: ['AvGas 100LL' as const], burnSequences: [] },
    }
    const original = buildProfile({ loadPoints: [tank] })
    await seedRaw(original)
    const loaded = await findByIdWithDiagnostics(original.id)
    expect(loaded.diagnostics).toEqual([])
    expect(loaded.profile?.loadPoints).toEqual([tank])
    if (!loaded.profile) throw new Error('Legacy profile was dropped')
    await update({ ...loaded.profile, referenceDatumDescription: 'Unrelated synthetic edit' })
    const unchanged = await findById(original.id)
    expect(unchanged?.loadPoints).toEqual([tank])
    if (!unchanged) throw new Error('Saved profile was dropped')
    await update({ ...unchanged, loadPoints: [{ ...tank, unit: 'kg' }] })
    const corrected = await findByIdWithDiagnostics(original.id)
    expect(corrected.diagnostics).toEqual([])
    expect(corrected.profile?.loadPoints).toEqual([{ ...tank, unit: 'kg' }])
    expect(original.loadPoints).toEqual([tank])
  })
})


describe('nullable owner persistence and exchange', () => {
  it.each([0, 1, 2, 3, 4, 5])('reads version %s without writeback and round-trips owners through exchange', async (schemaVersion) => {
    const { importProfileFromJson, exportProfileToJson } = await import('../services/profile.import')
    for (const ownerId of [undefined, null, '  legacy-owner  ']) {
      const raw = { ...buildProfile(), schemaVersion, ownerId }
      await seedRaw(raw)
      const loaded = await findByIdWithDiagnostics(raw.id)
      expect(loaded.diagnostics).toEqual([])
      expect(loaded.profile?.ownerId).toBe(ownerId ?? null)
      expect(loaded.profile?.schemaVersion).toBe(CURRENT_PROFILE_SCHEMA_VERSION)
      const stored = await new Promise<unknown>((resolve, reject) => {
        const request = indexedDB.open('aerodash-fleet', 2)
        request.onsuccess = () => {
          const db = request.result
          const get = db.transaction('aircraft_profiles').objectStore('aircraft_profiles').get(raw.id)
          get.onsuccess = () => { resolve(get.result); db.close() }
          get.onerror = () => reject(get.error)
        }
        request.onerror = () => reject(request.error)
      })
      expect(stored).toEqual(raw)
      if (!loaded.profile) throw new Error('Profile missing')
      const exported = exportProfileToJson(loaded.profile)
      expect(JSON.parse(exported).profile.ownerId).toBe(ownerId ?? null)
      const imported = importProfileFromJson(exported)
      expect(imported).toEqual({ ...loaded.profile, id: imported.id, status: 'draft', verification: undefined })
      await create(imported)
      const reloaded = await findById(imported.id)
      expect(reloaded).toEqual(imported)
      expect(reloaded?.ownerId).toBe(ownerId ?? null)
    }
  })

  it('writes null owners into a newly created database with the legacy index retained', async () => {
    const profile = buildProfile({ schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION, ownerId: null })
    await create(profile)
    expect(await findById(profile.id)).toEqual(profile)
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aerodash-fleet', 2)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const store = db.transaction('aircraft_profiles').objectStore('aircraft_profiles')
    expect(Array.from(store.indexNames)).toEqual(['ownerId', 'registration'])
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const request = store.index('ownerId').getAllKeys()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    expect(keys).toEqual([])
    db.close()
  })
})

describe('fleetRepository — unsupported sourceUnit', () => {
  const id = '00000000-0000-4000-a000-0000000000a1'

  it('loads a stored profile unchanged, without a drop diagnostic', async () => {
    await seedRaw(buildProfile({ id, sourceUnit: 'lbs-inch' }))
    const { profiles, diagnostics } = await findAllWithDiagnostics()
    expect(diagnostics).toHaveLength(0)
    expect(profiles.map((p) => p.sourceUnit)).toEqual(['lbs-inch'])
  })

  it('keeps a restored backup record and refuses to write a new or edited one with that unit', async () => {
    const bad = buildProfile({ id, sourceUnit: 'lbs-inch', status: 'draft' })
    await restoreBatch([bad])
    expect((await findById(id))?.sourceUnit).toBe('lbs-inch')
    await expect(update({ ...bad, model: 'edited' })).rejects.toThrow('UNSUPPORTED_SOURCE_UNIT')
    await expect(create(buildProfile({ id: '00000000-0000-4000-a000-0000000000a2', registration: 'D-NEWX', sourceUnit: 'lbs' }))).rejects.toThrow('UNSUPPORTED_SOURCE_UNIT')
    await update({ ...bad, sourceUnit: 'lb-in' })
    expect((await findById(id))?.sourceUnit).toBe('lb-in')
  })
})
