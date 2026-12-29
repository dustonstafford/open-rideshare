export type TripLeg = 'to-pickup' | 'on-trip'

/**
 * From booking until pickup, the rider sees the driver's live location and the
 * rider's phone is shared with the driver. Sharing stops when the ride starts.
 */
export function locationSharing(leg: TripLeg): { riderPhone: boolean; driver: boolean } {
  if (leg === 'to-pickup') return { riderPhone: true, driver: true }
  return { riderPhone: false, driver: false }
}
