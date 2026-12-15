import {
  assertMaxExtraPickupWaitSeconds,
  assertNoOperatorStopFee,
  assertPickupGraceSeconds,
  billedStopWaitSeconds,
  extraDistanceMilli,
  foldRoute,
  operatorFeeCents,
  operatorTripFeeLine,
  quoteFare,
} from '@open-rideshare/engine'
import type { TripUsage } from '@open-rideshare/engine'
import { MatchingError } from './errors.js'
import type { Routing, RouteLeg } from './ports.js'
import type { MatchingSettings } from './settings.js'
import type { DriverRecord, FareOffer, LatLng, NormalizedRequest, VehicleKind } from './types.js'

export interface QuoteOk {
  ok: true
  offer: FareOffer
}

export interface QuoteNo {
  ok: false
  reason: 'no_route' | 'unpriceable'
}

function wholeLeg(leg: RouteLeg | null): RouteLeg | null {
  if (!leg) return null
  if (!Number.isSafeInteger(leg.milliMiles) || leg.milliMiles < 0) return null
  if (!Number.isSafeInteger(leg.seconds) || leg.seconds < 0) return null
  return leg
}

function blankOffer(input: {
  driver: DriverRecord
  kind: VehicleKind
  fleetId: string | null
  quote: FareOffer['quote']
  petFeeCents: number
  cleaningCapCents: number | null
  pickupSeconds: number
  rideSeconds: number
  returnIfBookedLaterCents: number | null
}): FareOffer {
  return {
    driverId: input.driver.driverId,
    vehicleId: input.driver.vehicle.vehicleId,
    vehicleKind: input.kind,
    fleetId: input.fleetId,
    make: input.driver.vehicle.make,
    model: input.driver.vehicle.model,
    seats: input.driver.vehicle.seats,
    totalFareCents: input.quote.totalCents + input.petFeeCents,
    petFeeCents: input.petFeeCents,
    cleaningCapCents: input.cleaningCapCents,
    pickupGraceSeconds: input.driver.pickupGraceSeconds,
    pickupSeconds: input.pickupSeconds,
    rideSeconds: input.rideSeconds,
    dropoffSeconds: input.pickupSeconds + input.rideSeconds,
    ratingStatus: 'new',
    averageMilliStars: null,
    preselected: false,
    quote: input.quote,
    returnIfBookedLaterCents: input.returnIfBookedLaterCents,
  }
}

function linesForKind(
  lines: DriverRecord['operatorLines'],
  settings: MatchingSettings,
  kind: VehicleKind,
): DriverRecord['operatorLines'] {
  const cents = operatorFeeCents(
    { humanCents: settings.humanOperatorFeeCents, autonomousCents: settings.autonomousOperatorFeeCents },
    kind,
  )
  const fee = operatorTripFeeLine(cents, kind)
  return fee ? [...lines, fee] : [...lines]
}

/**
 * Price one driver for one request with the pricing engine.
 * The flat pet fee is driver money. It is added here, not as an operator line.
 * A service animal by itself never adds it. A pet on the same ride still does.
 */
