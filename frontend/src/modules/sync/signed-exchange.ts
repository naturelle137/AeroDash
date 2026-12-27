/**
 * Signed aircraft exchange files. A detached Ed25519 signature covers a manifest holding the
 * SHA-256 of the canonical profile, so any edit of the profile after signing is detected. Trust
 * comes only from the signing keys an organization publishes for its admins and fleet admins;
 * a signature by an unknown key proves nothing about the author and is refused.
 */

import { canonicalJson } from '@/core/logic/training-review'
import { LocalizedError } from '@/shared/i18n/localized'
import { textOf } from '@/shared/i18n/localized'
import type { MessageKey } from '@/shared/i18n/catalogue'

const ALG = 'Ed25519'

export interface SignedManifest {
  readonly format: string
  readonly version: number
  readonly keyId: string
  readonly profileSha256: string
  readonly signedAt: string
}

export interface ExchangeSignature {
  readonly alg: typeof ALG
  readonly manifest: SignedManifest
  /** base64url Ed25519 signature over the canonical manifest. */
  readonly value: string
}

/** A key an organization vouches for, as served by the sync API. */
export interface TrustedSigningKey {
  readonly keyId: string
  /** base64url raw 32-byte Ed25519 public key. */
  readonly publicKey: string
  readonly signer: string
  readonly organization: string
}

export type SignatureCheck =
  | { readonly status: 'unsigned' }
  | { readonly status: 'invalid'; readonly reason: string; reasonKey: MessageKey }
  | { readonly status: 'untrusted'; readonly keyId: string }
  | { readonly status: 'trusted'; readonly signer: string; readonly organization: string; readonly keyId: string }

const invalid = (reasonKey: MessageKey) => ({ status: 'invalid' as const, reason: textOf({ key: reasonKey }, 'en'), reasonKey })

const encoder = new TextEncoder()

function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let bin = ''
  for (const b of arr) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return null
  try {
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

async function sha256Hex(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** The key id is the SHA-256 of the raw public key, so an id cannot be claimed for another key. */
export async function keyIdOf(publicKey: string): Promise<string | null> {
  const raw = fromBase64Url(publicKey)
  return raw && raw.length === 32 ? sha256Hex(raw) : null
}

/** Public half of a signing key pair in the form the sync API stores. */
export async function exportPublicKey(key: CryptoKey): Promise<string> {
  return toBase64Url(await crypto.subtle.exportKey('raw', key))
}

export async function generateSigningKeyPair(): Promise<CryptoKeyPair> {
  // The private key is non-extractable: the app can sign with it but never reveal it.
  return (await crypto.subtle.generateKey(ALG, false, ['sign', 'verify'])) as CryptoKeyPair
}

export function isSigningSupported(): boolean {
  return typeof crypto !== 'undefined' && typeof crypto.subtle?.generateKey === 'function'
}

/** Returns the exchange document with a signature over its current profile. */
export async function signExchange<T extends { format: string; version: number; profile: unknown }>(
  envelope: T,
  privateKey: CryptoKey,
  publicKey: string,
  now: Date = new Date(),
): Promise<T & { signature: ExchangeSignature }> {
  const keyId = await keyIdOf(publicKey)
  if (!keyId) throw new LocalizedError('svc.sign.invalidKey')
  const manifest: SignedManifest = {
    format: envelope.format,
    version: envelope.version,
    keyId,
    profileSha256: await sha256Hex(encoder.encode(canonicalJson(envelope.profile))),
    signedAt: now.toISOString(),
  }
  const sig = await crypto.subtle.sign(ALG, privateKey, encoder.encode(canonicalJson(manifest)))
  return { ...envelope, signature: { alg: ALG, manifest, value: toBase64Url(sig) } }
}

function isManifest(v: unknown): v is SignedManifest {
  if (v === null || typeof v !== 'object') return false
  const m = v as Record<string, unknown>
  return (
    typeof m.format === 'string' &&
    typeof m.version === 'number' &&
    typeof m.keyId === 'string' &&
    typeof m.profileSha256 === 'string' &&
    typeof m.signedAt === 'string'
  )
}

/**
 * Checks the detached signature of a parsed exchange document against the trusted keys.
 * Every failure is a distinct refusal; only `trusted` may be treated as authenticated origin.
 */
export async function checkExchangeSignature(doc: unknown, trusted: readonly TrustedSigningKey[]): Promise<SignatureCheck> {
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) return { status: 'unsigned' }
  const envelope = doc as Record<string, unknown>
  if (!('signature' in envelope) || envelope.signature === undefined) return { status: 'unsigned' }
  const sig = envelope.signature as Record<string, unknown> | null
  if (sig === null || typeof sig !== 'object' || sig.alg !== ALG || typeof sig.value !== 'string' || !isManifest(sig.manifest)) {
    return invalid('svc.sig.malformed')
  }
  const manifest = sig.manifest
  if (manifest.format !== envelope.format || manifest.version !== envelope.version) {
    return invalid('svc.sig.format')
  }
  const digest = await sha256Hex(encoder.encode(canonicalJson(envelope.profile)))
  if (digest !== manifest.profileSha256) return invalid('svc.sig.changed')
  const key = trusted.find((k) => k.keyId === manifest.keyId)
  if (!key) return { status: 'untrusted', keyId: manifest.keyId }
  // Never trust the id the server or file asserts: it must be the hash of the key actually used.
  if ((await keyIdOf(key.publicKey)) !== key.keyId) return { status: 'untrusted', keyId: manifest.keyId }
  const signature = fromBase64Url(sig.value)
  const raw = fromBase64Url(key.publicKey)
  if (!signature || !raw) return invalid('svc.sig.encoding')
  let ok: boolean
  try {
    const publicKey = await crypto.subtle.importKey('raw', raw, ALG, false, ['verify'])
    ok = await crypto.subtle.verify(ALG, publicKey, signature, encoder.encode(canonicalJson(manifest)))
  } catch {
    return invalid('svc.sig.unsupported')
  }
  return ok
    ? { status: 'trusted', signer: key.signer, organization: key.organization, keyId: key.keyId }
    : invalid('svc.sig.mismatch')
}
