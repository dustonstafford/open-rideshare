import { OPERATOR_MARGIN_CAP_PPM } from './config.js'
import { EngineError } from './errors.js'
import {
  assertNonNegativeInt,
  centsToMicro,
  formatDollars,
  MICROCENTS_PER_CENT,
  PPM_SCALE,
  roundDivHalfAway,
} from './money.js'

export type CostType =
  | 'insurance'
  | 'card_processing'
  | 'servers'
  | 'background_checks'
  | 'support'
  | 'regulator'
  | 'other'

export type CoverageStatus = 'driver_primary' | 'operator_primary' | 'blocked'

export type VerificationStatus =
  | 'verified'
  | 'pending'
  | 'rejected'
  | 'unknown'
  | 'expired'
  | 'missing'

export interface CoverageOffer {
  type: string
  limitCents: number
}

export interface PolicyPeriods {
  id: string
  periods: Readonly<Record<string, readonly CoverageOffer[]>>
}

export interface DriverPolicyInput extends PolicyPeriods {
  verification: VerificationStatus
}

export interface OperatorPolicyInput extends PolicyPeriods {
  /** Types for which the operator policy is primary even when the driver policy also meets them. */
  primaryTypes: readonly string[]
}

export interface PeriodRequirement {
  period: string
  required: readonly { type: string; minimumLimitCents: number }[]
  actions: readonly ('online' | 'accept')[]
}

export interface CoverageDecision {
  period: string
  type: string
  status: CoverageStatus
  policyId: string | null
  reason: string
}

function offerMeets(
  policy: PolicyPeriods | null,
  period: string,
  type: string,
  minimumLimitCents: number,
): boolean {
  if (!policy) return false
  const offers = policy.periods[period]
  if (!offers) return false
  return offers.some((offer) => offer.type === type && offer.limitCents >= minimumLimitCents)
}

function driverMeets(policy: DriverPolicyInput | null, period: string, type: string, minimum: number): boolean {
  if (!policy || policy.verification !== 'verified') return false
  return offerMeets(policy, period, type, minimum)
}

/**
 * Driver policy, then operator policy, then a block.
 * Unknown, pending, rejected, expired, and missing verification do not cover the type.
 * Limits on two policies are not added together.
 */
export function resolveCoverage(input: {
  moduleEnabled: boolean
  requirements: readonly PeriodRequirement[]
  driverPolicies: readonly DriverPolicyInput[]
  operatorPolicy: OperatorPolicyInput | null
}): { decisions: CoverageDecision[]; blocked: boolean } {
  if (!input.moduleEnabled) return { decisions: [], blocked: false }
  const decisions: CoverageDecision[] = []
  for (const requirement of input.requirements) {
    for (const required of requirement.required) {
      const driverPolicy =
        input.driverPolicies.find((policy) =>
          driverMeets(policy, requirement.period, required.type, required.minimumLimitCents),
        ) ?? null
      const operatorMeets = offerMeets(
        input.operatorPolicy,
        requirement.period,
        required.type,
        required.minimumLimitCents,
      )
      const operatorMarkedPrimary = input.operatorPolicy?.primaryTypes.includes(required.type) ?? false
      let status: CoverageStatus
      let policyId: string | null
      let reason: string
      if (driverPolicy && operatorMeets && operatorMarkedPrimary) {
        status = 'operator_primary'
        policyId = input.operatorPolicy?.id ?? null
        reason = `${requirement.period} ${required.type}: operator policy is marked primary`
      } else if (driverPolicy) {
        status = 'driver_primary'
        policyId = driverPolicy.id
        reason = `${requirement.period} ${required.type}: driver policy is primary`
      } else if (operatorMeets) {
        status = 'operator_primary'
        policyId = input.operatorPolicy?.id ?? null
        reason = `${requirement.period} ${required.type}: operator policy is the fallback`
      } else {
        status = 'blocked'
        policyId = null
        reason = `${requirement.period} ${required.type}: short of ${required.minimumLimitCents} cents. A verified driver policy or an operator policy covering it would clear the block.`
      }
      decisions.push({
        period: requirement.period,
        type: required.type,
        status,
        policyId,
        reason,
      })
    }
  }
  return { decisions, blocked: decisions.some((decision) => decision.status === 'blocked') }
}

export function actionAllowed(
  moduleEnabled: boolean,
  requirements: readonly PeriodRequirement[],
  decisions: readonly CoverageDecision[],
  action: 'online' | 'accept',
): { ok: boolean; blocks: CoverageDecision[] } {
  if (!moduleEnabled) return { ok: true, blocks: [] }
  const blocks: CoverageDecision[] = []
  for (const requirement of requirements) {
    if (!requirement.actions.includes(action)) continue
    for (const required of requirement.required) {
      const decision = decisions.find(
        (item) => item.period === requirement.period && item.type === required.type,
      )
      if (!decision || decision.status === 'blocked') {
        blocks.push(
          decision ?? {
            period: requirement.period,
            type: required.type,
            status: 'blocked',
            policyId: null,
            reason: `${requirement.period} ${required.type}: not resolved`,
          },
        )
      }
    }
  }
  return { ok: blocks.length === 0, blocks }
}

export type UsageScope = 'on_trip' | 'engaged' | 'engaged_and_return'

