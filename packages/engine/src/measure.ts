import { EngineError } from './errors.js'
import { assertNonNegativeInt, metersToMilliMiles, roundDivHalfAway } from './money.js'

export interface LatLng {
  lat: number
  lng: number
}

export interface TrackPoint extends LatLng {
  /** Seconds from an arbitrary origin. Must be non-decreasing. */
  tSeconds: number
}

export type SegmentKind = 'measured' | 'route_filled' | 'fallback_haversine'

export interface MeasuredSegment {
  kind: SegmentKind
  meters: number
  seconds: number
}

export interface TrackMeasurement {
  meters: number
  seconds: number
  milliMiles: number
  segments: MeasuredSegment[]
}

const EARTH_RADIUS_M = 6_371_000

function assertLatLng(point: LatLng, name: string): void {
  if (!Number.isFinite(point.lat) || point.lat < -90 || point.lat > 90) {
    throw new EngineError('BAD_COORDINATE', `${name} latitude is out of range`)
  }
  if (!Number.isFinite(point.lng) || point.lng < -180 || point.lng > 180) {
    throw new EngineError('BAD_COORDINATE', `${name} longitude is out of range`)
  }
}

/** Great-circle distance, rounded to the nearest meter, half away from zero. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  assertLatLng(a, 'start')
  assertLatLng(b, 'end')
  const toRad = (degrees: number) => (degrees * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  const meters = 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
  return Number(roundDivHalfAway(BigInt(Math.round(meters * 1000)), 1000n))
}

interface Local {
  x: number
  y: number
}

function toLocal(origin: LatLng, point: LatLng): Local {
  const lat0 = (origin.lat * Math.PI) / 180
  return {
    x: ((point.lng - origin.lng) * Math.PI) / 180 * Math.cos(lat0) * EARTH_RADIUS_M,
    y: ((point.lat - origin.lat) * Math.PI) / 180 * EARTH_RADIUS_M,
  }
}

interface RouteIndex {
  cumulative: number[]
  segmentMeters: number[]
}

function indexRoute(route: readonly LatLng[]): RouteIndex {
  const cumulative: number[] = [0]
  const segmentMeters: number[] = []
  for (let i = 1; i < route.length; i += 1) {
    const start = route[i - 1]
    const end = route[i]
    if (!start || !end) continue
    const meters = haversineMeters(start, end)
    segmentMeters.push(meters)
    cumulative.push((cumulative[cumulative.length - 1] ?? 0) + meters)
  }
  return { cumulative, segmentMeters }
}

/** Distance along the route, in meters, of the closest point on the polyline. */
export function projectOntoRoute(point: LatLng, route: readonly LatLng[]): number | null {
  if (route.length < 2) return null
  assertLatLng(point, 'point')
  const indexed = indexRoute(route)
  let bestDistance = Number.POSITIVE_INFINITY
  let bestAlong = 0
  for (let i = 0; i < route.length - 1; i += 1) {
    const start = route[i]
    const end = route[i + 1]
    if (!start || !end) continue
    const origin = start
    const a = toLocal(origin, start)
    const b = toLocal(origin, end)
    const p = toLocal(origin, point)
    const abx = b.x - a.x
    const aby = b.y - a.y
    const ab2 = abx * abx + aby * aby
    let t = 0
    if (ab2 > 0) {
      t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / ab2
      if (t < 0) t = 0
      if (t > 1) t = 1
    }
    const x = a.x + t * abx
    const y = a.y + t * aby
    const dx = p.x - x
    const dy = p.y - y
    const distance = dx * dx + dy * dy
    if (distance < bestDistance) {
      bestDistance = distance
      const seg = indexed.segmentMeters[i] ?? 0
      const cum = indexed.cumulative[i] ?? 0
      bestAlong = cum + Math.round(t * seg)
    }
  }
  return bestAlong
}

/** A gap already filled by the operator's router. The engine does not pick a provider. */
export interface RoutedGap {
  /** Index of the later fix in the track. */
  at: number
  meters: number
  seconds: number
}

export interface MeasureOptions {
  gapSeconds?: number
  maxSpeedMps?: number
  /**
   * Detour fills from the operator's router, keyed by the later fix.
   * When a gap is listed, those meters and seconds are used.
   */
  routedGaps?: readonly RoutedGap[]
  /**
   * Planned duration of the whole route, in seconds.
   * An on-route gap then uses this duration scaled by distance, not the clock.
   * A routed detour keeps the router's own seconds.
   */
  plannedSeconds?: number
}

