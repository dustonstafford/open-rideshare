/**
 * Full fleet tracking and global anti-herding positioning optimizer.
 * Pure TypeScript with zero external dependencies so matching, the fleet gateway,
 * the driver web app, and the operator dashboard share one implementation.
 *
 * All recommendations are strictly advisory and optional.
 */

export interface Coordinate {
  lat: number
  lng: number
}

export type TrackedVehicleKind = 'human' | 'autonomous'

export type TrackedVehicleStatus = 'idle' | 'en_route_to_pickup' | 'on_trip' | 'repositioning'

export interface TrackedVehicle {
  vehicleId: string
  driverId: string
  operatorId: string
  vehicleKind: TrackedVehicleKind
  /** Set for self-driving fleet vehicles; null for independent human drivers. */
  fleetId: string | null
  label?: string
  status: TrackedVehicleStatus
  location: Coordinate
  /** When this location fix was observed, in milliseconds. */
  observedAtMs: number
  /** Dropoff destination for vehicles currently on a trip or heading to pickup. */
  dropoff?: Coordinate | null
  /** Estimated seconds until the vehicle finishes its trip and becomes idle at dropoff. */
  dropoffEtaSeconds?: number | null
  /** Target zone when this vehicle is already repositioning (optional navigate tap or AV move). */
  repositioningZoneId?: string | null
  /** Estimated seconds until a repositioning vehicle reaches its target zone. */
  repositioningEtaSeconds?: number | null
  /** Zones this driver has dismissed. Dismissing is optional and carries no penalty. */
  dismissedZoneIds?: readonly string[]
  /** True when booked on another operator so this operator excludes it from supply and moves. */
  heldElsewhere?: boolean
}

export interface DemandZoneInput {
  zoneId: string
  label: string
  center: Coordinate
  /** Zone radius in meters for matching coordinates to this zone. */
  radiusMeters?: number
  /** Live open booking requests in this zone. */
  liveRequests: number
  /** Recent rider requests in the trailing demand window indicating ongoing demand. */
  recentRequests: number
  /** Upcoming saved scheduled rides in this zone (contributes a lighter demand signal). */
  savedRides?: number
  /** Distinct riders contributing to this zone. Zones below minDistinctRiders are suppressed. */
  distinctRiderCount: number
}

export interface TravelEstimate {
  distanceMeters: number
  travelSeconds: number
}

export interface PositioningConfig {
  /** Default radius in meters used when a zone does not specify its own radius. */
  defaultZoneRadiusMeters: number
  /** Weight of recent requests relative to live requests, in thousandths (500 = 0.5x). */
  recentDemandWeightMilli: number
  /** Weight of upcoming saved rides relative to live requests, in thousandths (250 = 0.25x). */
  savedRideWeightMilli: number
  /** Privacy threshold matching demand hotspots: zones with fewer distinct riders are suppressed. */
  minDistinctRiders: number
  /** Maximum road distance in meters for a move recommendation. */
  maxDeadheadMeters: number
  /** Maximum drive time in seconds for a move recommendation. */
  maxDeadheadSeconds: number
  /** Urban detour multiplier in thousandths when estimating road distance from straight-line (1250 = 1.25x). */
  urbanDetourFactorMilli: number
  /** Assumed urban driving speed in meters per second when no router is supplied. */
  defaultSpeedMetersPerSecond: number
  /** Maximum ETA in seconds for an active trip's dropoff to count as incoming zone supply. */
  incomingDropoffHorizonSeconds: number
  /** Maximum ETA in seconds for an already-repositioning vehicle to count at full anti-herding weight. */
  repositioningHorizonSeconds: number
  /** Score penalty per second of deadhead drive time. */
  deadheadPenaltyPerSecond: number
  /** Score penalty in thousandths of a point per meter of deadhead distance (100 = 0.1 pt/m). */
  deadheadPenaltyMilliPerMeter: number
  /** Minimum net score improvement required before recommending a move. */
  minNetGainScore: number
  /** Maximum age of a location fix in seconds before a vehicle is excluded. Null disables staleness check. */
  maxLocationAgeSeconds: number | null
}

