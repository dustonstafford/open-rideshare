import { describe, expect, it } from 'vitest'
import {
  allocateCents,
  applyManualFees,
  collectFixedCost,
  deriveRateCard,
  nextPeriodRate,
  publicCostReport,
  resolveCoverage,
  rideCountNudge,
  splitSharedCost,
  windDownFigures,
} from '../src/cost.js'
import { priceFare } from '../src/fare.js'
import { centsRate, driverUsage, rateLine, rates, trip } from './fixtures.js'

const usage = driverUsage({
  driverId: 'a',
  engagedMilliMiles: 10_000,
  engagedSeconds: 1200,
  onTripMilliMiles: 10_000,
  onTripSeconds: 1200,
  rides: 1,
})

describe('bills', () => {
  it('keeps a percentage that the bill states and flags one it does not', () => {
    const card = deriveRateCard({
      driver: usage,
      fleet: [usage],
      insuranceModuleEnabled: false,
      coverage: null,
      components: [
        {
          id: 'card',
          label: 'Card',
          costType: 'card_processing',
          coverageType: null,
          period: null,
          basis: { kind: 'percentage', ppm: 29_000, base: 'total_charged', billStatesPercentage: true },
        },
        {
          id: 'bad',
          label: 'Insurance percent',
          costType: 'insurance',
          coverageType: null,
          period: null,
          basis: { kind: 'percentage', ppm: 10_000, base: 'driver_trip_fares', billStatesPercentage: false },
        },
      ],
    })
    expect(card.lines.find((line) => line.id === 'card')?.matched).toBe(true)
    expect(card.lines.find((line) => line.id === 'bad')?.matched).toBe(false)
    expect(card.lines.find((line) => line.id === 'bad')?.ppm).toBe(10_000)
    expect(card.warnings.length).toBeGreaterThan(0)
    const manual = applyManualFees(card.lines, [
      { id: 'bad', kind: 'per_ride', cents: 75, microcentsPerMile: 0, microcentsPerMinute: 0, ppm: 0 },
    ])
    expect(manual.saved).toBe(true)
    expect(manual.lines[0]?.cents).toBe(75)
    expect(manual.lines[0]?.matched).toBe(false)
    expect(manual.warnings.length).toBeGreaterThan(0)
    const report = publicCostReport({
      categories: [
        {
          costType: 'insurance',
          actualCents: 100,
          collectedCents: 75,
          rateMicrocents: centsRate(10),
          mismatch: true,
        },
      ],
      lines: manual.lines,
      manualWarnings: manual.warnings,
      operatorMarginPpm: 0,
    })
    expect(report.generated).toBe(true)
    expect(report.operatorMarginPpm).toBe(0)
    expect(report.operatorMarginCapPpm).toBe(50_000)
    expect(report.mismatches.length).toBeGreaterThan(0)
    expect(report.categories[0]?.varianceCents).toBe(25)
    expect(() =>
      publicCostReport({ categories: [], lines: [], operatorMarginPpm: 60_000 }),
    ).toThrow(/5%/)
  })

  it('divides an hourly bill by 60', () => {
    const card = deriveRateCard({
      driver: usage,
      fleet: [usage],
      insuranceModuleEnabled: false,
      coverage: null,
      components: [
        {
          id: 'hour',
          label: 'Engaged hour',
          costType: 'support',
          coverageType: null,
          period: null,
          basis: { kind: 'per_hour', microcentsPerHour: centsRate(6000), scope: 'engaged' },
        },
      ],
    })
    const priced = priceFare({
      driver: rates(0, 0),
      trip: trip({ occupiedSeconds: 600, occupiedMilliMiles: 0 }),
      returnChargesPerMinute: false,
      operatorLines: card.lines,
      demandPremiumPpm: 0,
      card: null,
    })
    expect(priced.lines.find((line) => line.id === 'hour')?.cents).toBe(1000)
  })

  it('keeps an on-trip shared bill on the on-trip scope', () => {
    const card = deriveRateCard({
      driver: usage,
      fleet: [usage],
      insuranceModuleEnabled: false,
      coverage: null,
      components: [
        {
          id: 'trip-share',
          label: 'On-trip share',
          costType: 'insurance',
          coverageType: null,
          period: null,
          basis: { kind: 'flat_period', cents: 1200, scope: 'policy', metric: 'on_trip' },
        },
      ],
    })
    expect(card.lines.find((line) => line.id === 'trip-share-mile')?.scope).toBe('on_trip')
    expect(card.lines.find((line) => line.id === 'trip-share-minute')?.scope).toBe('on_trip')
  })

  it('drops an operator coverage line when the driver policy is primary', () => {
    const component = {
      id: 'ride',
      label: 'Ride period',
      costType: 'insurance' as const,
      coverageType: 'liability',
      period: 'ride',
      basis: { kind: 'per_mile' as const, microcentsPerMile: centsRate(20), scope: 'on_trip' as const },
    }
    const dropped = deriveRateCard({
      driver: usage,
      fleet: [usage],
      insuranceModuleEnabled: true,
      coverage: [{ period: 'ride', type: 'liability', status: 'driver_primary', policyId: 'd', reason: '' }],
      components: [component],
    })
    const kept = deriveRateCard({
      driver: usage,
      fleet: [usage],
      insuranceModuleEnabled: true,
      coverage: [{ period: 'ride', type: 'liability', status: 'operator_primary', policyId: 'o', reason: '' }],
      components: [component],
    })
    expect(dropped.lines).toHaveLength(0)
    expect(kept.lines).toHaveLength(1)
  })
})

