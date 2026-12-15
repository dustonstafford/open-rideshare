import { describe, expect, it } from 'vitest'
import { MatchingError } from '../src/errors.js'
import { agreeToDriverless, autonomousDriver, directRequest, humanDriver, rider, world } from './harness.js'

function booked(kind: 'human' | 'autonomous') {
  const driver = kind === 'human' ? humanDriver('ada') : autonomousDriver('ada')
  const box = world({ drivers: [driver] })
  if (kind === 'autonomous') agreeToDriverless(box)
  const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
  const rideId = opened.ride.rideId
  box.session.pick(rideId, 'ada')
  return { box, rideId }
}

function inTheCar(kind: 'human' | 'autonomous') {
  const trip = booked(kind)
  trip.box.session.accept(trip.rideId)
  trip.box.session.markEnRoute(trip.rideId)
  trip.box.session.markArrived(trip.rideId, { atChosenPoint: true })
  trip.box.session.startTrip(trip.rideId)
  return trip
}

describe('driverless consent and cancel', () => {
  it('books a person without consent and blocks a self-driving car until the rider agrees', () => {
    const box = world({ drivers: [humanDriver('ada'), autonomousDriver('bot')] })
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    expect(() => box.session.pick(opened.ride.rideId, 'bot')).toThrow(MatchingError)
    expect(() => box.session.pick(opened.ride.rideId, 'bot')).toThrow(/driverless/)
    const person = box.session.pick(opened.ride.rideId, 'ada')
    expect(person.ride.phase).toBe('grace')
    expect(person.ride.vehicleKind).toBe('human')

    const later = world({ drivers: [autonomousDriver('bot')] })
    const second = later.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    agreeToDriverless(later)
    expect(later.session.pick(second.ride.rideId, 'bot').ride.phase).toBe('grace')
  })

  it('cancels a rider on a driverless trip under the same settlement as a human trip', () => {
    const humanBefore = booked('human')
    const carBefore = booked('autonomous')
    const humanCancel = humanBefore.box.session.riderCancel(humanBefore.rideId)
    const carCancel = carBefore.box.session.riderCancel(carBefore.rideId)
    expect(carCancel.ride.settlement?.totalCents).toBe(humanCancel.ride.settlement?.totalCents)
    expect(carCancel.ride.settlement?.totalCents).toBe(0)

    const humanIn = inTheCar('human')
    const carIn = inTheCar('autonomous')
    const humanFare = humanIn.box.session.riderCancel(humanIn.rideId)
    const carFare = carIn.box.session.riderCancel(carIn.rideId)
    expect(carFare.ride.settlement?.totalCents).toBe(humanFare.ride.settlement?.totalCents)
    expect(carFare.ride.settlement?.totalCents).toBeGreaterThan(0)
  })

  it('counts a fleet cancel after accept as one star, and a decline as none', () => {
    const box = world({ drivers: [autonomousDriver('bot')] })
    agreeToDriverless(box)
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const bookedRide = box.session.pick(opened.ride.rideId, 'bot')
    expect(bookedRide.ride.fleetCancelStars).toBeNull()
    box.session.accept(bookedRide.ride.rideId)
    const cancelled = box.session.driverCancel(bookedRide.ride.rideId)
    expect(cancelled.ride.phase).toBe('driver_cancelled')
    expect(cancelled.ride.fleetCancelStars).toBe(1)
    expect(cancelled.ride.fleetId).toBe('fleet-a')
    expect(cancelled.ride.settlement?.totalCents).toBe(0)

    const declined = world({ drivers: [autonomousDriver('bot')] })
    agreeToDriverless(declined)
    const offer = declined.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    declined.session.pick(offer.ride.rideId, 'bot')
    const back = declined.session.decline(offer.ride.rideId)
    expect(back.ride.fleetCancelStars).toBeNull()
    expect(back.ride.phase).toBe('unmatched')

    const human = booked('human')
    human.box.session.accept(human.rideId)
    expect(human.box.session.driverCancel(human.rideId).ride.fleetCancelStars).toBeNull()
  })
})
