/**
 * Map, routing, and address-search choices.
 *
 * A later change builds the adapters. This wizard only records ids.
 * `loadMapsRegistry` is the seam to replace. Do not import that future
 * package from here, and do not call a tile, routing, or search service.
 *
 * API keys are not part of this registry. They belong in the operator's .env.
 */
export type MapVendor = '' | 'mapbox' | 'google' | 'stadia' | 'maptiler'

export interface MapProviderChoice {
  id: string
  label: string
  /** Vendor family for the display-license check. Empty for OpenStreetMap or an operator-hosted service. */
  vendor: MapVendor
  needsKey: boolean
  /** .env name. Empty when needsKey is false. */
  secretEnv: string
  note: string
}

export interface MapsRegistry {
  tiles(): readonly MapProviderChoice[]
  routing(): readonly MapProviderChoice[]
  search(): readonly MapProviderChoice[]
}

export const DEFAULT_TILES = 'openfreemap'
export const DEFAULT_ROUTING = 'valhalla'
export const DEFAULT_SEARCH = 'photon'

export const MAP_SECRET_ENV = ['MAPTILER_API_KEY', 'STADIA_API_KEY', 'MAPBOX_ACCESS_TOKEN', 'GOOGLE_MAPS_API_KEY'] as const

const TILES: MapProviderChoice[] = [
  { id: 'openfreemap', label: 'OpenFreeMap', vendor: '', needsKey: false, secretEnv: '', note: 'Default. OpenStreetMap tiles, no API key.' },
  { id: 'protomaps', label: 'Self-hosted Protomaps', vendor: '', needsKey: false, secretEnv: '', note: 'PMTiles you host. No API key. Style URLs stay as they are until adapters land.' },
  { id: 'maptiler', label: 'MapTiler', vendor: 'maptiler', needsKey: true, secretEnv: 'MAPTILER_API_KEY', note: 'Hosted tiles. The key stays in .env.' },
  { id: 'stadia', label: 'Stadia', vendor: 'stadia', needsKey: true, secretEnv: 'STADIA_API_KEY', note: 'Hosted tiles. The key stays in .env. Read Stadia’s terms before mixing it with another service.' },
  { id: 'mapbox', label: 'Mapbox', vendor: 'mapbox', needsKey: true, secretEnv: 'MAPBOX_ACCESS_TOKEN', note: 'Hosted tiles. The token stays in .env.' },
]

const ROUTING: MapProviderChoice[] = [
  { id: 'valhalla', label: 'Self-hosted Valhalla', vendor: '', needsKey: false, secretEnv: '', note: 'Default. You run Valhalla. No API key in this step.' },
  { id: 'osrm', label: 'Self-hosted OSRM', vendor: '', needsKey: false, secretEnv: '', note: 'You run OSRM. It does not store a weekly speed profile. No API key.' },
  { id: 'graphhopper', label: 'Self-hosted GraphHopper', vendor: '', needsKey: false, secretEnv: '', note: 'The open-source engine you run. Hosted traffic is a separate product. No API key.' },
  { id: 'stadia', label: 'Stadia', vendor: 'stadia', needsKey: true, secretEnv: 'STADIA_API_KEY', note: 'Hosted routing. The key stays in .env.' },
  { id: 'mapbox', label: 'Mapbox', vendor: 'mapbox', needsKey: true, secretEnv: 'MAPBOX_ACCESS_TOKEN', note: 'Hosted routing. The token stays in .env.' },
  { id: 'google', label: 'Google', vendor: 'google', needsKey: true, secretEnv: 'GOOGLE_MAPS_API_KEY', note: 'Hosted routing. The key stays in .env. Google results cannot be drawn on a non-Google map.' },
]