export const DEFAULT_POSITIONING_CONFIG: PositioningConfig = {
  defaultZoneRadiusMeters: 1_600,
  recentDemandWeightMilli: 500,
  savedRideWeightMilli: 250,
  minDistinctRiders: 5,
  maxDeadheadMeters: 6_437,
  maxDeadheadSeconds: 720,
  urbanDetourFactorMilli: 1_250,
  defaultSpeedMetersPerSecond: 8.5,
  incomingDropoffHorizonSeconds: 900,
  repositioningHorizonSeconds: 900,
  deadheadPenaltyPerSecond: 3,
  deadheadPenaltyMilliPerMeter: 100,
  minNetGainScore: 400,
  maxLocationAgeSeconds: 120,
}

export interface OptimizePositioningInput {
  vehicles: readonly TrackedVehicle[]
  zones: readonly DemandZoneInput[]
  nowMs: number
  config?: Partial<PositioningConfig>
  /** Optional operator router adapter. Falls back to urban-adjusted haversine travel when omitted. */
  estimateTravel?: (from: Coordinate, to: Coordinate) => TravelEstimate | null
  /** Optional eligibility predicate (for example checking a self-driving car's service-area polygon). */
  canServeZone?: (vehicle: TrackedVehicle, zone: DemandZoneInput) => boolean
}

export interface PositioningRecommendation {
  vehicleId: string
  driverId: string
  operatorId: string
  vehicleKind: TrackedVehicleKind
  fleetId: string | null
  fromZoneId: string | null
  targetZoneId: string
  targetZoneLabel: string
  targetLocation: Coordinate
  distanceMeters: number
  milliMiles: number
  travelSeconds: number
  advisoryMessage: string
  zoneGapBeforeMilli: number
  netGainScore: number
  likelihoodLiftPercent: number
  /** Strictly optional and advisory — never mandatory, zero penalty if ignored or dismissed. */
  advisory: true
  generatedAtMs: number
}

export type ZoneBalance = 'undersupplied' | 'balanced' | 'oversupplied' | 'suppressed'

export interface ZoneCoverage {
  zoneId: string
  label: string
  center: Coordinate
  radiusMeters: number
  liveRequests: number
  recentRequests: number
  savedRides: number
  distinctRiderCount: number
  suppressed: boolean
  demandScoreMilli: number
  idleHumanCount: number
  idleAutonomousCount: number
  incomingDropoffCount: number
  incomingRepositioningCount: number
  recommendedInboundCount: number
  recommendedOutboundCount: number
  effectiveSupplyMilli: number
  projectedSupplyMilli: number
  supplyDemandGapMilli: number
  projectedGapMilli: number
  balance: ZoneBalance
}

export interface FleetTrackingSummary {
  totalOnline: number
  humanOnline: number
  autonomousOnline: number
  idle: number
  enRouteToPickup: number
  onTrip: number
  repositioning: number
  excludedStaleOrElsewhere: number
  recommendationsCount: number
  humanRecommendationsCount: number
  autonomousRecommendationsCount: number
}

export interface TrackedVehicleSnapshot {
  vehicleId: string
  driverId: string
  operatorId: string
  vehicleKind: TrackedVehicleKind
  fleetId: string | null
  label: string
  status: TrackedVehicleStatus
  location: Coordinate
  currentZoneId: string | null
  currentZoneLabel: string | null
  dropoffZoneId: string | null
  dropoffZoneLabel: string | null
  dropoffEtaSeconds: number | null
  repositioningZoneId: string | null
  repositioningZoneLabel: string | null
  recommendedZoneId: string | null
  recommendedZoneLabel: string | null
  recommendedTravelSeconds: number | null
}

export interface FleetPositioningPlan {
  generatedAtMs: number
  summary: FleetTrackingSummary
  zones: ZoneCoverage[]
  vehicles: TrackedVehicleSnapshot[]
  recommendations: PositioningRecommendation[]
}

const EARTH_RADIUS_M = 6_371_000
const METERS_PER_MILE_MILLI = 1_609_344

/** Great-circle distance rounded to the nearest meter. */
export function haversineMeters(a: Coordinate, b: Coordinate): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  const meters = 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
  return Math.round(meters)
}

/** Integer thousandths of a mile (1000 = 1.000 mile). */
export function metersToMilliMiles(meters: number): number {
  if (meters <= 0) return 0
  return Math.round((meters * 1_000_000) / METERS_PER_MILE_MILLI)
}

