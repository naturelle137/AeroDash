# AeroDash Software Requirements - Cloud, Sync & Collaboration (SC)

## Implementation boundary

The shipped app is frontend-only. REQ-SC-007/008/015 cover existing local
aircraft JSON export, validated import and invalid-file rejection. REQ-SC-014 covers the local Flight Preparation JSON export. The backend API enforces organizations, roles and workspace isolation
(REQ-SC-004, 010-013, 016-020) and the app shows organization aircraft read-only; operation is held.
Signed exchange files (REQ-SC-036/037) take their trust anchor from organization signers; stored data carries an HMAC seal (REQ-SC-038) that detects outside edits only.
The remaining cloud sync and Share-Code requirements describe future behavior; schema `ownerId`/`shareCode`
fields do not implement identity or network sharing.

The briefing pack can be labelled as an unapproved student handover copy for
local print or PDF. The printed copy is a read-only snapshot. A separate editable handover
file moves typed entries between devices. Neither is a role check, review record
or authenticated counter-signature. The separate offline instructor review
(REQ-SC-029 to REQ-SC-035) adds those for one student and instructor exchanging
files; it does not implement accounts or the organization roles of REQ-SC-004.

Remote architecture is recorded in [ADR-017](../architecture/adr/017-backend-sync-architecture.md). Development against synthetic data is released; operation is subject to the [pre-sync engineering gate](../architecture/adr/014-pre-sync-privacy-gate.md).
That prerequisite is not a completed DPIA or approval of a lawful basis; #285
remains open. Existing offline/manual preparation, local storage, local JSON
export/import and local data erasure remain available without cloud or accounts.

## Requirements

### REQ-SC-001: OIDC Authentication

The system shall authenticate users via external Identity Providers (OIDC).

**Status:** Implemented in development: Settings sign-in (Authorization Code + PKCE, tokens in memory) and backend token verification (`GET /me`). Absent from public builds while `VITE_SYNC_API_URL` is unset; operation held by #285. Tests: `frontend/src/modules/sync/*.spec.ts`, `backend/test/auth.spec.ts`, `backend/test/backend.int.spec.ts`, `frontend/tests/sync-e2e/sign-in.spec.ts`.

### REQ-SC-002: Cloud Synchronization

While an internet connection is available, the system shall synchronize local databases with the cloud backend.

