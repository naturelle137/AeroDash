import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { requestPersistenceOnce, useStorageState } from './useStorageState'

function storage(persisted: boolean, grant: boolean | Error) {
  const api = {
    persisted: vi.fn<() => Promise<boolean>>(() => Promise.resolve(persisted)),
    persist: vi.fn<() => Promise<boolean>>(() => (grant instanceof Error ? Promise.reject(grant) : Promise.resolve(grant))),
  }
  Object.defineProperty(navigator, 'storage', { value: api, configurable: true })
  return api
}

beforeEach(() => localStorage.clear())
afterEach(() => { delete (navigator as { storage?: unknown }).storage })

describe('persistent storage', () => {
  it('is requested once, also after a refusal', async () => {
    const api = storage(false, false)
    await requestPersistenceOnce()
    await requestPersistenceOnce()
    expect(api.persist).toHaveBeenCalledTimes(1)
    expect(useStorageState().kept.value).toBe(false)
  })

  it('is not requested when the browser already keeps the data', async () => {
    const api = storage(true, true)
    await requestPersistenceOnce()
    expect(api.persist).not.toHaveBeenCalled()
    expect(useStorageState().kept.value).toBe(true)
  })

  it('shows a later grant without asking again', async () => {
    storage(false, false)
    await requestPersistenceOnce()
    const api = storage(true, false)
    await useStorageState().refresh()
    expect(useStorageState().kept.value).toBe(true)
    expect(api.persist).not.toHaveBeenCalled()
  })

  it('survives a failing request', async () => {
    storage(false, new Error('blocked'))
    await expect(requestPersistenceOnce()).resolves.toBeUndefined()
    expect(useStorageState().kept.value).toBe(false)
  })

  it('stays unknown without the storage interface', async () => {
    await requestPersistenceOnce()
    await useStorageState().refresh()
    expect(useStorageState().kept.value).toBeNull()
    expect(localStorage.length).toBe(0)
  })
})
