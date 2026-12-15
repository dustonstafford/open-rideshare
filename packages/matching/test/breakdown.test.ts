import { describe, expect, it } from 'vitest'
import { MatchingError } from '../src/errors.js'
import { shortestPickup } from '../src/replacement.js'
import { PICKUP, agreeToDriverless, autonomousDriver, directRequest, humanDriver, rider, world } from './harness.js'

const BREAKDOWN = { lat: 32.9, lng: -117.16 }

describe('shortest pickup', () => {
  const offers = [
    { driverId: 'far-cheap', vehicleKind: 'autonomous' as const, pickupSeconds: 400, totalFareCents: 900 },
    { driverId: 'near-human', vehicleKind: 'human' as const, pickupSeconds: 80, totalFareCents: 2200 },
    { driverId: 'near-car', vehicleKind: 'autonomous' as const, pickupSeconds: 50, totalFareCents: 3000 },
  ]

  it('keeps the soonest pickup, human or self-driving', () => {
    expect(shortestPickup(offers, 'any')?.driverId).toBe('near-car')
  })

  it('drops self-driving cars when the rider asked for a person', () => {
    expect(shortestPickup(offers, 'human')?.driverId).toBe('near-human')
  })

  it('drops human drivers when the rider asked for a self-driving car', () => {
    expect(shortestPickup(offers, 'autonomous')?.driverId).toBe('near-car')
  })
})

describe('self-driving breakdown', () => {
  function fleetWorld(preference?: 'any' | 'human' | 'autonomous') {
    const box = world({
      drivers: [
        autonomousDriver('bot', { location: { lat: 32.721, lng: -117.161, observedAtMs: 1_700_000_000_000 } }),
        humanDriver('ada', {
          perMileMicrocents: 400 * 1_000_000,
          perMinuteMicrocents: 80 * 1_000_000,
          location: { lat: 32.901, lng: -117.16, observedAtMs: 1_700_000_000_000 },
        }),
        autonomousDriver('car', {
          fleetId: 'fleet-b',
          perMileMicrocents: 20 * 1_000_000,
          perMinuteMicrocents: 5 * 1_000_000,
          location: { lat: 32.95, lng: -117.16, observedAtMs: 1_700_000_000_000 },
          vehicle: { vehicleId: 'veh-car', fleetId: 'fleet-b', vehicleKind: 'autonomous', make: 'Open', model: 'Shuttle', seats: 4, wheelchairAccessibleVerified: false, carriesFoldingWheelchair: true },
        }),
      ],
      settings: { humanOperatorFeeCents: 40, autonomousOperatorFeeCents: 15, maxLocationAgeSeconds: 10_000 },
    })
    const opened = box.session.openRequest({
      operatorId: 'city',
      rider,
      request: directRequest(preference ? { vehiclePreference: preference } : {}),
    })
    agreeToDriverless(box)
    const picked = box.session.pick(opened.ride.rideId, 'bot')
    box.session.accept(picked.ride.rideId)
    box.session.markArrived(picked.ride.rideId, { atChosenPoint: true })
    box.session.startTrip(picked.ride.rideId)
    return box
  }

  it('charges the rider nothing and books the soonest pickup against the fleet', () => {
    const box = fleetWorld()
    const fault = box.session.vehicleFault('tride-1', BREAKDOWN)
    expect(fault.ride.phase).toBe('vehicle_fault')
    expect(fault.ride.riderChargeCents).toBe(0)
    expect(fault.ride.breakdown?.fleetId).toBe('fleet-a')
    expect(fault.replacement?.assignedDriverId).toBe('ada')
    expect(fault.ride.breakdown?.fleetReplacementCents).toBe(fault.replacement?.lockedTotalCents)
    expect(fault.ride.breakdown?.fleetReplacementCents).toBeGreaterThan(0)
    expect(fault.replacement?.paidByFleetId).toBe('fleet-a')
    expect(fault.replacement?.replacesRideId).toBe(fault.ride.rideId)
    expect(box.store.getDriver('bot')?.availability).toBe('offline')
    expect(box.ends.some((notice) => notice.outcome === 'vehicle_fault')).toBe(true)

    const replacementId = fault.replacement?.rideId
    if (!replacementId) throw new Error('no replacement')
    box.session.accept(replacementId)
    box.session.markArrived(replacementId, { atChosenPoint: true })
    box.session.startTrip(replacementId)
    const done = box.session.complete(replacementId)
    expect(done.ride.riderChargeCents).toBe(0)
    expect(done.ride.collection).toMatchObject({
      payee: 'driver',
      operatorFeeCents: 40,
      payout: 'on_payment',
      payeeCents: (done.ride.collection?.collectedCents ?? 0) - 40,
    })
  })

  it('keeps a farther self-driving car when the rider asked for one', () => {
    const box = fleetWorld('autonomous')
    const fault = box.session.vehicleFault('tride-1', BREAKDOWN)
    expect(fault.replacement?.assignedDriverId).toBe('car')
    expect(fault.replacement?.vehicleKind).toBe('autonomous')
    expect(fault.ride.breakdown?.fleetId).toBe('fleet-a')
  })

  it('uses the saved human-only filter on the replacement search', () => {
    const box = world({
      drivers: [
        autonomousDriver('bot', { location: { lat: 32.721, lng: -117.161, observedAtMs: 1_700_000_000_000 } }),
        autonomousDriver('close-car', {
          fleetId: 'fleet-b',
          location: { lat: 32.9001, lng: -117.16, observedAtMs: 1_700_000_000_000 },
          vehicle: {
            vehicleId: 'veh-close',
            fleetId: 'fleet-b',
            vehicleKind: 'autonomous',
            make: 'Open',
            model: 'Shuttle',
            seats: 4,
            wheelchairAccessibleVerified: false,
            carriesFoldingWheelchair: true,
          },
        }),
        humanDriver('ada', { location: { lat: 32.91, lng: -117.16, observedAtMs: 1_700_000_000_000 } }),
      ],
      settings: { maxLocationAgeSeconds: 10_000 },
    })
    const opened = box.session.openRequest({
      operatorId: 'city',
      rider,
      request: directRequest({ vehiclePreference: 'any' }),
    })
    agreeToDriverless(box)
    const picked = box.session.pick(opened.ride.rideId, 'bot')
    const stored = box.store.getRide(picked.ride.rideId)
    if (!stored) throw new Error('missing ride')
    stored.request.vehiclePreference = 'human'
    box.store.saveRide(stored)
    box.session.accept(picked.ride.rideId)
    box.session.markArrived(picked.ride.rideId, { atChosenPoint: true })
    box.session.startTrip(picked.ride.rideId)
    const fault = box.session.vehicleFault(picked.ride.rideId, BREAKDOWN)
    expect(fault.replacement?.assignedDriverId).toBe('ada')
  })

  it('records no replacement cost when nobody else is available', () => {
    const box = world({
      drivers: [autonomousDriver('bot')],
      settings: { maxLocationAgeSeconds: 10_000 },
    })
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    agreeToDriverless(box)
    const picked = box.session.pick(opened.ride.rideId, 'bot')
    box.session.accept(picked.ride.rideId)
    box.session.startTrip(box.session.markArrived(picked.ride.rideId, { atChosenPoint: true }).ride.rideId)
    const fault = box.session.vehicleFault(picked.ride.rideId, BREAKDOWN)
    expect(fault.replacement).toBeNull()
    expect(fault.ride.riderChargeCents).toBe(0)
    expect(fault.ride.breakdown?.fleetReplacementCents).toBe(0)
  })

  it('does not replace a human trip this way', () => {
    const box = world({ drivers: [humanDriver('ada')], settings: { maxLocationAgeSeconds: 10_000 } })
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const picked = box.session.pick(opened.ride.rideId, 'ada')
    box.session.accept(picked.ride.rideId)
    box.session.startTrip(box.session.markArrived(picked.ride.rideId, { atChosenPoint: true }).ride.rideId)
    expect(() => box.session.vehicleFault(picked.ride.rideId, BREAKDOWN)).toThrow(MatchingError)
  })
})

