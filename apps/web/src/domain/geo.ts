export interface LngLat {
  lng: number
  lat: number
}

export function haversineMeters(a: LngLat, b: LngLat): number {
  const earth = 6_371_000
  const toRad = (degrees: number) => (degrees * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * earth * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function milliMiles(meters: number): number {
  return Math.round((meters * 1000) / 1609.344)
}

/** Ray cast. The ring may repeat its first point. */
export function pointInRing(point: LngLat, ring: LngLat[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const yi = ring[i].lat
    const yj = ring[j].lat
    const xi = ring[i].lng
    const xj = ring[j].lng
    const crosses = yi > point.lat !== yj > point.lat
    if (!crosses) continue
    const xAtLat = ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi
    if (point.lng < xAtLat) inside = !inside
  }
  return inside
}

export function curvedLine(a: LngLat, b: LngLat, steps = 24): LngLat[] {
  const dx = b.lng - a.lng
  const dy = b.lat - a.lat
  const length = Math.hypot(dx, dy) || 1
  const bend = length * 0.15
  const cx = (a.lng + b.lng) / 2 + (-dy / length) * bend
  const cy = (a.lat + b.lat) / 2 + (dx / length) * bend
  const points: LngLat[] = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    const u = 1 - t
    points.push({
      lng: u * u * a.lng + 2 * u * t * cx + t * t * b.lng,
      lat: u * u * a.lat + 2 * u * t * cy + t * t * b.lat,
    })
  }
  return points
}

export function pathMeters(points: LngLat[]): number {
  let total = 0
  for (let i = 1; i < points.length; i += 1) total += haversineMeters(points[i - 1], points[i])
  return total
}

export function lerp(a: LngLat, b: LngLat, t: number): LngLat {
  const clamped = Math.max(0, Math.min(1, t))
  return {
    lng: a.lng + (b.lng - a.lng) * clamped,
    lat: a.lat + (b.lat - a.lat) * clamped,
  }
}
