import type { DriverFareRates, Quote, TripUsage } from './fare.js'
import { quoteFare } from './fare.js'
import type { RateLine } from './cost.js'
import { EngineError } from './errors.js'
import { assertNonNegativeInt, mileChargeMicro, minuteChargeMicro, roundDivHalfAway, MICROCENTS_PER_CENT, sumCents } from './money.js'
import { scheduledRideReminder, type ScheduledReminder } from './scheduled.js'

export interface RouteLeg {
  milliMiles: number
  seconds: number
}

function checkLeg(leg: RouteLeg, name: string): void {
  assertNonNegativeInt(leg.milliMiles, `${name} milliMiles`)
  assertNonNegativeInt(leg.seconds, `${name} seconds`)
}

/** Minutes billed at the driver's time rate. No max means no wait is billed. */
export function billedStopWaitSeconds(requestedSeconds: number, maxWaitSeconds: number | null): number {
  assertNonNegativeInt(requestedSeconds, 'requestedSeconds')
  if (maxWaitSeconds === null) return 0
  assertNonNegativeInt(maxWaitSeconds, 'maxWaitSeconds')
  return Math.min(requestedSeconds, maxWaitSeconds)
}

export function foldRoute(legs: readonly RouteLeg[]): RouteLeg {
  let milliMiles = 0
  let seconds = 0
  for (const leg of legs) {
    checkLeg(leg, 'leg')
    milliMiles += leg.milliMiles
    seconds += leg.seconds
  }
  return { milliMiles, seconds }
}

function centsOf(micro: bigint): number {
  return Number(roundDivHalfAway(micro, BigInt(MICROCENTS_PER_CENT)))
}

export interface DriverRoutePrice {
  distanceCents: number
  drivingTimeCents: number
  waitCents: number
  pickupCents: number
  driverCents: number
  occupiedMilliMiles: number
  occupiedSeconds: number
  billedWaitSeconds: number
}

/** Full-route driver price. There is no operator fee for a stop or a wait. */
export function priceDriverRoute(input: {
  driver: DriverFareRates
  pickup: RouteLeg
  occupied: RouteLeg
  billedWaitSeconds: number
}): DriverRoutePrice {
  checkLeg(input.pickup, 'pickup')
  checkLeg(input.occupied, 'occupied')
  assertNonNegativeInt(input.billedWaitSeconds, 'billedWaitSeconds')
  assertNonNegativeInt(input.driver.perMileMicrocents, 'perMileMicrocents')
  assertNonNegativeInt(input.driver.perMinuteMicrocents, 'perMinuteMicrocents')
  const distanceCents = centsOf(mileChargeMicro(input.driver.perMileMicrocents, input.occupied.milliMiles))
  const drivingTimeCents = centsOf(minuteChargeMicro(input.driver.perMinuteMicrocents, input.occupied.seconds))
  const waitCents = centsOf(minuteChargeMicro(input.driver.perMinuteMicrocents, input.billedWaitSeconds))
  const pickupCents = centsOf(
    mileChargeMicro(input.driver.perMileMicrocents, input.pickup.milliMiles) +
      minuteChargeMicro(input.driver.perMinuteMicrocents, input.pickup.seconds),
  )
  return {
    distanceCents,
    drivingTimeCents,
    waitCents,
    pickupCents,
    driverCents: sumCents([distanceCents, drivingTimeCents, waitCents, pickupCents]),
    occupiedMilliMiles: input.occupied.milliMiles,
    occupiedSeconds: input.occupied.seconds,
    billedWaitSeconds: input.billedWaitSeconds,
  }
}

function tripOf(pickup: RouteLeg, occupied: RouteLeg, stopWaitSeconds: number): TripUsage {
  return {
    occupiedMilliMiles: occupied.milliMiles,
    occupiedSeconds: occupied.seconds,
    pickupMilliMiles: pickup.milliMiles,
    pickupSeconds: pickup.seconds,
    returnExtraMilliMiles: 0,
    returnExtraSeconds: 0,
    stopWaitSeconds,
    pickupWaitSeconds: 0,
  }
}

