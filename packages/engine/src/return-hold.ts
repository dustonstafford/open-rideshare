import { EngineError } from './errors.js'
import {
  assertNonNegativeInt,
  MICROCENTS_PER_CENT,
  mileChargeMicro,
  minuteChargeMicro,
  roundDivHalfAway,
} from './money.js'

export function extraDistanceMilli(bookingMilliMiles: number, dropoffMilliMiles: number): number {
  assertNonNegativeInt(bookingMilliMiles, 'bookingMilliMiles')
  assertNonNegativeInt(dropoffMilliMiles, 'dropoffMilliMiles')
  return Math.max(0, dropoffMilliMiles - bookingMilliMiles)
}

/** Distance still beyond the booking distance. Never negative. */
export function distanceLeftMilli(closestToTargetMilli: number, bookingDistanceMilli: number): number {
  assertNonNegativeInt(closestToTargetMilli, 'closestToTargetMilli')
  assertNonNegativeInt(bookingDistanceMilli, 'bookingDistanceMilli')
  return Math.max(0, closestToTargetMilli - bookingDistanceMilli)
}

export interface ReturnQuoteInput {
  bookingDistanceMilliMiles: number
  dropoffDistanceMilliMiles: number
  perMileMicrocents: number
  perMinuteMicrocents: number
  /** Predicted seconds for the extra distance only. */
  extraSeconds: number
  chargePerMinute: boolean
}

export interface ReturnQuote {
  extraMilliMiles: number
  mileChargeCents: number
  minuteChargeCents: number
  heldCents: number
}

/** The held amount is the driver's rates times the extra return. The cushion is not included. */
export function quoteReturn(input: ReturnQuoteInput): ReturnQuote {
  const extra = extraDistanceMilli(input.bookingDistanceMilliMiles, input.dropoffDistanceMilliMiles)
  const mileMicro = mileChargeMicro(input.perMileMicrocents, extra)
  const minuteMicro = input.chargePerMinute
    ? minuteChargeMicro(input.perMinuteMicrocents, input.extraSeconds)
    : 0n
  const mileChargeCents = Number(roundDivHalfAway(mileMicro, BigInt(MICROCENTS_PER_CENT)))
  const minuteChargeCents = Number(roundDivHalfAway(minuteMicro, BigInt(MICROCENTS_PER_CENT)))
  return {
    extraMilliMiles: extra,
    mileChargeCents,
    minuteChargeCents,
    heldCents: mileChargeCents + minuteChargeCents,
  }
}

/** Deadline only. Does not change the held amount. */
export function holdDeadlineSeconds(predictedSeconds: number, cushionPpm: number): number {
  assertNonNegativeInt(predictedSeconds, 'predictedSeconds')
  assertNonNegativeInt(cushionPpm, 'cushionPpm')
  const cushion = Number(
    roundDivHalfAway(BigInt(predictedSeconds) * BigInt(cushionPpm), 1_000_000n),
  )
  return predictedSeconds + cushion
}

export interface ProgressFraction {
  numer: number
  denom: number
}

export function mileProgress(returnDistanceMilli: number, distanceLeft: number): ProgressFraction {
  assertNonNegativeInt(returnDistanceMilli, 'returnDistanceMilli')
  assertNonNegativeInt(distanceLeft, 'distanceLeft')
  if (returnDistanceMilli === 0) return { numer: 0, denom: 1 }
  const covered = Math.max(0, Math.min(returnDistanceMilli, returnDistanceMilli - distanceLeft))
  return { numer: covered, denom: returnDistanceMilli }
}

export function timeProgress(startingSeconds: number, timeLeftSeconds: number): ProgressFraction {
  assertNonNegativeInt(startingSeconds, 'startingSeconds')
  assertNonNegativeInt(timeLeftSeconds, 'timeLeftSeconds')
  if (startingSeconds === 0) return { numer: 0, denom: 1 }
  const covered = Math.max(0, Math.min(startingSeconds, startingSeconds - timeLeftSeconds))
  return { numer: covered, denom: startingSeconds }
}

function assertK(kMilli: number): void {
  if (!Number.isInteger(kMilli) || kMilli < 1250 || kMilli > 4000) {
    throw new EngineError('K_OUT_OF_RANGE', 'return pay k must be from 1.25 to 4')
  }
}

/** Charge times p^k, in cents. kMilli of 2000 is the exact square. */
export function partialCents(
  chargeCents: number,
  progress: ProgressFraction,
  kMilli: number,
): number {
  assertNonNegativeInt(chargeCents, 'chargeCents')
  assertK(kMilli)
  if (progress.denom <= 0) throw new EngineError('BAD_PROGRESS', 'progress denominator must be above 0')
  if (progress.numer <= 0) return 0
  if (progress.numer >= progress.denom) return chargeCents
  const micro = BigInt(chargeCents) * BigInt(MICROCENTS_PER_CENT)
  if (kMilli === 2000) {
    const numer = micro * BigInt(progress.numer) * BigInt(progress.numer)
    const denom = BigInt(progress.denom) * BigInt(progress.denom) * BigInt(MICROCENTS_PER_CENT)
    return Number(roundDivHalfAway(numer, denom))
  }
  const factor = Math.pow(progress.numer / progress.denom, kMilli / 1000)
  const ppm = Math.round(factor * 1_000_000)
  return Number(roundDivHalfAway(micro * BigInt(ppm), 1_000_000n * BigInt(MICROCENTS_PER_CENT)))
}

export interface PartialPayInput {
  mileChargeCents: number
  minuteChargeCents: number
  mile: ProgressFraction
  time: ProgressFraction
  kMilli: number
  /** A manual go-offline during the hold forfeits the return. A lost signal does not. */
  manualOffline: boolean
}

export interface PartialPay {
  mileEarnedCents: number
  minuteEarnedCents: number
  earnedCents: number
  releasedCents: number
  forfeited: boolean
}

/**
 * Each part pays its own charge times p^k. The two dollar amounts are the weights.
 * There is no second 50/50 split.
 */
export function settleReturn(input: PartialPayInput): PartialPay {
  const held = input.mileChargeCents + input.minuteChargeCents
  if (input.manualOffline) {
    return {
      mileEarnedCents: 0,
      minuteEarnedCents: 0,
      earnedCents: 0,
      releasedCents: held,
      forfeited: true,
    }
  }
  const mileEarnedCents = partialCents(input.mileChargeCents, input.mile, input.kMilli)
  const minuteEarnedCents = partialCents(input.minuteChargeCents, input.time, input.kMilli)
  const earnedCents = mileEarnedCents + minuteEarnedCents
  return {
    mileEarnedCents,
    minuteEarnedCents,
    earnedCents,
    releasedCents: held - earnedCents,
    forfeited: false,
  }
}

export function chainDropsReturn(heldCents: number): PartialPay {
  assertNonNegativeInt(heldCents, 'heldCents')
  return {
    mileEarnedCents: 0,
    minuteEarnedCents: 0,
    earnedCents: 0,
    releasedCents: heldCents,
    forfeited: false,
  }
}
