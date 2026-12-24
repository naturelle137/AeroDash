import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { ImportError, importProfileFromJson, validateImportFile } from './profile.import'
import { validateIcaoRegistration } from './profile.validator'

export const MAX_FLEET_IMPORT_BYTES = 5 * 1024 * 1024
export const MAX_FLEET_IMPORT_PROFILES = 100

export function validateFleetImportFile(file: File): void {
  validateImportFile(file, MAX_FLEET_IMPORT_BYTES)
}

/** Shared by preview and the transaction, including rows unreadable by this build. */
export function assertNoRegistrationConflicts(
  incoming: readonly Pick<AircraftProfile, 'registration'>[],
  existing: readonly { registration?: unknown }[],
): void {
  const seen = new Set(existing.flatMap((p) =>
    typeof p.registration === 'string' ? [p.registration.trim().toUpperCase()] : [],
  ))
  for (const p of incoming) {
    if (!validateIcaoRegistration(p.registration)) {
      throw new ImportError('fleet.err.restore.invalidRegistration', { registration: p.registration })
    }
    const key = p.registration.trim().toUpperCase()
    if (seen.has(key)) {
      throw new ImportError('fleet.err.restore.conflict', { registration: p.registration })
    }
    seen.add(key)
  }
}

/** No writes: migrate every record before exposing a confirmable preview. */
export function previewFleetRestore(json: string): AircraftProfile[] {
  if (new TextEncoder().encode(json).byteLength > MAX_FLEET_IMPORT_BYTES) {
    throw new ImportError('fleet.err.restore.tooLarge')
  }
  let doc: unknown
  try { doc = JSON.parse(json) } catch (err) {
    throw new ImportError('fleet.err.restore.invalidJson', undefined, err)
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new ImportError('fleet.err.restore.envelope')
  }
  const envelope = doc as Record<string, unknown>
  if (envelope.exportSchemaVersion !== 1) {
    throw new ImportError('fleet.err.restore.version')
  }
  if (!Array.isArray(envelope.profiles) || !Number.isInteger(envelope.profileCount) ||
      (envelope.profileCount as number) < 1 ||
      (envelope.profileCount as number) > MAX_FLEET_IMPORT_PROFILES ||
      envelope.profiles.length !== envelope.profileCount) {
    throw new ImportError('fleet.err.restore.count')
  }
  if (typeof envelope.exportedAt !== 'string' || !Number.isFinite(Date.parse(envelope.exportedAt))) {
    throw new ImportError('fleet.err.restore.timestamp')
  }
  const profiles = envelope.profiles.map((p: unknown) => importProfileFromJson(JSON.stringify(p), { keepUnsupportedSourceUnit: true }))
  assertNoRegistrationConflicts(profiles, [])
  return profiles
}
