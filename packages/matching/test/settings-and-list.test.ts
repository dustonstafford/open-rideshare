import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compareRoundTrip } from '@open-rideshare/engine'
import { selectCandidates } from '../src/candidates.js'
import { MatchingError } from '../src/errors.js'
import { fairnessKey } from '../src/fairness.js'
import { memoryStore } from '../src/memory.js'
import { normalizeRequest } from '../src/request.js'
import { quoteDriver } from '../src/quote.js'
import { DEFAULT_MATCHING_SETTINGS, resolveSettings } from '../src/settings.js'
import { savedRideReminder } from '../src/session.js'
import {
  DROPOFF,
  PICKUP,
  T0,
  autonomousDriver,
  directRequest,
  humanDriver,
  rider,
  world,
} from './harness.js'

describe('settings', () => {
  it('ships the documented defaults', () => {
    expect(DEFAULT_MATCHING_SETTINGS.declineGraceSeconds).toBe(45)
    expect(DEFAULT_MATCHING_SETTINGS.maxSearchEtaSeconds).toBeNull()
    expect(DEFAULT_MATCHING_SETTINGS.maxSearchRadiusMeters).toBeNull()
    expect(DEFAULT_MATCHING_SETTINGS.maxFallbacks).toBeNull()
    expect(DEFAULT_MATCHING_SETTINGS.riderNoShowWaitSeconds).toBe(300)
    expect(DEFAULT_MATCHING_SETTINGS.driverNoShowStartSeconds).toBe(180)
    expect(DEFAULT_MATCHING_SETTINGS.driverNoShowSlipSeconds).toBe(600)
    expect(DEFAULT_MATCHING_SETTINGS.standbyNoticeLimit).toBe(3)
    expect(DEFAULT_MATCHING_SETTINGS.maxLocationAgeSeconds).toBe(30)
    expect(DEFAULT_MATCHING_SETTINGS.cancelsBeforeOffline).toBe(2)
    expect(DEFAULT_MATCHING_SETTINGS.offAppCancelFeeCents).toBeNull()
    expect(DEFAULT_MATCHING_SETTINGS.operatorMarginPpm).toBe(0)
    expect(DEFAULT_MATCHING_SETTINGS.card).toBeNull()
    expect(DEFAULT_MATCHING_SETTINGS.returnChargesPerMinute).toBe(true)
    expect(DEFAULT_MATCHING_SETTINGS.minimumReviews).toBe(5)
  })

  it('rejects a setting that cannot be applied', () => {
    expect(() => resolveSettings({ declineGraceSeconds: -1 })).toThrow(MatchingError)
    expect(() => resolveSettings({ cancelsBeforeOffline: 0 })).toThrow(MatchingError)
    expect(() => resolveSettings({ card: { ppm: 1_000_000, fixedCents: 0 } })).toThrow(MatchingError)
    expect(() => resolveSettings({ minimumReviews: 0 })).toThrow(MatchingError)
    expect(() => resolveSettings({ minimumReviews: 21 })).toThrow(MatchingError)
    expect(() => resolveSettings({ standbyNoticeLimit: 0 })).toThrow(MatchingError)
  })

  it('keeps an explicit null and fills an omitted key', () => {
    const settings = resolveSettings({ maxSearchEtaSeconds: 600 })
    expect(settings.maxSearchEtaSeconds).toBe(600)
    expect(settings.declineGraceSeconds).toBe(45)
    expect(resolveSettings({ maxFallbacks: null }).maxFallbacks).toBeNull()
  })
})

describe('request defaults', () => {
  it('leaves autonomous vehicles in and returns the rider to the list', () => {
    const request = normalizeRequest(directRequest())
    expect(request.excludeAutonomous).toBe(false)
    expect(request.fallback).toBe('return_to_list')
    expect(request.minimumSeats).toBe(1)
    expect(request.pet).toBe(false)
    expect(request.serviceAnimal).toBe(false)
    expect(request.foldingWheelchair).toBe(false)
  })

  it('refuses a round trip with no return point', () => {
    expect(() => normalizeRequest(directRequest({ shape: 'round_wait' }))).toThrow(MatchingError)
  })
})

