/**
 * Operator brand and publish settings for this build.
 * Change this file, then rebuild. The app reads it at build time.
 * Do not put a Stripe secret key, a Supabase service-role key, or a map API key here.
 *
 * Map tiles, routing, and address search are provider ids. The defaults are
 * OpenFreeMap, Valhalla, and Photon. Keys stay in the environment.
 * See docs/MAPS.md. Do not put an API key in this file.
 *
 * Do not add driver-age, vehicle-age, vehicle-year, make, or model limits here.
 * No region can set a vehicle-age limit either. This demo uses us-ca.
 * An unknown or missing region fails the build. There is no default.
 */
import type { GeocoderId, MapProviderId, RouterId } from './src/maps/registry'
import type { RegionId } from './src/regions/registry'

export interface OperatorConfig {
  appName: string
  shortName: string
  description: string
  /**
   * Contributed region for this deployment.
   * The GitHub Pages demo uses us-ca. Use none where no contributed rules apply.
   */
  region: RegionId
  /** Public origin, without a path. Used for links, share URLs, and store listings. */
  domain: string
  /** Custom URL scheme for a native wrapper. */
  urlScheme: string
  logo: string
  icons: {
    favicon: string
    appleTouch: string
    pwa192: string
    pwa512: string
    maskable512: string
  }
  colors: {
    /** Calm accent for buttons, pins, and the active tab. */
    accent: string
    /** Text drawn on top of the accent. */
    onAccent: string
    /** Splash and PWA background. */
    splash: string
  }
  /**
   * Tiles, routing, and address search. The setup wizard writes these ids.
   * Defaults are OpenFreeMap, self-hosted Valhalla, and Photon.
   * Style URLs for protomaps, maptiler, stadia, and style-url stay in the environment.
   * Do not put an API key in this file. See docs/MAPS.md.
   */
  maps: {
    tiles: MapProviderId
    routing: RouterId
    search: GeocoderId
  }
  support: {
    /** Help is hidden until this is true. */
    enabled: boolean
    email: string
    phone: string
    helpUrl: string
  }
  legal: {
    termsUrl: string
    privacyUrl: string
  }
  pwa: {
    display: 'standalone' | 'fullscreen' | 'minimal-ui' | 'browser'
    startUrl: string
    scope: string
  }
  appIds: {
    ios: string
    android: string
  }
  auth: {
    /** Supabase project URL. Empty keeps the local sign-in stand-in. */
    supabaseUrl: string
    /** Supabase anon key only. Never a service-role key. */
    supabaseAnonKey: string
    /** Google OAuth client id owned by this operator. */
    googleClientId: string
    /**
     * Rider and driver sign-in. The operator admin is separate and always
     * uses an authenticator. Email and Google are the defaults.
     * Sign in with Apple is required on iOS when another social login is offered.
     */
    providers: {
      google: boolean
      emailMagicLink: boolean
      apple: boolean
    }
    /**
     * Extra OAuth and magic-link return URLs. The app always allows the site
     * origin, the custom URL scheme, and local Capacitor origins.
     */
    redirectAllowlist: string[]
  }
  /**
   * Native push. Off until the operator sets an HTTPS register URL.
   * The device posts its token there. Provider keys stay on the operator's server.
   */
  push: {
    enabled: boolean
    registerUrl: string
  }
  payments: {
    provider: 'stripe'
    /** Stripe publishable key. Leave empty until Stripe is connected. */
    stripePublishableKey: string
  }
  service: {
    /** Rider standby window. A starting point until measured data replaces it. */
    standbyWindowSeconds: number
    /** Default "pickup under N min" filter. Riders can change it per request. */
    maxPickupMinutes: number
    /** Reviews before a star average replaces the New badge. */
    reviewsBeforeRated: number
    /** When false, the post-ride tip prompt is hidden. */
    tipsEnabled: boolean
    timezone: string
  }
  /** Pickup area name and note. Not a drawn polygon, and not a drop-off limit. */
  serviceArea: {
    name: string
    description: string
    timezone: string
  }
  /**
   * Where the separate operator app is published.
   * subdomain: https://ops.<domain>
   * path: https://<domain><path> on the same site as the rider app.
   */
  ops: {
    placement: 'subdomain' | 'path'
    /** Hostname label in front of domain when placement is subdomain. */
    subdomain: string
    /** Site path when placement is path. A leading slash, no query. */
    path: string
  }
  /**
   * Public competition settings. The signing private key stays on the server.
   * Peer discovery URLs are other operators this app may quote.
   */
  competition: {
    operatorId: string
    /** Empty uses https://<domain>/v1/public/operator when peer discovery URLs are set. */
    discoveryUrl: string
    peerDiscoveryUrls: string[]
  }
  /** Published fee schedule. Integer cents. The public quote repeats these. */
  fees: {
    humanTripFeeCents: number
    autonomousTripFeeCents: number | null
    /** Optional operator margin. 0 to 50_000 ppm. Default 0. Cap is 5%. */
    marginPpm: number
  }
}

