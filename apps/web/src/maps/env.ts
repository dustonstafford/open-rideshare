/**
 * Operator endpoints and publishable style URLs.
 * Server secrets (a Pelias key, a gateway secret, a Google or Mapbox secret)
 * are not read here. The browser bundle cannot see them.
 * The edge function in supabase/functions/maps-proxy reads those.
 */

import { operator } from '../../operator.config'

export interface MapsEnvInput {
  demo?: string
  publicOsm?: string
  proxy?: string
  proxyUrl?: string
  valhallaUrl?: string
  osrmUrl?: string
  photonUrl?: string
  peliasUrl?: string
  lightStyleUrl?: string
  darkStyleUrl?: string
  supabaseUrl?: string
  supabaseAnonKey?: string
  approximatePilotRouting?: string
  fetchImpl?: typeof fetch
}

export interface MapsEnv {
  demo: boolean
  publicOsm: boolean
  proxy: boolean
  proxyUrl: string
  valhallaUrl: string
  osrmUrl: string
  photonUrl: string
  peliasUrl: string
  lightStyleUrl: string
  darkStyleUrl: string
  supabaseUrl: string
  supabaseAnonKey: string
  approximatePilotRouting: boolean
  fetchImpl?: typeof fetch
}

function trim(value: string | undefined): string {
  return (value ?? '').trim()
}

export function mapsEnv(
  input?: MapsEnvInput,
  file: { supabaseUrl: string; supabaseAnonKey: string } = operator.auth,
): MapsEnv {
  const source: MapsEnvInput = input ?? {
    demo: import.meta.env.VITE_DEMO,
    publicOsm: import.meta.env.VITE_PUBLIC_OSM,
    proxy: import.meta.env.VITE_MAPS_PROXY,
    proxyUrl: import.meta.env.VITE_MAPS_PROXY_URL,
    valhallaUrl: import.meta.env.VITE_VALHALLA_URL,
    osrmUrl: import.meta.env.VITE_OSRM_URL,
    photonUrl: import.meta.env.VITE_PHOTON_URL,
    peliasUrl: import.meta.env.VITE_PELIAS_URL,
    lightStyleUrl: import.meta.env.VITE_MAP_LIGHT_STYLE_URL,
    darkStyleUrl: import.meta.env.VITE_MAP_DARK_STYLE_URL,
    supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
    supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    approximatePilotRouting: import.meta.env.VITE_APPROXIMATE_PILOT_ROUTING,
  }
  return {
    demo: trim(source.demo) === 'true',
    publicOsm: trim(source.publicOsm) === 'true',
    proxy: trim(source.proxy) === 'true',
    proxyUrl: trim(source.proxyUrl),
    valhallaUrl: trim(source.valhallaUrl),
    osrmUrl: trim(source.osrmUrl),
    photonUrl: trim(source.photonUrl),
    peliasUrl: trim(source.peliasUrl),
    lightStyleUrl: trim(source.lightStyleUrl),
    darkStyleUrl: trim(source.darkStyleUrl),
    supabaseUrl: trim(source.supabaseUrl) || trim(file.supabaseUrl),
    supabaseAnonKey: trim(source.supabaseAnonKey) || trim(file.supabaseAnonKey),
    approximatePilotRouting: trim(source.approximatePilotRouting) === 'true',
    fetchImpl: source.fetchImpl,
  }
}

export function emptyMapsEnv(partial: Partial<MapsEnv> = {}): MapsEnv {
  return {
    demo: false,
    publicOsm: false,
    proxy: false,
    proxyUrl: '',
    valhallaUrl: '',
    osrmUrl: '',
    photonUrl: '',
    peliasUrl: '',
    lightStyleUrl: '',
    darkStyleUrl: '',
    supabaseUrl: '',
    supabaseAnonKey: '',
    approximatePilotRouting: false,
    ...partial,
  }
}
