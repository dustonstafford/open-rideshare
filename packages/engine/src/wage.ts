import { EngineError } from './errors.js'
import {
  assertNonNegativeInt,
  MICROCENTS_PER_CENT,
  mileChargeMicro,
  minuteChargeMicro,
  roundDivHalfAway,
} from './money.js'

export interface WageRide {
  engagedSeconds: number
  engagedMilliMiles: number
  /** Driver line only. Operator charges are not included. */
  driverEarningsCents: number
  tipsCents: number
  tollsCents: number
  airportFeesCents: number
  cleaningFeesCents: number
  /** Echoed when the wage module is on. Not looked up from a coordinate. */
  serviceAreaId: string | null
}

export interface WageComparison {
  netEarningsCents: number
  floorCents: number
  shortfallCents: number
  rides: { serviceAreaId: string | null; engagedSeconds: number; engagedMilliMiles: number; netEarningsCents: number }[]
}

/**
 * Period comparison. Returns null while the wage module is off.
 * There is no coordinate argument and no jurisdiction lookup.
 */
export function wageComparison(input: {
  moduleEnabled: boolean
  rides: readonly WageRide[]
  floorPerMinuteMicrocents: number
  floorPerMileMicrocents: number
}): WageComparison | null {
  if (!input.moduleEnabled) return null
  let earningsMicro = 0n
  let floorMicro = 0n
  const rides = input.rides.map((ride) => {
    assertNonNegativeInt(ride.engagedSeconds, 'engagedSeconds')
    assertNonNegativeInt(ride.engagedMilliMiles, 'engagedMilliMiles')
    assertNonNegativeInt(ride.driverEarningsCents, 'driverEarningsCents')
    assertNonNegativeInt(ride.tipsCents, 'tipsCents')
    assertNonNegativeInt(ride.tollsCents, 'tollsCents')
    assertNonNegativeInt(ride.airportFeesCents, 'airportFeesCents')
    assertNonNegativeInt(ride.cleaningFeesCents, 'cleaningFeesCents')
    const excluded = ride.tipsCents + ride.tollsCents + ride.airportFeesCents + ride.cleaningFeesCents
    if (excluded > ride.driverEarningsCents) {
      throw new EngineError('BAD_INPUT', 'exclusions cannot exceed driver earnings')
    }
    const net = ride.driverEarningsCents - excluded
    earningsMicro += BigInt(net) * BigInt(MICROCENTS_PER_CENT)
    floorMicro += minuteChargeMicro(input.floorPerMinuteMicrocents, ride.engagedSeconds)
    floorMicro += mileChargeMicro(input.floorPerMileMicrocents, ride.engagedMilliMiles)
    return {
      serviceAreaId: ride.serviceAreaId,
      engagedSeconds: ride.engagedSeconds,
      engagedMilliMiles: ride.engagedMilliMiles,
      netEarningsCents: net,
    }
  })
  const netEarningsCents = Number(roundDivHalfAway(earningsMicro, BigInt(MICROCENTS_PER_CENT)))
  const floorCents = Number(roundDivHalfAway(floorMicro, BigInt(MICROCENTS_PER_CENT)))
  return {
    netEarningsCents,
    floorCents,
    shortfallCents: Math.max(0, floorCents - netEarningsCents),
    rides,
  }
}

export interface AreaWageEntry {
  serviceAreaId: string
  /** Applicable minimum wage, cents per hour, entered by the operator. */
  minimumWageCentsPerHour: number
  engagedMileMicrocents: number
}

/**
 * Optional reference using wages the operator typed.
 * 120% is the caller's ppm. The engine does not select a city.
 */
export function referenceFloor(input: {
  moduleEnabled: boolean
  rides: readonly { serviceAreaId: string; engagedSeconds: number; engagedMilliMiles: number }[]
  areas: readonly AreaWageEntry[]
  wagePercentPpm: number
}): { floorCents: number } | null {
  if (!input.moduleEnabled) return null
  let micro = 0n
  for (const ride of input.rides) {
    const area = input.areas.find((entry) => entry.serviceAreaId === ride.serviceAreaId)
    if (!area) throw new EngineError('MISSING_WAGE', `no wage entered for ${ride.serviceAreaId}`)
    const hourly = roundDivHalfAway(
      BigInt(area.minimumWageCentsPerHour) * BigInt(input.wagePercentPpm),
      1_000_000n,
    )
    const perMinute = roundDivHalfAway(hourly * BigInt(MICROCENTS_PER_CENT), 60n)
    micro += roundDivHalfAway(perMinute * BigInt(ride.engagedSeconds), 60n)
    micro += mileChargeMicro(area.engagedMileMicrocents, ride.engagedMilliMiles)
  }
  return { floorCents: Number(roundDivHalfAway(micro, BigInt(MICROCENTS_PER_CENT))) }
}