export interface RateLine {
  id: string
  label: string
  costType: CostType
  coverageType: string | null
  perDriverFixed: boolean
  kind: 'per_mile' | 'per_minute' | 'per_ride' | 'regulator_per_trip' | 'percentage_driver_fares' | 'percentage_custom' | 'percentage_total'
  scope: UsageScope | null
  microcentsPerMile: number
  microcentsPerMinute: number
  cents: number
  ppm: number
  /** False when a percentage was applied to a bill that is not itself a percentage. */
  matched: boolean
  reason: string
}

export interface BillComponent {
  id: string
  label: string
  costType: CostType
  /** Null for a bill that is not tied to one coverage type. */
  coverageType: string | null
  period: string | null
  /**
   * per_mile and per_minute amounts are already unit rates, in microcents.
   * flat_period, one_time, per_claim, and minimum amounts are period cents.
   * app_on is a time rate that is converted onto engaged miles and minutes.
   */
  basis:
    | { kind: 'per_mile'; microcentsPerMile: number; scope: UsageScope }
    | { kind: 'per_minute'; microcentsPerMinute: number; scope: 'engaged' | 'engaged_and_return' }
    | { kind: 'per_hour'; microcentsPerHour: number; scope: 'engaged' | 'engaged_and_return' }
    | {
        kind: 'app_on'
        per: 'minute' | 'hour'
        microcentsPerUnit: number
        /** Operator guess of app-on exposure. Idle time is not read from a trace. */
        expectedAppOnSeconds: number
        expectedEngagedMilliMiles: number
        expectedEngagedSeconds: number
        mileSharePpm?: number
      }
    | { kind: 'per_trip'; cents: number }
    | {
        kind: 'percentage'
        ppm: number
        base: 'total_charged' | 'driver_trip_fares' | 'custom'
        /** True only when the bill itself states a percentage of that base. */
        billStatesPercentage: boolean
      }
    | {
        kind: 'flat_period'
        cents: number
        scope: 'policy' | 'vehicle' | 'rostered_driver'
        metric: 'engaged' | 'on_trip' | 'rides' | 'engaged_miles' | 'engaged_minutes'
      }
    | { kind: 'one_time'; cents: number }
    | { kind: 'minimum_premium'; cents: number }
    | { kind: 'deposit'; cents: number }
    | { kind: 'per_claim'; cents: number; driverId: string }
    | { kind: 'regulator_per_trip'; cents: number }
}

export interface DriverUsage {
  driverId: string
  onRoster: boolean
  dormant: boolean
  /** When true, a dormant driver is left off per-driver fixed costs. */
  policyAllowsRosterRemoval: boolean
  engagedMilliMiles: number
  engagedSeconds: number
  onTripMilliMiles: number
  onTripSeconds: number
  rides: number
}

export interface DerivedCard {
  lines: RateLine[]
  warnings: string[]
  /** Not a receipt line. Shortfall is assessed at the end of the period. */
  minimumPremiumCents: number
  /** Not a receipt line. The audit difference moves the next rates. */
  depositCents: number
  /** Added to that driver's carry-forward. Never to another driver. */
  perClaimCents: number
  /** Onboarding or other one-time cents attributed to this driver. */
  oneTimeCents: number
  unallocatedCents: number
}

export function attributePerDriverFixed(input: {
  amountCents: number
  dormant: boolean
  policyAllowsRosterRemoval: boolean
}): number {
  assertNonNegativeInt(input.amountCents, 'amountCents')
  if (input.dormant && input.policyAllowsRosterRemoval) return 0
  return input.amountCents
}

function decisionFor(
  decisions: readonly CoverageDecision[] | null,
  component: BillComponent,
): CoverageDecision | null {
  if (!decisions || component.coverageType === null) return null
  return (
    decisions.find(
      (decision) =>
        decision.type === component.coverageType &&
        (component.period === null || decision.period === component.period),
    ) ?? null
  )
}

function componentApplies(
  component: BillComponent,
  driver: DriverUsage,
  decisions: readonly CoverageDecision[] | null,
  insuranceModuleEnabled: boolean,
): boolean {
  if (component.basis.kind === 'flat_period' && component.basis.scope === 'rostered_driver') {
    if (driver.dormant && driver.policyAllowsRosterRemoval) return false
    if (!driver.onRoster) return false
  }
  if (component.basis.kind === 'per_claim' && component.basis.driverId !== driver.driverId) return false
  if (!insuranceModuleEnabled || component.coverageType === null) return true
  const decision = decisionFor(decisions, component)
  if (!decision) return true
  return decision.status === 'operator_primary'
}

function lineBase(component: BillComponent, costType: CostType): Omit<RateLine, 'kind' | 'scope' | 'microcentsPerMile' | 'microcentsPerMinute' | 'cents' | 'ppm' | 'matched' | 'reason' | 'perDriverFixed'> {
  return {
    id: component.id,
    label: component.label,
    costType,
    coverageType: component.coverageType,
  }
}

function pushRate(
  lines: RateLine[],
  component: BillComponent,
  fields: Pick<RateLine, 'kind' | 'scope' | 'microcentsPerMile' | 'microcentsPerMinute' | 'cents' | 'ppm' | 'matched' | 'reason' | 'perDriverFixed'>,
): void {
  lines.push({ ...lineBase(component, component.costType), ...fields })
}

