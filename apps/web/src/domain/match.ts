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
  /** Free minutes at the pickup before Pickup wait is billed. Riders see this before booking. */
  pickupGraceMinutes: number
  /** Kept on the option so a region label can read it. The us-ca list does not render it. */
  operatorChecks: OperatorChecks
  /** Operator line on this quote, in cents. Shown so the fee is not hidden. */
  operatorFeeCents?: number
  /** Driver line on this quote, in cents. */
  driverShareCents?: number
}

export type VehicleKind = 'human' | 'autonomous'

export interface RideCandidate extends RideOption, VehicleAccess {
  /** Absent means a human driver. The fare-list badge is read from this field. */
  vehicleKind?: VehicleKind
  /** Shown next to the Self-driving badge. Absent for a human driver. */
  fleetName?: string | null
  fleetId?: string | null
}

export type VehiclePreference = 'any' | 'human' | 'autonomous'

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
  /**
   * When true, autonomous cars are left off the list.
   * Ignored when vehiclePreference is set. Omitted or false keeps them shown.
   */
  hideAutonomous?: boolean
  /** Any, human only, or self-driving only. Default any. Wins over hideAutonomous. */
  vehiclePreference?: VehiclePreference
}

/** Badge text for an autonomous fare-list item. A human driver has none. */
export function autonomousBadge(option: { vehicleKind?: VehicleKind }): 'Self-driving' | null {
  return option.vehicleKind === 'autonomous' ? 'Self-driving' : null
}

export function vehiclePreferenceOf(filters: { vehiclePreference?: VehiclePreference; hideAutonomous?: boolean }): VehiclePreference {
  if (filters.vehiclePreference) return filters.vehiclePreference
  return filters.hideAutonomous ? 'human' : 'any'
}

/** Fleet name beside the badge. A human driver has none. */
export function fareListFleetName(option: { vehicleKind?: VehicleKind; fleetName?: string | null }): string | null {
  if (option.vehicleKind !== 'autonomous') return null
  const name = option.fleetName?.trim() ?? ''
  return name.length > 0 ? name : null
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
  'pickupGraceMinutes',
  'operatorChecks',
  'operatorFeeCents',
  'driverShareCents',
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
    pickupGraceMinutes: candidate.pickupGraceMinutes,
    operatorChecks: candidate.operatorChecks,
    operatorFeeCents: candidate.operatorFeeCents,
    driverShareCents: candidate.driverShareCents,
  }
}

export function isFareRow(option: RideOption): boolean {
  const keys = Object.keys(option).filter((key) => option[key as keyof RideOption] !== undefined).sort()
  const expected = VIEW_KEYS.filter((key) => option[key] !== undefined).sort()
  return JSON.stringify(keys) === JSON.stringify(expected)
}

function allowed(option: RideCandidate, filters: RideListFilters): boolean {
  const preference = vehiclePreferenceOf(filters)
  if (preference === 'human' && option.vehicleKind === 'autonomous') return false
  if (preference === 'autonomous' && option.vehicleKind !== 'autonomous') return false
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
    hideAutonomous: false,
    vehiclePreference: 'any',
  }
}
