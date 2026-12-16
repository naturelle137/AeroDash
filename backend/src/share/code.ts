import { createHash, randomBytes } from 'node:crypto'

/** Crockford base32: no I, L, O, U, so a code read aloud or typed from paper stays unambiguous. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const LENGTH = 26 // 26 × 5 bits = 130 bits from the CSPRNG

export function generateShareCode(): string {
  const bytes = randomBytes(17)
  let acc = 0n
  for (const b of bytes) acc = (acc << 8n) | BigInt(b)
  let code = ''
  for (let i = 0; i < LENGTH; i++) {
    code += ALPHABET[Number(acc & 31n)]
    acc >>= 5n
  }
  return code
}

/** Display grouping: XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-X. */
export const formatShareCode = (code: string): string => code.replace(/(.{5})(?=.)/g, '$1-')

/** Canonical form of typed input, or null when it cannot be a code (no database lookup is made then). */
export function normaliseShareCode(input: string): string | null {
  const cleaned = input.toUpperCase().replace(/[\s-]+/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  return cleaned.length === LENGTH && [...cleaned].every((c) => ALPHABET.includes(c)) ? cleaned : null
}

export const hashShareCode = (canonical: string): Buffer => createHash('sha256').update(canonical).digest()
