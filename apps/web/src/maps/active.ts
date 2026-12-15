import { operator } from '../../operator.config'
import { licenseWarnings } from './licenses'
import { assertKnownGeocoder, assertKnownMap, assertKnownRouter } from './registry'

/** Fail fast when an id in operator.config.ts is not registered. */
export const activeMap = assertKnownMap(operator.maps.tiles)
export const activeRouter = assertKnownRouter(operator.maps.routing)
export const activeGeocoder = assertKnownGeocoder(operator.maps.search)

export const activeLicenseWarnings = licenseWarnings({
  map: operator.maps.tiles,
  mapVendor: 'osm',
  router: operator.maps.routing,
  geocoder: operator.maps.search,
})

for (const warning of activeLicenseWarnings) {
  console.warn(warning)
}
