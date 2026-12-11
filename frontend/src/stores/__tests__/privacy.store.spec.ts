import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { wipeAllLocalData } from '@/modules/aircraft/services/data-rights.service'
import { PRIVACY_PURPOSES, PRIVACY_STORAGE_KEY, usePrivacyStore } from '@/stores/privacy.store'

describe('privacy store (REQ-SYS-062, REQ-SYS-063)', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => vi.restoreAllMocks())

  it('has every purpose off until the user opts in, and stores nothing by itself', () => {
    const store = usePrivacyStore()
    for (const purpose of PRIVACY_PURPOSES) expect(store.allows(purpose)).toBe(false)
    expect(localStorage.getItem(PRIVACY_STORAGE_KEY)).toBeNull()
  })

  it('keeps each purpose separate across a restart and a withdrawal', () => {
    expect(usePrivacyStore().setOptIn('cloudSync', true)).toBe(true)
    setActivePinia(createPinia())
    const store = usePrivacyStore()
    expect(store.optIn.cloudSync).toBe(true)
    expect(store.allows('analytics')).toBe(false)
    expect(store.setOptIn('cloudSync', false)).toBe(true)
    expect(store.allows('cloudSync')).toBe(false)
    expect(store.optIn.cloudSync).toBe(false)
  })

  it.each([
    'not json',
    'null',
    '{"cloudSync":true,"analytics":true}',
    '{"schemaVersion":2,"cloudSync":true,"analytics":true}',
    '{"schemaVersion":1,"cloudSync":"true","analytics":true}',
    '{"schemaVersion":1,"cloudSync":true,"analytics":true,"extra":1}',
  ])('treats the invalid record %s as nothing opted in', (raw) => {
    localStorage.setItem(PRIVACY_STORAGE_KEY, raw)
    const store = usePrivacyStore()
    for (const purpose of PRIVACY_PURPOSES) expect(store.allows(purpose)).toBe(false)
  })

  it('does not grant an opt-in that could not be saved', () => {
    const store = usePrivacyStore()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    expect(store.setOptIn('analytics', true)).toBe(false)
    expect(store.allows('analytics')).toBe(false)
  })

  it('turns everything off when a withdrawal cannot be written', () => {
    const store = usePrivacyStore()
    store.setOptIn('analytics', true)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    expect(store.setOptIn('analytics', false)).toBe(true)
    expect(store.allows('analytics')).toBe(false)
  })

  it('reports a withdrawal that storage refuses entirely', () => {
    const store = usePrivacyStore()
    store.setOptIn('analytics', true)
    for (const method of ['setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error('denied')
      })
    }
    expect(store.setOptIn('analytics', false)).toBe(false)
    expect(store.optIn.analytics).toBe(true)
  })

  it('follows a change made in another tab', () => {
    const store = usePrivacyStore()
    store.setOptIn('cloudSync', true)
    localStorage.removeItem(PRIVACY_STORAGE_KEY)
    expect(store.allows('cloudSync')).toBe(false)
    window.dispatchEvent(new StorageEvent('storage'))
    expect(store.optIn.cloudSync).toBe(false)
  })

  it('is erased by Delete-All-Data', async () => {
    const store = usePrivacyStore()
    store.setOptIn('cloudSync', true)
    await wipeAllLocalData()
    expect(localStorage.getItem(PRIVACY_STORAGE_KEY)).toBeNull()
    expect(store.allows('cloudSync')).toBe(false)
  })
})
