import { wageComparison, type WageComparison, type WageRide } from '@open-rideshare/engine'
import type { VehicleKind } from './types.js'

export interface EngagedTimeRide extends WageRide {
  vehicleKind: VehicleKind
}

/**
 * Proposition 22 engaged time is for an app-based driver, who is a person.
 * An autonomous trip is left out before the existing comparison runs.
 * Human rides are passed through unchanged.
 */
export function ridesForProposition22<T extends { vehicleKind: VehicleKind }>(rides: readonly T[]): T[] {
  return rides.filter((ride) => ride.vehicleKind === 'human')
}

export function proposition22Comparison(input: {
  moduleEnabled: boolean
  rides: readonly EngagedTimeRide[]
  floorPerMinuteMicrocents: number
  floorPerMileMicrocents: number
}): WageComparison | null {
  return wageComparison({
    moduleEnabled: input.moduleEnabled,
    rides: ridesForProposition22(input.rides),
    floorPerMinuteMicrocents: input.floorPerMinuteMicrocents,
    floorPerMileMicrocents: input.floorPerMileMicrocents,
  })
}
