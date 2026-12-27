# AeroDash Architecture — Local Data-Rights (Erasure & Bulk Export)

**Version:** 1.0
**Date:** 2026-05-28
**Status:** Approved
**ADR:** [006-indexeddb-fleet-persistence](adr/006-indexeddb-fleet-persistence.md)

## 1. Scope

Specifies the mechanism of the two pilot-facing data-rights controls: erasure
of all locally held personal data, and bulk export of it.

The privacy-facing data inventory is in [`PRIVACY.md`](../../PRIVACY.md) §2 (Data
Collected) and §5 (Storage & Retention).

## 2. Personal-Data Surface (v0.4.0-alpha)

All persisted data is local to the browser, unencrypted, and not transmitted
(no backend in this release). Three storage facilities are in scope:

| Store | Location | Personal data | Erased | Exported |
| :---- | :------- | :------------ | :----: | :------: |
| IndexedDB `aerodash-fleet` (store `aircraft_profiles`) | Per-origin IndexedDB | `registration`, `ownerId`, weighing reports, `costPerHour` | Yes | Yes |
| `localStorage` `aerodash:session:payload` | Per-origin localStorage | Station weights + aircraft-id reference | Yes | Yes |
| `localStorage` `aerodash.performance.manual-runway.v1` | Per-origin localStorage | Pilot-entered runway values (no personal data) | Yes | No |
| `localStorage` `aerodash-theme` | Per-origin localStorage | UI preference | Yes | No |
| `sessionStorage` `aerodash.session.active` | Per-origin sessionStorage | PWA cold-start marker | Yes | No |

**Prefix invariant.** Every AeroDash storage key matches
`/^aerodash([-:.]|$)/i`. Erasure sweeps by this prefix; any new key keeps it.

## 3. Erasure Contract

Entry point: `wipeAllLocalData(): Promise<WipeReport>`. Gated in the `/privacy`
view behind the typed phrase `DELETE ALL DATA`.

### 3.1 Steps

1. Count existing records (readable profiles + dropped/corrupt rows).
2. Clear the IndexedDB `aerodash-fleet` object store via `fleetRepository.deleteAll()`.
3. Remove every `aerodash`-prefixed key from `localStorage`.
4. Remove every `aerodash`-prefixed key from `sessionStorage`.

Steps 2–4 are best-effort and run unconditionally; a failure in one store does
not short-circuit the others. Each failure is recorded in `WipeReport.failures`.

### 3.2 Result — `WipeReport`

| Field | Meaning |
| :---- | :------ |
| `profilesDeleted` | Stored records removed (readable + dropped/corrupt rows); `null` when the pre-deletion count could not be read |
| `indexedDbCleared` | `true` once the object store is emptied |
| `localStorageKeysCleared` | Sorted list of removed `localStorage` keys |
| `sessionStorageKeysCleared` | Sorted list of removed `sessionStorage` keys |
| `failures` | `WipeFailure[]`; empty on a complete wipe |
| `complete` | `true` only when every store was cleared with no residual data |
| `clearedAt` | ISO-8601 timestamp of the wipe |

A `WipeFailure` is `{ store: 'indexeddb' \| 'localStorage' \| 'sessionStorage', key, detail }`;
`key` is `null` for a whole-store failure (e.g. a rejected IndexedDB `clear()`).

### 3.3 Failure handling

- The function never throws; `complete` is `false` when `failures` is non-empty.
- A genuinely absent Web Storage API is a successful no-op. A throwing accessor
  or failed enumeration records a whole-store failure (`key: null`); previously
  saved data may remain. Discovered keys are still removed best-effort, and
  other stores are attempted. Restoring access permits a fresh deletion attempt.
- A rejected IndexedDB `clear()`, or a `removeItem` that throws, is recorded as a
  `WipeFailure`; the remaining steps still run.
- When `complete` is `false`, the `/privacy` view shows a CRITICAL notice, not
  the success notice.

## 4. Bulk-Export Contract

Entry points: `exportAllProfiles(): Promise<BulkExportResult>` and
`serializeBulkExport(envelope): string`. `BulkExportResult` is
`{ envelope, omitted }`. The `/privacy` view serialises `envelope` to a `Blob`
download named `aerodash-fleet-<timestamp>.json` and shows the `omitted` count
when non-empty.

### 4.1 Envelope (`exportSchemaVersion: 1`)

| Field | Meaning |
| :---- | :------ |
| `exportSchemaVersion` | Envelope version (`1`); bumped only when the envelope shape changes |
| `exportedAt` | ISO-8601 generation timestamp |
| `profileCount` | Count of included profiles |
| `profiles` | Included aircraft profiles, sorted by `registration` |

