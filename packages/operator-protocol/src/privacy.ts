import { ProtocolError } from './errors.js'

/** About 110 meters. A quote uses this grid. The exact pin is sent only after the rider picks an operator. */
export const COARSE_DECIMALS = 3

const PERSONAL_KEYS = [
  'riderId',
  'rider_id',
  'accountId',
  'account_id',
  'userId',
  'user_id',
  'email',
  'phone',
  'name',
  'firstName',
  'lastName',
  'fullName',
  'address',
  'pickupLabel',
  'dropoffLabel',
  'pickupAddress',
  'dropoffAddress',
  'payment',
  'card',
  'token',
  'session',
  'authorization',
  'home',
  'savedPlace',
] as const

export interface LatLng {
  lat: number
  lng: number
}

export function coarsenCoord(value: number): number {
  if (!Number.isFinite(value)) {
    throw new ProtocolError('BAD_COORD', 'A coordinate must be a finite number')
  }
  const factor = 10 ** COARSE_DECIMALS
  return Math.round(value * factor) / factor
}

export function coarsenPoint(point: LatLng): LatLng {
  const lat = coarsenCoord(point.lat)
  const lng = coarsenCoord(point.lng)
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new ProtocolError('BAD_COORD', 'A coordinate is outside the valid range')
  }
  return { lat, lng }
}

export function rejectPersonalData(input: Record<string, unknown>): void {
  for (const key of PERSONAL_KEYS) {
    if (key in input && input[key] != null && input[key] !== '') {
      throw new ProtocolError('PERSONAL_DATA', 'A public quote does not accept rider personal data')
    }
  }
}

export function haversineMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const sinLat = Math.sin(dLat / 2)
  const sinLng = Math.sin(dLng / 2)
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)))
}
