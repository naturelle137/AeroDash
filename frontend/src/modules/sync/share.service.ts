import { AircraftProfileSchema, type AircraftProfile } from '@/core/adapters/aircraft.schema'
import { minimiseForShare } from '@aerodash/schema/share'
import { useAuthStore } from './auth.store'

export { SHARE_EXCLUDED_FIELDS, SHARE_TTL_DEFAULT_DAYS, SHARE_TTL_MAX_DAYS } from '@aerodash/schema/share'

/** The exact payload a share code will carry; the server applies the same function to what it stores. */
export const previewSharePayload = (profile: AircraftProfile): AircraftProfile => minimiseForShare(profile)

export class ShareError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ShareError'
  }
}

export interface PublishedShare {
  id: string
  code: string
  expiresAt: string
}

export interface ShareSummary {
  id: string
  label: string
  createdAt: string
  expiresAt: string
  status: 'active' | 'expired' | 'revoked'
}

const MESSAGES: Record<string, string> = {
  invalid_code: 'That is not a valid share code. Check it for typing errors.',
  unknown_code: 'No share code matches. Check the code or ask the sender.',
  expired: 'This share code has expired. Ask the sender for a new one.',
  revoked: 'The sender has revoked this share code.',
  invalid_payload: 'The shared aircraft data failed validation. Nothing was imported.',
  invalid_profile: 'This aircraft profile is not valid and cannot be shared. Correct it first.',
  too_many_share_codes: 'You already hold the maximum number of active share codes. Revoke one first.',
  rate_limited: 'Too many attempts. Wait a minute and try again.',
  unavailable: 'The sharing service is not reachable. Nothing was changed.',
}

function failure(status: number, data: unknown): ShareError {
  const raw = (data as { error?: unknown } | null)?.error
  const code = typeof raw === 'string' && raw in MESSAGES ? raw : status === 429 ? 'rate_limited' : 'unavailable'
  return new ShareError(code, MESSAGES[code]!)
}

async function call(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
  try {
    return await useAuthStore().apiCall(method, path, body)
  } catch {
    throw new ShareError('unavailable', MESSAGES['unavailable']!)
  }
}

/** The code is only in this answer: the server keeps a hash and cannot show it again. */
export async function publishShare(profile: AircraftProfile, ttlDays: number): Promise<PublishedShare> {
  // Only the minimised payload leaves the device; passenger names and costs are never sent.
  const { status, data } = await call('POST', '/share-codes', { profile: previewSharePayload(profile), ttlDays })
  if (status !== 201) throw failure(status, data)
  const out = data as PublishedShare
  return { id: out.id, code: out.code, expiresAt: out.expiresAt }
}

export async function listShares(): Promise<ShareSummary[]> {
  const { status, data } = await call('GET', '/share-codes')
  if (status !== 200 || !Array.isArray(data)) throw failure(status, data)
  return data as ShareSummary[]
}

export async function revokeShare(id: string): Promise<void> {
  const { status, data } = await call('DELETE', `/share-codes/${encodeURIComponent(id)}`)
  if (status !== 204) throw failure(status, data)
}

/** Looks a code up and returns the validated profile; any failure leaves the local fleet untouched. */
export async function redeemShare(code: string): Promise<AircraftProfile> {
  const { status, data } = await call('POST', '/share-codes/redeem', { code })
  if (status !== 200) throw failure(status, data)
  const parsed = AircraftProfileSchema.safeParse((data as { profile?: unknown } | null)?.profile)
  if (!parsed.success) throw new ShareError('invalid_payload', MESSAGES['invalid_payload']!)
  return minimiseForShare(parsed.data)
}
