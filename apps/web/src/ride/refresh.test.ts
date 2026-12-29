import { describe, expect, it } from 'vitest'
import { listRides, defaultFilters, type RideCandidate } from '../domain/match'
import { keepFareOrder } from './refresh'

function candidate(id: string, totalCents: number): RideCandidate {
  return {
    id,
    totalCents,
    firstName: id,
    make: 'Honda',
    model: 'Civic',
    seats: 4,
    rating: 4.9,
    reviewCount: 12,
    minutesUntilPickup: 5,
    pickupAt: '2026-12-08T23:00:00.000Z',
    rideMinutes: 12,
    dropoffAt: '2026-12-08T23:12:00.000Z',
    pickupGraceMinutes: 2,
    operatorChecks: { backgroundCheckOnFile: false, vehicleInspectionOnFile: false },
    wheelchairAccessible: false,
    wavVerified: false,
    carriesFoldingWheelchair: false,
  }
}

describe('fare refresh selection', () => {
  it('keeps the selected ride when that quote is still listed', () => {
    const filters = defaultFilters({ maxPickupMinutes: 15, reviewsBeforeRated: 5 })
    const first = [candidate('keep', 1800), candidate('other', 2200)]
    const selected = 'other'
    const refreshed = [candidate('other', 2200), candidate('keep', 1700)]
    const stillThere = listRides(refreshed, filters).some((option) => option.id === selected)
    expect(stillThere).toBe(true)
    expect(listRides(first, filters).some((option) => option.id === selected)).toBe(true)
  })

  it('keeps the previous order and appends a newly arrived ride', () => {
    const previous = [candidate('keep', 1800), candidate('other', 2200)]
    const next = [candidate('new', 1600), candidate('other', 2100), candidate('keep', 1700)]
    expect(keepFareOrder(previous, next).map((option) => option.id)).toEqual(['keep', 'other', 'new'])
  })
})
