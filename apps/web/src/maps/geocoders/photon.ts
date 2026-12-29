import type { GeocodeOptions, Geocoder, Place } from '../../data/types'
import type { LngLat } from '../../domain/geo'
import { providerRequest, type Transport } from '../http'
import { readFeatures, subtitle, text } from './read'

function photonName(properties: Record<string, unknown>): string {
  const name = text(properties.name)
  const street = [text(properties.housenumber), text(properties.street)].filter(Boolean).join(' ')
  if (name && street && name !== street) return name
  return name || street || text(properties.city) || 'Dropped pin'
}

function photonSubtitle(properties: Record<string, unknown>): string {
  const street = [text(properties.housenumber), text(properties.street)].filter(Boolean).join(' ')
  const name = text(properties.name)
  return subtitle([
    name && street && name !== street ? street : '',
    text(properties.district) || text(properties.locality),
    text(properties.city),
    text(properties.state),
  ])
}

export function placesFromPhoton(body: unknown): Place[] {
  return readFeatures(body, 'Photon').map((feature) => {
    const osmType = text(feature.properties.osm_type) || 'N'
    const osmId = feature.properties.osm_id
    const id = typeof osmId === 'number' ? `photon:${osmType}:${osmId}` : `photon:${feature.lng},${feature.lat}`
    return {
      id,
      name: photonName(feature.properties),
      subtitle: photonSubtitle(feature.properties) || subtitle([text(feature.properties.city), text(feature.properties.state)]),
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
    async search(query: string, options?: GeocodeOptions) {
      const near = options?.near
      const body = await providerRequest(transport, {
        provider: 'photon',
        method: 'GET',
        path: 'api',
        query: {
          q: query,
          limit: '6',
          lang: 'en',
          ...(near ? { lat: String(near.lat), lon: String(near.lng) } : {}),
        },
        signal: options?.signal,
      })
      return placesFromPhoton(body)
    },
    async reverse(point: LngLat, options?: GeocodeOptions) {
      const body = await providerRequest(transport, {
        provider: 'photon',
        method: 'GET',
        path: 'reverse',
        query: { lon: String(point.lng), lat: String(point.lat), lang: 'en' },
        signal: options?.signal,
      })
      return one(body)
    },
  }
}