function convertAppOn(component: BillComponent): { perMile: number; perMinute: number; reason: string } {
  if (component.basis.kind !== 'app_on') throw new EngineError('BAD_INPUT', 'not an app-on bill')
  const basis = component.basis
  assertNonNegativeInt(basis.expectedAppOnSeconds, 'expectedAppOnSeconds')
  const periodMicro =
    basis.per === 'minute'
      ? roundDivHalfAway(BigInt(basis.microcentsPerUnit) * BigInt(basis.expectedAppOnSeconds), 60n)
      : roundDivHalfAway(BigInt(basis.microcentsPerUnit) * BigInt(basis.expectedAppOnSeconds), 3600n)
  const mileShare = basis.mileSharePpm ?? 500_000
  let mileMicro = roundDivHalfAway(periodMicro * BigInt(mileShare), BigInt(PPM_SCALE))
  let minuteMicro = periodMicro - mileMicro
  if (basis.expectedEngagedMilliMiles <= 0 && basis.expectedEngagedSeconds <= 0) {
    throw new EngineError('NO_USAGE', 'app-on conversion needs expected engaged miles or minutes')
  }
  if (basis.expectedEngagedMilliMiles <= 0) {
    minuteMicro += mileMicro
    mileMicro = 0n
  }
  if (basis.expectedEngagedSeconds <= 0) {
    mileMicro += minuteMicro
    minuteMicro = 0n
  }
  const perMile =
    basis.expectedEngagedMilliMiles > 0
      ? Number(roundDivHalfAway(mileMicro * 1000n, BigInt(basis.expectedEngagedMilliMiles)))
      : 0
  const perMinute =
    basis.expectedEngagedSeconds > 0
      ? Number(roundDivHalfAway(minuteMicro * 60n, BigInt(basis.expectedEngagedSeconds)))
      : 0
  return {
    perMile,
    perMinute,
    reason: `App-on ${basis.per} bill converted onto engaged miles and engaged minutes. Idle time is not counted.`,
  }
}

export interface FleetShare {
  driverId: string
  cents: number
  microcentsPerMile: number
  microcentsPerMinute: number
  perRideCents: number
}

/** Largest-remainder allocation. The shares sum to `totalCents`. */
export function allocateCents(totalCents: number, weights: readonly number[]): number[] {
  assertNonNegativeInt(totalCents, 'totalCents')
  const sum = weights.reduce((total, weight) => {
    assertNonNegativeInt(weight, 'weight')
    return total + weight
  }, 0)
  if (sum === 0 || totalCents === 0) return weights.map(() => 0)
  const rows = weights.map((weight, index) => {
    const prod = BigInt(totalCents) * BigInt(weight)
    return {
      index,
      floor: Number(prod / BigInt(sum)),
      remainder: prod % BigInt(sum),
    }
  })
  let left = totalCents - rows.reduce((total, row) => total + row.floor, 0)
  const order = [...rows].sort((a, b) => {
    if (a.remainder === b.remainder) return a.index - b.index
    return a.remainder > b.remainder ? -1 : 1
  })
  for (const row of order) {
    if (left <= 0) break
    row.floor += 1
    left -= 1
  }
  const out = weights.map(() => 0)
  for (const row of rows) out[row.index] = row.floor
  return out
}

function rateFromShare(shareCents: number, unitsMilli: number, perMinute: boolean): number {
  if (unitsMilli <= 0 || shareCents <= 0) return 0
  const micro = centsToMicro(shareCents)
  return Number(
    perMinute
      ? roundDivHalfAway(micro * 60n, BigInt(unitsMilli))
      : roundDivHalfAway(micro * 1000n, BigInt(unitsMilli)),
  )
}

/**
 * Split a shared bill by the usage that matches it.
 * Miles and minutes each take half of the bill when the metric names both,
 * so the two rates collect the bill once. An even split per driver is rejected.
 */
