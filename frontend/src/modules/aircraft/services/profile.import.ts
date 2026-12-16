/**
 * Profile Import — parse and validate aircraft profiles from exchange files.
 * P2 Feature Module — uses AircraftProfileSchema for Zod validation.
 *
 * Safety contract:
 * - Imported profiles are always forced to status='draft' regardless of file content.
 * - On any error the fleet is NOT modified — ImportError is thrown instead.
 * - Round-trip fidelity: export JSON → parse → re-validate must produce identical data.
 *
 * Exchange-file envelope:
 * - New exports wrap the profile in
 *   `{ format: 'aerodash-aircraft', version: 1, profile: {...} }` so the file
 *   identifies its schema family up-front and a future schema bump can be
 *   detected before any field is parsed.
 * - Import accepts BOTH the envelope form (preferred, written by current
 *   builds) AND legacy bare-profile JSON (written by builds before this
 *   wrapper shipped, including AeroDash v0.3.0-alpha). The detector
 *   inspects the top-level keys to decide which shape is on disk.
 *
 * @see docs/requirements/aircraft_management.md REQ-AC-004
 */

import { v4 as uuidv4 } from 'uuid'
import { migrateProfileDocument, CURRENT_PROFILE_SCHEMA_VERSION, type ProfileMigrationOptions } from '@/core/logic/profile-migrations'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { checkExchangeSignature, signExchange, type SignatureCheck, type TrustedSigningKey } from '@/modules/sync/signed-exchange'


/**
 * Maximum accepted size (in bytes) for an aircraft exchange file.
 *
 * Real `.aerodash.json` profiles are a few kilobytes; the schema caps load
 * points at 20 and envelope points at 20, so even a maximal valid profile is
 * well under this bound. 256 KB leaves generous headroom for whitespace-pretty
 * JSON while preventing an attacker-supplied multi-megabyte file from being read
 * wholesale into memory via `File.text()`.
 */
export const MAX_IMPORT_FILE_BYTES = 256 * 1024 // 256 KB

/**
 * Magic `format` marker used in the exchange-file envelope. Distinguishes
 * an aerodash aircraft profile from any other JSON document the user might
 * point the import dialog at by accident.
 */
export const EXCHANGE_FORMAT = 'aerodash-aircraft' as const

/**
 * Current exchange-file envelope version.
 *
 * Bump in lockstep with the {@link AircraftProfileSchema}'s structural
 * version when adding new required fields. Reading code rejects envelopes
 * whose `version` is greater than this constant so a future profile cannot
 * be imported into an older build (PWA-cache rollback semantics).
 */
export const EXCHANGE_VERSION = 2 as const

/** Envelope shape that wraps an exported aircraft profile. */
export interface ExchangeEnvelope {
  readonly format: typeof EXCHANGE_FORMAT
  readonly version: number
  readonly profile: unknown
}

/**
 * Accepted MIME types for an aircraft exchange file. Browsers report `.json`
 * files as `application/json` (and historically `text/json`); some report an
 * empty string when the OS has no MIME mapping, which we tolerate provided the
 * extension and size checks pass — the JSON parser is the final structural gate.
 */
const ACCEPTED_MIME_TYPES = new Set(['application/json', 'text/json'])

/**
 * Error thrown when an import operation fails.
 * The fleet is guaranteed to be unmodified when this error is thrown.
 */
export class ImportError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message)
    this.name = 'ImportError'
  }
}

/**
 * Fail-closed pre-flight guard for an imported exchange file.
 *
 * Validates the file's size and content-type BEFORE any byte is read into memory
 * (`File.text()`), so a hostile oversized or spoofed payload is rejected early.
 *
 * Rejection rules:
 * - Empty file (0 bytes) → cannot be a valid profile.
 * - Size above {@link MAX_IMPORT_FILE_BYTES} → reject without reading.
 * - Reported MIME type not JSON AND extension not `.json` → reject. An empty
 *   reported type is tolerated only when the `.json` extension is present.
 *
 * @throws ImportError if the file fails any guard; the fleet is never modified.
 */
