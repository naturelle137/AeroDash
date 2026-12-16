import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import type { SyncScope } from '@/core/adapters/sync-conflict'
import type { PushChange, PushResult, SyncTransport } from './sync-engine'

export const WS = '00000000-0000-4000-8000-0000000000b1'

/** Server double with the same rules as the API: optimistic versions, tombstones, organization wins. */
export class FakeServer implements SyncTransport {
  seq = 0
  rows = new Map<string, { version: number; deleted: boolean; profile: unknown; seq: number }>()
  pushes: PushChange[] = []
  constructor(private scope: SyncScope) {}
  async pull(since: number) {
    const records = [...this.rows.entries()]
      .filter(([, r]) => r.seq > since)
      .sort((x, y) => x[1].seq - y[1].seq)
      .map(([id, r]) => ({ id, version: r.version, deleted: r.deleted, profile: r.deleted ? null : r.profile }))
    const last = [...this.rows.values()].filter((r) => r.seq > since).sort((x, y) => x.seq - y.seq).at(-1)
    return { cursor: last?.seq ?? since, hasMore: false, records }
  }
  async push(changes: PushChange[]): Promise<PushResult[]> {
    this.pushes.push(...changes)
    return changes.map((c): PushResult => {
      const cur = this.rows.get(c.id)
      const expected = cur ? cur.version : 0
      if (c.baseVersion !== expected) {
        if (!cur) return { id: c.id, status: 'rejected', reason: 'unknown_record' }
        return { id: c.id, status: 'conflict', rule: this.scope === 'organization' ? 'organization-wins' : 'version-mismatch', version: cur.version, deleted: cur.deleted, profile: cur.deleted ? null : cur.profile }
      }
      const version = expected + 1
      this.rows.set(c.id, { version, deleted: c.deleted === true, profile: c.deleted ? {} : { ...c.profile, ownerId: WS }, seq: ++this.seq })
      return { id: c.id, status: 'applied', version }
    })
  }
  setRemote(profile: AircraftProfile | unknown, deleted = false) {
    const id = (profile as AircraftProfile).id
    const cur = this.rows.get(id)
    this.rows.set(id, { version: (cur?.version ?? 0) + 1, deleted, profile: deleted ? {} : { ...(profile as object), ownerId: WS }, seq: ++this.seq })
  }
}

