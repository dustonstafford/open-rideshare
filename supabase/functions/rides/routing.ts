// Configured Valhalla or OSRM routing for live quotes.
// Matching needs a synchronous lookup, so the handler prefetches every leg first.

import { metersToMilliMiles } from '../../../packages/engine/src/index.ts'
import type { RouteLeg, Routing } from '../../../packages/matching/src/ports.ts'
import type { LatLng } from '../../../packages/matching/src/types.ts'

export type RidesRuntime = {
  env: (name: string) => string | undefined
  fetch: typeof fetch
  now?: () => Date
}

export type PrefetchedLeg = RouteLeg & { polyline: { lat: number; lng: number }[] }

function trim(value: string | undefined): string {
  return (value ?? '').trim().replace(/\/$/, '')
}

export function routingConfig(
  runtime: RidesRuntime,
  approximate = false,
): { provider: 'valhalla' | 'osrm' | 'approximate'; baseUrl: string } {
  const providerRaw = trim(runtime.env('ROUTING_PROVIDER')) || 'valhalla'
  if (providerRaw !== 'valhalla' && providerRaw !== 'osrm') {
    throw new Error(`Routing provider "${providerRaw}" is not valhalla or osrm.`)
  }
  const baseUrl = providerRaw === 'valhalla' ? trim(runtime.env('VALHALLA_URL')) : trim(runtime.env('OSRM_URL'))
  if (!baseUrl) {
    if (approximate) return { provider: 'approximate', baseUrl: '' }
    throw new Error(
      providerRaw === 'valhalla'
        ? 'Routing is not configured. Set VALHALLA_URL for the Valhalla provider.'
        : 'Routing is not configured. Set OSRM_URL for the OSRM provider.',
    )
  }
  return { provider: providerRaw, baseUrl }
}

function decodePolyline(encoded: string, precision = 6): LatLng[] {
  const factor = 10 ** precision
  const points: LatLng[] = []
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

function haversineMeters(from: LatLng, to: LatLng): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180
  const dLat = toRad(to.lat - from.lat)
  const dLng = toRad(to.lng - from.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

function approximateLeg(from: LatLng, to: LatLng): PrefetchedLeg {
  const meters = haversineMeters(from, to)
  return {
    milliMiles: metersToMilliMiles(Math.round(meters)),
    seconds: Math.max(60, Math.round(meters / 11)),
    polyline: [from, to],
  }
}

function keyOf(from: LatLng, to: LatLng): string {
  return `${from.lat},${from.lng}->${to.lat},${to.lng}`
}

async function osrmLeg(runtime: RidesRuntime, baseUrl: string, from: LatLng, to: LatLng): Promise<PrefetchedLeg> {
  const path = `${baseUrl}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`
  const response = await runtime.fetch(path, {
    headers: { 'user-agent': 'OpenRideshare/1.0 (https://github.com/dustonstafford/open-rideshare)' },
  })
  if (!response.ok) throw new Error(`OSRM returned HTTP ${response.status}.`)
  const body = (await response.json()) as {
    code?: string
    routes?: { distance?: number; duration?: number; geometry?: { coordinates?: [number, number][] } }[]
  }
  if (body.code !== 'Ok' || !body.routes?.[0]) throw new Error('OSRM returned no route.')
  const route = body.routes[0]
  const meters = route.distance
  const seconds = route.duration
  if (typeof meters !== 'number' || typeof seconds !== 'number') throw new Error('OSRM returned an unreadable route.')
  const polyline = (route.geometry?.coordinates ?? []).map(([lng, lat]) => ({ lat, lng }))
  if (polyline.length < 2) throw new Error('OSRM returned no route line.')
  return {
    milliMiles: metersToMilliMiles(Math.round(meters)),
    seconds: Math.round(seconds),
    polyline,
  }
}

async function valhallaLeg(runtime: RidesRuntime, baseUrl: string, from: LatLng, to: LatLng): Promise<PrefetchedLeg> {
  const response = await runtime.fetch(`${baseUrl}/route`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'user-agent': 'OpenRideshare/1.0 (https://github.com/dustonstafford/open-rideshare)',
      'x-client-id': 'open-rideshare',
    },
    body: JSON.stringify({
      locations: [
        { lat: from.lat, lon: from.lng },
        { lat: to.lat, lon: to.lng },
      ],
      costing: 'auto',
      units: 'kilometers',
      shape_format: 'polyline6',
    }),
  })
  if (!response.ok) throw new Error(`Valhalla returned HTTP ${response.status}.`)
  const body = (await response.json()) as {
    trip?: { summary?: { length?: number; time?: number }; legs?: { shape?: string }[] }
  }
  const length = body.trip?.summary?.length
  const seconds = body.trip?.summary?.time
  if (typeof length !== 'number' || typeof seconds !== 'number') throw new Error('Valhalla returned no trip.')
  const shape = body.trip?.legs?.[0]?.shape
  if (typeof shape !== 'string' || shape.length === 0) throw new Error('Valhalla returned no route line.')
  const polyline = decodePolyline(shape)
  if (polyline.length < 2) throw new Error('Valhalla returned no route line.')
  return {
    milliMiles: metersToMilliMiles(Math.round(length * 1000)),
    seconds: Math.round(seconds),
    polyline,
  }
}

export async function prefetchRouting(
  runtime: RidesRuntime,
  pairs: { from: LatLng; to: LatLng }[],
  approximate = false,
): Promise<{ routing: Routing; legs: Map<string, PrefetchedLeg>; approximate: boolean }> {
  const config = routingConfig(runtime, approximate)
  const legs = new Map<string, PrefetchedLeg>()
  for (const pair of pairs) {
    const key = keyOf(pair.from, pair.to)
    if (legs.has(key)) continue
    const leg =
      config.provider === 'approximate'
        ? approximateLeg(pair.from, pair.to)
        : config.provider === 'osrm'
          ? await osrmLeg(runtime, config.baseUrl, pair.from, pair.to)
          : await valhallaLeg(runtime, config.baseUrl, pair.from, pair.to)
    legs.set(key, leg)
  }
  return {
    legs,
    routing: {
      route(query) {
        const hit = legs.get(keyOf(query.from, query.to))
        return hit ? { milliMiles: hit.milliMiles, seconds: hit.seconds } : null
      },
    },
    approximate: config.provider === 'approximate',
  }
}
