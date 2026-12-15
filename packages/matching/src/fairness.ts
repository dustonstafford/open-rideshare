import { MILLI_STARS_SCALE, roundDivHalfAway } from '@open-rideshare/engine'
import type { MatchingSettings } from './settings.js'
import type { FareOffer, MatchMode } from './types.js'

/**
 * Stable across one request, and not stable across requests.
 * Equal scores rotate which driver is listed first, so a tie does not
 * always go to the same driver id.
 */
export function fairnessKey(requestId: string, driverId: string): number {
  const text = `${requestId}\u0000${driverId}`
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

export function compareFair(requestId: string, leftDriverId: string, rightDriverId: string): number {
  const left = fairnessKey(requestId, leftDriverId)
  const right = fairnessKey(requestId, rightDriverId)
  if (left !== right) return left < right ? -1 : 1
  if (leftDriverId === rightDriverId) return 0
  return leftDriverId < rightDriverId ? -1 : 1
}

/**
 * Same weights as `matchDrivers` in the pricing engine.
 * A New driver is not scored on stars.
 */
export function offerScore(offer: FareOffer, mode: MatchMode, settings: MatchingSettings): number {
  if (mode === 'cheapest') return offer.totalFareCents
  if (mode === 'fastest_pickup') return offer.pickupSeconds
  if (mode === 'earliest_dropoff') return offer.dropoffSeconds
  let value = offer.totalFareCents + offer.pickupSeconds * settings.bestMatchCentsPerSecondOfWait
  if (offer.ratingStatus === 'rated' && offer.averageMilliStars !== null) {
    const below = Math.max(0, 5 * MILLI_STARS_SCALE - offer.averageMilliStars)
    const penalty = Number(
      roundDivHalfAway(
        BigInt(below) * BigInt(settings.bestMatchCentsPerStarBelowFive),
        BigInt(MILLI_STARS_SCALE),
      ),
    )
    value += penalty
  }
  return value
}
