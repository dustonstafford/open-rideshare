import type { AppRole } from './roles'

/**
 * Row rules mirrored by supabase/migrations/20261208120000_app_roles.sql.
 * A driver may read their own rider rows when they switch back to riding.
 * A driver may not read another person's history, payment, saved places, or saved rides.
 * Offered trips are a column-limited view. Hotspots need 5 or more distinct live riders, or 5 or more distinct riders with a future saved ride.
 */
export type AccessTable =
  | 'saved_places'
  | 'saved_rides'
  | 'payments'
  | 'rider_history'
  | 'trip_offers'
  | 'driver_offers'
  | 'hotspots'
  | 'driver_earnings'
  | 'vehicles'

export type VehicleColumn = 'wheelchair_accessible' | 'wav_verified' | 'carries_folding_wheelchair'

export function canRead(input: {
  role: AppRole | 'fleet'
  table: AccessTable
  actorId: string
  ownerId?: string
  hotspotRiders?: number
  hotspotSavedRides?: number
}): boolean {
  const own = input.ownerId !== undefined && input.ownerId === input.actorId
  if (input.table === 'trip_offers') return false
  if (input.table === 'driver_offers') return input.role === 'driver'
  if (input.table === 'hotspots') {
    const visible = (input.hotspotRiders ?? 0) >= 5 || (input.hotspotSavedRides ?? 0) >= 5
    return (input.role === 'driver' || input.role === 'fleet') && visible
  }
  if (input.table === 'driver_earnings') return input.role === 'driver' && own
  if (input.table === 'vehicles') return input.role === 'driver' && own
  if (input.table === 'saved_places' || input.table === 'saved_rides' || input.table === 'payments' || input.table === 'rider_history') {
    return own && (input.role === 'rider' || input.role === 'pending_driver' || input.role === 'driver')
  }
  return false
}

/** A driver can edit their own claim and folding-wheelchair flag. Verification stays with the operator. */
export function canUpdateVehicle(input: {
  role: AppRole
  actorId: string
  ownerId: string
  column: VehicleColumn
}): boolean {
  if (input.role !== 'driver' || input.actorId !== input.ownerId) return false
  return input.column !== 'wav_verified'
}
