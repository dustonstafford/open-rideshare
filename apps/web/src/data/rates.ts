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
  if (rates.minimumFareCents === null) return
  if (!Number.isSafeInteger(rates.minimumFareCents) || rates.minimumFareCents < 0) {
    throw new Error('minimum fare must be zero or more cents')
  }
}

/** Whole cents from the rate assistant, in the engine's microcent unit. */
export function microcentsFromCents(cents: number): number {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error('cents must be a non-negative integer')
  }
  return cents * MICROCENTS_PER_CENT
}
