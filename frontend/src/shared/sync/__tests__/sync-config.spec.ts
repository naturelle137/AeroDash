import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSyncApiUrl } from '../sync-config'

const sources = import.meta.glob<string>(['/src/**/*.ts', '/src/**/*.vue', '!/src/**/*.spec.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

describe('sync switch', () => {
  afterEach(() => vi.restoreAllMocks())

  it('is off when VITE_SYNC_API_URL is unset, empty or not an http(s) URL', () => {
    expect(getSyncApiUrl({})).toBeNull()
    expect(getSyncApiUrl({ VITE_SYNC_API_URL: '   ' })).toBeNull()
    expect(getSyncApiUrl({ VITE_SYNC_API_URL: 'not a url' })).toBeNull()
    expect(getSyncApiUrl({ VITE_SYNC_API_URL: 'javascript:alert(1)' })).toBeNull()
  })

  it('normalises a configured URL to its origin', () => {
    expect(getSyncApiUrl({ VITE_SYNC_API_URL: 'https://sync.example.test/api/' })).toBe(
      'https://sync.example.test',
    )
  })

  it('makes no network call when unset', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open')
    expect(getSyncApiUrl({})).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(xhr).not.toHaveBeenCalled()
  })

  it('is the only source file that reads VITE_SYNC_API_URL', () => {
    const readers = Object.entries(sources)
      .filter(([, text]) => text.includes('VITE_SYNC_API_URL'))
      .map(([path]) => path)
    expect(readers).toEqual(['/src/shared/sync/sync-config.ts'])
  })
})
