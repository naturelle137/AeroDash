import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'
import { _resetIntegrityKeyForTest, clearIntegrityKey, inspect, seal } from './at-rest-integrity'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  _resetIntegrityKeyForTest()
})

describe('at-rest integrity seal', () => {
  it('verifies an unchanged record and ignores key order', async () => {
    const sealed = await seal({ a: 1, b: { c: [1, 2], d: 'x' } })
    expect(await inspect(sealed)).toEqual({ state: 'ok', body: { a: 1, b: { c: [1, 2], d: 'x' } } })
    expect((await inspect({ b: { d: 'x', c: [1, 2] }, a: 1, integrity: sealed.integrity })).state).toBe('ok')
  })

  it('fails closed on any edit, a removed value, a wrong or malformed seal', async () => {
    const sealed = await seal({ mtom: 1200, status: 'verified' })
    expect((await inspect({ ...sealed, mtom: 1300 })).state).toBe('tampered')
    expect((await inspect({ ...sealed, extra: true })).state).toBe('tampered')
    expect((await inspect({ ...sealed, integrity: 'ab'.repeat(32) })).state).toBe('tampered')
    expect((await inspect({ ...sealed, integrity: 42 })).state).toBe('tampered')
  })

  it('reads a record without a seal as written by an earlier build', async () => {
    expect((await inspect({ mtom: 1200 })).state).toBe('unsealed')
    expect((await inspect(null)).state).toBe('unsealed')
  })

  it('treats a record sealed with a lost key as tampered', async () => {
    const sealed = await seal({ mtom: 1200 })
    await clearIntegrityKey()
    expect((await inspect(sealed)).state).toBe('tampered')
  })

  it('persists the key across reloads', async () => {
    const sealed = await seal({ mtom: 1200 })
    _resetIntegrityKeyForTest()
    expect((await inspect(sealed)).state).toBe('ok')
  })
})
