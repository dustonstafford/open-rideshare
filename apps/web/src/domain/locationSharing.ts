export type TripLeg = 'to-pickup' | 'on-trip'

/**
 * The rider sees the driver while the car is coming and during the trip.
 * The rider's phone is shared only until pickup. After that the car's GPS
 * covers the trip.
 */
export function locationSharing(leg: TripLeg): { riderPhone: boolean; driver: boolean } {
  if (leg === 'to-pickup') return { riderPhone: true, driver: true }
  return { riderPhone: false, driver: true }
}
