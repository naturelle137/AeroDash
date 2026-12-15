import { getSyncApiUrl } from '@/shared/sync/sync-config'

export interface OidcConfig {
  issuer: string
  clientId: string
  audience: string | null
  redirectUri: string
  scope: string
}

type OidcEnv = NonNullable<Parameters<typeof getSyncApiUrl>[0]> & {
  VITE_OIDC_ISSUER?: string
  VITE_OIDC_CLIENT_ID?: string
  VITE_OIDC_AUDIENCE?: string
}

function isSecureOrLoopback(url: URL): boolean {
  return url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))
}

/**
 * Sign-in is configured only when the sync API and the OIDC issuer and client are all set; any gap
 * returns null so the sign-in UI and every network call stay off.
 */
export function getOidcConfig(
  env: OidcEnv = import.meta.env,
  location: { origin: string } = window.location,
  base: string = import.meta.env.BASE_URL,
): OidcConfig | null {
  if (!getSyncApiUrl(env)) return null
  const clientId = env.VITE_OIDC_CLIENT_ID?.trim()
  const rawIssuer = env.VITE_OIDC_ISSUER?.trim()
  if (!clientId || !rawIssuer) return null
  try {
    const url = new URL(rawIssuer)
    if (!isSecureOrLoopback(url)) return null
    return {
      issuer: rawIssuer.replace(/\/$/, ''),
      clientId,
      audience: env.VITE_OIDC_AUDIENCE?.trim() || null,
      redirectUri: `${location.origin}${base.endsWith('/') ? base : `${base}/`}auth/callback`,
      scope: 'openid profile email',
    }
  } catch {
    return null
  }
}
