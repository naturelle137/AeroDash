import { describe, expect, it } from 'vitest'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import type { SyncScope } from '@/core/adapters/sync-conflict'
import { syntheticProfile } from './workspace.fixtures'
import { FakeServer } from './sync-server.fixtures'
import {
  emptySyncState,
  runSync,
  syncView,
  type LocalFleet,
  type SyncOutcome,
  type SyncPrefs,
  type SyncTransport,
  type WorkspaceSyncState,
} from './sync-engine'

const A = '00000000-0000-4000-a000-0000000000a1'
const B = '00000000-0000-4000-a000-0000000000a2'
const NO_PREFS: SyncPrefs = { includePassengers: false, includeCosts: false, heldLocalIds: [] }

class Device implements LocalFleet {
  profiles = new Map<string, AircraftProfile>()
  state: WorkspaceSyncState = emptySyncState()
  constructor(private server: FakeServer, private scope: SyncScope = 'personal', public prefs: SyncPrefs = NO_PREFS) {}
  list = () => [...this.profiles.values()]
  async put(p: AircraftProfile) {
    this.profiles.set(p.id, p)
  }
  async remove(id: string) {
    this.profiles.delete(id)
  }
  edit(id: string, changes: Partial<AircraftProfile>) {
    this.profiles.set(id, { ...this.profiles.get(id)!, ...changes })
  }
  async sync(over: { allowDeletes?: boolean; readOnly?: boolean; transport?: SyncTransport } = {}): Promise<SyncOutcome> {
    const out = await runSync({ scope: this.scope, prefs: this.prefs, state: this.state, local: this, transport: over.transport ?? this.server, allowDeletes: over.allowDeletes ?? true, ...(over.readOnly ? { readOnly: true } : {}) })
    this.state = out.state
    return out
  }
}

const seeded = (scope: SyncScope = 'personal') => {
  const server = new FakeServer(scope)
  return { server, a: new Device(server, scope), b: new Device(server, scope) }
}

describe('first sync', () => {
  it('applies the server records to an empty device and remembers their versions', async () => {
    const { server, a } = seeded()
    server.setRemote(syntheticProfile('D-EAAA', A))
    const out = await a.sync()
    expect(a.profiles.get(A)?.registration).toBe('D-EAAA')
    expect(out.state.records[A]?.version).toBe(1)
    expect(out.events).toEqual([])
    expect(out.uploaded).toBe(0)
  })

  it('uploads a locally created record once and does not upload it again unchanged', async () => {
    const { server, a } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    expect((await a.sync()).uploaded).toBe(1)
    expect(server.rows.get(A)?.version).toBe(1)
    expect((await a.sync()).uploaded).toBe(0)
    expect(server.pushes).toHaveLength(1)
  })
})

describe('upload of existing local records', () => {
  it('keeps held records on the device until they are released', async () => {
    const { server, a } = seeded()
    a.prefs = { ...NO_PREFS, heldLocalIds: [A] }
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    a.profiles.set(B, syntheticProfile('D-EBBB', B))
    await a.sync()
    expect([...server.rows.keys()]).toEqual([B])
    a.prefs = NO_PREFS
    await a.sync()
    expect([...server.rows.keys()].sort()).toEqual([A, B])
  })

  it('does not delete a held record from the server when it is absent locally', async () => {
    const { server, a } = seeded()
    server.setRemote(syntheticProfile('D-EAAA', A))
    await a.sync()
    a.prefs = { ...NO_PREFS, heldLocalIds: [A] }
    a.profiles.delete(A)
    await a.sync()
    expect(server.rows.get(A)?.deleted).toBe(false)
  })
})

describe('privacy', () => {
  const withExtras = (id: string) => ({
    ...syntheticProfile('D-EAAA', id),
    costPerHour: 150,
    fuelCostIncluded: true,
    passengerProfiles: [{ name: 'Syn Passenger', standardWeight: 70, unit: 'kg' as const }],
  })

  it('leaves passenger names and costs out of the upload by default', async () => {
    const { server, a } = seeded()
    a.profiles.set(A, withExtras(A))
    await a.sync()
    const sent = server.pushes[0]!.profile!
    expect(sent['passengerProfiles']).toEqual([])
    expect(sent).not.toHaveProperty('costPerHour')
    expect(sent).not.toHaveProperty('fuelCostIncluded')
    expect(JSON.stringify(server.pushes)).not.toContain('Syn Passenger')
  })

  it('keeps the local passenger names and costs when a newer server version arrives', async () => {
    const { server, a } = seeded()
    a.profiles.set(A, withExtras(A))
    await a.sync()
    server.setRemote({ ...server.rows.get(A)!.profile as object, model: 'Rev B' })
    await a.sync()
    const local = a.profiles.get(A)!
    expect(local.model).toBe('Rev B')
    expect(local.costPerHour).toBe(150)
    expect(local.passengerProfiles).toHaveLength(1)
  })

  it('sends them once the pilot opts in', async () => {
    const { server, a } = seeded()
    a.prefs = { ...NO_PREFS, includePassengers: true, includeCosts: true }
    a.profiles.set(A, withExtras(A))
    await a.sync()
    expect(server.pushes[0]!.profile!['costPerHour']).toBe(150)
    expect(JSON.stringify(server.pushes)).toContain('Syn Passenger')
  })

  it('never sends them from an organization workspace, even when opted in', () => {
    const view = syncView(withExtras(A), 'organization', { ...NO_PREFS, includePassengers: true, includeCosts: true })
    expect(view['passengerProfiles']).toEqual([])
    expect(view).not.toHaveProperty('costPerHour')
  })

  it('retracts previously uploaded values when the pilot opts out again', async () => {
    const { server, a } = seeded()
    a.prefs = { ...NO_PREFS, includeCosts: true }
    a.profiles.set(A, withExtras(A))
    await a.sync()
    a.prefs = NO_PREFS
    await a.sync()
    expect(server.rows.get(A)!.version).toBe(2)
    expect(server.rows.get(A)!.profile).not.toHaveProperty('costPerHour')
    expect(a.profiles.get(A)!.costPerHour).toBe(150)
  })
})

