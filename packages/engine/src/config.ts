import { EngineError } from './errors.js'
import { assertInt, assertNonNegativeInt, PPM_SCALE } from './money.js'

/**
 * Example card-processing bill. It is not the default and it is not inside
 * the gross-up formula. Pass it as `cardProcessing` when the operator's
 * processor matches this schedule.
 */
export const EXAMPLE_STRIPE_US_CARD_PROCESSING = {
  ppm: 29_000,
  fixedCents: 30,
} as const

export type PayoutTiming = 'after_hold' | 'daily_batch' | 'weekly_batch' | 'manual'

/** Inclusive bounds on reviews before a person is no longer new. Default 5. */
export const NEW_USER_REVIEW_COUNT_MIN = 1
export const NEW_USER_REVIEW_COUNT_MAX = 20

/** Hard cap on the optional operator margin. 50_000 ppm = 5% of the fare before the margin. */
export const OPERATOR_MARGIN_CAP_PPM = 50_000

/**
 * Names of the payment operations a provider implements.
 * The engine does not charge, transfer, pay out, or refund.
 */
export const PAYMENT_OPERATIONS = ['charge', 'transfer', 'payout', 'refund'] as const

export interface CardProcessingConfig {
  /** Variable share of the charged total, in ppm. 29_000 = 2.9%. */
  ppm: number
  fixedCents: number
}

export interface EngineConfig {
  wageModuleEnabled: boolean
  /** Applied only while the wage module is on. 0 means no floor. */
  floorPerMileMicrocents: number
  floorPerMinuteMicrocents: number
  /** Applied whenever set, including while the wage module is off. Null means no ceiling. */
  ceilingPerMileMicrocents: number | null
  ceilingPerMinuteMicrocents: number | null
  /** Operator averaging period in days. The engine rejects a value above 14. */
  earningsPeriodDays: number | null

  insuranceModuleEnabled: boolean

  /** The pickup drive and the extra return time are charged per minute. */
  returnChargesPerMinute: boolean
  /** Thousandths of k. 2000 = 2. Allowed 1250..4000. */
  returnPayKMilli: number
  /** Traffic cushion in ppm of predicted return time. Default 0 until the operator sets one. */
  trafficCushionPpm: number

  /**
   * Cents of per-driver fixed cost or carried balance allowed on one ride.
   * Null means no cap.
   */
  perRideFixedCostCapCents: number | null
  /** First rides that front-load an onboarding balance. Default 5. */
  onboardingFrontLoadRides: number
  /** Open question 39. Relative cap on a rate move, in ppm. 250_000 = 25%. */
  trueUpMaxRelativeChangePpm: number
  /** Open question 39. Periods a true-up larger than one slice is spread across. */
  trueUpSpreadPeriods: number
  /**
   * Open question 57. Weights for the newest periods first.
   * Default 8, 4, 2, 1.
   */
  usageRecencyWeights: readonly number[]

  /** Open requests / available drivers. Stored in thousandths. 1000 = 1.0. */
  demandRatioThresholdMilli: number
  /** Cap on the high-demand adjustment, in ppm. Default 500_000 = 50%. */
  demandPremiumCapPpm: number
  /** Inclusive range the operator may set the cap inside, in ppm. */
  demandPremiumCapMinPpm: number
  demandPremiumCapMaxPpm: number
  /** 1_000_000 = slope of 1, so the unclamped premium is (ratio - threshold) / threshold. */
  demandPremiumSlopePpm: number
  /** EMA alpha in ppm. 300_000 = 0.3. */
  demandPremiumSmoothingAlphaPpm: number
  demandPremiumSmoothingIntervalSeconds: number
  /** Cells with fewer distinct riders are omitted from hotspots and standby notices. */
  hotspotMinDistinctRiders: number
  hotspotMinUnmet: number

  /** Reviews before a person is no longer new. Default 5, from 1 to 20. */
  minimumReviewsForRating: number

  tipsEnabled: boolean
  /** When true, the rider's card fee gross-up includes the tip. Default true. */
  cardFeeAppliesToTip: boolean
  /**
   * Optional operator profit, in ppm of the fare before the margin.
   * Default 0. The software refuses a value above 5%.
   */
  operatorMarginPpm: number

  /**
   * Null until the operator enters a bill. The Stripe US numbers are
   * `EXAMPLE_STRIPE_US_CARD_PROCESSING`, not this default.
   */
  cardProcessing: CardProcessingConfig | null

  /**
   * Null means the optional off-app cancel fee is off.
   * A number is the fee in cents, charged only on a flagged pattern.
   */
  offAppCancelFeeCents: number | null

  /**
   * Days after the ride before that ride's driver or fleet payout is released.
   * The operator can set another length. Default 3. The engine does not move money.
   */
  payoutHoldDays: number

  /**
   * Recorded for the operator. The default releases each ride after `payoutHoldDays`.
   * Drivers and fleets share this setting. The engine does not move money.
   */
  payoutTiming: PayoutTiming

