import { feeSplit } from './money.js'
import { haversineMeters, type LatLng } from './privacy.js'
import type { PublicFeeSchedule } from './discovery.js'

export interface PublishedRates {
  perMileCents: number
  perMinuteCents: number
  pickupEtaMinutes: number
  rating: number | null
  reviewCount: number
}

/**
 * A public quote from coarse points and published rates.
 * It does not look up a rider, a driver identity, or an exact address.
 */
export function estimatePublicFare(input: {
  pickup: LatLng
  dropoff: LatLng
  rates: PublishedRates
  fees: PublicFeeSchedule
}): { driverShareCents: number; operatorFeeCents: number; etaMinutes: number; priceCents: number } {
  const meters = haversineMeters(input.pickup, input.dropoff)
  const miles = meters / 1609.344
  const rideMinutes = Math.max(4, Math.round(miles * 3.2))
  const driverShareCents =
    Math.round(miles * input.rates.perMileCents) + rideMinutes * input.rates.perMinuteCents
  const marginCents = Math.round((driverShareCents * input.fees.marginPpm) / 1_000_000)
  const operatorFeeCents = input.fees.humanTripFeeCents + marginCents
  const split = feeSplit(Math.max(0, driverShareCents), Math.max(0, operatorFeeCents))
  return {
    driverShareCents: split.driverShareCents,
    operatorFeeCents: split.operatorFeeCents,
    etaMinutes: input.rates.pickupEtaMinutes,
    priceCents: split.priceCents,
  }
}
