import { ProtocolError } from './errors.js'
import { assertCents } from './money.js'
import { PROTOCOL_NAME, PROTOCOL_VERSION } from './version.js'
import type { SignedMessage } from './sign.js'

export interface ServiceBounds {
  south: number
  west: number
  north: number
  east: number
}

export interface PublicFeeSchedule {
  humanTripFeeCents: number
  autonomousTripFeeCents: number | null
  marginPpm: number
  currency: 'USD'
}

export interface OperatorDiscovery extends SignedMessage {
  protocol: typeof PROTOCOL_NAME
  version: typeof PROTOCOL_VERSION
  operatorId: string
  name: string
  region: string
  serviceArea: {
    name: string
    bounds: ServiceBounds
  }
  quoteUrl: string
  appUrl: string
  handoffUrl: string
  costReportUrl: string | null
  signingPublicKey: string
  fees: PublicFeeSchedule
  rating: number | null
  reviewCount: number
  directoryFeeCents: 0
}

export interface DirectoryDocument extends SignedMessage {
  protocol: typeof PROTOCOL_NAME
  version: typeof PROTOCOL_VERSION
  directoryFeeCents: 0
  operators: Array<{
    operatorId: string
    name: string
    region: string
    discoveryUrl: string
    appUrl: string
  }>
}

const ID = /^[a-z0-9-]{1,64}$/

function finite(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ProtocolError('BAD_DISCOVERY', `${name} must be a finite number`)
  }
  return value
}

function text(value: unknown, name: string, max = 120): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) {
    throw new ProtocolError('BAD_DISCOVERY', `${name} must be a short non-empty string`)
  }
  return value
}

function url(value: unknown, name: string): string {
  const raw = text(value, name, 300)
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new ProtocolError('BAD_DISCOVERY', `${name} must be an absolute URL`)
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ProtocolError('BAD_DISCOVERY', `${name} must be http or https`)
  }
  return raw
}

export function parseBounds(value: unknown): ServiceBounds {
  if (!value || typeof value !== 'object') throw new ProtocolError('BAD_DISCOVERY', 'bounds are required')
  const bounds = value as Record<string, unknown>
  const parsed = {
    south: finite(bounds.south, 'south'),
    west: finite(bounds.west, 'west'),
    north: finite(bounds.north, 'north'),
    east: finite(bounds.east, 'east'),
  }
  if (parsed.south < -90 || parsed.north > 90 || parsed.west < -180 || parsed.east > 180) {
    throw new ProtocolError('BAD_DISCOVERY', 'bounds are outside the valid range')
  }
  if (parsed.south > parsed.north || parsed.west > parsed.east) {
    throw new ProtocolError('BAD_DISCOVERY', 'bounds are inverted')
  }
  return parsed
}

export function pointInBounds(point: { lat: number; lng: number }, bounds: ServiceBounds): boolean {
  return point.lat >= bounds.south && point.lat <= bounds.north && point.lng >= bounds.west && point.lng <= bounds.east
}

export function parseFeeSchedule(value: unknown): PublicFeeSchedule {
  if (!value || typeof value !== 'object') throw new ProtocolError('BAD_DISCOVERY', 'fees are required')
  const fees = value as Record<string, unknown>
  const humanTripFeeCents = fees.humanTripFeeCents
  const autonomous = fees.autonomousTripFeeCents
  const marginPpm = fees.marginPpm
  if (typeof humanTripFeeCents !== 'number') throw new ProtocolError('BAD_DISCOVERY', 'humanTripFeeCents is required')
  assertCents(humanTripFeeCents, 'humanTripFeeCents')
  if (autonomous !== null && autonomous !== undefined) {
    if (typeof autonomous !== 'number') throw new ProtocolError('BAD_DISCOVERY', 'autonomousTripFeeCents must be cents or null')
    assertCents(autonomous, 'autonomousTripFeeCents')
  }
  if (typeof marginPpm !== 'number' || !Number.isSafeInteger(marginPpm) || marginPpm < 0 || marginPpm > 50_000) {
    throw new ProtocolError('BAD_DISCOVERY', 'marginPpm must be an integer from 0 to 50000')
  }
  if (fees.currency !== 'USD') throw new ProtocolError('BAD_DISCOVERY', 'currency must be USD')
  return {
    humanTripFeeCents,
    autonomousTripFeeCents: autonomous === undefined ? null : (autonomous as number | null),
    marginPpm,
    currency: 'USD',
  }
}

export function parseDiscovery(value: unknown): OperatorDiscovery {
  if (!value || typeof value !== 'object') throw new ProtocolError('BAD_DISCOVERY', 'discovery must be an object')
  const doc = value as Record<string, unknown>
  if (doc.protocol !== PROTOCOL_NAME) throw new ProtocolError('BAD_DISCOVERY', 'unknown protocol')
  if (doc.version !== PROTOCOL_VERSION) throw new ProtocolError('BAD_VERSION', 'unsupported discovery version')
  const operatorId = text(doc.operatorId, 'operatorId', 64)
  if (!ID.test(operatorId)) throw new ProtocolError('BAD_DISCOVERY', 'operatorId must be a lowercase id')
  if (doc.directoryFeeCents !== 0) throw new ProtocolError('BAD_DISCOVERY', 'the directory fee is 0')
  const rating = doc.rating
  if (rating !== null && (typeof rating !== 'number' || rating < 0 || rating > 5)) {
    throw new ProtocolError('BAD_DISCOVERY', 'rating must be null or a number from 0 to 5')
  }
  const reviewCount = doc.reviewCount
  if (!Number.isSafeInteger(reviewCount) || (reviewCount as number) < 0) {
    throw new ProtocolError('BAD_DISCOVERY', 'reviewCount must be a non-negative integer')
  }
  const area = doc.serviceArea
  if (!area || typeof area !== 'object') throw new ProtocolError('BAD_DISCOVERY', 'serviceArea is required')
  const areaRecord = area as Record<string, unknown>
  return {
    protocol: PROTOCOL_NAME,
    version: PROTOCOL_VERSION,
    operatorId,
    name: text(doc.name, 'name'),
    region: text(doc.region, 'region', 32),
    serviceArea: {
      name: text(areaRecord.name, 'serviceArea.name'),
      bounds: parseBounds(areaRecord.bounds),
    },
    quoteUrl: url(doc.quoteUrl, 'quoteUrl'),
    appUrl: url(doc.appUrl, 'appUrl'),
    handoffUrl: url(doc.handoffUrl, 'handoffUrl'),
    costReportUrl: doc.costReportUrl == null ? null : url(doc.costReportUrl, 'costReportUrl'),
    signingPublicKey: text(doc.signingPublicKey, 'signingPublicKey', 200),
    fees: parseFeeSchedule(doc.fees),
    rating: rating === null ? null : (rating as number),
    reviewCount: reviewCount as number,
    directoryFeeCents: 0,
    signature: typeof doc.signature === 'string' ? doc.signature : '',
  }
}

export function operatorInRange(discovery: OperatorDiscovery, pickup: { lat: number; lng: number }): boolean {
  return pointInBounds(pickup, discovery.serviceArea.bounds)
}
