import type { Router } from '../../data/types'
import type { LngLat } from '../../domain/geo'
import { toRouteLeg } from '../contract'
import { providerRequest, type Transport } from '../http'
import { decodePolyline } from '../polyline'

function finite(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`OSRM ${name} is missing.`)
  }
  return value
}

/** Normalize an OSRM route JSON body into the shared route contract. */
export function routeLegFromOsrm(body: unknown) {
  if (!body || typeof body !== 'object') throw new Error('OSRM returned an unreadable response.')
  const code = 'code' in body && typeof body.code === 'string' ? body.code : ''
  if (code !== 'Ok') throw new Error(`OSRM returned ${code || 'no route'}.`)
  const routes = 'routes' in body && Array.isArray(body.routes) ? body.routes : []
  const route = routes[0]
  if (!route || typeof route !== 'object') throw new Error('OSRM returned no route.')
  const geometry = 'geometry' in route && typeof route.geometry === 'string' ? route.geometry : ''
  if (!geometry) throw new Error('OSRM returned no route line.')
  return toRouteLeg({
    meters: finite('distance' in route ? route.distance : undefined, 'distance'),
    seconds: finite('duration' in route ? route.duration : undefined, 'duration'),
    polyline: decodePolyline(geometry),
  })
}

export function osrmRouter(transport: Transport): Router {
  return {
    async route(from: LngLat, to: LngLat) {
      const path = `route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}`
      const body = await providerRequest(transport, {
        provider: 'osrm',
        method: 'GET',
        path,
        query: { overview: 'full', geometries: 'polyline6' },
      })
      const leg = routeLegFromOsrm(body)
      if (leg.polyline.length < 2) throw new Error('OSRM returned no route line.')
      return leg
    },
  }
}
