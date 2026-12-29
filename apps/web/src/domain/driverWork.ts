import { showsNewRider } from '../engine/stub'

export interface RiderRequest {
  id: string
  riderName: string
  reviewCount: number
  rating: number
  pickupLabel: string
  dropoffLabel: string
  stops: string[]
  requestedWaitMinutes: number
  fareCents: number
  pickupMinutes: number
  latitude: number
  longitude: number
  /** Live trip status from the server. Demo samples leave this unset. */
  tripStatus?: string
}

export interface DriverFilters {
  minRiderRating: number | null
  includeNewRiders: boolean
  reviewsBeforeRated: number
  acceptStops: boolean
  /** Minutes the driver will wait at a stop. Null bills no wait. */
  maxWaitMinutes: number | null
}

export function defaultDriverFilters(reviewsBeforeRated: number): DriverFilters {
  return {
    minRiderRating: null,
    includeNewRiders: true,
    reviewsBeforeRated,
    acceptStops: false,
    maxWaitMinutes: 10,
  }
}

export function requestPasses(request: RiderRequest, filters: DriverFilters): boolean {
  const needsStop = request.stops.length > 0
  if (needsStop && !filters.acceptStops) return false
  if (needsStop && filters.maxWaitMinutes !== null && request.requestedWaitMinutes > filters.maxWaitMinutes) {
    return false
  }
  const isNew = showsNewRider(request.reviewCount, filters.reviewsBeforeRated)
  if (isNew) return filters.includeNewRiders
  if (filters.minRiderRating !== null && request.rating < filters.minRiderRating) return false
  return true
}

export interface SavedRide {
  id: string
  when: string
  pickupLabel: string
  dropoffLabel: string
  latitude: number
  longitude: number
}

export function dueSavedRides(rides: readonly SavedRide[], now: Date): SavedRide[] {
  const time = now.getTime()
  return rides.filter((ride) => new Date(ride.when).getTime() <= time)
}

/** Ignoring a reminder does not create a booking. */
export function ignoreSavedRide(rides: readonly SavedRide[], id: string): SavedRide[] {
  return rides.filter((ride) => ride.id !== id)
}
