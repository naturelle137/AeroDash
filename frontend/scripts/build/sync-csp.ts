import type { Plugin } from 'vite'

/** Origin of an http(s) URL, or null. */
function originOf(raw: string | undefined): string | null {
  try {
    const url = new URL(raw?.trim() ?? '')
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null
  } catch {
    return null
  }
}

/** Adds the sync API and OIDC issuer origins to `connect-src`; without them the policy is untouched. */
export function addSyncOriginsToCsp(html: string, env: Record<string, string | undefined>): string {
  const origins = [env['VITE_SYNC_API_URL'], env['VITE_OIDC_ISSUER']]
    .map(originOf)
    .filter((o, i, all): o is string => o !== null && all.indexOf(o) === i)
  if (origins.length === 0) return html
  return html.replace(/(connect-src [^;"]*)/, `$1 ${origins.join(' ')}`)
}

export function syncCsp(env: Record<string, string | undefined>): Plugin {
  return { name: 'aerodash-sync-csp', transformIndexHtml: (html) => addSyncOriginsToCsp(html, env) }
}