export function splitSharedCost(input: {
  amountCents: number
  metric: 'engaged' | 'on_trip' | 'rides' | 'engaged_miles' | 'engaged_minutes' | 'on_trip_miles' | 'on_trip_minutes'
  drivers: readonly DriverUsage[]
  eligible: readonly boolean[]
}): { shares: FleetShare[]; unallocatedCents: number } {
  if (input.eligible.length !== input.drivers.length) {
    throw new EngineError('BAD_INPUT', 'eligibility must match the driver list')
  }
  const eligibleDrivers = input.drivers.filter((_, index) => input.eligible[index])
  if (eligibleDrivers.length === 0) {
    return { shares: [], unallocatedCents: input.amountCents }
  }
  const weightFor = (driver: DriverUsage): { miles: number; minutes: number; rides: number } => {
    if (input.metric === 'rides') return { miles: 0, minutes: 0, rides: driver.rides }
    if (input.metric === 'engaged_miles') return { miles: driver.engagedMilliMiles, minutes: 0, rides: 0 }
    if (input.metric === 'engaged_minutes') return { miles: 0, minutes: driver.engagedSeconds, rides: 0 }
    if (input.metric === 'on_trip_miles') return { miles: driver.onTripMilliMiles, minutes: 0, rides: 0 }
    if (input.metric === 'on_trip_minutes') return { miles: 0, minutes: driver.onTripSeconds, rides: 0 }
    if (input.metric === 'on_trip') return { miles: driver.onTripMilliMiles, minutes: driver.onTripSeconds, rides: 0 }
    return { miles: driver.engagedMilliMiles, minutes: driver.engagedSeconds, rides: 0 }
  }

  const weights = eligibleDrivers.map(weightFor)
  if (input.metric === 'rides') {
    const rideWeights = weights.map((weight) => weight.rides)
    const cents = allocateCents(input.amountCents, rideWeights)
    const allocated = cents.reduce((sum, value) => sum + value, 0)
    return {
      unallocatedCents: input.amountCents - allocated,
      shares: eligibleDrivers.map((driver, index) => ({
        driverId: driver.driverId,
        cents: cents[index] ?? 0,
        microcentsPerMile: 0,
        microcentsPerMinute: 0,
        perRideCents: driver.rides > 0 ? Number(roundDivHalfAway(BigInt(cents[index] ?? 0), BigInt(driver.rides))) : 0,
      })),
    }
  }

  const mileWeights = weights.map((weight) => weight.miles)
  const minuteWeights = weights.map((weight) => weight.minutes)
  const milePool = mileWeights.some((weight) => weight > 0) && minuteWeights.some((weight) => weight > 0)
    ? Number(roundDivHalfAway(BigInt(input.amountCents), 2n))
    : mileWeights.some((weight) => weight > 0)
      ? input.amountCents
      : 0
  const minutePool = input.amountCents - milePool
  const mileCents = allocateCents(milePool, mileWeights)
  const minuteCents = allocateCents(minutePool, minuteWeights)
  const allocated = mileCents.reduce((sum, cents) => sum + cents, 0) + minuteCents.reduce((sum, cents) => sum + cents, 0)
  const shares = eligibleDrivers.map((driver, index) => {
    const cents = (mileCents[index] ?? 0) + (minuteCents[index] ?? 0)
    const miles = input.metric === 'on_trip' || input.metric === 'on_trip_miles' ? driver.onTripMilliMiles : driver.engagedMilliMiles
    const seconds = input.metric === 'on_trip' || input.metric === 'on_trip_minutes' ? driver.onTripSeconds : driver.engagedSeconds
    return {
      driverId: driver.driverId,
      cents,
      microcentsPerMile: rateFromShare(mileCents[index] ?? 0, miles, false),
      microcentsPerMinute: rateFromShare(minuteCents[index] ?? 0, seconds, true),
      perRideCents: 0,
    }
  })
  return { shares, unallocatedCents: input.amountCents - allocated }
}

function hourlyToPerMinute(microcentsPerHour: number): number {
  return Number(roundDivHalfAway(BigInt(microcentsPerHour), 60n))
}

/**
 * Turn one driver's bills into quote lines.
 * A per-mile rate is the bill's own per-mile amount and is later multiplied
 * only by the miles in its scope. A flat bill is split by matching usage first.
 */