describe('offline edits', () => {
  it('merges edits of different fields made on two devices without loss', async () => {
    const { server, a, b } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    await a.sync()
    await b.sync()
    a.edit(A, { model: 'Edited on A' })
    b.edit(A, { manufacturer: 'Edited on B' })
    await a.sync()
    const out = await b.sync()
    await a.sync()
    for (const d of [a, b]) {
      expect(d.profiles.get(A)).toMatchObject({ model: 'Edited on A', manufacturer: 'Edited on B' })
    }
    expect(server.rows.get(A)!.profile).toMatchObject({ model: 'Edited on A', manufacturer: 'Edited on B' })
    expect(out.events).toEqual([])
  })

  it('reports a collision on the same field, converges on the server value and says which field', async () => {
    const { server, a, b } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    await a.sync()
    await b.sync()
    a.edit(A, { model: 'From A' })
    b.edit(A, { model: 'From B' })
    await a.sync()
    const out = await b.sync()
    expect(out.events).toEqual([{ kind: 'conflict', id: A, label: 'D-EAAA', rule: 'field-merge', fields: ['model'] }])
    expect(b.profiles.get(A)!.model).toBe('From A')
    expect(server.rows.get(A)!.profile).toMatchObject({ model: 'From A' })
  })

  it('queues several offline edits and uploads only the final state', async () => {
    const { server, a } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    await a.sync()
    a.edit(A, { model: 'Edit 1' })
    a.edit(A, { model: 'Edit 2' })
    await a.sync()
    expect(server.rows.get(A)!.version).toBe(2)
    expect(server.rows.get(A)!.profile).toMatchObject({ model: 'Edit 2' })
  })

  it('creates records offline on two devices without overwriting each other', async () => {
    const { server, a, b } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    b.profiles.set(B, syntheticProfile('D-EBBB', B))
    await a.sync()
    await b.sync()
    await a.sync()
    expect([...server.rows.keys()].sort()).toEqual([A, B])
    expect([...a.profiles.keys()].sort()).toEqual([A, B])
    expect([...b.profiles.keys()].sort()).toEqual([A, B])
  })
})

describe('deletion propagation', () => {
  it('removes a record on other devices when it was deleted', async () => {
    const { a, b } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    await a.sync()
    await b.sync()
    a.profiles.delete(A)
    await a.sync()
    await b.sync()
    expect(b.profiles.has(A)).toBe(false)
  })

  it('does not infer deletions while some stored records could not be read', async () => {
    const { server, a } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    await a.sync()
    a.profiles.delete(A)
    await a.sync({ allowDeletes: false })
    expect(server.rows.get(A)!.deleted).toBe(false)
  })

  it('keeps a local edit when another device deleted the record', async () => {
    const { server, a, b } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    await a.sync()
    await b.sync()
    a.profiles.delete(A)
    await a.sync()
    b.edit(A, { model: 'Still needed' })
    const out = await b.sync()
    expect(out.events.map((e) => e.kind === 'conflict' && e.rule)).toEqual(['delete-vs-edit-keeps-edit'])
    expect(b.profiles.get(A)!.model).toBe('Still needed')
    expect(server.rows.get(A)).toMatchObject({ deleted: false, version: 3 })
  })
})

