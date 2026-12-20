import { engagedForWageFloor, type EngagedSpan } from '@open-rideshare/engine'
import { describe, expect, it } from 'vitest'
import { MatchingError } from '../src/errors.js'
import type { MatchingSettings } from '../src/settings.js'
import { PICKUP, T0, agreeToDriverless, autonomousDriver, directRequest, humanDriver, kinds, rider, world } from './harness.js'

function open(box: ReturnType<typeof world>, request = directRequest()) {
  return box.session.openRequest({ operatorId: 'city', rider, request })
}

function bookFirst(box: ReturnType<typeof world>, request = directRequest()) {
  const opened = open(box, request)
  const driverId = opened.ride.preselectedDriverId
  if (!driverId) throw new Error('no offer')
  return box.session.pick(opened.ride.rideId, driverId)
}

describe('grace window', () => {
  it('keeps the ride when the window runs out', () => {
    const box = world({ drivers: [humanDriver('ada'), humanDriver('bea')] })
    const booked = bookFirst(box)
    expect(booked.ride.phase).toBe('grace')
    expect(kinds(booked.events)).toContain('engaged_start')
    expect(kinds(booked.events)).toContain('booked')
    expect(box.signals.at(-1)?.busy).toBe(true)
    expect(box.signals.at(-1)?.offline).toBe(false)
    const ends = booked.ride.graceEndsAtMs
    expect(ends).toBe(T0 + 45_000)
    box.clock.set(ends!)
    const kept = box.session.tick(booked.ride.rideId)
    expect(kept.ride.phase).toBe('accepted')
    expect(kept.ride.assignedDriverId).toBe(booked.ride.assignedDriverId)
    expect(box.store.getDriver(booked.ride.assignedDriverId!)?.cancelsInARow).toBe(0)
  })

  it('declines for free and returns the rider to the list', () => {
    const box = world({ drivers: [humanDriver('ada'), humanDriver('bea')] })
    const booked = bookFirst(box)
    const declined = box.session.decline(booked.ride.rideId)
    expect(declined.ride.phase).toBe('offers_shown')
    expect(declined.ride.assignedDriverId).toBeNull()
    expect(declined.events.some((event) => event.type === 'incident' && event.totalCents === 0)).toBe(true)
    expect(declined.events.some((event) => event.type === 'engaged_stop' && event.reason === 'driver_declined')).toBe(
      true,
    )
    expect(declined.events.some((event) => event.type === 'fallback' && event.toDriverId === null)).toBe(true)
    expect(box.store.getDriver('ada')?.cancelsInARow).toBe(0)
    expect(box.store.getDriver('ada')?.activeRideId).toBeNull()
    expect(declined.ride.offers.some((offer) => offer.driverId === booked.ride.assignedDriverId)).toBe(false)
    expect(() => box.session.driverCancel(booked.ride.rideId)).toThrow(MatchingError)
  })

  it('books the next option only when the price is unchanged', () => {
    const box = world({
      drivers: [
        humanDriver('ada', { perMileMicrocents: 80 * 1_000_000 }),
        humanDriver('bea', { perMileMicrocents: 90 * 1_000_000 }),
      ],
    })
    const booked = bookFirst(box, directRequest({ fallback: 'auto_next' }))
    const declined = box.session.decline(booked.ride.rideId)
    expect(declined.ride.phase).toBe('grace')
    expect(declined.ride.assignedDriverId).not.toBe(booked.ride.assignedDriverId)

    const changed = world({
      drivers: [
        humanDriver('ada', { perMileMicrocents: 80 * 1_000_000 }),
        humanDriver('bea', { perMileMicrocents: 90 * 1_000_000 }),
      ],
    })
    const first = bookFirst(changed, directRequest({ fallback: 'auto_next' }))
    const otherId = first.ride.offers.find((offer) => offer.driverId !== first.ride.assignedDriverId)?.driverId
    const other = changed.store.getDriver(otherId!)
    other!.perMileMicrocents = 400 * 1_000_000
    changed.store.saveDriver(other!)
    const held = changed.session.decline(first.ride.rideId)
    expect(held.ride.phase).toBe('offers_shown')
    expect(held.ride.pendingConfirmDriverId).toBe(otherId)
    expect(held.events.some((event) => event.type === 'price_changed')).toBe(true)
    const confirmed = changed.session.confirmPrice(first.ride.rideId)
    expect(confirmed.ride.phase).toBe('grace')
    expect(confirmed.ride.assignedDriverId).toBe(otherId)
  })

  it('stops engaged time when the rider cancels, and pays nothing before the trip', () => {
    const box = world({ drivers: [humanDriver('ada')] })
    const booked = bookFirst(box)
    const cancelled = box.session.riderCancel(booked.ride.rideId)
    expect(cancelled.ride.phase).toBe('rider_cancelled')
    expect(cancelled.events.find((event) => event.type === 'closed')?.totalCents).toBe(0)
    const stop = cancelled.events.find((event) => event.type === 'engaged_stop')
    expect(stop?.atMs).toBe(T0)
    expect(box.signals.at(-1)?.busy).toBe(false)
  })
})

