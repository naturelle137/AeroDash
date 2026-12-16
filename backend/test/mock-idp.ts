import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { SignJWT, exportJWK, generateKeyPair, type JWK, type CryptoKey } from 'jose'

export const ISSUER = 'https://idp.example.test/realm'
export const AUDIENCE = 'aerodash-spa'

export interface MockIdp {
  url: string
  sign(claims?: Record<string, unknown>, opts?: { sub?: string; iss?: string; aud?: string; exp?: number | string; key?: CryptoKey }): Promise<string>
  close(): Promise<void>
}

/** In-process OIDC provider: discovery document plus JWKS over real HTTP, synthetic keys. */
export async function startMockIdp(): Promise<MockIdp> {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' }
  let base = ''
  const server: Server = createServer((req, res) => {
    res.setHeader('content-type', 'application/json')
    if (req.url === '/.well-known/openid-configuration') res.end(JSON.stringify({ jwks_uri: `${base}/jwks` }))
    else if (req.url === '/jwks') res.end(JSON.stringify({ keys: [jwk] }))
    else {
      res.statusCode = 404
      res.end('{}')
    }
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return {
    url: base,
    sign: (claims = {}, opts = {}) =>
      new SignJWT({ ...claims })
        .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
        .setSubject(opts.sub ?? 'pilot-1')
        .setIssuer(opts.iss ?? ISSUER)
        .setAudience(opts.aud ?? AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(opts.exp ?? '5m')
        .sign(opts.key ?? privateKey),
    close: () => new Promise<void>((r) => server.close(() => r())),
  }
}