describe('organization wins', () => {
  it('replaces a diverging local copy with the organization record and reports it', async () => {
    const { server, a } = seeded('organization')
    server.setRemote(syntheticProfile('D-EORG', A))
    await a.sync()
    a.edit(A, { model: 'Local tamper' })
    server.setRemote({ ...syntheticProfile('D-EORG', A), model: 'Org revision' })
    const out = await a.sync()
    expect(a.profiles.get(A)!.model).toBe('Org revision')
    expect(out.events).toEqual([{ kind: 'conflict', id: A, label: 'D-EORG', rule: 'organization-wins', fields: [] }])
  })

  it('overrules a stale local edit before anything is uploaded', async () => {
    const { server, a } = seeded('organization')
    server.setRemote(syntheticProfile('D-EORG', A))
    await a.sync()
    a.edit(A, { model: 'Offline edit' })
    server.setRemote({ ...syntheticProfile('D-EORG', A), model: 'Org revision' })
    await a.sync()
    expect(a.profiles.get(A)!.model).toBe('Org revision')
    expect(server.rows.get(A)!.profile).toMatchObject({ model: 'Org revision' })
    expect(server.pushes).toHaveLength(0)
  })

  it('applies a remote deletion over a local edit', async () => {
    const { server, a } = seeded('organization')
    server.setRemote(syntheticProfile('D-EORG', A))
    await a.sync()
    a.edit(A, { model: 'Local' })
    server.setRemote(syntheticProfile('D-EORG', A), true)
    await a.sync()
    expect(a.profiles.has(A)).toBe(false)
  })

  it('uploads nothing from a read-only copy', async () => {
    const { server, a } = seeded('organization')
    server.setRemote(syntheticProfile('D-EORG', A))
    await a.sync({ readOnly: true })
    a.edit(A, { model: 'Local' })
    await a.sync({ readOnly: true })
    expect(server.pushes).toEqual([])
  })
})

describe('conflict reported by the server during upload', () => {
  const blindPull = (server: FakeServer): SyncTransport => ({ pull: async (since) => ({ cursor: since, hasMore: false, records: [] }), push: (c) => server.push(c) })

  it('organization: keeps the server record and drops the local edit', async () => {
    const { server, a } = seeded('organization')
    server.setRemote(syntheticProfile('D-EORG', A))
    await a.sync()
    a.edit(A, { model: 'Local' })
    server.setRemote({ ...syntheticProfile('D-EORG', A), model: 'Org revision' })
    const out = await a.sync({ transport: blindPull(server) })
    expect(a.profiles.get(A)!.model).toBe('Org revision')
    expect(out.events).toMatchObject([{ kind: 'conflict', rule: 'organization-wins' }])
    expect(server.rows.get(A)!.version).toBe(2)
  })

  it('personal: merges with the stored base and uploads the merge on the new version', async () => {
    const { server, a } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    await a.sync()
    a.edit(A, { model: 'Local model' })
    server.setRemote({ ...(server.rows.get(A)!.profile as object), manufacturer: 'Remote maker' })
    await a.sync({ transport: blindPull(server) })
    expect(server.rows.get(A)).toMatchObject({ version: 3, profile: { model: 'Local model', manufacturer: 'Remote maker' } })
    expect(a.profiles.get(A)).toMatchObject({ model: 'Local model', manufacturer: 'Remote maker' })
  })
})

describe('revalidation', () => {
  it('leaves the local profile unchanged and reports a corrupted incoming record', async () => {
    const { server, a } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    await a.sync()
    const before = a.profiles.get(A)
    server.setRemote({ ...(server.rows.get(A)!.profile as object), loadPoints: 'corrupt' })
    const out = await a.sync()
    expect(a.profiles.get(A)).toBe(before)
    expect(out.events).toEqual([{ kind: 'rejected', id: A, label: 'D-EAAA', side: 'remote', reason: 'invalid_profile' }])
    expect(out.state.records[A]!.version).toBe(1)
  })

  it('does not create a record from a corrupted incoming record', async () => {
    const { server, a } = seeded()
    server.setRemote({ id: A, registration: 'D-EBAD' })
    const out = await a.sync()
    expect(a.profiles.size).toBe(0)
    expect(out.events[0]).toMatchObject({ kind: 'rejected', side: 'remote' })
  })

  it('reports a server refusal once and does not offer the same edit again', async () => {
    const { server, a } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    await a.sync()
    a.edit(A, { model: 'Refused' })
    let calls = 0
    const refusing: SyncTransport = {
      pull: (since) => server.pull(since),
      push: async (changes) => {
        calls++
        return changes.map((c) => ({ id: c.id, status: 'rejected' as const, reason: 'invalid_profile' }))
      },
    }
    const out = await a.sync({ transport: refusing })
    expect(out.events).toEqual([{ kind: 'rejected', id: A, label: 'D-EAAA', side: 'server', reason: 'invalid_profile' }])
    expect(a.profiles.get(A)!.model).toBe('Refused')
    await a.sync({ transport: refusing })
    expect(calls).toBe(1)
    a.edit(A, { model: 'Fixed' })
    expect((await a.sync()).uploaded).toBe(1)
  })

  it('recreates a record the server no longer knows', async () => {
    const { server, a } = seeded()
    a.profiles.set(A, syntheticProfile('D-EAAA', A))
    await a.sync()
    server.rows.clear()
    server.seq = 0
    a.edit(A, { model: 'Again' })
    const out = await a.sync()
    expect(out.uploaded).toBe(1)
    expect(server.rows.get(A)!.profile).toMatchObject({ model: 'Again' })
  })
})
