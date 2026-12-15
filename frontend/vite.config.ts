import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'

import { assertNoTelemetryInProductionBuild } from './scripts/build/telemetry-guard'
import { copyLegalDocs } from './scripts/build/copy-legal-docs'
import { syncCsp } from './scripts/build/sync-csp'
import { releaseDateForVersion } from './scripts/build/release-date'

// Production gate for dev-only tooling (DP-016 vue-devtools). Kept as a plain
// boolean rather than a `defineConfig(({ command }) => …)` callback so the
// exported config stays an object: vitest.config.ts imports this value and
// passes it to `mergeConfig`, which throws on a callback-form config.
//
// `vite build` sets NODE_ENV='production'; the dev server and Vitest do not.
//
// NB: production console stripping (DP-011) is handled in the logger
// (`import.meta.env.PROD`), not here — Vite 8's default minifier is oxc, which
// ignores esbuild's `pure`/`drop` options, so a build-time strip here would be
// silently dropped.
const isProd = process.env.NODE_ENV === 'production'

const minSafeVersion = (
  JSON.parse(
    readFileSync(fileURLToPath(new URL('./public/version.json', import.meta.url)), 'utf-8'),
  ) as { minSafeVersion?: string }
).minSafeVersion
if (typeof minSafeVersion !== 'string') {
  throw new Error('vite.config: public/version.json has no "minSafeVersion"')
}

// Source the app version from package.json directly. The disclaimer baseline
// (REQ-SYS-016) is derived from this value, so a stale literal fallback could
// silently defeat the milestone-bump re-prompt; reading the manifest keeps it
// authoritative regardless of how the build was invoked.
const appVersion = (
  JSON.parse(
    readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf-8'),
  ) as { version?: string }
).version
if (!appVersion) {
  throw new Error('vite.config: package.json has no "version" field for __APP_VERSION__')
}

// DP-004 / CS-012 (issue #263, PR #361 MAJOR review fix) — telemetry must
// never ship in a production bundle. The guard logic + its truthy parser
// live in `scripts/build/telemetry-guard.ts` so they can be unit-tested
// without spawning `vite build`.
//
// CRITICAL: Vite does NOT load `.env*` files into `process.env` while
// `vite.config.ts` is being evaluated — only shell-environment variables
// are visible there. The bundler, however, reads `VITE_*` from `.env`,
// `.env.local`, `.env.production`, etc. into `import.meta.env`. We must
// therefore call `loadEnv()` explicitly so the guard sees the same value
// the bundle will see; reading `process.env.VITE_LOG_TELEMETRY` directly
// (as an earlier version of this guard did) silently no-op'd whenever a
// developer dropped `VITE_LOG_TELEMETRY=true` into `.env.production` /
// `.env.local`, letting a telemetry-enabled bundle ship to pilots while
// the build appeared to pass cleanly.
//
// Vitest does not set `NODE_ENV=production`, so the guard is inert for
// unit/integration test runs (the helper is exercised directly in its own
// spec).
if (isProd) {
  // `envDir` follows Vite's own default — the directory containing
  // `vite.config.ts` — so `loadEnv` reads the same files Vite's bundler
  // will read regardless of where `pnpm build` was invoked from.
  const envDir = fileURLToPath(new URL('.', import.meta.url))
  assertNoTelemetryInProductionBuild(loadEnv('production', envDir, 'VITE_'))
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    // DP-016 — vue-devtools must never ship in a production bundle (it exposes
    // component internals and store state). Enabled for dev only.
    ...(isProd ? [] : [vueDevTools()]),
    // Expose DISCLAIMER.md / LICENSE so the disclaimer gate's full-text link resolves in dev and prod.
    copyLegalDocs(),
    // Sync stays off (and the policy unchanged) unless the sync/OIDC variables are set at build time.
    syncCsp(loadEnv(isProd ? 'production' : 'development', fileURLToPath(new URL('.', import.meta.url)), 'VITE_')),
    VitePWA({
      registerType: 'prompt',
      injectRegister: 'auto',
      manifest: {
        name: 'AeroDash',
        short_name: 'AeroDash',
        description: 'Safety-critical offline-first aviation flight preparation',
        theme_color: '#0a0e1a',
        background_color: '#0a0e1a',
        display: 'standalone',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        // Explicit legal-doc entries rather than a broad md/txt glob, so the
        // disclaimer gate's full-text link is cached offline without precaching
        // every stray .md/.txt that may land in dist.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}', 'DISCLAIMER.md', 'LICENSE.txt', 'ASSUMPTIONS.md', 'user-guide*.md'],
        // Opening a data or document file as a page must reach the network, not the SPA shell.
        navigateFallbackDenylist: [/^\/version\.json$/, /\.(?:json|md|txt|webmanifest|xml)$/],
      },
      devOptions: { enabled: false },
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __RELEASE_DATE__: JSON.stringify(releaseDateForVersion(
      readFileSync(fileURLToPath(new URL('../CHANGELOG.md', import.meta.url)), 'utf-8'),
      appVersion,
    )),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().split('T')[0]),
    // Floor shared with the runtime kill switch: public/version.json is the
    // single source, so the build-time and served values cannot drift apart.
    // Raising it is a release step (docs/development/min-safe-version.md).
    __MIN_SAFE_VERSION__: JSON.stringify(minSafeVersion),
  },
  build: {
    // Pinned to Vite 7's previous `baseline-widely-available` resolution so the
    // Vite 8 upgrade preserves the browser-compatibility envelope users had
    // before the bump. Vite 8 silently advanced the preset to chrome111 /
    // edge111 / firefox114 / safari16.4 — a safety-critical aviation PWA
    // should not drop pilots on older iPads or Chromebooks without an
    // explicit decision.
    target: ['chrome107', 'edge107', 'firefox104', 'safari16.0'],
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
