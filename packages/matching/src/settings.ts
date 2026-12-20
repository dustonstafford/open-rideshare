import { DEFAULT_ENGINE_CONFIG, NEW_USER_REVIEW_COUNT_MAX, NEW_USER_REVIEW_COUNT_MIN } from '@open-rideshare/engine'
import type { CardFee } from '@open-rideshare/engine'
import { MatchingError } from './errors.js'

export interface MatchingSettings {
  /**
   * Decline grace window after auto-accept, in seconds.
   * The product default is 45. The operator may move it only inside bounds
   * that are not set yet. This package does not invent those bounds.
   * An autonomous fleet uses this same window to accept or decline.
   */
  declineGraceSeconds: number
  /** Operator cap on pickup ETA. Null means off. A maximum pickup distance is deferred. */
  maxSearchEtaSeconds: number | null
  /** Operator cap on straight-line search radius, in meters. Null means off. */
  maxSearchRadiusMeters: number | null
  /**
   * How many times a decline may auto-pick the next option.
   * Null means no extra cap. The rider's filtered list is the limit.
   */
  maxFallbacks: number | null
  /** Free wait after the driver taps Arrived, before a rider no-show. Default 5 minutes. */
  riderNoShowWaitSeconds: number
  /**
   * If the driver has not started toward the pickup by this many seconds after
   * the no-show clock starts, the rider can rebook. The default is 3 minutes.
   * The clock starts when the grace window ends. It does not run for a chained
   * ride until the previous trip ends.
   */
  driverNoShowStartSeconds: number
  /**
   * How far past the quoted pickup, in seconds, lets the rider rebook.
   * The default is 10 minutes. Null turns this check off.
   */
  driverNoShowSlipSeconds: number | null
  /** Standby drivers notified for one request, best candidates first, all at once. */
  standbyNoticeLimit: number
  /** A fix older than this is left off the online list. The default matches the list refresh. */
  maxLocationAgeSeconds: number
  /** Standby prompt length. The window does not book a ride. */
  standbyWindowSeconds: number
  /** Driver cancels outside the grace window before the driver is put offline. */
  cancelsBeforeOffline: number
  /** Reviews before a person is no longer New. From the pricing engine default. */
  minimumReviews: number
  bestMatchCentsPerSecondOfWait: number
  bestMatchCentsPerStarBelowFive: number
  /** The return's extra time is charged at the driver's per-minute rate. */
  returnChargesPerMinute: boolean
  /** Off-app cancel fee. Null means off. No amount is shipped. */
  offAppCancelFeeCents: number | null
  /** Operator margin in parts per million. Default 0. Above 5% is refused by the pricing engine. */
  operatorMarginPpm: number
  /** Card schedule. Null means no card line. */
  card: CardFee | null
  /** Cap on per-driver fixed cost lines for one ride. From the pricing engine default. */
  perRideFixedCostCapCents: number | null
  /**
   * Per-ride operator fee for a human trip, in cents.
   * Default 0, which adds no line.
   */
  humanOperatorFeeCents: number
  /**
   * Per-ride operator fee for a self-driving trip, in cents.
   * Null uses the human-trip fee. The operator can set a different amount.
   */
  autonomousOperatorFeeCents: number | null
}

export const DEFAULT_MATCHING_SETTINGS: MatchingSettings = {
  declineGraceSeconds: 45,
  maxSearchEtaSeconds: null,
  maxSearchRadiusMeters: null,
  maxFallbacks: null,
  riderNoShowWaitSeconds: 5 * 60,
  driverNoShowStartSeconds: 3 * 60,
  driverNoShowSlipSeconds: 10 * 60,
  standbyNoticeLimit: 3,
  maxLocationAgeSeconds: 30,
  standbyWindowSeconds: 30,
  cancelsBeforeOffline: 2,
  minimumReviews: DEFAULT_ENGINE_CONFIG.minimumReviewsForRating,
  bestMatchCentsPerSecondOfWait: DEFAULT_ENGINE_CONFIG.bestMatchCentsPerSecondOfWait,
  bestMatchCentsPerStarBelowFive: DEFAULT_ENGINE_CONFIG.bestMatchCentsPerStarBelowFive,
  returnChargesPerMinute: DEFAULT_ENGINE_CONFIG.returnChargesPerMinute,
  offAppCancelFeeCents: DEFAULT_ENGINE_CONFIG.offAppCancelFeeCents,
  operatorMarginPpm: DEFAULT_ENGINE_CONFIG.operatorMarginPpm,
  card: DEFAULT_ENGINE_CONFIG.cardProcessing,
  perRideFixedCostCapCents: DEFAULT_ENGINE_CONFIG.perRideFixedCostCapCents,
  humanOperatorFeeCents: 0,
  autonomousOperatorFeeCents: null,
}

