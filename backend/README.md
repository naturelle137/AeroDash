# AeroDash backend (foundation)

Fastify + PostgreSQL service for the future sync/auth features. It is not deployed and the public frontend build keeps sync disabled (`VITE_SYNC_API_URL` unset: no network call, no sign-in UI).

- Configuration: environment only (`DATABASE_URL` required; `HOST`, `PORT`, `LOG_LEVEL` optional). No secrets belong in the repository.
- Sign-in (optional): set `OIDC_ISSUER` and `OIDC_AUDIENCE` together (`OIDC_JWKS_URI` when the key set is not at the discovered location, `CORS_ORIGINS` for the SPA origin). Unset: no authenticated route exists.
- Endpoints: `GET /health` (200, or 503 when the database is unreachable), `GET /version` and `GET /me`. `/me` needs a bearer access token verified against the issuer's JWKS (algorithm allow-list, issuer, audience, expiry); missing or invalid tokens get 401, an unreachable key set 503. The first valid call creates the user and personal workspace; repeated calls are idempotent. The backend never receives or stores fleet records from sign-in.
- Organizations (needs sign-in): `GET /workspaces`, `POST /organizations`, `/workspaces/:id/members` (Admin only), `/workspaces/:id/aircraft` and `/workspaces/:id/flight-plans`. Roles are Admin, Fleet Admin and Member. Admin and Fleet Admin change organization aircraft; a Member reads them and keeps own flight plans only. Workspaces the caller cannot access answer 404, never 403, so their existence does not leak; a missing permission inside an accessible workspace is 403. Access comes only from memberships: `ownerId` and `id` in a posted profile are replaced by the server. Passenger names and operating costs are not stored. An organization always keeps one Admin. Deleting an aircraft that still has flight plans answers 409 `aircraft_in_use`; plans are never removed with it.
- Sync (needs sign-in): `GET /workspaces/:id/sync?since=N` returns changes after the cursor (records with `version`, tombstones with `deleted: true`, `hasMore` for paging). `POST /workspaces/:id/sync` takes up to 50 `{id, baseVersion, profile | deleted}` changes (`baseVersion` 0 creates). A change applies only on the version the device last saw; otherwise the result is `conflict` with the stored record (`organization-wins` in organization workspaces) and an audit row. Every profile is revalidated; an invalid one is `rejected` alone and the stored record stays. Pulling needs read, pushing needs write permission. Clients re-read a small window before their cursor because sequence numbers can commit out of order.
- Share codes (needs sign-in): `POST /share-codes` (publish one profile, `ttlDays` 1–30, default 7; the code is returned once), `GET /share-codes` (own codes), `DELETE /share-codes/:id` (revoke), `POST /share-codes/redeem` (rate-limited, 10 per minute and client address). Codes carry 130 bits, only their SHA-256 is stored, the snapshot is minimised (no passengers, costs, verifier, owner) and lapsed snapshots are purged hourly after a 1-hour grace. At most 20 active codes per account.
- Migrations: `migrations/NNNN_name.sql`, applied in order at startup, each in one transaction, serialised by an advisory lock.
- Shared schema: `@aerodash/schema` (`packages/schema`) holds the canonical `AircraftProfileSchema` used by frontend and backend; the old `frontend/src/core` paths re-export it.

```bash
pnpm --filter @aerodash/backend test                         # unit
DATABASE_URL=postgres://… pnpm --filter @aerodash/backend test:integration   # disposable database only: the test drops schema public
docker compose up --build                                    # PostgreSQL + backend + mock OIDC (synthetic data)
docker build -f backend/Dockerfile -t aerodash-backend .
```

The mock OIDC provider in `docker-compose.yml` is a development issuer. To try sign-in against the stack, build the frontend with
`VITE_SYNC_API_URL=http://localhost:3000 VITE_OIDC_ISSUER=http://localhost:8080/default VITE_OIDC_CLIENT_ID=aerodash-spa`.
Backend tests mint synthetic tokens from an in-process mock OIDC provider (`test/mock-idp.ts`); no real provider account is involved.
