import {
  optimizeFleetPositioning,
  type DemandZoneInput,
  type FleetPositioningPlan,
  type TrackedVehicle,
} from '../../../packages/matching/src/positioning'

const NOW_MS = Date.parse('2026-12-21T18:00:00.000Z')

export const coverageZones: DemandZoneInput[] = [
  {
    zoneId: 'hillcrest',
    label: 'Hillcrest',
    center: { lat: 32.748, lng: -117.161 },
    radiusMeters: 900,
    liveRequests: 4,
    recentRequests: 2,
    savedRides: 1,
    distinctRiderCount: 6,
  },
  {
    zoneId: 'north-park',
    label: 'North Park',
    center: { lat: 32.748, lng: -117.13 },
    radiusMeters: 900,
    liveRequests: 4,
    recentRequests: 1,
    savedRides: 0,
    distinctRiderCount: 6,
  },
  {
    zoneId: 'little-italy',
    label: 'Little Italy',
    center: { lat: 32.724, lng: -117.168 },
    radiusMeters: 900,
    liveRequests: 2,
    recentRequests: 1,
    savedRides: 0,
    distinctRiderCount: 5,
  },
  {
    zoneId: 'quiet-block',
    label: 'Quiet block',
    center: { lat: 32.73, lng: -117.15 },
    radiusMeters: 600,
    liveRequests: 1,
    recentRequests: 0,
    savedRides: 0,
    distinctRiderCount: 2,
  },
]

export const coverageVehicles: TrackedVehicle[] = [
  {
    vehicleId: 'human-idle-1',
    driverId: 'human-idle-1',
    operatorId: 'city',
    vehicleKind: 'human',
    fleetId: null,
    label: 'Human · idle',
    status: 'idle',
    location: { lat: 32.736, lng: -117.145 },
    observedAtMs: NOW_MS,
  },
  {
    vehicleId: 'human-idle-2',
    driverId: 'human-idle-2',
    operatorId: 'city',
    vehicleKind: 'human',
    fleetId: null,
    label: 'Human · idle',
    status: 'idle',
    location: { lat: 32.74, lng: -117.15 },
    observedAtMs: NOW_MS,
  },
  {
    vehicleId: 'human-trip',
    driverId: 'human-trip',
    operatorId: 'city',
    vehicleKind: 'human',
    fleetId: null,
    label: 'Human · on trip',
    status: 'on_trip',
    location: { lat: 32.742, lng: -117.155 },
    observedAtMs: NOW_MS,
    dropoff: { lat: 32.748, lng: -117.161 },
    dropoffEtaSeconds: 240,
  },
  {
    vehicleId: 'av-idle',
    driverId: 'av-idle',
    operatorId: 'city',
    vehicleKind: 'autonomous',
    fleetId: 'northline',
    label: 'Northline S4',
    status: 'idle',
    location: { lat: 32.746, lng: -117.132 },
    observedAtMs: NOW_MS,
  },
  {
    vehicleId: 'av-pickup',
    driverId: 'av-pickup',
    operatorId: 'city',
    vehicleKind: 'autonomous',
    fleetId: 'northline',
    label: 'Northline S4 · pickup',
    status: 'en_route_to_pickup',
    location: { lat: 32.73, lng: -117.16 },
    observedAtMs: NOW_MS,
    dropoff: { lat: 32.724, lng: -117.168 },
    dropoffEtaSeconds: 480,
  },
  {
    vehicleId: 'av-reposition',
    driverId: 'av-reposition',
    operatorId: 'city',
    vehicleKind: 'autonomous',
    fleetId: 'harbor',
    label: 'Harbor car',
    status: 'repositioning',
    location: { lat: 32.734, lng: -117.14 },
    observedAtMs: NOW_MS,
    repositioningZoneId: 'hillcrest',
    repositioningEtaSeconds: 300,
  },
]

export function demoCoveragePlan(): FleetPositioningPlan {
  return optimizeFleetPositioning({
    vehicles: coverageVehicles,
    zones: coverageZones,
    nowMs: NOW_MS,
  })
}

export function statusLabel(status: TrackedVehicle['status']): string {
  if (status === 'idle') return 'Idle'
  if (status === 'en_route_to_pickup') return 'En route to pickup'
  if (status === 'on_trip') return 'On trip'
  return 'Repositioning'
}

export function kindLabel(kind: TrackedVehicle['vehicleKind']): string {
  return kind === 'human' ? 'Human' : 'Self-driving'
}

export function balanceLabel(balance: FleetPositioningPlan['zones'][number]['balance']): string {
  if (balance === 'undersupplied') return 'Needs cars'
  if (balance === 'oversupplied') return 'Extra cars'
  if (balance === 'suppressed') return 'Hidden until 5 riders'
  return 'Balanced'
}

/** Places a coordinate on a 0–100 plot of the demo service area. */
export function plotPoint(lat: number, lng: number): { x: number; y: number } {
  const minLat = 32.718
  const maxLat = 32.756
  const minLng = -117.176
  const maxLng = -117.122
  const x = ((lng - minLng) / (maxLng - minLng)) * 100
  const y = ((maxLat - lat) / (maxLat - minLat)) * 100
  return {
    x: Math.min(96, Math.max(4, x)),
    y: Math.min(96, Math.max(4, y)),
  }
}
