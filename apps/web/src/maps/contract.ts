import { metersToMilliMiles, roundDivHalfAway } from '@open-rideshare/engine'
import type { LngLat } from '../domain/geo'

/**
 * One route result for every adapter.
 *
 * Rounding, in order:
 * 1. Provider distance becomes integer meters, half away from zero.
 *    Valhalla's length is kilometers (or miles when the response says so)
 *    and is converted, then rounded once. OSRM's distance is already meters.
 * 2. Milli-miles use the engine rule: round(meters * 1_000_000 / 1_609_344),
 *    half away from zero. One mile is 1,609.344 meters.
 * 3. Provider duration becomes integer seconds, half away from zero.
 * 4. Display minutes are those seconds divided by 60, half away from zero.
 *    The fare uses the seconds, not the display minutes. Ninety seconds is
 *    two display minutes and one and a half billed minutes.
 *
 * The polyline is longitude then latitude, decoded from precision 6.
 * It includes the start and the end.
 */
export interface RouteLeg {
  meters: number
  milliMiles: number
  seconds: number
  minutes: number
  polyline: LngLat[]
}

/** Round a non-negative finite number to an integer, half away from zero. */
export function roundHalfAway(value: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a non-negative finite number`)
  }
  const whole = Math.floor(value)
  const fraction = value - whole
  if (fraction > 0.5 || Math.abs(fraction - 0.5) < 1e-9) return whole + 1
  return whole
}

export function toRouteLeg(input: { meters: number; seconds: number; polyline: readonly LngLat[] }): RouteLeg {
  const meters = roundHalfAway(input.meters, 'meters')
  const seconds = roundHalfAway(input.seconds, 'seconds')
  if (input.polyline.length < 2) throw new Error('A route line needs a start and an end.')
  return {
    meters,
    milliMiles: metersToMilliMiles(meters),
    seconds,
    minutes: Number(roundDivHalfAway(BigInt(seconds), 60n)),
    polyline: input.polyline.map((point) => ({ lng: point.lng, lat: point.lat })),
  }
}
