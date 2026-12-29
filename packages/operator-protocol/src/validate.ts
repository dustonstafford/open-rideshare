import { ProtocolError } from './errors.js'
import { coarsenPoint, rejectPersonalData, type LatLng } from './privacy.js'
import { PROTOCOL_VERSION } from './version.js'

export interface QuoteRequest {
  version: number
  pickup: LatLng
  dropoff: LatLng
  region: string
  seats: number | null
  wheelchairAccessibleOnly: boolean
}

const REGION = /^[a-z0-9-]{1,32}$/

function asRecord(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ProtocolError('BAD_INPUT', `${name} must be an object`)
  }
  return value as Record<string, unknown>
}

function readCoord(value: unknown, name: string): number {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (typeof number !== 'number' || !Number.isFinite(number)) {
    throw new ProtocolError('BAD_COORD', `${name} must be a finite number`)
  }
  return number
}

function readPoint(record: Record<string, unknown>, latKey: string, lngKey: string, nested: string): LatLng {
  const nestedValue = record[nested]
  if (nestedValue && typeof nestedValue === 'object' && !Array.isArray(nestedValue)) {
    const point = nestedValue as Record<string, unknown>
    return coarsenPoint({ lat: readCoord(point.lat, `${nested}.lat`), lng: readCoord(point.lng, `${nested}.lng`) })
  }
  return coarsenPoint({ lat: readCoord(record[latKey], latKey), lng: readCoord(record[lngKey], lngKey) })
}

function readVersion(value: unknown): number {
  const version = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (version !== PROTOCOL_VERSION) {
    throw new ProtocolError('BAD_VERSION', `This operator speaks protocol version ${PROTOCOL_VERSION}`)
  }
  return PROTOCOL_VERSION
}

function readRegion(value: unknown): string {
  if (value == null || value === '') return 'none'
  if (typeof value !== 'string' || !REGION.test(value)) {
    throw new ProtocolError('BAD_REGION', 'region must be a short lowercase id')
  }
  return value
}

function readSeats(value: unknown): number | null {
  if (value == null || value === '') return null
  const seats = typeof value === 'string' ? Number(value) : value
  if (!Number.isSafeInteger(seats) || (seats as number) < 1 || (seats as number) > 8) {
    throw new ProtocolError('BAD_SEATS', 'seats must be an integer from 1 to 8')
  }
  return seats as number
}

function readFlag(value: unknown): boolean {
  if (value == null || value === '' || value === false || value === 'false' || value === '0') return false
  if (value === true || value === 'true' || value === '1') return true
  throw new ProtocolError('BAD_FLAG', 'wheelchairAccessibleOnly must be true or false')
}

/** Parse and coarsen a public quote request. Personal fields are refused. */
export function parseQuoteRequest(input: unknown): QuoteRequest {
  const record = asRecord(input, 'quote request')
  rejectPersonalData(record)
  return {
    version: readVersion(record.version ?? record.v ?? PROTOCOL_VERSION),
    pickup: readPoint(record, 'pickupLat', 'pickupLng', 'pickup'),
    dropoff: readPoint(record, 'dropoffLat', 'dropoffLng', 'dropoff'),
    region: readRegion(record.region),
    seats: readSeats(record.seats),
    wheelchairAccessibleOnly: readFlag(record.wheelchairAccessibleOnly ?? record.wav),
  }
}

export function parseQuoteQuery(search: string): QuoteRequest {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const record: Record<string, unknown> = {}
  for (const [key, value] of params.entries()) record[key] = value
  return parseQuoteRequest(record)
}
