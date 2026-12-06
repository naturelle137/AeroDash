import { afterEach, describe, expect, it, vi } from 'vitest'
import { BoundedFetchError, boundedFetchText } from '../bounded-fetch'

const limits = { timeoutMs: 1000, maxBytes: 10 }
const reply = (text: string, contentLength: string | null = null, ok = true): Response =>
  ({ ok, headers: { get: () => contentLength }, body: new Response(text).body }) as unknown as Response
const reason = async (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(() => 'resolved', (error: unknown) => (error as BoundedFetchError).reason)

afterEach(() => vi.useRealTimers())

describe('boundedFetchText', () => {
  it('returns the body on success', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(reply('{"a":1}'))
    await expect(boundedFetchText('https://x.test', { credentials: 'omit' }, { ...limits, fetchImpl })).resolves.toBe('{"a":1}')
    expect(fetchImpl).toHaveBeenCalledWith('https://x.test', expect.objectContaining({ credentials: 'omit' }))
  })

  it('rejects after the timeout and aborts the request', async () => {
    vi.useFakeTimers()
    let signal: AbortSignal | undefined
    const fetchImpl = vi.fn<typeof fetch>((_url, init) => { signal = init?.signal ?? undefined; return new Promise<Response>(() => undefined) })
    const result = reason(boundedFetchText('https://x.test', {}, { ...limits, fetchImpl }))
    await vi.advanceTimersByTimeAsync(1000)
    await expect(result).resolves.toBe('timeout')
    expect(signal?.aborted).toBe(true)
  })

  it('times out when the body never arrives', async () => {
    vi.useFakeTimers()
    const stalled = { ok: true, headers: { get: () => null }, body: new ReadableStream({ pull: () => new Promise(() => undefined) }) } as unknown as Response
    const result = reason(boundedFetchText('https://x.test', {}, { ...limits, fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(stalled) }))
    await vi.advanceTimersByTimeAsync(1000)
    await expect(result).resolves.toBe('timeout')
  })

  it.each([
    ['declared Content-Length above the cap', reply('x', '11')],
    ['malformed Content-Length', reply('x', 'abc')],
    ['body above the cap without Content-Length', reply('x'.repeat(11))],
    ['multi-byte body above the cap', reply('é'.repeat(6))],
  ])('rejects oversize: %s', async (_name, response) => {
    await expect(reason(boundedFetchText('https://x.test', {}, { ...limits, fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(response) }))).resolves.toBe('oversize')
  })

  it('cancels a headerless stream as soon as the decoded byte limit is exceeded', async () => {
    let pulls = 0
    const cancel = vi.fn<() => void>()
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls++
        controller.enqueue(new Uint8Array(4))
      },
      cancel,
    }, { highWaterMark: 0 })
    const response = { ok: true, headers: new Headers(), body } as Response
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response)
    await expect(reason(boundedFetchText('https://x.test', {}, { ...limits, fetchImpl }))).resolves.toBe('oversize')
    expect(pulls).toBe(3)
    expect(cancel).toHaveBeenCalledOnce()
  })

  it('decodes UTF-8 characters split across chunks', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([0xc3]))
        controller.enqueue(new Uint8Array([0xa9]))
        controller.close()
      },
    })
    const response = { ok: true, headers: new Headers(), body } as Response
    await expect(boundedFetchText('https://x.test', {}, { ...limits, fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(response) })).resolves.toBe('é')
  })

  it('rejects non-2xx and network failures', async () => {
    await expect(reason(boundedFetchText('https://x.test', {}, { ...limits, fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(reply('', null, false)) }))).resolves.toBe('http')
    await expect(reason(boundedFetchText('https://x.test', {}, { ...limits, fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new Error('down')) }))).resolves.toBe('network')
  })
})
