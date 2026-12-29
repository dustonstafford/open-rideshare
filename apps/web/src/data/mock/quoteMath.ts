import { addMinutes } from '../../domain/time'
import { curvedLine, haversineMeters, milliMiles, pathMeters, type LngLat } from '../../domain/geo'
import type { RideCandidate } from '../../domain/match'
import type { ReceiptLine } from '../../domain/receipt'
import { sumCents } from '../../domain/money'
import type { DriverRecord } from './drivers'

export interface FareParts {
  perMileCents: number
  perMinuteCents: number
  pickupCents: number
  returnCents: number
  highDemandCents: number
  pickupMilli: number
  tripMilli: number
  rideMinutes: number
  pickupMinutes: number
}

export function centsFor(rateCents: number, milliUnits: number): number {
  return Math.round((rateCents * milliUnits) / 1000)
}

export function minutesFor(milli: number, perMileTimes10: number, minimum: number): number {
  return Math.max(minimum, Math.round((milli * perMileTimes10) / 10_000))
}

/** Sample fares for the in-memory demo. The operator quote is quoteTrip in src/maps/trip.ts. */
export function quoteDriver(
  driver: DriverRecord,
  pickup: LngLat,
  dropoff: LngLat,
  tripMeters: number,
  now: Date,
): { candidate: RideCandidate; parts: FareParts } {
  const tripMilli = milliMiles(tripMeters)
  const perMileCents = centsFor(driver.perMileCents, tripMilli)
  const rideMinutes = minutesFor(tripMilli, 32, 4)
  const perMinuteCents = rideMinutes * driver.perMinuteCents

  const pickupMilli = milliMiles(haversineMeters(driver, pickup))
  const pickupMinutes = minutesFor(pickupMilli, 36, 2) + (driver.standby ? 1 : 0)
  const pickupCents =
    centsFor(driver.perMileCents, pickupMilli) + pickupMinutes * driver.perMinuteCents

  const startMilli = milliMiles(haversineMeters(driver, { lng: driver.zoneLng, lat: driver.zoneLat }))
  const endMilli = milliMiles(haversineMeters(dropoff, { lng: driver.zoneLng, lat: driver.zoneLat }))
  const extraMilli = Math.max(0, endMilli - startMilli)
  const returnCents = centsFor(driver.perMileCents, extraMilli)

  const minutesUntilPickup = pickupMinutes
  const highDemandCents = driver.highDemandCents
  const driverShareCents = perMileCents + perMinuteCents + pickupCents + returnCents + highDemandCents
  const parts: FareParts = {
    perMileCents,
    perMinuteCents,
    pickupCents,
    returnCents,
    highDemandCents,
    pickupMilli,
    tripMilli,
    rideMinutes,
    pickupMinutes,
  }
  const operatorFeeCents = sumCents(operatorLinesFor(pickupMilli, tripMilli, driverShareCents).map((line) => line.amountCents))
  const totalCents = driverShareCents + operatorFeeCents
  return {
    parts,
    candidate: {
      id: driver.id,
      totalCents,
      operatorFeeCents,
      driverShareCents,
      firstName: driver.firstName,
      make: driver.make,
      model: driver.model,
      seats: driver.seats,
      rating: driver.rating,
      reviewCount: driver.reviewCount,
      minutesUntilPickup,
      pickupAt: addMinutes(now, minutesUntilPickup),
      rideMinutes,
      dropoffAt: addMinutes(now, minutesUntilPickup + rideMinutes),
      pickupGraceMinutes: driver.pickupGraceMinutes ?? 2,
      wheelchairAccessible: driver.wheelchairAccessible ?? false,
      wavVerified: driver.wavVerified ?? false,
      carriesFoldingWheelchair: driver.carriesFoldingWheelchair ?? true,
      operatorChecks: {
        backgroundCheckOnFile: driver.backgroundCheckOnFile,
        vehicleInspectionOnFile: driver.vehicleInspectionOnFile,
      },
      ...(driver.vehicleKind ? { vehicleKind: driver.vehicleKind } : {}),
      ...(driver.fleetId ? { fleetId: driver.fleetId } : {}),
      ...(driver.fleetName ? { fleetName: driver.fleetName } : {}),
    },
  }
}

export function routeBetween(from: LngLat, to: LngLat): { points: LngLat[]; meters: number } {
  const points = curvedLine(from, to)
  return { points, meters: pathMeters(points) }
}

export function operatorLinesFor(
  pickupMilli: number,
  tripMilli: number,
  driverFareCents: number,
): ReceiptLine[] {
  const insurance = centsFor(6, pickupMilli + tripMilli)
  const card = 30 + Math.round((driverFareCents * 2) / 100)
  const servers = 20
  return [
    { label: 'Ride-period insurance', costType: 'Ride-period insurance', amountCents: insurance },
    { label: 'Card processing', costType: 'Card processing', amountCents: card },
    { label: 'Servers and hosting', costType: 'Servers and hosting', amountCents: servers },
  ]
}

export function driverFareCents(parts: FareParts): number {
  return (
    parts.perMileCents +
    parts.perMinuteCents +
    parts.pickupCents +
    parts.returnCents +
    parts.highDemandCents
  )
}

export function quotedTotal(parts: FareParts): number {
  return driverFareCents(parts) + sumCents(operatorLinesFor(parts.pickupMilli, parts.tripMilli, driverFareCents(parts)).map((line) => line.amountCents))
}