export function validateImportFile(file: File, maxBytes = MAX_IMPORT_FILE_BYTES): void {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new ImportError('Import failed: file is empty')
  }

  if (file.size > maxBytes) {
    const limitKb = Math.round(maxBytes / 1024)
    throw new ImportError(
      `Import failed: file is too large (max ${limitKb} KB).`,
    )
  }

  const type = file.type.toLowerCase()
  const hasJsonExtension = file.name.toLowerCase().endsWith('.json')
  const hasJsonMime = ACCEPTED_MIME_TYPES.has(type)

  // Accept when the MIME type is JSON, or when the browser reported no type but
  // the extension is `.json`. Reject any explicitly non-JSON MIME type.
  if (!hasJsonMime && !(type === '' && hasJsonExtension)) {
    throw new ImportError('Import failed: only .json exchange files are accepted')
  }

  if (!hasJsonExtension) {
    throw new ImportError('Import failed: only .json exchange files are accepted')
  }
}

/**
 * Identify whether a parsed JSON tree is the new envelope or a legacy
 * bare-profile document.
 *
 * The detector is intentionally conservative: a tree only counts as an
 * envelope when both the `format` marker and a numeric `version` are present.
 * Any other shape (including a tree that *looks* like an envelope but is
 * missing one of those keys) falls back to the legacy bare-profile path.
 */
export function isExchangeEnvelope(value: unknown): value is ExchangeEnvelope {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const obj = value as Record<string, unknown>
  if (obj.format !== EXCHANGE_FORMAT) return false
  if (typeof obj.version !== 'number') return false
  if (!Number.isInteger(obj.version) || obj.version <= 0) return false
  if (!('profile' in obj)) return false
  return true
}

/**
 * Parse and validate an aircraft profile from a JSON exchange file string.
 *
 * - Parses the JSON text.
 * - If the top-level shape is an {@link ExchangeEnvelope}, the envelope's
 *   `version` is checked against {@link EXCHANGE_VERSION} (a newer version
 *   is rejected — the user must update the app). The inner `profile` is
 *   then validated.
 * - Otherwise the entire tree is treated as a legacy bare-profile document
 *   (back-compat with older exports).
 * - Validates against AircraftProfileSchema.
 * - Forces status = 'draft' on the imported profile.
 * - Assigns a new UUID to prevent ID collisions with existing fleet entries.
 *
 * @throws ImportError if parsing or validation fails.
 */
export function importProfileFromJson(
  jsonText: string,
  options?: ProfileMigrationOptions,
): AircraftProfile {
  let parsed: unknown

  try {
    parsed = JSON.parse(jsonText)
  } catch (err) {
    throw new ImportError('Invalid JSON: could not parse exchange file', err)
  }

  let profileDoc: unknown
  if (isExchangeEnvelope(parsed)) {
    if (parsed.version > EXCHANGE_VERSION) {
      throw new ImportError(
        `Import failed: exchange file format version ${parsed.version} is newer than ` +
          `this build can read (max v${EXCHANGE_VERSION}). Update the app to import this profile.`,
      )
    }
    profileDoc = parsed.profile
  } else {
    // Legacy bare-profile JSON — accept for back-compat with older exports.
    profileDoc = parsed
  }

  const result = migrateProfileDocument(profileDoc, options)
  if (result.kind === 'unsupported-future-version') {
    throw new ImportError('Import failed: profile version is newer than this build. Update the app.')
  }
  if (result.kind === 'corrupt') {
    throw new ImportError(`Profile validation failed: ${result.reason}`)
  }
  // Imported source changes always need a new explicit review.
  return {
    ...result.profile,
    schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
    id: uuidv4(),
    status: 'draft',
    verification: undefined,
  }
}

/**
 * Options controlling what optional data an exported profile carries.
 */
export interface ExportProfileOptions {
  /**
   * Include the operating-cost fields (`costPerHour`, `fuelCostIncluded`) in
   * the exported file. Defaults to `false` so the default export carries no
   * operating-cost data (data minimisation — see {@link stripOperatingCost}).
   */
  readonly includeOperatingCost?: boolean
}

/**
 * Return a copy of the profile with the operating-cost fields removed.
 *
 * `costPerHour` is private financial data that is not needed to share or back
 * up an aircraft configuration, and a profile is frequently exchanged between
 * pilots or clubs. `fuelCostIncluded` is solely a qualifier of `costPerHour`
 * and is meaningless without it, so the two are stripped as a pair — the
 * data-minimisation control (REQ-AD-023, GDPR Art. 5(1)(c)).
 *
 * Both fields are optional in {@link AircraftProfile}, so the result remains a
 * valid profile that round-trips through {@link importProfileFromJson}.
 */
