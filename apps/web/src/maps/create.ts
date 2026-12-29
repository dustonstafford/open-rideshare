import { operator } from '../../operator.config'
import type { Geocoder, Router } from '../data/types'
import { MockGeocoder } from '../data/mock/MockGeocoder'
import { MockRouter } from '../data/mock/MockRouter'
import { mapsEnv, type MapsEnv } from './env'
import { peliasGeocoder } from './geocoders/pelias'
import { photonGeocoder } from './geocoders/photon'
import type { Transport } from './http'
import { PUBLIC_PHOTON_URL, PUBLIC_VALHALLA_URL } from './publicOsm'
import { assertKnownGeocoder, assertKnownRouter } from './registry'
import { osrmRouter } from './routers/osrm'
import { valhallaRouter } from './routers/valhalla'

function browserFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, init)
}

function resolvedUrl(configured: string, publicUrl: string, env: MapsEnv): string {
  if (configured) return configured
  if (env.publicOsm) return publicUrl
  return ''
}

function transport(env: MapsEnv, baseUrl: string): Transport | null {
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
      publicOsm: env.publicOsm,
    }
  }
  if (!baseUrl) return null
  return {
    mode: 'direct',
    baseUrl,
    proxyUrl: '',
    anonKey: '',
    fetchImpl: env.fetchImpl ?? browserFetch,
    publicOsm: env.publicOsm || baseUrl === PUBLIC_VALHALLA_URL || baseUrl === PUBLIC_PHOTON_URL,
  }
}

function liveBackend(env: MapsEnv): boolean {
  return !env.demo && Boolean(env.supabaseUrl && env.supabaseAnonKey)
}

/**
 * The operator's router.
 * An operator URL wins. VITE_PUBLIC_OSM opts a demo or a labeled pilot into
 * the public FOSSGIS Valhalla. Otherwise the in-memory stand-in stays on
 * unless a live backend is missing a URL, which fails the quote.
 */
export function createRouter(env: MapsEnv = mapsEnv(), provider: string = operator.maps.routing): Router {
  const id = assertKnownRouter(provider)
  const configured = id === 'valhalla' ? env.valhallaUrl : env.osrmUrl
  const publicUrl = id === 'valhalla' ? PUBLIC_VALHALLA_URL : ''
  const baseUrl = resolvedUrl(configured, publicUrl, env)
  const link = transport(env, baseUrl)
  if (!link) {
    if (liveBackend(env) && env.approximatePilotRouting) return new MockRouter()
    if (liveBackend(env)) {
      throw new Error(
        id === 'valhalla'
          ? 'Routing is not configured. Set VITE_VALHALLA_URL, or opt in to public OSM for a labeled pilot.'
          : 'Routing is not configured. Set VITE_OSRM_URL.',
      )
    }
    return new MockRouter()
  }
  return id === 'valhalla' ? valhallaRouter(link) : osrmRouter(link)
}

/**
 * The operator's geocoder.
 * Same URL and public-OSM rule as the router. Photon is the default.
 */
export function createGeocoder(env: MapsEnv = mapsEnv(), provider: string = operator.maps.search): Geocoder {
  const id = assertKnownGeocoder(provider)
  const configured = id === 'photon' ? env.photonUrl : env.peliasUrl
  const publicUrl = id === 'photon' ? PUBLIC_PHOTON_URL : ''
  const baseUrl = resolvedUrl(configured, publicUrl, env)
  const link = transport(env, baseUrl)
  if (!link) {
    if (liveBackend(env)) {
      throw new Error(
        id === 'photon'
          ? 'Address search is not configured. Set VITE_PHOTON_URL, or opt in to public OSM for a labeled pilot.'
          : 'Address search is not configured. Set VITE_PELIAS_URL.',
      )
    }
    return new MockGeocoder()
  }
  return id === 'photon' ? photonGeocoder(link) : peliasGeocoder(link)
}
