import { roundDivHalfAway } from '@open-rideshare/engine'
import { constantSpeedRouter } from './reference-router.js'
import { counterIds, manualClock, memoryStore } from './memory.js'
import { MatchingSession } from './session.js'
import type { BusySignal, DriverRecord, MatchingEvent, RideRequest, RiderProfile } from './types.js'
import type { FleetAcceptProvider, FleetCloseNotice, FleetEndNotice, FleetOffer } from './ports.js'

/**
 * A fixed 20-driver, 50-request run. Nothing here uses a random source.
 * The product default for a rider is `return_to_list`. This run uses
 * `auto_next` so the fallback counter has something to count. Requests
 * 0, 4, 8, … decline the first pick once, then keep the next.
 * A silent autonomous vehicle falls through, so this run completes human trips.
 *
 * Two requests are built to miss: eight seats (nobody has them) and a
 * 4.9-star minimum with new drivers hidden (everybody here is at 4.5).
 */
export interface SimulationReport {
  drivers: number
  requests: number
  matched: number
  unmatched: number
  /** matched / requests, in parts per million. */
  matchRatePpm: number
  averagePickupWaitSeconds: number
  pickupWaitSecondsTotal: number
  fallbacksUsed: number
  humanEngagedStarts: number
  humanEngagedStops: number
  autonomousCompletions: number
  autonomousEngagedStarts: number
  autonomousEngagedStops: number
}

const OPERATOR = 'city'
const CENTER_LAT = 32.72
const CENTER_LNG = -117.16

function driverAt(index: number, observedAtMs: number): DriverRecord {
  const row = index % 5
  const col = Math.floor(index / 5)
  const autonomous = index >= 17
  return {
    driverId: `d${index}`,
    operatorId: OPERATOR,
    vehicleKind: autonomous ? 'autonomous' : 'human',
    fleetId: autonomous ? 'fleet-a' : null,
    vehicle: {
      vehicleId: `v${index}`,
      vehicleKind: autonomous ? 'autonomous' : 'human',
      fleetId: autonomous ? 'fleet-a' : null,
      make: autonomous ? 'Open' : 'Honda',
      model: autonomous ? 'Shuttle' : 'Civic',
      seats: 4,
      wheelchairAccessibleVerified: index === 7 || index === 8,
      carriesFoldingWheelchair: index !== 4,
    },
    perMileMicrocents: (autonomous ? 75 : 80 + index * 3) * 1_000_000,
    perMinuteMicrocents: (20 + (index % 4) * 2) * 1_000_000,
    minimumFareCents: null,
    petFeeCents: index === 6 ? 0 : 150,
    acceptsPets: index !== 6,
    cleaningCapCents: null,
    acceptsStops: false,
    maxStopWaitSeconds: null,
    pickupGraceSeconds: 2 * 60,
    maxExtraPickupWaitSeconds: 10 * 60,
    rating:
      index === 3
        ? { reviewCount: 1, averageMilliStars: null }
        : { reviewCount: 8, averageMilliStars: 4500 },
    minimumRiderRatingMilliStars: null,
    includeNewRiders: true,
    availability: 'online',
    location: {
      lat: CENTER_LAT + (row - 2) * 0.004,
      lng: CENTER_LNG + (col - 1.5) * 0.004,
      observedAtMs,
    },
    clockOffAtMs: null,
    chainingEnabled: false,
    chainingRadiusMeters: null,
    cancelsInARow: 0,
    operatorLines: [],
    demandPremiumPpm: 0,
    activeRideId: null,
    activePhase: null,
    activeDropoff: null,
    activeRemainingSeconds: 0,
    chainedRideId: null,
  }
}

function requestFor(index: number): { rider: RiderProfile; request: RideRequest } {
  const pickup = {
    lat: CENTER_LAT + ((index % 7) - 3) * 0.003,
    lng: CENTER_LNG + ((index % 5) - 2) * 0.003,
  }
  return {
    rider: {
      riderId: `r${index}`,
      rating: { reviewCount: 6, averageMilliStars: 4500 },
      minimumDriverRatingMilliStars: index === 49 ? 4900 : null,
      includeNewDrivers: index !== 49,
    },
    request: {
      pickup,
      dropoff: { lat: pickup.lat + 0.008, lng: pickup.lng + 0.004 },
      mode: 'cheapest',
      fallback: 'auto_next',
      maxPickupSeconds: 15 * 60,
      minimumSeats: index === 48 ? 8 : 1,
      wheelchairAccessibleOnly: index === 47,
      foldingWheelchair: index === 45,
      pet: index === 46,
      excludeAutonomous: index === 44,
    },
  }
}

