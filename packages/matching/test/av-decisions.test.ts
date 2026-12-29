import { describe, expect, it } from 'vitest'
import { memoryCarLock } from '../src/cars.js'
import { agreeToDriverless, autonomousDriver, directRequest, humanDriver, rider, world } from './harness.js'

describe('vehicle filter', () => {
  it('defaults to any and can keep only humans or only self-driving cars', () => {
    const drivers = [humanDriver('ada'), autonomousDriver('bot')]
    const any = world({ drivers })
    const opened = any.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    expect(opened.ride.offers.map((offer) => offer.vehicleKind).sort()).toEqual(['autonomous', 'human'])

    const humans = world({ drivers })
    const humanOnly = humans.session.openRequest({
      operatorId: 'city',
      rider,
      request: directRequest({ vehiclePreference: 'human' }),
    })
    expect(humanOnly.ride.offers.map((offer) => offer.vehicleKind)).toEqual(['human'])

    const cars = world({ drivers })
    const selfDriving = cars.session.openRequest({
      operatorId: 'city',
      rider,
      request: directRequest({ vehiclePreference: 'autonomous' }),
    })
    expect(selfDriving.ride.offers.map((offer) => offer.vehicleKind)).toEqual(['autonomous'])

    const legacy = world({ drivers })
    const hidden = legacy.session.openRequest({
      operatorId: 'city',
      rider,
      request: directRequest({ excludeAutonomous: true }),
    })
    expect(hidden.ride.offers.map((offer) => offer.vehicleKind)).toEqual(['human'])
  })

  it('lists a human and a self-driving car by price, with no kind ahead of the other', () => {
    const cheapHuman = world({
      drivers: [
        humanDriver('ada', { perMileMicrocents: 40 * 1_000_000, perMinuteMicrocents: 10 * 1_000_000 }),
        autonomousDriver('bot', { perMileMicrocents: 200 * 1_000_000, perMinuteMicrocents: 80 * 1_000_000 }),
      ],
    })
    const humanFirst = cheapHuman.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    expect(humanFirst.ride.offers[0]?.vehicleKind).toBe('human')

    const cheapCar = world({
      drivers: [
        humanDriver('ada', { perMileMicrocents: 200 * 1_000_000, perMinuteMicrocents: 80 * 1_000_000 }),
        autonomousDriver('bot', { perMileMicrocents: 40 * 1_000_000, perMinuteMicrocents: 10 * 1_000_000 }),
      ],
    })
    const carFirst = cheapCar.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    expect(carFirst.ride.offers[0]?.vehicleKind).toBe('autonomous')
  })
})

describe('operator fee by vehicle kind', () => {
  it('charges the human fee on a self-driving trip until the operator changes it', () => {
    const shared = world({
      drivers: [autonomousDriver('bot')],
      settings: { humanOperatorFeeCents: 250, autonomousOperatorFeeCents: null },
    })
    const sharedOffer = shared.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    expect(sharedOffer.ride.offers[0]?.quote.lines.find((line) => line.id === 'operator-trip-fee')?.cents).toBe(250)

    const separate = world({
      drivers: [humanDriver('ada'), autonomousDriver('bot')],
      settings: { humanOperatorFeeCents: 250, autonomousOperatorFeeCents: 80 },
    })
    const offers = separate.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const human = offers.ride.offers.find((offer) => offer.vehicleKind === 'human')
    const car = offers.ride.offers.find((offer) => offer.vehicleKind === 'autonomous')
    expect(human?.quote.lines.find((line) => line.id === 'operator-trip-fee')?.cents).toBe(250)
    expect(car?.quote.lines.find((line) => line.id === 'operator-trip-fee')?.cents).toBe(80)
    expect(car && human ? human.totalFareCents - car.totalFareCents : 0).toBeGreaterThan(0)
  })
})

describe('one car, several operators', () => {
  it('refuses a second assignment of a car that is already booked', () => {
    const lock = memoryCarLock()
    const eastDriver = autonomousDriver('bot', { operatorId: 'east' })
    const westDriver = autonomousDriver('bot-west', {
      operatorId: 'west',
      fleetId: 'fleet-a',
      vehicle: {
        vehicleId: eastDriver.vehicle.vehicleId,
        vehicleKind: 'autonomous',
        fleetId: 'fleet-a',
        make: 'Open',
        model: 'Shuttle',
        seats: 4,
        wheelchairAccessibleVerified: false,
        carriesFoldingWheelchair: true,
      },
    })
    const east = world({ drivers: [eastDriver], cars: lock })
    const west = world({ drivers: [humanDriver('ada', { operatorId: 'west' }), westDriver], cars: lock })
    const westOpen = west.session.openRequest({ operatorId: 'west', rider, request: directRequest() })
    expect(westOpen.ride.offers.map((offer) => offer.driverId).sort()).toEqual(['ada', 'bot-west'])

    const eastOpen = east.session.openRequest({ operatorId: 'east', rider, request: directRequest() })
    agreeToDriverless(east)
    agreeToDriverless(west)
    const booked = east.session.pick(eastOpen.ride.rideId, 'bot')
    expect(booked.ride.phase).toBe('grace')
    expect(booked.ride.vehicleId).toBe(eastDriver.vehicle.vehicleId)

    const lost = west.session.pick(westOpen.ride.rideId, 'bot-west')
    expect(lost.ride.phase).toBe('offers_shown')
    expect(lost.ride.assignedDriverId).toBeNull()
    expect(lost.ride.offers.map((offer) => offer.driverId)).toEqual(['ada'])
    const whileHeld = west.session.openRequest({ operatorId: 'west', rider, request: directRequest() })
    expect(whileHeld.ride.offers.map((offer) => offer.driverId)).toEqual(['ada'])

    east.session.decline(booked.ride.rideId)
    const again = west.session.refreshOffers(westOpen.ride.rideId)
    expect(again.ride.offers.map((offer) => offer.driverId).sort()).toEqual(['ada', 'bot-west'])
    const taken = west.session.pick(again.ride.rideId, 'bot-west')
    expect(taken.ride.phase).toBe('grace')
    expect(taken.ride.vehicleId).toBe(eastDriver.vehicle.vehicleId)
  })

  it('refuses a second assignment of a human driver who is already booked', () => {
    const lock = memoryCarLock()
    const east = world({ drivers: [humanDriver('sam', { operatorId: 'east' })], cars: lock })
    const west = world({ drivers: [humanDriver('sam', { operatorId: 'west' })], cars: lock })
    const eastOpen = east.session.openRequest({ operatorId: 'east', rider, request: directRequest() })
    const westOpen = west.session.openRequest({ operatorId: 'west', rider, request: directRequest() })
    const booked = east.session.pick(eastOpen.ride.rideId, 'sam')
    expect(booked.ride.phase).toBe('grace')
    const lost = west.session.pick(westOpen.ride.rideId, 'sam')
    expect(lost.ride.assignedDriverId).toBeNull()
    expect(lost.ride.phase).toBe('unmatched')
    east.session.decline(booked.ride.rideId)
    const again = west.session.openRequest({ operatorId: 'west', rider, request: directRequest() })
    expect(again.ride.offers.map((offer) => offer.driverId)).toEqual(['sam'])
  })
})
