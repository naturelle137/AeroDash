import { generateKeyPairSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { isStrongEd25519PublicKey } from '../src/orgs/ed25519'

const raw = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'))
const fresh = () => {
  const { publicKey } = generateKeyPairSync('ed25519')
  return Uint8Array.from(Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url'))
}

describe('isStrongEd25519PublicKey', () => {
  it('accepts generated keys', () => {
    for (let i = 0; i < 20; i++) expect(isStrongEd25519PublicKey(fresh())).toBe(true)
  })

  it('accepts the RFC 8032 test 1 public key', () => {
    expect(isStrongEd25519PublicKey(raw('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a'))).toBe(true)
  })

  it.each([
    ['identity', '01' + '00'.repeat(31)],
    ['order 2 (y = -1)', 'ec' + 'ff'.repeat(30) + '7f'],
    ['order 4 (y = 0)', '00'.repeat(32)],
    ['order 4, sign bit set', '00'.repeat(31) + '80'],
    ['order 8', '26e8958fc2b227b045c3f489f2ef98f0d5dfac05d3c63339b13802886d53fc05'],
    ['order 8, other root', 'c7176a703d4dd84fba3c0b760d10670f2a2053fa2c39ccc64ec7fd7792ac037a'],
  ])('rejects the small-order point %s', (_name, hex) => {
    expect(isStrongEd25519PublicKey(raw(hex))).toBe(false)
  })

  it('rejects non-canonical and off-curve encodings and wrong lengths', () => {
    expect(isStrongEd25519PublicKey(raw('ed' + 'ff'.repeat(30) + '7f'))).toBe(false) // y = p
    expect(isStrongEd25519PublicKey(raw('02' + '00'.repeat(31)))).toBe(false) // y = 2 is not on the curve
    expect(isStrongEd25519PublicKey(new Uint8Array(31))).toBe(false)
  })
})
