/**
 * Stable provider ids. The setup wizard writes these strings into
 * apps/web/operator.config.ts. Do not rename a registered id.
 *
 * The setup wizard writes maps.tiles, maps.routing, and maps.search.
 * Tiles: openfreemap (default), protomaps, maptiler, stadia, style-url.
 * protomaps, maptiler, stadia, and style-url are one style-URL adapter.
 * Routing: valhalla (default), osrm.
 * Address search: photon (default), pelias.
 *
 * Not registered, on purpose: nominatim, graphhopper, google-routes,
 * google-geocoding, mapbox-directions, mapbox-geocoding.
 * Selecting one fails the build until an adapter is added and registered.
 */

export const mapProviderIds = ['openfreemap', 'protomaps', 'maptiler', 'stadia', 'style-url'] as const
export type MapProviderId = (typeof mapProviderIds)[number]

export const routerIds = ['valhalla', 'osrm'] as const
export type RouterId = (typeof routerIds)[number]

export const geocoderIds = ['photon', 'pelias'] as const
export type GeocoderId = (typeof geocoderIds)[number]

export const mapVendors = ['osm', 'mapbox', 'google', 'other'] as const
export type MapVendor = (typeof mapVendors)[number]

const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function assertUnique(ids: readonly string[], label: string): void {
  if (new Set(ids).size !== ids.length) {
    throw new Error(`A ${label} id is registered more than once.`)
  }
  for (const id of ids) {
    if (!idPattern.test(id)) {
      throw new Error(`Provider id "${id}" must be lowercase words separated by hyphens.`)
    }
  }
}

assertUnique(mapProviderIds, 'map provider')
assertUnique(routerIds, 'router')
assertUnique(geocoderIds, 'geocoder')

function assertId(kind: string, field: string, id: string | undefined, known: readonly string[]): string {
  const trimmed = id?.trim() ?? ''
  if (!trimmed) {
    throw new Error(
      `operator.${field} is missing. Set it in apps/web/operator.config.ts to a registered id (${known.join(', ')}). There is no default.`,
    )
  }
  if (!known.includes(trimmed)) {
    throw new Error(
      `Unknown ${kind} "${trimmed}". Registered ids: ${known.join(', ')}. Add an adapter under apps/web/src/maps and register it in apps/web/src/maps/registry.ts, or choose a registered id in operator.config.ts.`,
    )
  }
  return trimmed
}

export function assertKnownMap(id: string | undefined): MapProviderId {
  return assertId('map provider', 'maps.tiles', id, mapProviderIds) as MapProviderId
}

export function assertKnownRouter(id: string | undefined): RouterId {
  return assertId('router', 'maps.routing', id, routerIds) as RouterId
}

export function assertKnownGeocoder(id: string | undefined): GeocoderId {
  return assertId('geocoder', 'maps.search', id, geocoderIds) as GeocoderId
}
