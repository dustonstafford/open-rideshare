import { vehicleMatchesWav, type VehicleAccess } from './vehicle'

export type MatchMode = 'cheapest' | 'quickest' | 'best'

/**
 * Operator records for one driver.
 * A region may show them on the fare list. They do not change the fare or block the driver.
 */
export interface OperatorChecks {
  backgroundCheckOnFile: boolean
  vehicleInspectionOnFile: boolean
}

export interface RideOption {
  id: string
  totalCents: number
  firstName: string
  make: string
  model: string
  seats: number
  /** Star average. Hidden on the list when the driver is still new. */
  rating: number
  reviewCount: number
  minutesUntilPickup: number
  pickupAt: string
  rideMinutes: number
  dropoffAt: string
  /** Kept on the option so a region label can read it. The us-ca list does not render it. */
  operatorChecks: OperatorChecks
}

export interface RideCandidate extends RideOption, VehicleAccess {}

export interface RideListFilters {
  mode: MatchMode
  maxPickupMinutes: number
  minSeats: number
  /** Null means any rating. */
  minRating: number | null
  includeNewDrivers: boolean
  /** Star average replaces the New badge once a driver reaches this many reviews. */
  reviewsBeforeRated: number
  /** When on, the list includes only vehicles with a verified ramp or lift. */
  wheelchairAccessibleOnly: boolean
}

export const RATING_FILTERS: { label: string; value: number | null }[] = [
  { label: 'Any', value: null },
  { label: '4.0+', value: 4 },
  { label: '4.5+', value: 4.5 },
  { label: '4.8+', value: 4.8 },
]

const VIEW_KEYS = [
  'id',
  'totalCents',
  'firstName',
  'make',
  'model',
  'seats',
  'rating',
  'reviewCount',
  'minutesUntilPickup',
  'pickupAt',
  'rideMinutes',
  'dropoffAt',
  'operatorChecks',
] as const

export function showsNewBadge(reviewCount: number, reviewsBeforeRated: number): boolean {
  return reviewCount < reviewsBeforeRated
}

export function toRideOption(candidate: RideCandidate): RideOption {
  return {
    id: candidate.id,
    totalCents: candidate.totalCents,
    firstName: candidate.firstName,
    make: candidate.make,
    model: candidate.model,
    seats: candidate.seats,
    rating: candidate.rating,
    reviewCount: candidate.reviewCount,
    minutesUntilPickup: candidate.minutesUntilPickup,
    pickupAt: candidate.pickupAt,
    rideMinutes: candidate.rideMinutes,
    dropoffAt: candidate.dropoffAt,
    operatorChecks: candidate.operatorChecks,
  }
}

export function isFareRow(option: RideOption): boolean {
  const keys = Object.keys(option).sort()
  return JSON.stringify(keys) === JSON.stringify([...VIEW_KEYS].sort())
}

function allowed(option: RideCandidate, filters: RideListFilters): boolean {
  if (!vehicleMatchesWav(option, filters.wheelchairAccessibleOnly)) return false
  if (option.minutesUntilPickup > filters.maxPickupMinutes) return false
  if (option.seats < filters.minSeats) return false
  const isNew = showsNewBadge(option.reviewCount, filters.reviewsBeforeRated)
  if (isNew) return filters.includeNewDrivers
  if (filters.minRating != null && option.rating < filters.minRating) return false
  return true
}

/** Filtered fares, sorted by the matching mode. The first row is the preselected fare. */
export function listRides(options: RideCandidate[], filters: RideListFilters): RideCandidate[] {
  const pool = options.filter((option) => allowed(option, filters))
  const fareScale = Math.max(...pool.map((option) => option.totalCents), 1)
  const waitScale = Math.max(filters.maxPickupMinutes, 1)
  const score = (option: RideCandidate) => option.totalCents / fareScale + option.minutesUntilPickup / waitScale
  return pool.sort((a, b) => {
    if (filters.mode === 'cheapest') {
      return a.totalCents - b.totalCents || a.minutesUntilPickup - b.minutesUntilPickup
    }
    if (filters.mode === 'quickest') {
      return a.minutesUntilPickup - b.minutesUntilPickup || a.totalCents - b.totalCents
    }
    return score(a) - score(b) || a.totalCents - b.totalCents
  })
}

export function defaultFilters(input: {
  maxPickupMinutes: number
  reviewsBeforeRated: number
}): RideListFilters {
  return {
    mode: 'cheapest',
    maxPickupMinutes: input.maxPickupMinutes,
    minSeats: 1,
    minRating: null,
    includeNewDrivers: true,
    reviewsBeforeRated: input.reviewsBeforeRated,
    wheelchairAccessibleOnly: false,
  }
}
