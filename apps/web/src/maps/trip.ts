import {
  extraDistanceMilli,
  measureTrack,
  quoteFare,
  quoteReturn,
  roundDivHalfAway,
  type DriverFareRates,
  type Quote,
  type RateLine,
  type ReturnQuote,
  type TrackMeasurement,
  type TrackPoint,
} from '@open-rideshare/engine'
import type { Router } from '../data/types'
import type { LngLat } from '../domain/geo'
import type { RouteLeg } from './contract'

/**
 * Quote, measured-fare fill, and return hold.
 * Each function takes the operator's router. The adapter id stays outside this file.
 */

export interface QuoteTripInput {
  driverAt: LngLat
  pickup: LngLat
  dropoff: LngLat
  returnTarget: LngLat | null
  /** Point at the booking-distance contour. When set, extra seconds come from that route. */
  returnContour: LngLat | null
  driver: DriverFareRates
  returnChargesPerMinute: boolean
  operatorLines?: readonly RateLine[]
  demandPremiumPpm?: number
}

export interface QuotedTrip {
  occupied: RouteLeg
  pickupLeg: RouteLeg
  returnDrive: ReturnDrive | null
  quote: Quote
}

export interface ReturnDriveInput {
  driver: LngLat
  target: LngLat
  dropoff: LngLat
  contour: LngLat | null
  perMileMicrocents: number
  perMinuteMicrocents: number
  chargePerMinute: boolean
}

export interface ReturnDrive {
  booking: RouteLeg
  dropoff: RouteLeg
  /** Route of the extra distance only, when the caller knows the contour point. */
  extra: RouteLeg | null
  extraSeconds: number
  quote: ReturnQuote
}

export async function quoteReturnDrive(router: Router, input: ReturnDriveInput): Promise<ReturnDrive> {
  const booking = await router.route(input.driver, input.target)
  const dropoff = await router.route(input.dropoff, input.target)
  const extra = input.contour ? await router.route(input.dropoff, input.contour) : null
  const extraMilli = extraDistanceMilli(booking.milliMiles, dropoff.milliMiles)
  const extraSeconds = extra
    ? extra.seconds
    : dropoff.milliMiles === 0
      ? 0
      : Number(roundDivHalfAway(BigInt(dropoff.seconds) * BigInt(extraMilli), BigInt(dropoff.milliMiles)))
  return {
    booking,
    dropoff,
    extra,
    extraSeconds,
    quote: quoteReturn({
      bookingDistanceMilliMiles: booking.milliMiles,
      dropoffDistanceMilliMiles: dropoff.milliMiles,
      perMileMicrocents: input.perMileMicrocents,
      perMinuteMicrocents: input.perMinuteMicrocents,
      extraSeconds,
      chargePerMinute: input.chargePerMinute,
    }),
  }
}

/** Occupied trip, pickup drive, and optional return, all from `router`. */
export async function quoteTrip(router: Router, input: QuoteTripInput): Promise<QuotedTrip> {
  const pickupLeg = await router.route(input.driverAt, input.pickup)
  const occupied = await router.route(input.pickup, input.dropoff)
  const returnDrive = input.returnTarget
    ? await quoteReturnDrive(router, {
        driver: input.driverAt,
        target: input.returnTarget,
        dropoff: input.dropoff,
        contour: input.returnContour,
        perMileMicrocents: input.driver.perMileMicrocents,
        perMinuteMicrocents: input.driver.perMinuteMicrocents,
        chargePerMinute: input.returnChargesPerMinute,
      })
    : null
  const quote = quoteFare({
    driver: input.driver,
    trip: {
      occupiedMilliMiles: occupied.milliMiles,
      occupiedSeconds: occupied.seconds,
      pickupMilliMiles: pickupLeg.milliMiles,
      pickupSeconds: pickupLeg.seconds,
      returnExtraMilliMiles: returnDrive?.quote.extraMilliMiles ?? 0,
      returnExtraSeconds: input.returnChargesPerMinute ? (returnDrive?.extraSeconds ?? 0) : 0,
      stopWaitSeconds: 0,
      pickupWaitSeconds: 0,
    },
    returnChargesPerMinute: input.returnChargesPerMinute,
    operatorLines: [...(input.operatorLines ?? [])],
    demandPremiumPpm: input.demandPremiumPpm ?? 0,
    card: null,
  })
  return { occupied, pickupLeg, returnDrive, quote }
}

/**
 * Measured fare fill. On-route gaps use the planned route from `router`.
 * Indexes in `detours` are later fixes that left that route; each one is a
 * new call to the same router.
 */
export async function fillMeasuredFare(
  router: Router,
  input: { points: readonly TrackPoint[]; planned: RouteLeg; detours: readonly number[] },
): Promise<TrackMeasurement> {
  const routedGaps = []
  for (const at of input.detours) {
    const previous = input.points[at - 1]
    const current = input.points[at]
    if (!previous || !current) throw new Error('A detour fill needs the later fix on the trace.')
    const leg = await router.route(previous, current)
    routedGaps.push({ at, meters: leg.meters, seconds: leg.seconds })
  }
  return measureTrack(input.points, input.planned.polyline, {
    routedGaps,
    plannedSeconds: input.planned.seconds,
  })
}
