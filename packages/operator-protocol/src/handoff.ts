import { ProtocolError } from './errors.js'
import { coarsenPoint, type LatLng } from './privacy.js'
import { PROTOCOL_VERSION } from './version.js'

export interface HandoffInput {
  handoffUrl: string
  quoteId: string
  pickup: LatLng
  dropoff: LatLng
  region: string
}

const PERSONAL = ['riderId', 'email', 'phone', 'name', 'token', 'session', 'address']

/**
 * Hand the rider to another operator with the coarse trip and the quote id.
 * No rider account, name, phone, or exact address is included.
 */
export function buildHandoffUrl(input: HandoffInput): string {
  let url: URL
  try {
    url = new URL(input.handoffUrl)
  } catch {
    throw new ProtocolError('BAD_HANDOFF', 'handoffUrl must be an absolute URL')
  }
  url.searchParams.set('handoff', '1')
  url.searchParams.set('v', String(PROTOCOL_VERSION))
  url.searchParams.set('quoteId', input.quoteId)
  const pickup = coarsenPoint(input.pickup)
  const dropoff = coarsenPoint(input.dropoff)
  url.searchParams.set('pickupLat', String(pickup.lat))
  url.searchParams.set('pickupLng', String(pickup.lng))
  url.searchParams.set('dropoffLat', String(dropoff.lat))
  url.searchParams.set('dropoffLng', String(dropoff.lng))
  url.searchParams.set('region', input.region)
  for (const key of PERSONAL) url.searchParams.delete(key)
  return url.toString()
}

export function parseHandoff(href: string): HandoffInput | null {
  const url = new URL(href, 'https://rides.local')
  if (url.searchParams.get('handoff') !== '1') return null
  const quoteId = url.searchParams.get('quoteId') ?? ''
  const region = url.searchParams.get('region') ?? 'none'
  const pickup = coarsenPoint({
    lat: Number(url.searchParams.get('pickupLat')),
    lng: Number(url.searchParams.get('pickupLng')),
  })
  const dropoff = coarsenPoint({
    lat: Number(url.searchParams.get('dropoffLat')),
    lng: Number(url.searchParams.get('dropoffLng')),
  })
  if (!quoteId) {
    throw new ProtocolError('BAD_HANDOFF', 'handoff is missing the coarse trip')
  }
  for (const key of PERSONAL) {
    if (url.searchParams.has(key)) throw new ProtocolError('PERSONAL_DATA', 'handoff must not carry rider personal data')
  }
  return { handoffUrl: url.origin + url.pathname, quoteId, pickup, dropoff, region }
}
