import { describe, expect, it } from 'vitest'
import { testPohAircraft } from '../../../tests/fixtures/poh-aircraft'
import {
  exportSignedProfileToJson,
  importVerifiedProfileFromJson,
  ImportError,
} from '@/modules/aircraft/services/profile.import'
import { exportProfileToJson } from '@/modules/aircraft/services/profile.import'
import {
  checkExchangeSignature,
  exportPublicKey,
  generateSigningKeyPair,
  keyIdOf,
  type TrustedSigningKey,
} from './signed-exchange'

async function signer(name = 'Fleet Admin') {
  const pair = await generateSigningKeyPair()
  const publicKey = await exportPublicKey(pair.publicKey)
  const trusted: TrustedSigningKey = { keyId: (await keyIdOf(publicKey))!, publicKey, signer: name, organization: 'Test Club' }
  return { pair, publicKey, trusted }
}

describe('signed exchange', () => {
  it('accepts a file signed by a trusted organization key, as a draft', async () => {
    const s = await signer()
    const json = await exportSignedProfileToJson(testPohAircraft(), s.pair.privateKey, s.publicKey)
    const result = await importVerifiedProfileFromJson(json, [s.trusted], true)
    expect(result.signature).toEqual({ status: 'trusted', signer: 'Fleet Admin', organization: 'Test Club', keyId: s.trusted.keyId })
    expect(result.profile.status).toBe('draft')
    expect(result.profile.verification).toBeUndefined()
  })

  it('refuses unsigned files in the verified flow and imports them only when not required', async () => {
    const s = await signer()
    const json = exportProfileToJson(testPohAircraft())
    await expect(importVerifiedProfileFromJson(json, [s.trusted], true)).rejects.toThrow(ImportError)
    const result = await importVerifiedProfileFromJson(json, [s.trusted], false)
    expect(result.signature.status).toBe('unsigned')
    expect(result.profile.status).toBe('draft')
  })

  it.each([
    ['mass', (p: Record<string, unknown>) => { (p['weighingReports'] as { bem: number }[])[0]!.bem = 400 }],
    ['registration', (p: Record<string, unknown>) => { p['registration'] = 'D-EVIL' }],
  ])('refuses a profile whose %s was changed after signing', async (_name, edit) => {
    const s = await signer()
    const doc = JSON.parse(await exportSignedProfileToJson(testPohAircraft(), s.pair.privateKey, s.publicKey))
    edit(doc.profile)
    await expect(importVerifiedProfileFromJson(JSON.stringify(doc), [s.trusted], false)).rejects.toThrow(/changed after signing/)
  })

  it('refuses a swapped signature, a forged manifest and a malformed block even when not required', async () => {
    const s = await signer()
    const other = await signer()
    const a = JSON.parse(await exportSignedProfileToJson(testPohAircraft(), s.pair.privateKey, s.publicKey))
    const b = JSON.parse(await exportSignedProfileToJson(testPohAircraft(), other.pair.privateKey, other.publicKey))
    const keys = [s.trusted, other.trusted]
    // Valid signature bytes of another signer under this signer's manifest.
    await expect(checkExchangeSignature({ ...a, signature: { ...a.signature, value: b.signature.value } }, keys)).resolves.toMatchObject({ status: 'invalid' })
    // Manifest edited to claim another key: the signature no longer covers it.
    const forged = { ...a, signature: { ...a.signature, manifest: { ...a.signature.manifest, keyId: other.trusted.keyId } } }
    await expect(checkExchangeSignature(forged, keys)).resolves.toMatchObject({ status: 'invalid' })
    await expect(checkExchangeSignature({ ...a, signature: 'x' }, keys)).resolves.toMatchObject({ status: 'invalid' })
    await expect(checkExchangeSignature({ ...a, signature: { ...a.signature, alg: 'none' } }, keys)).resolves.toMatchObject({ status: 'invalid' })
    await expect(checkExchangeSignature({ ...a, version: 99 }, keys)).resolves.toMatchObject({ status: 'invalid' })
  })

  it('does not trust a valid signature by a key no organization vouches for', async () => {
    const stranger = await signer('Stranger')
    const member = await signer()
    const json = await exportSignedProfileToJson(testPohAircraft(), stranger.pair.privateKey, stranger.publicKey)
    await expect(importVerifiedProfileFromJson(json, [member.trusted], false)).rejects.toThrow(/none of your organizations trusts/)
    await expect(importVerifiedProfileFromJson(json, [], false)).rejects.toThrow(ImportError)
  })

  it('rejects a trust entry whose key id is not the hash of its key', async () => {
    const s = await signer()
    const other = await signer()
    const json = JSON.parse(await exportSignedProfileToJson(testPohAircraft(), s.pair.privateKey, s.publicKey))
    const lying: TrustedSigningKey = { ...s.trusted, publicKey: other.publicKey }
    await expect(checkExchangeSignature(json, [lying])).resolves.toEqual({ status: 'untrusted', keyId: s.trusted.keyId })
  })

  it('signs the exported profile, so the default cost stripping stays signed', async () => {
    const s = await signer()
    const json = await exportSignedProfileToJson({ ...testPohAircraft(), costPerHour: 120 }, s.pair.privateKey, s.publicKey)
    expect(JSON.parse(json).profile.costPerHour).toBeUndefined()
    await expect(importVerifiedProfileFromJson(json, [s.trusted], true)).resolves.toBeDefined()
  })

  it('keeps legacy bare profiles unsigned', async () => {
    await expect(checkExchangeSignature(JSON.parse(JSON.stringify(testPohAircraft())), [])).resolves.toEqual({ status: 'unsigned' })
    await expect(checkExchangeSignature(null, [])).resolves.toEqual({ status: 'unsigned' })
  })
})
