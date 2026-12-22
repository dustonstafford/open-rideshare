import { describe, expect, it } from 'vitest'
import { memoryCarLock } from '../src/cars.js'
import { MatchingError } from '../src/errors.js'
import {
  T0,
  agreeToDriverless,
  autonomousDriver,
  directRequest,
  humanDriver,
  rider,
  world,
} from './harness.js'

describe('grace expiry races', () => {
  it('treats a late autonomous accept as a free decline', () => {
    const box = world({
      drivers: [autonomousDriver('bot'), humanDriver('ada')],
      settings: { maxLocationAgeSeconds: 10_000 },
    })
    agreeToDriverless(box)
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const booked = box.session.pick(opened.ride.rideId, 'bot')
    box.clock.set(booked.ride.graceEndsAtMs!)
    const ada = box.store.getDriver('ada')
    if (ada?.location) {
      ada.location = { ...ada.location, observedAtMs: box.clock.nowMs() }
      box.store.saveDriver(ada)
    }
    expect(() => box.session.accept(booked.ride.rideId)).toThrow(MatchingError)
    const ride = box.store.getRide(booked.ride.rideId)
    expect(ride?.phase).toBe('offers_shown')
    expect(ride?.assignedDriverId).toBeNull()
    expect(box.store.getDriver('bot')?.cancelsInARow).toBe(0)
  })

  it('turns a late human decline into a cancel outside the window', () => {
    const box = world({ drivers: [humanDriver('ada'), humanDriver('bea')] })
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const booked = box.session.pick(opened.ride.rideId, opened.ride.preselectedDriverId!)
    box.clock.set(booked.ride.graceEndsAtMs!)
    const late = box.session.decline(booked.ride.rideId)
    expect(late.ride.phase).toBe('driver_cancelled')
    expect(box.store.getDriver(booked.ride.assignedDriverId!)?.cancelsInARow).toBe(1)
  })

  it('does not charge the off-app cancel fee when the rider cancels inside grace', () => {
    const box = world({
      drivers: [humanDriver('ada')],
      settings: { offAppCancelFeeCents: 500 },
    })
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const booked = box.session.pick(opened.ride.rideId, 'ada')
    const cancelled = box.session.riderCancel(booked.ride.rideId, { offAppPatternFlagged: true })
    expect(cancelled.ride.phase).toBe('rider_cancelled')
    expect(cancelled.ride.settlement?.feeCents).toBe(0)
    expect(cancelled.ride.settlement?.totalCents).toBe(0)
  })

  it('does not charge the rider after a silent autonomous timeout', () => {
    const box = world({
      drivers: [autonomousDriver('bot'), humanDriver('ada')],
      settings: { maxLocationAgeSeconds: 10_000, offAppCancelFeeCents: 500 },
    })
    agreeToDriverless(box)
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const booked = box.session.pick(opened.ride.rideId, 'bot')
    box.clock.set(booked.ride.graceEndsAtMs!)
    const ada = box.store.getDriver('ada')
    if (ada?.location) {
      ada.location = { ...ada.location, observedAtMs: box.clock.nowMs() }
      box.store.saveDriver(ada)
    }
    const cancelled = box.session.riderCancel(booked.ride.rideId, { offAppPatternFlagged: true })
    expect(cancelled.ride.phase).toBe('offers_shown')
    expect(cancelled.ride.settlement).toBeNull()
  })
})

describe('car lock operator', () => {
  it('does not release another operator hold when the operator id is missing or different', () => {
    const lock = memoryCarLock()
    expect(lock.tryHold('fleet-a:veh-bot', { operatorId: 'east', rideId: 'ride-east' })).toBe(true)
    lock.release('fleet-a:veh-bot', 'ride-east', '')
    expect(lock.held()).toEqual([{ carKey: 'fleet-a:veh-bot', operatorId: 'east', rideId: 'ride-east' }])
    lock.release('fleet-a:veh-bot', 'ride-east', 'west')
    expect(lock.held()).toHaveLength(1)
    lock.release('fleet-a:veh-bot', 'ride-east', 'east')
    expect(lock.held()).toEqual([])
  })
})