function stripOperatingCost(profile: AircraftProfile): AircraftProfile {
  const minimised: AircraftProfile = { ...profile }
  delete minimised.costPerHour
  delete minimised.fuelCostIncluded
  return minimised
}

/**
 * Export an AircraftProfile to a JSON string suitable for exchange.
 *
 * Emits the {@link ExchangeEnvelope} wrapper. The output is
 * a JSON object with three keys:
 *   - `format`: always `"aerodash-aircraft"` so the file self-identifies.
 *   - `version`: the {@link EXCHANGE_VERSION} number — older builds detect
 *     this and refuse the import rather than silently dropping new fields.
 *   - `profile`: the {@link AircraftProfile} aggregate.
 *
 * By default the operating-cost fields (`costPerHour`, `fuelCostIncluded`) are
 * excluded from the exported profile (data minimisation — REQ-AD-023). Pass
 * `{ includeOperatingCost: true }` to retain them.
 *
 * The exported string can be re-imported with {@link importProfileFromJson}.
 */
export function exportProfileToJson(
  profile: AircraftProfile,
  options: ExportProfileOptions = {},
): string {
  const profileForExport = options.includeOperatingCost ? profile : stripOperatingCost(profile)
  const envelope: ExchangeEnvelope = {
    format: EXCHANGE_FORMAT,
    version: EXCHANGE_VERSION,
    profile: profileForExport,
  }
  return JSON.stringify(envelope, null, 2)
}

/**
 * Build a safe filename for an aircraft exchange file.
 *
 * Produces `<sanitized-registration>.aerodash.json`. The registration is
 * stripped of any character outside `[A-Za-z0-9_-]` so the resulting name is
 * safe on every major filesystem. Falls back to `aircraft` when the
 * sanitised registration is empty.
 */
export function buildExchangeFilename(registration: string): string {
  const safe = registration.trim().replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '')
  const base = safe.length > 0 ? safe : 'aircraft'
  return `${base}.aerodash.json`
}

/**
 * Trigger a browser download of the aircraft profile as a `.aerodash.json`
 * exchange file. The emitted file is byte-for-byte compatible with
 * `importProfileFromJson` (round-trip safe).
 *
 * Operating-cost data is excluded by default (data minimisation — REQ-AD-023);
 * pass `{ includeOperatingCost: true }` to retain it.
 *
 * The download is performed via a transient `<a>` element with an object URL.
 * The object URL is revoked after the click to avoid memory leaks.
 */
export function downloadProfileAsJson(
  profile: AircraftProfile,
  options: ExportProfileOptions = {},
): void {
  const json = exportProfileToJson(profile, options)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = buildExchangeFilename(profile.registration)
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

export interface VerifiedImport {
  readonly profile: AircraftProfile
  readonly signature: SignatureCheck
}

/**
 * Import that authenticates the file's origin first. A signature that fails, or that no trusted
 * organization key vouches for, always refuses the file. An unsigned file is refused when
 * `requireSigned` is set (the verified flow) and otherwise imported like any local draft.
 * The result is a draft either way: a valid signature never marks a profile verified.
 */
export async function importVerifiedProfileFromJson(
  jsonText: string,
  trusted: readonly TrustedSigningKey[],
  requireSigned: boolean,
  options?: ProfileMigrationOptions,
): Promise<VerifiedImport> {
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch (err) {
    throw new ImportError('Invalid JSON: could not parse exchange file', err)
  }
  const signature = await checkExchangeSignature(parsed, trusted)
  if (signature.status === 'invalid') {
    throw new ImportError(`Import refused: the signature is invalid (${signature.reason}).`)
  }
  if (signature.status === 'untrusted') {
    throw new ImportError('Import refused: the file is signed by a key none of your organizations trusts.')
  }
  if (signature.status === 'unsigned' && requireSigned) {
    throw new ImportError('Import refused: the file is not signed by a trusted organization signer.')
  }
  return { profile: importProfileFromJson(jsonText, options), signature }
}

/** Exchange file with a detached signature by the caller's organization signing key. */
export async function exportSignedProfileToJson(
  profile: AircraftProfile,
  privateKey: CryptoKey,
  publicKey: string,
  options: ExportProfileOptions = {},
): Promise<string> {
  const envelope: ExchangeEnvelope = JSON.parse(exportProfileToJson(profile, options)) as ExchangeEnvelope
  return JSON.stringify(await signExchange(envelope, privateKey, publicKey), null, 2)
}