export function deriveRateCard(input: {
  driver: DriverUsage
  components: readonly BillComponent[]
  fleet: readonly DriverUsage[]
  insuranceModuleEnabled: boolean
  coverage: readonly CoverageDecision[] | null
}): DerivedCard {
  const lines: RateLine[] = []
  const warnings: string[] = []
  let minimumPremiumCents = 0
  let depositCents = 0
  let perClaimCents = 0
  let oneTimeCents = 0
  let unallocatedCents = 0

  for (const component of input.components) {
    if (!componentApplies(component, input.driver, input.coverage, input.insuranceModuleEnabled)) {
      continue
    }
    const basis = component.basis
    if (basis.kind === 'per_mile') {
      pushRate(lines, component, {
        kind: 'per_mile',
        scope: basis.scope,
        microcentsPerMile: basis.microcentsPerMile,
        microcentsPerMinute: 0,
        cents: 0,
        ppm: 0,
        matched: true,
        perDriverFixed: false,
        reason: `${component.label} is charged on each ${basis.scope.replaceAll('_', ' ')} mile`,
      })
    } else if (basis.kind === 'per_minute') {
      pushRate(lines, component, {
        kind: 'per_minute',
        scope: basis.scope,
        microcentsPerMile: 0,
        microcentsPerMinute: basis.microcentsPerMinute,
        cents: 0,
        ppm: 0,
        matched: true,
        perDriverFixed: false,
        reason: `${component.label} is charged on each ${basis.scope.replaceAll('_', ' ')} minute`,
      })
    } else if (basis.kind === 'per_hour') {
      const perMinute = hourlyToPerMinute(basis.microcentsPerHour)
      pushRate(lines, component, {
        kind: 'per_minute',
        scope: basis.scope,
        microcentsPerMile: 0,
        microcentsPerMinute: perMinute,
        cents: 0,
        ppm: 0,
        matched: true,
        perDriverFixed: false,
        reason: `${formatDollars(Number(roundDivHalfAway(BigInt(basis.microcentsPerHour), BigInt(MICROCENTS_PER_CENT))))} per hour ÷ 60`,
      })
    } else if (basis.kind === 'app_on') {
      const converted = convertAppOn(component)
      if (converted.perMile > 0) {
        pushRate(lines, component, {
          kind: 'per_mile',
          scope: 'engaged',
          microcentsPerMile: converted.perMile,
          microcentsPerMinute: 0,
          cents: 0,
          ppm: 0,
          matched: true,
          perDriverFixed: false,
          reason: converted.reason,
        })
      }
      if (converted.perMinute > 0) {
        lines.push({
          id: `${component.id}-minute`,
          label: component.label,
          costType: component.costType,
          coverageType: component.coverageType,
          kind: 'per_minute',
          scope: 'engaged',
          microcentsPerMile: 0,
          microcentsPerMinute: converted.perMinute,
          cents: 0,
          ppm: 0,
          matched: true,
          perDriverFixed: false,
          reason: converted.reason,
        })
      }
    } else if (basis.kind === 'per_trip') {
      pushRate(lines, component, {
        kind: 'per_ride',
        scope: null,
        microcentsPerMile: 0,
        microcentsPerMinute: 0,
        cents: basis.cents,
        ppm: 0,
        matched: true,
        perDriverFixed: false,
        reason: `${component.label} is once per trip`,
      })
    } else if (basis.kind === 'regulator_per_trip') {
      pushRate(lines, component, {
        kind: 'regulator_per_trip',
        scope: null,
        microcentsPerMile: 0,
        microcentsPerMinute: 0,
        cents: basis.cents,
        ppm: 0,
        matched: true,
        perDriverFixed: false,
        reason: `${component.label} is a per-trip pass-through`,
      })
    } else if (basis.kind === 'percentage') {
      const matched = basis.billStatesPercentage
      if (!matched) {
        warnings.push(
          `${component.label} is a percentage on a bill that does not state a percentage. The amount is unchanged.`,
        )
      }
      const kind =
        basis.base === 'total_charged'
          ? 'percentage_total'
          : basis.base === 'driver_trip_fares'
            ? 'percentage_driver_fares'
            : 'percentage_custom'
      pushRate(lines, component, {
        kind,
        scope: null,
        microcentsPerMile: 0,
        microcentsPerMinute: 0,
        cents: 0,
        ppm: basis.ppm,
        matched,
        perDriverFixed: false,
        reason:
          basis.base === 'total_charged'
            ? `${component.label} is ${basis.ppm / 10_000}% of the total charged`
            : `${component.label} is a percentage of its own named base`,
      })
    } else if (basis.kind === 'flat_period') {
      const amount = attributePerDriverFixed({
        amountCents: basis.cents,
        dormant: input.driver.dormant,
        policyAllowsRosterRemoval:
          basis.scope === 'rostered_driver' ? input.driver.policyAllowsRosterRemoval : false,
      })
      if (amount === 0) continue
      if (basis.scope === 'rostered_driver') {
        const share = splitSharedCost({
          amountCents: amount,
          metric: basis.metric,
          drivers: [input.driver],
          eligible: [true],
        })
        const mine = share.shares[0]
        if (!mine || share.unallocatedCents > 0) {
          unallocatedCents += amount
          continue
        }
        addShareLines(
          lines,
          component,
          mine,
          true,
          `${formatDollars(amount)} for this driver ÷ that driver's ${basis.metric.replaceAll('_', ' ')}`,
          basis.metric,
        )
      } else {
        const flags = input.fleet.map(
          (driver) => !(driver.dormant && driver.policyAllowsRosterRemoval),
        )
        const split = splitSharedCost({
          amountCents: amount,
          metric: basis.metric,
          drivers: input.fleet,
          eligible: flags,
        })
        unallocatedCents += split.unallocatedCents
        const mine = split.shares.find((share) => share.driverId === input.driver.driverId)
        if (mine) {
          addShareLines(
            lines,
            component,
            mine,
            false,
            `${formatDollars(amount)} split by ${basis.metric.replaceAll('_', ' ')}`,
            basis.metric,
          )
        }
      }
    } else if (basis.kind === 'one_time') {
      oneTimeCents += basis.cents
    } else if (basis.kind === 'minimum_premium') {
      minimumPremiumCents += basis.cents
    } else if (basis.kind === 'deposit') {
      depositCents += basis.cents
    } else if (basis.kind === 'per_claim') {
      perClaimCents += basis.cents
    }
  }

  return {
    lines,
    warnings,
    minimumPremiumCents,
    depositCents,
    perClaimCents,
    oneTimeCents,
    unallocatedCents,
  }
}

function shareScope(metric: 'engaged' | 'on_trip' | 'rides' | 'engaged_miles' | 'engaged_minutes'): UsageScope {
  return metric === 'on_trip' ? 'on_trip' : 'engaged'
}

