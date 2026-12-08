import { EngineError } from './errors.js'
import {
  assertInt,
  assertNonNegativeInt,
  centsToMicro,
  formatDollars,
  MICROCENTS_PER_CENT,
  PPM_SCALE,
  roundDivHalfAway,
} from './money.js'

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

export interface RateAssistantInput extends RateBounds {
  /** Fuel or energy, microcents per mile. */
  fuelMicrocentsPerMile: number
  /** Maintenance and wear, microcents per mile. */
  maintenanceMicrocentsPerMile: number
  carPaymentCentsPerMonth: number
  personalInsuranceCentsPerMonth: number
  otherFixedCentsPerMonth: number
  /** Thousandths of a mile the driver expects to drive engaged this month. */
  expectedEngagedMilliMiles: number | null
  /** Engaged seconds the driver expects this month. */
  expectedEngagedSeconds: number | null
  desiredProfitCentsPerHour: number
  /** Ppm of fixed monthly cost placed on miles when both usages are set. Default 50%. */
  fixedCostMileSharePpm?: number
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
}

function microPerMileFromMonthly(cents: number, milliMiles: number): number {
  if (milliMiles <= 0) throw new EngineError('NO_USAGE', 'expected engaged miles must be above 0')
  return Number(roundDivHalfAway(centsToMicro(cents) * 1000n, BigInt(milliMiles)))
}

function microPerMinuteFromMonthly(cents: number, seconds: number): number {
  if (seconds <= 0) throw new EngineError('NO_USAGE', 'expected engaged time must be above 0')
  return Number(roundDivHalfAway(centsToMicro(cents) * 60n, BigInt(seconds)))
}

/**
 * Suggest a per-mile rate and a per-minute rate from the driver's own costs
 * and the hourly profit they want. The suggestion is clamped to the operator
 * floors and ceilings. The driver can still type a different rate.
 */
export function suggestDriverRates(input: RateAssistantInput): RateSuggestion {
  assertNonNegativeInt(input.fuelMicrocentsPerMile, 'fuelMicrocentsPerMile')
  assertNonNegativeInt(input.maintenanceMicrocentsPerMile, 'maintenanceMicrocentsPerMile')
  assertNonNegativeInt(input.carPaymentCentsPerMonth, 'carPaymentCentsPerMonth')
  assertNonNegativeInt(input.personalInsuranceCentsPerMonth, 'personalInsuranceCentsPerMonth')
  assertNonNegativeInt(input.otherFixedCentsPerMonth, 'otherFixedCentsPerMonth')
  assertNonNegativeInt(input.desiredProfitCentsPerHour, 'desiredProfitCentsPerHour')
  const mileShare = input.fixedCostMileSharePpm ?? 500_000
  if (mileShare < 0 || mileShare > PPM_SCALE) {
    throw new EngineError('BAD_CONFIG', 'fixed cost mile share must be from 0% to 100%')
  }
  if (input.expectedEngagedMilliMiles !== null) {
    assertNonNegativeInt(input.expectedEngagedMilliMiles, 'expectedEngagedMilliMiles')
  }
  if (input.expectedEngagedSeconds !== null) {
    assertNonNegativeInt(input.expectedEngagedSeconds, 'expectedEngagedSeconds')
  }

  const fixedCents =
    input.carPaymentCentsPerMonth +
    input.personalInsuranceCentsPerMonth +
    input.otherFixedCentsPerMonth
  const miles = input.expectedEngagedMilliMiles
  const seconds = input.expectedEngagedSeconds
  if (fixedCents > 0 && (miles === null || miles === 0) && (seconds === null || seconds === 0)) {
    throw new EngineError('NO_USAGE', 'fixed monthly costs need expected engaged miles or hours')
  }

  const breakdown: RateBreakdownLine[] = []
  let perMile = input.fuelMicrocentsPerMile + input.maintenanceMicrocentsPerMile
  let perMinute = 0

  breakdown.push({
    code: 'fuel',
    label: 'Fuel or energy',
    detail: 'Entered per mile, charged per mile',
    perMileMicrocents: input.fuelMicrocentsPerMile,
    perMinuteMicrocents: 0,
  })
  breakdown.push({
    code: 'maintenance',
    label: 'Maintenance and wear',
    detail: 'Entered per mile, charged per mile',
    perMileMicrocents: input.maintenanceMicrocentsPerMile,
    perMinuteMicrocents: 0,
  })

  if (fixedCents > 0) {
    const both = miles !== null && miles > 0 && seconds !== null && seconds > 0
    let mileCents = 0
    let timeCents = 0
    if (both) {
      mileCents = Number(roundDivHalfAway(BigInt(fixedCents) * BigInt(mileShare), BigInt(PPM_SCALE)))
      timeCents = fixedCents - mileCents
    } else if (miles !== null && miles > 0) {
      mileCents = fixedCents
    } else {
      timeCents = fixedCents
    }
    const mileMicro = mileCents > 0 && miles !== null ? microPerMileFromMonthly(mileCents, miles) : 0
    const minuteMicro = timeCents > 0 && seconds !== null ? microPerMinuteFromMonthly(timeCents, seconds) : 0
    perMile += mileMicro
    perMinute += minuteMicro
    const mileDetail =
      miles !== null && mileCents > 0
        ? `${formatDollars(mileCents)} per month ÷ ${miles / 1000} engaged miles`
        : 'No fixed cost on miles'
    const timeDetail =
      seconds !== null && timeCents > 0
        ? `${formatDollars(timeCents)} per month ÷ ${seconds / 3600} engaged hours`
        : 'No fixed cost on time'
    breakdown.push({
      code: 'fixed',
      label: 'Fixed monthly costs',
      detail: `${mileDetail}. ${timeDetail}. Car payment, personal insurance, and other fixed costs.`,
      perMileMicrocents: mileMicro,
      perMinuteMicrocents: minuteMicro,
    })
  }

  const profitMicro = Number(
    roundDivHalfAway(centsToMicro(input.desiredProfitCentsPerHour), 60n),
  )
  perMinute += profitMicro
  breakdown.push({
    code: 'profit',
    label: 'Desired hourly profit',
    detail: `${formatDollars(input.desiredProfitCentsPerHour)} per engaged hour ÷ 60`,
    perMileMicrocents: 0,
    perMinuteMicrocents: profitMicro,
  })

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
      detail: clampedToFloor
        ? 'Raised to the operator floor'
        : 'Lowered to the operator ceiling',
      perMileMicrocents: clampedMile - perMile,
      perMinuteMicrocents: clampedMinute - perMinute,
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
