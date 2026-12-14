# AeroDash backend (foundation)

Fastify + PostgreSQL service for the future sync/auth features. It is not deployed and the public frontend build keeps sync disabled (`VITE_SYNC_API_URL` unset: no network call, no sign-in UI).

- Configuration: environment only (`DATABASE_URL` required; `HOST`, `PORT`, `LOG_LEVEL` optional). No secrets belong in the repository.
- Endpoints: `GET /health` (200, or 503 when the database is unreachable) and `GET /version`.
- Migrations: `migrations/NNNN_name.sql`, applied in order at startup, each in one transaction, serialised by an advisory lock.
- Shared schema: `@aerodash/schema` (`packages/schema`) holds the canonical `AircraftProfileSchema` used by frontend and backend; the old `frontend/src/core` paths re-export it.

```bash
pnpm --filter @aerodash/backend test                         # unit
DATABASE_URL=postgres://… pnpm --filter @aerodash/backend test:integration   # disposable database only: the test drops schema public
docker compose up --build                                    # PostgreSQL + backend + mock OIDC (synthetic data)
docker build -f backend/Dockerfile -t aerodash-backend .
```

The mock OIDC provider in `docker-compose.yml` is a development issuer with no consumer yet; verification of its tokens arrives with the auth feature.
