/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

export {}

declare global {
  interface ImportMetaEnv {
    readonly VITE_DEMO?: string
    /** Explicit opt-in to public FOSSGIS Valhalla and komoot Photon. */
    readonly VITE_PUBLIC_OSM?: string
    readonly VITE_APPROXIMATE_PILOT_ROUTING?: string
    readonly VITE_SUPABASE_URL?: string
    readonly VITE_SUPABASE_ANON_KEY?: string
    readonly VITE_GOOGLE_CLIENT_ID?: string
    /** Public base URL of the operator's Valhalla. Not a secret. */
    readonly VITE_VALHALLA_URL?: string
    /** Public base URL of the operator's OSRM. Not a secret. */
    readonly VITE_OSRM_URL?: string
    /** Public base URL of the operator's Photon. Not a secret. */
    readonly VITE_PHOTON_URL?: string
    /** Public base URL of a self-hosted Pelias. A hosted Pelias key stays server-side. */
    readonly VITE_PELIAS_URL?: string
    /** When "true", route and geocode calls go through the maps-proxy function. */
    readonly VITE_MAPS_PROXY?: string
    /** Browser URL of the maps-proxy function. Not a vendor secret. */
    readonly VITE_MAPS_PROXY_URL?: string
    /** MapLibre style JSON for style-url. May contain a publishable, referrer-restricted key. */
    readonly VITE_MAP_LIGHT_STYLE_URL?: string
    readonly VITE_MAP_DARK_STYLE_URL?: string
  }
  interface Window {
    __MAP_READY?: boolean
  }
}