describe('the list', () => {
  const settings = resolveSettings()
  const routing = world().routing

  function listed(drivers: ReturnType<typeof humanDriver>[], request = normalizeRequest(directRequest())) {
    return selectCandidates({
      drivers,
      rider,
      request,
      requestId: 'req-1',
      operatorId: 'city',
      nowMs: T0,
      settings,
      routing,
      availability: 'online',
    })
  }

  it('shows price, pickup time, timeline, car, seats, and rating', () => {
    const selection = listed([humanDriver('ada')])
    const offer = selection.offers[0]
    expect(offer?.preselected).toBe(true)
    expect(offer?.make).toBe('Honda')
    expect(offer?.model).toBe('Civic')
    expect(offer?.seats).toBe(4)
    expect(offer?.pickupSeconds).toBeGreaterThan(0)
    expect(offer?.dropoffSeconds).toBeGreaterThan(offer?.pickupSeconds ?? 0)
    expect(offer?.totalFareCents).toBeGreaterThan(0)
    expect(offer?.ratingStatus).toBe('rated')
    expect(offer?.averageMilliStars).toBe(4700)
    expect(offer?.vehicleKind).toBe('human')
    expect(offer?.fleetId).toBeNull()
  })

  it('hides an autonomous vehicle only when the rider asks', () => {
    const drivers = [humanDriver('ada'), autonomousDriver('bot')]
    expect(listed(drivers).offers.map((offer) => offer.driverId).sort()).toEqual(['ada', 'bot'])
    const hidden = listed(drivers, normalizeRequest(directRequest({ excludeAutonomous: true })))
    expect(hidden.offers.map((offer) => offer.driverId)).toEqual(['ada'])
    expect(hidden.excluded.some((row) => row.reason === 'autonomous')).toBe(true)
  })

  it('uses the vehicle fleet id when the driver record omits one', () => {
    const driver = humanDriver('ada', {
      fleetId: null,
      vehicle: {
        vehicleId: 'veh-ada',
        vehicleKind: 'human',
        fleetId: 'fleet-b',
        make: 'Honda',
        model: 'Civic',
        seats: 4,
        wheelchairAccessibleVerified: false,
        carriesFoldingWheelchair: true,
      },
    })
    expect(listed([driver]).offers[0]?.fleetId).toBe('fleet-b')
  })

  it('drops a driver when the two fleet ids disagree', () => {
    const driver = humanDriver('ada', {
      fleetId: 'fleet-a',
      vehicle: {
        vehicleId: 'veh-ada',
        vehicleKind: 'human',
        fleetId: 'fleet-b',
        make: 'Honda',
        model: 'Civic',
        seats: 4,
        wheelchairAccessibleVerified: false,
        carriesFoldingWheelchair: true,
      },
    })
    const selection = listed([driver])
    expect(selection.offers).toHaveLength(0)
    expect(selection.excluded[0]?.reason).toBe('inconsistent_vehicle')
  })

  it('drops a driver whose vehicle kind does not match', () => {
    const driver = autonomousDriver('bot', { vehicleKind: 'human' })
    const selection = listed([driver])
    expect(selection.offers).toHaveLength(0)
    expect(selection.excluded[0]?.reason).toBe('inconsistent_vehicle')
  })

  it('keeps a verified wheelchair van and a folding-wheelchair car', () => {
    const wav = humanDriver('wav', {
      vehicle: {
        vehicleId: 'veh-wav',
        vehicleKind: 'human',
        fleetId: null,
        make: 'Toyota',
        model: 'Sienna',
        seats: 6,
        wheelchairAccessibleVerified: true,
        carriesFoldingWheelchair: true,
      },
    })
    const plain = humanDriver('plain', {
      vehicle: {
        vehicleId: 'veh-plain',
        vehicleKind: 'human',
        fleetId: null,
        make: 'Honda',
        model: 'Civic',
        seats: 4,
        wheelchairAccessibleVerified: false,
        carriesFoldingWheelchair: false,
      },
    })
    const wavOnly = listed([wav, plain], normalizeRequest(directRequest({ wheelchairAccessibleOnly: true })))
    expect(wavOnly.offers.map((offer) => offer.driverId)).toEqual(['wav'])
    const folding = listed([wav, plain], normalizeRequest(directRequest({ foldingWheelchair: true })))
    expect(folding.offers.map((offer) => offer.driverId)).toEqual(['wav'])
  })

  it('filters pets, and does not filter or charge a service animal alone', () => {
    const noPets = humanDriver('no-pets', { acceptsPets: false, petFeeCents: 500 })
    const pets = humanDriver('pets', { petFeeCents: 250, cleaningCapCents: 3000 })
    const petRide = listed([noPets, pets], normalizeRequest(directRequest({ pet: true })))
    expect(petRide.offers.map((offer) => offer.driverId)).toEqual(['pets'])
    expect(petRide.offers[0]?.petFeeCents).toBe(250)
    expect(petRide.offers[0]?.totalFareCents).toBe((petRide.offers[0]?.quote.totalCents ?? 0) + 250)
    expect(petRide.offers[0]?.cleaningCapCents).toBe(3000)
    expect(petRide.offers[0]?.quote.lines.some((line) => line.id === 'driver-pet-fee')).toBe(false)

    const service = listed([noPets], normalizeRequest(directRequest({ serviceAnimal: true })))
    expect(service.offers).toHaveLength(1)
    expect(service.offers[0]?.petFeeCents).toBe(0)
    expect(service.offers[0]?.cleaningCapCents).toBeNull()

    const both = listed([pets], normalizeRequest(directRequest({ pet: true, serviceAnimal: true })))
    expect(both.offers[0]?.petFeeCents).toBe(250)
  })

  it('keeps a chained driver whose live fix is stale when the drop-off is known', () => {
    const chained = humanDriver('ada', {
      location: { lat: 32.721, lng: -117.161, observedAtMs: T0 - 120_000 },
      chainingEnabled: true,
      chainingRadiusMeters: 50_000,
      activeRideId: 'current',
      activePhase: 'in_trip',
      activeDropoff: PICKUP,
      activeRemainingSeconds: 90,
    })
    const selection = listed([chained])
    expect(selection.offers.map((offer) => offer.driverId)).toEqual(['ada'])
    expect(selection.offers[0]?.pickupSeconds).toBeGreaterThanOrEqual(90)
  })

  it('leaves a stale online fix off the list and keeps a standby base point', () => {
    const stale = humanDriver('stale', {
      location: { lat: 32.721, lng: -117.161, observedAtMs: T0 - 31_000 },
    })
    const fresh = humanDriver('fresh')
    const online = listed([stale, fresh])
    expect(online.offers.map((offer) => offer.driverId)).toEqual(['fresh'])
    expect(online.excluded.some((row) => row.reason === 'stale_location')).toBe(true)

    const standby = selectCandidates({
      drivers: [{ ...stale, availability: 'standby' }],
      rider,
      request: normalizeRequest(directRequest()),
      requestId: 'req-standby',
      operatorId: 'city',
      nowMs: T0,
      settings,
      routing,
      availability: 'standby',
    })
    expect(standby.offers.map((offer) => offer.driverId)).toEqual(['stale'])
  })

  it('does not book a standby driver, and does not list a busy driver twice', () => {
    const busy = humanDriver('busy', { activeRideId: 'other', activePhase: 'accepted' })
    const selection = listed([busy, humanDriver('free')])
    expect(selection.offers.map((offer) => offer.driverId)).toEqual(['free'])
    expect(selection.excluded.some((row) => row.driverId === 'busy' && row.reason === 'busy')).toBe(true)
  })

  it('breaks a tie with the request, not with the same driver every time', () => {
    const left = humanDriver('aaaa', { location: { ...PICKUP, observedAtMs: T0 } })
    const right = humanDriver('bbbb', { location: { ...PICKUP, observedAtMs: T0 } })
    const first = listed([left, right])
    const second = selectCandidates({
      drivers: [left, right],
      rider,
      request: normalizeRequest(directRequest()),
      requestId: 'req-other',
      operatorId: 'city',
      nowMs: T0,
      settings,
      routing,
      availability: 'online',
    })
    expect(first.offers[0]?.totalFareCents).toBe(second.offers[0]?.totalFareCents)
    expect(first.offers[0]?.pickupSeconds).toBe(second.offers[0]?.pickupSeconds)
    const order = (requestId: string) =>
      ['aaaa', 'bbbb'].sort((a, b) => {
        const delta = fairnessKey(requestId, a) - fairnessKey(requestId, b)
        return delta !== 0 ? delta : a < b ? -1 : 1
      })
    expect(first.offers.map((offer) => offer.driverId)).toEqual(order('req-1'))
    expect(second.offers.map((offer) => offer.driverId)).toEqual(order('req-other'))
  })

  it('fails closed when the clock-off estimate is missing', () => {
    const driver = humanDriver('ada', { clockOffAtMs: T0 + 60_000 })
    const selection = listed([driver])
    expect(selection.offers).toHaveLength(0)
    expect(selection.excluded[0]?.reason).toBe('clock_off')
  })

  it('prices a wait-and-return the same way the pricing engine does', () => {
    const driver = humanDriver('ada')
    const request = normalizeRequest(
      directRequest({
        shape: 'round_wait',
        returnTo: PICKUP,
        requestedWaitSeconds: 600,
      }),
    )
    const origin = driver.location!
    const pickup = routing.route({ from: origin, to: request.pickup })!
    const outbound = routing.route({ from: request.pickup, to: request.dropoff })!
    const inbound = routing.route({ from: request.dropoff, to: request.returnTo! })!
    const comparison = compareRoundTrip({
      driver: {
        perMileMicrocents: driver.perMileMicrocents,
        perMinuteMicrocents: driver.perMinuteMicrocents,
        minimumFareCents: driver.minimumFareCents,
      },
      pickup,
      outbound,
      inbound,
      returnPickup: { milliMiles: 0, seconds: 0 },
      requestedWaitSeconds: 600,
      maxWaitSeconds: driver.maxStopWaitSeconds,
      acceptsStops: true,
    })
    const quoted = quoteDriver({
      driver,
      kind: 'human',
      fleetId: null,
      request,
      settings,
      routing,
      origin,
      holdSeconds: 0,
    })
    expect(quoted.ok).toBe(true)
    if (!quoted.ok) return
    expect(quoted.offer.quote.totalCents).toBe(comparison.waitQuote?.totalCents)
    expect(quoted.offer.returnIfBookedLaterCents).toBe(comparison.returnReminder.quoteIfBookedLater.totalCents)
  })
})

