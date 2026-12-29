import { haversineMeters } from '../../domain/geo'
import type { LngLat } from '../../domain/geo'
import type { GeocodeOptions, Geocoder, Place } from '../types'
import { samplePlaces } from './places'

export class MockGeocoder implements Geocoder {
  constructor(private readonly places: Place[] = samplePlaces) {}

  search(query: string, options?: GeocodeOptions): Promise<Place[]> {
    if (options?.signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
    const needle = query.trim().toLowerCase()
    if (needle.length === 0) return Promise.resolve([])
    const hits = this.places
      .map((place) => {
        const name = place.name.toLowerCase()
        const subtitle = place.subtitle.toLowerCase()
        const inName = name.includes(needle)
        const inSubtitle = subtitle.includes(needle)
        if (!inName && !inSubtitle) return null
        const rank = name.startsWith(needle) ? 0 : inName ? 1 : 2
        return { place, rank }
      })
      .filter((hit): hit is { place: Place; rank: number } => hit !== null)
      .sort((a, b) => a.rank - b.rank || a.place.name.localeCompare(b.place.name))
      .map((hit) => hit.place)
    return Promise.resolve(hits)
  }

  reverse(point: LngLat, options?: GeocodeOptions): Promise<Place> {
    if (options?.signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
    let nearest: Place | null = null
    let best = 450
    for (const place of this.places) {
      const meters = haversineMeters(point, place)
      if (meters < best) {
        best = meters
        nearest = place
      }
    }
    if (nearest) return Promise.resolve({ ...nearest, lng: point.lng, lat: point.lat })
    return Promise.resolve({
      id: `pin-${point.lat.toFixed(4)}-${point.lng.toFixed(4)}`,
      name: 'Dropped pin',
      subtitle: `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`,
      lng: point.lng,
      lat: point.lat,
    })
  }
}