describe('coverage', () => {
  const requirement = {
    period: 'ride',
    required: [{ type: 'liability', minimumLimitCents: 80 }],
    actions: ['accept' as const],
  }

  it('treats unknown verification as uncovered and does not stack limits', () => {
    const unknown = resolveCoverage({
      moduleEnabled: true,
      requirements: [requirement],
      driverPolicies: [
        {
          id: 'd',
          verification: 'unknown',
          periods: { ride: [{ type: 'liability', limitCents: 100 }] },
        },
      ],
      operatorPolicy: null,
    })
    expect(unknown.blocked).toBe(true)
    const stacked = resolveCoverage({
      moduleEnabled: true,
      requirements: [requirement],
      driverPolicies: [
        {
          id: 'd',
          verification: 'verified',
          periods: { ride: [{ type: 'liability', limitCents: 50 }] },
        },
      ],
      operatorPolicy: {
        id: 'o',
        primaryTypes: [],
        periods: { ride: [{ type: 'liability', limitCents: 50 }] },
      },
    })
    expect(stacked.blocked).toBe(true)
    expect(stacked.decisions[0]?.status).toBe('blocked')
    const off = resolveCoverage({
      moduleEnabled: false,
      requirements: [requirement],
      driverPolicies: [],
      operatorPolicy: null,
    })
    expect(off.blocked).toBe(false)
  })
})

describe('shared costs and true-up', () => {
  it('splits a shared bill by usage and keeps each true-up on its own driver', () => {
    expect(allocateCents(10, [1, 1, 1])).toEqual([4, 3, 3])
    const split = splitSharedCost({
      amountCents: 100,
      metric: 'rides',
      eligible: [true, true],
      drivers: [
        driverUsage({ driverId: 'a', rides: 1 }),
        driverUsage({ driverId: 'b', rides: 3 }),
      ],
    })
    expect(split.shares.map((share) => share.cents)).toEqual([25, 75])
    expect(split.unallocatedCents).toBe(0)
    const unused = splitSharedCost({
      amountCents: 10_000,
      metric: 'engaged',
      eligible: [true],
      drivers: [driverUsage({ driverId: 'a' })],
    })
    expect(unused.shares[0]?.cents).toBe(0)
    expect(unused.unallocatedCents).toBe(10_000)
    const unusedRides = splitSharedCost({
      amountCents: 10_000,
      metric: 'rides',
      eligible: [true],
      drivers: [driverUsage({ driverId: 'a', rides: 0 })],
    })
    expect(unusedRides.shares[0]?.cents).toBe(0)
    expect(unusedRides.unallocatedCents).toBe(10_000)
    const a = nextPeriodRate({
      previousRateMicrocents: centsRate(10),
      actualCostCents: 200,
      collectedCents: 100,
      actualUnitsMilli: 10_000,
      nextExpectedUnitsMilli: 10_000,
      capRelativePpm: 250_000,
      spreadPeriods: 3,
      deferredCents: 0,
    })
    const b = nextPeriodRate({
      previousRateMicrocents: centsRate(10),
      actualCostCents: 100,
      collectedCents: 100,
      actualUnitsMilli: 10_000,
      nextExpectedUnitsMilli: 10_000,
      capRelativePpm: 250_000,
      spreadPeriods: 3,
      deferredCents: 0,
    })
    expect(a.varianceCents).toBe(100)
    expect(b.varianceCents).toBe(0)
    expect(a.rateMicrocents).not.toBe(b.rateMicrocents)
    expect(a.deferredCents).toBeGreaterThanOrEqual(0)
  })

  it('caps one ride and does not create wind-down debt', () => {
    expect(collectFixedCost({ balanceCents: 2000, capCents: 500, usageChargeCents: 800, frontLoadRidesRemaining: null })).toEqual({
      collectedCents: 500,
      remainingCents: 1500,
    })
    const front = collectFixedCost({
      balanceCents: 2000,
      capCents: 500,
      usageChargeCents: 100,
      frontLoadRidesRemaining: 5,
    })
    expect(front.collectedCents).toBe(400)
    const uncapped = collectFixedCost({
      balanceCents: 10_000,
      capCents: null,
      usageChargeCents: 100,
      frontLoadRidesRemaining: 5,
    })
    expect(uncapped.collectedCents).toBe(2000)
    expect(uncapped.remainingCents).toBe(8000)
    const openNudge = rideCountNudge({
      fixedCostCents: 1000,
      ridesSoFar: 1,
      reductionCents: 100,
      periodName: 'month',
      capCents: null,
    })
    expect(openNudge.perRideNowCents).toBe(1000)
    const nudge = rideCountNudge({
      fixedCostCents: 1000,
      ridesSoFar: 1,
      reductionCents: 100,
      periodName: 'month',
      capCents: 500,
    })
    expect(nudge.changesFare).toBe(false)
    expect(nudge.message).toContain('more rides this month')
    expect(windDownFigures({ balanceCents: 500, perRideRecoveryCents: 100, intendedRides: 2 })).toMatchObject({
      ridesToClear: 5,
      binding: false,
      stoppingEarlyCreatesDebt: false,
    })
  })
})
