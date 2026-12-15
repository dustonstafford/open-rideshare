import type { MapVendor } from './registry'

/**
 * License and cache rules for shipped adapters and for providers this
 * repository deliberately does not ship.
 * Terms were checked on 2026-12-15 unless a row names an older edition.
 * They change. Read the linked page before relying on a row.
 * This is not legal advice.
 */
export interface LicenseRow {
  id: string
  family: 'map' | 'router' | 'geocoder'
  shipped: boolean
  /** Which map may show this provider's results. `any` means no vendor lock in the row. */
  requiresMap: 'any' | 'google' | 'mapbox'
  storeResults: 'allowed' | 'limited' | 'forbidden'
  /** Whole days, when storage is limited. Null when the row does not name a day cap. */
  maxDays: number | null
  termsUrl: string
  note: string
  mapWarning: string
  cacheWarning: string
}

const googleMapsTerms = 'https://cloud.google.com/maps-platform/terms/maps-service-terms'
const mapboxTerms = 'https://www.mapbox.com/legal/product-terms'
const osmCopyright = 'https://www.openstreetmap.org/copyright'

export const licenseRows: readonly LicenseRow[] = [
  {
    id: 'openfreemap',
    family: 'map',
    shipped: true,
    requiresMap: 'any',
    storeResults: 'allowed',
    maxDays: null,
    termsUrl: 'https://openfreemap.org/tos/',
    note: 'Public tiles need no key. Terms read 2026-12-15 (page dated 2026-11-24) allow an offline download of at most 3,000 tiles and 50 MB, with at most 4 parallel requests and a User-Agent that names the app. Attribute OpenStreetMap. The booking map does not bulk-download tiles.',
    mapWarning: '',
    cacheWarning: '',
  },
  {
    id: 'protomaps',
    family: 'map',
    shipped: true,
    requiresMap: 'any',
    storeResults: 'allowed',
    maxDays: null,
    termsUrl: osmCopyright,
    note: 'Self-hosted Protomaps or PMTiles. The style JSON URL is VITE_MAP_LIGHT_STYLE_URL and VITE_MAP_DARK_STYLE_URL. Do not put that URL in operator.config.ts. Attribute OpenStreetMap. The PMTiles spec is public domain or CC0, and the reference code is BSD-3-Clause.',
    mapWarning: '',
    cacheWarning: '',
  },
  {
    id: 'maptiler',
    family: 'map',
    shipped: true,
    requiresMap: 'any',
    storeResults: 'allowed',
    maxDays: null,
    termsUrl: 'https://www.maptiler.com/terms/',
    note: 'Keyed MapLibre style. The style URL stays in VITE_MAP_LIGHT_STYLE_URL and VITE_MAP_DARK_STYLE_URL. A publishable key inside that URL is visible in the browser. The wizard may also store MAPTILER_API_KEY in .env. The rider app does not read that name. Read MapTiler’s terms before you publish. This row does not quote a clause.',
    mapWarning: '',
    cacheWarning: '',
  },
  {
    id: 'stadia',
    family: 'map',
    shipped: true,
    requiresMap: 'any',
    storeResults: 'allowed',
    maxDays: null,
    termsUrl: 'https://stadiamaps.com/terms-of-service/',
    note: 'Keyed MapLibre style. The style URL stays in the environment, not in operator.config.ts. The wizard may store STADIA_API_KEY in .env. The rider app does not read that name. Stadia routing is a different product and is not registered. Read Stadia’s terms. This row does not quote a clause.',
    mapWarning: '',
    cacheWarning: '',
  },
  {
    id: 'style-url',
    family: 'map',
    shipped: true,
    requiresMap: 'any',
    storeResults: 'allowed',
    maxDays: null,
    termsUrl: osmCopyright,
    note: 'The same style-URL adapter as protomaps, maptiler, and stadia. The setup wizard writes those three ids. style-url is the hand-edited id for any other MapLibre style JSON URL. Do not put the URL in operator.config.ts. A Mapbox or Google style is not this id. Those adapters are not shipped.',
    mapWarning: '',
    cacheWarning: '',
  },
  {
    id: 'valhalla',
    family: 'router',
    shipped: true,
    requiresMap: 'any',
    storeResults: 'allowed',
    maxDays: null,
    termsUrl: 'https://github.com/valhalla/valhalla/blob/master/COPYING',
    note: 'Self-hosted. MIT engine on an OpenStreetMap extract the operator loads. Attribute OpenStreetMap when a route is shown. The public demo server is not a production endpoint.',
    mapWarning: '',
    cacheWarning: '',
  },
  {
    id: 'osrm',
    family: 'router',
    shipped: true,
    requiresMap: 'any',
    storeResults: 'allowed',
    maxDays: null,
    termsUrl: 'https://github.com/Project-OSRM/osrm-backend/blob/master/LICENSE.TXT',
    note: 'Self-hosted. BSD-2-Clause engine. It does not store Valhalla’s weekly speed profile. Attribute OpenStreetMap when a route is shown. The public demo server is not a production endpoint.',
    mapWarning: '',
    cacheWarning: '',
  },
  {
    id: 'photon',
    family: 'geocoder',
    shipped: true,
    requiresMap: 'any',
    storeResults: 'allowed',
    maxDays: null,
    termsUrl: 'https://github.com/komoot/photon/blob/master/LICENSE',
    note: 'Self-hosted. Apache-2.0. Built from OpenStreetMap, so attribute OpenStreetMap on a search result shown to a rider. A public demo geocoder is not the production service.',
    mapWarning: '',
    cacheWarning: '',
  },
  {
    id: 'pelias',
    family: 'geocoder',
    shipped: true,
    requiresMap: 'any',
    storeResults: 'allowed',
    maxDays: null,
    termsUrl: 'https://github.com/pelias/pelias/blob/master/LICENSE',
    note: 'Self-hosted Pelias is MIT. A hosted Pelias such as Geocode Earth uses a key. That key stays on the server and is added by maps-proxy. Do not put it in the browser bundle. Follow the host’s own terms when you are not running Pelias yourself.',
    mapWarning: '',
    cacheWarning: '',
  },
  {
    id: 'nominatim',
    family: 'geocoder',
    shipped: false,
    requiresMap: 'any',
    storeResults: 'allowed',
    maxDays: null,
    termsUrl: 'https://github.com/osm-search/Nominatim',
    note: 'Community extension. Nominatim’s Python source is GPL-3.0 or later, so it may run only as a separate process the operator starts. The app may call it over HTTP. It is not linked into this build. Do not point production at the public Nominatim demo.',
    mapWarning: '',
    cacheWarning: '',
  },
  {
    id: 'graphhopper',
    family: 'router',
    shipped: false,
    requiresMap: 'any',
    storeResults: 'allowed',
    maxDays: null,
    termsUrl: 'https://github.com/graphhopper/graphhopper/blob/master/README.md',
    note: 'Community extension. The open-source engine is Apache-2.0. It does not store Valhalla’s weekly speed profile. GraphHopper’s hosted traffic product is commercial and is not this adapter.',
    mapWarning: '',
    cacheWarning: '',
  },
  {
    id: 'google-routes',
    family: 'router',
    shipped: false,
    requiresMap: 'google',
    storeResults: 'limited',
    maxDays: 30,
    termsUrl: googleMapsTerms,
    note: 'Not shipped. Service Specific Terms section 20.2, read 2026-12-15: do not use Routes API content with a non-Google map. Section 20.3: latitude and longitude may be cached for 30 consecutive days and then must be deleted.',
    mapWarning:
      'Google Routes API results must not be used with a non-Google map (Google Maps Platform Service Specific Terms, section 20.2, read 2026-12-15). This build does not ship a Google adapter.',
    cacheWarning:
      'Google Routes API latitude and longitude may be cached for 30 consecutive days and then must be deleted (section 20.3, read 2026-12-15). A receipt that keeps that route longer conflicts with this term.',
  },
  {
    id: 'google-geocoding',
    family: 'geocoder',
    shipped: false,
    requiresMap: 'google',
    storeResults: 'limited',
    maxDays: 30,
    termsUrl: googleMapsTerms,
    note: 'Not shipped. Section 6.2, read 2026-12-15: do not use Geocoding API content with a non-Google map. Section 6.3.1: latitude and longitude may be cached for 30 consecutive days and then must be deleted. The general terms also forbid using Google Maps Core Services with a non-Google map (https://cloud.google.com/maps-platform/terms, section 3.2.3(e)).',
    mapWarning:
      'Google Geocoding API results must not be used with a non-Google map (section 6.2, read 2026-12-15). This build does not ship a Google adapter.',
    cacheWarning:
      'Google Geocoding API latitude and longitude may be cached for 30 consecutive days and then must be deleted (section 6.3.1, read 2026-12-15).',
  },
  {
    id: 'mapbox-directions',
    family: 'router',
    shipped: false,
    requiresMap: 'mapbox',
    storeResults: 'forbidden',
    maxDays: null,
    termsUrl: mapboxTerms,
    note: 'Not shipped. Mapbox Product Terms dated 2026-10-20, clause 2.10.1, as cited in docs/design/ROUTING.md and still the edition linked from the product-terms page on 2026-12-15: do not export, download, cache, or store Navigation API results. Those terms do not grant a clear right to draw a stored Mapbox route on a non-Mapbox map.',
    mapWarning:
      'Mapbox navigation results are not cleared for display on a non-Mapbox map. This build does not ship a Mapbox adapter. See the Mapbox Product Terms (20 October 2026) and docs/MAPS.md.',
    cacheWarning:
      'Mapbox Product Terms (20 October 2026) clause 2.10.1 forbid exporting, downloading, caching, or storing Navigation API results. A stored fare route conflicts with that clause.',
  },
  {
    id: 'mapbox-geocoding',
    family: 'geocoder',
    shipped: false,
    requiresMap: 'mapbox',
    storeResults: 'forbidden',
    maxDays: null,
    termsUrl: 'https://www.mapbox.com/pricing',
    note: 'Not shipped. Temporary Geocoding API results cannot be stored or cached (Mapbox pricing, read 2026-12-15). Permanent geocoding is a separate paid API. This project does not treat a non-Mapbox map as a permitted place to show those results.',
    mapWarning:
      'Mapbox geocoding results are not cleared for display on a non-Mapbox map. This build does not ship a Mapbox adapter.',
    cacheWarning:
      'Mapbox temporary geocoding results cannot be stored or cached (Mapbox pricing, read 2026-12-15). Permanent geocoding is a separate paid API.',
  },
]

