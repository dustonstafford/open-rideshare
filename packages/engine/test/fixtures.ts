import type { DriverUsage, RateLine } from '../src/cost.js'
import type { DemandConfig } from '../src/demand.js'
import type { DriverFareRates, TripUsage } from '../src/fare.js'
import { MICROCENTS_PER_CENT } from '../src/money.js'

export function centsRate(cents: number): number {
  return cents * MICROCENTS_PER_CENT
}

export function rates(
  perMileCents: number,
  perMinuteCents: number,
  minimumFareCents: number | null = null,
): DriverFareRates {
  return {
    perMileMicrocents: centsRate(perMileCents),
    perMinuteMicrocents: centsRate(perMinuteCents),
    minimumFareCents,
  }
}

export function trip(partial: Partial<TripUsage> = {}): TripUsage {
  return {
    occupiedMilliMiles: 0,
    occupiedSeconds: 0,
    pickupMilliMiles: 0,
    pickupSeconds: 0,
    returnExtraMilliMiles: 0,
    returnExtraSeconds: 0,
    stopWaitSeconds: 0,
    pickupWaitSeconds: 0,
    ...partial,
  }
}

export function rateLine(
  partial: Pick<RateLine, 'id' | 'label' | 'costType' | 'kind'> & Partial<RateLine>,
): RateLine {
  return {
    coverageType: null,
    perDriverFixed: false,
    scope: null,
    microcentsPerMile: 0,
    microcentsPerMinute: 0,
    cents: 0,
    ppm: 0,
    matched: true,
    reason: '',
    ...partial,
  }
}

export function driverUsage(partial: Partial<DriverUsage> = {}): DriverUsage {
  return {
    driverId: 'd',
    onRoster: true,
    dormant: false,
    policyAllowsRosterRemoval: false,
    engagedMilliMiles: 0,
    engagedSeconds: 0,
    onTripMilliMiles: 0,
    onTripSeconds: 0,
    rides: 0,
    ...partial,
  }
}

export const DEMAND: DemandConfig = {
  thresholdMilli: 1000,
  capPpm: 500_000,
  slopePpm: 1_000_000,
  smoothingAlphaPpm: 300_000,
  smoothingIntervalSeconds: 60,
  minDistinctRiders: 5,
  minUnmet: 1,
}
