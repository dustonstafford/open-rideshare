import type { VehicleRecord, FleetRecord, VehicleKind } from './types.js'

/**
 * Shape the matching package was asked to grow.
 * `providerId` is the fleet when `vehicleKind` is `autonomous`, and null for a human driver.
 *
 * TODO(packages/matching): a parallel change adds `vehicleKind: 'human' | 'autonomous'`
 * and a provider hook on `packages/matching`. When that package is on main, replace
 * `toMatchingSupply` with a call into that hook. This package does not rank human drivers.
 */
export interface MatchingProviderHook {
  vehicleKind: VehicleKind
  providerId: string | null
}

export interface MatchingSupply extends MatchingProviderHook {
  vehicleId: string
  fleetName: string
  make: string
  model: string
  seats: number
  wheelchairAccessible: boolean
  wavVerified: boolean
  acceptsPets: boolean
  petFeeCents: number
  cleaningCapCents: number | null
  perMileMicrocents: number
  perMinuteMicrocents: number
  minimumFareCents: number | null
  pickupGraceMinutes: number
  maxExtraPickupWaitMinutes: number
  lng: number
  lat: number
}

export function toMatchingSupply(fleet: FleetRecord, vehicle: VehicleRecord): MatchingSupply | null {
  if (fleet.status !== 'approved' || !vehicle.online || vehicle.busy || !vehicle.rates || !vehicle.location) {
    return null
  }
  return {
    vehicleKind: 'autonomous',
    providerId: fleet.id,
    vehicleId: vehicle.id,
    fleetName: fleet.name,
    make: vehicle.make,
    model: vehicle.model,
    seats: vehicle.seats,
    wheelchairAccessible: vehicle.wheelchairAccessible,
    wavVerified: vehicle.wavVerified,
    acceptsPets: vehicle.petPolicy === 'pets_allowed',
    petFeeCents: vehicle.petFeeCents,
    cleaningCapCents: vehicle.cleaningCapCents,
    perMileMicrocents: vehicle.rates.perMileMicrocents,
    perMinuteMicrocents: vehicle.rates.perMinuteMicrocents,
    minimumFareCents: vehicle.rates.minimumFareCents,
    pickupGraceMinutes: vehicle.pickupGraceMinutes,
    maxExtraPickupWaitMinutes: vehicle.maxExtraPickupWaitMinutes,
    lng: vehicle.location.lng,
    lat: vehicle.location.lat,
  }
}
