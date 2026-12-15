import type { Geocoder, Place } from '../../data/types'
import type { LngLat } from '../../domain/geo'
import { providerRequest, type Transport } from '../http'
import { readFeatures, subtitle, text } from './read'

export function placesFromPhoton(body: unknown): Place[] {
  return readFeatures(body, 'Photon').map((feature) => {
    const osmType = text(feature.properties.osm_type) || 'N'
    const osmId = feature.properties.osm_id
    const id = typeof osmId === 'number' ? `photon:${osmType}:${osmId}` : `photon:${feature.lng},${feature.lat}`
    return {
      id,
      name: text(feature.properties.name) || text(feature.properties.street) || 'Dropped pin',
      subtitle: subtitle([text(feature.properties.city), text(feature.properties.state)]),
      lng: feature.lng,
      lat: feature.lat,
    }
  })
}

function one(body: unknown): Place {
  const places = placesFromPhoton(body)
  const first = places[0]
  if (!first) throw new Error('Photon found no address at that point.')
  return first
}

export function photonGeocoder(transport: Transport): Geocoder {
  return {
    async search(query: string) {
      const body = await providerRequest(transport, {
        provider: 'photon',
        method: 'GET',
        path: 'api',
        query: { q: query, limit: '5' },
      })
      return placesFromPhoton(body)
    },
    async reverse(point: LngLat) {
      const body = await providerRequest(transport, {
        provider: 'photon',
        method: 'GET',
        path: 'reverse',
        query: { lon: String(point.lng), lat: String(point.lat) },
      })
      return one(body)
    },
  }
}
