import {
  DEMO_KEYS,
  DEMO_OPERATORS,
  DEMO_RATES,
  DISCOVERY_PATH,
  OperatorProtocolServer,
  PROTOCOL_VERSION,
  coarsenPoint,
  operatorInRange,
  parseDiscovery,
  parseQuote,
  rankQuotes,
  verifyDocument,
  type RankedQuote,
} from '@open-rideshare/operator-protocol'
import { operator } from '../../operator.config'
import type { Place } from '../data/types'

const DEMO_SERVERS = [
  { discovery: DEMO_OPERATORS.home, key: DEMO_KEYS.home.privateKey, rates: DEMO_RATES.home, home: true },
  { discovery: DEMO_OPERATORS.harbor, key: DEMO_KEYS.harbor.privateKey, rates: DEMO_RATES.harbor, home: false },
  { discovery: DEMO_OPERATORS.mesa, key: DEMO_KEYS.mesa.privateKey, rates: DEMO_RATES.mesa, home: false },
  { discovery: DEMO_OPERATORS.dune, key: DEMO_KEYS.dune.privateKey, rates: DEMO_RATES.dune, home: false },
] as const

export interface CompareTrip {
  pickup: Place
  dropoff: Place
}

/**
 * Demo quotes are signed locally. A live build fetches each operator's public
 * quote URL. Neither path sends a rider id, name, phone, or exact address.
 */
export async function compareOperatorQuotes(trip: CompareTrip): Promise<RankedQuote[]> {
  const pickup = coarsenPoint({ lat: trip.pickup.lat, lng: trip.pickup.lng })
  const dropoff = coarsenPoint({ lat: trip.dropoff.lat, lng: trip.dropoff.lng })
  if (operator.competition.peerDiscoveryUrls.length === 0) {
    return compareDemoQuotes(pickup, dropoff)
  }
  return compareLiveQuotes(pickup, dropoff)
}

async function compareDemoQuotes(
  pickup: { lat: number; lng: number },
  dropoff: { lat: number; lng: number },
): Promise<RankedQuote[]> {
  const quotes: Array<RankedQuote> = []

  for (const row of DEMO_SERVERS) {
    const discovery = parseDiscovery(await signDiscovery(row.discovery, row.key))
    if (!(await verifyDocument(discovery, discovery.signingPublicKey))) continue
    if (!operatorInRange(discovery, pickup)) continue
    const server = new OperatorProtocolServer({
      discovery: row.discovery,
      privateKeyPkcs8: row.key,
      rates: row.rates,
    })
    const quote = parseQuote(
      await server.quote({
        version: 1,
        pickup,
        dropoff,
        region: operator.region,
        seats: null,
        wheelchairAccessibleOnly: false,
      }),
    )
    if (!(await verifyDocument(quote, discovery.signingPublicKey))) continue
    quotes.push({
      ...quote,
      home: row.discovery.operatorId === operator.competition.operatorId,
      operatorName: discovery.name,
      handoffUrl: discovery.handoffUrl,
      bestMatch: false,
    })
  }

  return rankQuotes(quotes)
}

async function compareLiveQuotes(
  pickup: { lat: number; lng: number },
  dropoff: { lat: number; lng: number },
): Promise<RankedQuote[]> {
  const homeUrl =
    operator.competition.discoveryUrl.trim() || `https://${operator.domain}${DISCOVERY_PATH}`
  const urls = [homeUrl, ...operator.competition.peerDiscoveryUrls]
  const quotes: RankedQuote[] = []
  for (const discoveryUrl of urls) {
    const row = await quoteFromDiscovery(discoveryUrl, pickup, dropoff, discoveryUrl === homeUrl)
    if (row) quotes.push(row)
  }
  return rankQuotes(quotes)
}

async function quoteFromDiscovery(
  discoveryUrl: string,
  pickup: { lat: number; lng: number },
  dropoff: { lat: number; lng: number },
  home: boolean,
): Promise<RankedQuote | null> {
  const discovery = parseDiscovery(await fetchPublicJson(discoveryUrl))
  if (!(await verifyDocument(discovery, discovery.signingPublicKey))) return null
  if (!operatorInRange(discovery, pickup)) return null
  const quoteUrl = new URL(discovery.quoteUrl)
  quoteUrl.searchParams.set('version', String(PROTOCOL_VERSION))
  quoteUrl.searchParams.set('pickupLat', String(pickup.lat))
  quoteUrl.searchParams.set('pickupLng', String(pickup.lng))
  quoteUrl.searchParams.set('dropoffLat', String(dropoff.lat))
  quoteUrl.searchParams.set('dropoffLng', String(dropoff.lng))
  quoteUrl.searchParams.set('region', operator.region)
  const quote = parseQuote(await fetchPublicJson(quoteUrl.toString()))
  if (quote.operatorId !== discovery.operatorId) return null
  if (!(await verifyDocument(quote, discovery.signingPublicKey))) return null
  return {
    ...quote,
    home: home || discovery.operatorId === operator.competition.operatorId,
    operatorName: discovery.name,
    handoffUrl: discovery.handoffUrl,
    bestMatch: false,
  }
}

async function fetchPublicJson(href: string): Promise<unknown> {
  const url = new URL(href)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('A public operator URL must be http or https')
  }
  const response = await fetch(url.toString(), {
    method: 'GET',
    credentials: 'omit',
    headers: { accept: 'application/json' },
  })
  if (response.status === 429) throw new Error('Too many quote requests. Try again shortly.')
  if (!response.ok) throw new Error('An operator quote failed.')
  return response.json() as Promise<unknown>
}

async function signDiscovery(
  discovery: (typeof DEMO_OPERATORS)[keyof typeof DEMO_OPERATORS],
  privateKey: string,
) {
  const server = new OperatorProtocolServer({
    discovery,
    privateKeyPkcs8: privateKey,
    rates: DEMO_RATES.home,
  })
  return server.discoveryDocument()
}

export function formatShare(bps: number): string {
  const tenths = Math.round(bps / 10)
  return `${Math.floor(tenths / 10)}.${tenths % 10}%`
}