const byId = new Map<string, LicenseRow>(licenseRows.map((row) => [row.id, row]))

export function licenseRow(id: string): LicenseRow {
  const row = byId.get(id)
  if (!row) throw new Error(`No license row for "${id}".`)
  return row
}

export interface LicenseChoice {
  map: string
  mapVendor: MapVendor
  router: string
  geocoder: string
}

const vendorSet = new Set<string>(['osm', 'mapbox', 'google', 'other'])

/**
 * openfreemap and protomaps are OpenStreetMap tiles.
 * style-url uses mapVendor so a test can describe a Google or Mapbox style.
 * The config file has no vendor field. A style-url build is treated as other.
 */
export function effectiveMapVendor(choice: LicenseChoice): MapVendor {
  if (choice.map === 'openfreemap' || choice.map === 'protomaps') return 'osm'
  if (choice.map === 'mapbox') return 'mapbox'
  if (choice.map === 'google') return 'google'
  if (choice.map === 'style-url' && vendorSet.has(choice.mapVendor)) return choice.mapVendor
  return 'other'
}

/**
 * Warnings for the selected combination. An empty list means the shipped
 * defaults, which are OpenStreetMap data on an OpenStreetMap map.
 * Google or Mapbox ids are not registered, so the build fails before this
 * runs. Call it yourself when adding one of those adapters.
 */
export function licenseWarnings(choice: LicenseChoice): string[] {
  const mapVendor = effectiveMapVendor(choice)
  const warnings: string[] = []
  for (const id of [choice.router, choice.geocoder]) {
    const row = byId.get(id)
    if (!row) continue
    if (row.requiresMap !== 'any' && row.requiresMap !== mapVendor && row.mapWarning) {
      warnings.push(row.mapWarning)
    }
    if (row.storeResults !== 'allowed' && row.cacheWarning) warnings.push(row.cacheWarning)
  }
  return warnings
}
