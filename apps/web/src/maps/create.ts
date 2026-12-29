import { operator } from '../../operator.config'
import type { Geocoder, Router } from '../data/types'
import { MockGeocoder } from '../data/mock/MockGeocoder'
import { MockRouter } from '../data/mock/MockRouter'
import { mapsEnv, type MapsEnv } from './env'
import { peliasGeocoder } from './geocoders/pelias'
import { photonGeocoder } from './geocoders/photon'
import type { Transport } from './http'
import { assertKnownGeocoder, assertKnownRouter } from './registry'
import { osrmRouter } from './routers/osrm'
import { valhallaRouter } from './routers/valhalla'

function browserFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, init)
}

function transport(env: MapsEnv, baseUrl: string): Transport | null {
  if (env.demo) return null
  if (env.proxy) {
    if (!env.proxyUrl) {
      throw new Error('VITE_MAPS_PROXY is true but VITE_MAPS_PROXY_URL is empty.')
    }
    return {
      mode: 'proxy',
      baseUrl,
      proxyUrl: env.proxyUrl,
      anonKey: env.supabaseAnonKey,
      fetchImpl: env.fetchImpl ?? browserFetch,
    }
  }
  if (!baseUrl) return null
  return {
    mode: 'direct',
    baseUrl,
    proxyUrl: '',
    anonKey: '',
    fetchImpl: env.fetchImpl ?? browserFetch,
  }
}

/**
 * The operator's router.
 * VITE_DEMO, or a missing base URL when the proxy is off, keeps the in-memory
 * stand-in so the GitHub Pages demo and a local preview still run.
 * A set URL uses Valhalla or OSRM. The id comes from operator.config.ts.
 */
export function createRouter(env: MapsEnv = mapsEnv(), provider: string = operator.maps.routing): Router {
  const id = assertKnownRouter(provider)
  const baseUrl = id === 'valhalla' ? env.valhallaUrl : env.osrmUrl
  const link = transport(env, baseUrl)
  if (!link) {
    const liveBackend = !env.demo && Boolean(env.supabaseUrl && env.supabaseAnonKey)
    if (liveBackend && env.approximatePilotRouting) return new MockRouter()
    if (liveBackend) {
      throw new Error(
        id === 'valhalla'
          ? 'Routing is not configured. Set VITE_VALHALLA_URL.'
          : 'Routing is not configured. Set VITE_OSRM_URL.',
      )
    }
    return new MockRouter()
  }
  return id === 'valhalla' ? valhallaRouter(link) : osrmRouter(link)
}

/**
 * The operator's geocoder.
 * Same demo rule as the router. Photon is the default. Pelias is the second.
 */
export function createGeocoder(env: MapsEnv = mapsEnv(), provider: string = operator.maps.search): Geocoder {
  const id = assertKnownGeocoder(provider)
  const baseUrl = id === 'photon' ? env.photonUrl : env.peliasUrl
  const link = transport(env, baseUrl)
  if (!link) return new MockGeocoder()
  return id === 'photon' ? photonGeocoder(link) : peliasGeocoder(link)
}