export const operator: OperatorConfig = {
  appName: 'Open Rideshare',
  shortName: 'Rideshare',
  description: 'Request a ride. The fare is the cost of the trip.',
  region: 'us-ca',
  domain: 'rides.example.com',
  urlScheme: 'openrideshare',
  logo: '/brand/logo.svg',
  icons: {
    favicon: '/brand/favicon.svg',
    appleTouch: '/brand/icon-192.png',
    pwa192: '/brand/icon-192.png',
    pwa512: '/brand/icon-512.png',
    maskable512: '/brand/icon-maskable-512.png',
  },
  colors: {
    accent: '#1F5FE0',
    onAccent: '#FFFFFF',
    splash: '#12151A',
  },
  maps: {
    tiles: 'openfreemap',
    routing: 'valhalla',
    search: 'photon',
  },
  support: {
    enabled: true,
    email: 'support@example.com',
    phone: '',
    helpUrl: '',
  },
  legal: {
    termsUrl: 'https://example.com/terms',
    privacyUrl: 'https://example.com/privacy',
  },
  pwa: {
    display: 'standalone',
    startUrl: '/',
    scope: '/',
  },
  appIds: {
    ios: 'app.openrideshare.rider',
    android: 'app.openrideshare.rider',
  },
  auth: {
    supabaseUrl: '',
    supabaseAnonKey: '',
    googleClientId: '',
    providers: {
      google: true,
      emailMagicLink: true,
      apple: false,
    },
    redirectAllowlist: [],
  },
  push: {
    enabled: false,
    registerUrl: '',
  },
  payments: {
    provider: 'stripe',
    stripePublishableKey: '',
  },
  service: {
    standbyWindowSeconds: 30,
    maxPickupMinutes: 15,
    reviewsBeforeRated: 5,
    tipsEnabled: true,
    timezone: 'America/Los_Angeles',
  },
  serviceArea: {
    name: '',
    description: '',
    timezone: 'America/Los_Angeles',
  },
  ops: {
    placement: 'subdomain',
    subdomain: 'ops',
    path: '/ops',
  },
  competition: {
    operatorId: 'open-rideshare',
    discoveryUrl: '',
    peerDiscoveryUrls: [],
  },
  fees: {
    humanTripFeeCents: 86,
    autonomousTripFeeCents: null,
    marginPpm: 0,
  },
}

/** Public base path for the operator app. The Pages preview stays at /operator/. */
export function operatorSiteBase(env: { githubPages?: boolean } = {}): string {
  if (env.githubPages) return '/open-rideshare/operator/'
  if (operator.ops.placement === 'path') {
    const path = operator.ops.path.startsWith('/') ? operator.ops.path : `/${operator.ops.path}`
    return path.endsWith('/') ? path : `${path}/`
  }
  return '/'
}
