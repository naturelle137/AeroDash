import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handOverFile } from '../hand-over-file'

const downloads: string[] = []
function device(coarse: boolean, share?: () => Promise<void>) {
  vi.stubGlobal('matchMedia', () => ({ matches: coarse }))
  const api = vi.fn<(data: ShareData) => Promise<void>>(share)
  if (share) Object.defineProperties(navigator, { share: { value: api, configurable: true }, canShare: { value: () => true, configurable: true } })
  return api
}

beforeEach(() => {
  downloads.length = 0
  URL.createObjectURL = vi.fn<() => string>(() => 'blob:x')
  URL.revokeObjectURL = vi.fn<() => void>()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { downloads.push(this.download) })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete (navigator as { share?: unknown }).share
  delete (navigator as { canShare?: unknown }).canShare
})

describe('handing over the data file', () => {
  it('shares a text file on a phone and downloads nothing', async () => {
    const share = device(true, () => Promise.resolve())
    expect(await handOverFile('a.json', '{"x":1}')).toBe(true)
    const [{ files }] = share.mock.calls[0] as unknown as [{ files: File[] }]
    expect([files[0]!.name, files[0]!.type]).toEqual(['a.txt', 'text/plain'])
    expect(downloads).toEqual([])
  })

  it('counts a closed share sheet as not saved', async () => {
    device(true, () => Promise.reject(new DOMException('closed', 'AbortError')))
    expect(await handOverFile('a.json', '{}')).toBe(false)
    expect(downloads).toEqual([])
  })

  it('downloads when the share is refused', async () => {
    device(true, () => Promise.reject(new DOMException('refused', 'NotAllowedError')))
    expect(await handOverFile('a.json', '{}')).toBe(true)
    expect(downloads).toEqual(['a.json'])
  })

  it('downloads on a computer that could share, and on a phone that cannot', async () => {
    const share = device(false, () => Promise.resolve())
    await handOverFile('a.json', '{}')
    expect(share).not.toHaveBeenCalled()
    delete (navigator as { share?: unknown }).share
    delete (navigator as { canShare?: unknown }).canShare
    device(true)
    await handOverFile('b.json', '{}')
    expect(downloads).toEqual(['a.json', 'b.json'])
  })
})
