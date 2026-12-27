# AeroDash Software Requirements - Aircraft Management (AC)

## Requirements

### REQ-AC-001: Profile CRUD Operations

The system shall allow the user to create an aircraft profile.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/aircraft-wizard-creation.feature`.

### REQ-AC-002: Registration Validation

When an aircraft profile is created or updated, the system shall reject a registration that is not 2–7 characters matching `^[A-Z][A-Z0-9]*(-[A-Z0-9]+)?$` (case-insensitive).

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/profile.validator.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`.

### REQ-AC-003: Duplicate Registration Warning

If an aircraft registration already exists within the same owner's database, then the system shall emit a WARNING notification (`WARN-AC-001`) alerting the user about duplicate registration.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/profile.validator.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`.

### REQ-AC-004: Profile Import

The system shall import aircraft profiles from external exchange files.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/profile.import.spec.ts`.

### REQ-AC-005: Profile Verification Status

The system shall represent aircraft profile verification status as `draft` or `verified`.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/src/modules/aircraft/__tests__/ProfileStatusBadge.spec.ts`.

### REQ-AC-006: Passenger Profiles

The system shall allow creation of a passenger profile containing a name and standard weight.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/passenger-profiles.feature`.

### REQ-AC-007: Verification Provenance & Expiry

When the user verifies an aircraft profile, the system shall require sign-off provenance containing the verification date, verifier initials, POH revision and source weighing-report identity.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/VerifyProfileDialog.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`.

### REQ-AC-008: Read profile

The system shall allow the user to read an aircraft profile.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/fleet.repository.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.repository.int.spec.ts`.

### REQ-AC-009: Update profile

The system shall allow the user to update an aircraft profile.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.repository.spec.ts`.

### REQ-AC-010: Delete profile

The system shall allow the user to delete an aircraft profile.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`, `frontend/src/modules/aircraft/__tests__/FleetList.spec.ts`.

### REQ-AC-011: Draft working copies

When a profile is created or edited, the system shall mark the working copy `draft` until explicit verification.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`.

### REQ-AC-012: Verified snapshot protection

While a profile snapshot is verified, the system shall prevent modification of that snapshot.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`.

### REQ-AC-013: Draft calculation warning

When a calculation uses a draft profile, the system shall display a persistent WARNING (`WARN-AC-002`) identifying the profile as unverified.

**Status:** Implemented. Tests: `frontend/src/modules/mass-balance/stores/__tests__/mass-balance.store.spec.ts`, `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.fleet.spec.ts`.

### REQ-AC-014: Update passenger

The system shall allow updating a passenger profile.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/passenger-profiles.feature`.

### REQ-AC-015: Delete passenger

The system shall allow deletion of a passenger profile.

**Status:** Implemented. Test: `frontend/tests/e2e/features/phase-a-fleet-management/passenger-profiles.feature`.

### REQ-AC-016: Record sign-off

When verification succeeds, the system shall persist the sign-off provenance with the verified profile.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`.

### REQ-AC-017: Reject invalid sign-off dates

If either verification action receives a date that is not a real `YYYY-MM-DD` date on or before today in UTC, then the system shall reject the sign-off before persistence.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`, `frontend/src/modules/aircraft/__tests__/VerifyProfileDialog.spec.ts`, `frontend/tests/e2e/features/phase-a-fleet-management/verification-date.feature`.

### REQ-AC-018: Verification age boundary

When a sign-off reaches 90 UTC calendar days of age, the system shall treat the profile as unverified for safety-critical use.

**Status:** Implemented. Test: `frontend/src/core/logic/profile-verification.spec.ts`.

### REQ-AC-019: Changed weighing report

If the source weighing report differs from the recorded provenance, then the system shall treat the profile as unverified for safety-critical use.

**Status:** Implemented. Tests: `frontend/src/core/logic/profile-verification.spec.ts`, `frontend/src/core/logic/weighing-report-selection.spec.ts`.

### REQ-AC-020: Invalid stored sign-off

If stored provenance contains an invalid or future date, then the system shall treat the verification as expired.

**Status:** Implemented. Tests: `frontend/src/core/logic/profile-verification.spec.ts`, `frontend/src/modules/aircraft/__tests__/fleet.repository.int.spec.ts`.

### REQ-AC-021: Legacy verification

While a legacy verified profile has no provenance, the system shall retain its `verified-unattributed` classification.

**Status:** Implemented. Test: `frontend/src/core/logic/profile-verification.spec.ts`.

### REQ-AC-022: Backup preview

When the user selects a valid fleet backup, the system shall display every registration before explicit restore confirmation.

