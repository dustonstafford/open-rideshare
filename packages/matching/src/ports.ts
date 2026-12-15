import type { LatLng } from '@open-rideshare/engine'
import type { BusySignal, DriverRecord, RideRecord, VehicleKind } from './types.js'

/** Injected time. Matching never reads the wall clock. */
export interface Clock {
  nowMs(): number
}

/** Injected ids. Matching never draws a random id. */
export interface IdGenerator {
  next(kind: string): string
}

export interface RouteLeg {
  milliMiles: number
  seconds: number
}

export interface RouteQuery {
  from: LatLng
  to: LatLng
  via?: readonly LatLng[]
}

export interface ReturnTargetEstimate {
  /** Route distance from the driver to the return target. 0 when already inside it. */
  bookingDistanceMilliMiles: number
  /** Route distance from the drop-off to that same target. */
  dropoffDistanceMilliMiles: number
  /** Predicted seconds for the extra distance only. */
  extraSeconds: number
}

/**
 * Expected miles and minutes. An operator's Valhalla service implements this.
 * This package does not open a socket.
 * Home and zone geometry stay behind the implementation. Matching sees durations
 * and distances only.
 */
export interface Routing {
  route(query: RouteQuery): RouteLeg | null
  returnTarget?(driverId: string, dropoff: LatLng): ReturnTargetEstimate | null
  /** Clock-off. Null when the estimate is unavailable. The home address is not an argument. */
  secondsFromDropoffToHome?(driverId: string, dropoff: LatLng): number | null
}

/**
 * Persistence for one operator. `tryAssign` must be atomic in a real database:
 * it succeeds only when that slot is free. The memory store is for tests and
 * for the simulation.
 */
export interface MatchingStore {
  getDriver(driverId: string): DriverRecord | null
  listDrivers(): readonly DriverRecord[]
  saveDriver(driver: DriverRecord): void
  getRide(rideId: string): RideRecord | null
  saveRide(ride: RideRecord): void
  tryAssign(driverId: string, rideId: string, slot: 'primary' | 'chain'): boolean
  release(driverId: string, rideId: string): void
}

/**
 * The driver app sends this to its other operator sessions.
 * There is no shared server. This package does not deliver the signal.
 */
export interface MultiOperatorBusy {
  signal(signal: BusySignal): void
}

export interface FleetOffer {
  rideId: string
  fleetId: string | null
  driverId: string
  vehicleId: string
  vehicleKind: VehicleKind
  /** The grace window ends at this instant. Silence keeps a human ride. A silent autonomous vehicle is a decline. */
  acceptByMs: number
  totalFareCents: number
}

export type FleetCloseOutcome = 'accepted' | 'timeout_kept' | 'declined' | 'rider_cancelled'

export interface FleetCloseNotice {
  rideId: string
  fleetId: string | null
  driverId: string
  vehicleId: string
  outcome: FleetCloseOutcome
}

export type FleetEndOutcome =
  | 'completed'
  | 'rider_cancelled'
  | 'driver_cancelled'
  | 'driver_no_show'
  | 'rider_no_show'
  | 'mutual_cancelled'
  | 'vehicle_fault'

export interface FleetEndNotice {
  rideId: string
  fleetId: string | null
  driverId: string
  vehicleId: string
  outcome: FleetEndOutcome
}

/**
 * Outbound notices for a fleet gateway. Matching does not call a fleet API.
 * The gateway calls `MatchingSession.accept` or `MatchingSession.decline`
 * before `acceptByMs`. The window length is the decline grace window.
 */
export interface FleetAcceptProvider {
  offer(offer: FleetOffer): void
  /** The offer is no longer waiting for a decision. */
  close(notice: FleetCloseNotice): void
  /** An accepted trip ended. Not called when the offer was declined. */
  end(notice: FleetEndNotice): void
}
