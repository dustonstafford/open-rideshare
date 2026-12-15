import type { VehicleKind } from './types.js'

export type VehiclePreference = 'any' | 'human' | 'autonomous'

export interface PickupOffer {
  driverId: string
  vehicleKind: VehicleKind
  pickupSeconds: number
  totalFareCents: number
}

/**
 * Offers the rider's vehicle filter still allows, soonest pickup first.
 * The same pickup time keeps the lower fare, then the driver id.
 */
export function offersBySoonestPickup<T extends PickupOffer>(
  offers: readonly T[],
  preference: VehiclePreference,
): T[] {
  return offers
    .filter((offer) => {
      if (preference === 'human') return offer.vehicleKind === 'human'
      if (preference === 'autonomous') return offer.vehicleKind === 'autonomous'
      return true
    })
    .sort((a, b) => {
      if (a.pickupSeconds !== b.pickupSeconds) return a.pickupSeconds - b.pickupSeconds
      if (a.totalFareCents !== b.totalFareCents) return a.totalFareCents - b.totalFareCents
      if (a.driverId < b.driverId) return -1
      if (a.driverId > b.driverId) return 1
      return 0
    })
}

export function shortestPickup<T extends PickupOffer>(
  offers: readonly T[],
  preference: VehiclePreference,
): T | null {
  return offersBySoonestPickup(offers, preference)[0] ?? null
}
