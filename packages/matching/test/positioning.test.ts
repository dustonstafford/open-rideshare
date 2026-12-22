import { describe, expect, it } from 'vitest'
import { liveDemandCell } from '@open-rideshare/engine'
import { memoryCarLock } from '../src/cars.js'
import { demandZonesFromAreaCells } from '../src/fleet-tracking.js'
import {
  acceptRecommendation,
  clearRepositioning,
  dismissRecommendation,
  optimizeFleetPositioning,
  type Coordinate,
  type DemandZoneInput,
  type TrackedVehicle,
} from '../src/positioning.js'
import { autonomousDriver, directRequest, humanDriver, rider, T0, world } from './harness.js'

const HILLCREST: Coordinate = { lat: 32.748, lng: -117.161 }
const NORTH_PARK: Coordinate = { lat: 32.748, lng: -117.13 }
const LITTLE_ITALY: Coordinate = { lat: 32.724, lng: -117.168 }
const BALBOA_MID: Coordinate = { lat: 32.736, lng: -117.145 }
const FAR_EAST: Coordinate = { lat: 32.81, lng: -117.0 }

function makeVehicle(id: string, patch: Partial<TrackedVehicle> = {}): TrackedVehicle {
  return {
    vehicleId: id,
    driverId: `drv-${id}`,
    operatorId: 'city',
    vehicleKind: 'human',
    fleetId: null,
    label: `Car ${id}`,
    status: 'idle',
    location: BALBOA_MID,
    observedAtMs: T0,
    ...patch,
  }
}

function makeZone(id: string, label: string, center: Coordinate, patch: Partial<DemandZoneInput> = {}): DemandZoneInput {
  return {
    zoneId: id,
    label,
    center,
    radiusMeters: 900,
    liveRequests: 4,
    recentRequests: 2,
    savedRides: 0,
    distinctRiderCount: 6,
    ...patch,
  }
}

