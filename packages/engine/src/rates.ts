import { EngineError } from './errors.js'
import { assertPickupGraceMinutes } from './pickup-wait.js'
import {
  applyPpm,
  assertInt,
  assertNonNegativeInt,
  centsToMicro,
  formatDollars,
  MICROCENTS_PER_CENT,
  PPM_SCALE,
  roundDivHalfAway,
} from './money.js'

/**
 * 12.4% Social Security plus 2.9% Medicare, before the Schedule SE 92.35% factor.
 * The assistant does not gross up by this flat rate. Schedule SE does.
 * IRS, "Self-employment tax," reviewed November 27, 2026.
 * The page address is in docs/design/PRICING.md.
 */
export const DEFAULT_SELF_EMPLOYMENT_TAX_PPM = 153_000

/**
 * Schedule SE constants for one tax year.
 * Page addresses for the wage base, Form 8959, and Schedule SE are in docs/design/PRICING.md.
 */
export interface ScheduleSeYear {
  taxYear: number
  /** 923_500 ppm is 92.35%. Schedule SE multiplies net profit by this before the rates. */
  netEarningsFactorPpm: number
  /** 124_000 ppm is 12.4% Social Security. */
  socialSecurityRatePpm: number
  /** 29_000 ppm is 2.9% Medicare. No wage cap. */
  medicareRatePpm: number
  /** 9_000 ppm is 0.9% Additional Medicare, above the threshold. Not part of the half deduction. */
  additionalMedicareRatePpm: number
  /** Social Security stops once net earnings plus Social Security wages reach this. Cents. */
  socialSecurityWageBaseCents: number
  /**
   * Additional Medicare starts above this combined Medicare wages and net earnings.
   * The 2026 default is the single, head of household, and qualifying surviving spouse amount.
   */
  additionalMedicareThresholdCents: number
  /** Net earnings below this are not subject to self-employment tax. $400. */
  minimumNetEarningsCents: number
}

/** 2026 Schedule SE, Social Security wage base, and Form 8959 thresholds. */
export const SCHEDULE_SE_2026: ScheduleSeYear = {
  taxYear: 2026,
  netEarningsFactorPpm: 923_500,
  socialSecurityRatePpm: 124_000,
  medicareRatePpm: 29_000,
  additionalMedicareRatePpm: 9_000,
  socialSecurityWageBaseCents: 18_450_000,
  additionalMedicareThresholdCents: 20_000_000,
  minimumNetEarningsCents: 40_000,
}

/** Form 8959 threshold for married filing jointly. Not indexed. In force for 2026. */
export const ADDITIONAL_MEDICARE_THRESHOLD_MARRIED_JOINT_CENTS_2026 = 25_000_000

/** Form 8959 threshold for married filing separately. Not indexed. In force for 2026. */
export const ADDITIONAL_MEDICARE_THRESHOLD_MARRIED_SEPARATE_CENTS_2026 = 12_500_000

/** Other drivers within this many miles count as nearby. */
export const AREA_RATE_RADIUS_MILES = 25

/** A published rate older than this many days is left out of the nearby comparison. */
export const AREA_RATE_MAX_AGE_DAYS = 90

/**
 * Business standard mileage rate for July 1 through December 31, 2026.
 * Announcement 2026-11. Informational only. Not used in the math.
 * The page address is in docs/design/PRICING.md.
 */
export const IRS_BUSINESS_MILEAGE_CENTS_PER_MILE = 76

/** Hide a nearby-rate comparison below this many other drivers. */
export const AREA_RATE_MINIMUM_SAMPLE = 10

/** Suggested minimum fares round up to this step. $0.25. */
export const MINIMUM_FARE_STEP_CENTS = 25

/**
 * Unpaid minutes at the pickup that the suggested minimum may cover.
 * This is the driver's free pickup grace, default 2, from 0 to 5.
 * It is not the operator's 5-minute rider no-show wait.
 * Minutes after the grace are billed as Pickup wait and are not in the minimum.
 */
export const DEFAULT_FREE_PICKUP_WAIT_MINUTES = 2

/** Planning estimate. Not measured. The driver can change it. */
export const DEFAULT_LOADING_MINUTES = 2

/** Planning estimate. Not measured. The driver can change it. */
export const DEFAULT_TURNAROUND_MINUTES = 2

export interface RateBounds {
  wageModuleEnabled: boolean
  floorPerMileMicrocents: number
  floorPerMinuteMicrocents: number
  ceilingPerMileMicrocents: number | null
  ceilingPerMinuteMicrocents: number | null
}

export interface PublishedRates {
  perMileMicrocents: number
  perMinuteMicrocents: number
}

export interface RateCheck {
  ok: boolean
  reasons: string[]
}

function activeFloor(microcents: number, wageModuleEnabled: boolean): number {
  return wageModuleEnabled ? microcents : 0
}

/** A typed rate can be published only inside the floors and ceilings. */
export function checkPublishedRates(rates: PublishedRates, bounds: RateBounds): RateCheck {
  assertInt(rates.perMileMicrocents, 'perMileMicrocents')
  assertInt(rates.perMinuteMicrocents, 'perMinuteMicrocents')
  if (rates.perMileMicrocents < 0 || rates.perMinuteMicrocents < 0) {
    throw new EngineError('NEGATIVE', 'rates must be >= 0')
  }
  const reasons: string[] = []
  const mileFloor = activeFloor(bounds.floorPerMileMicrocents, bounds.wageModuleEnabled)
  const minuteFloor = activeFloor(bounds.floorPerMinuteMicrocents, bounds.wageModuleEnabled)
  if (mileFloor > 0 && rates.perMileMicrocents < mileFloor) {
    reasons.push('per-mile rate is below the operator floor')
  }
  if (minuteFloor > 0 && rates.perMinuteMicrocents < minuteFloor) {
    reasons.push('per-minute rate is below the operator floor')
  }
  if (
    bounds.ceilingPerMileMicrocents !== null &&
    rates.perMileMicrocents > bounds.ceilingPerMileMicrocents
  ) {
    reasons.push('per-mile rate is above the operator ceiling')
  }
  if (
    bounds.ceilingPerMinuteMicrocents !== null &&
    rates.perMinuteMicrocents > bounds.ceilingPerMinuteMicrocents
  ) {
    reasons.push('per-minute rate is above the operator ceiling')
  }
  return { ok: reasons.length === 0, reasons }
}

function clampRate(value: number, floor: number, ceiling: number | null): number {
  let next = value
  if (next < floor) next = floor
  if (ceiling !== null && next > ceiling) next = ceiling
  return next
}

export interface NamedMonthlyCost {
  name: string
  centsPerMonth: number
}

export interface NamedPerRideCost {
  name: string
  centsPerRide: number
}

/** Optional. Separate from the car payment. */
export interface DepreciationInput {
  valueNowCents: number
  valueLaterCents: number
  /** Miles driven between those two values. */
  milliMiles: number
}

