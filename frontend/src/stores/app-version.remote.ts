/**
 * App Version Remote — best-effort fetch of `minSafeVersion` from a
 * server-hosted manifest (currently `/version.json` shipped with the PWA
 * shell, but the endpoint is operator-overridable in future).
 * P3 App Shell — uses browser APIs (`fetch`) only; no Vue/Pinia framework
 * imports.
 *
 * ## REQ-SYS-006 — Scheduled-fetch lobby
 *
 * The build-time constant `__MIN_SAFE_VERSION__` is baked into each released
 * bundle and cannot be raised without a re-deploy. To make the kill-switch
 * actually usable for a safety-critical bug discovered post-release, the
 * store calls this module on every online check; the highest value across
 * (build-time, cached, remote) is then persisted to IndexedDB and enforced
 * even after the next offline restart.
 *
 * ## Failure modes (documented — all return `null`)
 *
 * | Mode | Behaviour |
 * | :--- | :-------- |
 * | Network down / DNS failure (`fetch` throws) | `null` — caller keeps the prior effective minimum. |
 * | HTTP non-2xx (404, 500, etc.) | `null` — same. |
 * | Body is not valid JSON | `null`. |
 * | JSON parses but does not contain a SemVer-shaped `minSafeVersion` | `null`. |
 * | Browser denies the fetch (CSP, COEP) | `null`. |
 * | Response `Content-Length` exceeds the body cap | `null` — body never read. |
 * | Response `Content-Length` present but malformed (non-numeric / negative / fractional) | `null` — body never read. |
 * | Read body exceeds the body-byte cap (no `Content-Length`) | `null` — measured as UTF-8 bytes. |
 * | Timeout (default 4 s) | `null` — wall-clock race applies with or without `AbortController`. |
 *
 * The contract is "best-effort": this module **never throws** and **never
 * raises a user-visible error**. A `null` return simply means "no fresh
 * value; keep what we have." Refusing to fail-loud here is deliberate — the
 * remote endpoint is a soft override, not the authoritative source. A flaky
 * CDN can never accidentally unblock a kill-switched build because the
 * store still applies `max(buildTimeConstant, cachedValue, remoteValue)`.
 *
 * The privacy implications of issuing the fetch on every cold start are
 * tracked separately (ADR pending). For now the fetch carries
 * no body, no identifying headers, and is cache-busted only via the
 * standard browser cache (no query param).
 */


import { boundedFetchText } from '@/shared/utils/bounded-fetch'
import { SEMVER_RE } from '@/stores/app-version.semver'

/** Canonical relative path served from the PWA `public/` directory. */
export const DEFAULT_VERSION_ENDPOINT = '/version.json'

/** Maximum bytes to read from the response body — defence against an oversized response. */
const MAX_BODY_BYTES = 4_096

export interface FetchRemoteOptions {
  /** Override the endpoint — primarily for tests; production uses the default. */
  readonly endpoint?: string
  /** Inject a fetch implementation for tests; defaults to the global `fetch`. */
  readonly fetchImpl?: typeof fetch
  /** Request-timeout in milliseconds. Default 4000 ms (cold-start budget). */
  readonly timeoutMs?: number
}

/**
 * Fetch the remote `minSafeVersion` if available.
 *
 * Returns the SemVer string when the endpoint reports a structurally-valid
 * value; returns `null` for every failure mode listed in the module JSDoc.
 * Never throws.
 */
export async function fetchRemoteMinSafeVersion(
  opts: FetchRemoteOptions = {},
): Promise<string | null> {
  const endpoint = opts.endpoint ?? DEFAULT_VERSION_ENDPOINT
  const fetchImpl = opts.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined)
  const timeoutMs = typeof opts.timeoutMs === 'number' && opts.timeoutMs > 0 ? opts.timeoutMs : 4000

  if (!fetchImpl) return null

  try {
    const text = await boundedFetchText(
      endpoint,
      { method: 'GET', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' },
      { timeoutMs, maxBytes: MAX_BODY_BYTES, fetchImpl },
    )
    const parsed: unknown = JSON.parse(text)
    if (parsed === null || typeof parsed !== 'object') return null
    const value = (parsed as Record<string, unknown>).minSafeVersion
    if (typeof value !== 'string' || !SEMVER_RE.test(value)) return null
    return value
  } catch {
    return null
  }
}

export const appVersionRemote = {
  fetchRemoteMinSafeVersion,
  DEFAULT_VERSION_ENDPOINT,
}