function addShareLines(
  lines: RateLine[],
  component: BillComponent,
  share: FleetShare,
  perDriverFixed: boolean,
  reason: string,
  metric: 'engaged' | 'on_trip' | 'rides' | 'engaged_miles' | 'engaged_minutes',
): void {
  const scope = shareScope(metric)
  if (share.microcentsPerMile > 0) {
    lines.push({
      id: `${component.id}-mile`,
      label: component.label,
      costType: component.costType,
      coverageType: component.coverageType,
      perDriverFixed,
      kind: 'per_mile',
      scope,
      microcentsPerMile: share.microcentsPerMile,
      microcentsPerMinute: 0,
      cents: 0,
      ppm: 0,
      matched: true,
      reason,
    })
  }
  if (share.microcentsPerMinute > 0) {
    lines.push({
      id: `${component.id}-minute`,
      label: component.label,
      costType: component.costType,
      coverageType: component.coverageType,
      perDriverFixed,
      kind: 'per_minute',
      scope,
      microcentsPerMile: 0,
      microcentsPerMinute: share.microcentsPerMinute,
      cents: 0,
      ppm: 0,
      matched: true,
      reason,
    })
  }
  if (share.perRideCents > 0) {
    lines.push({
      id: `${component.id}-ride`,
      label: component.label,
      costType: component.costType,
      coverageType: component.coverageType,
      perDriverFixed,
      kind: 'per_ride',
      scope: null,
      microcentsPerMile: 0,
      microcentsPerMinute: 0,
      cents: share.perRideCents,
      ppm: 0,
      matched: true,
      reason,
    })
  }
}

export interface ManualFeeLine {
  id: string
  kind: RateLine['kind']
  cents: number
  microcentsPerMile: number
  microcentsPerMinute: number
  ppm: number
}

/** Manual entry replaces derived amounts. A unit that does not match still warns and still saves. */
export function applyManualFees(
  derived: readonly RateLine[],
  manual: readonly ManualFeeLine[] | null,
): { lines: RateLine[]; warnings: string[]; derived: RateLine[]; saved: true } {
  if (manual === null) return { lines: [...derived], warnings: [], derived: [...derived], saved: true as const }
  const warnings: string[] = []
  const lines = manual.map((entry) => {
    const source = derived.find((line) => line.id === entry.id)
    if (source && source.kind !== entry.kind) {
      warnings.push(`${entry.id} is entered as ${entry.kind} and the bill is ${source.kind}. The typed amount is unchanged.`)
    }
    return {
      id: entry.id,
      label: source?.label ?? entry.id,
      costType: source?.costType ?? 'other',
      coverageType: source?.coverageType ?? null,
      perDriverFixed: source?.perDriverFixed ?? false,
      kind: entry.kind,
      scope: source?.scope ?? null,
      microcentsPerMile: entry.microcentsPerMile,
      microcentsPerMinute: entry.microcentsPerMinute,
      cents: entry.cents,
      ppm: entry.ppm,
      matched: source ? source.kind === entry.kind : false,
      reason: 'Manual fee entry',
    }
  })
  return { lines, warnings, derived: [...derived], saved: true as const }
}

export function collectFixedCost(input: {
  balanceCents: number
  /** Null means the whole target can go on this ride. */
  capCents: number | null
  /** This trip's usage-rate charge before the cap. */
  usageChargeCents: number
  /** When set, onboarding is front-loaded over this many remaining rides. */
  frontLoadRidesRemaining: number | null
}): { collectedCents: number; remainingCents: number } {
  assertNonNegativeInt(input.balanceCents, 'balanceCents')
  if (input.capCents !== null) assertNonNegativeInt(input.capCents, 'capCents')
  assertNonNegativeInt(input.usageChargeCents, 'usageChargeCents')
  let target = Math.min(input.balanceCents, input.usageChargeCents)
  if (input.frontLoadRidesRemaining !== null) {
    if (input.frontLoadRidesRemaining < 1) {
      target = input.balanceCents
    } else {
      const slice = Number(
        (BigInt(input.balanceCents) + BigInt(input.frontLoadRidesRemaining) - 1n) /
          BigInt(input.frontLoadRidesRemaining),
      )
      target = Math.max(target, Math.min(input.balanceCents, slice))
    }
  }
  const collectedCents =
    input.capCents === null ? Math.min(input.balanceCents, target) : Math.min(input.balanceCents, input.capCents, target)
  return { collectedCents, remainingCents: input.balanceCents - collectedCents }
}

export interface TrueUpInput {
  previousRateMicrocents: number
  actualCostCents: number
  collectedCents: number
  /** Thousandths of the rate's unit (milli-miles or milli-minutes). */
  actualUnitsMilli: number
  nextExpectedUnitsMilli: number
  capRelativePpm: number
  spreadPeriods: number
  /** Cents still to collect from earlier capped periods. */
  deferredCents: number
}

export interface TrueUpResult {
  rateMicrocents: number
  appliedTrueUpCents: number
  deferredCents: number
  /** Positive when the category was under-collected. Stays on this driver. */
  varianceCents: number
  reason: string
}

/**
 * Next period's rate from this driver's own cost and collections.
 * The relative cap and the spread both limit one period. Nothing here
 * accepts another driver's balance.
 */
