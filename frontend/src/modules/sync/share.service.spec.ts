import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { minimiseForShare } from '@aerodash/schema/share'
import { syntheticProfile } from './workspace.fixtures'
import { useAuthStore } from './auth.store'
import { previewSharePayload, publishShare, redeemShare, revokeShare, ShareError } from './share.service'

const ID = '11111111-1111-4111-a111-111111111111'

/** Synthetic: fields that must stay on the device. */
const privateProfile = () => ({
  ...syntheticProfile('D-EAAA', ID),
  status: 'verified' as const,
  ownerId: 'someone',
  passengerProfiles: [{ name: 'Jane Passenger', standardWeight: 80, unit: 'kg' as const }],
  costPerHour: 99,
  fuelCostIncluded: true,
  verification: { verifiedOn: '2025-02-01', verifiedBy: 'JS', pohRevision: 'Rev 7', sourceWeighingDate: '2025-01-15' },
})

function api(answer: { status: number; data: unknown } | Error) {
  const auth = useAuthStore()
  const call = vi.fn<typeof auth.apiCall>(async () => {
    if (answer instanceof Error) throw answer
    return answer
  })
  auth.apiCall = call
  return call
}

beforeEach(() => setActivePinia(createPinia()))

describe('minimised payload', () => {
  it('drops passengers, costs, sign-off and owner, and returns an unverified draft', () => {
    const out = previewSharePayload(privateProfile())
    expect(JSON.stringify(out)).not.toMatch(/Jane Passenger|someone|Rev 7|costPerHour|fuelCostIncluded|verifiedBy/)
    expect(out).toMatchObject({ status: 'draft', ownerId: null, shareCode: null, passengerProfiles: [], registration: 'D-EAAA' })
    expect(out).toEqual(minimiseForShare(privateProfile()))
  })
})

describe('publishShare', () => {
  it('uploads exactly the previewed payload', async () => {
    const call = api({ status: 201, data: { id: 'i', code: 'AAAAA-AAAAA-AAAAA-AAAAA-AAAAA-A', expiresAt: '2026-01-08T00:00:00Z' } })
    const profile = privateProfile()
    const out = await publishShare(profile, 7)
    expect(out.code).toBe('AAAAA-AAAAA-AAAAA-AAAAA-AAAAA-A')
    expect(call).toHaveBeenCalledWith('POST', '/share-codes', { profile: previewSharePayload(profile), ttlDays: 7 })
    expect(JSON.stringify(call.mock.calls[0])).not.toContain('Jane Passenger')
  })

  it.each([
    [422, { error: 'invalid_profile' }, 'invalid_profile'],
    [429, { error: 'too_many_share_codes' }, 'too_many_share_codes'],
    [429, null, 'rate_limited'],
    [500, null, 'unavailable'],
  ])('maps %i to a clear message', async (status, data, code) => {
    api({ status, data })
    await expect(publishShare(privateProfile(), 7)).rejects.toMatchObject({ code })
  })

  it('reports an unreachable service', async () => {
    api(new Error('offline'))
    await expect(publishShare(privateProfile(), 7)).rejects.toMatchObject({ code: 'unavailable' })
  })
})

describe('redeemShare', () => {
  it('returns a validated unverified draft', async () => {
    api({ status: 200, data: { profile: privateProfile() } })
    const out = await redeemShare('code')
    expect(out).toMatchObject({ status: 'draft', passengerProfiles: [], ownerId: null })
    expect(out.verification).toBeUndefined()
  })

  it.each([
    [404, { error: 'unknown_code' }, 'unknown_code', /No share code matches/],
    [410, { error: 'expired' }, 'expired', /expired/],
    [410, { error: 'revoked' }, 'revoked', /revoked/],
    [400, { error: 'invalid_code' }, 'invalid_code', /not a valid share code/],
    [422, { error: 'invalid_payload' }, 'invalid_payload', /failed validation/],
    [429, null, 'rate_limited', /Too many attempts/],
  ])('rejects %i with a clear message', async (status, data, code, text) => {
    api({ status, data })
    const err = await redeemShare('code').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ShareError)
    expect(err).toMatchObject({ code })
    expect((err as Error).message).toMatch(text)
  })

  it('rejects a payload that fails the canonical schema even if the server sent it', async () => {
    api({ status: 200, data: { profile: { ...privateProfile(), certificationCategories: [] } } })
    await expect(redeemShare('code')).rejects.toMatchObject({ code: 'invalid_payload' })
    api({ status: 200, data: {} })
    await expect(redeemShare('code')).rejects.toMatchObject({ code: 'invalid_payload' })
  })
})

describe('revokeShare', () => {
  it('revokes by id and encodes it', async () => {
    const call = api({ status: 204, data: null })
    await revokeShare('a/b')
    expect(call).toHaveBeenCalledWith('DELETE', '/share-codes/a%2Fb', undefined)
    api({ status: 404, data: { error: 'not_found' } })
    await expect(revokeShare('x')).rejects.toBeInstanceOf(ShareError)
  })
})