describe('chained promotion', () => {
  it('promotes a chained ride to primary and keeps the next chain after the promoted ride ends', () => {
    const box = world({
      drivers: [humanDriver('ada', { chainingEnabled: true, chainingRadiusMeters: 50_000 })],
    })
    const first = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const booked = box.session.pick(first.ride.rideId, 'ada')
    box.session.accept(booked.ride.rideId)
    box.session.markEnRoute(booked.ride.rideId)
    box.session.markArrived(booked.ride.rideId, { atChosenPoint: true })
    box.session.startTrip(booked.ride.rideId)
    const second = box.session.openRequest({
      operatorId: 'city',
      rider: { ...rider, riderId: 'rider-2' },
      request: directRequest(),
    })
    const chained = box.session.pick(second.ride.rideId, 'ada')
    expect(box.store.getRide(chained.ride.rideId)?.assignSlot).toBe('chain')
    box.session.complete(booked.ride.rideId)
    const promoted = box.store.getRide(chained.ride.rideId)
    expect(promoted?.assignSlot).toBe('primary')
    expect(promoted?.phase).toBe('grace')
    expect(promoted?.noShowClockStartedAtMs).toBeNull()
    expect(box.store.getDriver('ada')?.activeRideId).toBe(chained.ride.rideId)
    box.session.accept(chained.ride.rideId)
    box.session.markEnRoute(chained.ride.rideId)
    box.session.markArrived(chained.ride.rideId, { atChosenPoint: true })
    box.session.startTrip(chained.ride.rideId)
    const third = box.session.openRequest({
      operatorId: 'city',
      rider: { ...rider, riderId: 'rider-3' },
      request: directRequest(),
    })
    const next = box.session.pick(third.ride.rideId, 'ada')
    box.session.complete(chained.ride.rideId)
    expect(box.store.getDriver('ada')?.activeRideId).toBe(next.ride.rideId)
    expect(box.store.getDriver('ada')?.chainedRideId).toBeNull()
    expect(box.store.getRide(next.ride.rideId)?.assignSlot).toBe('primary')
  })
})

describe('mutual cancel leak', () => {
  it('clears a mutual proposal when the driver declines and another driver books', () => {
    const box = world({ drivers: [humanDriver('ada'), humanDriver('bea')] })
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const booked = box.session.pick(opened.ride.rideId, 'ada')
    box.session.proposeMutual(booked.ride.rideId, 'rider')
    const declined = box.session.decline(booked.ride.rideId)
    expect(declined.ride.mutualProposal).toBeNull()
    const rebook = box.session.pick(booked.ride.rideId, 'bea')
    expect(rebook.ride.mutualProposal).toBeNull()
    expect(() => box.session.acceptMutual(booked.ride.rideId, 'driver')).toThrow(MatchingError)
    expect(box.store.getRide(booked.ride.rideId)?.phase).toBe('grace')
  })
})

describe('breakdown replacement', () => {
  it('books a replacement that does not accept stops when the original ride only had stop wait', () => {
    const box = world({
      drivers: [
        autonomousDriver('bot', { location: { lat: 32.721, lng: -117.161, observedAtMs: T0 } }),
        humanDriver('ada', {
          acceptsStops: false,
          location: { lat: 32.901, lng: -117.16, observedAtMs: T0 },
        }),
      ],
      settings: { maxLocationAgeSeconds: 10_000 },
    })
    agreeToDriverless(box)
    const opened = box.session.openRequest({
      operatorId: 'city',
      rider,
      request: directRequest({ stopWaitSeconds: 120 }),
    })
    const booked = box.session.pick(opened.ride.rideId, 'bot')
    box.session.accept(booked.ride.rideId)
    box.session.markArrived(booked.ride.rideId, { atChosenPoint: true })
    box.session.startTrip(booked.ride.rideId)
    const fault = box.session.vehicleFault(booked.ride.rideId, { lat: 32.9, lng: -117.16 })
    expect(fault.replacement?.assignedDriverId).toBe('ada')
    expect(box.store.getRide(fault.replacement!.rideId)?.request.stopWaitSeconds).toBe(0)
  })

  it('rejects a breakdown with a non-finite coordinate', () => {
    const box = world({
      drivers: [autonomousDriver('bot')],
      settings: { maxLocationAgeSeconds: 10_000 },
    })
    agreeToDriverless(box)
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const booked = box.session.pick(opened.ride.rideId, 'bot')
    box.session.accept(booked.ride.rideId)
    box.session.markArrived(booked.ride.rideId, { atChosenPoint: true })
    box.session.startTrip(booked.ride.rideId)
    expect(() => box.session.vehicleFault(booked.ride.rideId, { lat: Number.NaN, lng: -117.16 })).toThrow(
      MatchingError,
    )
    expect(box.store.getRide(booked.ride.rideId)?.phase).toBe('in_trip')
  })
})