describe('after accept', () => {
  function accepted(settings?: Partial<MatchingSettings>) {
    const box = world({ drivers: [humanDriver('ada'), humanDriver('bea')], settings })
    const booked = bookFirst(box)
    box.clock.set(booked.ride.graceEndsAtMs!)
    const kept = box.session.tick(booked.ride.rideId)
    return { box, kept }
  }

  it('does not start the no-show clock during the grace window', () => {
    const box = world({
      drivers: [humanDriver('ada'), humanDriver('bea')],
      settings: { driverNoShowStartSeconds: 30, maxLocationAgeSeconds: 10_000 },
    })
    const booked = bookFirst(box)
    box.clock.set(booked.ride.graceEndsAtMs!)
    const kept = box.session.tick(booked.ride.rideId)
    expect(kept.ride.phase).toBe('accepted')
    expect(box.store.getRide(booked.ride.rideId)?.noShowClockStartedAtMs).toBe(booked.ride.graceEndsAtMs)
    box.clock.advance(29_000)
    expect(box.session.tick(booked.ride.rideId).ride.phase).toBe('accepted')
    box.clock.advance(1_000)
    const missed = box.session.tick(booked.ride.rideId)
    expect(missed.ride.phase).toBe('offers_shown')
    expect(missed.ride.rebookOffered).toBe(true)
    expect(missed.events.some((event) => event.type === 'forced_offline' && event.reason === 'driver_no_show')).toBe(
      true,
    )
  })

  it('lets the rider rebook after 3 minutes without movement', () => {
    const { box, kept } = accepted({ maxLocationAgeSeconds: 10_000 })
    box.clock.advance(3 * 60 * 1000 - 1)
    expect(box.session.tick(kept.ride.rideId).ride.phase).toBe('accepted')
    box.clock.advance(1)
    const missed = box.session.tick(kept.ride.rideId)
    expect(missed.ride.phase).toBe('offers_shown')
    expect(missed.ride.rebookOffered).toBe(true)
  })

  it('does not rebook after 3 minutes once the driver has started moving', () => {
    const { box, kept } = accepted({ maxLocationAgeSeconds: 10_000 })
    box.session.noteMovement(kept.ride.rideId, true)
    box.clock.advance(3 * 60 * 1000)
    expect(box.session.tick(kept.ride.rideId).ride.phase).toBe('accepted')
  })

  it('lets the rider rebook when the arrival is 10 minutes past the quote', () => {
    const { box, kept } = accepted({ maxLocationAgeSeconds: 10_000 })
    expect(box.session.noteArrivalSlip(kept.ride.rideId, 599).ride.phase).toBe('accepted')
    const missed = box.session.noteArrivalSlip(kept.ride.rideId, 600)
    expect(missed.ride.phase).toBe('offers_shown')
    expect(missed.ride.rebookOffered).toBe(true)
    expect(box.store.getDriver('ada')?.availability).toBe('offline')
    expect(box.store.getDriver('ada')?.cancelsInARow).toBe(0)
    expect(missed.events.find((event) => event.type === 'incident')?.totalCents).toBe(0)
    expect(box.signals.some((signal) => signal.offline)).toBe(true)
  })

  it('charges the pickup drive for a rider no-show, and nothing if the driver left', () => {
    const { box, kept } = accepted()
    const rideId = kept.ride.rideId
    const pickup = box.store.getRide(rideId)?.locked?.pickupDriveCents ?? 0
    expect(pickup).toBeGreaterThan(0)
    box.session.markArrived(rideId, { atChosenPoint: true })
    expect(() => box.session.markRiderNoShow(rideId)).toThrow(MatchingError)
    box.clock.advance(5 * 60 * 1000)
    const noshow = box.session.markRiderNoShow(rideId)
    expect(noshow.ride.phase).toBe('rider_no_show')
    expect(noshow.events.find((event) => event.type === 'closed')?.totalCents).toBe(pickup)
    expect(box.store.getRide(rideId)?.locked?.petFeeCents).toBe(0)

    const left = accepted()
    const leftId = left.kept.ride.rideId
    left.box.session.markArrived(leftId, { atChosenPoint: true })
    left.box.clock.advance(60_000)
    left.box.session.noteLeftPickup(leftId)
    left.box.clock.advance(5 * 60 * 1000)
    const voided = left.box.session.markRiderNoShow(leftId)
    expect(voided.events.find((event) => event.type === 'closed')?.totalCents).toBe(0)
    expect(voided.events.some((event) => event.type === 'incident' && event.kind === 'rider_no_show_void')).toBe(true)
  })

  it('charges the locked total, including a pet fee, after the rider is in the car', () => {
    const box = world({ drivers: [humanDriver('ada', { petFeeCents: 250 })] })
    const booked = bookFirst(box, directRequest({ pet: true }))
    const stored = box.store.getRide(booked.ride.rideId)
    expect(stored?.locked?.petFeeCents).toBe(250)
    const total = stored?.locked?.totalCents ?? 0
    expect(total).toBe((stored?.locked?.quote.totalCents ?? 0) + 250)
    const rideId = booked.ride.rideId
    box.session.accept(rideId)
    box.session.markEnRoute(rideId)
    box.session.markArrived(rideId, { atChosenPoint: true })
    box.session.startTrip(rideId)
    const cancelled = box.session.riderCancel(rideId)
    expect(cancelled.events.find((event) => event.type === 'closed')?.totalCents).toBe(total)
  })

  it('puts the driver offline on the second cancel outside the window, and a completion clears the count', () => {
    const box = world({ drivers: [humanDriver('ada'), humanDriver('bea')] })
    const first = bookFirst(box)
    box.session.accept(first.ride.rideId)
    const warned = box.session.driverCancel(first.ride.rideId)
    expect(warned.events.some((event) => event.type === 'offline_warning')).toBe(true)
    expect(box.store.getDriver('ada')?.cancelsInARow).toBe(1)
    expect(box.store.getDriver('ada')?.availability).toBe('online')

    const secondOpen = open(box)
    const second = box.session.pick(secondOpen.ride.rideId, 'ada')
    box.session.accept(second.ride.rideId)
    const forced = box.session.driverCancel(second.ride.rideId)
    expect(forced.events.some((event) => event.type === 'forced_offline')).toBe(true)
    expect(box.store.getDriver('ada')?.availability).toBe('offline')

    const fresh = world({ drivers: [humanDriver('ada', { cancelsInARow: 1 })] })
    const ride = bookFirst(fresh)
    fresh.session.accept(ride.ride.rideId)
    fresh.session.markEnRoute(ride.ride.rideId)
    fresh.session.markArrived(ride.ride.rideId, { atChosenPoint: true })
    fresh.session.startTrip(ride.ride.rideId)
    fresh.session.complete(ride.ride.rideId)
    expect(fresh.store.getDriver('ada')?.cancelsInARow).toBe(0)
    expect(fresh.signals.at(-1)?.busy).toBe(false)
  })

  it('needs both people for a mutual cancel', () => {
    const box = world({ drivers: [humanDriver('ada')] })
    const booked = bookFirst(box)
    box.session.accept(booked.ride.rideId)
    box.session.proposeMutual(booked.ride.rideId, 'rider')
    expect(() => box.session.acceptMutual(booked.ride.rideId, 'rider', 0)).toThrow(MatchingError)
    const agreed = box.session.acceptMutual(booked.ride.rideId, 'driver', 0)
    expect(agreed.ride.phase).toBe('mutual_cancelled')
    expect(agreed.events.find((event) => event.type === 'closed')?.totalCents).toBe(0)

    const during = world({ drivers: [humanDriver('ada')] })
    const trip = bookFirst(during)
    during.session.accept(trip.ride.rideId)
    during.session.markEnRoute(trip.ride.rideId)
    during.session.markArrived(trip.ride.rideId, { atChosenPoint: true })
    during.session.startTrip(trip.ride.rideId)
    during.session.proposeMutual(trip.ride.rideId, 'driver')
    const paid = during.session.acceptMutual(trip.ride.rideId, 'rider', 640)
    expect(paid.events.find((event) => event.type === 'closed')?.totalCents).toBe(640)
  })
})