  /** Seconds without a GPS fix before a segment is filled from the route. */
  gpsGapSeconds: number
  /** Meters per second above which a hop is treated as a gap. Default 45. */
  gpsMaxSpeedMps: number

  /** Best Match trades this many cents of fare against one second of pickup wait. */
  bestMatchCentsPerSecondOfWait: number
  /** Best Match adds this many cents per full star below 5. New people are not scored. */
  bestMatchCentsPerStarBelowFive: number

  /** When both miles and hours are present, this share of fixed monthly cost goes on miles. */
  fixedCostMileSharePpm: number
}

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  wageModuleEnabled: false,
  floorPerMileMicrocents: 0,
  floorPerMinuteMicrocents: 0,
  ceilingPerMileMicrocents: null,
  ceilingPerMinuteMicrocents: null,
  earningsPeriodDays: null,
  insuranceModuleEnabled: false,
  returnChargesPerMinute: true,
  returnPayKMilli: 2000,
  trafficCushionPpm: 0,
  perRideFixedCostCapCents: null,
  onboardingFrontLoadRides: 5,
  trueUpMaxRelativeChangePpm: 250_000,
  trueUpSpreadPeriods: 3,
  usageRecencyWeights: [8, 4, 2, 1],
  demandRatioThresholdMilli: 1000,
  demandPremiumCapPpm: 500_000,
  demandPremiumCapMinPpm: 0,
  demandPremiumCapMaxPpm: PPM_SCALE,
  demandPremiumSlopePpm: PPM_SCALE,
  demandPremiumSmoothingAlphaPpm: 300_000,
  demandPremiumSmoothingIntervalSeconds: 60,
  hotspotMinDistinctRiders: 5,
  hotspotMinUnmet: 1,
  minimumReviewsForRating: 5,
  tipsEnabled: true,
  cardFeeAppliesToTip: true,
  operatorMarginPpm: 0,
  cardProcessing: null,
  offAppCancelFeeCents: null,
  payoutHoldDays: 3,
  payoutTiming: 'after_hold',
  gpsGapSeconds: 30,
  gpsMaxSpeedMps: 45,
  bestMatchCentsPerSecondOfWait: 1,
  bestMatchCentsPerStarBelowFive: 50,
  fixedCostMileSharePpm: 500_000,
}

export function resolveConfig(overrides: Partial<EngineConfig> = {}): EngineConfig {
  const config: EngineConfig = {
    ...DEFAULT_ENGINE_CONFIG,
    ...overrides,
    usageRecencyWeights: overrides.usageRecencyWeights ?? DEFAULT_ENGINE_CONFIG.usageRecencyWeights,
  }
  validateConfig(config)
  return config
}