export interface RateAssistantInput extends RateBounds {
  /** Fuel or energy, microcents per mile. Direct entry, or the fuel helper's result. */
  fuelMicrocentsPerMile: number
  /** Maintenance and wear, microcents per mile. */
  maintenanceMicrocentsPerMile: number
  carPaymentCentsPerMonth: number
  personalInsuranceCentsPerMonth: number
  otherFixedCentsPerMonth: number
  phoneDataCentsPerMonth?: number
  registrationFeesCentsPerMonth?: number
  /** Monthly washes spread into the rates. Not the per-ride cleaning amount. */
  cleaningCentsPerMonth?: number
  wavOrPetSetupCentsPerMonth?: number
  otherMonthlyCosts?: readonly NamedMonthlyCost[]
  /** Thousandths of a mile the driver expects to drive engaged this month. */
  expectedEngagedMilliMiles: number | null
  /** Engaged seconds the driver expects this month. */
  expectedEngagedSeconds: number | null
  /**
   * Take-home profit per hour of online time. Grossed up by the tax rates.
   * Unpaid waiting, when its share is above 0, raises the per-minute amount
   * so paid minutes cover that waiting. Default waiting share is 0.
   */
  desiredProfitCentsPerHour: number
  /** Ppm of fixed monthly cost placed on miles when both usages are set. Default 50%. */
  fixedCostMileSharePpm?: number
  /**
   * Share of miles that are repositioning no rider pays for.
   * Not a pickup, and not a billed return. Default 0. Ppm.
   */
  unbilledRepositioningSharePpm?: number
  /**
   * Share of online time spent waiting between rides with no request.
   * Not the drive to a pickup. Default 0. Ppm.
   */
  unbilledWaitingSharePpm?: number
  depreciation?: DepreciationInput | null
  /**
   * Set 0 to skip self-employment tax.
   * Omitting it, or passing any other number, uses Schedule SE.
   * A flat percentage is not the assistant's method.
   */
  selfEmploymentTaxPpm?: number
  /**
   * Online hours the driver expects in the tax year.
   * When set, Schedule SE is applied to that year, including the wage base and Additional Medicare.
   * When omitted, the gross-up assumes the year stays under both thresholds.
   */
  expectedAnnualOnlineHours?: number | null
  /** W-2 Social Security wages already earned this year. Default 0. */
  socialSecurityWagesCents?: number
  /** Medicare wages already counted toward Additional Medicare. Default 0. */
  medicareWagesCents?: number
  /** Defaults to {@link SCHEDULE_SE_2026}. */
  scheduleSeYear?: ScheduleSeYear
  /** Replaces the year's Additional Medicare threshold. Use a filing-status constant. */
  additionalMedicareThresholdCents?: number
  /** The driver types this. Default 0. The assistant does not estimate it. */
  incomeTaxPpm?: number
  /**
   * The driver's free pickup grace, in whole minutes from 0 to 5.
   * Default {@link DEFAULT_FREE_PICKUP_WAIT_MINUTES}.
   * These unpaid minutes can sit in the minimum. Billed pickup wait is not included.
   */
  freePickupWaitMinutes?: number
  /** Default {@link DEFAULT_LOADING_MINUTES}. Whole minutes. */
  loadingMinutes?: number
  /** Default {@link DEFAULT_TURNAROUND_MINUTES}. Whole minutes. */
  turnaroundMinutes?: number
  /** Cash per ride on the minimum only. Default 0. */
  cleaningCentsPerRide?: number
  otherPerRideCosts?: readonly NamedPerRideCost[]
  /**
   * When true, per-ride minutes are spread into the per-minute rate and left
   * out of the minimum. Default false.
   */
  spreadPerRideTimeIntoRates?: boolean
  /** Rides the driver expects this month. Required when the spread is on. */
  expectedRidesPerMonth?: number | null
}

export interface RateBreakdownLine {
  code: string
  label: string
  detail: string
  perMileMicrocents: number
  perMinuteMicrocents: number
}

export interface RateSuggestion {
  perMileMicrocents: number
  perMinuteMicrocents: number
  unclampedPerMileMicrocents: number
  unclampedPerMinuteMicrocents: number
  breakdown: RateBreakdownLine[]
  clampedToFloor: boolean
  clampedToCeiling: boolean
  /** The driver may type another pair. Those rates still have to pass `checkPublishedRates`. */
  overridable: true
  /** Pickup and a billed return are not folded into these rates. */
  includesBilledEmptyMiles: false
  /**
   * Cost plus profit per minute, after the tax gross-up and the unpaid-waiting
   * gross-up, before per-ride minutes are spread and before operator clamps.
   */
  allInPerMinuteMicrocents: number
  preTaxProfitCentsPerHour: number
  /** True when a car payment and a positive depreciation cost are both set. */
  loanOverlap: boolean
  /** True when monthly washes and a per-ride cleaning amount are both set. */
  cleaningOverlap: boolean
  taxNote: string
  mileageNote: string
  minimumFare: MinimumFareSuggestion
}

export interface MinimumFareLine {
  code: string
  label: string
  detail: string
  /** Exact microcents of this line before the quarter-dollar round-up. */
  microcents: number
}

export interface MinimumFareSuggestion {
  /**
   * 0 means there is nothing to suggest, so the minimum stays off.
   * A positive amount is still not applied until the driver accepts it.
   */
  cents: number
  appliedByDefault: false
  /** This is not a per-ride base fee. That question is still open. */
  isBaseFee: false
  spreadIntoRates: boolean
  /** Minutes priced into the minimum. 0 when those minutes are spread into the rates. */
  minutesInMinimum: number
  perRideMinutes: number
  /** Exact microcents of the minutes included in the minimum. */
  timeMicrocents: number
  cashCents: number
  /** Microcents added so the suggestion lands on the next $0.25. 0 when it already does. */
  roundUpMicrocents: number
  stepCents: number
  lines: MinimumFareLine[]
}

function microPerMileFromMonthly(cents: number, milliMiles: number): number {
  if (milliMiles <= 0) throw new EngineError('NO_USAGE', 'expected engaged miles must be above 0')
  return Number(roundDivHalfAway(centsToMicro(cents) * 1000n, BigInt(milliMiles)))
}

function microPerMinuteFromMonthly(cents: number, seconds: number): number {
  if (seconds <= 0) throw new EngineError('NO_USAGE', 'expected engaged time must be above 0')
  return Number(roundDivHalfAway(centsToMicro(cents) * 60n, BigInt(seconds)))
}

function asSafeInt(value: bigint, name: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new EngineError('OVERFLOW', `${name} is not a safe integer`)
  }
  return Number(value)
}

function assertCostName(name: string, label: string): string {
  const trimmed = name.trim()
  if (trimmed.length === 0) throw new EngineError('BAD_INPUT', `${label} needs a name`)
  if (trimmed.length > 80) throw new EngineError('BAD_INPUT', `${label} name is too long`)
  return trimmed
}

function assertShare(ppm: number, name: string): number {
  assertNonNegativeInt(ppm, name)
  if (ppm >= PPM_SCALE) throw new EngineError('BAD_INPUT', `${name} must be below 100%`)
  return ppm
}

/** Raise an amount so billed units also cover the unbilled share. Share 0 leaves it unchanged. */
function grossShare(amount: number, sharePpm: number): number {
  if (sharePpm === 0) return amount
  return asSafeInt(
    roundDivHalfAway(BigInt(amount) * BigInt(PPM_SCALE), BigInt(PPM_SCALE - sharePpm)),
    'gross-up',
  )
}

function formatPercent(ppm: number): string {
  const hundredths = Math.round(ppm / 100)
  const whole = Math.floor(hundredths / 100)
  const frac = hundredths % 100
  if (frac === 0) return `${whole}%`
  if (frac % 10 === 0) return `${whole}.${frac / 10}%`
  return `${whole}.${frac.toString().padStart(2, '0')}%`
}

function milesLabel(milliMiles: number): string {
  const whole = Math.floor(milliMiles / 1000)
  const frac = milliMiles % 1000
  if (frac === 0) return String(whole)
  return `${whole}.${frac.toString().padStart(3, '0')}`
}

function hoursLabel(seconds: number): string {
  const whole = Math.floor(seconds / 3600)
  const rem = seconds % 3600
  if (rem === 0) return String(whole)
  const tenths = Math.round(rem / 360)
  if (tenths >= 10) return String(whole + 1)
  return `${whole}.${tenths}`
}

