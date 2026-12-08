import { EngineError } from './errors.js'
import { assertNonNegativeInt, roundDivHalfAway } from './money.js'

/** 5000 milli-stars = 5.000 stars. */
export const MILLI_STARS_SCALE = 1000

export interface PersonRating {
  reviewCount: number
  /** Ignored while the person is New. */
  averageMilliStars: number | null
}

export interface RatingState {
  status: 'new' | 'rated'
  /** Null while New. Not shown and not used. */
  averageMilliStars: number | null
}

export function ratingState(person: PersonRating, minimumReviews: number): RatingState {
  assertNonNegativeInt(person.reviewCount, 'reviewCount')
  if (minimumReviews < 1) throw new EngineError('BAD_CONFIG', 'minimum reviews must be at least 1')
  if (person.reviewCount < minimumReviews) return { status: 'new', averageMilliStars: null }
  if (person.averageMilliStars === null) {
    throw new EngineError('BAD_INPUT', 'a rated person needs an average')
  }
  assertNonNegativeInt(person.averageMilliStars, 'averageMilliStars')
  return { status: 'rated', averageMilliStars: person.averageMilliStars }
}

export interface Vehicle {
  make: string
  model: string
  seats: number
}

export interface MatchCandidate {
  driverId: string
  vehicle: Vehicle
  pickupSeconds: number
  dropoffSeconds: number
  /** True total, including a high-demand adjustment and operator lines. */
  totalFareCents: number
  rating: PersonRating
  /** Default for a driver who has not opted in is false. */
  acceptsStops: boolean
}

export type MatchMode = 'cheapest' | 'fastest_pickup' | 'earliest_dropoff' | 'best_match'

export interface MatchInput {
  mode: MatchMode
  candidates: readonly MatchCandidate[]
  rider: PersonRating
  minimumSeats: number
  /** Null means no pickup-time limit. */
  maxPickupSeconds: number | null
  /** Null means the rider set no minimum. New drivers still pass. */
  minimumDriverRatingMilliStars: number | null
  includeNewDrivers: boolean
  /** Null means the driver set no minimum. New riders still pass. */
  minimumRiderRatingMilliStars: number | null
  includeNewRiders: boolean
  minimumReviews: number
  bestMatchCentsPerSecondOfWait: number
  bestMatchCentsPerStarBelowFive: number
  /** When true, drivers who do not accept stops are left off the list. */
  requiresStops: boolean
}

export interface ListedOption {
  driverId: string
  make: string
  model: string
  seats: number
  pickupSeconds: number
  dropoffSeconds: number
  totalFareCents: number
  ratingStatus: 'new' | 'rated'
  /** Null when the driver is New. */
  averageMilliStars: number | null
  preselected: boolean
}

export interface MatchResult {
  /** Every candidate that passed both sides. The rider may pick any of them. */
  options: ListedOption[]
  preselectedDriverId: string | null
}

function passesRating(input: {
  person: PersonRating
  minimumMilliStars: number | null
  includeNew: boolean
  minimumReviews: number
}): boolean {
  const state = ratingState(input.person, input.minimumReviews)
  if (state.status === 'new') return input.includeNew
  if (input.minimumMilliStars === null) return true
  return (state.averageMilliStars ?? 0) >= input.minimumMilliStars
}

function score(option: MatchCandidate, input: MatchInput, state: RatingState): number {
  if (input.mode === 'cheapest') return option.totalFareCents
  if (input.mode === 'fastest_pickup') return option.pickupSeconds
  if (input.mode === 'earliest_dropoff') return option.dropoffSeconds
  let value = option.totalFareCents + option.pickupSeconds * input.bestMatchCentsPerSecondOfWait
  if (state.status === 'rated' && state.averageMilliStars !== null) {
    const below = Math.max(0, 5 * MILLI_STARS_SCALE - state.averageMilliStars)
    const penalty = Number(
      roundDivHalfAway(
        BigInt(below) * BigInt(input.bestMatchCentsPerStarBelowFive),
        BigInt(MILLI_STARS_SCALE),
      ),
    )
    value += penalty
  }
  return value
}

/**
 * Keep a driver only when they pass the rider's filters and the rider passes the driver's.
 * Sort the list and preselect the first. Make and model are display fields.
 */
export function matchDrivers(input: MatchInput): MatchResult {
  assertNonNegativeInt(input.minimumSeats, 'minimumSeats')
  if (input.maxPickupSeconds !== null) assertNonNegativeInt(input.maxPickupSeconds, 'maxPickupSeconds')
  const riderOk = passesRating({
    person: input.rider,
    minimumMilliStars: input.minimumRiderRatingMilliStars,
    includeNew: input.includeNewRiders,
    minimumReviews: input.minimumReviews,
  })
  if (!riderOk) return { options: [], preselectedDriverId: null }

  const listed: { option: ListedOption; sort: number }[] = []
  for (const candidate of input.candidates) {
    if (!candidate.driverId) throw new EngineError('BAD_INPUT', 'driver id is required')
    if (!candidate.vehicle.make || !candidate.vehicle.model) {
      throw new EngineError('BAD_INPUT', 'make and model are required display fields')
    }
    assertNonNegativeInt(candidate.vehicle.seats, 'seats')
    assertNonNegativeInt(candidate.pickupSeconds, 'pickupSeconds')
    assertNonNegativeInt(candidate.dropoffSeconds, 'dropoffSeconds')
    assertNonNegativeInt(candidate.totalFareCents, 'totalFareCents')
    if (candidate.vehicle.seats < input.minimumSeats) continue
    if (input.maxPickupSeconds !== null && candidate.pickupSeconds > input.maxPickupSeconds) continue
    if (input.requiresStops && !candidate.acceptsStops) continue
    const driverPasses = passesRating({
      person: candidate.rating,
      minimumMilliStars: input.minimumDriverRatingMilliStars,
      includeNew: input.includeNewDrivers,
      minimumReviews: input.minimumReviews,
    })
    if (!driverPasses) continue
    const state = ratingState(candidate.rating, input.minimumReviews)
    listed.push({
      sort: score(candidate, input, state),
      option: {
        driverId: candidate.driverId,
        make: candidate.vehicle.make,
        model: candidate.vehicle.model,
        seats: candidate.vehicle.seats,
        pickupSeconds: candidate.pickupSeconds,
        dropoffSeconds: candidate.dropoffSeconds,
        totalFareCents: candidate.totalFareCents,
        ratingStatus: state.status,
        averageMilliStars: state.averageMilliStars,
        preselected: false,
      },
    })
  }
  listed.sort((a, b) => a.sort - b.sort || (a.option.driverId < b.option.driverId ? -1 : a.option.driverId > b.option.driverId ? 1 : 0))
  const options = listed.map((row, index) => ({ ...row.option, preselected: index === 0 }))
  return {
    options,
    preselectedDriverId: options[0]?.driverId ?? null,
  }
}
