import { describe, expect, it } from 'vitest'
import { jsonEqual, resolveConflict, type SyncScope } from './sync-conflict'

const base = { registration: 'D-EAAA', model: '107B', mtom: 750, loadPoints: [{ name: 'Pilot', arm: 0.85 }] }
const input = (scope: SyncScope, local: unknown, remote: unknown, b: unknown = base) =>
  ({ scope, base: b, local, remote }) as Parameters<typeof resolveConflict>[0]

describe('jsonEqual', () => {
  it('ignores key order and compares arrays by position', () => {
    expect(jsonEqual({ a: 1, b: [1, 2] }, { b: [1, 2], a: 1 })).toBe(true)
    expect(jsonEqual({ b: [1, 2] }, { b: [2, 1] })).toBe(false)
    expect(jsonEqual(null, {})).toBe(false)
    expect(jsonEqual([], {})).toBe(false)
  })
})

describe('resolveConflict', () => {
  it('reports identical records without a conflict', () => {
    expect(resolveConflict(input('personal', base, { ...base }))).toEqual({
      rule: 'identical', result: base, conflict: false, conflictingFields: [],
    })
  })

  it('organization: the remote record wins whatever the local edit', () => {
    const local = { ...base, mtom: 900 }
    const remote = { ...base, model: '107C' }
    expect(resolveConflict(input('organization', local, remote))).toEqual({
      rule: 'organization-wins', result: remote, conflict: true, conflictingFields: [],
    })
  })

  it('organization: a remote deletion wins over a local edit, and a local deletion over nothing', () => {
    expect(resolveConflict(input('organization', { ...base, mtom: 1 }, null)).result).toBeNull()
    expect(resolveConflict(input('organization', null, { ...base, mtom: 1 })).result).toEqual({ ...base, mtom: 1 })
  })

  it('organization: the outcome never depends on which side is newer', () => {
    const a = { ...base, mtom: 1 }
    const b = { ...base, mtom: 2 }
    expect(resolveConflict(input('organization', a, b)).result).toEqual(b)
    expect(resolveConflict(input('organization', b, a)).result).toEqual(a)
  })

  it('personal: edits to different fields merge without loss', () => {
    const r = resolveConflict(input('personal', { ...base, mtom: 800 }, { ...base, model: '107C' }))
    expect(r).toEqual({ rule: 'field-merge', result: { ...base, mtom: 800, model: '107C' }, conflict: false, conflictingFields: [] })
  })

  it('personal: the same field changed on both sides keeps the remote value and names the field', () => {
    const r = resolveConflict(input('personal', { ...base, mtom: 800 }, { ...base, mtom: 780, model: 'X' }))
    expect(r.result).toEqual({ ...base, mtom: 780, model: 'X' })
    expect(r.conflict).toBe(true)
    expect(r.conflictingFields).toEqual(['mtom'])
  })

  it('personal: both sides making the same change is no conflict', () => {
    const r = resolveConflict(input('personal', { ...base, mtom: 800 }, { ...base, mtom: 800, model: 'X' }))
    expect(r.conflict).toBe(false)
    expect(r.result).toEqual({ ...base, mtom: 800, model: 'X' })
  })

  it('personal: a field removed on one side and untouched on the other is removed', () => {
    const { mtom: _drop, ...without } = base
    const r = resolveConflict(input('personal', without, { ...base, model: 'X' }))
    expect(r.result).toEqual({ registration: 'D-EAAA', model: 'X', loadPoints: base.loadPoints })
  })

  it('personal: an edit survives a deletion on the other side', () => {
    const edited = { ...base, mtom: 800 }
    expect(resolveConflict(input('personal', edited, null))).toMatchObject({ rule: 'delete-vs-edit-keeps-edit', result: edited, conflict: true })
    expect(resolveConflict(input('personal', null, edited))).toMatchObject({ rule: 'delete-vs-edit-keeps-edit', result: edited, conflict: true })
  })

  it('personal: a deletion of an unchanged record is applied without a conflict', () => {
    expect(resolveConflict(input('personal', null, { ...base }))).toEqual({ rule: 'identical', result: null, conflict: false, conflictingFields: [] })
    expect(resolveConflict(input('personal', { ...base }, null)).result).toBeNull()
  })

  it('personal: a record created independently on both sides merges against an empty base', () => {
    const r = resolveConflict(input('personal', { a: 1, b: 2 }, { a: 1, b: 3 }, null))
    expect(r.result).toEqual({ a: 1, b: 3 })
    expect(r.conflictingFields).toEqual(['b'])
  })

  it('is deterministic for the same arguments', () => {
    const args = input('personal', { ...base, mtom: 800 }, { ...base, mtom: 780 })
    expect(resolveConflict(args)).toEqual(resolveConflict(structuredClone(args)))
  })
})
