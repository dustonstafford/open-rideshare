import {
  optimizeFleetPositioning,
  type DemandZoneInput,
  type PositioningRecommendation,
  type TrackedVehicle,
} from '../../../../packages/matching/src/positioning'

export type { PositioningRecommendation }

const DEMO_NOW_MS = Date.parse('2026-12-21T18:00:00.000Z')

/** Demo idle driver in Balboa Park, between Hillcrest and North Park. */
export const demoIdleDriver: TrackedVehicle = {
  vehicleId: 'demo-driver',
  driverId: 'demo-driver',
  operatorId: 'city',
  vehicleKind: 'human',
  fleetId: null,
  label: 'Your car',
  status: 'idle',
  location: { lat: 32.736, lng: -117.145 },
  observedAtMs: DEMO_NOW_MS,
}

export const demoDemandZones: DemandZoneInput[] = [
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
    liveRequests: 1,
    recentRequests: 1,
    savedRides: 0,
    distinctRiderCount: 5,
  },
]

export function formatDriveEstimate(travelSeconds: number, milliMiles: number): string {
  const minutes = Math.max(1, Math.round(travelSeconds / 60))
  const miles = (milliMiles / 1000).toFixed(1)
  return `${minutes} min · ${miles} mi`
}

/** Advisory recommendation for the signed-in idle driver, or null when staying put is better. */
export function demoDriverRecommendation(
  dismissedZoneIds: readonly string[] = [],
): PositioningRecommendation | null {
  const plan = optimizeFleetPositioning({
    vehicles: [{ ...demoIdleDriver, dismissedZoneIds }],
    zones: demoDemandZones,
    nowMs: DEMO_NOW_MS,
  })
  return plan.recommendations.find((row) => row.driverId === demoIdleDriver.driverId) ?? null
}