export function rateAssistantTaxNote(input: {
  incomeTaxPpm: number
  skippedSelfEmployment: boolean
  year: ScheduleSeYear
  assumedUnderThresholds: boolean
  socialSecurityCapped: boolean
  additionalMedicareApplied: boolean
}): string {
  if (input.skippedSelfEmployment) {
    return (
      `This is not tax advice. Self-employment tax is not applied. Income tax is ` +
      `${formatPercent(input.incomeTaxPpm)}, the percentage you enter.`
    )
  }
  const year = input.year
  const wage = formatDollars(year.socialSecurityWageBaseCents)
  const threshold = formatDollars(year.additionalMedicareThresholdCents)
  const where = input.assumedUnderThresholds
    ? `This suggestion assumes the year stays under the ${year.taxYear} Social Security wage base of ${wage} and under the Additional Medicare threshold of ${threshold}.`
    : input.socialSecurityCapped && input.additionalMedicareApplied
      ? `This suggestion stops Social Security at the ${year.taxYear} wage base of ${wage} and applies Additional Medicare above ${threshold}.`
      : input.socialSecurityCapped
        ? `This suggestion stops Social Security at the ${year.taxYear} wage base of ${wage}. Additional Medicare does not apply at ${threshold}.`
        : input.additionalMedicareApplied
          ? `This suggestion applies Additional Medicare above ${threshold}. Social Security is still under the ${year.taxYear} wage base of ${wage}.`
          : `This suggestion is under the ${year.taxYear} Social Security wage base of ${wage} and under the Additional Medicare threshold of ${threshold}.`
  return (
    `This is not tax advice. Take-home profit is grossed up with Schedule SE for ${year.taxYear}. ` +
    `Net profit is multiplied by ${formatPercent(year.netEarningsFactorPpm)}. ` +
    `Social Security is ${formatPercent(year.socialSecurityRatePpm)} of that amount, only up to the wage base. ` +
    `Medicare is ${formatPercent(year.medicareRatePpm)} with no wage cap. ` +
    `Additional Medicare is ${formatPercent(year.additionalMedicareRatePpm)} above the threshold. ` +
    `Half of the self-employment tax, not including Additional Medicare, is deducted before income tax of ` +
    `${formatPercent(input.incomeTaxPpm)}. ${where}`
  )
}

export interface ScheduleSeInput {
  /** Schedule C net profit for the year, in cents, before the self-employment deduction. */
  annualNetProfitCents: number
  year?: ScheduleSeYear
  /** Replaces the year's Additional Medicare threshold. Use a filing-status constant. */
  additionalMedicareThresholdCents?: number
  incomeTaxPpm?: number
  socialSecurityWagesCents?: number
  medicareWagesCents?: number
  /**
   * When false, the $400 minimum is not applied.
   * The hourly gross-up uses that so one hour is not treated as a year under $400.
   */
  applyMinimumNetEarnings?: boolean
}

export interface ScheduleSeResult {
  netEarningsCents: number
  socialSecurityTaxCents: number
  medicareTaxCents: number
  selfEmploymentTaxCents: number
  deductibleHalfCents: number
  additionalMedicareTaxCents: number
  incomeTaxCents: number
  takeHomeCents: number
  socialSecurityCapped: boolean
  additionalMedicareApplied: boolean
}

function assertScheduleYear(year: ScheduleSeYear): ScheduleSeYear {
  assertNonNegativeInt(year.taxYear, 'taxYear')
  if (year.taxYear < 1) throw new EngineError('BAD_INPUT', 'tax year must be at least 1')
  assertRatePpm(year.netEarningsFactorPpm, 'netEarningsFactorPpm')
  if (year.netEarningsFactorPpm === 0) throw new EngineError('BAD_INPUT', 'net earnings factor must be above 0')
  assertRatePpm(year.socialSecurityRatePpm, 'socialSecurityRatePpm')
  assertRatePpm(year.medicareRatePpm, 'medicareRatePpm')
  assertRatePpm(year.additionalMedicareRatePpm, 'additionalMedicareRatePpm')
  assertNonNegativeInt(year.socialSecurityWageBaseCents, 'socialSecurityWageBaseCents')
  assertNonNegativeInt(year.additionalMedicareThresholdCents, 'additionalMedicareThresholdCents')
  assertNonNegativeInt(year.minimumNetEarningsCents, 'minimumNetEarningsCents')
  return year
}

function assertRatePpm(ppm: number, name: string): void {
  assertNonNegativeInt(ppm, name)
  if (ppm > PPM_SCALE) throw new EngineError('BAD_INPUT', `${name} cannot exceed 100%`)
}

function resolveScheduleYear(input: { year?: ScheduleSeYear; additionalMedicareThresholdCents?: number }): ScheduleSeYear {
  const base = assertScheduleYear(input.year ?? SCHEDULE_SE_2026)
  if (input.additionalMedicareThresholdCents === undefined) return base
  assertNonNegativeInt(input.additionalMedicareThresholdCents, 'additionalMedicareThresholdCents')
  return { ...base, additionalMedicareThresholdCents: input.additionalMedicareThresholdCents }
}

/** Schedule SE tax, the half deduction, Additional Medicare, and income tax on one year's net profit. */
export function scheduleSeTax(input: ScheduleSeInput): ScheduleSeResult {
  const year = resolveScheduleYear(input)
  const profit = input.annualNetProfitCents
  assertNonNegativeInt(profit, 'annualNetProfitCents')
  const incomeTaxPpm = input.incomeTaxPpm ?? 0
  assertRatePpm(incomeTaxPpm, 'incomeTaxPpm')
  if (incomeTaxPpm >= PPM_SCALE) throw new EngineError('BAD_INPUT', 'income tax must be under 100%')
  const socialSecurityWages = input.socialSecurityWagesCents ?? 0
  const medicareWages = input.medicareWagesCents ?? 0
  assertNonNegativeInt(socialSecurityWages, 'socialSecurityWagesCents')
  assertNonNegativeInt(medicareWages, 'medicareWagesCents')
  const netEarningsCents = applyPpm(profit, year.netEarningsFactorPpm)
  const applyMinimum = input.applyMinimumNetEarnings !== false
  const belowMinimum = applyMinimum && netEarningsCents < year.minimumNetEarningsCents
  let socialSecurityTaxCents = 0
  let medicareTaxCents = 0
  let additionalMedicareTaxCents = 0
  let socialSecurityCapped = false
  if (!belowMinimum && netEarningsCents > 0) {
    const room = Math.max(0, year.socialSecurityWageBaseCents - socialSecurityWages)
    const socialSecurityBase = Math.min(netEarningsCents, room)
    socialSecurityCapped = netEarningsCents > room
    socialSecurityTaxCents = applyPpm(socialSecurityBase, year.socialSecurityRatePpm)
    medicareTaxCents = applyPpm(netEarningsCents, year.medicareRatePpm)
    // Form 8959 Part II: Medicare wages reduce the remaining threshold.
    // W-2 wages already above the threshold do not increase this rideshare amount.
    const remainingThreshold = Math.max(0, year.additionalMedicareThresholdCents - medicareWages)
    const above = netEarningsCents - remainingThreshold
    if (above > 0) additionalMedicareTaxCents = applyPpm(above, year.additionalMedicareRatePpm)
  }
  const selfEmploymentTaxCents = socialSecurityTaxCents + medicareTaxCents
  const deductibleHalfCents = Number(roundDivHalfAway(BigInt(selfEmploymentTaxCents), 2n))
  const incomeBase = Math.max(0, profit - deductibleHalfCents)
  const incomeTaxCents = applyPpm(incomeBase, incomeTaxPpm)
  const takeHomeCents = profit - selfEmploymentTaxCents - additionalMedicareTaxCents - incomeTaxCents
  return {
    netEarningsCents,
    socialSecurityTaxCents,
    medicareTaxCents,
    selfEmploymentTaxCents,
    deductibleHalfCents,
    additionalMedicareTaxCents,
    incomeTaxCents,
    takeHomeCents,
    socialSecurityCapped,
    additionalMedicareApplied: additionalMedicareTaxCents > 0,
  }
}

function underCapKeepPpm(year: ScheduleSeYear, incomeTaxPpm: number): number {
  const combined = year.socialSecurityRatePpm + year.medicareRatePpm
  const sePpm = Number(roundDivHalfAway(BigInt(year.netEarningsFactorPpm) * BigInt(combined), BigInt(PPM_SCALE)))
  const halfPpm = Number(roundDivHalfAway(BigInt(sePpm), 2n))
  const incomePpm = Number(
    roundDivHalfAway(BigInt(incomeTaxPpm) * (BigInt(PPM_SCALE) - BigInt(halfPpm)), BigInt(PPM_SCALE)),
  )
  return PPM_SCALE - sePpm - incomePpm
}

/**
 * Smallest net profit whose Schedule SE take-home is at least `takeHomeCents`.
 * The $400 rule follows `applyMinimumNetEarnings`.
 */
