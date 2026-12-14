# ADR-017: Backend and sync architecture

- **Status:** Accepted for development (CEO decision E46). Operation is held, see [Gate split](#gate-split-with-adr-014).
- **Date:** 2026-12-14
- **Owner:** CTO.

## Context

v1.1.0 (Sync & Auth) needs a backend, sign-in, multi-device fleet sync and read-only organization fleets. Every calculation, local fleet storage, JSON export/import and erasure must stay usable offline and without an account. [ADR-014](014-pre-sync-privacy-gate.md) held all remote code; this ADR records the architecture and splits that hold.

## Decision

- **Backend:** `backend/` pnpm workspace package. Node LTS, strict TypeScript, Fastify, PostgreSQL with plain SQL migrations. Self-hostable OCI image, no provider-specific services.
- **Schemas:** one shared workspace package holds the canonical Zod schemas for frontend and backend. No second schema. Both sides revalidate on ingest.
- **Authentication:** the SPA uses OIDC Authorization Code with PKCE. The backend verifies JWT access tokens against the issuer's JWKS (issuer, audience, expiry, algorithm allow-list). The identity provider is configuration, not code. Local and CI use a containerized mock OIDC provider.
- **Authorization:** RBAC (Admin, Fleet Admin, Member) is enforced in the API and scoped per organization. Client checks are UI only. Imported `ownerId`/`shareCode` strings never grant access.
- **Sync:** client-initiated polling, no push. Each record carries a server-assigned version; a write against a stale version is a conflict. A pure deterministic conflict function resolves it with organization wins (REQ-SC-009) and logs the outcome. A record that fails schema validation is rejected, local data stays unchanged and a visible ERROR notification is raised.
- **Share-code tokens:** at least 128 bits from a CSPRNG, stored server-side only as a hash, bound to one published snapshot, with a finite TTL (default 7 days, maximum 30 days), explicit revocation and rate-limited lookup. Tokens are never derived from profile data. Copies already received cannot be recalled; the UI says so.
- **Data minimisation:** the sync payload excludes passenger names and operating costs unless the user opts in per profile. Existing local records are never uploaded without an explicit user action and a preview of the payload.
- **Disabled by default:** sync is off while `VITE_SYNC_API_URL` is unset. Then the build makes no network calls and shows no sign-in UI.

## Gate split with ADR-014

- **Development released:** backend, OIDC, sync and share-code code may be built, merged and tested against a local/CI stack with synthetic data only.
- **Operation held:** deploying a backend, creating a provider account, publishing an endpoint, or enabling sync for real users requires the CEO's decision on the processing record below. Public builds keep sync disabled until then. If no decision comes, v1.1.0 ships as self-hostable code with sync disabled.

## Processing and deployment record

Status: **proposal for CEO decision**. It is an engineering record, not a DPIA, lawful-basis approval or legal-compliance finding. #285 stays open. Controller roles, providers and regions below are options, not facts.

### Data categories and payload per operation

| Operation | Data | Excluded by default |
| --- | --- | --- |
| Sign-in | OIDC subject, issuer, email/display name if the provider releases them, token metadata | Refresh tokens are not stored by the backend |
| Personal fleet sync | Aircraft profile (registration, type, arm/weight data, performance tables, provenance), record version, deletion marker, timestamps | Passenger names, operating costs (opt-in), session/flight data, runway |
| Organization fleet | Organization, membership, role, shared profiles with the same payload rules | Per-member preparation data |
| Share code | Snapshot of one profile, token hash, expiry, revocation flag | Owner identity unless the sender adds it |
| Logs | Timestamp, route, status, request id, pseudonymous subject id | Request bodies, tokens, IP addresses beyond what the host proxy keeps |

### Retention, backup and deletion

Proposed defaults, to be confirmed: application logs 14 days; database backups 30 days; expired or revoked share snapshots purged within 24 hours; account deletion removes personal records immediately and from backups by expiry of the backup window. Deletion propagates to other devices as a tombstone kept 30 days; a device reconnecting after that must re-sync from the server and never resurrects deleted records. Copied JSON exports and received share snapshots are outside the system's reach.

### Crypto and key custody

TLS 1.2+ in transit. Database-volume encryption at rest by the host. JWKS keys belong to the identity provider; the backend holds no signing keys for user tokens. Share tokens are hashed with SHA-256 (high entropy makes salting unnecessary). Database credentials and backup keys are held by the operator and rotated on operator change. No end-to-end encryption is claimed: the server can read synced profiles.

### Hosting options

| | A: Self-hosted container | B: Free-tier managed | C: EU managed paid |
| --- | --- | --- | --- |
| Provider | Operator's own server or home lab (OCI image + PostgreSQL container, Caddy/Traefik TLS) | A free-tier PaaS plus free-tier PostgreSQL (for example Fly.io, Render, Neon), chosen at decision time | An EU-region managed container and PostgreSQL provider (for example Scaleway, Hetzner, IONOS) |
| Region and transfer | Operator's location, no third-country transfer | Region must be chosen EU; US-parent providers may imply transfer safeguards to assess | EU region, EU provider |
| Cost | 0 EUR plus operator's hardware and power | 0 EUR within limits; free tiers can sleep, cap storage or expire | Roughly 5-20 EUR/month, needs spending approval |
| Controller / processor | Operator is controller; no processor except the chosen OIDC provider | Operator is controller; hosting provider is processor and needs a processing agreement | Same as B, with an EU processing agreement |
| Identity provider | Self-hosted (for example Keycloak) or a free provider | Provider's free tier | Provider's free tier or self-hosted |
| Main risk | Availability and backups depend on the operator | Limits, sleep, vendor changes, transfer assessment | Spending |

All options use the same image and configuration, so a later move needs no code change.

### Decisions the CEO must take

1. Who is the controller: a named person, an association or a company. Not inferable from the repository.
2. Which hosting option (A, B or C), the concrete provider and region, and the identity provider.
3. Whether spending is approved (only for C).
4. Whether the retention defaults above are accepted.
5. Whether to start the DPIA screening for the chosen scope (#285). No public endpoint or provider account is created before items 1 and 2 are decided.

## Consequences

- Development of v1.1.0 can proceed against synthetic data without a hosting decision.
- Nothing becomes reachable by real users before the CEO decision; the public build behaves as today.
- Polling gives up instant updates in exchange for a simple, stateless backend.
- Server-readable profiles mean the controller carries the privacy duties listed in ADR-014.