describe('human engaged time and fleets', () => {
  it('emits engaged time for a person and skips an autonomous trip', () => {
    const human = world({ drivers: [humanDriver('ada')] })
    const person = bookFirst(human)
    expect(person.events.some((event) => event.type === 'engaged_start')).toBe(true)
    expect(human.offers).toHaveLength(0)

    const fleet = world({ drivers: [autonomousDriver('bot')] })
    agreeToDriverless(fleet)
    const trip = bookFirst(fleet)
    expect(trip.ride.vehicleKind).toBe('autonomous')
    expect(trip.ride.fleetId).toBe('fleet-a')
    expect(trip.events.some((event) => event.type === 'engaged_start' || event.type === 'engaged_stop')).toBe(false)
    expect(fleet.offers).toHaveLength(1)
    expect(fleet.offers[0]?.acceptByMs).toBe(trip.ride.graceEndsAtMs)
    expect(fleet.signals.at(-1)?.vehicleKind).toBe('autonomous')
    expect(fleet.signals.at(-1)?.busy).toBe(true)

    fleet.session.decline(trip.ride.rideId)
    expect(fleet.closes[0]?.outcome).toBe('declined')
    expect(fleet.ends).toHaveLength(0)

    const kept = world({ drivers: [autonomousDriver('bot')] })
    agreeToDriverless(kept)
    const booked = bookFirst(kept)
    kept.session.accept(booked.ride.rideId)
    expect(kept.closes[0]?.outcome).toBe('accepted')
    kept.session.markEnRoute(booked.ride.rideId)
    kept.session.markArrived(booked.ride.rideId, { atChosenPoint: true })
    kept.session.startTrip(booked.ride.rideId)
    kept.session.complete(booked.ride.rideId)
    expect(kept.ends[0]?.outcome).toBe('completed')
    expect(kept.signals.at(-1)?.busy).toBe(false)
  })

  it('notifies a fleet about a person who belongs to one, and still counts their time', () => {
    const box = world({ drivers: [humanDriver('ada', { fleetId: 'fleet-b' })] })
    const booked = bookFirst(box)
    expect(booked.events.some((event) => event.type === 'engaged_start')).toBe(true)
    expect(box.offers).toHaveLength(1)
    expect(box.offers[0]?.fleetId).toBe('fleet-b')
    expect(box.offers[0]?.vehicleKind).toBe('human')
  })

  it('treats a silent autonomous vehicle as a free decline', () => {
    const box = world({ drivers: [autonomousDriver('bot'), humanDriver('ada')] })
    const opened = open(box)
    agreeToDriverless(box)
    const booked = box.session.pick(opened.ride.rideId, 'bot')
    expect(booked.ride.vehicleKind).toBe('autonomous')
    box.clock.set(booked.ride.graceEndsAtMs!)
    const ada = box.store.getDriver('ada')
    if (ada?.location) {
      ada.location = { ...ada.location, observedAtMs: box.clock.nowMs() }
      box.store.saveDriver(ada)
    }
    const fell = box.session.tick(booked.ride.rideId)
    expect(fell.ride.phase).toBe('offers_shown')
    expect(fell.ride.assignedDriverId).toBeNull()
    expect(fell.events.find((event) => event.type === 'incident')?.totalCents).toBe(0)
    expect(box.closes[0]?.outcome).toBe('declined')
    expect(fell.events.some((event) => event.type === 'engaged_start' || event.type === 'engaged_stop')).toBe(false)
    expect(box.store.getDriver('bot')?.cancelsInARow).toBe(0)
  })

  it('keeps a silent human who belongs to a fleet', () => {
    const box = world({ drivers: [humanDriver('ada', { fleetId: 'fleet-b' })] })
    const booked = bookFirst(box)
    box.clock.set(booked.ride.graceEndsAtMs!)
    const kept = box.session.tick(booked.ride.rideId)
    expect(kept.ride.phase).toBe('accepted')
    expect(box.closes[0]?.outcome).toBe('timeout_kept')
  })
})

