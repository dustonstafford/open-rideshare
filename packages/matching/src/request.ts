import { haversineMeters } from '@open-rideshare/engine'
import { MatchingError } from './errors.js'
import type { NormalizedRequest, RideRequest } from './types.js'

export type VehiclePreference = 'any' | 'human' | 'autonomous'

function whole(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new MatchingError('BAD_REQUEST', `${name} must be a non-negative integer`)
  }
}

function copyPoint(point: { lat: number; lng: number }, name: string): { lat: number; lng: number } {
  if (typeof point?.lat !== 'number' || typeof point.lng !== 'number' || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) {
    throw new MatchingError('BAD_REQUEST', `${name} needs a latitude and a longitude`)
  }
  haversineMeters(point, point)
  return { lat: point.lat, lng: point.lng }
}

function preferenceOf(request: RideRequest): VehiclePreference {
  if (request.vehiclePreference) return request.vehiclePreference
  if (request.excludeAutonomous) return 'human'
  return 'any'
}

/** Apply the product defaults the caller left unset. */
export function normalizeRequest(request: RideRequest): NormalizedRequest {
  const shape = request.shape ?? 'direct'
  const returnTo = request.returnTo ?? null
  if ((shape === 'round_wait' || shape === 'round_two') && !returnTo) {
    throw new MatchingError('BAD_REQUEST', 'a round trip needs a return point')
  }
  const stops = (request.stops ?? []).map((stop, index) => copyPoint(stop, `stop ${index + 1}`))
  const requestedWaitSeconds = request.requestedWaitSeconds ?? 0
  const stopWaitSeconds = request.stopWaitSeconds ?? 0
  const minimumSeats = request.minimumSeats ?? 1
  whole(requestedWaitSeconds, 'requestedWaitSeconds')
  whole(stopWaitSeconds, 'stopWaitSeconds')
  const scheduledPickupAtMs = request.scheduledPickupAtMs ?? null
  if (scheduledPickupAtMs !== null && !Number.isSafeInteger(scheduledPickupAtMs)) {
    throw new MatchingError('BAD_REQUEST', 'scheduledPickupAtMs must be an integer timestamp')
  }
  whole(minimumSeats, 'minimumSeats')
  if (request.maxPickupSeconds !== null && request.maxPickupSeconds !== undefined) {
    whole(request.maxPickupSeconds, 'maxPickupSeconds')
  }
  const vehiclePreference = preferenceOf(request)
  return {
    pickup: copyPoint(request.pickup, 'pickup'),
    dropoff: copyPoint(request.dropoff, 'dropoff'),
    stops,
    shape,
    returnTo: returnTo ? copyPoint(returnTo, 'return') : null,
    requestedWaitSeconds,
    stopWaitSeconds,
    minimumSeats,
    maxPickupSeconds: request.maxPickupSeconds ?? null,
    wheelchairAccessibleOnly: request.wheelchairAccessibleOnly ?? false,
    foldingWheelchair: request.foldingWheelchair ?? false,
    pet: request.pet ?? false,
    serviceAnimal: request.serviceAnimal ?? false,
    vehiclePreference,
    excludeAutonomous: vehiclePreference === 'human',
    mode: request.mode,
    fallback: request.fallback ?? 'return_to_list',
    scheduledPickupAtMs,
  }
}