/** Default urban-adjusted straight-line travel estimate when no external router is provided. */
export function defaultTravelEstimate(
  from: Coordinate,
  to: Coordinate,
  config: Pick<PositioningConfig, 'urbanDetourFactorMilli' | 'defaultSpeedMetersPerSecond'> = DEFAULT_POSITIONING_CONFIG,
): TravelEstimate {
  const straight = haversineMeters(from, to)
  const distanceMeters = Math.round((straight * config.urbanDetourFactorMilli) / 1000)
  const speed = config.defaultSpeedMetersPerSecond > 0 ? config.defaultSpeedMetersPerSecond : 8.5
  const travelSeconds = distanceMeters === 0 ? 0 : Math.max(60, Math.round(distanceMeters / speed))
  return { distanceMeters, travelSeconds }
}

/** Marks a vehicle as optionally heading toward a recommended zone for anti-herding. */
export function acceptRecommendation(
  vehicle: TrackedVehicle,
  zoneId: string,
  etaSeconds: number | null = null,
): TrackedVehicle {
  return {
    ...vehicle,
    status: 'repositioning',
    repositioningZoneId: zoneId,
    repositioningEtaSeconds: etaSeconds,
  }
}

/** Records a driver's optional dismissal of a zone recommendation without any penalty. */
export function dismissRecommendation(vehicle: TrackedVehicle, zoneId: string): TrackedVehicle {
  const existing = vehicle.dismissedZoneIds ?? []
  const dismissedZoneIds = existing.includes(zoneId) ? [...existing] : [...existing, zoneId]
  return {
    ...vehicle,
    dismissedZoneIds,
  }
}

/** Clears optional repositioning if a driver changes course or cancels navigation, with zero penalty. */
export function clearRepositioning(vehicle: TrackedVehicle): TrackedVehicle {
  return {
    ...vehicle,
    status: vehicle.status === 'repositioning' ? 'idle' : vehicle.status,
    repositioningZoneId: null,
    repositioningEtaSeconds: null,
  }
}

interface NormalizedZone {
  input: DemandZoneInput
  radiusMeters: number
  suppressed: boolean
  demandScoreMilli: number
  idleHumanCount: number
  idleAutonomousCount: number
  incomingDropoffCount: number
  incomingDropoffWeightMilli: number
  incomingRepositioningCount: number
  incomingRepositioningWeightMilli: number
}

interface ZoneSlot {
  zoneIndex: number
  zoneId: string
  slotOrder: number
  /** Marginal score of filling this slot (strictly decreasing in slotOrder for each zone). */
  utility: number
  /** Supply in this zone after this slot is filled, in milli-vehicles. */
  supplyAfterMilli: number
}

interface FlowEdge {
  to: number
  rev: number
  cap: number
  cost: number
}

function resolveConfig(partial?: Partial<PositioningConfig>): PositioningConfig {
  return {
    ...DEFAULT_POSITIONING_CONFIG,
    ...(partial ?? {}),
  }
}

function findContainingZoneIndex(point: Coordinate, zones: readonly NormalizedZone[]): number | null {
  let bestIndex: number | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (let i = 0; i < zones.length; i += 1) {
    const zone = zones[i]
    if (!zone) continue
    const distance = haversineMeters(point, zone.input.center)
    if (distance <= zone.radiusMeters && distance < bestDistance) {
      bestDistance = distance
      bestIndex = i
    }
  }
  return bestIndex
}

function dropoffWeightMilli(etaSeconds: number, horizonSeconds: number): number {
  if (horizonSeconds <= 0 || etaSeconds < 0 || etaSeconds > horizonSeconds) return 0
  return 250 + Math.round((750 * (horizonSeconds - etaSeconds)) / horizonSeconds)
}

function repositioningWeightMilli(etaSeconds: number | null | undefined, horizonSeconds: number): number {
  if (etaSeconds === null || etaSeconds === undefined) return 1000
  if (etaSeconds < 0) return 1000
  if (horizonSeconds <= 0 || etaSeconds <= horizonSeconds) return 1000
  const extended = horizonSeconds * 2
  if (etaSeconds >= extended) return 0
  return Math.round((1000 * (extended - etaSeconds)) / horizonSeconds)
}