- Output is UTF-8, RFC 8259 JSON, two-space-indented.
- The per-profile shape is defined in
  [Aircraft Profile Exchange File Format](aircraft-exchange-file-format.md).
- Records this build cannot rehydrate (future `schemaVersion`, corrupt) are
  omitted from `envelope.profiles` and returned in `BulkExportResult.omitted`;
  the `/privacy` view surfaces that count.

### 4.2 Data file and restore

_Save all my data_ (`stores/personal-data-export.ts`, format
`aerodash-personal-data` version 2) wraps the unchanged fleet backup envelope with
the active and per-aircraft M&B sessions, Flight Prep drafts, flight plan,
departure runway, aerodrome library, return flight, unit preferences, instructor
notes, previous sign-offs of restored aircraft and the training record. An
omissions list and a complete flag report unreadable records. A SHA-256 checksum
detects damage and editing; it is not authentication. Credentials, security
material and caches are excluded. The copy describes persisted data.

_Restore or add data_ (`stores/data-file.ts`) also reads fleet backups and
version 1 copies (neither has a checksum). It validates every part before the
first write (8 MiB limit; newer versions are refused), compares it with the
device and lists new, identical and differing items; the device's version stays
unless the pilot picks the file's.

- A replaced aircraft keeps its local id, so stored preparations stay attached.
- Aircraft match by id, then registration; aerodromes as a whole by identifier.
- Station loads are never applied to another station layout.
- Stored data this build cannot read is never written over.

`stores/restore-journal.ts` makes the writes to localStorage and IndexedDB all or
nothing: previous values are journalled first, the journal is removed last, and
a journal found at start is rolled back before anything reads stored data.
Verifying an aircraft moves its stored preparations to the new snapshot id.

`stores/last-copy.ts` keeps the time of the last saved file and a digest of the
aircraft, aerodromes and preparations it held (`aerodash.last-copy.v1`); the
status line compares it with the device. `aerodash.storage-asked` records that
persistent storage was requested. Both are erased by _Delete All Data_.

## 5. Interaction

- Erasure is pilot-initiated from the `/privacy` view; saving and restoring also
  from the Fleet view and the aerodrome library.
- Erasure enables its button only after the phrase `DELETE ALL DATA` is typed.
- Export and a completed erasure show a status notice; an incomplete erasure
  (`complete: false`) shows a CRITICAL notice; a thrown error shows an alert.
- When the fleet load drops unreadable rows (future `schemaVersion` / corrupt),
  the view shows a standing `role="alert"` warning of the count — independent of
  any export — and repeats it in the wipe confirmation dialog. The count is read
  from `fleetStore.unreadableProfileCount`.
- When the fleet load itself *fails* (`fleetStore.fleetLoadState === 'ERROR'`),
  the profile count reads as "unavailable", **export is disabled** (the safe
  recovery path is unusable when storage cannot be read), and a standing
  `role="alert"` banner explains the failure. Because erasure is still a right
  even over data the app cannot currently read, the wipe stays enabled but its
  confirmation dialog repeats the load-failure caveat so the irrecoverable
  action is never taken uninformed.
- A confirmed erasure first cancels any pending debounced session autosave
  (`sessionPersistenceStore.cancelPendingSave()`) so a timer scheduled just
  before the wipe cannot re-write the `aerodash:session:payload` key afterwards.
  The cancel leaves the key in place; `wipeAllLocalData()`'s sweep then removes
  and counts it. In-memory Mass & Balance / session state held by the running
  tab is not mutated by the wipe; it re-initialises clean on the next app load
  (the persisted key is gone, so `restoreSession()` finds nothing to restore).

## 6. Future Scope

Extension points as the personal-data surface grows:

- **New local store:** keeps the `aerodash` prefix (§2) so the erasure sweep
  covers it; declares whether the bulk export includes it.
- **User accounts / profiles:** in scope for both controls — erasure deletes
  them, export includes them.
- **Cloud synchronisation:** erasure and export extend to server-side data after
  opt-in/authentication.

## Local owner values

Profile schema v3 defaults omitted owners to null; ordinary creation no longer
invents an owner UUID. Existing strings survive local migration, export and import
unchanged and establish no identity or access right. Exports can still contain
legacy owners and other personal data; owner minimisation is not anonymization.
The [data model](aircraft_data_model.md#local-owner-minimisation) defines migration
and database compatibility. The [secrets policy](../security/secrets.md) applies
before any future identity work; the pre-sync gate and #285 hold remain unchanged.
