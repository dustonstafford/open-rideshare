import { describe, expect, it } from 'vitest'
import { driverViewHasOnlyTripFields, driverVisibleRider } from './visibility'

describe('driver visible rider', () => {
  it('keeps first name, rating, pickup, and dropoff', () => {
    const view = driverVisibleRider({
      firstName: 'Alex',
      rating: 4.9,
      reviewCount: 22,
      pickupLabel: 'Little Italy',
      dropoffLabel: 'Balboa Park',
      reviewsBeforeRated: 5,
    })
    expect(view).toEqual({
      firstName: 'Alex',
      rating: 4.9,
      isNew: false,
      pickupLabel: 'Little Italy',
      dropoffLabel: 'Balboa Park',
    })
    expect(driverViewHasOnlyTripFields(view)).toBe(true)
    expect(view).not.toHaveProperty('email')
    expect(view).not.toHaveProperty('stops')
  })

  it('hides the star average for a new rider', () => {
    const view = driverVisibleRider({
      firstName: 'Jamie',
      rating: 3.4,
      reviewCount: 2,
      pickupLabel: 'North Park',
      dropoffLabel: 'Ocean Beach',
      reviewsBeforeRated: 5,
    })
    expect(view.isNew).toBe(true)
    expect(view.rating).toBeNull()
  })
})
