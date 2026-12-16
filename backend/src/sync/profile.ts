import { AircraftProfileSchema } from '@aerodash/schema'
import type { SyncScope } from '@aerodash/schema/sync-conflict'

/**
 * Validates against the shared schema; id and ownerId are server-assigned so imported strings carry
 * no authority. Organization records never carry passenger names or operating costs. Personal
 * records keep them only because the owner's device opted in to sending them.
 */
export function normalizeProfile(body: unknown, id: string, workspaceId: string, scope: SyncScope | 'rest') {
  const parsed = AircraftProfileSchema.safeParse(body)
  if (!parsed.success) return null
  if (scope === 'personal') return { ...parsed.data, id, ownerId: workspaceId }
  const { passengerProfiles: _passengers, costPerHour: _cost, fuelCostIncluded: _fuelCost, ...shared } = parsed.data
  return { ...shared, passengerProfiles: [], id, ownerId: workspaceId }
}