export function nextPeriodRate(input: TrueUpInput): TrueUpResult {
  assertNonNegativeInt(input.previousRateMicrocents, 'previousRateMicrocents')
  assertNonNegativeInt(input.actualCostCents, 'actualCostCents')
  assertNonNegativeInt(input.collectedCents, 'collectedCents')
  assertNonNegativeInt(input.actualUnitsMilli, 'actualUnitsMilli')
  assertNonNegativeInt(input.nextExpectedUnitsMilli, 'nextExpectedUnitsMilli')
  if (input.spreadPeriods < 1) throw new EngineError('BAD_CONFIG', 'spread must be at least 1')
  const varianceCents = input.actualCostCents - input.collectedCents + input.deferredCents
  const baseRate =
    input.actualUnitsMilli > 0
      ? Number(roundDivHalfAway(centsToMicro(input.actualCostCents) * 1000n, BigInt(input.actualUnitsMilli)))
      : input.previousRateMicrocents
  const slice = Number(roundDivHalfAway(BigInt(varianceCents), BigInt(input.spreadPeriods)))
  const addition =
    input.nextExpectedUnitsMilli > 0
      ? Number(roundDivHalfAway(centsToMicro(slice) * 1000n, BigInt(input.nextExpectedUnitsMilli)))
      : 0
  let uncapped = baseRate + addition
  if (uncapped < 0) uncapped = 0
  let capped = uncapped
  if (input.previousRateMicrocents > 0) {
    const maxRate = Number(
      roundDivHalfAway(
        BigInt(input.previousRateMicrocents) * BigInt(PPM_SCALE + input.capRelativePpm),
        BigInt(PPM_SCALE),
      ),
    )
    const minRate = Number(
      roundDivHalfAway(
        BigInt(input.previousRateMicrocents) * BigInt(Math.max(0, PPM_SCALE - input.capRelativePpm)),
        BigInt(PPM_SCALE),
      ),
    )
    if (capped > maxRate) capped = maxRate
    if (capped < minRate) capped = minRate
  }
  const appliedTrueUpCents =
    input.nextExpectedUnitsMilli > 0
      ? Number(
          roundDivHalfAway(
            BigInt(capped - baseRate) * BigInt(input.nextExpectedUnitsMilli),
            1000n * BigInt(MICROCENTS_PER_CENT),
          ),
        )
      : 0
  const deferredCents = varianceCents - appliedTrueUpCents
  return {
    rateMicrocents: capped,
    appliedTrueUpCents,
    deferredCents,
    varianceCents: input.actualCostCents - input.collectedCents,
    reason: 'Next rate is this driver\'s cost divided by this driver\'s usage, plus the capped true-up.',
  }
}

export interface UsageBlendInput {
  /** Newest period first, in thousandths of the rate's own unit. */
  historyNewestFirst: readonly number[]
  weights: readonly number[]
  startingGuessMilli: number
}

/** Recency-weighted average, blended toward the measured history as periods accrue. */
export function blendExpectedUsage(input: UsageBlendInput): { milli: number; estimate: boolean } {
  assertNonNegativeInt(input.startingGuessMilli, 'startingGuessMilli')
  if (input.historyNewestFirst.length === 0) {
    return { milli: input.startingGuessMilli, estimate: true }
  }
  const periods = Math.min(input.historyNewestFirst.length, input.weights.length)
  let weighted = 0n
  let weightSum = 0n
  for (let i = 0; i < periods; i += 1) {
    const sample = input.historyNewestFirst[i] ?? 0
    const weight = input.weights[i] ?? 0
    assertNonNegativeInt(sample, 'usage')
    weighted += BigInt(sample) * BigInt(weight)
    weightSum += BigInt(weight)
  }
  const measured = weightSum > 0n ? roundDivHalfAway(weighted, weightSum) : BigInt(input.startingGuessMilli)
  const n = input.historyNewestFirst.length
  const denom = 2n ** BigInt(n)
  const measuredWeight = denom - 1n
  const blended = roundDivHalfAway(
    measured * measuredWeight + BigInt(input.startingGuessMilli) * (denom - measuredWeight),
    denom,
  )
  return { milli: Number(blended), estimate: false }
}

export function estimateDriverUsage(input: {
  statedMilli: number | null
  networkAverageMilli: number | null
  operatorGuessMilli: number
  ownHistoryNewestFirst: readonly number[]
  weights: readonly number[]
}): { milli: number; source: 'stated' | 'network' | 'operator_guess' | 'blended'; estimate: boolean } {
  const seed =
    input.statedMilli ?? input.networkAverageMilli ?? input.operatorGuessMilli
  const source =
    input.statedMilli !== null ? 'stated' : input.networkAverageMilli !== null ? 'network' : 'operator_guess'
  if (input.ownHistoryNewestFirst.length === 0) {
    return { milli: seed, source, estimate: true }
  }
  const blended = blendExpectedUsage({
    historyNewestFirst: input.ownHistoryNewestFirst,
    weights: input.weights,
    startingGuessMilli: seed,
  })
  return { milli: blended.milli, source: 'blended', estimate: false }
}

