import { describe, expect, it } from 'vitest'
import { operator } from '../../operator.config'
import { MockGeocoder } from '../data/mock/MockGeocoder'
import { MockRouter } from '../data/mock/MockRouter'
import { createGeocoder, createRouter } from './create'
import { emptyMapsEnv } from './env'
import {
  assertKnownGeocoder,
  assertKnownMap,
  assertKnownRouter,
  geocoderIds,
  mapProviderIds,
  routerIds,
} from './registry'
import { OPENFREEMAP_DARK_STYLE, OPENFREEMAP_LIGHT_STYLE, mapStyleUrl } from './styles'

describe('provider registry', () => {
  it('keeps the wizard ids stable', () => {
    expect(mapProviderIds).toEqual(['openfreemap', 'protomaps', 'maptiler', 'stadia', 'style-url'])
    expect(routerIds).toEqual(['valhalla', 'osrm'])
    expect(geocoderIds).toEqual(['photon', 'pelias'])
    expect(operator.maps.tiles).toBe('openfreemap')
    expect(operator.maps.routing).toBe('valhalla')
    expect(operator.maps.search).toBe('photon')
  })

  it('fails the build for a missing or unknown id and lists the registered ones', () => {
    expect(() => assertKnownMap(undefined)).toThrow(/operator\.maps\.tiles is missing/)
    expect(() => assertKnownMap('mapbox')).toThrow(/Registered ids: openfreemap, protomaps, maptiler, stadia, style-url/)
    expect(() => assertKnownRouter('graphhopper')).toThrow(/valhalla, osrm/)
    expect(() => assertKnownRouter('google')).toThrow(/valhalla, osrm/)
    expect(() => assertKnownGeocoder('nominatim')).toThrow(/photon, pelias/)
    expect(assertKnownMap('protomaps')).toBe('protomaps')
    expect(assertKnownMap('style-url')).toBe('style-url')
  })

  it('keeps the OpenFreeMap demo styles', () => {
    expect(mapStyleUrl(operator.maps.tiles, false)).toBe(OPENFREEMAP_LIGHT_STYLE)
    expect(mapStyleUrl(operator.maps.tiles, true)).toBe(OPENFREEMAP_DARK_STYLE)
    expect(OPENFREEMAP_LIGHT_STYLE).toBe('https://tiles.openfreemap.org/styles/positron')
    expect(OPENFREEMAP_DARK_STYLE).toBe('https://tiles.openfreemap.org/styles/dark')
    expect(() => mapStyleUrl('protomaps', false, { lightStyleUrl: '', darkStyleUrl: '' })).toThrow(
      /VITE_MAP_LIGHT_STYLE_URL/,
    )
    expect(
      mapStyleUrl('stadia', true, {
        lightStyleUrl: 'https://tiles.example/light.json',
        darkStyleUrl: 'https://tiles.example/dark.json',
      }),
    ).toBe('https://tiles.example/dark.json')
  })

  it('uses the in-memory stand-in when no URL is set and public OSM is off', () => {
    expect(createRouter(emptyMapsEnv({ demo: true }))).toBeInstanceOf(MockRouter)
    expect(createRouter(emptyMapsEnv())).toBeInstanceOf(MockRouter)
    expect(() =>
      createRouter(emptyMapsEnv({ supabaseUrl: 'http://supabase.test', supabaseAnonKey: 'anon' })),
    ).toThrow(/VITE_VALHALLA_URL/)
    expect(
      createRouter(emptyMapsEnv({ supabaseUrl: 'http://supabase.test', supabaseAnonKey: 'anon', approximatePilotRouting: true })),
    ).toBeInstanceOf(MockRouter)
    expect(createRouter(emptyMapsEnv({ valhallaUrl: 'http://valhalla.test' }))).not.toBeInstanceOf(MockRouter)
    expect(createGeocoder(emptyMapsEnv({ demo: true }))).toBeInstanceOf(MockGeocoder)
    expect(() => createRouter(emptyMapsEnv({ proxy: true }))).toThrow(/VITE_MAPS_PROXY_URL/)
  })

  it('lets an operator URL win, and uses public OSM only after an explicit opt-in', () => {
    expect(createRouter(emptyMapsEnv({ demo: true, valhallaUrl: 'http://valhalla.test' }))).not.toBeInstanceOf(MockRouter)
    expect(createGeocoder(emptyMapsEnv({ demo: true, photonUrl: 'http://photon.test' }))).not.toBeInstanceOf(MockGeocoder)
    expect(createRouter(emptyMapsEnv({ demo: true, publicOsm: true }))).not.toBeInstanceOf(MockRouter)
    expect(createGeocoder(emptyMapsEnv({ demo: true, publicOsm: true }))).not.toBeInstanceOf(MockGeocoder)
    expect(
      createRouter(emptyMapsEnv({ supabaseUrl: 'http://supabase.test', supabaseAnonKey: 'anon', publicOsm: true })),
    ).not.toBeInstanceOf(MockRouter)
  })
})
