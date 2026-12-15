import type { Geocoder, Place } from '../../data/types'
import type { LngLat } from '../../domain/geo'
import { providerRequest, type Transport } from '../http'
import { readFeatures, subtitle, text } from './read'

export function placesFromPelias(body: unknown): Place[] {
  return readFeatures(body, 'Pelias').map((feature) => ({
    id: text(feature.properties.gid) || `pelias:${feature.lng},${feature.lat}`,
    name: text(feature.properties.name) || text(feature.properties.label) || 'Dropped pin',
    subtitle: subtitle([text(feature.properties.locality), text(feature.properties.region)]),
    lng: feature.lng,
    lat: feature.lat,
  }))
}

function one(body: unknown): Place {
  const places = placesFromPelias(body)
  const first = places[0]
  if (!first) throw new Error('Pelias found no address at that point.')
  return first
}

export function peliasGeocoder(transport: Transport): Geocoder {
  return {
    async search(query: string) {
      const body = await providerRequest(transport, {
        provider: 'pelias',
        method: 'GET',
        path: 'v1/search',
        query: { text: query, size: '5' },
      })
      return placesFromPelias(body)
    },
    async reverse(point: LngLat) {
      const body = await providerRequest(transport, {
        provider: 'pelias',
        method: 'GET',
        path: 'v1/reverse',
        query: { 'point.lat': String(point.lat), 'point.lon': String(point.lng) },
      })
      return one(body)
    },
  }
}