const SEARCH: MapProviderChoice[] = [
  { id: 'photon', label: 'Photon', vendor: '', needsKey: false, secretEnv: '', note: 'Default address search. OpenStreetMap data, no API key.' },
  { id: 'nominatim', label: 'Nominatim', vendor: '', needsKey: false, secretEnv: '', note: 'The other OpenStreetMap search option. It is GPL and runs only as a separate process.' },
  { id: 'pelias', label: 'Pelias', vendor: '', needsKey: false, secretEnv: '', note: 'Self-hosted address search. No API key in this step.' },
  { id: 'mapbox', label: 'Mapbox', vendor: 'mapbox', needsKey: true, secretEnv: 'MAPBOX_ACCESS_TOKEN', note: 'Hosted search. The token stays in .env.' },
  { id: 'google', label: 'Google', vendor: 'google', needsKey: true, secretEnv: 'GOOGLE_MAPS_API_KEY', note: 'Hosted search. The key stays in .env. Google results cannot be drawn on a non-Google map.' },
]

export function loadMapsRegistry(): MapsRegistry {
  return {
    tiles: () => TILES,
    routing: () => ROUTING,
    search: () => SEARCH,
  }
}

export function findMapProvider(role: 'tiles' | 'routing' | 'search', id: string, registry: MapsRegistry = loadMapsRegistry()): MapProviderChoice | undefined {
  return registry[role]().find((provider) => provider.id === id)
}

/** One entry per .env name. Mapbox tiles and Mapbox routing share one token. */
export function requiredMapSecrets(input: { tiles: string; routing: string; search: string }, registry: MapsRegistry = loadMapsRegistry()): MapProviderChoice[] {
  const selected = [
    findMapProvider('tiles', input.tiles, registry),
    findMapProvider('routing', input.routing, registry),
    findMapProvider('search', input.search, registry),
  ].filter((provider): provider is MapProviderChoice => Boolean(provider?.needsKey && provider.secretEnv))
  const byEnv = new Map<string, MapProviderChoice>()
  for (const provider of selected) byEnv.set(provider.secretEnv, provider)
  return [...byEnv.values()]
}

/**
 * Google results cannot be shown with a non-Google map. This list has no
 * Google tiles, so any Google routing or search warns.
 * Mapbox routing or search warns unless the tiles are Mapbox too.
 * The warning does not block the save. This is not legal advice.
 */
/** Null when the pasted key can be stored. The message never includes the key. */
export function mapKeyError(secretEnv: string, value: string): string | null {
  if (value.length < 8) return 'That key is too short to store.'
  if (value.length > 500) return 'That key is too long to store.'
  if (secretEnv === 'MAPBOX_ACCESS_TOKEN') {
    return /[ps]k\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(value) ? null : 'A Mapbox token starts with pk. or sk. It was not saved.'
  }
  if (secretEnv === 'GOOGLE_MAPS_API_KEY') {
    return /^AIza[0-9A-Za-z_-]{20,}$/.test(value) ? null : 'A Google Maps key starts with AIza. It was not saved.'
  }
  if (/sk_(?:test|live)_|rk_(?:test|live)_|whsec_|sb_secret_|sbp_|ghp_|gho_|github_pat_/.test(value)) {
    return 'That value looks like a different secret. It was not saved.'
  }
  return null
}

export function licenseWarnings(input: { tiles: string; routing: string; search: string }, registry: MapsRegistry = loadMapsRegistry()): string[] {
  const tiles = findMapProvider('tiles', input.tiles, registry)
  const routing = findMapProvider('routing', input.routing, registry)
  const search = findMapProvider('search', input.search, registry)
  const warnings: string[] = []
  if (routing?.vendor === 'google' || search?.vendor === 'google') {
    warnings.push('Google routing or address results cannot be shown on a non-Google map. This step has no Google tiles. The routing note treats that combination as forbidden. This is not legal advice.')
  }
  const mapboxData = routing?.vendor === 'mapbox' || search?.vendor === 'mapbox'
  if (mapboxData && tiles?.vendor !== 'mapbox') {
    warnings.push('Mapbox routing or address results are selected with a map that is not Mapbox. Use a Mapbox map, or pick another provider. This is not legal advice.')
  }
  return warnings
}
