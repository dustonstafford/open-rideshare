import { EngineError } from './errors.js'
import {
  assertInt,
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

/**
 * One closed engaged interval for one driver.
 * Miles are the miles driven while this interval was open.
 */
export interface EngagedSpan {
  rideId: string
  driverId: string
  startMs: number
  endMs: number
  engagedMilliMiles: number
}

/** Seconds and miles that count toward the wage floor. Overlap has already been removed. */
export interface WageFloorEngaged {
  rideId: string
  driverId: string
  engagedSeconds: number
  engagedMilliMiles: number
}

/**
 * A chained accept overlaps the trip already underway.
 * The wage floor counts that overlap once.
 * The earlier span keeps the overlapping minutes and its own miles.
 * A later span keeps only the time after the earlier span ends, and the same share of its miles.
 * Miles on a span are treated as spread evenly across that span.
 * Spans for different drivers do not affect each other.
 */
export function engagedForWageFloor(spans: readonly EngagedSpan[]): WageFloorEngaged[] {
  const uniqueMs = spans.map(() => 0)
  const groups = new Map<string, number[]>()
  spans.forEach((span, index) => {
    assertInt(span.startMs, 'startMs')
    assertInt(span.endMs, 'endMs')
    assertNonNegativeInt(span.engagedMilliMiles, 'engagedMilliMiles')
    if (!span.rideId || !span.driverId) {
      throw new EngineError('BAD_INPUT', 'engaged span needs a ride and a driver')
    }
    if (span.endMs < span.startMs) {
      throw new EngineError('BAD_INPUT', 'engaged span ends before it starts')
    }
    if (span.endMs === span.startMs && span.engagedMilliMiles !== 0) {
      throw new EngineError('BAD_INPUT', 'a zero-length engaged span cannot carry miles')
    }
    const list = groups.get(span.driverId) ?? []
    list.push(index)
    groups.set(span.driverId, list)
  })
  for (const indexes of groups.values()) accrueDriver(spans, indexes, uniqueMs)
  return spans.map((span, index) => {
    const spanMs = span.endMs - span.startMs
    const kept = uniqueMs[index] ?? 0
    const miles =
      spanMs === 0
        ? 0
        : Number(roundDivHalfAway(BigInt(span.engagedMilliMiles) * BigInt(kept), BigInt(spanMs)))
    return {
      rideId: span.rideId,
      driverId: span.driverId,
      engagedSeconds: Number(roundDivHalfAway(BigInt(kept), 1000n)),
      engagedMilliMiles: miles,
    }
  })
}

function accrueDriver(spans: readonly EngagedSpan[], indexes: readonly number[], uniqueMs: number[]): void {
  const points: { ms: number; kind: 'end' | 'start'; index: number }[] = []
  for (const index of indexes) {
    const span = spans[index]
    if (!span) continue
    // A zero-length span contributes no time. Sweeping its end before its start
    // would leave the index open and steal every later interval.
    if (span.endMs === span.startMs) continue
    points.push({ ms: span.startMs, kind: 'start', index })
    points.push({ ms: span.endMs, kind: 'end', index })
  }
  points.sort((a, b) => a.ms - b.ms || (a.kind === b.kind ? 0 : a.kind === 'end' ? -1 : 1))
  const open = new Set<number>()
  let cursor = points[0]?.ms ?? 0
  let i = 0
  while (i < points.length) {
    const ms = points[i]?.ms ?? cursor
    if (ms > cursor && open.size > 0) {
      const owner = ownerIndex(spans, open)
      uniqueMs[owner] = (uniqueMs[owner] ?? 0) + (ms - cursor)
    }
    cursor = ms
    while (i < points.length && points[i]?.ms === ms && points[i]?.kind === 'end') {
      open.delete(points[i]?.index ?? -1)
      i += 1
    }
    while (i < points.length && points[i]?.ms === ms && points[i]?.kind === 'start') {
      const index = points[i]?.index
      if (index !== undefined) open.add(index)
      i += 1
    }
  }
}

function ownerIndex(spans: readonly EngagedSpan[], open: ReadonlySet<number>): number {
  let best = -1
  for (const index of open) {
    if (best < 0) {
      best = index
      continue
    }
    const span = spans[index]
    const current = spans[best]
    if (!span || !current) continue
    if (span.startMs < current.startMs || (span.startMs === current.startMs && span.rideId < current.rideId)) {
      best = index
    }
  }
  return best
}