export function annualProfitForTakeHome(
  takeHomeCents: number,
  options: Omit<ScheduleSeInput, 'annualNetProfitCents'> = {},
): number {
  assertNonNegativeInt(takeHomeCents, 'takeHomeCents')
  if (takeHomeCents === 0) return 0
  const year = assertScheduleYear(options.year ?? SCHEDULE_SE_2026)
  const incomeTaxPpm = options.incomeTaxPpm ?? 0
  assertRatePpm(incomeTaxPpm, 'incomeTaxPpm')
  if (incomeTaxPpm >= PPM_SCALE) throw new EngineError('BAD_INPUT', 'income tax must be under 100%')
  const keep = underCapKeepPpm(year, incomeTaxPpm)
  if (keep <= 0) {
    throw new EngineError('BAD_INPUT', 'income tax leaves no take-home after self-employment tax')
  }
  const at = (profit: number) => scheduleSeTax({ ...options, year, annualNetProfitCents: profit }).takeHomeCents
  // Below the $400 net-earnings line, take-home equals profit. That is the smallest answer.
  if (at(takeHomeCents) >= takeHomeCents) return takeHomeCents
  let hi = Number(roundDivHalfAway(BigInt(takeHomeCents) * BigInt(PPM_SCALE), BigInt(keep))) + 2
  if (!Number.isSafeInteger(hi) || hi < takeHomeCents) {
    throw new EngineError('OVERFLOW', 'take-home profit is too large')
  }
  let guard = 0
  while (at(hi) < takeHomeCents) {
    if (hi > Number.MAX_SAFE_INTEGER / 2) throw new EngineError('OVERFLOW', 'take-home profit is too large')
    hi *= 2
    guard += 1
    if (guard > 40) throw new EngineError('OVERFLOW', 'take-home profit is too large')
  }
  const search = (start: number, end: number): number => {
    let lo = start
    let top = end
    while (lo < top) {
      const mid = Math.floor((lo + top) / 2)
      if (at(mid) >= takeHomeCents) top = mid
      else lo = mid + 1
    }
    while (lo > start && at(lo - 1) >= takeHomeCents) lo -= 1
    return lo
  }
  // Take-home drops at the $400 cliff, so the function is not monotonic across it.
  // Search the untaxed side first. A smaller profit there is the true minimum.
  if (options.applyMinimumNetEarnings !== false) {
    const cliffMax = maxProfitBelowMinimumNetEarnings(year)
    if (cliffMax >= takeHomeCents && at(cliffMax) >= takeHomeCents) {
      return search(takeHomeCents, cliffMax)
    }
    const aboveCliff = Math.max(takeHomeCents, cliffMax + 1)
    if (aboveCliff > hi) {
      throw new EngineError('OVERFLOW', 'take-home profit is too large')
    }
    return search(aboveCliff, hi)
  }
  return search(takeHomeCents, hi)
}

/** Largest net profit whose Schedule SE net earnings stay under the $400 minimum. */
function maxProfitBelowMinimumNetEarnings(year: ScheduleSeYear): number {
  let lo = 0
  let hi = year.minimumNetEarningsCents * 2 + 2
  if (!Number.isSafeInteger(hi)) throw new EngineError('OVERFLOW', 'take-home profit is too large')
  while (applyPpm(hi, year.netEarningsFactorPpm) < year.minimumNetEarningsCents) {
    if (hi > Number.MAX_SAFE_INTEGER / 2) throw new EngineError('OVERFLOW', 'take-home profit is too large')
    hi *= 2
  }
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2)
    if (applyPpm(mid, year.netEarningsFactorPpm) < year.minimumNetEarningsCents) lo = mid
    else hi = mid - 1
  }
  return lo
}

export interface HourlyScheduleSeInput {
  takeHomeCentsPerHour: number
  incomeTaxPpm?: number
  year?: ScheduleSeYear
  additionalMedicareThresholdCents?: number
  expectedAnnualOnlineHours?: number | null
  socialSecurityWagesCents?: number
  medicareWagesCents?: number
}

export interface HourlyScheduleSeResult {
  preTaxCentsPerHour: number
  year: ScheduleSeYear
  assumedUnderThresholds: boolean
  socialSecurityCapped: boolean
  additionalMedicareApplied: boolean
}

/** Gross an hourly take-home amount up with Schedule SE. */
export function hourlyPreTaxFromScheduleSe(input: HourlyScheduleSeInput): HourlyScheduleSeResult {
  assertNonNegativeInt(input.takeHomeCentsPerHour, 'takeHomeCentsPerHour')
  const year = resolveScheduleYear(input)
  const shared = {
    year,
    incomeTaxPpm: input.incomeTaxPpm ?? 0,
    socialSecurityWagesCents: input.socialSecurityWagesCents ?? 0,
    medicareWagesCents: input.medicareWagesCents ?? 0,
  }
  const hours = input.expectedAnnualOnlineHours
  if (hours == null) {
    const preTaxCentsPerHour = annualProfitForTakeHome(input.takeHomeCentsPerHour, {
      ...shared,
      applyMinimumNetEarnings: false,
    })
    const taxed = scheduleSeTax({
      ...shared,
      annualNetProfitCents: preTaxCentsPerHour,
      applyMinimumNetEarnings: false,
    })
    const hitThreshold = taxed.socialSecurityCapped || taxed.additionalMedicareApplied
    return {
      preTaxCentsPerHour,
      year,
      assumedUnderThresholds: !hitThreshold,
      socialSecurityCapped: taxed.socialSecurityCapped,
      additionalMedicareApplied: taxed.additionalMedicareApplied,
    }
  }
  assertNonNegativeInt(hours, 'expectedAnnualOnlineHours')
  if (hours < 1) throw new EngineError('BAD_INPUT', 'annual online hours must be at least 1')
  if (input.takeHomeCentsPerHour > 0 && hours > Math.floor(Number.MAX_SAFE_INTEGER / input.takeHomeCentsPerHour)) {
    throw new EngineError('OVERFLOW', 'annual take-home is too large')
  }
  const annualTakeHome = input.takeHomeCentsPerHour * hours
  const annualProfit = annualProfitForTakeHome(annualTakeHome, { ...shared, applyMinimumNetEarnings: true })
  const taxed = scheduleSeTax({ ...shared, annualNetProfitCents: annualProfit, applyMinimumNetEarnings: true })
  const preTaxCentsPerHour = Number(roundDivHalfAway(BigInt(annualProfit), BigInt(hours)))
  return {
    preTaxCentsPerHour,
    year,
    assumedUnderThresholds: false,
    socialSecurityCapped: taxed.socialSecurityCapped,
    additionalMedicareApplied: taxed.additionalMedicareApplied,
  }
}

/** True when another driver's published rate is close enough and fresh enough to count. */
export function countsTowardNearbyRates(input: { distanceMiles: number; publishedAgeDays: number }): boolean {
  if (typeof input.distanceMiles !== 'number' || !Number.isFinite(input.distanceMiles) || input.distanceMiles < 0) {
    throw new EngineError('BAD_INPUT', 'distanceMiles must be a non-negative finite number')
  }
  assertNonNegativeInt(input.publishedAgeDays, 'publishedAgeDays')
  return input.distanceMiles <= AREA_RATE_RADIUS_MILES && input.publishedAgeDays <= AREA_RATE_MAX_AGE_DAYS
}

export function standardMileageNote(): string {
  return (
    `The IRS business standard mileage rate is ${IRS_BUSINESS_MILEAGE_CENTS_PER_MILE} cents a mile ` +
    `from July 1, 2026 through December 31, 2026. From January 1 through June 30, 2026 it was 72.5 cents. ` +
    `That rate is a deduction on a tax return. It is not subtracted here. This is not tax advice.`
  )
}

function preTaxHourlyCents(afterTaxCents: number, selfEmploymentTaxPpm: number, incomeTaxPpm: number): number {
  const combined = selfEmploymentTaxPpm + incomeTaxPpm
  if (combined >= PPM_SCALE) {
    throw new EngineError('BAD_INPUT', 'self-employment tax plus income tax must be under 100%')
  }
  if (combined === 0) return afterTaxCents
  return asSafeInt(
    roundDivHalfAway(BigInt(afterTaxCents) * BigInt(PPM_SCALE), BigInt(PPM_SCALE - combined)),
    'pre-tax profit',
  )
}