**Status:** Implemented. Test: `frontend/tests/offline-production/fleet-restore.spec.ts` (synthetic profiles).

### REQ-AC-023: Backup validation

If a backup exceeds 5 MiB or 100 profiles, has an unsupported envelope version, mismatched count, invalid profile or ambiguous registration, then the system shall reject the entire backup.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/fleet.import.spec.ts`.

### REQ-AC-024: Restore identity

When a backup is restored, the system shall assign every profile a fresh local ID.

**Status:** Implemented. Test: `frontend/tests/offline-production/fleet-restore.spec.ts` (synthetic profiles).

### REQ-AC-025: Restore fidelity

When a backup is restored, the system shall preserve each profile's source data and units under existing exchange migration rules.

**Status:** Implemented. Test: `frontend/tests/offline-production/fleet-restore.spec.ts` (synthetic profiles).

### REQ-AC-026: Atomic restore

When the user confirms a backup restore, the system shall commit every profile in one IndexedDB transaction or none.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/fleet.restore.int.spec.ts`.

### REQ-AC-027: Restore conflicts

If a restored registration conflicts case-insensitively with a persisted aircraft, then the system shall reject the entire restore without overwrite or rename.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/fleet.restore.int.spec.ts`.

### REQ-AC-028: Restore preservation

If a restore is cancelled or fails, then the system shall preserve the existing fleet.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/fleet.restore.int.spec.ts`, `frontend/tests/offline-production/fleet-restore.spec.ts`.

### REQ-AC-029: Restore availability

When a restore commits, the system shall expose the imported drafts in Fleet immediately.

**Status:** Implemented. Test: `frontend/tests/offline-production/fleet-restore.spec.ts` (synthetic profiles).

### REQ-AC-030: Restored draft status

When a backup is restored, the system shall mark every imported profile as an unverified draft under existing exchange migration rules.

**Status:** Implemented. Test: `frontend/tests/offline-production/fleet-restore.spec.ts` (synthetic profiles).

### REQ-AC-031: Preparation preservation

If a restore is cancelled or fails, then the system shall preserve the active preparation.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/fleet.restore.int.spec.ts`, `frontend/tests/offline-production/fleet-restore.spec.ts`.

### REQ-AC-032: Offline restore persistence

When Fleet reopens after a cached offline reload, the system shall expose the committed restored profiles.

**Status:** Implemented. Test: `frontend/tests/offline-production/fleet-restore.spec.ts` (synthetic profiles).

### REQ-AC-033: Incomplete lookup fuel retention

When a persisted fuel tank has a null fixed arm, a nonempty lookup table and an explicit empty-string unit, the system shall retain the profile for deliberate correction without changing its source values.

**Status:** Implemented. Tests: `frontend/src/core/adapters/aircraft.schema.spec.ts`, `frontend/tests/offline-production/legacy-fuel-unit-recovery.spec.ts`.

### REQ-AC-034: Missing fuel unit guidance

While a lookup fuel tank has an empty-string unit, the editor shall display a missing-unit option with guidance to select the unit from the aircraft's approved source data.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/components/__tests__/LoadPointsSection.spec.ts`.

### REQ-AC-035: Deliberate fuel unit correction

When the user explicitly selects a supported fuel quantity unit and saves the profile, the system shall persist that unit without converting the tank's quantities or lookup values.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/components/__tests__/LoadPointsSection.spec.ts`, `frontend/tests/offline-production/legacy-fuel-unit-recovery.spec.ts`.

### REQ-AC-037: Usual fuel figures

The system shall let the pilot store a preferred planning method, taxi fuel, planned consumption per hour and usual reserve in an aircraft profile, each optional.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/usual-fuel-form.spec.ts`.

### REQ-AC-038: Usual fuel figure source

The system shall require a source for each stored usual fuel figure.

**Status:** Implemented. Tests: `frontend/src/modules/aircraft/__tests__/usual-fuel-form.spec.ts`.

### REQ-AC-039: Saving usual figures on a verified profile

When the pilot saves usual fuel figures from the Fuel step to a verified profile, the system shall ask for confirmation that the profile returns to draft.

**Status:** Implemented. Tests: `frontend/src/modules/fuel-endurance/components/UsualFuel.int.spec.ts`.

## Design References

- **<a name="notificationScheme"></a>Notification Scheme:** [`docs/architecture/notification_schema.md`](../architecture/notification_schema.md)

### REQ-AC-036: Skipped profile notification

When a stored aircraft profile is skipped during loading because it cannot be migrated or read, the system shall emit an INFO notification (`INFO-AC-001`) for that profile.

**Status:** Implemented. Test: `frontend/src/modules/aircraft/__tests__/fleet.store.spec.ts`.
