import { checkPublishedRates, MICROCENTS_PER_CENT } from '@open-rideshare/engine'
import type { DriverRatesRecord } from './records'

/**
 * The pricing engine is the gate for a published rate.
 * The wage module is off, so this check does not apply an operator floor.
 * Receipt math stays in the engine; this function does not invent a fare.
 */
export function assertPublishableRates(rates: DriverRatesRecord): void {
  const check = checkPublishedRates(
    {
      perMileMicrocents: rates.perMileMicrocents,
      perMinuteMicrocents: rates.perMinuteMicrocents,
    },
    {
      wageModuleEnabled: false,
      floorPerMileMicrocents: 0,
      floorPerMinuteMicrocents: 0,
      ceilingPerMileMicrocents: null,
      ceilingPerMinuteMicrocents: null,
    },
  )
  if (!check.ok) throw new Error(check.reasons.join(' '))
  if (rates.minimumFareCents !== null && rates.minimumFareCents !== undefined) {
    if (!Number.isSafeInteger(rates.minimumFareCents) || rates.minimumFareCents < 0) {
      throw new Error('minimum fare must be zero or more cents')
    }
  }
  if (
    rates.pickupGraceMinutes !== undefined &&
    (!Number.isSafeInteger(rates.pickupGraceMinutes) || rates.pickupGraceMinutes < 0 || rates.pickupGraceMinutes > 5)
  ) {
    throw new Error('pickup grace must be 0 to 5 minutes')
  }
  if (
    rates.maxExtraPickupWaitMinutes !== undefined &&
    (!Number.isSafeInteger(rates.maxExtraPickupWaitMinutes) ||
      rates.maxExtraPickupWaitMinutes < 0 ||
      rates.maxExtraPickupWaitMinutes > 20)
  ) {
    throw new Error('max extra pickup wait must be 0 to 20 minutes')
  }
}

/** Whole cents from the rate assistant, in the engine's microcent unit. */
export function microcentsFromCents(cents: number): number {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error('cents must be a non-negative integer')
  }
  return cents * MICROCENTS_PER_CENT
}
