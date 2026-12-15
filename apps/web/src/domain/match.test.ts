import { describe, expect, it } from 'vitest'
import {
  autonomousBadge,
  fareListFleetName,
  isFareRow,
  listRides,
  showsNewBadge,
  toRideOption,
  type RideCandidate,
  type RideListFilters,
} from './match'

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
    pickupGraceMinutes: 2,
    wheelchairAccessible: false,
    wavVerified: false,
    carriesFoldingWheelchair: true,
    operatorChecks: { backgroundCheckOnFile: false, vehicleInspectionOnFile: false },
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
  wheelchairAccessibleOnly: false,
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
    expect(view).not.toHaveProperty('wavVerified')
  })

  it('quotes a verified wheelchair-accessible vehicle only, at the same fare', () => {
    const wav = candidate({
      id: 'wav',
      totalCents: 1200,
      minutesUntilPickup: 4,
      wheelchairAccessible: true,
      wavVerified: true,
    })
    const pending = candidate({
      id: 'pending',
      totalCents: 800,
      minutesUntilPickup: 3,
      wheelchairAccessible: true,
      wavVerified: false,
    })
    const plain = candidate({ id: 'plain', totalCents: 900, minutesUntilPickup: 5 })
    const pool = [wav, pending, plain]
    expect(listRides(pool, filters({ wheelchairAccessibleOnly: true })).map((option) => option.id)).toEqual(['wav'])
    expect(listRides(pool, filters({ wheelchairAccessibleOnly: true }))[0]?.totalCents).toBe(1200)
    const open = listRides(pool, filters())
    expect(open.map((option) => option.id)).toEqual(['pending', 'plain', 'wav'])
  })

  it('shows autonomous cars by default and can hide them', () => {
    const mixed = [
      candidate({ id: 'human', totalCents: 1100, minutesUntilPickup: 4 }),
      candidate({
        id: 'av',
        totalCents: 900,
        minutesUntilPickup: 4,
        vehicleKind: 'autonomous',
        fleetName: 'Northline',
      }),
    ]
    const shown = listRides(mixed, filters())
    expect(shown.map((option) => option.id)).toEqual(['av', 'human'])
    expect(autonomousBadge(shown[0]!)).toBe('Self-driving')
    expect(fareListFleetName(shown[0]!)).toBe('Northline')
    expect(autonomousBadge(shown[1]!)).toBeNull()
    expect(fareListFleetName(shown[1]!)).toBeNull()
    expect(isFareRow(toRideOption(shown[0]!))).toBe(true)
    expect(listRides(mixed, filters({ hideAutonomous: true })).map((option) => option.id)).toEqual(['human'])
    expect(listRides(mixed, filters({ vehiclePreference: 'autonomous' })).map((option) => option.id)).toEqual(['av'])
    expect(listRides(mixed, filters({ vehiclePreference: 'any', hideAutonomous: true })).map((option) => option.id)).toEqual([
      'av',
      'human',
    ])
  })
})