describe('chaining', () => {
  it('starts the next no-show clock when the current trip ends', () => {
    const box = world({
      drivers: [
        humanDriver('ada', { chainingEnabled: true, chainingRadiusMeters: 50_000 }),
        humanDriver('bea'),
      ],
    })
    const first = bookFirst(box)
    box.session.accept(first.ride.rideId)
    box.session.markEnRoute(first.ride.rideId)
    box.session.markArrived(first.ride.rideId, { atChosenPoint: true })
    box.session.startTrip(first.ride.rideId)
    const opened = open(box)
    expect(opened.ride.offers.some((offer) => offer.driverId === 'ada')).toBe(true)
    const chained = box.session.pick(opened.ride.rideId, 'ada')
    expect(chained.ride.phase).toBe('grace')
    const chainedRecord = box.store.getRide(opened.ride.rideId)
    expect(chainedRecord?.assignSlot).toBe('chain')
    expect(chainedRecord?.noShowClockStartedAtMs).toBeNull()
    expect(chained.events.some((event) => event.type === 'engaged_start')).toBe(true)
    box.clock.advance(45_000)
    box.session.tick(opened.ride.rideId)
    expect(box.store.getRide(opened.ride.rideId)?.phase).toBe('accepted')
    expect(box.store.getRide(opened.ride.rideId)?.noShowClockStartedAtMs).toBeNull()
    box.session.complete(first.ride.rideId)
    expect(box.store.getDriver('ada')?.activeRideId).toBe(opened.ride.rideId)
    expect(box.store.getRide(opened.ride.rideId)?.noShowClockStartedAtMs).toBe(box.clock.nowMs())
  })

  it('counts the chained overlap once for the wage floor', () => {
    const box = world({
      drivers: [humanDriver('ada', { chainingEnabled: true, chainingRadiusMeters: 50_000 })],
    })
    const first = bookFirst(box)
    const firstId = first.ride.rideId
    box.session.accept(firstId)
    box.session.markEnRoute(firstId)
    box.session.markArrived(firstId, { atChosenPoint: true })
    box.session.startTrip(firstId)
    box.clock.advance(120_000)
    const opened = open(box)
    const chained = box.session.pick(opened.ride.rideId, 'ada')
    const chainStart = chained.events.find((event) => event.type === 'engaged_start')
    expect(chainStart && chainStart.type === 'engaged_start' ? chainStart.atMs : 0).toBe(T0 + 120_000)
    box.clock.advance(180_000)
    const finished = box.session.complete(firstId)
    const firstStop = finished.events.find((event) => event.type === 'engaged_stop' && event.rideId === firstId)
    expect(firstStop && firstStop.type === 'engaged_stop' ? firstStop.atMs : 0).toBe(T0 + 300_000)
    expect(chainStart && chainStart.type === 'engaged_start' && firstStop && firstStop.type === 'engaged_stop').toBe(
      true,
    )
    if (!chainStart || chainStart.type !== 'engaged_start' || !firstStop || firstStop.type !== 'engaged_stop') return
    expect(chainStart.atMs).toBeLessThan(firstStop.atMs)
    box.session.tick(opened.ride.rideId)
    box.session.markEnRoute(opened.ride.rideId)
    box.session.markArrived(opened.ride.rideId, { atChosenPoint: true })
    box.session.startTrip(opened.ride.rideId)
    box.clock.advance(240_000)
    const chainDone = box.session.complete(opened.ride.rideId)
    const chainStop = chainDone.events.find((event) => event.type === 'engaged_stop')
    expect(chainStop && chainStop.type === 'engaged_stop' ? chainStop.atMs : 0).toBe(T0 + 540_000)
    const spans: EngagedSpan[] = [
      { rideId: firstId, driverId: 'ada', startMs: T0, endMs: firstStop.atMs, engagedMilliMiles: 10_000 },
      {
        rideId: opened.ride.rideId,
        driverId: 'ada',
        startMs: chainStart.atMs,
        endMs: chainStop && chainStop.type === 'engaged_stop' ? chainStop.atMs : 0,
        engagedMilliMiles: 8_000,
      },
    ]
    const rows = engagedForWageFloor(spans)
    expect(rows.map((row) => row.engagedSeconds)).toEqual([300, 240])
    expect(rows.reduce((sum, row) => sum + row.engagedSeconds, 0)).toBe(540)
    expect(rows.reduce((sum, row) => sum + row.engagedMilliMiles, 0)).toBeLessThan(18_000)
  })
})