export function rideCountNudge(input: {
  fixedCostCents: number
  ridesSoFar: number
  reductionCents: number
  periodName: string
  /** Null means a ride can carry the whole remaining fixed cost. */
  capCents: number | null
}): {
  ridesNeeded: number | null
  message: string
  perRideNowCents: number
  changesFare: false
} {
  assertNonNegativeInt(input.fixedCostCents, 'fixedCostCents')
  assertNonNegativeInt(input.ridesSoFar, 'ridesSoFar')
  assertNonNegativeInt(input.reductionCents, 'reductionCents')
  if (input.capCents !== null) assertNonNegativeInt(input.capCents, 'capCents')
  const limit = (amount: number): number => (input.capCents === null ? amount : Math.min(input.capCents, amount))
  const perRide = (rides: number): number => {
    if (rides <= 0) return limit(input.fixedCostCents)
    const spread = Number(roundDivHalfAway(BigInt(input.fixedCostCents), BigInt(rides)))
    return limit(spread)
  }
  const now = perRide(Math.max(input.ridesSoFar, 1))
  if (input.reductionCents === 0) {
    return {
      ridesNeeded: 0,
      message: `0 more rides this ${input.periodName} lowers your fare by about ${formatDollars(0)}.`,
      perRideNowCents: now,
      changesFare: false,
    }
  }
  if (input.reductionCents >= now) {
    return { ridesNeeded: null, message: '', perRideNowCents: now, changesFare: false }
  }
  const target = now - input.reductionCents
  const base = Math.max(input.ridesSoFar, 1)
  for (let extra = 1; extra <= 100_000; extra += 1) {
    if (perRide(base + extra) <= target) {
      return {
        ridesNeeded: extra,
        message: `${extra} more rides this ${input.periodName} lowers your fare by about ${formatDollars(input.reductionCents)}.`,
        perRideNowCents: now,
        changesFare: false,
      }
    }
  }
  return { ridesNeeded: null, message: '', perRideNowCents: now, changesFare: false }
}

export function windDownFigures(input: {
  balanceCents: number
  perRideRecoveryCents: number
  intendedRides: number | null
}): {
  ridesToClear: number | null
  intendedRides: number | null
  binding: false
  stoppingEarlyCreatesDebt: false
} {
  assertNonNegativeInt(input.balanceCents, 'balanceCents')
  assertNonNegativeInt(input.perRideRecoveryCents, 'perRideRecoveryCents')
  if (input.intendedRides !== null) assertNonNegativeInt(input.intendedRides, 'intendedRides')
  const ridesToClear =
    input.balanceCents === 0
      ? 0
      : input.perRideRecoveryCents > 0
        ? Number(
            (BigInt(input.balanceCents) + BigInt(input.perRideRecoveryCents) - 1n) /
              BigInt(input.perRideRecoveryCents),
          )
        : null
  return {
    ridesToClear,
    intendedRides: input.intendedRides,
    binding: false,
    stoppingEarlyCreatesDebt: false,
  }
}

/** Minimum-premium shortfall for the drivers that policy covers. Not a line on the current trip. */
export function minimumPremiumShortfall(input: {
  minimumCents: number
  collectedCents: number
}): number {
  return Math.max(0, input.minimumCents - input.collectedCents)
}

/** Deposit audit difference. It moves later rates. Money already collected stays put. */
export function depositTrueUp(input: { depositCents: number; auditCents: number }): number {
  return input.auditCents - input.depositCents
}

export function compareCategory(input: {
  costType: CostType
  actualCents: number
  collectedCents: number
  rateMicrocents: number
  mismatch: boolean
}): {
  costType: CostType
  actualCents: number
  collectedCents: number
  varianceCents: number
  rateMicrocents: number
  warning: string | null
} {
  return {
    costType: input.costType,
    actualCents: input.actualCents,
    collectedCents: input.collectedCents,
    varianceCents: input.actualCents - input.collectedCents,
    rateMicrocents: input.rateMicrocents,
    warning: input.mismatch ? 'Unit does not match the bill. The amount is unchanged.' : null,
  }
}

export interface PublicCostReport {
  /** The report is produced every period. It is not optional. */
  generated: true
  categories: {
    costType: CostType
    actualCents: number
    collectedCents: number
    varianceCents: number
    rateMicrocents: number
    warning: string | null
  }[]
  mismatches: { id: string; message: string }[]
  operatorMarginPpm: number
  operatorMarginCapPpm: number
}

/**
 * Public cost report. A mismatched fee is listed and still saved.
 * The operator margin is shown even when it is 0.
 */
export function publicCostReport(input: {
  categories: Parameters<typeof compareCategory>[0][]
  lines: readonly RateLine[]
  manualWarnings?: readonly string[]
  operatorMarginPpm: number
}): PublicCostReport {
  assertNonNegativeInt(input.operatorMarginPpm, 'operatorMarginPpm')
  if (input.operatorMarginPpm > OPERATOR_MARGIN_CAP_PPM) {
    throw new EngineError('MARGIN_CAP', 'operator margin cannot exceed 5% of the fare before the margin')
  }
  const categories = input.categories.map((category) => compareCategory(category))
  const mismatches: { id: string; message: string }[] = []
  for (const line of input.lines) {
    if (!line.matched) mismatches.push({ id: line.id, message: line.reason })
  }
  for (const warning of input.manualWarnings ?? []) {
    mismatches.push({ id: 'manual', message: warning })
  }
  for (const category of categories) {
    if (category.warning) mismatches.push({ id: category.costType, message: category.warning })
  }
  return {
    generated: true,
    categories,
    mismatches,
    operatorMarginPpm: input.operatorMarginPpm,
    operatorMarginCapPpm: OPERATOR_MARGIN_CAP_PPM,
  }
}

export function rateReason(input: {
  label: string
  costCents: number
  usage: number
  unit: string
  rateMicrocents: number
}): string {
  const rateCents = Number(roundDivHalfAway(BigInt(input.rateMicrocents), BigInt(MICROCENTS_PER_CENT)))
  return `${formatDollars(input.costCents)} ${input.label} ÷ ${input.usage} ${input.unit} = ${formatDollars(rateCents)} per ${input.unit}`
}