export function validateConfig(config: EngineConfig): void {
  assertNonNegativeInt(config.floorPerMileMicrocents, 'floorPerMileMicrocents')
  assertNonNegativeInt(config.floorPerMinuteMicrocents, 'floorPerMinuteMicrocents')
  if (config.ceilingPerMileMicrocents !== null) {
    assertNonNegativeInt(config.ceilingPerMileMicrocents, 'ceilingPerMileMicrocents')
  }
  if (config.ceilingPerMinuteMicrocents !== null) {
    assertNonNegativeInt(config.ceilingPerMinuteMicrocents, 'ceilingPerMinuteMicrocents')
  }
  if (
    config.ceilingPerMileMicrocents !== null &&
    config.floorPerMileMicrocents > config.ceilingPerMileMicrocents
  ) {
    throw new EngineError('FLOOR_ABOVE_CEILING', 'per-mile floor is above the per-mile ceiling')
  }
  if (
    config.ceilingPerMinuteMicrocents !== null &&
    config.floorPerMinuteMicrocents > config.ceilingPerMinuteMicrocents
  ) {
    throw new EngineError('FLOOR_ABOVE_CEILING', 'per-minute floor is above the per-minute ceiling')
  }
  if (config.earningsPeriodDays !== null) {
    assertNonNegativeInt(config.earningsPeriodDays, 'earningsPeriodDays')
    if (config.earningsPeriodDays > 14) {
      throw new EngineError('PERIOD_TOO_LONG', 'earnings period cannot exceed 14 days')
    }
  }
  assertInt(config.returnPayKMilli, 'returnPayKMilli')
  if (config.returnPayKMilli < 1250 || config.returnPayKMilli > 4000) {
    throw new EngineError('K_OUT_OF_RANGE', 'return pay k must be from 1.25 to 4')
  }
  assertNonNegativeInt(config.trafficCushionPpm, 'trafficCushionPpm')
  if (config.perRideFixedCostCapCents !== null) {
    assertNonNegativeInt(config.perRideFixedCostCapCents, 'perRideFixedCostCapCents')
  }
  assertNonNegativeInt(config.payoutHoldDays, 'payoutHoldDays')
  assertInt(config.onboardingFrontLoadRides, 'onboardingFrontLoadRides')
  if (config.onboardingFrontLoadRides < 1) {
    throw new EngineError('BAD_CONFIG', 'onboarding front-load rides must be at least 1')
  }
  assertNonNegativeInt(config.trueUpMaxRelativeChangePpm, 'trueUpMaxRelativeChangePpm')
  assertInt(config.trueUpSpreadPeriods, 'trueUpSpreadPeriods')
  if (config.trueUpSpreadPeriods < 1) {
    throw new EngineError('BAD_CONFIG', 'true-up spread must be at least 1 period')
  }
  if (config.usageRecencyWeights.length === 0 || config.usageRecencyWeights.some((weight) => weight <= 0)) {
    throw new EngineError('BAD_CONFIG', 'usage weights must be positive')
  }
  for (const weight of config.usageRecencyWeights) assertInt(weight, 'usage weight')
  assertInt(config.demandRatioThresholdMilli, 'demandRatioThresholdMilli')
  if (config.demandRatioThresholdMilli <= 0) {
    throw new EngineError('BAD_CONFIG', 'demand threshold must be above 0')
  }
  assertNonNegativeInt(config.demandPremiumCapPpm, 'demandPremiumCapPpm')
  assertNonNegativeInt(config.demandPremiumCapMinPpm, 'demandPremiumCapMinPpm')
  assertNonNegativeInt(config.demandPremiumCapMaxPpm, 'demandPremiumCapMaxPpm')
  if (
    config.demandPremiumCapPpm < config.demandPremiumCapMinPpm ||
    config.demandPremiumCapPpm > config.demandPremiumCapMaxPpm ||
    config.demandPremiumCapMaxPpm > PPM_SCALE
  ) {
    throw new EngineError('BAD_CONFIG', 'demand premium cap is outside its allowed range')
  }
  assertNonNegativeInt(config.operatorMarginPpm, 'operatorMarginPpm')
  if (config.operatorMarginPpm > OPERATOR_MARGIN_CAP_PPM) {
    throw new EngineError('MARGIN_CAP', 'operator margin cannot exceed 5% of the fare before the margin')
  }
  assertNonNegativeInt(config.demandPremiumSmoothingAlphaPpm, 'demandPremiumSmoothingAlphaPpm')
  if (config.demandPremiumSmoothingAlphaPpm <= 0 || config.demandPremiumSmoothingAlphaPpm > PPM_SCALE) {
    throw new EngineError('BAD_CONFIG', 'smoothing alpha must be in (0, 1]')
  }
  assertInt(config.demandPremiumSmoothingIntervalSeconds, 'demandPremiumSmoothingIntervalSeconds')
  if (config.demandPremiumSmoothingIntervalSeconds <= 0) {
    throw new EngineError('BAD_CONFIG', 'smoothing interval must be positive')
  }
  assertInt(config.hotspotMinDistinctRiders, 'hotspotMinDistinctRiders')
  if (config.hotspotMinDistinctRiders < 1) {
    throw new EngineError('BAD_CONFIG', 'distinct rider minimum must be at least 1')
  }
  assertInt(config.minimumReviewsForRating, 'minimumReviewsForRating')
  if (
    config.minimumReviewsForRating < NEW_USER_REVIEW_COUNT_MIN ||
    config.minimumReviewsForRating > NEW_USER_REVIEW_COUNT_MAX
  ) {
    throw new EngineError('BAD_CONFIG', 'reviews before a user is no longer new must be from 1 to 20')
  }
  if (config.cardProcessing) {
    assertNonNegativeInt(config.cardProcessing.ppm, 'cardProcessing.ppm')
    assertNonNegativeInt(config.cardProcessing.fixedCents, 'cardProcessing.fixedCents')
    if (config.cardProcessing.ppm >= PPM_SCALE) {
      throw new EngineError('BAD_RATE', 'card processing percentage must be under 100%')
    }
  }
  if (config.offAppCancelFeeCents !== null) {
    assertNonNegativeInt(config.offAppCancelFeeCents, 'offAppCancelFeeCents')
  }
  assertNonNegativeInt(config.gpsGapSeconds, 'gpsGapSeconds')
  assertNonNegativeInt(config.gpsMaxSpeedMps, 'gpsMaxSpeedMps')
  assertNonNegativeInt(config.bestMatchCentsPerSecondOfWait, 'bestMatchCentsPerSecondOfWait')
  assertNonNegativeInt(config.bestMatchCentsPerStarBelowFive, 'bestMatchCentsPerStarBelowFive')
  assertNonNegativeInt(config.fixedCostMileSharePpm, 'fixedCostMileSharePpm')
  if (config.fixedCostMileSharePpm > PPM_SCALE) {
    throw new EngineError('BAD_CONFIG', 'fixed cost mile share must be from 0% to 100%')
  }
  assertInt(config.hotspotMinUnmet, 'hotspotMinUnmet')
  assertNonNegativeInt(config.demandPremiumSlopePpm, 'demandPremiumSlopePpm')
}
