# Deployment concept (v1.0.0)

Current behaviour only. AeroDash ships as a static PWA; there is no backend (`docs/development/roadmap.md`, Connected pilot).

## Hosting and build

- Netlify builds with `pnpm build` and publishes `frontend/dist` (`netlify.toml`, `[build]`).
- Two targets build: production of `main` (`aerodash-fly.netlify.app`) and the branch deploy of `develop` (`develop--aerodash-fly.netlify.app`). Previews and other branches are cancelled by `ignore` and refused again by `command` (`scripts/netlify-gate.mjs`). The Netlify UI must keep branch deploys enabled for `develop`.
- Before building, `command` requires a successful `CI Required` check from GitHub Actions on `COMMIT_REF`, or on the head of the PR merged into the same branch if that head has an identical git tree. A failed check stops the deploy. Pending CI, a not yet indexed PR, rate limits and GitHub errors are retried for about 8 minutes, then the deploy stops. Optional `GITHUB_TOKEN` in the Netlify UI lifts the shared 60/h API limit.
- `.github/workflows/deploy-watch.yml` checks hourly that each branch head has a ready Netlify deploy. After 90 minutes without one it opens or updates the issue "Netlify deploy stale"; recovery closes it. Netlify itself reports nothing to GitHub for branch deploys.
- Response headers (`netlify.toml`, `[[headers]]`): CSP with `connect-src 'self' https://wxdecoder.com https://api.open-meteo.com` and `frame-ancestors 'none'`, HSTS, `nosniff`, `Referrer-Policy: no-referrer`, restrictive `Permissions-Policy`. The meta CSP in `frontend/index.html` is the offline fallback.

## Release flow

develop → `release/v<version>` → `main` → tag → deploy (`CONTRIBUTING.md`, Branches and Changelog sections).

1. Stabilize on `release/v<version>`; `pnpm release` writes the version and `CHANGELOG.md`; curate `.github/release-notes/v<version>.md`.
2. The reviewed release PR merges into `main`. Merging into `main` is what triggers the Netlify production build, once CI is green.
3. Tag `v<version>` and create the GitHub Release from the curated notes (`.github/workflows/publish-release.yml`). That job is currently disabled (`if: ${{ false }}`), so tagging and publishing are not automated today.
4. Back-merge `main` into `develop` through a PR. Hotfixes start from `main` and return to both branches.

## PWA update path

- `registerType: 'prompt'` with the Workbox precache (`frontend/vite.config.ts`). A new service worker waits until the app applies it.
- In an active session a non-dismissible banner (`INFO-SYS-001`) offers a reload; the update is never applied silently, so an in-flight calculation survives (`frontend/src/main.ts` `createUpdateHandler`, `frontend/src/stores/pwa-update.store.ts`, REQ-SYS-005).
- On a cold start (no active session in `sessionStorage`) the update applies silently. If `sessionStorage` is unavailable, the in-session banner path is used.
- `/version.json` and other `.json`, `.md`, `.txt` URLs are excluded from the SPA navigation fallback (`vite.config.ts`, `navigateFallbackDenylist`).

## Minimum safe version floor

- `frontend/public/version.json` holds `minSafeVersion`; the build bakes the same value into the bundle (`vite.config.ts`).
- At start, the effective floor is the highest of the baked value, the value cached in IndexedDB and, when online, the value fetched from `/version.json` (4 s timeout, best effort, body capped at 4 KB). A build below the floor shows "Application Update Required" instead of the app (`frontend/src/stores/app-version.store.ts`, `app-version.remote.ts`, `app-version.cache.ts`, `frontend/src/App.vue`; REQ-SYS-006).
- Raise the floor only in the release that fixes a defect which can make M&B, performance or fuel results wrong. The floor must not exceed the version being released. Procedure: `docs/development/min-safe-version.md`.

## Rollback

- Redeploy the previous tag's commit. Because production builds only from `main`, this means a revert PR into `main` (or restoring the earlier deploy in Netlify), not a build of the tag itself.
- Installed PWAs pick up the older build through the normal update path above.
- The floor is never lowered on a client: it is the maximum of baked, cached and remote values. A rollback below a floor that clients already saw, or below the floor in the redeployed `version.json`, leaves those clients on "Application Update Required". Roll back only to a version at or above the current floor, or ship a fixed forward release.
- Reverting `version.json` alone does not lower the floor on clients that cached the higher value.

## Local data

- All pilot data stays on the device: fleet profiles in IndexedDB database `aerodash-fleet` (`frontend/src/modules/aircraft/services/fleet.repository.ts`), session and preference data in browser storage. Deployments neither read nor migrate it server-side.
- Before an update or rollback, pilots should download a fleet backup (Privacy view, "Download fleet backup for restore", `frontend/src/views/PrivacyView.vue`). Fleet → "Restore fleet backup" accepts that JSON (up to 5 MB / 100 profiles) and imports every aircraft as an unverified draft (`frontend/src/modules/aircraft/views/FleetManagementView.vue`).
- Clearing site data, uninstalling the PWA or changing the hosting origin removes local data; there is no server copy.

## Known limits

- A first install that has never been online enforces only the floor baked into its own bundle.
- An offline client cannot learn a raised floor until it is next online.
- No backend: no remote data recovery, no server-side kill switch beyond `/version.json`.
- Automated tagging and release publication are disabled (see Release flow).
