import { FleetGatewayError } from './errors.js'
import type { LngLat, ServiceAreaPolygon } from './types.js'

export function assertPolygon(polygon: ServiceAreaPolygon): void {
  if (!polygon || polygon.type !== 'Polygon' || !Array.isArray(polygon.coordinates)) {
    throw new FleetGatewayError('BAD_POLYGON', 'Service area must be a GeoJSON polygon.')
  }
  const ring = polygon.coordinates[0]
  if (!ring || ring.length < 4) {
    throw new FleetGatewayError('BAD_POLYGON', 'Service area needs an exterior ring of at least 4 positions.')
  }
  for (const position of ring) {
    const lng = position?.[0]
    const lat = position?.[1]
    if (typeof lng !== 'number' || typeof lat !== 'number' || !Number.isFinite(lng) || !Number.isFinite(lat)) {
      throw new FleetGatewayError('BAD_POLYGON', 'Service area positions must be finite numbers.')
    }
    if (lng < -180 || lng > 180 || lat < -90 || lat > 90) {
      throw new FleetGatewayError('BAD_POLYGON', 'Service area positions must be longitude and latitude.')
    }
  }
}

/** True when the point is inside the exterior ring. Holes are not applied. */
export function pointInPolygon(point: LngLat, polygon: ServiceAreaPolygon): boolean {
  assertPolygon(polygon)
  const ring = polygon.coordinates[0]
  if (!ring) return false
  if (!Number.isFinite(point.lng) || !Number.isFinite(point.lat)) return false
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const current = ring[i]
    const previous = ring[j]
    if (!current || !previous) continue
    const xi = current[0] ?? 0
    const yi = current[1] ?? 0
    const xj = previous[0] ?? 0
    const yj = previous[1] ?? 0
    const crosses = yi > point.lat !== yj > point.lat
    if (!crosses) continue
    const edge = ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi
    if (point.lng < edge) inside = !inside
  }
  return inside
}