function slotUtility(demandScoreMilli: number, fixedSupplyMilli: number, slotOrder: number): { utility: number; supplyAfterMilli: number } {
  const before = fixedSupplyMilli + (slotOrder - 1) * 1000
  const after = fixedSupplyMilli + slotOrder * 1000
  const coveredMilli = Math.max(0, Math.min(demandScoreMilli, after) - Math.min(demandScoreMilli, before))
  if (coveredMilli <= 0) return { utility: 0, supplyAfterMilli: after }
  // Concave saturation term stays bounded in (0, 2000) and strictly decreases as supply rises.
  const pressure = Math.round((2000 * demandScoreMilli) / (demandScoreMilli + after))
  return { utility: coveredMilli * 2 + pressure, supplyAfterMilli: after }
}

function deadheadPenalty(travel: TravelEstimate, config: PositioningConfig): number {
  const timePenalty = Math.round(travel.travelSeconds * config.deadheadPenaltyPerSecond)
  const distancePenalty = Math.round((travel.distanceMeters * config.deadheadPenaltyMilliPerMeter) / 1000)
  return timePenalty + distancePenalty
}

function classifyBalance(suppressed: boolean, demandScoreMilli: number, supplyMilli: number): ZoneBalance {
  if (suppressed) return 'suppressed'
  const gap = demandScoreMilli - supplyMilli
  if (gap >= 500) return 'undersupplied'
  if (gap <= -1000) return 'oversupplied'
  return 'balanced'
}

/**
 * Global maximum-weight bipartite matching via Successive Shortest Augmenting Path
 * (min-cost flow stopping as soon as marginal augmentation no longer increases weight).
 * Provably finds the globally optimal assignment across all matching sizes.
 */
function solveMaxWeightMatching(
  leftCount: number,
  rightCount: number,
  edges: readonly { left: number; right: number; weight: number }[],
): Int32Array {
  const matchLeft = new Int32Array(leftCount).fill(-1)
  if (leftCount === 0 || rightCount === 0 || edges.length === 0) return matchLeft

  const src = 0
  const leftOffset = 1
  const rightOffset = 1 + leftCount
  const snk = rightOffset + rightCount
  const nodeCount = snk + 1

  const graph: FlowEdge[][] = Array.from({ length: nodeCount }, () => [])
  const addEdge = (from: number, to: number, cap: number, cost: number): void => {
    const fwd: FlowEdge = { to, rev: graph[to]!.length, cap, cost }
    const rev: FlowEdge = { to: from, rev: graph[from]!.length, cap: 0, cost: -cost }
    graph[from]!.push(fwd)
    graph[to]!.push(rev)
  }

  for (let i = 0; i < leftCount; i += 1) addEdge(src, leftOffset + i, 1, 0)
  for (let j = 0; j < rightCount; j += 1) addEdge(rightOffset + j, snk, 1, 0)
  for (const edge of edges) {
    if (edge.weight > 0) {
      addEdge(leftOffset + edge.left, rightOffset + edge.right, 1, -edge.weight)
    }
  }

  const dist = new Float64Array(nodeCount)
  const prevNode = new Int32Array(nodeCount)
  const prevEdge = new Int32Array(nodeCount)
  const inQueue = new Uint8Array(nodeCount)
  const queue: number[] = []

  while (true) {
    dist.fill(Number.POSITIVE_INFINITY)
    prevNode.fill(-1)
    prevEdge.fill(-1)
    inQueue.fill(0)
    queue.length = 0

    dist[src] = 0
    queue.push(src)
    inQueue[src] = 1

    for (let head = 0; head < queue.length; head += 1) {
      const u = queue[head]!
      inQueue[u] = 0
      const adj = graph[u]!
      const du = dist[u]!
      for (let ei = 0; ei < adj.length; ei += 1) {
        const e = adj[ei]!
        if (e.cap <= 0) continue
        const nd = du + e.cost
        if (nd < dist[e.to]!) {
          dist[e.to] = nd
          prevNode[e.to] = u
          prevEdge[e.to] = ei
          if (inQueue[e.to] === 0) {
            inQueue[e.to] = 1
            queue.push(e.to)
          }
        }
      }
    }

    // Stop as soon as no augmenting path strictly increases total matching weight.
    if (!Number.isFinite(dist[snk]!) || dist[snk]! >= 0) break

    let cur = snk
    while (cur !== src) {
      const p = prevNode[cur]!
      const ei = prevEdge[cur]!
      const fwd = graph[p]![ei]!
      fwd.cap -= 1
      graph[cur]![fwd.rev]!.cap += 1
      cur = p
    }
  }

  for (let i = 0; i < leftCount; i += 1) {
    const adj = graph[leftOffset + i]!
    for (const edge of adj) {
      if (edge.to >= rightOffset && edge.to < snk && edge.cap === 0) {
        matchLeft[i] = edge.to - rightOffset
        break
      }
    }
  }

  return matchLeft
}

