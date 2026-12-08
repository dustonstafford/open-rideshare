import { showsNewRider } from '../engine/stub'

/** What a driver may see about the rider on an offer or an active trip. */
export interface DriverVisibleRider {
  firstName: string
  rating: number | null
  isNew: boolean
  pickupLabel: string
  dropoffLabel: string
}

export function driverVisibleRider(input: {
  firstName: string
  rating: number
  reviewCount: number
  pickupLabel: string
  dropoffLabel: string
  reviewsBeforeRated: number
}): DriverVisibleRider {
  const isNew = showsNewRider(input.reviewCount, input.reviewsBeforeRated)
  return {
    firstName: input.firstName,
    rating: isNew ? null : input.rating,
    isNew,
    pickupLabel: input.pickupLabel,
    dropoffLabel: input.dropoffLabel,
  }
}

const driverKeys = new Set(['firstName', 'rating', 'isNew', 'pickupLabel', 'dropoffLabel'])

export function driverViewHasOnlyTripFields(view: DriverVisibleRider): boolean {
  return Object.keys(view).every((key) => driverKeys.has(key))
}