describe('fleet tracking and anti-herding positioning optimizer', () => {
  it('spreads multiple idle vehicles across under-served zones instead of herding into one hotspot', () => {
    const zones = [
      makeZone('hillcrest', 'Hillcrest', HILLCREST, { liveRequests: 4, recentRequests: 0 }),
      makeZone('north-park', 'North Park', NORTH_PARK, { liveRequests: 4, recentRequests: 0 }),
    ]
    const vehicles = [
      makeVehicle('h1', { location: BALBOA_MID }),
      makeVehicle('h2', { location: BALBOA_MID }),
      makeVehicle('h3', { location: BALBOA_MID }),
      makeVehicle('h4', { location: BALBOA_MID }),
    ]

    const plan = optimizeFleetPositioning({ vehicles, zones, nowMs: T0 })

    expect(plan.recommendations).toHaveLength(4)
    const toHillcrest = plan.recommendations.filter((r) => r.targetZoneId === 'hillcrest')
    const toNorthPark = plan.recommendations.filter((r) => r.targetZoneId === 'north-park')
    expect(toHillcrest).toHaveLength(2)
    expect(toNorthPark).toHaveLength(2)
    expect(plan.recommendations.every((r) => r.advisory === true)).toBe(true)
    expect(toHillcrest[0]?.advisoryMessage).toBe('Higher likelihood of getting a ride near Hillcrest')
  })

  it('beats naive greedy assignment when global swapping reduces total deadhead and covers both zones', () => {
    const zones = [
      makeZone('zone-a', 'Zone A', { lat: 32.75, lng: -117.16 }, { liveRequests: 1, recentRequests: 0, distinctRiderCount: 5 }),
      makeZone('zone-b', 'Zone B', { lat: 32.75, lng: -117.13 }, { liveRequests: 1, recentRequests: 0, distinctRiderCount: 5 }),
    ]
    const vehicles = [
      makeVehicle('v1', { location: { lat: 32.74, lng: -117.16 } }),
      makeVehicle('v2', { location: { lat: 32.74, lng: -117.145 } }),
    ]

    // Custom travel matrix:
    // v1 is 3 min from A, 11 min from B (near cutoff).
    // v2 is 2 min from A, 3 min from B.
    // Greedy would give v2 -> A (2 min) and force v1 -> B (11 min, deadhead too high).
    // Global optimum assigns v1 -> A (3 min) and v2 -> B (3 min).
    const plan = optimizeFleetPositioning({
      vehicles,
      zones,
      nowMs: T0,
      estimateTravel(from, to) {
        const isV1 = Math.abs(from.lng - -117.16) < 0.001
        const isZoneA = Math.abs(to.lng - -117.16) < 0.001
        if (isV1 && isZoneA) return { distanceMeters: 1_200, travelSeconds: 180 }
        if (isV1 && !isZoneA) return { distanceMeters: 5_200, travelSeconds: 660 }
        if (!isV1 && isZoneA) return { distanceMeters: 800, travelSeconds: 120 }
        return { distanceMeters: 1_200, travelSeconds: 180 }
      },
    })

    expect(plan.recommendations).toHaveLength(2)
    const r1 = plan.recommendations.find((r) => r.vehicleId === 'v1')
    const r2 = plan.recommendations.find((r) => r.vehicleId === 'v2')
    expect(r1?.targetZoneId).toBe('zone-a')
    expect(r2?.targetZoneId).toBe('zone-b')
  })

  it('enforces deadhead distance, drive-time, and net-gain cutoffs', () => {
    const zones = [makeZone('hillcrest', 'Hillcrest', HILLCREST, { liveRequests: 5, recentRequests: 0 })]
    const farCar = makeVehicle('far', { location: FAR_EAST })
    const nearCar = makeVehicle('near', { location: BALBOA_MID })

    const plan = optimizeFleetPositioning({
      vehicles: [farCar, nearCar],
      zones,
      nowMs: T0,
      config: { maxDeadheadMeters: 4_000, maxDeadheadSeconds: 480 },
    })

    expect(plan.recommendations.map((r) => r.vehicleId)).toEqual(['near'])

    // High minNetGainScore suppresses marginal moves when deadhead outweighs improvement.
    const strict = optimizeFleetPositioning({
      vehicles: [nearCar],
      zones: [makeZone('hillcrest', 'Hillcrest', HILLCREST, { liveRequests: 1, recentRequests: 0, distinctRiderCount: 5 })],
      nowMs: T0,
      config: { minNetGainScore: 5_000 },
    })
    expect(strict.recommendations).toEqual([])
  })

  it('counts upcoming trip dropoffs within the horizon as incoming supply and ignores distant ETAs', () => {
    const zone = makeZone('hillcrest', 'Hillcrest', HILLCREST, {
      liveRequests: 1,
      recentRequests: 0,
      distinctRiderCount: 5,
    })

    // Two cars dropping off in Hillcrest within 3 minutes fill the 1-request gap (weight > 1.0).
    const incomingPlan = optimizeFleetPositioning({
      vehicles: [
        makeVehicle('idle-1', { location: BALBOA_MID }),
        makeVehicle('trip-1', {
          status: 'on_trip',
          location: LITTLE_ITALY,
          dropoff: HILLCREST,
          dropoffEtaSeconds: 180,
        }),
        makeVehicle('trip-2', {
          status: 'en_route_to_pickup',
          location: NORTH_PARK,
          dropoff: HILLCREST,
          dropoffEtaSeconds: 240,
        }),
      ],
      zones: [zone],
      nowMs: T0,
    })

    expect(incomingPlan.recommendations).toEqual([])
    expect(incomingPlan.zones[0]?.incomingDropoffCount).toBe(2)
    expect(incomingPlan.summary.onTrip).toBe(1)
    expect(incomingPlan.summary.enRouteToPickup).toBe(1)

    // When the only dropoff is 30 minutes away (past the 15-minute horizon), the idle car IS recommended.
    const latePlan = optimizeFleetPositioning({
      vehicles: [
        makeVehicle('idle-1', { location: BALBOA_MID }),
        makeVehicle('trip-late', {
          status: 'on_trip',
          location: LITTLE_ITALY,
          dropoff: HILLCREST,
          dropoffEtaSeconds: 1_800,
        }),
      ],
      zones: [zone],
      nowMs: T0,
    })
    expect(latePlan.zones[0]?.incomingDropoffCount).toBe(0)
    expect(latePlan.recommendations.map((r) => r.targetZoneId)).toEqual(['hillcrest'])
  })

  it('counts vehicles that accepted Navigate toward a zone as incoming anti-herding supply and clears with zero penalty', () => {
    const zones = [
      makeZone('hillcrest', 'Hillcrest', HILLCREST, { liveRequests: 1, recentRequests: 0, distinctRiderCount: 5 }),
      makeZone('north-park', 'North Park', NORTH_PARK, { liveRequests: 1, recentRequests: 0, distinctRiderCount: 5 }),
    ]
    const v1 = acceptRecommendation(makeVehicle('h1', { location: BALBOA_MID }), 'hillcrest', 240)
    const v2 = makeVehicle('h2', { location: BALBOA_MID })

    const plan = optimizeFleetPositioning({ vehicles: [v1, v2], zones, nowMs: T0 })

    expect(plan.summary.repositioning).toBe(1)
    expect(plan.zones.find((z) => z.zoneId === 'hillcrest')?.incomingRepositioningCount).toBe(1)
    expect(plan.recommendations).toHaveLength(1)
    expect(plan.recommendations[0]?.vehicleId).toBe('h2')
    expect(plan.recommendations[0]?.targetZoneId).toBe('north-park')

    // Changing course clears repositioning back to idle with zero penalty.
    const reverted = clearRepositioning(v1)
    expect(reverted.status).toBe('idle')
    expect(reverted.repositioningZoneId).toBeNull()
    const afterRevert = optimizeFleetPositioning({ vehicles: [reverted, v2], zones, nowMs: T0 })
    expect(afterRevert.recommendations).toHaveLength(2)
  })

  it('balances human drivers and self-driving vehicles together while honoring service-area predicates and multi-operator holds', () => {
    const zones = [
      makeZone('hillcrest', 'Hillcrest', HILLCREST, { liveRequests: 2, recentRequests: 0 }),
      makeZone('north-park', 'North Park', NORTH_PARK, { liveRequests: 2, recentRequests: 0 }),
    ]
    const vehicles = [
      makeVehicle('human-1', { vehicleKind: 'human', fleetId: null, location: BALBOA_MID }),
      makeVehicle('av-1', { vehicleKind: 'autonomous', fleetId: 'northline', location: BALBOA_MID }),
      makeVehicle('av-held', { vehicleKind: 'autonomous', fleetId: 'northline', location: BALBOA_MID, heldElsewhere: true }),
      makeVehicle('human-stale', { vehicleKind: 'human', location: BALBOA_MID, observedAtMs: T0 - 300_000 }),
    ]

    const plan = optimizeFleetPositioning({
      vehicles,
      zones,
      nowMs: T0,
      // Self-driving vehicle is only permitted inside North Park's service polygon.
      canServeZone(vehicle, zone) {
        if (vehicle.vehicleKind === 'autonomous') return zone.zoneId === 'north-park'
        return true
      },
    })

    expect(plan.summary.totalOnline).toBe(2)
    expect(plan.summary.humanOnline).toBe(1)
    expect(plan.summary.autonomousOnline).toBe(1)
    expect(plan.summary.excludedStaleOrElsewhere).toBe(2)
    expect(plan.recommendations.find((r) => r.vehicleId === 'av-1')?.targetZoneId).toBe('north-park')
    expect(plan.recommendations.find((r) => r.vehicleId === 'human-1')?.targetZoneId).toBe('hillcrest')
    expect(plan.recommendations.find((r) => r.vehicleId === 'av-held')).toBeUndefined()
  })

  it('respects dismiss without penalty and suppresses zones below the distinct-rider privacy minimum', () => {
    const zones = [
      makeZone('hillcrest', 'Hillcrest', HILLCREST, { liveRequests: 3, recentRequests: 0, distinctRiderCount: 6 }),
      makeZone('north-park', 'North Park', NORTH_PARK, { liveRequests: 3, recentRequests: 0, distinctRiderCount: 6 }),
      makeZone('quiet-pin', 'Quiet Pin', LITTLE_ITALY, { liveRequests: 4, recentRequests: 0, distinctRiderCount: 2 }),
    ]
    const dismissedDriver = dismissRecommendation(makeVehicle('h1', { location: BALBOA_MID }), 'hillcrest')
    const secondDriver = makeVehicle('h2', { location: BALBOA_MID })

    const plan = optimizeFleetPositioning({ vehicles: [dismissedDriver, secondDriver], zones, nowMs: T0 })

    expect(plan.zones.find((z) => z.zoneId === 'quiet-pin')?.suppressed).toBe(true)
    expect(plan.recommendations.find((r) => r.targetZoneId === 'quiet-pin')).toBeUndefined()
    expect(plan.recommendations.find((r) => r.vehicleId === 'h1')?.targetZoneId).toBe('north-park')
    expect(plan.recommendations.find((r) => r.vehicleId === 'h2')?.targetZoneId).toBe('hillcrest')
  })

  it('rebalances only surplus idle cars from an oversupplied zone without starving it', () => {
    const zones = [
      makeZone('hillcrest', 'Hillcrest', HILLCREST, { liveRequests: 1, recentRequests: 0, distinctRiderCount: 5 }),
      makeZone('north-park', 'North Park', NORTH_PARK, { liveRequests: 3, recentRequests: 0, distinctRiderCount: 6 }),
    ]
    const vehicles = [
      makeVehicle('h1', { location: HILLCREST }),
      makeVehicle('h2', { location: HILLCREST }),
      makeVehicle('h3', { location: HILLCREST }),
    ]

    const plan = optimizeFleetPositioning({ vehicles, zones, nowMs: T0 })

    // One car stays in Hillcrest to cover its 1 request; two surplus cars move to North Park.
    expect(plan.recommendations).toHaveLength(2)
    expect(plan.recommendations.every((r) => r.targetZoneId === 'north-park')).toBe(true)
    const hillcrest = plan.zones.find((z) => z.zoneId === 'hillcrest')
    const northPark = plan.zones.find((z) => z.zoneId === 'north-park')
    expect(hillcrest?.recommendedOutboundCount).toBe(2)
    expect(hillcrest?.projectedSupplyMilli).toBe(1000)
    expect(northPark?.recommendedInboundCount).toBe(2)
    expect(northPark?.projectedSupplyMilli).toBe(2000)
  })

  it('is strictly deterministic regardless of input array ordering', () => {
    const zones = [
      makeZone('hillcrest', 'Hillcrest', HILLCREST, { liveRequests: 3, recentRequests: 1 }),
      makeZone('north-park', 'North Park', NORTH_PARK, { liveRequests: 3, recentRequests: 1 }),
      makeZone('little-italy', 'Little Italy', LITTLE_ITALY, { liveRequests: 2, recentRequests: 2 }),
    ]
    const vehicles = [
      makeVehicle('h1', { location: BALBOA_MID }),
      makeVehicle('h2', { location: { lat: 32.735, lng: -117.15 } }),
      makeVehicle('av1', { vehicleKind: 'autonomous', fleetId: 'northline', location: BALBOA_MID }),
      makeVehicle('h3', { location: { lat: 32.742, lng: -117.155 } }),
    ]

    const first = optimizeFleetPositioning({ vehicles, zones, nowMs: T0 })
    const second = optimizeFleetPositioning({
      vehicles: [...vehicles].reverse(),
      zones: [...zones].reverse(),
      nowMs: T0,
    })

    expect(second).toEqual(first)
  })

  it('wires into MatchingSession with live demand cells, active trip dropoffs, multi-operator locks, and zero-penalty dismissals', () => {
    const cars = memoryCarLock()
    cars.tryHold('fleet-a:veh-av-locked', { operatorId: 'other-op', rideId: 'ext-1' })

    const box = world({
      cars,
      drivers: [
        humanDriver('human-idle', { location: { ...BALBOA_MID, observedAtMs: T0 } }),
        humanDriver('human-trip', { location: { ...LITTLE_ITALY, observedAtMs: T0 } }),
        autonomousDriver('av-idle', { location: { ...BALBOA_MID, observedAtMs: T0 } }),
        autonomousDriver('av-locked', { location: { ...BALBOA_MID, observedAtMs: T0 } }),
      ],
    })

    // Book human-trip onto a ride dropping off in Hillcrest in 4 minutes.
    const opened = box.session.openRequest({
      operatorId: 'city',
      rider,
      request: directRequest({ pickup: LITTLE_ITALY, dropoff: HILLCREST }),
    })
    box.session.pick(opened.ride.rideId, 'human-trip')
    box.session.markArrived(opened.ride.rideId, { atChosenPoint: true })
    box.session.startTrip(opened.ride.rideId)
    box.session.noteRemaining(opened.ride.rideId, 240)

    const cells = [
      liveDemandCell({ areaId: 'hillcrest', liveOpenRequests: 3, savedRides: 2, distinctRiderCount: 6, availableDrivers: 0 }),
      liveDemandCell({ areaId: 'north-park', liveOpenRequests: 2, savedRides: 0, distinctRiderCount: 6, availableDrivers: 0 }),
    ]
    const zones = demandZonesFromAreaCells(cells, [
      { zoneId: 'hillcrest', label: 'Hillcrest', center: HILLCREST, radiusMeters: 900, recentRequests: 0 },
      { zoneId: 'north-park', label: 'North Park', center: NORTH_PARK, radiusMeters: 900, recentRequests: 2 },
    ])

    // Dismissing Hillcrest for human-idle has zero penalty and routes human-idle elsewhere.
    box.session.dismissPositioningZone('human-idle', 'hillcrest')
    expect(box.store.getDriver('human-idle')?.cancelsInARow).toBe(0)

    const plan = box.session.fleetPositioning({ operatorId: 'city', zones })
    expect(plan.summary.totalOnline).toBe(3)
    expect(plan.summary.excludedStaleOrElsewhere).toBe(1)
    expect(plan.zones.find((z) => z.zoneId === 'hillcrest')?.incomingDropoffCount).toBe(1)
    expect(plan.recommendations.find((r) => r.driverId === 'human-idle')?.targetZoneId).toBe('north-park')
    expect(plan.recommendations.find((r) => r.driverId === 'av-idle')?.targetZoneId).toBe('hillcrest')

    // Marking human-idle as optionally heading toward North Park counts as incoming supply.
    box.session.markDriverRepositioning('human-idle', 'north-park', 240)
    const nextPlan = box.session.fleetPositioning({ operatorId: 'city', zones })
    expect(nextPlan.summary.repositioning).toBe(1)
    expect(nextPlan.zones.find((z) => z.zoneId === 'north-park')?.incomingRepositioningCount).toBe(1)

    // Booking human-idle clears repositioning intent automatically.
    const secondRide = box.session.openRequest({
      operatorId: 'city',
      rider: { ...rider, riderId: 'rider-2' },
      request: directRequest({ pickup: BALBOA_MID, dropoff: NORTH_PARK }),
    })
    box.session.pick(secondRide.ride.rideId, 'human-idle')
    const afterBook = box.session.fleetPositioning({ operatorId: 'city', zones })
    expect(afterBook.summary.repositioning).toBe(0)
    expect(afterBook.summary.enRouteToPickup).toBe(1)
  })
})
