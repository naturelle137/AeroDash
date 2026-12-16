/**
 * Deterministic conflict resolution for synchronised aircraft records. Pure: the outcome depends
 * only on the arguments, never on clocks, device ids or arrival order, so every device and the
 * server reach the same result and the rule that fired can be reported.
 */

export type SyncScope = 'personal' | 'organization'

/** A record as plain JSON; `null` is a deletion marker. */
export type SyncRecord = Readonly<Record<string, unknown>> | null

export type ConflictRule =
  | 'identical'
  | 'organization-wins'
  | 'delete-vs-edit-keeps-edit'
  | 'field-merge'

export interface ConflictInput {
  scope: SyncScope
  /** The last state both sides agreed on; null when the record is new on both sides. */
  base: SyncRecord
  local: SyncRecord
  remote: SyncRecord
}

export interface ConflictResolution {
  rule: ConflictRule
  /** The record both sides should hold afterwards; null deletes it. */
  result: SyncRecord
  /** True when the local change was overruled or fields collided; the pilot is told. */
  conflict: boolean
  /** Top-level fields changed on both sides to different values (remote value kept). */
  conflictingFields: readonly string[]
}

/** Key-order independent structural equality for JSON values. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => jsonEqual(v, b[i]))
  const ao = a as Record<string, unknown>
  const bo = b as Record<string, unknown>
  const keys = new Set([...Object.keys(ao), ...Object.keys(bo)])
  for (const k of keys) {
    if (!jsonEqual(ao[k], bo[k])) return false
  }
  return true
}

export function resolveConflict({ scope, base, local, remote }: ConflictInput): ConflictResolution {
  if (jsonEqual(local, remote)) return { rule: 'identical', result: remote, conflict: false, conflictingFields: [] }

  // The organization copy is authoritative: partial merges of weighing or envelope data are never
  // synthesised for a shared aircraft.
  if (scope === 'organization') return { rule: 'organization-wins', result: remote, conflict: true, conflictingFields: [] }

  // One side deleted while the other edited: the edit survives, so no data is lost silently.
  if (local === null || remote === null) {
    const edited = local === null ? remote : local
    const untouched = jsonEqual(edited, base)
    // A deletion against an unchanged record is not a conflict: the deletion wins.
    if (untouched) return { rule: 'identical', result: null, conflict: false, conflictingFields: [] }
    return { rule: 'delete-vs-edit-keeps-edit', result: edited, conflict: true, conflictingFields: [] }
  }

  const baseObj = base ?? {}
  const result: Record<string, unknown> = {}
  const conflicting: string[] = []
  const keys = [...new Set([...Object.keys(baseObj), ...Object.keys(local), ...Object.keys(remote)])].sort()
  for (const key of keys) {
    const localChanged = !jsonEqual(local[key], baseObj[key])
    const remoteChanged = !jsonEqual(remote[key], baseObj[key])
    let chosen: unknown
    if (localChanged && !remoteChanged) chosen = local[key]
    else {
      chosen = remote[key]
      if (localChanged && remoteChanged && !jsonEqual(local[key], remote[key])) conflicting.push(key)
    }
    if (chosen !== undefined) result[key] = chosen
  }
  return { rule: 'field-merge', result, conflict: conflicting.length > 0, conflictingFields: conflicting }
}
