import type { CarAssignmentLock } from '../src/cars.js'
import { constantSpeedRouter } from '../src/reference-router.js'
import { counterIds, manualClock, memoryStore } from '../src/memory.js'
import { MatchingSession, type MatchingDeps } from '../src/session.js'
import type { FleetAcceptProvider, FleetCloseNotice, FleetEndNotice, FleetOffer, Routing } from '../src/ports.js'
import type { MatchingSettings } from '../src/settings.js'
import type { BusySignal, DriverRecord, LatLng, RideRequest, RiderProfile, VehicleKind } from '../src/types.js'

export const T0 = 1_700_000_000_000
export const PICKUP: LatLng = { lat: 32.72, lng: -117.16 }
export const DROPOFF: LatLng = { lat: 32.73, lng: -117.15 }

export const rider: RiderProfile = {
  riderId: 'rider-1',
  rating: { reviewCount: 8, averageMilliStars: 4800 },
  minimumDriverRatingMilliStars: null,
  includeNewDrivers: true,
}

export function directRequest(patch: Partial<RideRequest> = {}): RideRequest {
  return {
    pickup: PICKUP,
    dropoff: DROPOFF,
    mode: 'cheapest',
    ...patch,
  }
}

export function humanDriver(driverId: string, patch: Partial<DriverRecord> = {}): DriverRecord {
  const { vehicle: vehiclePatch, ...rest } = patch
  const vehicle = {
    vehicleId: `veh-${driverId}`,
    vehicleKind: 'human' as VehicleKind,
    fleetId: null,
    make: 'Honda',
    model: 'Civic',
    seats: 4,
    wheelchairAccessibleVerified: false,
    carriesFoldingWheelchair: true,
    ...vehiclePatch,
  }
  return {
    driverId,
    operatorId: 'city',
    vehicleKind: 'human',
    fleetId: null,
    perMileMicrocents: 100 * 1_000_000,
    perMinuteMicrocents: 30 * 1_000_000,
    minimumFareCents: null,
    petFeeCents: 200,
    acceptsPets: true,
    cleaningCapCents: 4000,
    acceptsStops: true,
    maxStopWaitSeconds: 10 * 60,
    pickupGraceSeconds: 2 * 60,
    maxExtraPickupWaitSeconds: 10 * 60,
    rating: { reviewCount: 12, averageMilliStars: 4700 },
    minimumRiderRatingMilliStars: null,
    includeNewRiders: true,
    availability: 'online',
    location: { lat: 32.721, lng: -117.161, observedAtMs: T0 },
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
    ...rest,
    vehicle,
  }
}

export function agreeToDriverless(box: World, atMs = box.clock.nowMs()): void {
  box.session.recordDriverlessConsent(rider.riderId, atMs)
}

export function autonomousDriver(driverId: string, patch: Partial<DriverRecord> = {}): DriverRecord {
  const { vehicle: vehiclePatch, ...rest } = patch
  return humanDriver(driverId, {
    ...rest,
    vehicleKind: rest.vehicleKind ?? 'autonomous',
    fleetId: rest.fleetId === undefined ? 'fleet-a' : rest.fleetId,
    vehicle: {
      vehicleId: `veh-${driverId}`,
      vehicleKind: 'autonomous',
      fleetId: 'fleet-a',
      make: 'Open',
      model: 'Shuttle',
      seats: 4,
      wheelchairAccessibleVerified: false,
      carriesFoldingWheelchair: true,
      ...vehiclePatch,
    },
  })
}

export interface World {
  clock: ReturnType<typeof manualClock>
  store: ReturnType<typeof memoryStore>
  session: MatchingSession
  signals: BusySignal[]
  offers: FleetOffer[]
  closes: FleetCloseNotice[]
  ends: FleetEndNotice[]
  routing: Routing
}

export function world(options: {
  drivers?: DriverRecord[]
  settings?: Partial<MatchingSettings>
  routing?: Routing
  fleet?: boolean
  pickupAllowed?: MatchingDeps['pickupAllowed']
  cars?: CarAssignmentLock | null
} = {}): World {
  const clock = manualClock(T0)
  const store = memoryStore()
  const signals: BusySignal[] = []
  const offers: FleetOffer[] = []
  const closes: FleetCloseNotice[] = []
  const ends: FleetEndNotice[] = []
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
  const routing = options.routing ?? constantSpeedRouter({ metersPerSecond: 10 })
  for (const driver of options.drivers ?? []) store.saveDriver(driver)
  const session = new MatchingSession({
    clock,
    ids: counterIds('t'),
    routing,
    store,
    busy: {
      signal(signal) {
        signals.push(signal)
      },
    },
    fleet: options.fleet === false ? null : fleet,
    cars: options.cars,
    settings: options.settings,
    pickupAllowed: options.pickupAllowed,
  })
  return { clock, store, session, signals, offers, closes, ends, routing }
}

export function kinds(events: { type: string }[]): string[] {
  return events.map((event) => event.type)
}