function depreciationPerMile(input: DepreciationInput | null | undefined): number {
  if (input == null) return 0
  assertNonNegativeInt(input.valueNowCents, 'valueNowCents')
  assertNonNegativeInt(input.valueLaterCents, 'valueLaterCents')
  assertNonNegativeInt(input.milliMiles, 'depreciationMilliMiles')
  if (input.valueLaterCents > input.valueNowCents) {
    throw new EngineError('BAD_INPUT', 'expected value cannot exceed the value now')
  }
  if (input.milliMiles <= 0) throw new EngineError('NO_USAGE', 'depreciation miles must be above 0')
  const drop = input.valueNowCents - input.valueLaterCents
  if (drop === 0) return 0
  return asSafeInt(roundDivHalfAway(centsToMicro(drop) * 1000n, BigInt(input.milliMiles)), 'depreciation')
}

function roundUpToQuarterCents(totalMicrocents: bigint): number {
  if (totalMicrocents <= 0n) return 0
  const stepMicro = BigInt(MINIMUM_FARE_STEP_CENTS) * BigInt(MICROCENTS_PER_CENT)
  const steps = (totalMicrocents + stepMicro - 1n) / stepMicro
  return asSafeInt(steps * BigInt(MINIMUM_FARE_STEP_CENTS), 'minimum fare')
}

export type FuelHelperInput =
  | { kind: 'direct'; microcentsPerMile: number }
  | { kind: 'gas'; centsPerGallon: number; milliMilesPerGallon: number }
  | { kind: 'electric'; microcentsPerKwh: number; milliMilesPerKwh: number }

/** Per-mile fuel or energy. The driver can still pass a typed per-mile cost as `direct`. */
export function fuelMicrocentsPerMile(input: FuelHelperInput): number {
  if (input.kind === 'direct') {
    assertNonNegativeInt(input.microcentsPerMile, 'microcentsPerMile')
    return input.microcentsPerMile
  }
  if (input.kind === 'gas') {
    assertNonNegativeInt(input.centsPerGallon, 'centsPerGallon')
    assertNonNegativeInt(input.milliMilesPerGallon, 'milliMilesPerGallon')
    if (input.milliMilesPerGallon <= 0) {
      throw new EngineError('NO_USAGE', 'miles per gallon must be above 0')
    }
    return asSafeInt(
      roundDivHalfAway(centsToMicro(input.centsPerGallon) * 1000n, BigInt(input.milliMilesPerGallon)),
      'fuel per mile',
    )
  }
  assertNonNegativeInt(input.microcentsPerKwh, 'microcentsPerKwh')
  assertNonNegativeInt(input.milliMilesPerKwh, 'milliMilesPerKwh')
  if (input.milliMilesPerKwh <= 0) {
    throw new EngineError('NO_USAGE', 'miles per kilowatt-hour must be above 0')
  }
  return asSafeInt(
    roundDivHalfAway(BigInt(input.microcentsPerKwh) * 1000n, BigInt(input.milliMilesPerKwh)),
    'energy per mile',
  )
}

/** Cents per ride from a monthly amount. That monthly amount is not also a rate input. */
export function perRideCentsFromMonthly(monthlyCents: number, rides: number): number {
  assertNonNegativeInt(monthlyCents, 'monthlyCents')
  assertNonNegativeInt(rides, 'rides')
  if (rides <= 0) throw new EngineError('NO_USAGE', 'expected rides must be above 0')
  return asSafeInt(roundDivHalfAway(BigInt(monthlyCents), BigInt(rides)), 'per-ride cents')
}

export interface RatePercentileBand {
  p25Microcents: number
  medianMicrocents: number
  p75Microcents: number
}

/**
 * Aggregated published rates for other drivers in one area.
 * No driver id and no individual rate. The query is in docs/design/PRICING.md.
 */
export interface AreaRateAggregate {
  sampleSize: number
  perMile: RatePercentileBand | null
  perMinute: RatePercentileBand | null
}

/** What the backend adapter implements. Demo mode supplies a mock. The engine does not call a database. */
export interface AreaRateSummarySource {
  loadAreaRateSummary(areaId: string): AreaRateAggregate
}

export type AreaRatePosition = 'below' | 'inside' | 'above'

export type AreaRateComparison =
  | { visible: false; minimumSampleSize: number; reason: string }
  | {
      visible: true
      minimumSampleSize: number
      sampleSize: number
      perMile: { suggestionMicrocents: number; band: RatePercentileBand; position: AreaRatePosition }
      perMinute: { suggestionMicrocents: number; band: RatePercentileBand; position: AreaRatePosition }
    }

function assertBand(band: RatePercentileBand, name: string): void {
  assertNonNegativeInt(band.p25Microcents, `${name} p25`)
  assertNonNegativeInt(band.medianMicrocents, `${name} median`)
  assertNonNegativeInt(band.p75Microcents, `${name} p75`)
  if (band.p25Microcents > band.medianMicrocents || band.medianMicrocents > band.p75Microcents) {
    throw new EngineError('BAD_INPUT', `${name} percentile band is out of order`)
  }
}

function bandPosition(value: number, band: RatePercentileBand): AreaRatePosition {
  if (value < band.p25Microcents) return 'below'
  if (value > band.p75Microcents) return 'above'
  return 'inside'
}

/**
 * Compare a suggestion with an aggregate. Below the minimum sample the result
 * has no percentiles and no exact count, so one driver's rate cannot be read off it.
 */
export function compareWithAreaRates(
  suggestion: { perMileMicrocents: number; perMinuteMicrocents: number },
  aggregate: AreaRateAggregate,
  minimumSampleSize = AREA_RATE_MINIMUM_SAMPLE,
): AreaRateComparison {
  assertNonNegativeInt(suggestion.perMileMicrocents, 'perMileMicrocents')
  assertNonNegativeInt(suggestion.perMinuteMicrocents, 'perMinuteMicrocents')
  assertNonNegativeInt(aggregate.sampleSize, 'sampleSize')
  assertNonNegativeInt(minimumSampleSize, 'minimumSampleSize')
  if (minimumSampleSize < 2) {
    throw new EngineError('BAD_CONFIG', 'area comparison needs a minimum sample of at least 2')
  }
  if (aggregate.sampleSize < minimumSampleSize) {
    return {
      visible: false,
      minimumSampleSize,
      reason: `Fewer than ${minimumSampleSize} other drivers have published a rate in this area, so there is no comparison. A smaller group could reveal one driver's rate.`,
    }
  }
  if (aggregate.perMile === null || aggregate.perMinute === null) {
    return {
      visible: false,
      minimumSampleSize,
      reason: 'The area summary did not include both percentile bands, so there is no comparison.',
    }
  }
  assertBand(aggregate.perMile, 'per-mile')
  assertBand(aggregate.perMinute, 'per-minute')
  return {
    visible: true,
    minimumSampleSize,
    sampleSize: aggregate.sampleSize,
    perMile: {
      suggestionMicrocents: suggestion.perMileMicrocents,
      band: aggregate.perMile,
      position: bandPosition(suggestion.perMileMicrocents, aggregate.perMile),
    },
    perMinute: {
      suggestionMicrocents: suggestion.perMinuteMicrocents,
      band: aggregate.perMinute,
      position: bandPosition(suggestion.perMinuteMicrocents, aggregate.perMinute),
    },
  }
}

interface MonthlyItem {
  code: string
  label: string
  cents: number
}

/**
 * Suggest a per-mile rate, a per-minute rate, and an optional minimum fare
 * from the driver's own costs. Pickup miles and a billed return are not inputs.
 * The rates are clamped to the operator floors and ceilings. The driver can
 * still type a different pair. The minimum stays off until the driver accepts it.
 */
