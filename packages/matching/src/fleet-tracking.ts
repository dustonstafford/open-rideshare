import type { AreaCell } from '@open-rideshare/engine'
import { assignmentKey, type CarAssignmentLock } from './cars.js'
import {
  optimizeFleetPositioning,
  type Coordinate,
  type DemandZoneInput,
  type FleetPositioningPlan,
  type PositioningConfig,
  type TrackedVehicle,
  type TrackedVehicleStatus,
} from './positioning.js'
import type { Routing } from './ports.js'
import type { DriverRecord, RidePhase } from './types.js'

export interface DriverPositioningState {
  repositioningZoneId: string | null
  repositioningEtaSeconds: number | null
  dismissedZoneIds: readonly string[]
}

export interface DemandZoneGeometry {
  zoneId: string
  label: string
  center: Coordinate
  radiusMeters?: number
  recentRequests?: number
  savedRides?: number
}

const EN_ROUTE_PHASES: readonly RidePhase[] = ['grace', 'accepted', 'en_route', 'arrived']

/** Maps a matching driver's active ride phase and optional repositioning intent to a tracker status. */
export function trackedStatusForDriver(
  driver: Pick<DriverRecord, 'activeRideId' | 'activePhase'>,
  repositioningZoneId: string | null,
): TrackedVehicleStatus {
  if (driver.activeRideId !== null) {
    if (driver.activePhase === 'in_trip') return 'on_trip'
    if (driver.activePhase && EN_ROUTE_PHASES.includes(driver.activePhase)) return 'en_route_to_pickup'
    return 'on_trip'
  }
  if (repositioningZoneId) return 'repositioning'
  return 'idle'
}

/**
 * Converts matching store records into tracker vehicles for one operator.
 * Offline and standby drivers are excluded because only online vehicles are tracked as active supply.
 * Autonomous cars held on another operator via `cars` are marked `heldElsewhere`.
 */
export function driversToTrackedVehicles(input: {
  drivers: readonly DriverRecord[]
  operatorId: string
  cars?: CarAssignmentLock | null
  stateByDriverId?: ReadonlyMap<string, DriverPositioningState>
}): TrackedVehicle[] {
  const heldElsewhereKeys = new Set<string>()
  if (input.cars) {
    for (const hold of input.cars.held()) {
      if (hold.operatorId !== input.operatorId) heldElsewhereKeys.add(hold.carKey)
    }
  }

  const result: TrackedVehicle[] = []
  for (const driver of input.drivers) {
    if (driver.operatorId !== input.operatorId) continue
    if (driver.availability !== 'online') continue
    if (!driver.location) continue

    const carKey = assignmentKey(driver)
    const heldElsewhere = carKey !== null && heldElsewhereKeys.has(carKey)
    const state = input.stateByDriverId?.get(driver.driverId)
    const repositioningZoneId = driver.activeRideId === null ? (state?.repositioningZoneId ?? null) : null
    const status = trackedStatusForDriver(driver, repositioningZoneId)

    result.push({
      vehicleId: driver.vehicle.vehicleId,
      driverId: driver.driverId,
      operatorId: driver.operatorId,
      vehicleKind: driver.vehicleKind,
      fleetId: driver.vehicle.fleetId ?? driver.fleetId,
      label: `${driver.vehicle.make} ${driver.vehicle.model}`.trim() || driver.vehicle.vehicleId,
      status,
      location: { lat: driver.location.lat, lng: driver.location.lng },
      observedAtMs: driver.location.observedAtMs,
      dropoff: driver.activeDropoff ? { lat: driver.activeDropoff.lat, lng: driver.activeDropoff.lng } : null,
      dropoffEtaSeconds: driver.activeRideId !== null ? driver.activeRemainingSeconds : null,
      repositioningZoneId,
      repositioningEtaSeconds: repositioningZoneId ? (state?.repositioningEtaSeconds ?? null) : null,
      dismissedZoneIds: state?.dismissedZoneIds ?? [],
      heldElsewhere,
    })
  }
  return result
}

/**
 * Combines `@open-rideshare/engine` live demand cells with zone coordinates and recent/saved counts
 * to produce optimizer demand zone inputs.
 */
export function demandZonesFromAreaCells(
  cells: readonly AreaCell[],
  geometries: readonly DemandZoneGeometry[],
): DemandZoneInput[] {
  const byId = new Map<string, AreaCell>()
  for (const cell of cells) byId.set(cell.areaId, cell)
  return geometries.map((geo) => {
    const cell = byId.get(geo.zoneId)
    return {
      zoneId: geo.zoneId,
      label: geo.label,
      center: { lat: geo.center.lat, lng: geo.center.lng },
      radiusMeters: geo.radiusMeters,
      liveRequests: cell?.openRequests ?? 0,
      recentRequests: geo.recentRequests ?? 0,
      savedRides: geo.savedRides ?? 0,
      distinctRiderCount: cell?.distinctRiderCount ?? 0,
    }
  })
}

const MILLI_MILES_TO_METERS = 1_609_344

/** Adapts a matching `Routing` implementation into the optimizer's travel estimator. */
export function routingTravelEstimator(routing: Routing): (from: Coordinate, to: Coordinate) => { distanceMeters: number; travelSeconds: number } | null {
  return (from, to) => {
    const leg = routing.route({ from, to })
    if (!leg) return null
    const distanceMeters = Math.round((leg.milliMiles * MILLI_MILES_TO_METERS) / 1_000_000)
    return { distanceMeters, travelSeconds: leg.seconds }
  }
}

/** Runs the fleet positioning optimizer directly over matching records and routing. */
export function optimizeMatchingFleet(input: {
  drivers: readonly DriverRecord[]
  operatorId: string
  zones: readonly DemandZoneInput[]
  nowMs: number
  routing?: Routing | null
  cars?: CarAssignmentLock | null
  stateByDriverId?: ReadonlyMap<string, DriverPositioningState>
  config?: Partial<PositioningConfig>
  canServeZone?: (vehicle: TrackedVehicle, zone: DemandZoneInput) => boolean
}): FleetPositioningPlan {
  const vehicles = driversToTrackedVehicles({
    drivers: input.drivers,
    operatorId: input.operatorId,
    cars: input.cars,
    stateByDriverId: input.stateByDriverId,
  })
  return optimizeFleetPositioning({
    vehicles,
    zones: input.zones,
    nowMs: input.nowMs,
    config: input.config,
    estimateTravel: input.routing ? routingTravelEstimator(input.routing) : undefined,
    canServeZone: input.canServeZone,
  })
}
