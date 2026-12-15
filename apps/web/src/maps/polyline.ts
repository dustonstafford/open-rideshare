import type { LngLat } from '../domain/geo'

/** Decode a precision-6 polyline (Valhalla's default, and OSRM `polyline6`). */
export function decodePolyline(encoded: string, precision = 6): LngLat[] {
  const factor = 10 ** precision
  const points: LngLat[] = []
  let index = 0
  let lat = 0
  let lng = 0
  while (index < encoded.length) {
    const deltaLat = readDelta(encoded)
    const deltaLng = readDelta(encoded)
    lat += deltaLat.value
    lng += deltaLng.value
    index = deltaLng.index
    points.push({ lat: lat / factor, lng: lng / factor })
  }
  return points

  function readDelta(text: string): { value: number; index: number } {
    let result = 0
    let shift = 0
    let byte = 0
    do {
      if (index >= text.length) throw new Error('Route polyline ended early.')
      byte = text.charCodeAt(index) - 63
      index += 1
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)
    const value = result & 1 ? ~(result >> 1) : result >> 1
    return { value, index }
  }
}