export function suggestDriverRates(input: RateAssistantInput): RateSuggestion {
  assertNonNegativeInt(input.fuelMicrocentsPerMile, 'fuelMicrocentsPerMile')
  assertNonNegativeInt(input.maintenanceMicrocentsPerMile, 'maintenanceMicrocentsPerMile')
  assertNonNegativeInt(input.carPaymentCentsPerMonth, 'carPaymentCentsPerMonth')
  assertNonNegativeInt(input.personalInsuranceCentsPerMonth, 'personalInsuranceCentsPerMonth')
  assertNonNegativeInt(input.otherFixedCentsPerMonth, 'otherFixedCentsPerMonth')
  assertNonNegativeInt(input.desiredProfitCentsPerHour, 'desiredProfitCentsPerHour')
  const phone = input.phoneDataCentsPerMonth ?? 0
  const registration = input.registrationFeesCentsPerMonth ?? 0
  const washes = input.cleaningCentsPerMonth ?? 0
  const wav = input.wavOrPetSetupCentsPerMonth ?? 0
  assertNonNegativeInt(phone, 'phoneDataCentsPerMonth')
  assertNonNegativeInt(registration, 'registrationFeesCentsPerMonth')
  assertNonNegativeInt(washes, 'cleaningCentsPerMonth')
  assertNonNegativeInt(wav, 'wavOrPetSetupCentsPerMonth')
  const mileShare = input.fixedCostMileSharePpm ?? 500_000
  if (!Number.isSafeInteger(mileShare) || mileShare < 0 || mileShare > PPM_SCALE) {
    throw new EngineError('BAD_CONFIG', 'fixed cost mile share must be from 0% to 100%')
  }
  const repositionShare = assertShare(input.unbilledRepositioningSharePpm ?? 0, 'unbilledRepositioningSharePpm')
  const waitingShare = assertShare(input.unbilledWaitingSharePpm ?? 0, 'unbilledWaitingSharePpm')
  const incomeTaxPpm = input.incomeTaxPpm ?? 0
  assertNonNegativeInt(incomeTaxPpm, 'incomeTaxPpm')
  const skipSelfEmployment = input.selfEmploymentTaxPpm === 0
  if (input.selfEmploymentTaxPpm !== undefined && input.selfEmploymentTaxPpm !== 0) {
    assertNonNegativeInt(input.selfEmploymentTaxPpm, 'selfEmploymentTaxPpm')
  }
  if (input.expectedEngagedMilliMiles !== null) {
    assertNonNegativeInt(input.expectedEngagedMilliMiles, 'expectedEngagedMilliMiles')
  }
  if (input.expectedEngagedSeconds !== null) {
    assertNonNegativeInt(input.expectedEngagedSeconds, 'expectedEngagedSeconds')
  }
  const freeWait = input.freePickupWaitMinutes ?? DEFAULT_FREE_PICKUP_WAIT_MINUTES
  const loading = input.loadingMinutes ?? DEFAULT_LOADING_MINUTES
  const turnaround = input.turnaroundMinutes ?? DEFAULT_TURNAROUND_MINUTES
  assertPickupGraceMinutes(freeWait)
  assertNonNegativeInt(loading, 'loadingMinutes')
  assertNonNegativeInt(turnaround, 'turnaroundMinutes')
  const cleaningPerRide = input.cleaningCentsPerRide ?? 0
  assertNonNegativeInt(cleaningPerRide, 'cleaningCentsPerRide')
  const spread = input.spreadPerRideTimeIntoRates ?? false
  if (input.expectedRidesPerMonth != null) {
    assertNonNegativeInt(input.expectedRidesPerMonth, 'expectedRidesPerMonth')
  }

  const monthly: MonthlyItem[] = [
    { code: 'car-payment', label: 'Car payment', cents: input.carPaymentCentsPerMonth },
    { code: 'insurance', label: 'Personal insurance', cents: input.personalInsuranceCentsPerMonth },
    { code: 'phone', label: 'Phone and data', cents: phone },
    { code: 'registration', label: 'Registration and fees', cents: registration },
    { code: 'washes', label: 'Washes and cleaning', cents: washes },
    { code: 'wav-pet', label: 'Wheelchair-accessible or pet setup', cents: wav },
    { code: 'other-fixed', label: 'Other fixed costs', cents: input.otherFixedCentsPerMonth },
  ]
  for (const other of input.otherMonthlyCosts ?? []) {
    monthly.push({
      code: 'other-monthly',
      label: assertCostName(other.name, 'monthly cost'),
      cents: other.centsPerMonth,
    })
    assertNonNegativeInt(other.centsPerMonth, 'otherMonthlyCents')
  }
  const perRideCash: { label: string; cents: number }[] = []
  if (cleaningPerRide > 0) perRideCash.push({ label: 'Cleaning and supplies', cents: cleaningPerRide })
  for (const other of input.otherPerRideCosts ?? []) {
    const name = assertCostName(other.name, 'per-ride cost')
    assertNonNegativeInt(other.centsPerRide, 'otherPerRideCents')
    if (other.centsPerRide > 0) perRideCash.push({ label: name, cents: other.centsPerRide })
  }

  const fixedCents = monthly.reduce((sum, item) => sum + item.cents, 0)
  const miles = input.expectedEngagedMilliMiles
  const seconds = input.expectedEngagedSeconds
  if (fixedCents > 0 && (miles === null || miles === 0) && (seconds === null || seconds === 0)) {
    throw new EngineError('NO_USAGE', 'fixed monthly costs need expected engaged miles or hours')
  }

  const depreciation = depreciationPerMile(input.depreciation)
  const loanOverlap = input.carPaymentCentsPerMonth > 0 && depreciation > 0
  const cleaningOverlap = washes > 0 && cleaningPerRide > 0
  const breakdown: RateBreakdownLine[] = []

  const fuelGross = grossShare(input.fuelMicrocentsPerMile, repositionShare)
  const maintenanceGross = grossShare(input.maintenanceMicrocentsPerMile, repositionShare)
  const depreciationGross = grossShare(depreciation, repositionShare)
  breakdown.push({
    code: 'fuel',
    label: 'Fuel or energy',
    detail: 'Per mile, before the unbilled-repositioning gross-up. A pickup and a billed return are not in this.',
    perMileMicrocents: input.fuelMicrocentsPerMile,
    perMinuteMicrocents: 0,
  })
  breakdown.push({
    code: 'maintenance',
    label: 'Maintenance and wear',
    detail: 'Per mile, before the unbilled-repositioning gross-up.',
    perMileMicrocents: input.maintenanceMicrocentsPerMile,
    perMinuteMicrocents: 0,
  })
  const depreciationDetail = input.depreciation == null
    ? 'Not entered. Optional, and separate from the car payment. A loan payment pays down the car, so the full payment plus the full drop in value counts that drop twice.'
    : loanOverlap
      ? `${formatDollars(input.depreciation.valueNowCents - input.depreciation.valueLaterCents)} drop ÷ ${milesLabel(input.depreciation.milliMiles)} miles. A car payment is also entered. The full payment plus this drop counts the drop twice, unless the payment is interest only.`
      : `${formatDollars((input.depreciation.valueNowCents) - input.depreciation.valueLaterCents)} drop ÷ ${milesLabel(input.depreciation.milliMiles)} miles. Separate from the car payment.`
  breakdown.push({
    code: 'depreciation',
    label: 'Depreciation',
    detail: depreciationDetail,
    perMileMicrocents: depreciation,
    perMinuteMicrocents: 0,
  })

  let fixedPerMile = 0
  let fixedPerMinute = 0
  for (const item of monthly) {
    if (item.cents <= 0) continue
    const both = miles !== null && miles > 0 && seconds !== null && seconds > 0
    let mileCents = 0
    let timeCents = 0
    if (both) {
      mileCents = Number(roundDivHalfAway(BigInt(item.cents) * BigInt(mileShare), BigInt(PPM_SCALE)))
      timeCents = item.cents - mileCents
    } else if (miles !== null && miles > 0) {
      mileCents = item.cents
    } else {
      timeCents = item.cents
    }
    const mileMicro = mileCents > 0 && miles !== null ? microPerMileFromMonthly(mileCents, miles) : 0
    const minuteMicro = timeCents > 0 && seconds !== null ? microPerMinuteFromMonthly(timeCents, seconds) : 0
    fixedPerMile += mileMicro
    fixedPerMinute += minuteMicro
    const mileDetail =
      miles !== null && mileCents > 0
        ? `${formatDollars(mileCents)} per month ÷ ${milesLabel(miles)} engaged miles`
        : 'No amount on miles'
    const timeDetail =
      seconds !== null && timeCents > 0
        ? `${formatDollars(timeCents)} per month ÷ ${hoursLabel(seconds)} engaged hours`
        : 'No amount on time'
    breakdown.push({
      code: item.code,
      label: item.label,
      detail: `${mileDetail}. ${timeDetail}. Spread over engaged miles and hours only. Unbilled miles do not gross a monthly bill up.`,
      perMileMicrocents: mileMicro,
      perMinuteMicrocents: minuteMicro,
    })
  }

  const tax = skipSelfEmployment
    ? null
    : hourlyPreTaxFromScheduleSe({
        takeHomeCentsPerHour: input.desiredProfitCentsPerHour,
        incomeTaxPpm,
        year: input.scheduleSeYear,
        additionalMedicareThresholdCents: input.additionalMedicareThresholdCents,
        expectedAnnualOnlineHours: input.expectedAnnualOnlineHours,
        socialSecurityWagesCents: input.socialSecurityWagesCents,
        medicareWagesCents: input.medicareWagesCents,
      })
  const preTax = tax
    ? tax.preTaxCentsPerHour
    : preTaxHourlyCents(input.desiredProfitCentsPerHour, 0, incomeTaxPpm)
  const profitBase = Number(roundDivHalfAway(centsToMicro(preTax), 60n))
  const profitGross = grossShare(profitBase, waitingShare)
  const waitingExtra = profitGross - profitBase
  const profitDetail = tax
    ? `${formatDollars(input.desiredProfitCentsPerHour)} take-home per hour, grossed up with Schedule SE and ${formatPercent(incomeTaxPpm)} income tax, is ${formatDollars(preTax)} per hour, then ÷ 60. Before the unpaid-waiting gross-up.`
    : `${formatDollars(input.desiredProfitCentsPerHour)} take-home per hour. Self-employment tax is not applied. Income tax ${formatPercent(incomeTaxPpm)} gives ${formatDollars(preTax)} per hour, then ÷ 60. Before the unpaid-waiting gross-up.`
  breakdown.push({
    code: 'profit',
    label: 'Take-home hourly profit',
    detail: profitDetail,
    perMileMicrocents: 0,
    perMinuteMicrocents: profitBase,
  })

  const repositionExtra = fuelGross - input.fuelMicrocentsPerMile + (maintenanceGross - input.maintenanceMicrocentsPerMile) + (depreciationGross - depreciation)
  breakdown.push({
    code: 'unbilled-repositioning',
    label: 'Unbilled repositioning',
    detail:
      repositionShare === 0
        ? 'Default 0%. Not an estimate of your city. A pickup and a billed return are already charged on the trip, so they are not in this. Raise it only for miles no rider pays for.'
        : `${formatPercent(repositionShare)} of miles are repositioning no rider pays for. Fuel, maintenance, and depreciation are grossed up by 1 ÷ (1 − that share). A pickup and a billed return are not in this share.`,
    perMileMicrocents: repositionExtra,
    perMinuteMicrocents: 0,
  })
  breakdown.push({
    code: 'unpaid-waiting',
    label: 'Unpaid waiting between rides',
    detail:
      waitingShare === 0
        ? 'Default 0%. Not an estimate of your city. This is online time with no request. The drive to a pickup is billed, so it is not in this.'
        : `${formatPercent(waitingShare)} of online time is waiting with no request. Paid minutes are grossed up so that waiting is covered. The drive to a pickup is not in this share.`,
    perMileMicrocents: 0,
    perMinuteMicrocents: waitingExtra,
  })

  const allInPerMinute = fixedPerMinute + profitGross
  const perRideMinutes = freeWait + loading + turnaround
  let spreadPerMinute = 0
  if (spread && perRideMinutes > 0) {
    if (input.expectedRidesPerMonth == null || input.expectedRidesPerMonth <= 0) {
      throw new EngineError('NO_USAGE', 'spreading per-ride time needs the rides you expect this month')
    }
    if (seconds === null || seconds <= 0) {
      throw new EngineError('NO_USAGE', 'spreading per-ride time needs expected engaged hours')
    }
    const monthlyMicro = BigInt(allInPerMinute) * BigInt(perRideMinutes) * BigInt(input.expectedRidesPerMonth)
    spreadPerMinute = asSafeInt(roundDivHalfAway(monthlyMicro * 60n, BigInt(seconds)), 'per-ride spread')
    breakdown.push({
      code: 'per-ride-spread',
      label: 'Per-ride time, spread into the rate',
      detail: `${perRideMinutes} minutes × ${input.expectedRidesPerMonth} rides, priced at the all-in per-minute amount, spread across ${hoursLabel(seconds)} engaged hours. Left out of the minimum so a short ride does not pay it twice.`,
      perMileMicrocents: 0,
      perMinuteMicrocents: spreadPerMinute,
    })
  }

  const perMile = input.fuelMicrocentsPerMile + input.maintenanceMicrocentsPerMile + depreciation + repositionExtra + fixedPerMile
  const perMinute = allInPerMinute + spreadPerMinute

  const mileFloor = activeFloor(input.floorPerMileMicrocents, input.wageModuleEnabled)
  const minuteFloor = activeFloor(input.floorPerMinuteMicrocents, input.wageModuleEnabled)
  const clampedMile = clampRate(perMile, mileFloor, input.ceilingPerMileMicrocents)
  const clampedMinute = clampRate(perMinute, minuteFloor, input.ceilingPerMinuteMicrocents)
  const clampedToFloor = clampedMile > perMile || clampedMinute > perMinute
  const clampedToCeiling = clampedMile < perMile || clampedMinute < perMinute
  if (clampedToFloor || clampedToCeiling) {
    breakdown.push({
      code: 'clamp',
      label: 'Operator floor and ceiling',
      detail: clampedToFloor ? 'Raised to the operator floor' : 'Lowered to the operator ceiling',
      perMileMicrocents: clampedMile - perMile,
      perMinuteMicrocents: clampedMinute - perMinute,
    })
  }

  const minutesInMinimum = spread ? 0 : perRideMinutes
  const minimumLines: MinimumFareLine[] = []
  const minuteBuckets = [
    {
      code: 'pickup-grace',
      label: 'Free pickup grace',
      minutes: freeWait,
      detail:
        'Unpaid minutes at the pickup. This is the driver\'s grace. Minutes after it are billed as Pickup wait and are not in this minimum. The drive to the pickup is already billed and is not in this.',
    },
    {
      code: 'loading',
      label: 'Loading and unloading',
      minutes: loading,
      detail: 'Minutes at the curb that the route time does not include. Estimate unless you change it.',
    },
    {
      code: 'turnaround',
      label: 'Turnaround after drop-off',
      minutes: turnaround,
      detail: 'Minutes after the drop-off before the next request. Pulling over and finishing up. Estimate unless you change it.',
    },
  ]
  let timeMicro = 0n
  for (const bucket of minuteBuckets) {
    if (spread) {
      minimumLines.push({
        code: bucket.code,
        label: bucket.label,
        detail: `${bucket.minutes} minutes are spread into the per-minute rate. Not in the minimum, so a short ride does not pay them twice. ${bucket.detail}`,
        microcents: 0,
      })
      continue
    }
    const micro = BigInt(allInPerMinute) * BigInt(bucket.minutes)
    timeMicro += micro
    minimumLines.push({
      code: bucket.code,
      label: bucket.label,
      detail: `${bucket.minutes} minutes × the all-in per-minute amount. ${bucket.detail}`,
      microcents: asSafeInt(micro, bucket.code),
    })
  }
  let cashCents = 0
  for (const cash of perRideCash) {
    cashCents += cash.cents
    minimumLines.push({
      code: 'per-ride-cash',
      label: cash.label,
      detail: 'Per ride, on the minimum only. Not spread into the per-mile or per-minute rate.',
      microcents: asSafeInt(centsToMicro(cash.cents), cash.label),
    })
  }
  const totalMicro = timeMicro + centsToMicro(cashCents)
  const minimumCents = roundUpToQuarterCents(totalMicro)
  const roundUpMicro = BigInt(minimumCents) * BigInt(MICROCENTS_PER_CENT) - totalMicro
  if (roundUpMicro > 0n) {
    minimumLines.push({
      code: 'round-up',
      label: 'Rounded up to the next $0.25',
      detail: 'An amount already on a $0.25 step stays there. This is not a base fee.',
      microcents: asSafeInt(roundUpMicro, 'round-up'),
    })
  }

  return {
    perMileMicrocents: clampedMile,
    perMinuteMicrocents: clampedMinute,
    unclampedPerMileMicrocents: perMile,
    unclampedPerMinuteMicrocents: perMinute,
    breakdown,
    clampedToFloor,
    clampedToCeiling,
    overridable: true,
    includesBilledEmptyMiles: false,
    allInPerMinuteMicrocents: allInPerMinute,
    preTaxProfitCentsPerHour: preTax,
    loanOverlap,
    cleaningOverlap,
    taxNote: rateAssistantTaxNote({
      incomeTaxPpm,
      skippedSelfEmployment: tax === null,
      year: tax?.year ?? SCHEDULE_SE_2026,
      assumedUnderThresholds: tax?.assumedUnderThresholds ?? false,
      socialSecurityCapped: tax?.socialSecurityCapped ?? false,
      additionalMedicareApplied: tax?.additionalMedicareApplied ?? false,
    }),
    mileageNote: standardMileageNote(),
    minimumFare: {
      cents: minimumCents,
      appliedByDefault: false,
      isBaseFee: false,
      spreadIntoRates: spread,
      minutesInMinimum,
      perRideMinutes,
      timeMicrocents: asSafeInt(timeMicro, 'minimum time'),
      cashCents,
      roundUpMicrocents: asSafeInt(roundUpMicro, 'round-up'),
      stepCents: MINIMUM_FARE_STEP_CENTS,
      lines: minimumLines,
    },
  }
}