function assertWhole(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new MatchingError('BAD_SETTINGS', `${name} must be a non-negative integer`)
  }
}

function assertNullableWhole(value: number | null, name: string): void {
  if (value === null) return
  assertWhole(value, name)
}

/** Fill omitted settings from the defaults, then refuse a value that cannot be applied. */
export function resolveSettings(partial: Partial<MatchingSettings> = {}): MatchingSettings {
  const settings: MatchingSettings = { ...DEFAULT_MATCHING_SETTINGS }
  for (const key of Object.keys(partial) as (keyof MatchingSettings)[]) {
    const value = partial[key]
    if (value !== undefined) {
      // Partial values are the same types as the resolved settings.
      Object.assign(settings, { [key]: value })
    }
  }
  assertWhole(settings.declineGraceSeconds, 'declineGraceSeconds')
  assertNullableWhole(settings.maxSearchEtaSeconds, 'maxSearchEtaSeconds')
  assertNullableWhole(settings.maxSearchRadiusMeters, 'maxSearchRadiusMeters')
  assertNullableWhole(settings.maxFallbacks, 'maxFallbacks')
  assertWhole(settings.riderNoShowWaitSeconds, 'riderNoShowWaitSeconds')
  assertWhole(settings.driverNoShowStartSeconds, 'driverNoShowStartSeconds')
  assertNullableWhole(settings.driverNoShowSlipSeconds, 'driverNoShowSlipSeconds')
  assertWhole(settings.maxLocationAgeSeconds, 'maxLocationAgeSeconds')
  assertWhole(settings.standbyWindowSeconds, 'standbyWindowSeconds')
  if (!Number.isSafeInteger(settings.cancelsBeforeOffline) || settings.cancelsBeforeOffline < 1) {
    throw new MatchingError('BAD_SETTINGS', 'cancelsBeforeOffline must be at least 1')
  }
  if (
    !Number.isSafeInteger(settings.minimumReviews) ||
    settings.minimumReviews < NEW_USER_REVIEW_COUNT_MIN ||
    settings.minimumReviews > NEW_USER_REVIEW_COUNT_MAX
  ) {
    throw new MatchingError('BAD_SETTINGS', 'minimumReviews must be from 1 to 20')
  }
  if (!Number.isSafeInteger(settings.standbyNoticeLimit) || settings.standbyNoticeLimit < 1) {
    throw new MatchingError('BAD_SETTINGS', 'standbyNoticeLimit must be at least 1')
  }
  assertWhole(settings.bestMatchCentsPerSecondOfWait, 'bestMatchCentsPerSecondOfWait')
  assertWhole(settings.bestMatchCentsPerStarBelowFive, 'bestMatchCentsPerStarBelowFive')
  assertWhole(settings.operatorMarginPpm, 'operatorMarginPpm')
  assertNullableWhole(settings.offAppCancelFeeCents, 'offAppCancelFeeCents')
  assertNullableWhole(settings.perRideFixedCostCapCents, 'perRideFixedCostCapCents')
  assertWhole(settings.humanOperatorFeeCents, 'humanOperatorFeeCents')
  assertNullableWhole(settings.autonomousOperatorFeeCents, 'autonomousOperatorFeeCents')
  if (settings.card) {
    assertWhole(settings.card.ppm, 'card.ppm')
    assertWhole(settings.card.fixedCents, 'card.fixedCents')
    if (settings.card.ppm >= 1_000_000) {
      throw new MatchingError('BAD_SETTINGS', 'card percentage must be under 100%')
    }
  }
  return settings
}