export function quoteDriver(input: {
  driver: DriverRecord
  kind: VehicleKind
  fleetId: string | null
  request: NormalizedRequest
  settings: MatchingSettings
  routing: Routing
  origin: LatLng
  holdSeconds: number
}): QuoteOk | QuoteNo {
  if (!Number.isSafeInteger(input.holdSeconds) || input.holdSeconds < 0) {
    return { ok: false, reason: 'unpriceable' }
  }
  try {
    assertPickupGraceSeconds(input.driver.pickupGraceSeconds)
    assertMaxExtraPickupWaitSeconds(input.driver.maxExtraPickupWaitSeconds)
  } catch {
    return { ok: false, reason: 'unpriceable' }
  }
  const pickup = wholeLeg(input.routing.route({ from: input.origin, to: input.request.pickup }))
  if (!pickup) return { ok: false, reason: 'no_route' }
  const petFeeCents = input.request.pet ? input.driver.petFeeCents : 0
  if (!Number.isSafeInteger(petFeeCents) || petFeeCents < 0) return { ok: false, reason: 'unpriceable' }
  const cleaningCapCents = input.request.pet ? input.driver.cleaningCapCents : null
  const waitSeconds =
    input.request.shape === 'round_wait' ? input.request.requestedWaitSeconds : input.request.stopWaitSeconds
  const billedWait = billedStopWaitSeconds(waitSeconds, input.driver.maxStopWaitSeconds)

  const price = (trip: TripUsage) => {
    const quote = quoteFare({
      driver: {
        perMileMicrocents: input.driver.perMileMicrocents,
        perMinuteMicrocents: input.driver.perMinuteMicrocents,
        minimumFareCents: input.driver.minimumFareCents,
      },
      trip,
      returnChargesPerMinute: input.settings.returnChargesPerMinute,
      operatorLines: linesForKind(input.driver.operatorLines, input.settings, input.kind),
      demandPremiumPpm: input.driver.demandPremiumPpm,
      card: input.settings.card,
      operatorMarginPpm: input.settings.operatorMarginPpm,
      perRideFixedCostCapCents: input.settings.perRideFixedCostCapCents,
    })
    assertNoOperatorStopFee(quote.lines)
    return quote
  }

  if (input.request.shape === 'direct') {
    const occupied = wholeLeg(
      input.routing.route({
        from: input.request.pickup,
        to: input.request.dropoff,
        via: input.request.stops,
      }),
    )
    if (!occupied) return { ok: false, reason: 'no_route' }
    const target = input.routing.returnTarget?.(input.driver.driverId, input.request.dropoff) ?? null
    let extraMilli = 0
    let extraSeconds = 0
    if (target) {
      if (
        !Number.isSafeInteger(target.bookingDistanceMilliMiles) ||
        !Number.isSafeInteger(target.dropoffDistanceMilliMiles) ||
        !Number.isSafeInteger(target.extraSeconds)
      ) {
        return { ok: false, reason: 'unpriceable' }
      }
      extraMilli = extraDistanceMilli(target.bookingDistanceMilliMiles, target.dropoffDistanceMilliMiles)
      extraSeconds = target.extraSeconds
    }
    const quote = price({
      occupiedMilliMiles: occupied.milliMiles,
      occupiedSeconds: occupied.seconds,
      pickupMilliMiles: pickup.milliMiles,
      pickupSeconds: pickup.seconds,
      returnExtraMilliMiles: extraMilli,
      returnExtraSeconds: extraSeconds,
      stopWaitSeconds: billedWait,
      pickupWaitSeconds: 0,
    })
    return {
      ok: true,
      offer: blankOffer({
        driver: input.driver,
        kind: input.kind,
        fleetId: input.fleetId,
        quote,
        petFeeCents,
        cleaningCapCents,
        pickupSeconds: input.holdSeconds + pickup.seconds,
        rideSeconds: occupied.seconds + billedWait,
        returnIfBookedLaterCents: null,
      }),
    }
  }

  const returnTo = input.request.returnTo
  if (!returnTo) throw new MatchingError('BAD_REQUEST', 'a round trip needs a return point')
  const outbound = wholeLeg(
    input.routing.route({
      from: input.request.pickup,
      to: input.request.dropoff,
      via: input.request.stops,
    }),
  )
  const inbound = wholeLeg(input.routing.route({ from: input.request.dropoff, to: returnTo }))
  if (!outbound || !inbound) return { ok: false, reason: 'no_route' }
  const later = price({
    occupiedMilliMiles: inbound.milliMiles,
    occupiedSeconds: inbound.seconds,
    pickupMilliMiles: 0,
    pickupSeconds: 0,
    returnExtraMilliMiles: 0,
    returnExtraSeconds: 0,
    stopWaitSeconds: 0,
    pickupWaitSeconds: 0,
  })
  if (input.request.shape === 'round_two') {
    const quote = price({
      occupiedMilliMiles: outbound.milliMiles,
      occupiedSeconds: outbound.seconds,
      pickupMilliMiles: pickup.milliMiles,
      pickupSeconds: pickup.seconds,
      returnExtraMilliMiles: 0,
      returnExtraSeconds: 0,
      stopWaitSeconds: 0,
      pickupWaitSeconds: 0,
    })
    return {
      ok: true,
      offer: blankOffer({
        driver: input.driver,
        kind: input.kind,
        fleetId: input.fleetId,
        quote,
        petFeeCents,
        cleaningCapCents,
        pickupSeconds: input.holdSeconds + pickup.seconds,
        rideSeconds: outbound.seconds,
        returnIfBookedLaterCents: later.totalCents,
      }),
    }
  }
  const occupied = foldRoute([outbound, inbound])
  const quote = price({
    occupiedMilliMiles: occupied.milliMiles,
    occupiedSeconds: occupied.seconds,
    pickupMilliMiles: pickup.milliMiles,
    pickupSeconds: pickup.seconds,
    returnExtraMilliMiles: 0,
    returnExtraSeconds: 0,
    stopWaitSeconds: billedWait,
    pickupWaitSeconds: 0,
  })
  return {
    ok: true,
    offer: blankOffer({
      driver: input.driver,
      kind: input.kind,
      fleetId: input.fleetId,
      quote,
      petFeeCents,
      cleaningCapCents,
      pickupSeconds: input.holdSeconds + pickup.seconds,
      rideSeconds: occupied.seconds + billedWait,
      returnIfBookedLaterCents: later.totalCents,
    }),
  }
}

/** Driver-side pet fee for a receipt. The pricing engine does not have this line. */
export function driverPetFeeLine(cents: number): {
  id: 'driver-pet-fee'
  label: 'Pet fee'
  side: 'driver'
  costType: null
  cents: number
} | null {
  if (cents === 0) return null
  return { id: 'driver-pet-fee', label: 'Pet fee', side: 'driver', costType: null, cents }
}