export interface RoundTripComparison {
  /** One ride. Null when the driver does not accept stops. */
  waitQuote: Quote | null
  waitDriver: DriverRoutePrice | null
  goingQuote: Quote
  goingDriver: DriverRoutePrice
  /** The return is a reminder. Its quote is what a later booking would price, and it is not charged now. */
  returnReminder: ScheduledReminder & { quoteIfBookedLater: Quote }
  returnDriverIfBookedLater: DriverRoutePrice
}

/**
 * Side-by-side round trip.
 * The wait option is one ride at the driver's rates, with the wait capped by the driver's max.
 * The two-ride option books the outbound trip now. The return is a reminder and adds no fare until booked.
 */
export function compareRoundTrip(input: {
  driver: DriverFareRates
  pickup: RouteLeg
  outbound: RouteLeg
  inbound: RouteLeg
  returnPickup: RouteLeg
  requestedWaitSeconds: number
  maxWaitSeconds: number | null
  acceptsStops: boolean
  operatorLines?: readonly RateLine[]
  demandPremiumPpm?: number
  operatorMarginPpm?: number
  returnChargesPerMinute?: boolean
}): RoundTripComparison {
  checkLeg(input.outbound, 'outbound')
  checkLeg(input.inbound, 'inbound')
  checkLeg(input.returnPickup, 'returnPickup')
  const operatorLines = input.operatorLines ?? []
  const shared = {
    driver: input.driver,
    returnChargesPerMinute: input.returnChargesPerMinute ?? false,
    operatorLines,
    demandPremiumPpm: input.demandPremiumPpm ?? 0,
    card: null,
    operatorMarginPpm: input.operatorMarginPpm ?? 0,
  }
  const billedWait = billedStopWaitSeconds(input.requestedWaitSeconds, input.maxWaitSeconds)
  const occupied = foldRoute([input.outbound, input.inbound])
  const goingDriver = priceDriverRoute({
    driver: input.driver,
    pickup: input.pickup,
    occupied: input.outbound,
    billedWaitSeconds: 0,
  })
  const returnDriver = priceDriverRoute({
    driver: input.driver,
    pickup: input.returnPickup,
    occupied: input.inbound,
    billedWaitSeconds: 0,
  })
  const goingQuote = quoteFare({ ...shared, trip: tripOf(input.pickup, input.outbound, 0) })
  const returnQuote = quoteFare({ ...shared, trip: tripOf(input.returnPickup, input.inbound, 0) })
  let waitQuote: Quote | null = null
  let waitDriver: DriverRoutePrice | null = null
  if (input.acceptsStops) {
    waitDriver = priceDriverRoute({
      driver: input.driver,
      pickup: input.pickup,
      occupied,
      billedWaitSeconds: billedWait,
    })
    waitQuote = quoteFare({ ...shared, trip: tripOf(input.pickup, occupied, billedWait) })
  }
  const reminder = scheduledRideReminder()
  return {
    waitQuote,
    waitDriver,
    goingQuote,
    goingDriver,
    returnReminder: { ...reminder, quoteIfBookedLater: returnQuote },
    returnDriverIfBookedLater: returnDriver,
  }
}

/**
 * A stop change during the ride shows a new price.
 * The locked total stays until the rider confirms.
 */
export function confirmStopChange(input: {
  lockedTotalCents: number
  confirmed: boolean
  repricedTotalCents: number
}): { totalCents: number; replaced: boolean } {
  assertNonNegativeInt(input.lockedTotalCents, 'lockedTotalCents')
  assertNonNegativeInt(input.repricedTotalCents, 'repricedTotalCents')
  if (!input.confirmed) return { totalCents: input.lockedTotalCents, replaced: false }
  return { totalCents: input.repricedTotalCents, replaced: true }
}

export function assertNoOperatorStopFee(lines: readonly { id: string; label: string }[]): void {
  for (const line of lines) {
    if (line.id === 'operator-stop' || line.id === 'operator-wait') {
      throw new EngineError('STOP_FEE', 'there is no operator fee for a stop or a wait')
    }
  }
}
