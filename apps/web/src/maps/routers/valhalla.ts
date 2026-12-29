import type { Router } from '../../data/types'
import type { LngLat } from '../../domain/geo'
import { toRouteLeg } from '../contract'
import { providerRequest, type Transport } from '../http'
import { decodePolyline } from '../polyline'

function finite(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`Valhalla ${name} is missing.`)
  }
  return value
}

function lengthMeters(length: number, units: string): number {
  if (units === 'kilometers') return length * 1000
  if (units === 'miles') return length * 1609.344
  throw new Error(`Valhalla units "${units}" are not kilometers or miles.`)
}

/** Normalize a Valhalla `/route` JSON body into the shared route contract. */
export function routeLegFromValhalla(body: unknown) {
  if (!body || typeof body !== 'object' || !('trip' in body) || !body.trip || typeof body.trip !== 'object') {
    throw new Error('Valhalla returned no trip.')
  }
  const trip = body.trip
  const units = 'units' in trip && typeof trip.units === 'string' ? trip.units : ''
  const summary = 'summary' in trip && trip.summary && typeof trip.summary === 'object' ? trip.summary : null
  if (!summary) throw new Error('Valhalla returned no trip summary.')
  const legs = 'legs' in trip && Array.isArray(trip.legs) ? trip.legs : []
  const polyline = legs.flatMap((leg, index) => {
    if (!leg || typeof leg !== 'object' || !('shape' in leg) || typeof leg.shape !== 'string') {
      throw new Error('Valhalla returned no route line.')
    }
    const decoded = decodePolyline(leg.shape)
    return index === 0 ? decoded : decoded.slice(1)
  })
  return toRouteLeg({
    meters: lengthMeters(finite(summary && 'length' in summary ? summary.length : undefined, 'length'), units),
    seconds: finite('time' in summary ? summary.time : undefined, 'time'),
    polyline,
  })
}

export function valhallaRouter(transport: Transport): Router {
  return {
    async route(from: LngLat, to: LngLat) {
      const body = await providerRequest(transport, {
        provider: 'valhalla',
        method: 'POST',
        path: 'route',
        body: {
          locations: [
            { lon: from.lng, lat: from.lat },
            { lon: to.lng, lat: to.lat },
          ],
          costing: 'auto',
          units: 'kilometers',
          shape_format: 'polyline6',
        },
      })
      const leg = routeLegFromValhalla(body)
      if (leg.polyline.length < 2) throw new Error('Valhalla returned no route line.')
      return leg
    },
  }
}