function routeLengthMeters(route: readonly LatLng[]): number {
  let total = 0
  for (let i = 1; i < route.length; i += 1) {
    const start = route[i - 1]
    const end = route[i]
    if (!start || !end) continue
    total += haversineMeters(start, end)
  }
  return total
}

/**
 * Sum a GPS trace. A gap (time above the threshold, or an impossible hop)
 * takes its distance from the route polyline between the two fixes.
 * Pass the polyline and any detour fill from the operator's router.
 * This function does not call a routing service.
 * Without `plannedSeconds`, time stays the clock difference, including the gap.
 */
export function measureTrack(
  points: readonly TrackPoint[],
  route: readonly LatLng[],
  options: MeasureOptions = {},
): TrackMeasurement {
  const gapSeconds = options.gapSeconds ?? 30
  const maxSpeedMps = options.maxSpeedMps ?? 45
  assertNonNegativeInt(gapSeconds, 'gapSeconds')
  assertNonNegativeInt(maxSpeedMps, 'maxSpeedMps')
  if (options.plannedSeconds != null) assertNonNegativeInt(options.plannedSeconds, 'plannedSeconds')
  const routed = new Map<number, RoutedGap>()
  for (const gapFill of options.routedGaps ?? []) {
    assertNonNegativeInt(gapFill.at, 'routedGap.at')
    assertNonNegativeInt(gapFill.meters, 'routedGap.meters')
    assertNonNegativeInt(gapFill.seconds, 'routedGap.seconds')
    routed.set(gapFill.at, gapFill)
  }
  const plannedLength = options.plannedSeconds != null ? routeLengthMeters(route) : 0
  for (const point of route) assertLatLng(point, 'route')

  if (points.length === 0) {
    return { meters: 0, seconds: 0, milliMiles: 0, segments: [] }
  }
  const first = points[0]
  if (!first) return { meters: 0, seconds: 0, milliMiles: 0, segments: [] }
  assertLatLng(first, 'track')
  if (!Number.isFinite(first.tSeconds)) throw new EngineError('BAD_TIME', 'track time is not finite')

  const segments: MeasuredSegment[] = []
  for (let i = 1; i < points.length; i += 1) {
    const previous = points[i - 1]
    const current = points[i]
    if (!previous || !current) continue
    assertLatLng(current, 'track')
    if (!Number.isFinite(current.tSeconds)) throw new EngineError('BAD_TIME', 'track time is not finite')
    if (current.tSeconds < previous.tSeconds) {
      throw new EngineError('BAD_TIME', 'track times must be non-decreasing')
    }
    const seconds = Math.round(current.tSeconds - previous.tSeconds)
    const straight = haversineMeters(previous, current)
    const speed = seconds > 0 ? straight / seconds : straight > 0 ? Number.POSITIVE_INFINITY : 0
    const gap = seconds > gapSeconds || speed > maxSpeedMps
    if (!gap) {
      segments.push({ kind: 'measured', meters: straight, seconds })
      continue
    }
    const routedGap = routed.get(i)
    if (routedGap) {
      segments.push({ kind: 'route_filled', meters: routedGap.meters, seconds: routedGap.seconds })
      continue
    }
    const from = projectOntoRoute(previous, route)
    const to = projectOntoRoute(current, route)
    if (from === null || to === null) {
      segments.push({ kind: 'fallback_haversine', meters: straight, seconds })
    } else {
      const gapMeters = Math.abs(to - from)
      const filledSeconds =
        options.plannedSeconds != null && plannedLength > 0
          ? Number(
              roundDivHalfAway(BigInt(options.plannedSeconds) * BigInt(gapMeters), BigInt(plannedLength)),
            )
          : seconds
      segments.push({ kind: 'route_filled', meters: gapMeters, seconds: filledSeconds })
    }
  }

  const meters = segments.reduce((sum, segment) => sum + segment.meters, 0)
  const seconds = segments.reduce((sum, segment) => sum + segment.seconds, 0)
  return { meters, seconds, milliMiles: metersToMilliMiles(meters), segments }
}
