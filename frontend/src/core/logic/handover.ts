import {
  CURRENT_HANDOVER_VERSION,
  HANDOVER_FORMAT,
  HandoverFileSchema,
  MAX_HANDOVER_BYTES,
  type HandoverFile,
} from '../domain/handover.schema'

export type HandoverParseResult =
  | { readonly ok: true; readonly file: HandoverFile }
  | { readonly ok: false; readonly error: string }

type HandoverContent = Pick<HandoverFile, 'aircraft' | 'massBalance' | 'entries'>

/** Serialise typed entries as an unreviewed, unsigned handover file. */
export function buildHandoverFile(content: HandoverContent, exportedAt: Date): string {
  const file: HandoverFile = {
    format: HANDOVER_FORMAT,
    version: CURRENT_HANDOVER_VERSION,
    exportedAt: exportedAt.toISOString(),
    review: 'unreviewed',
    ...content,
  }
  return JSON.stringify(file, null, 2)
}

/** Validate untrusted text; nothing is applied here. */
export function parseHandoverFile(text: string): HandoverParseResult {
  if (new TextEncoder().encode(text).byteLength > MAX_HANDOVER_BYTES) {
    return { ok: false, error: 'Handover file is larger than 256 KB.' }
  }
  let doc: unknown
  try { doc = JSON.parse(text) } catch { return { ok: false, error: 'Handover file is not valid JSON.' } }
  if (typeof doc === 'object' && doc !== null && (doc as { version?: unknown }).version !== undefined
      && (doc as { version?: unknown }).version !== CURRENT_HANDOVER_VERSION
      && (doc as { version?: unknown }).version !== 2) {
    return { ok: false, error: 'Handover file version is not supported by this build.' }
  }
  // Version 2 did not permit electric entries. Validate it before upgrading.
  if (typeof doc === 'object' && doc !== null && (doc as { version?: unknown }).version === 2) {
    const legacy = doc as Record<string, unknown>
    const entries = legacy.entries
    if (typeof entries !== 'object' || entries === null || 'electric' in entries)
      return { ok: false, error: 'Handover file is not a valid unreviewed AeroDash handover.' }
    doc = { ...legacy, version: CURRENT_HANDOVER_VERSION }
  }
  const parsed = HandoverFileSchema.safeParse(doc)
  return parsed.success
    ? { ok: true, file: parsed.data }
    : { ok: false, error: 'Handover file is not a valid unreviewed AeroDash handover.' }
}

/**
 * Null when the file belongs to the loaded aircraft; otherwise the reason it
 * must not be applied. Weights are matched by station, so the layout must be
 * identical to the one the file was written for.
 */
export function handoverMismatch(
  file: Pick<HandoverFile, 'aircraft' | 'massBalance'>,
  aircraft: { registration: string; stations: readonly { name: string; unit: string }[]; categories: readonly string[] },
): string | null {
  if (file.aircraft.registration.trim().toUpperCase() !== aircraft.registration.trim().toUpperCase()) {
    return `The file is for ${file.aircraft.registration}. Load that aircraft first.`
  }
  const stations = file.massBalance.stations
  if (stations.length !== aircraft.stations.length || stations.some((s, i) => s.name !== aircraft.stations[i]?.name || s.unit !== aircraft.stations[i]?.unit)) {
    return 'The loading stations differ from this device\'s profile of the aircraft; nothing was imported.'
  }
  if (!aircraft.categories.includes(file.massBalance.activeCategory)) {
    return 'The certification category in the file is not in this device\'s profile; nothing was imported.'
  }
  return null
}
