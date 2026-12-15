/**
 * Proposition 22 engaged time is for a human driver.
 * The same skip lives in `@open-rideshare/fleet-gateway` as `ridesForProposition22`,
 * which then calls the engine wage comparison. Human trips are not rewritten here.
 */
export type VehicleKind = 'human' | 'autonomous'

export function tripsForProposition22<T extends { vehicleKind: VehicleKind }>(trips: readonly T[]): T[] {
  return trips.filter((trip) => trip.vehicleKind === 'human')
}