function countEngaged(events: readonly MatchingEvent[], starts: { n: number }, stops: { n: number }): void {
  for (const event of events) {
    if (event.type === 'engaged_start') starts.n += 1
    if (event.type === 'engaged_stop') stops.n += 1
  }
}

export function runSimulation(): SimulationReport {
  const start = 1_736_000_000_000
  const clock = manualClock(start)
  const store = memoryStore()
  const signals: BusySignal[] = []
  const offers: FleetOffer[] = []
  const closes: FleetCloseNotice[] = []
  const ends: FleetEndNotice[] = []
  const busy = {
    signal(signal: BusySignal): void {
      signals.push(signal)
    },
  }
  const fleet: FleetAcceptProvider = {
    offer(offer) {
      offers.push(offer)
    },
    close(notice) {
      closes.push(notice)
    },
    end(notice) {
      ends.push(notice)
    },
  }
  for (let index = 0; index < 20; index += 1) store.saveDriver(driverAt(index, start))
  const session = new MatchingSession({
    clock,
    ids: counterIds('sim'),
    routing: constantSpeedRouter({ metersPerSecond: 10 }),
    store,
    busy,
    fleet,
  })

  let matched = 0
  let unmatched = 0
  let fallbacksUsed = 0
  let pickupWaitSecondsTotal = 0
  let autonomousCompletions = 0
  const starts = { n: 0 }
  const stops = { n: 0 }

  for (let index = 0; index < 50; index += 1) {
    clock.advance(1000)
    const now = clock.nowMs()
    for (const existing of store.listDrivers()) {
      if (existing.location && existing.availability === 'online') {
        existing.location = { ...existing.location, observedAtMs: now }
        store.saveDriver(existing)
      }
    }
    const spec = requestFor(index)
    const opened = session.openRequest({ operatorId: OPERATOR, rider: spec.rider, request: spec.request })
    countEngaged(opened.events, starts, stops)
    if (opened.ride.offers.length === 0 || !opened.ride.preselectedDriverId) {
      unmatched += 1
      fallbacksUsed += opened.ride.fallbacksUsed
      continue
    }
    session.recordDriverlessConsent(spec.rider.riderId, now)
    let step = session.pick(opened.ride.rideId, opened.ride.preselectedDriverId)
    countEngaged(step.events, starts, stops)
    if (index % 4 === 0 && step.ride.phase === 'grace') {
      step = session.decline(opened.ride.rideId)
      countEngaged(step.events, starts, stops)
    }
    let guard = 0
    while (step.ride.phase === 'grace' && step.ride.graceEndsAtMs !== null && guard < 20) {
      clock.set(step.ride.graceEndsAtMs)
      const at = clock.nowMs()
      for (const existing of store.listDrivers()) {
        if (existing.location && existing.availability === 'online') {
          existing.location = { ...existing.location, observedAtMs: at }
          store.saveDriver(existing)
        }
      }
      step = session.tick(opened.ride.rideId)
      countEngaged(step.events, starts, stops)
      guard += 1
    }
    if (step.ride.phase === 'accepted' && step.ride.assignedDriverId) {
      const chosen = step.ride.offers.find((offer) => offer.driverId === step.ride.assignedDriverId)
      pickupWaitSecondsTotal += chosen?.pickupSeconds ?? 0
      if (step.ride.vehicleKind === 'autonomous') autonomousCompletions += 1
      step = session.markEnRoute(opened.ride.rideId)
      countEngaged(step.events, starts, stops)
      step = session.markArrived(opened.ride.rideId, { atChosenPoint: true })
      countEngaged(step.events, starts, stops)
      step = session.startTrip(opened.ride.rideId)
      countEngaged(step.events, starts, stops)
      step = session.complete(opened.ride.rideId)
      countEngaged(step.events, starts, stops)
      matched += 1
      fallbacksUsed += step.ride.fallbacksUsed
    } else {
      unmatched += 1
      fallbacksUsed += step.ride.fallbacksUsed
    }
  }

  return {
    drivers: 20,
    requests: 50,
    matched,
    unmatched,
    matchRatePpm: Number(roundDivHalfAway(BigInt(matched) * 1_000_000n, 50n)),
    averagePickupWaitSeconds:
      matched === 0 ? 0 : Number(roundDivHalfAway(BigInt(pickupWaitSecondsTotal), BigInt(matched))),
    pickupWaitSecondsTotal,
    fallbacksUsed,
    humanEngagedStarts: starts.n,
    humanEngagedStops: stops.n,
    autonomousCompletions,
    autonomousEngagedStarts: 0,
    autonomousEngagedStops: 0,
  }
}