export interface TrueCostInput {
  purchaseCents: number
  /** Null leaves resale in the cost. The founder's example leaves it out. */
  resaleCents: number | null
  lifetimeMilliMiles: number
  /** Liquid fuel. Mutually exclusive with the energy fields. */
  fuelCentsPerGallon: number | null
  milliMilesPerGallon: number | null
  /** Electricity or another energy price, in cents per the driver's unit. */
  energyCentsPerUnit: number | null
  milliMilesPerEnergyUnit: number | null
  maintenanceMicrocentsPerMile: number | null
  maintenanceYearlyCents: number | null
  yearlyMilliMiles: number | null
  /** Insurance, registration, and loan interest for the year. */
  fixedYearlyCents: number | null
  /** Earnings the driver wants, already expressed per mile. Not a default. */
  earningsMicrocentsPerMile: number
}

export interface TrueCostPart {
  code: string
  label: string
  microcentsPerMile: number
}

export interface TrueCostResult {
  costMicrocentsPerMile: number
  suggestedPerMileMicrocents: number
  /** This calculator does not suggest a per-minute rate. The rate assistant does. */
  suggestsPerMinute: false
  maintenanceMissing: boolean
  /** Empty miles are not an input. Pickup and return are charged on the trip. */
  includesEmptyMiles: false
  parts: TrueCostPart[]
}