describe('payout on payment', () => {
  it('pays the fleet the fare minus the self-driving fee, and a driver the fare minus the human fee', () => {
    const box = world({
      drivers: [humanDriver('ada'), autonomousDriver('bot')],
      settings: { humanOperatorFeeCents: 40, autonomousOperatorFeeCents: 15, maxLocationAgeSeconds: 10_000 },
    })
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    agreeToDriverless(box)
    const car = box.session.pick(opened.ride.rideId, 'bot')
    box.session.accept(car.ride.rideId)
    box.session.markArrived(car.ride.rideId, { atChosenPoint: true })
    box.session.startTrip(car.ride.rideId)
    const finished = box.session.complete(car.ride.rideId)
    expect(finished.ride.collection).toMatchObject({
      payee: 'fleet',
      operatorFeeCents: 15,
      payout: 'on_payment',
    })
    expect(finished.ride.riderChargeCents).toBe(finished.ride.collection?.collectedCents)
    expect(finished.ride.collection?.payeeCents).toBe((finished.ride.collection?.collectedCents ?? 0) - 15)

    const again = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const person = box.session.pick(again.ride.rideId, 'ada')
    box.session.accept(person.ride.rideId)
    box.session.markArrived(person.ride.rideId, { atChosenPoint: true })
    box.session.startTrip(person.ride.rideId)
    const humanDone = box.session.complete(person.ride.rideId)
    expect(humanDone.ride.collection).toMatchObject({ payee: 'driver', operatorFeeCents: 40, payout: 'on_payment' })
    expect(humanDone.ride.collection?.payeeCents).toBe((humanDone.ride.collection?.collectedCents ?? 0) - 40)
  })
})
