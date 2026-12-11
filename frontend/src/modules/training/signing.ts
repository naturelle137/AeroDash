/** ECDSA P-256 over canonical JSON with the platform WebCrypto; no network. */
import { canonicalJson } from '@/core/logic/training-review'
import type { DecisionBody, DecisionFile, PublicKey } from '@/core/domain/training-review.schema'

const ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' } as const
const SIGNATURE = { name: 'ECDSA', hash: 'SHA-256' } as const
const bytes = (text: string) => new TextEncoder().encode(text)

export async function sha256Hex(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', bytes(text))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Short enough to compare aloud, long enough (80 bit) not to be forged. */
export async function keyFingerprint(key: PublicKey): Promise<string> {
  return (await sha256Hex(canonicalJson(key))).slice(0, 20).toUpperCase().match(/.{4}/g)!.join('-')
}

export async function createSigningKey(): Promise<{ privateKey: Record<string, unknown>; publicKey: PublicKey }> {
  const pair = await crypto.subtle.generateKey(ALGORITHM, true, ['sign', 'verify'])
  const publicJwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
  return {
    privateKey: { ...(await crypto.subtle.exportKey('jwk', pair.privateKey)) },
    publicKey: { kty: 'EC', crv: 'P-256', x: publicJwk.x!, y: publicJwk.y! },
  }
}

export async function signDecision(body: DecisionBody, key: { privateKey: Record<string, unknown>; publicKey: PublicKey }): Promise<DecisionFile> {
  const privateKey = await crypto.subtle.importKey('jwk', key.privateKey, ALGORITHM, false, ['sign'])
  const signature = await crypto.subtle.sign(SIGNATURE, privateKey, bytes(canonicalJson(body)))
  return {
    format: 'aerodash-training-decision',
    version: 1,
    body,
    publicKey: key.publicKey,
    signature: btoa(String.fromCharCode(...new Uint8Array(signature))),
  }
}

/** False for a bad signature, key or encoding; never throws. */
export async function verifyDecision(file: DecisionFile): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey('jwk', { ...file.publicKey }, ALGORITHM, false, ['verify'])
    const signature = Uint8Array.from(atob(file.signature), (c) => c.charCodeAt(0))
    return await crypto.subtle.verify(SIGNATURE, key, signature, bytes(canonicalJson(file.body)))
  } catch {
    return false
  }
}
