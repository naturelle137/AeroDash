import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose'

export interface AuthIdentity {
  issuer: string
  subject: string
  email: string | null
  displayName: string | null
}

export interface TokenVerifier {
  verify(token: string): Promise<AuthIdentity>
}

export interface VerifierOptions {
  issuer: string
  audience: string
  /** Explicit JWKS location; otherwise discovered from the issuer. Differs from the issuer host inside container stacks. */
  jwksUri?: string | undefined
  fetchImpl?: typeof fetch
  /** Test seam: a ready key resolver replaces remote JWKS retrieval. */
  keys?: JWTVerifyGetKey
}

// Asymmetric algorithms only: an allow-list keeps "none" and HMAC-with-public-key confusion out.
const ALGORITHMS = ['RS256', 'RS384', 'RS512', 'ES256', 'ES384', 'ES512', 'PS256', 'PS384', 'PS512', 'EdDSA']

export class InvalidTokenError extends Error {}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= 320 ? value : null
}

/** Verifies JWT access tokens against the issuer's JWKS: signature, algorithm, issuer, audience and expiry. */
export function createTokenVerifier(options: VerifierOptions): TokenVerifier {
  const doFetch = options.fetchImpl ?? fetch
  let keys: JWTVerifyGetKey | undefined = options.keys

  async function resolveKeys(): Promise<JWTVerifyGetKey> {
    if (keys) return keys
    let jwksUri = options.jwksUri
    if (!jwksUri) {
      const res = await doFetch(`${options.issuer.replace(/\/$/, '')}/.well-known/openid-configuration`)
      if (!res.ok) throw new Error(`OIDC discovery failed with status ${res.status}`)
      const doc = (await res.json()) as { jwks_uri?: unknown }
      if (typeof doc.jwks_uri !== 'string') throw new Error('OIDC discovery document has no jwks_uri')
      jwksUri = doc.jwks_uri
    }
    keys = createRemoteJWKSet(new URL(jwksUri), { cooldownDuration: 30_000 })
    return keys
  }

  return {
    async verify(token) {
      try {
        const { payload } = await jwtVerify(token, await resolveKeys(), {
          issuer: options.issuer,
          audience: options.audience,
          algorithms: ALGORITHMS,
          requiredClaims: ['sub', 'exp'],
        })
        const subject = optionalString(payload.sub)
        if (!subject) throw new InvalidTokenError('missing subject')
        return {
          issuer: options.issuer,
          subject,
          email: optionalString(payload['email']),
          displayName: optionalString(payload['name']) ?? optionalString(payload['preferred_username']),
        }
      } catch (err) {
        // Key-retrieval failures are infrastructure problems, not the caller's invalid token.
        if (err instanceof errors.JOSEError && !(err instanceof errors.JWKSTimeout)) {
          throw new InvalidTokenError(err.code)
        }
        throw err
      }
    },
  }
}
