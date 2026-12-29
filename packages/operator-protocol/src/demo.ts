import type { OperatorDiscovery } from './discovery.js'
import { PROTOCOL_NAME, PROTOCOL_VERSION } from './version.js'

/** Demo-only keys. A real operator keeps the private key on the server. */
export const DEMO_KEYS = {
  home: {
    publicKey: 'MCowBQYDK2VwAyEAmHkj8llltFsra08tZfgGLzEKxUzltFeLAk3XmeU6ULE=',
    privateKey: 'MC4CAQAwBQYDK2VwBCIEIMy4WWhnWegVBzFeoY+luvco5bdrsL5tKh/l4AtJ9B2m',
  },
  harbor: {
    publicKey: 'MCowBQYDK2VwAyEAqnLuRYYrtJZ67rYpWuvAW5zvbGj55CceY8DTtrA0apA=',
    privateKey: 'MC4CAQAwBQYDK2VwBCIEIFxzLyQmaH4V48M+yTVMtBr+mrCauX6V3MRN1NmRIbNa',
  },
  mesa: {
    publicKey: 'MCowBQYDK2VwAyEAVAxWBzGcNMCeGrd6RG2lomhf2tPvfY2FT6fer7kKRWQ=',
    privateKey: 'MC4CAQAwBQYDK2VwBCIEIOynUZQSjH0O6Gk1fR61O14XWu9cqTDu2XDsWL//xgjg',
  },
  dune: {
    publicKey: 'MCowBQYDK2VwAyEAaXH05WrXEvMtVnbapubt/DG2zdZpBAujNHPb9IvrFKg=',
    privateKey: 'MC4CAQAwBQYDK2VwBCIEIOYQxJSf1vsA6kkUwzazPGLVLwpBhlpK6OSbgWKsm/KE',
  },
} as const

const SAN_DIEGO = { south: 32.53, west: -117.28, north: 33.05, east: -116.85 }
const LOS_ANGELES = { south: 33.7, west: -118.67, north: 34.34, east: -118.15 }

function discovery(
  partial: Omit<OperatorDiscovery, 'protocol' | 'version' | 'directoryFeeCents' | 'signature' | 'costReportUrl'> & {
    costReportUrl?: string | null
  },
): Omit<OperatorDiscovery, 'signature'> {
  return {
    protocol: PROTOCOL_NAME,
    version: PROTOCOL_VERSION,
    directoryFeeCents: 0,
    costReportUrl: partial.costReportUrl ?? null,
    ...partial,
  }
}

export const DEMO_OPERATORS = {
  home: discovery({
    operatorId: 'open-rideshare',
    name: 'Open Rideshare',
    region: 'us-ca',
    serviceArea: { name: 'San Diego', bounds: SAN_DIEGO },
    quoteUrl: 'https://rides.example.com/v1/public/quote',
    appUrl: 'https://rides.example.com/',
    handoffUrl: 'https://rides.example.com/',
    signingPublicKey: DEMO_KEYS.home.publicKey,
    fees: { humanTripFeeCents: 86, autonomousTripFeeCents: null, marginPpm: 0, currency: 'USD' },
    rating: 4.8,
    reviewCount: 420,
  }),
  harbor: discovery({
    operatorId: 'harbor-coop',
    name: 'Harbor Co-op',
    region: 'us-ca',
    serviceArea: { name: 'San Diego', bounds: SAN_DIEGO },
    quoteUrl: 'https://harbor.example.com/v1/public/quote',
    appUrl: 'https://harbor.example.com/',
    handoffUrl: 'https://harbor.example.com/',
    signingPublicKey: DEMO_KEYS.harbor.publicKey,
    fees: { humanTripFeeCents: 42, autonomousTripFeeCents: 42, marginPpm: 0, currency: 'USD' },
    rating: 4.9,
    reviewCount: 188,
  }),
  mesa: discovery({
    operatorId: 'mesa-local',
    name: 'Mesa Local',
    region: 'us-ca',
    serviceArea: { name: 'San Diego', bounds: SAN_DIEGO },
    quoteUrl: 'https://mesa.example.com/v1/public/quote',
    appUrl: 'https://mesa.example.com/',
    handoffUrl: 'https://mesa.example.com/',
    signingPublicKey: DEMO_KEYS.mesa.publicKey,
    fees: { humanTripFeeCents: 160, autonomousTripFeeCents: 160, marginPpm: 20_000, currency: 'USD' },
    rating: 4.6,
    reviewCount: 96,
  }),
  dune: discovery({
    operatorId: 'dune-la',
    name: 'Dune LA',
    region: 'us-ca',
    serviceArea: { name: 'Los Angeles', bounds: LOS_ANGELES },
    quoteUrl: 'https://dune.example.com/v1/public/quote',
    appUrl: 'https://dune.example.com/',
    handoffUrl: 'https://dune.example.com/',
    signingPublicKey: DEMO_KEYS.dune.publicKey,
    fees: { humanTripFeeCents: 50, autonomousTripFeeCents: 50, marginPpm: 0, currency: 'USD' },
    rating: 4.7,
    reviewCount: 64,
  }),
} as const

export const DEMO_RATES = {
  home: { perMileCents: 92, perMinuteCents: 28, pickupEtaMinutes: 6, rating: 4.8, reviewCount: 420 },
  harbor: { perMileCents: 88, perMinuteCents: 26, pickupEtaMinutes: 8, rating: 4.9, reviewCount: 188 },
  mesa: { perMileCents: 90, perMinuteCents: 27, pickupEtaMinutes: 4, rating: 4.6, reviewCount: 96 },
  dune: { perMileCents: 95, perMinuteCents: 30, pickupEtaMinutes: 7, rating: 4.7, reviewCount: 64 },
} as const