describe('assignment', () => {
  it('refuses a second primary and allows one chain', () => {
    const store = memoryStore()
    store.saveDriver(humanDriver('ada'))
    expect(store.tryAssign('ada', 'ride-1', 'primary')).toBe(true)
    expect(store.tryAssign('ada', 'ride-2', 'primary')).toBe(false)
    expect(store.tryAssign('ada', 'ride-2', 'chain')).toBe(true)
    expect(store.tryAssign('ada', 'ride-3', 'chain')).toBe(false)
    expect(store.tryAssign('ada', 'ride-1', 'primary')).toBe(true)
    store.release('ada', 'ride-1')
    expect(store.getDriver('ada')?.activeRideId).toBeNull()
    expect(store.getDriver('ada')?.chainedRideId).toBe('ride-2')
  })
})

describe('saved rides', () => {
  it('is a reminder, not a dispatch', () => {
    const reminder = savedRideReminder()
    expect(reminder.booked).toBe(false)
    expect(reminder.reminder.kind).toBe('reminder')
    const box = world({ drivers: [humanDriver('ada')] })
    expect(() =>
      box.session.openRequest({ operatorId: 'city', rider, request: directRequest(), saved: true }),
    ).toThrow(MatchingError)
  })
})

describe('no I/O', () => {
  it('does not read a clock, draw a random id, or call a network', () => {
    const src = join(import.meta.dirname, '../src')
    const banned = /fetch\s*\(|XMLHttpRequest|supabase|firebase|Date\.now|Math\.random|setTimeout|setInterval|https?:\/\//i
    const files = walk(src)
    expect(files.length).toBeGreaterThan(5)
    for (const file of files) {
      expect(readFileSync(file, 'utf8')).not.toMatch(banned)
    }
  })
})

function walk(dir: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...walk(path))
    else if (entry.name.endsWith('.ts')) found.push(path)
  }
  return found
}
