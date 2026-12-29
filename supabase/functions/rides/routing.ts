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

export function routingConfig(runtime: RidesRuntime): { provider: 'valhalla' | 'osrm'; baseUrl: string } {
  const providerRaw = trim(runtime.env('ROUTING_PROVIDER')) || 'valhalla'
  if (providerRaw !== 'valhalla' && providerRaw !== 'osrm') {
    throw new Error(`Routing provider "${providerRaw}" is not valhalla or osrm.`)
  }
  const baseUrl = providerRaw === 'valhalla' ? trim(runtime.env('VALHALLA_URL')) : trim(runtime.env('OSRM_URL'))
  if (!baseUrl) {
    throw new Error(
      providerRaw === 'valhalla'
        ? 'Routing is not configured. Set VALHALLA_URL for the Valhalla provider.'
        : 'Routing is not configured. Set OSRM_URL for the OSRM provider.',
    )
  }
  return { provider: providerRaw, baseUrl }
}

function keyOf(from: LatLng, to: LatLng): string {
  return `${from.lat},${from.lng}->${to.lat},${to.lng}`
}

async function osrmLeg(runtime: RidesRuntime, baseUrl: string, from: LatLng, to: LatLng): Promise<PrefetchedLeg> {
  const path = `${baseUrl}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`
  const response = await runtime.fetch(path)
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
  return {
    milliMiles: metersToMilliMiles(Math.round(meters)),
    seconds: Math.round(seconds),
    polyline,
  }
}

async function valhallaLeg(runtime: RidesRuntime, baseUrl: string, from: LatLng, to: LatLng): Promise<PrefetchedLeg> {
  const response = await runtime.fetch(`${baseUrl}/route`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      locations: [
        { lat: from.lat, lon: from.lng },
        { lat: to.lat, lon: to.lng },
      ],
      costing: 'auto',
      units: 'kilometers',
    }),
  })
  if (!response.ok) throw new Error(`Valhalla returned HTTP ${response.status}.`)
  const body = (await response.json()) as {
    trip?: { summary?: { length?: number; time?: number }; legs?: { shape?: string }[] }
  }
  const length = body.trip?.summary?.length
  const seconds = body.trip?.summary?.time
  if (typeof length !== 'number' || typeof seconds !== 'number') throw new Error('Valhalla returned no trip.')
  return {
    milliMiles: metersToMilliMiles(Math.round(length * 1000)),
    seconds: Math.round(seconds),
    polyline: [from, to],
  }
}

export async function prefetchRouting(
  runtime: RidesRuntime,
  pairs: { from: LatLng; to: LatLng }[],
): Promise<{ routing: Routing; legs: Map<string, PrefetchedLeg> }> {
  const config = routingConfig(runtime)
  const legs = new Map<string, PrefetchedLeg>()
  for (const pair of pairs) {
    const key = keyOf(pair.from, pair.to)
    if (legs.has(key)) continue
    const leg =
      config.provider === 'osrm'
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
  }
}