**Status:** Not implemented. Remote feature; the app is frontend-only (development per ADR-017; operation held by #285; depends on #286).

### REQ-SC-003: Workspace Segregation

The system shall give the user full access to their Personal Workspace.

**Status:** Partly implemented: first sign-in creates the user's personal workspace and the account view shows it; workspace content arrives with sync (REQ-SC-002). Operation held by #285.

### REQ-SC-004: Role-based Access Control

While the user is an Org Admin, the system shall permit management of organization users.

**Status:** Implemented in the API (Admin manages members; last admin is protected). The app has no member-management UI yet. Tests: `backend/test/orgs.int.spec.ts`. Operation held by #285.

### REQ-SC-005: Share-Code Generation

The system shall allow users to share individual aircraft profiles via a generated unique alphanumeric ID (Share-Code).

**Status:** Implemented in the API and the Fleet view (sign-in required). The publisher previews the exact minimised payload (no passenger names, operating costs, verifier sign-off or owner), the server issues a 130-bit code from a CSPRNG, stores only its SHA-256, and applies a lifetime of 1 to 30 days (default 7) and revocation as in ADR-017. Tests: `backend/test/share.int.spec.ts`, `backend/test/share-code.spec.ts`, `frontend/src/modules/sync/share.service.spec.ts`, `frontend/src/modules/aircraft/components/ShareCodePanel.spec.ts`, `frontend/tests/sync-e2e/share-code.spec.ts`. Operation held by #285.

### REQ-SC-006: Share-Code Import

When a valid Share-Code is entered, the system shall import a copy of the referenced aircraft profile into the user's Personal Workspace.

**Status:** Implemented. The copy is validated against the canonical schema on server and client and added to the local personal fleet as an unverified draft with a new id. Invalid, unknown, expired and revoked codes are refused with a message and change nothing; lookups are rate-limited per client. Tests as for REQ-SC-005. Operation held by #285.

### REQ-SC-007: JSON Export

When the user exports aircraft profiles, the system shall produce a local JSON exchange file.

**Status:** Implemented. Local export only: one profile as an `aerodash-aircraft` file and the whole fleet from Privacy. Tests: `frontend/src/modules/aircraft/__tests__/profile.import.spec.ts`, `frontend/src/modules/aircraft/__tests__/data-rights.service.int.spec.ts`.

### REQ-SC-008: JSON Import Validation

When a local aircraft JSON file passes schema validation, the system shall import its aircraft profiles.

**Status:** Implemented. Imported profiles are new unverified drafts; fleet restore is atomic. Tests: `frontend/src/modules/aircraft/__tests__/profile.import.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.import.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.restore.int.spec.ts`, `frontend/tests/offline-production/fleet-restore.spec.ts`.

### REQ-SC-009: Organization conflicts

If Organization Data conflicts during synchronization, then the system shall retain the cloud version as the read-only local version.

**Status:** Not implemented. Remote feature; the app is frontend-only (development per ADR-017; operation held by #285; depends on #286).

### REQ-SC-010: Organization segregation

The system shall restrict Organization Workspace access to the user’s assigned organization roles.

**Status:** Implemented in the API and the read-only app view; operation held by #285. Tests: `backend/test/orgs.int.spec.ts`, `frontend/src/modules/sync/workspace.store.spec.ts`, `frontend/src/modules/aircraft/components/OrgFleetList.spec.ts`, `frontend/tests/sync-e2e/org-fleet.spec.ts`.

### REQ-SC-011: Fleet admin

While the user is a Fleet Admin, the system shall permit aircraft profile creation.

**Status:** Partly implemented in the API: enforced and tested in `backend/test/orgs.int.spec.ts`; the app has no editing UI for it yet. Operation held by #285.

### REQ-SC-012: Member aircraft access

While the user is a Member, the system shall restrict organization aircraft profiles to read-only access.

**Status:** Implemented in the API and the read-only app view; operation held by #285. Tests: `backend/test/orgs.int.spec.ts`, `frontend/src/modules/sync/workspace.store.spec.ts`, `frontend/src/modules/aircraft/components/OrgFleetList.spec.ts`, `frontend/tests/sync-e2e/org-fleet.spec.ts`.

### REQ-SC-013: Member flight plans

While the user is a Member, the system shall permit creation of their own flight plans using organization aircraft profiles.

**Status:** Implemented in the API (own flight plans on organization aircraft; other members' plans are invisible). The app stores flight preparation locally and does not sync plans yet. Tests: `backend/test/orgs.int.spec.ts`. Operation held by #285.

### REQ-SC-014: Flight-plan JSON export

When the user exports flight plans, the system shall produce a local JSON exchange file.

The version 1 `aerodash-flight-preparation` file contains current raw M&B,
fuel, electric, performance, wind and manual runway entries, aircraft identity,
weather provenance and explicit units. Blank text remains blank; unavailable
objects are null. The current saved runway is included only when it matches the
form; the form itself can contain unsaved or invalid values. It excludes computed
results, acknowledgements, aircraft profile data and notes. It is an unverified
snapshot, not an approval; import and round-trip are not supported. Export is
local and does not transmit data.

**Status:** Implemented. Local export of the current Flight Preparation entries only; no flight-plan storage, import or sharing exists. Tests: `frontend/src/modules/export/flight-prep-json.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.handover.spec.ts`, `frontend/tests/offline-production/flight-prep-json.spec.ts`.

### REQ-SC-015: Reject invalid JSON

If an aircraft JSON file fails schema validation, then the system shall reject it before storage.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/profile.import.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.import.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.restore.int.spec.ts`.

### REQ-SC-016: Workspace isolation

The system shall keep Personal Workspace data separate from Organization Workspace data.

**Status:** Implemented in the API and the read-only app view; operation held by #285. Tests: `backend/test/orgs.int.spec.ts`, `frontend/src/modules/sync/workspace.store.spec.ts`, `frontend/src/modules/aircraft/components/OrgFleetList.spec.ts`, `frontend/tests/sync-e2e/org-fleet.spec.ts`.

### REQ-SC-017: Organization fleet management

While the user is an Org Admin, the system shall permit management of the organization fleet.

**Status:** Partly implemented in the API: enforced and tested in `backend/test/orgs.int.spec.ts`; the app has no editing UI for it yet. Operation held by #285.

### REQ-SC-018: Fleet admin update

While the user is a Fleet Admin, the system shall permit aircraft profile updates.

**Status:** Partly implemented in the API: enforced and tested in `backend/test/orgs.int.spec.ts`; the app has no editing UI for it yet. Operation held by #285.

### REQ-SC-019: Fleet admin deletion

While the user is a Fleet Admin, the system shall permit aircraft profile deletion.

**Status:** Partly implemented in the API: enforced and tested in `backend/test/orgs.int.spec.ts`; the app has no editing UI for it yet. Operation held by #285.

### REQ-SC-020: Member plan editing

While the user is a Member, the system shall permit editing of their own flight plans using organization aircraft profiles.

**Status:** Implemented in the API (own flight plans only). The app does not sync plans yet. Tests: `backend/test/orgs.int.spec.ts`. Operation held by #285.

### REQ-SC-021: Remote processing prerequisite

Before OIDC, cloud synchronization, network Share-Code or organization synchronization code is integrated, the project shall record CTO release of the operation-specific gate in ADR-014 as amended by ADR-017.

**Status:** Not implemented. ADR-017 releases development with synthetic data; no operation release is recorded and no remote code is integrated (see #285).

### REQ-SC-022: Existing local data publication

When connectivity returns or the app is upgraded, the system shall retain existing local records without automatically uploading them.

**Status:** Implemented. No upload code exists; records stay in local storage. Test: `frontend/src/modules/connectivity/connectivity.store.spec.ts` (no request when connectivity returns, local record kept).

### REQ-SC-023: Unapproved local handover copy

When the user selects the student handover label for a plan without a valid counter-signature, the briefing pack shall identify the copy as unapproved and state that no valid instructor counter-signature is recorded.

**Status:** Implemented. Tests: `frontend/src/modules/export/briefing-pdf.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/happy-path.feature`.

### REQ-SC-024: Handover names and review block

Where the student handover label is selected, the briefing pack shall print optional entered student and instructor names marked self-declared and unverified, followed by a blank review block, without storing the names.

**Status:** Implemented. Tests: `frontend/src/modules/export/briefing-pdf.int.spec.ts` (labels, blank signature line, names not stored and cleared on reopening), `frontend/tests/e2e/features/phase-b-flight-preparation/happy-path.feature`.

### REQ-SC-025: Handover note

Where the student handover label is selected, the briefing pack shall include an optional entered note marked self-declared and unverified without storing it.

**Status:** Implemented. Tests: `frontend/src/modules/export/briefing-pdf.int.spec.ts` (note printed and in the PDF, not stored), `frontend/tests/e2e/features/phase-b-flight-preparation/happy-path.feature`.

### REQ-SC-026: Handover file export

When the user saves a handover file, the system shall write the entered Mass & Balance, fuel and performance values, the aircraft registration and the export time as an unreviewed file without approval, signature or station verification fields.

**Status:** Implemented. Tests: `frontend/src/core/logic/handover.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.handover.spec.ts`.

### REQ-SC-027: Handover file import

When the user opens a handover file for the loaded aircraft, the system shall validate it, apply its entries as unverified edits and state that the preparation is unreviewed and not approved.

**Status:** Implemented. Tests: `frontend/src/core/logic/handover.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.handover.spec.ts`.

### REQ-SC-028: Handover file refusal

If a handover file is invalid, oversize, newer than this build, contains an approval field, or does not match the loaded aircraft's registration, station names and units, and category, the system shall import nothing and state the reason.

**Status:** Implemented. Tests: `frontend/src/core/logic/handover.spec.ts` (invalid, oversize, newer version, approval fields, layout mismatch), `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.handover.spec.ts` (refusal reason shown, entries unchanged).

### REQ-SC-029: Training role

While the training role is not Student, the system shall not create a review submission, and while it is not Instructor, the system shall not record a counter-signature or return.

Roles and names are self-declared on each device. A device never counter-signs or returns a submission it made itself, also after a role change.

**Status:** Implemented. Tests: `frontend/src/core/logic/training-review.spec.ts`.

### REQ-SC-030: Review submission

When a student submits a preparation, the system shall save a file holding the loading, fuel or energy, performance, weather, wind and manual runway entries, the pilot-entered correction factors and configuration, the calculation-relevant aircraft data, the student name and the time.

Saving uses the unverified-data acknowledgement of other exports. Fetched METAR and TAF text is not covered. While temperature, QNH or wind is taken straight from a retrieved METAR, no submission is created and no plan counts as counter-signed. Correction factors are not kept across a reload; they have to be entered again before the plan matches.

**Status:** Implemented. Tests: `frontend/src/modules/training/training.store.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.training.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/instructor-counter-sign.feature`.

### REQ-SC-031: Submission review

If a submission is invalid or its aircraft data, registration, stations or category differ from the instructor's device, then the system shall apply nothing and state the reason.

**Status:** Implemented. Tests: `frontend/src/core/logic/training-review.spec.ts`.

### REQ-SC-032: Counter-signature and return

When an instructor counter-signs or returns a submission, the system shall sign the decision, plan digest, names, comment, active warnings, application version and time with a non-extractable key held on the instructor's device.

Counter-signature requires the plan on screen to equal the submission and a review acknowledgement; a return requires a comment.

**Status:** Implemented. Tests: `frontend/src/modules/training/training.store.spec.ts`.

### REQ-SC-033: Approval display

The system shall show a plan as counter-signed only while it equals the submitted plan, the signature is valid and the signing key is trusted on that device.

A student trusts a key by confirming its fingerprint with the instructor. A device's own key cannot be trusted and never makes a plan counter-signed on that device, in any role. Other states are labelled not approved in words, symbol and border style, on screen and in the briefing pack.

**Status:** Implemented. Tests: `frontend/src/modules/training/use-review-status.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/instructor-counter-sign.feature`.

### REQ-SC-034: Decision refusal

If a decision file is invalid, altered, older than the recorded decision or belongs to another submission, then the system shall record nothing and state the reason.

**Status:** Implemented. Tests: `frontend/src/modules/training/training.store.spec.ts`.

### REQ-SC-035: Review record

The system shall keep a local record of each submission and decision with who, when, plan digest and key fingerprint, include it without the signing key in the personal data copy, and erase it with all local data.

**Status:** Implemented. Tests: `frontend/src/modules/training/training.store.spec.ts`, `frontend/src/stores/personal-data-export.spec.ts`.

### REQ-SC-036: Signed exchange file

Where an organization signer exports an aircraft profile, the system shall add a detached Ed25519 signature over the SHA-256 of the canonical profile.

**Status:** Implemented. Signing needs a sign-in as admin or fleet admin; the non-extractable device key is registered with each such organization. Tests: `frontend/src/modules/sync/signed-exchange.spec.ts`, `frontend/src/modules/sync/signing.store.spec.ts`, `backend/test/orgs.int.spec.ts`.

### REQ-SC-037: Signature check before import

If a signed exchange file has a changed profile, an invalid signature or a key no organization of the user vouches for, then the system shall refuse the import; where the user has an organization trust anchor, the system shall also refuse unsigned files unless the user opts out.

**Status:** Implemented. The trust anchor is the signing keys the API lists for current admins and fleet admins of the user's organizations, cached for offline use; a valid signature authenticates the origin only, and the profile still imports as an unverified draft. Tests: `frontend/src/modules/sync/signed-exchange.spec.ts`, `frontend/src/modules/aircraft/views/__tests__/FleetManagementView.signed-import.spec.ts`.

### REQ-SC-038: Integrity seal of stored data

If a stored fleet record or the saved session no longer matches its HMAC seal, then the system shall reset the fleet record to an unverified draft with a warning, or discard the session with a notice.

**Status:** Implemented as tamper detection against edits outside the app, not as authentication: code running in the app origin can reseal, and records without a seal (earlier builds) load unchanged. Tests: `frontend/src/shared/storage/at-rest-integrity.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.integrity.int.spec.ts`, `frontend/src/stores/__tests__/session-persistence.store.spec.ts`.
