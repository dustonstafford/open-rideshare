import { describe, expect, it } from 'vitest'
import { priceFare } from '@open-rideshare/engine'
import { MatchingError } from '../src/errors.js'
import { T0, agreeToDriverless, autonomousDriver, directRequest, humanDriver, rider, world } from './harness.js'

describe('pickup wait', () => {
  it('shows the grace on the fare list and bills only the seconds past it', () => {
    const box = world({ drivers: [humanDriver('ada', { pickupGraceSeconds: 2 * 60, perMinuteMicrocents: 40_000_000 })] })
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    expect(opened.ride.offers[0]?.pickupGraceSeconds).toBe(120)
    const rideId = opened.ride.rideId
    box.session.pick(rideId, 'ada')
    box.session.accept(rideId)
    box.session.markArrived(rideId, { atChosenPoint: true })
    box.clock.advance(90_000)
    const early = box.session.startTrip(rideId)
    expect(early.ride.pickupWaitSeconds).toBe(0)

    const again = world({
      drivers: [humanDriver('ada', { pickupGraceSeconds: 2 * 60, perMinuteMicrocents: 40_000_000 })],
    })
    const second = again.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const secondId = second.ride.rideId
    again.session.pick(secondId, 'ada')
    again.session.accept(secondId)
    again.session.markArrived(secondId, { atChosenPoint: true })
    again.clock.advance(7 * 60 * 1000)
    const boarded = again.session.startTrip(secondId)
    expect(boarded.ride.pickupWaitSeconds).toBe(5 * 60)
    const quote = again.store.getRide(secondId)?.locked?.quote
    expect(quote).toBeTruthy()
    const priced = priceFare({
      driver: quote!.driver,
      trip: { ...quote!.trip, pickupWaitSeconds: boarded.ride.pickupWaitSeconds },
      returnChargesPerMinute: false,
      operatorLines: quote!.operatorLines,
      demandPremiumPpm: quote!.demandPremiumPpm,
      card: quote!.card,
      operatorMarginPpm: quote!.operatorMarginPpm,
    })
    expect(priced.lines.find((line) => line.label === 'Pickup wait')?.cents).toBe(200)
  })

  it('does not start a scheduled ride before the booked time', () => {
    const box = world({ drivers: [humanDriver('ada', { perMinuteMicrocents: 30_000_000 })] })
    const opened = box.session.openRequest({
      operatorId: 'city',
      rider,
      request: directRequest({ scheduledPickupAtMs: T0 + 10 * 60 * 1000 }),
    })
    const rideId = opened.ride.rideId
    box.session.pick(rideId, 'ada')
    box.session.accept(rideId)
    box.session.markArrived(rideId, { atChosenPoint: true })
    expect(box.session.getRide(rideId).pickupWaitClockStartMs).toBe(T0 + 10 * 60 * 1000)
    expect(() => box.session.markRiderNoShow(rideId)).toThrow(MatchingError)
    box.clock.advance(13 * 60 * 1000)
    const started = box.session.startTrip(rideId)
    expect(started.ride.pickupWaitSeconds).toBe(60)
  })

  it('pushes the no-show point back and does not bill unused extension minutes', () => {
    const box = world({ drivers: [humanDriver('ada', { perMinuteMicrocents: 40_000_000 })] })
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const rideId = opened.ride.rideId
    box.session.pick(rideId, 'ada')
    box.session.accept(rideId)
    box.session.markArrived(rideId, { atChosenPoint: true })
    const bought = box.session.extendPickupWait(rideId, 5)
    const notice = bought.events.find((event) => event.type === 'pickup_wait_extended')
    expect(notice).toMatchObject({ addedSeconds: 300, quoteCents: 200 })
    expect(bought.ride.riderNoShowAtMs).toBe(T0 + 10 * 60 * 1000)
    box.clock.advance(5 * 60 * 1000)
    expect(() => box.session.markRiderNoShow(rideId)).toThrow(/not ended/)
    box.clock.advance(60 * 1000)
    const started = box.session.startTrip(rideId)
    expect(started.ride.pickupWaitSeconds).toBe(4 * 60)
  })

  it('hides extra wait when the driver allows none, and drops the charge on a no-show', () => {
    const box = world({ drivers: [humanDriver('ada', { maxExtraPickupWaitSeconds: 0 })] })
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const rideId = opened.ride.rideId
    const pickup = opened.ride.offers[0]?.quote.lines.find((line) => line.id === 'driver-pickup')?.cents
    box.session.pick(rideId, 'ada')
    box.session.accept(rideId)
    box.session.markArrived(rideId, { atChosenPoint: true })
    expect(() => box.session.extendPickupWait(rideId, 2)).toThrow(/maximum/)
    box.clock.advance(6 * 60 * 1000)
    const noshow = box.session.markRiderNoShow(rideId)
    expect(noshow.ride.pickupWaitSeconds).toBe(0)
    expect(noshow.events.find((event) => event.type === 'closed')?.totalCents).toBe(pickup)
  })

  it('bills pickup wait for an autonomous trip without proposition 22 engaged time', () => {
    const box = world({
      drivers: [autonomousDriver('ada', { perMinuteMicrocents: 20_000_000, maxExtraPickupWaitSeconds: 0 })],
    })
    const opened = box.session.openRequest({ operatorId: 'city', rider, request: directRequest() })
    const rideId = opened.ride.rideId
    agreeToDriverless(box)
    const booked = box.session.pick(rideId, 'ada')
    expect(booked.ride.vehicleKind).toBe('autonomous')
    expect(booked.events.some((event) => event.type === 'engaged_start')).toBe(false)
    box.session.markArrived(rideId, { atChosenPoint: true })
    box.clock.advance(4 * 60 * 1000)
    const started = box.session.startTrip(rideId)
    expect(started.ride.pickupWaitSeconds).toBe(2 * 60)
    expect(started.events.some((event) => event.type === 'engaged_start' || event.type === 'engaged_stop')).toBe(false)
  })
})