function perMileFromCents(cents: number, milliMiles: number): number {
  if (milliMiles <= 0) throw new EngineError('NO_USAGE', 'miles must be above 0')
  return Number(roundDivHalfAway(centsToMicro(cents) * 1000n, BigInt(milliMiles)))
}

/** Documented per-mile cost build. It does not fold empty miles into the rate. */
export function trueCostPerMile(input: TrueCostInput): TrueCostResult {
  assertNonNegativeInt(input.purchaseCents, 'purchaseCents')
  assertNonNegativeInt(input.lifetimeMilliMiles, 'lifetimeMilliMiles')
  assertNonNegativeInt(input.earningsMicrocentsPerMile, 'earningsMicrocentsPerMile')
  if (input.resaleCents !== null) assertNonNegativeInt(input.resaleCents, 'resaleCents')
  const resale = input.resaleCents ?? 0
  if (resale > input.purchaseCents) {
    throw new EngineError('BAD_INPUT', 'resale cannot exceed the purchase price')
  }
  const fuelSet = input.fuelCentsPerGallon !== null || input.milliMilesPerGallon !== null
  const energySet = input.energyCentsPerUnit !== null || input.milliMilesPerEnergyUnit !== null
  if (fuelSet && energySet) {
    throw new EngineError('BAD_INPUT', 'use either fuel or energy, not both')
  }

  const parts: TrueCostPart[] = []
  const car = perMileFromCents(input.purchaseCents - resale, input.lifetimeMilliMiles)
  parts.push({
    code: 'car',
    label: input.resaleCents === null ? 'Car, resale not subtracted' : 'Car, after resale',
    microcentsPerMile: car,
  })

  let fuel = 0
  if (input.fuelCentsPerGallon !== null && input.milliMilesPerGallon !== null) {
    assertNonNegativeInt(input.fuelCentsPerGallon, 'fuelCentsPerGallon')
    fuel = perMileFromCents(input.fuelCentsPerGallon, input.milliMilesPerGallon)
    parts.push({ code: 'fuel', label: 'Fuel', microcentsPerMile: fuel })
  } else if (input.energyCentsPerUnit !== null && input.milliMilesPerEnergyUnit !== null) {
    assertNonNegativeInt(input.energyCentsPerUnit, 'energyCentsPerUnit')
    fuel = perMileFromCents(input.energyCentsPerUnit, input.milliMilesPerEnergyUnit)
    parts.push({ code: 'energy', label: 'Energy', microcentsPerMile: fuel })
  }

  let maintenance = 0
  const maintenanceMissing =
    input.maintenanceMicrocentsPerMile === null && input.maintenanceYearlyCents === null
  if (input.maintenanceMicrocentsPerMile !== null) {
    assertNonNegativeInt(input.maintenanceMicrocentsPerMile, 'maintenanceMicrocentsPerMile')
    maintenance += input.maintenanceMicrocentsPerMile
  }
  if (input.maintenanceYearlyCents !== null) {
    assertNonNegativeInt(input.maintenanceYearlyCents, 'maintenanceYearlyCents')
    if (input.yearlyMilliMiles === null) {
      throw new EngineError('NO_USAGE', 'yearly maintenance needs yearly miles')
    }
    maintenance += perMileFromCents(input.maintenanceYearlyCents, input.yearlyMilliMiles)
  }
  parts.push({
    code: 'maintenance',
    label: 'Maintenance',
    microcentsPerMile: maintenance,
  })

  let fixed = 0
  if (input.fixedYearlyCents !== null) {
    assertNonNegativeInt(input.fixedYearlyCents, 'fixedYearlyCents')
    if (input.yearlyMilliMiles === null) {
      throw new EngineError('NO_USAGE', 'yearly fixed costs need yearly miles')
    }
    fixed = perMileFromCents(input.fixedYearlyCents, input.yearlyMilliMiles)
  }
  parts.push({ code: 'fixed', label: 'Fixed yearly costs', microcentsPerMile: fixed })
  parts.push({
    code: 'earnings',
    label: 'Earnings the driver wants',
    microcentsPerMile: input.earningsMicrocentsPerMile,
  })

  const cost = car + fuel + maintenance + fixed
  return {
    costMicrocentsPerMile: cost,
    suggestedPerMileMicrocents: cost + input.earningsMicrocentsPerMile,
    suggestsPerMinute: false,
    maintenanceMissing,
    includesEmptyMiles: false,
    parts,
  }
}

/** $1.00 per mile as microcents. Useful in tests and call sites. */
export function dollarsPerMileToMicrocents(cents: number): number {
  assertInt(cents, 'cents')
  return cents * MICROCENTS_PER_CENT
}
