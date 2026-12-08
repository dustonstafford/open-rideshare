import { describe, expect, it } from 'vitest'
import { isFareRow, listRides, showsNewBadge, toRideOption, type RideCandidate, type RideListFilters } from './match'

function candidate(
  partial: Partial<RideCandidate> & Pick<RideCandidate, 'id' | 'totalCents' | 'minutesUntilPickup'>,
): RideCandidate {
  return {
    firstName: 'Ari',
    make: 'Test',
    model: 'Car',
    seats: 4,
    rating: 4.9,
    reviewCount: 20,
    pickupAt: '2026-12-08T23:00:00.000Z',
    rideMinutes: 12,
    dropoffAt: '2026-12-08T23:12:00.000Z',
    ...partial,
  }
}

const filters = (partial: Partial<RideListFilters> = {}): RideListFilters => ({
  mode: 'cheapest',
  maxPickupMinutes: 15,
  minSeats: 1,
  minRating: null,
  includeNewDrivers: true,
  reviewsBeforeRated: 5,
  ...partial,
})

const pool: RideCandidate[] = [
  candidate({ id: 'a', totalCents: 1000, minutesUntilPickup: 14, rating: 4.9 }),
  candidate({ id: 'b', totalCents: 3000, minutesUntilPickup: 3, rating: 4.8 }),
  candidate({ id: 'c', totalCents: 1400, minutesUntilPickup: 6, rating: 4.7 }),
  candidate({ id: 'far', totalCents: 500, minutesUntilPickup: 28, rating: 4.9 }),
  candidate({ id: 'new', totalCents: 900, minutesUntilPickup: 5, rating: 3.2, reviewCount: 2 }),
]

describe('fare list', () => {
  it('sorts by the matching mode and puts the top fare first', () => {
    expect(listRides(pool, filters({ mode: 'cheapest' }))[0]?.id).toBe('new')
    expect(listRides(pool, filters({ mode: 'quickest' }))[0]?.id).toBe('b')
    expect(listRides(pool, filters({ mode: 'best' }))[0]?.id).toBe('new')
    expect(listRides(pool, filters({ mode: 'cheapest', includeNewDrivers: false }))[0]?.id).toBe('a')
  })

  it('drops a pickup over the cap and a car without enough seats', () => {
    expect(listRides(pool, filters()).some((option) => option.id === 'far')).toBe(false)
    const tight = [
      ...pool,
      candidate({ id: 'tiny', totalCents: 400, minutesUntilPickup: 4, seats: 2 }),
    ]
    expect(listRides(tight, filters({ minSeats: 4 })).some((option) => option.id === 'tiny')).toBe(false)
    expect(listRides(tight, filters({ minSeats: 1 }))[0]?.id).toBe('tiny')
  })

  it('lets a new driver skip the star minimum only while include new drivers is on', () => {
    const rated = listRides(pool, filters({ minRating: 4.8, includeNewDrivers: true }))
    expect(rated.some((option) => option.id === 'new')).toBe(true)
    expect(rated.some((option) => option.id === 'c')).toBe(false)
    const hidden = listRides(pool, filters({ minRating: 4.8, includeNewDrivers: false }))
    expect(hidden.some((option) => option.id === 'new')).toBe(false)
    expect(hidden[0]?.id).toBe('a')
  })

  it('shows New below 5 reviews and the average from 5 up', () => {
    expect(showsNewBadge(4, 5)).toBe(true)
    expect(showsNewBadge(5, 5)).toBe(false)
  })

  it('keeps plate, tier, and the raw new flag off the fare row', () => {
    const view = toRideOption(pool[0])
    expect(isFareRow(view)).toBe(true)
    expect(view).not.toHaveProperty('plate')
    expect(view).not.toHaveProperty('isNew')
    expect(view).not.toHaveProperty('tier')
  })
})
