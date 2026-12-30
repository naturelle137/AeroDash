/**
 * Fetch with a wall-clock timeout, abort and response byte cap.
 * Throws on timeout, oversize, network failure and non-2xx so callers map
 * every failure to their existing retrieval-failed state.
 */

export class BoundedFetchError extends Error {
  constructor(readonly reason: 'timeout' | 'oversize' | 'http' | 'network', readonly status?: number) {
    super(reason)
    this.name = 'BoundedFetchError'
  }
}

export interface BoundedFetchOptions {
  readonly timeoutMs: number
  readonly maxBytes: number
  /** Injected for tests; defaults to the global `fetch`. */
  readonly fetchImpl?: typeof fetch
}

/** Fetch `input` and resolve with the response body text, within time and size limits. */
export async function boundedFetchText(
  input: string,
  init: RequestInit,
  { timeoutMs, maxBytes, fetchImpl }: BoundedFetchOptions,
): Promise<string> {
  const doFetch = fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined)
  if (!doFetch) throw new BoundedFetchError('network')
  const controller = typeof AbortController === 'function' ? new AbortController() : null

  // One timer both aborts the request and rejects, so the budget holds even
  // when the fetch implementation ignores the signal.
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      try { controller?.abort() } catch { /* abort is best-effort */ }
      reject(new BoundedFetchError('timeout'))
    }, timeoutMs)
  })

  const run = async (): Promise<string> => {
    let response: Response
    try {
      response = await doFetch(input, { ...init, signal: controller?.signal })
    } catch {
      throw new BoundedFetchError('network')
    }
    if (!response.ok) throw new BoundedFetchError('http', response.status)
    // Content-Length is `1*DIGIT` (RFC 9110); anything else is untrusted.
    const header = response.headers?.get?.('content-length') ?? null
    if (header !== null) {
      const trimmed = header.trim()
      if (!/^\d+$/.test(trimmed) || Number(trimmed) > maxBytes) throw new BoundedFetchError('oversize')
    }
    if (!response.body) return ''
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let text = ''
    let bytes = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) return text + decoder.decode()
        bytes += value.byteLength
        if (bytes > maxBytes) {
          void reader.cancel().catch(() => undefined)
          controller?.abort()
          throw new BoundedFetchError('oversize')
        }
        text += decoder.decode(value, { stream: true })
      }
    } catch (error) {
      if (error instanceof BoundedFetchError) throw error
      throw new BoundedFetchError('network')
    }
  }

  const work = run()
  // The losing branch must not surface as an unhandled rejection.
  work.catch(() => undefined)
  try {
    return await Promise.race([work, timeout])
  } finally {
    clearTimeout(timer)
    timeout.catch(() => undefined)
  }
}

/** Weather limits: generous for Open-Meteo's 16-day multi-level forecast, far below memory risk. */
export const WEATHER_FETCH_LIMITS = { timeoutMs: 15_000, maxBytes: 2_000_000 } as const

/** Fetch weather JSON within the shared limits. JSON syntax errors surface as `SyntaxError`. */
export async function fetchWeatherJson(input: string, init: RequestInit): Promise<unknown> {
  return JSON.parse(await boundedFetchText(input, init, WEATHER_FETCH_LIMITS)) as unknown
}
