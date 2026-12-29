import { ProtocolError } from './errors.js'
import { assertCents, feeSplit, splitBalances, type FeeSplit } from './money.js'
import { coarsenPoint, type LatLng } from './privacy.js'
import { PROTOCOL_NAME, PROTOCOL_VERSION } from './version.js'
import type { SignedMessage } from './sign.js'
import type { QuoteRequest } from './validate.js'

export interface PublicQuote extends SignedMessage, FeeSplit {
  protocol: typeof PROTOCOL_NAME
  version: typeof PROTOCOL_VERSION
  operatorId: string
  quoteId: string
  expiresAt: string
  etaMinutes: number
  rating: number | null
  reviewCount: number
  currency: 'USD'
  pickup: LatLng
  dropoff: LatLng
  available: boolean
}

export interface QuoteBuildInput {
  operatorId: string
  quoteId: string
  expiresAt: string
  etaMinutes: number
  rating: number | null
  reviewCount: number
  driverShareCents: number
  operatorFeeCents: number
  pickup: LatLng
  dropoff: LatLng
  available?: boolean
}

export function buildQuote(input: QuoteBuildInput): Omit<PublicQuote, 'signature'> {
  if (!Number.isSafeInteger(input.etaMinutes) || input.etaMinutes < 0 || input.etaMinutes > 180) {
    throw new ProtocolError('BAD_QUOTE', 'etaMinutes must be an integer from 0 to 180')
  }
  if (!Number.isSafeInteger(input.reviewCount) || input.reviewCount < 0) {
    throw new ProtocolError('BAD_QUOTE', 'reviewCount must be a non-negative integer')
  }
  const split = feeSplit(input.driverShareCents, input.operatorFeeCents)
  return {
    protocol: PROTOCOL_NAME,
    version: PROTOCOL_VERSION,
    operatorId: input.operatorId,
    quoteId: input.quoteId,
    expiresAt: input.expiresAt,
    etaMinutes: input.etaMinutes,
    rating: input.rating,
    reviewCount: input.reviewCount,
    currency: 'USD',
    pickup: input.pickup,
    dropoff: input.dropoff,
    available: input.available ?? true,
    ...split,
  }
}

export function parseQuote(value: unknown): PublicQuote {
  if (!value || typeof value !== 'object') throw new ProtocolError('BAD_QUOTE', 'quote must be an object')
  const doc = value as Record<string, unknown>
  if (doc.protocol !== PROTOCOL_NAME || doc.version !== PROTOCOL_VERSION) {
    throw new ProtocolError('BAD_QUOTE', 'unsupported quote version')
  }
  const pickup = readPoint(doc.pickup, 'pickup')
  const dropoff = readPoint(doc.dropoff, 'dropoff')
  const quote: PublicQuote = {
    protocol: PROTOCOL_NAME,
    version: PROTOCOL_VERSION,
    operatorId: String(doc.operatorId ?? ''),
    quoteId: String(doc.quoteId ?? ''),
    expiresAt: String(doc.expiresAt ?? ''),
    etaMinutes: Number(doc.etaMinutes),
    rating: doc.rating === null ? null : Number(doc.rating),
    reviewCount: Number(doc.reviewCount),
    currency: 'USD',
    pickup,
    dropoff,
    available: doc.available !== false,
    priceCents: Number(doc.priceCents),
    operatorFeeCents: Number(doc.operatorFeeCents),
    driverShareCents: Number(doc.driverShareCents),
    operatorFeeBps: Number(doc.operatorFeeBps),
    driverShareBps: Number(doc.driverShareBps),
    signature: typeof doc.signature === 'string' ? doc.signature : '',
  }
  if (!quote.operatorId || !quote.quoteId) throw new ProtocolError('BAD_QUOTE', 'operatorId and quoteId are required')
  if (!Number.isSafeInteger(quote.etaMinutes) || quote.etaMinutes < 0 || quote.etaMinutes > 180) {
    throw new ProtocolError('BAD_QUOTE', 'etaMinutes must be an integer from 0 to 180')
  }
  if (quote.rating !== null && (!Number.isFinite(quote.rating) || quote.rating < 0 || quote.rating > 5)) {
    throw new ProtocolError('BAD_QUOTE', 'rating must be null or a number from 0 to 5')
  }
  if (!Number.isSafeInteger(quote.reviewCount) || quote.reviewCount < 0) {
    throw new ProtocolError('BAD_QUOTE', 'reviewCount must be a non-negative integer')
  }
  if (Number.isNaN(Date.parse(quote.expiresAt))) throw new ProtocolError('BAD_QUOTE', 'expiresAt must be a date')
  assertCents(quote.priceCents, 'priceCents')
  assertCents(quote.operatorFeeCents, 'operatorFeeCents')
  assertCents(quote.driverShareCents, 'driverShareCents')
  if (!Number.isSafeInteger(quote.operatorFeeBps) || !Number.isSafeInteger(quote.driverShareBps)) {
    throw new ProtocolError('BAD_QUOTE', 'fee shares must be integer basis points')
  }
  if (!splitBalances(quote)) throw new ProtocolError('BAD_QUOTE', 'the fee split does not add up')
  if (quote.currency !== 'USD' || doc.currency !== 'USD') throw new ProtocolError('BAD_QUOTE', 'currency must be USD')
  return quote
}

function readPoint(value: unknown, name: string): LatLng {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ProtocolError('BAD_QUOTE', `${name} must be a point`)
  }
  const point = value as Record<string, unknown>
  if (typeof point.lat !== 'number' || typeof point.lng !== 'number') {
    throw new ProtocolError('BAD_QUOTE', `${name} must have numeric coordinates`)
  }
  return coarsenPoint({ lat: point.lat, lng: point.lng })
}

export function quoteRequestKey(request: QuoteRequest): string {
  return `${request.pickup.lat},${request.pickup.lng}>${request.dropoff.lat},${request.dropoff.lng}`
}
