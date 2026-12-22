import {
  optimizeFleetPositioning,
  type DemandZoneInput,
  type FleetPositioningPlan,
  type PositioningConfig,
  type PositioningRecommendation,
  type TrackedVehicle,
  type TrackedVehicleStatus,
} from '../../matching/src/positioning.js'
import { pointInPolygon } from './polygon.js'
import type { FleetRecord, LngLat, RideOffer, TripRecord, VehicleRecord } from './types.js'

export interface VehiclePositioningState {
  repositioningZoneId: string | null
  repositioningEtaSeconds: number | null
  dismissedZoneIds: readonly string[]
}

export interface PublishRepositioningInput {
  operatorId: string
  zones: readonly DemandZoneInput[]
  /** Human drivers and any other operator-tracked cars. Fleet cars are added from this gateway. */
  vehicles?: readonly TrackedVehicle[]
  nowMs?: number
  config?: Partial<PositioningConfig>
}

export interface FleetRepositioningNotice {
  advisory: true
  generatedAtMs: number
  recommendations: PositioningRecommendation[]
}

const EN_ROUTE_PHASES: readonly TripRecord['phase'][] = ['accepted', 'en_route', 'arrived']

/** Maps a gateway vehicle and its active trip onto the shared tracker status. */
export function trackedStatusForFleetVehicle(
  vehicle: Pick<VehicleRecord, 'busy'>,
  trip: TripRecord | null,
  repositioningZoneId: string | null,
): TrackedVehicleStatus {
  if (trip) {
    if (trip.phase === 'in_trip') return 'on_trip'
    if (EN_ROUTE_PHASES.includes(trip.phase)) return 'en_route_to_pickup'
  }
  if (vehicle.busy) return 'on_trip'
  if (repositioningZoneId) return 'repositioning'
  return 'idle'
}

/** Converts approved, online fleet cars into tracker vehicles for the shared optimizer. */
export function fleetVehiclesToTracked(input: {
  operatorId: string
  fleets: ReadonlyMap<string, FleetRecord>
  vehicles: Iterable<VehicleRecord>
  trips: Iterable<TripRecord>
  offers: ReadonlyMap<string, RideOffer>
  stateByVehicleId: ReadonlyMap<string, VehiclePositioningState>
  nowMs: number
}): TrackedVehicle[] {
  const activeTripByVehicle = new Map<string, TripRecord>()
  for (const trip of input.trips) {
    if (trip.phase === 'completed' || trip.phase === 'faulted') continue
    activeTripByVehicle.set(trip.vehicleId, trip)
  }

  const tracked: TrackedVehicle[] = []
  for (const vehicle of input.vehicles) {
    const fleet = input.fleets.get(vehicle.fleetId)
    if (!fleet || fleet.status !== 'approved' || !vehicle.online || !vehicle.location) continue
    const trip = activeTripByVehicle.get(vehicle.id) ?? null
    const offer = trip ? (input.offers.get(trip.offerId) ?? null) : null
    const state = input.stateByVehicleId.get(vehicle.id)
    const repositioningZoneId = vehicle.busy ? null : (state?.repositioningZoneId ?? null)
    tracked.push({
      vehicleId: vehicle.id,
      driverId: vehicle.id,
      operatorId: input.operatorId,
      vehicleKind: 'autonomous',
      fleetId: vehicle.fleetId,
      label: vehicle.name,
      status: trackedStatusForFleetVehicle(vehicle, trip, repositioningZoneId),
      location: { lat: vehicle.location.lat, lng: vehicle.location.lng },
      observedAtMs: Date.parse(vehicle.location.at) || input.nowMs,
      dropoff: offer ? { lat: offer.dropoff.lat, lng: offer.dropoff.lng } : null,
      dropoffEtaSeconds: trip && offer ? Math.max(60, Math.round(offer.trip.occupiedSeconds)) : null,
      repositioningZoneId,
      repositioningEtaSeconds: repositioningZoneId ? (state?.repositioningEtaSeconds ?? null) : null,
      dismissedZoneIds: state?.dismissedZoneIds ?? [],
    })
  }
  return tracked
}

export function zoneCenterInServiceArea(center: LngLat, vehicle: VehicleRecord): boolean {
  return pointInPolygon(center, vehicle.serviceArea)
}

/** Runs the shared anti-herding optimizer over mixed human and self-driving supply. */
export function planFleetRepositioning(input: {
  vehicles: readonly TrackedVehicle[]
  zones: readonly DemandZoneInput[]
  nowMs: number
  config?: Partial<PositioningConfig>
  canServeZone?: (vehicle: TrackedVehicle, zone: DemandZoneInput) => boolean
}): FleetPositioningPlan {
  return optimizeFleetPositioning({
    vehicles: input.vehicles,
    zones: input.zones,
    nowMs: input.nowMs,
    config: input.config,
    canServeZone: input.canServeZone,
  })
}