/**
 * Evaluates all online human and self-driving vehicles against live + recent demand zones,
 * accounts for upcoming trip dropoffs and already-repositioning cars, and runs a global
 * anti-herding assignment to produce advisory positioning recommendations for idle vehicles.
 */
export function optimizeFleetPositioning(input: OptimizePositioningInput): FleetPositioningPlan {
  const config = resolveConfig(input.config)
  const travelFn =
    input.estimateTravel ?? ((from: Coordinate, to: Coordinate) => defaultTravelEstimate(from, to, config))

  const sortedZones = [...input.zones].sort((a, b) => a.zoneId.localeCompare(b.zoneId))
  const zones: NormalizedZone[] = sortedZones.map((zone) => {
    const live = Math.max(0, Math.round(zone.liveRequests))
    const recent = Math.max(0, Math.round(zone.recentRequests))
    const saved = Math.max(0, Math.round(zone.savedRides ?? 0))
    const distinct = Math.max(0, Math.round(zone.distinctRiderCount))
    const suppressed = distinct < config.minDistinctRiders
    const demandScoreMilli = suppressed
      ? 0
      : live * 1000 + recent * config.recentDemandWeightMilli + saved * config.savedRideWeightMilli
    return {
      input: {
        ...zone,
        liveRequests: live,
        recentRequests: recent,
        savedRides: saved,
        distinctRiderCount: distinct,
      },
      radiusMeters: zone.radiusMeters ?? config.defaultZoneRadiusMeters,
      suppressed,
      demandScoreMilli,
      idleHumanCount: 0,
      idleAutonomousCount: 0,
      incomingDropoffCount: 0,
      incomingDropoffWeightMilli: 0,
      incomingRepositioningCount: 0,
      incomingRepositioningWeightMilli: 0,
    }
  })

  const zoneIndexById = new Map<string, number>()
  for (let i = 0; i < zones.length; i += 1) {
    zoneIndexById.set(zones[i]!.input.zoneId, i)
  }

  const sortedVehicles = [...input.vehicles].sort((a, b) => a.vehicleId.localeCompare(b.vehicleId))
  const activeVehicles: {
    vehicle: TrackedVehicle
    currentZoneIndex: number | null
    dropoffZoneIndex: number | null
    repositioningZoneIndex: number | null
  }[] = []
  let excludedStaleOrElsewhere = 0

  for (const vehicle of sortedVehicles) {
    if (vehicle.heldElsewhere) {
      excludedStaleOrElsewhere += 1
      continue
    }
    if (
      config.maxLocationAgeSeconds !== null &&
      input.nowMs - vehicle.observedAtMs > config.maxLocationAgeSeconds * 1000
    ) {
      excludedStaleOrElsewhere += 1
      continue
    }

    const currentZoneIndex = findContainingZoneIndex(vehicle.location, zones)
    let dropoffZoneIndex: number | null = null
    let repositioningZoneIndex: number | null = null

    if (vehicle.status === 'idle') {
      if (currentZoneIndex !== null) {
        const z = zones[currentZoneIndex]!
        if (vehicle.vehicleKind === 'human') z.idleHumanCount += 1
        else z.idleAutonomousCount += 1
      }
    } else if (vehicle.status === 'repositioning') {
      const targetIndex =
        vehicle.repositioningZoneId != null ? (zoneIndexById.get(vehicle.repositioningZoneId) ?? null) : null
      repositioningZoneIndex = targetIndex
      if (targetIndex !== null) {
        const weight = repositioningWeightMilli(vehicle.repositioningEtaSeconds, config.repositioningHorizonSeconds)
        if (weight > 0) {
          const z = zones[targetIndex]!
          z.incomingRepositioningCount += 1
          z.incomingRepositioningWeightMilli += weight
        }
      }
    } else if (vehicle.status === 'on_trip' || vehicle.status === 'en_route_to_pickup') {
      if (vehicle.dropoff && vehicle.dropoffEtaSeconds !== null && vehicle.dropoffEtaSeconds !== undefined) {
        const targetIndex = findContainingZoneIndex(vehicle.dropoff, zones)
        dropoffZoneIndex = targetIndex
        if (targetIndex !== null) {
          const weight = dropoffWeightMilli(vehicle.dropoffEtaSeconds, config.incomingDropoffHorizonSeconds)
          if (weight > 0) {
            const z = zones[targetIndex]!
            z.incomingDropoffCount += 1
            z.incomingDropoffWeightMilli += weight
          }
        }
      }
    }

    activeVehicles.push({ vehicle, currentZoneIndex, dropoffZoneIndex, repositioningZoneIndex })
  }

  const idleEntries = activeVehicles.filter((entry) => entry.vehicle.status === 'idle')

  // Build concave diminishing-returns demand slots per unsuppressed zone.
  const slots: ZoneSlot[] = []
  for (let zi = 0; zi < zones.length; zi += 1) {
    const z = zones[zi]!
    if (z.suppressed || z.demandScoreMilli <= 0 || idleEntries.length === 0) continue
    const fixedIncoming = z.incomingDropoffWeightMilli + z.incomingRepositioningWeightMilli
    const unmetBeforeIdle = Math.max(0, z.demandScoreMilli - fixedIncoming)
    if (unmetBeforeIdle <= 0) continue
    const maxSlots = Math.min(idleEntries.length, Math.ceil(unmetBeforeIdle / 1000))
    for (let k = 1; k <= maxSlots; k += 1) {
      const { utility, supplyAfterMilli } = slotUtility(z.demandScoreMilli, fixedIncoming, k)
      if (utility <= 0) break
      slots.push({
        zoneIndex: zi,
        zoneId: z.input.zoneId,
        slotOrder: k,
        utility,
        supplyAfterMilli,
      })
    }
  }

  // Precompute feasible move travel estimates per (idleVehicle, zone).
  const travelCache = new Map<string, TravelEstimate>()
  const edges: { left: number; right: number; weight: number }[] = []

  for (let vi = 0; vi < idleEntries.length; vi += 1) {
    const entry = idleEntries[vi]!
    const vehicle = entry.vehicle
    const dismissed = new Set(vehicle.dismissedZoneIds ?? [])

    for (let si = 0; si < slots.length; si += 1) {
      const slot = slots[si]!
      const targetZone = zones[slot.zoneIndex]!

      // Staying in the current zone incurs zero deadhead and zero move friction.
      if (entry.currentZoneIndex === slot.zoneIndex) {
        edges.push({ left: vi, right: si, weight: slot.utility })
        continue
      }

      if (dismissed.has(slot.zoneId)) continue
      if (input.canServeZone && !input.canServeZone(vehicle, targetZone.input)) continue

      const cacheKey = `${vi}:${slot.zoneIndex}`
      let travel = travelCache.get(cacheKey)
      if (!travel) {
        const estimated = travelFn(vehicle.location, targetZone.input.center)
        if (!estimated) continue
        travel = estimated
        travelCache.set(cacheKey, travel)
      }

      if (travel.distanceMeters > config.maxDeadheadMeters || travel.travelSeconds > config.maxDeadheadSeconds) {
        continue
      }

      const penalty = deadheadPenalty(travel, config)
      const weight = slot.utility - penalty - config.minNetGainScore
      if (weight > 0) {
        edges.push({ left: vi, right: si, weight })
      }
    }
  }

  const assignment = solveMaxWeightMatching(idleEntries.length, slots.length, edges)

  const inboundCounts = new Int32Array(zones.length)
  const outboundCounts = new Int32Array(zones.length)
  const recommendationByVehicleId = new Map<string, PositioningRecommendation>()
  const recommendations: PositioningRecommendation[] = []

  for (let vi = 0; vi < idleEntries.length; vi += 1) {
    const slotIndex = assignment[vi]!
    if (slotIndex < 0) continue
    const entry = idleEntries[vi]!
    const slot = slots[slotIndex]!
    if (entry.currentZoneIndex === slot.zoneIndex) continue

    const targetZone = zones[slot.zoneIndex]!
    const travel = travelCache.get(`${vi}:${slot.zoneIndex}`)
    if (!travel) continue

    const fromZone = entry.currentZoneIndex !== null ? zones[entry.currentZoneIndex]! : null
    const fromSupplyMilli = fromZone
      ? (fromZone.idleHumanCount + fromZone.idleAutonomousCount) * 1000 +
        fromZone.incomingDropoffWeightMilli +
        fromZone.incomingRepositioningWeightMilli
      : 0
    const currentLikelihood =
      fromZone && fromZone.demandScoreMilli > 0
        ? Math.min(100, Math.round((fromZone.demandScoreMilli * 100) / Math.max(1000, fromSupplyMilli)))
        : 0
    const targetLikelihood = Math.min(
      100,
      Math.round((targetZone.demandScoreMilli * 100) / Math.max(1000, slot.supplyAfterMilli)),
    )
    const likelihoodLiftPercent = Math.max(5, targetLikelihood - currentLikelihood)

    const effectiveTargetBefore =
      (targetZone.idleHumanCount + targetZone.idleAutonomousCount) * 1000 +
      targetZone.incomingDropoffWeightMilli +
      targetZone.incomingRepositioningWeightMilli
    const zoneGapBeforeMilli = Math.max(0, targetZone.demandScoreMilli - effectiveTargetBefore)
    const netGainScore = slot.utility - deadheadPenalty(travel, config)

    inboundCounts[slot.zoneIndex] = (inboundCounts[slot.zoneIndex] ?? 0) + 1
    if (entry.currentZoneIndex !== null) {
      outboundCounts[entry.currentZoneIndex] = (outboundCounts[entry.currentZoneIndex] ?? 0) + 1
    }

    const rec: PositioningRecommendation = {
      vehicleId: entry.vehicle.vehicleId,
      driverId: entry.vehicle.driverId,
      operatorId: entry.vehicle.operatorId,
      vehicleKind: entry.vehicle.vehicleKind,
      fleetId: entry.vehicle.fleetId,
      fromZoneId: fromZone?.input.zoneId ?? null,
      targetZoneId: targetZone.input.zoneId,
      targetZoneLabel: targetZone.input.label,
      targetLocation: { lat: targetZone.input.center.lat, lng: targetZone.input.center.lng },
      distanceMeters: travel.distanceMeters,
      milliMiles: metersToMilliMiles(travel.distanceMeters),
      travelSeconds: travel.travelSeconds,
      advisoryMessage: `Higher likelihood of getting a ride near ${targetZone.input.label}`,
      zoneGapBeforeMilli,
      netGainScore,
      likelihoodLiftPercent,
      advisory: true,
      generatedAtMs: input.nowMs,
    }
    recommendationByVehicleId.set(entry.vehicle.vehicleId, rec)
    recommendations.push(rec)
  }

  recommendations.sort(
    (a, b) => b.netGainScore - a.netGainScore || a.vehicleId.localeCompare(b.vehicleId),
  )

  const zoneCoverage: ZoneCoverage[] = zones.map((z, zi) => {
    const effectiveSupplyMilli =
      (z.idleHumanCount + z.idleAutonomousCount) * 1000 +
      z.incomingDropoffWeightMilli +
      z.incomingRepositioningWeightMilli
    const recommendedInboundCount = inboundCounts[zi] ?? 0
    const recommendedOutboundCount = outboundCounts[zi] ?? 0
    const projectedSupplyMilli = Math.max(
      0,
      effectiveSupplyMilli + recommendedInboundCount * 1000 - recommendedOutboundCount * 1000,
    )
    const supplyDemandGapMilli = z.suppressed ? 0 : z.demandScoreMilli - effectiveSupplyMilli
    const projectedGapMilli = z.suppressed ? 0 : z.demandScoreMilli - projectedSupplyMilli
    return {
      zoneId: z.input.zoneId,
      label: z.input.label,
      center: { lat: z.input.center.lat, lng: z.input.center.lng },
      radiusMeters: z.radiusMeters,
      liveRequests: z.input.liveRequests,
      recentRequests: z.input.recentRequests,
      savedRides: z.input.savedRides ?? 0,
      distinctRiderCount: z.input.distinctRiderCount,
      suppressed: z.suppressed,
      demandScoreMilli: z.demandScoreMilli,
      idleHumanCount: z.idleHumanCount,
      idleAutonomousCount: z.idleAutonomousCount,
      incomingDropoffCount: z.incomingDropoffCount,
      incomingRepositioningCount: z.incomingRepositioningCount,
      recommendedInboundCount,
      recommendedOutboundCount,
      effectiveSupplyMilli,
      projectedSupplyMilli,
      supplyDemandGapMilli,
      projectedGapMilli,
      balance: classifyBalance(z.suppressed, z.demandScoreMilli, effectiveSupplyMilli),
    }
  })

  zoneCoverage.sort(
    (a, b) => b.supplyDemandGapMilli - a.supplyDemandGapMilli || a.zoneId.localeCompare(b.zoneId),
  )

  const vehicles: TrackedVehicleSnapshot[] = activeVehicles.map((entry) => {
    const rec = recommendationByVehicleId.get(entry.vehicle.vehicleId) ?? null
    const curZone = entry.currentZoneIndex !== null ? zones[entry.currentZoneIndex]! : null
    const dropZone = entry.dropoffZoneIndex !== null ? zones[entry.dropoffZoneIndex]! : null
    const repoZone = entry.repositioningZoneIndex !== null ? zones[entry.repositioningZoneIndex]! : null
    return {
      vehicleId: entry.vehicle.vehicleId,
      driverId: entry.vehicle.driverId,
      operatorId: entry.vehicle.operatorId,
      vehicleKind: entry.vehicle.vehicleKind,
      fleetId: entry.vehicle.fleetId,
      label: entry.vehicle.label ?? entry.vehicle.vehicleId,
      status: entry.vehicle.status,
      location: { lat: entry.vehicle.location.lat, lng: entry.vehicle.location.lng },
      currentZoneId: curZone?.input.zoneId ?? null,
      currentZoneLabel: curZone?.input.label ?? null,
      dropoffZoneId: dropZone?.input.zoneId ?? null,
      dropoffZoneLabel: dropZone?.input.label ?? null,
      dropoffEtaSeconds: entry.vehicle.dropoffEtaSeconds ?? null,
      repositioningZoneId: repoZone?.input.zoneId ?? entry.vehicle.repositioningZoneId ?? null,
      repositioningZoneLabel: repoZone?.input.label ?? null,
      recommendedZoneId: rec?.targetZoneId ?? null,
      recommendedZoneLabel: rec?.targetZoneLabel ?? null,
      recommendedTravelSeconds: rec?.travelSeconds ?? null,
    }
  })

  const humanOnline = activeVehicles.filter((entry) => entry.vehicle.vehicleKind === 'human').length
  const autonomousOnline = activeVehicles.length - humanOnline
  const idle = idleEntries.length
  const enRouteToPickup = activeVehicles.filter((entry) => entry.vehicle.status === 'en_route_to_pickup').length
  const onTrip = activeVehicles.filter((entry) => entry.vehicle.status === 'on_trip').length
  const repositioning = activeVehicles.filter((entry) => entry.vehicle.status === 'repositioning').length
  const humanRecommendationsCount = recommendations.filter((r) => r.vehicleKind === 'human').length
  const autonomousRecommendationsCount = recommendations.length - humanRecommendationsCount

  return {
    generatedAtMs: input.nowMs,
    summary: {
      totalOnline: activeVehicles.length,
      humanOnline,
      autonomousOnline,
      idle,
      enRouteToPickup,
      onTrip,
      repositioning,
      excludedStaleOrElsewhere,
      recommendationsCount: recommendations.length,
      humanRecommendationsCount,
      autonomousRecommendationsCount,
    },
    zones: zoneCoverage,
    vehicles,
    recommendations,
  }
}