describe('one driver, one ride', () => {
  it('does not assign the same driver to two rides', () => {
    const box = world({ drivers: [humanDriver('ada')] })
    const first = open(box)
    const second = open(box)
    box.session.pick(first.ride.rideId, 'ada')
    const lost = box.session.pick(second.ride.rideId, 'ada')
    expect(lost.events.some((event) => event.type === 'driver_unavailable')).toBe(true)
    expect(lost.ride.phase).toBe('unmatched')
    expect(lost.ride.assignedDriverId).toBeNull()
  })

  it('notifies standby drivers without putting them on the booking list', () => {
    const box = world({
      drivers: [humanDriver('ada', { availability: 'standby' }), humanDriver('bea')],
    })
    const opened = open(box)
    expect(opened.ride.offers.map((offer) => offer.driverId)).toEqual(['bea'])
    expect(box.session.standbyNotices(opened.ride.rideId)).toEqual(['ada'])
  })

  it('notifies the three cheapest standby drivers at once', () => {
    const box = world({
      drivers: [
        humanDriver('online'),
        humanDriver('ada', { availability: 'standby', perMileMicrocents: 40 * 1_000_000 }),
        humanDriver('bea', { availability: 'standby', perMileMicrocents: 80 * 1_000_000 }),
        humanDriver('cam', { availability: 'standby', perMileMicrocents: 120 * 1_000_000 }),
        humanDriver('dee', { availability: 'standby', perMileMicrocents: 200 * 1_000_000 }),
      ],
    })
    const opened = open(box)
    expect(opened.ride.offers.map((offer) => offer.driverId)).toEqual(['online'])
    expect(box.session.standbyNotices(opened.ride.rideId)).toEqual(['ada', 'bea', 'cam'])
  })
})

describe('pickup area', () => {
  it('refuses a pickup outside the area and does not check the drop-off', () => {
    const box = world({
      drivers: [humanDriver('ada')],
      pickupAllowed: (point) => point.lat === PICKUP.lat && point.lng === PICKUP.lng,
    })
    expect(() =>
      box.session.openRequest({
        operatorId: 'city',
        rider,
        request: directRequest({ pickup: { lat: 0, lng: 0 } }),
      }),
    ).toThrow(MatchingError)
    const opened = open(box, directRequest({ dropoff: { lat: 10, lng: 10 } }))
    expect(opened.ride.offers.length).toBeGreaterThan(0)
  })
})
