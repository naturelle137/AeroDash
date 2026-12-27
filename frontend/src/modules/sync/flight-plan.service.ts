import { FlightPlanDataSchema, FLIGHT_PLAN_DATA_VERSION, FlightPlanNameSchema, type FlightPlanData } from '@aerodash/schema/flight-plan'
import { HandoverFileSchema, type HandoverFile } from '@/core/domain/handover.schema'
import { canonicalJson, reviewedProfile } from '@/core/logic/training-review'
import { handoverMismatch } from '@/core/logic/handover'
import { sha256Hex } from '@/modules/training/signing'
import { useAuthStore } from './auth.store'
import { LocalizedError, coreMessageText, textOf } from '@/shared/i18n/localized'
import type { MessageKey, MessageParams } from '@/shared/i18n/catalogue'

export type { FlightPlanData }

/** A saved plan as the API returns it. The payload is validated before it is used for anything. */
export interface FlightPlanRecord {
  id: string
  aircraftId: string
  name: string
  createdAt: string
  updatedAt: string
  data: unknown
}

export class FlightPlanError extends LocalizedError {
  constructor(
    public readonly code: string,
    key: MessageKey,
    params?: MessageParams,
  ) {
    super(key, params)
    this.name = 'FlightPlanError'
  }
}

const MESSAGES: Record<string, MessageKey> = {
  invalid_request: 'svc.plan.notAccepted',
  unknown_aircraft: 'svc.plan.aircraftGone',
  not_found: 'svc.plan.gone',
  forbidden: 'svc.plan.forbidden',
  offline: 'svc.plan.offline',
  unavailable: 'svc.plan.unreachable',
}

function failure(status: number, data: unknown): FlightPlanError {
  const raw = (data as { error?: unknown } | null)?.error
  const code = typeof raw === 'string' && raw in MESSAGES ? raw : status === 403 ? 'forbidden' : 'unavailable'
  return new FlightPlanError(code, MESSAGES[code]!)
}

const isOffline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false

async function call(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
  if (isOffline()) throw new FlightPlanError('offline', MESSAGES['offline']!)
  try {
    return await useAuthStore().apiCall(method, path, body)
  } catch {
    const code = isOffline() ? 'offline' : 'unavailable'
    throw new FlightPlanError(code, MESSAGES[code]!)
  }
}

const base = (workspaceId: string) => `/workspaces/${encodeURIComponent(workspaceId)}/flight-plans`

/** Fingerprint of everything in the aircraft profile that feeds a calculation, so a later change is detectable. */
export const profileDigest = (profile: object): Promise<string> => sha256Hex(canonicalJson(reviewedProfile(profile)))

/** The payload with its entries typed by the canonical input schema. */
export type ValidPlanData = Omit<FlightPlanData, 'entries'> & { entries: HandoverFile['entries'] }
export type PlanContent = Pick<ValidPlanData, 'aircraft' | 'massBalance' | 'entries'>

/** Client-side validation against the shared envelope and the canonical entry schema before anything is sent. */
export async function buildPlanData(content: PlanContent, profile: object): Promise<ValidPlanData> {
  const data: ValidPlanData = { version: FLIGHT_PLAN_DATA_VERSION, profileDigest: await profileDigest(profile), ...content }
  const parsed = parsePlanData(data)
  if (!parsed.ok) throw new FlightPlanError('invalid_request', 'svc.plan.invalidEntries')
  return parsed.data
}

export type PlanParse = { ok: true; data: ValidPlanData } | { ok: false }

/** Untrusted payload from the server or the device: envelope first, then the same entry schema the handover file uses. */
export function parsePlanData(raw: unknown): PlanParse {
  const envelope = FlightPlanDataSchema.safeParse(raw)
  if (!envelope.success) return { ok: false }
  const entries = HandoverFileSchema.shape.entries.safeParse(envelope.data.entries)
  return entries.success ? { ok: true, data: { ...envelope.data, entries: entries.data } } : { ok: false }
}

export async function listPlans(workspaceId: string): Promise<FlightPlanRecord[]> {
  const { status, data } = await call('GET', base(workspaceId))
  if (status !== 200 || !Array.isArray(data)) throw failure(status, data)
  return data as FlightPlanRecord[]
}

export async function getPlan(workspaceId: string, id: string): Promise<FlightPlanRecord> {
  const { status, data } = await call('GET', `${base(workspaceId)}/${encodeURIComponent(id)}`)
  if (status !== 200 || !data) throw failure(status, data)
  return data as FlightPlanRecord
}

function checkedBody(aircraftId: string, name: string, data: FlightPlanData) {
  const trimmed = FlightPlanNameSchema.safeParse(name)
  if (!trimmed.success) throw new FlightPlanError('invalid_name', 'svc.plan.name')
  return { aircraftId, name: trimmed.data, data }
}

export async function createPlan(workspaceId: string, aircraftId: string, name: string, data: FlightPlanData): Promise<FlightPlanRecord> {
  const { status, data: out } = await call('POST', base(workspaceId), checkedBody(aircraftId, name, data))
  if (status !== 201) throw failure(status, out)
  return out as FlightPlanRecord
}

export async function updatePlan(workspaceId: string, id: string, aircraftId: string, name: string, data: FlightPlanData): Promise<FlightPlanRecord> {
  const { status, data: out } = await call('PUT', `${base(workspaceId)}/${encodeURIComponent(id)}`, checkedBody(aircraftId, name, data))
  if (status !== 200) throw failure(status, out)
  return out as FlightPlanRecord
}

export async function deletePlan(workspaceId: string, id: string): Promise<void> {
  const { status, data } = await call('DELETE', `${base(workspaceId)}/${encodeURIComponent(id)}`)
  if (status !== 204) throw failure(status, data)
}

export type ReopenCheck =
  | { kind: 'ok'; data: ValidPlanData }
  | { kind: 'changed'; data: ValidPlanData }
  | { kind: 'blocked'; reason: 'invalid' | 'aircraft-missing' | 'layout'; message: () => string }

/**
 * Decides whether a stored plan may be applied to the aircraft profile the device holds now.
 * Only entries are ever restored; every result is computed again from them. A missing aircraft or a
 * different loading layout blocks the opening, and a changed profile is reported, never hidden.
 */
export async function checkReopen(
  record: Pick<FlightPlanRecord, 'data'>,
  aircraft: { registration: string; stations: readonly { name: string; unit: string }[]; categories: readonly string[]; profile: object } | null,
): Promise<ReopenCheck> {
  const parsed = parsePlanData(record.data)
  if (!parsed.ok) return { kind: 'blocked', reason: 'invalid', message: () => textOf({ key: 'svc.plan.invalidStored' }) }
  if (!aircraft) {
    return { kind: 'blocked', reason: 'aircraft-missing', message: () => textOf({ key: 'svc.plan.aircraftMissing', params: { registration: parsed.data.aircraft.registration } }) }
  }
  const mismatch = handoverMismatch(parsed.data, aircraft)
  if (mismatch) return { kind: 'blocked', reason: 'layout', message: () => textOf({ key: 'svc.plan.notOpened', params: { reason: coreMessageText(mismatch) } }) }
  const same = (await profileDigest(aircraft.profile)) === parsed.data.profileDigest
  return same ? { kind: 'ok', data: parsed.data } : { kind: 'changed', data: parsed.data }
}
