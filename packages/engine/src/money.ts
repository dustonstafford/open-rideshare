import { EngineError } from './errors.js'

/**
 * 1 cent = 1_000_000 microcents.
 * Rates stay in microcents so a price such as $0.355 per minute is exact
 * until a receipt line is rounded to cents.
 */
export const MICROCENTS_PER_CENT = 1_000_000

/** 1_000_000 ppm = 100%. 29_000 ppm = 2.9%. 500_000 ppm = 50%. */
export const PPM_SCALE = 1_000_000

/** International mile, in millimeters. 1 mile = 1.609344 km. */
export const METERS_PER_MILE_NUMERATOR = 1_609_344
export const METERS_PER_MILE_DENOMINATOR = 1_000

export function assertInt(n: number, name: string): void {
  if (typeof n !== 'number' || !Number.isSafeInteger(n)) {
    throw new EngineError('NOT_INTEGER', `${name} must be a safe integer`)
  }
}

export function assertNonNegativeInt(n: number, name: string): void {
  assertInt(n, name)
  if (n < 0) throw new EngineError('NEGATIVE', `${name} must be >= 0`)
}

/**
 * Round numer/denom to the nearest integer. A tie (remainder * 2 === divisor)
 * rounds away from zero.
 */
export function roundDivHalfAway(numer: bigint, denom: bigint): bigint {
  if (denom === 0n) throw new EngineError('DIV_ZERO', 'division by zero')
  const negative = (numer < 0n) !== (denom < 0n)
  const a = numer < 0n ? -numer : numer
  const b = denom < 0n ? -denom : denom
  const quotient = a / b
  const remainder = a % b
  const rounded = remainder * 2n >= b ? quotient + 1n : quotient
  return negative ? -rounded : rounded
}

export function microcentsToCents(microcents: bigint): number {
  const cents = roundDivHalfAway(microcents, BigInt(MICROCENTS_PER_CENT))
  if (cents > BigInt(Number.MAX_SAFE_INTEGER) || cents < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new EngineError('OVERFLOW', 'cent amount is not a safe integer')
  }
  return Number(cents)
}

export function centsToMicro(cents: number): bigint {
  assertInt(cents, 'cents')
  return BigInt(cents) * BigInt(MICROCENTS_PER_CENT)
}

/** Per-mile rate (microcents per mile) times thousandths of a mile. */
export function mileChargeMicro(microcentsPerMile: number, milliMiles: number): bigint {
  assertInt(microcentsPerMile, 'microcentsPerMile')
  assertNonNegativeInt(milliMiles, 'milliMiles')
  return roundDivHalfAway(BigInt(microcentsPerMile) * BigInt(milliMiles), 1000n)
}

/** Per-minute rate (microcents per minute) times whole seconds. */
export function minuteChargeMicro(microcentsPerMinute: number, seconds: number): bigint {
  assertInt(microcentsPerMinute, 'microcentsPerMinute')
  assertNonNegativeInt(seconds, 'seconds')
  return roundDivHalfAway(BigInt(microcentsPerMinute) * BigInt(seconds), 60n)
}

/** Apply an integer parts-per-million fraction to an integer cent amount. */
export function applyPpm(cents: number, ppm: number): number {
  assertInt(cents, 'cents')
  assertInt(ppm, 'ppm')
  return Number(roundDivHalfAway(BigInt(cents) * BigInt(ppm), BigInt(PPM_SCALE)))
}

export function formatDollars(cents: number): string {
  assertInt(cents, 'cents')
  const sign = cents < 0 ? '-' : ''
  const absolute = Math.abs(cents)
  const dollars = Math.floor(absolute / 100)
  const remainder = (absolute % 100).toString().padStart(2, '0')
  return `${sign}$${dollars}.${remainder}`
}

export function sumCents(amounts: readonly number[]): number {
  let total = 0
  for (const amount of amounts) {
    assertInt(amount, 'cents')
    total += amount
  }
  return total
}

/** meters → thousandths of a mile, half away from zero. */
export function metersToMilliMiles(meters: number): number {
  assertNonNegativeInt(meters, 'meters')
  return Number(
    roundDivHalfAway(BigInt(meters) * 1_000_000n, BigInt(METERS_PER_MILE_NUMERATOR)),
  )
}

/**
 * Smallest T such that T minus the rounded variable fee minus the fixed fee
 * is at least `preFeeCents`. The fee lines are then adjusted so they sum to
 * T - preFeeCents exactly (a slack cent, when rounding leaves one, is added
 * to the last part).
 */
export function grossUp(input: {
  preFeeCents: number
  parts: readonly { id: string; ppm: number; fixedCents: number }[]
}): { totalCents: number; fees: { id: string; cents: number }[] } {
  assertNonNegativeInt(input.preFeeCents, 'preFeeCents')
  let ppm = 0
  let fixed = 0
  for (const part of input.parts) {
    assertNonNegativeInt(part.ppm, `${part.id} ppm`)
    assertNonNegativeInt(part.fixedCents, `${part.id} fixedCents`)
    ppm += part.ppm
    fixed += part.fixedCents
  }
  if (ppm >= PPM_SCALE) {
    throw new EngineError('BAD_RATE', 'combined percentage must be under 100%')
  }
  if (input.parts.length === 0 || (ppm === 0 && fixed === 0)) {
    return { totalCents: input.preFeeCents, fees: input.parts.map((part) => ({ id: part.id, cents: 0 })) }
  }
  // A $0 charge has nothing for a processor or a percentage fee to collect.
  if (input.preFeeCents === 0) {
    return { totalCents: 0, fees: input.parts.map((part) => ({ id: part.id, cents: 0 })) }
  }
  if (ppm === 0) {
    return {
      totalCents: input.preFeeCents + fixed,
      fees: input.parts.map((part) => ({ id: part.id, cents: part.fixedCents })),
    }
  }

  const denom = PPM_SCALE - ppm
  const upper =
    Number(
      (BigInt(input.preFeeCents + fixed) * BigInt(PPM_SCALE) + BigInt(denom) - 1n) / BigInt(denom),
    ) +
    3 +
    input.parts.length
  const lower = input.preFeeCents + fixed

  for (let total = lower; total <= upper; total += 1) {
    const raw = input.parts.map((part) => ({
      id: part.id,
      cents:
        Number(roundDivHalfAway(BigInt(total) * BigInt(part.ppm), BigInt(PPM_SCALE))) + part.fixedCents,
    }))
    const rawSum = raw.reduce((sum, part) => sum + part.cents, 0)
    if (total - rawSum >= input.preFeeCents) {
      const feeTotal = total - input.preFeeCents
      const slack = feeTotal - rawSum
      const last = raw[raw.length - 1]
      if (last && slack !== 0) last.cents += slack
      if (raw.some((part) => part.cents < 0)) {
        throw new EngineError('GROSS_UP', 'gross-up split went negative')
      }
      return { totalCents: total, fees: raw }
    }
  }
  throw new EngineError('GROSS_UP', 'could not cover the pre-fee amount')
}
