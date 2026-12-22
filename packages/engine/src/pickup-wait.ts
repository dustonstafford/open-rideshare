import { EngineError } from './errors.js'
import { assertNonNegativeInt, minuteChargeMicro, MICROCENTS_PER_CENT, roundDivHalfAway } from './money.js'

/** Driver's free pickup grace. Whole minutes. Default 2. The range is 0 to 5. */
export const DEFAULT_PICKUP_GRACE_MINUTES = 2
export const MIN_PICKUP_GRACE_MINUTES = 0
export const MAX_PICKUP_GRACE_MINUTES = 5

/**
 * Extra pickup wait a rider can buy, in whole minutes.
 * Default 10. The range is 0 to 20. Zero hides the rider's button.
 */
export const DEFAULT_MAX_EXTRA_PICKUP_WAIT_MINUTES = 10
export const MIN_MAX_EXTRA_PICKUP_WAIT_MINUTES = 0
export const MAX_MAX_EXTRA_PICKUP_WAIT_MINUTES = 20

/** Blocks the rider can buy during the grace or the paid wait. */
export const PICKUP_WAIT_EXTENSION_MINUTES = [2, 5, 10] as const

export type PickupWaitExtensionMinutes = (typeof PICKUP_WAIT_EXTENSION_MINUTES)[number]

export function assertPickupGraceMinutes(minutes: number): void {
  if (!Number.isSafeInteger(minutes) || minutes < MIN_PICKUP_GRACE_MINUTES || minutes > MAX_PICKUP_GRACE_MINUTES) {
    throw new EngineError('BAD_CONFIG', 'pickup grace must be a whole number of minutes from 0 to 5')
  }
}

export function assertPickupGraceSeconds(seconds: number): void {
  if (!Number.isSafeInteger(seconds) || seconds % 60 !== 0) {
    throw new EngineError('BAD_CONFIG', 'pickup grace must be a whole number of minutes from 0 to 5')
  }
  assertPickupGraceMinutes(seconds / 60)
}

export function assertMaxExtraPickupWaitSeconds(seconds: number): void {
  if (!Number.isSafeInteger(seconds) || seconds % 60 !== 0) {
    throw new EngineError('BAD_CONFIG', 'max extra pickup wait must be a whole number of minutes from 0 to 20')
  }
  assertMaxExtraPickupWaitMinutes(seconds / 60)
}

export function assertMaxExtraPickupWaitMinutes(minutes: number): void {
  if (
    !Number.isSafeInteger(minutes) ||
    minutes < MIN_MAX_EXTRA_PICKUP_WAIT_MINUTES ||
    minutes > MAX_MAX_EXTRA_PICKUP_WAIT_MINUTES
  ) {
    throw new EngineError('BAD_CONFIG', 'max extra pickup wait must be a whole number of minutes from 0 to 20')
  }
}

export function isPickupWaitExtension(minutes: number): minutes is PickupWaitExtensionMinutes {
  return (PICKUP_WAIT_EXTENSION_MINUTES as readonly number[]).includes(minutes)
}

/**
 * When the pickup-wait clock starts.
 * The driver must be at the pickup pin. A scheduled ride does not start before its booked time.
 */
export function pickupWaitClockStartMs(input: {
  arrivedAtMs: number
  scheduledPickupAtMs: number | null
}): number {
  if (!Number.isSafeInteger(input.arrivedAtMs)) {
    throw new EngineError('NOT_INTEGER', 'arrivedAtMs must be a safe integer')
  }
  if (input.scheduledPickupAtMs === null) return input.arrivedAtMs
  if (!Number.isSafeInteger(input.scheduledPickupAtMs)) {
    throw new EngineError('NOT_INTEGER', 'scheduledPickupAtMs must be a safe integer')
  }
  return Math.max(input.arrivedAtMs, input.scheduledPickupAtMs)
}

export interface BillablePickupWaitInput {
  arrivedAtMs: number
  /** When the rider got in, or when the wait closed for billing. */
  endedAtMs: number
  /** Null on an on-demand ride. */
  scheduledPickupAtMs: number | null
  graceSeconds: number
  /** A rider no-show drops the wait charge. The empty drive is billed separately, with no fee. */
  noShow: boolean
}

/**
 * Seconds to bill on the Pickup wait line.
 * Time inside the grace is free. Time before the clock starts is free.
 * A no-show bills nothing for the wait, including time past the grace and unused extension minutes.
 */
export function billablePickupWaitSeconds(input: BillablePickupWaitInput): number {
  if (input.noShow) return 0
  if (!Number.isSafeInteger(input.endedAtMs)) {
    throw new EngineError('NOT_INTEGER', 'endedAtMs must be a safe integer')
  }
  if (!Number.isSafeInteger(input.graceSeconds) || input.graceSeconds < 0) {
    throw new EngineError('BAD_CONFIG', 'graceSeconds must be a non-negative integer')
  }
  const start = pickupWaitClockStartMs(input)
  if (input.endedAtMs <= start) return 0
  const elapsedSeconds = Math.floor((input.endedAtMs - start) / 1000)
  return Math.max(0, elapsedSeconds - input.graceSeconds)
}

/** Integer cents for a block of minutes at the driver's per-minute rate. Shown before the rider confirms. */
export function pickupWaitExtensionCents(perMinuteMicrocents: number, minutes: number): number {
  if (!isPickupWaitExtension(minutes)) {
    throw new EngineError('BAD_CONFIG', 'pickup wait extension must be 2, 5, or 10 minutes')
  }
  assertNonNegativeInt(perMinuteMicrocents, 'perMinuteMicrocents')
  const micro = minuteChargeMicro(perMinuteMicrocents, minutes * 60)
  return Number(roundDivHalfAway(micro, BigInt(MICROCENTS_PER_CENT)))
}

/**
 * Whether the rider can buy this block.
 * The sum of purchased extra minutes cannot pass the driver's max. Zero max allows nothing.
 */
export function canBuyPickupWaitExtension(input: {
  purchasedExtraSeconds: number
  maxExtraSeconds: number
  addMinutes: number
}): boolean {
  if (!isPickupWaitExtension(input.addMinutes)) return false
  if (!Number.isSafeInteger(input.purchasedExtraSeconds) || input.purchasedExtraSeconds < 0) return false
  if (!Number.isSafeInteger(input.maxExtraSeconds) || input.maxExtraSeconds < 0) return false
  return input.purchasedExtraSeconds + input.addMinutes * 60 <= input.maxExtraSeconds
}
