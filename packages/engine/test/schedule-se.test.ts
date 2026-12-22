import { describe, expect, it } from 'vitest'
import { resolveConfig } from '../src/config.js'
import { EngineError } from '../src/errors.js'
import {
  ADDITIONAL_MEDICARE_THRESHOLD_MARRIED_SEPARATE_CENTS_2026,
  AREA_RATE_MAX_AGE_DAYS,
  AREA_RATE_RADIUS_MILES,
  SCHEDULE_SE_2026,
  annualProfitForTakeHome,
  countsTowardNearbyRates,
  hourlyPreTaxFromScheduleSe,
  scheduleSeTax,
} from '../src/rates.js'

describe('Schedule SE', () => {
  it('taxes $10,000 of profit with no wages and no income tax', () => {
    const tax = scheduleSeTax({ annualNetProfitCents: 1_000_000 })
    expect(tax.netEarningsCents).toBe(923_500)
    expect(tax.socialSecurityTaxCents).toBe(114_514)
    expect(tax.medicareTaxCents).toBe(26_782)
    expect(tax.selfEmploymentTaxCents).toBe(141_296)
    expect(tax.additionalMedicareTaxCents).toBe(0)
    expect(tax.takeHomeCents).toBe(858_704)
  })

  it('deducts half of the self-employment tax before a 10% income tax', () => {
    const tax = scheduleSeTax({ annualNetProfitCents: 1_000_000, incomeTaxPpm: 100_000 })
    expect(tax.deductibleHalfCents).toBe(70_648)
    expect(tax.incomeTaxCents).toBe(92_935)
    expect(tax.takeHomeCents).toBe(765_769)
  })

  it('starts self-employment tax at $400 of net earnings', () => {
    const below = scheduleSeTax({ annualNetProfitCents: 43_312 })
    expect(below.netEarningsCents).toBe(39_999)
    expect(below.selfEmploymentTaxCents).toBe(0)
    expect(below.takeHomeCents).toBe(43_312)
    const at = scheduleSeTax({ annualNetProfitCents: 43_313 })
    expect(at.netEarningsCents).toBe(40_000)
    expect(at.selfEmploymentTaxCents).toBe(6_120)
  })

  it('does not apply the $400 rule to one hour', () => {
    const hour = scheduleSeTax({ annualNetProfitCents: 1_000, applyMinimumNetEarnings: false })
    expect(hour.netEarningsCents).toBeLessThan(40_000)
    expect(hour.selfEmploymentTaxCents).toBeGreaterThan(0)
  })

  it('stops Social Security at the 2026 wage base and leaves Additional Medicare off at $200,000', () => {
    const tax = scheduleSeTax({ annualNetProfitCents: 20_000_000 })
    expect(tax.netEarningsCents).toBe(18_470_000)
    expect(tax.socialSecurityTaxCents).toBe(2_287_800)
    expect(tax.socialSecurityCapped).toBe(true)
    expect(tax.additionalMedicareTaxCents).toBe(0)
  })

  it('adds 0.9% Additional Medicare above $200,000 of net earnings', () => {
    const tax = scheduleSeTax({ annualNetProfitCents: 22_000_000 })
    expect(tax.netEarningsCents).toBe(20_317_000)
    expect(tax.additionalMedicareTaxCents).toBe(2_853)
    expect(tax.socialSecurityTaxCents).toBe(2_287_800)
  })

  it('charges no Social Security when W-2 wages already fill the wage base', () => {
    const tax = scheduleSeTax({
      annualNetProfitCents: 1_000_000,
      socialSecurityWagesCents: SCHEDULE_SE_2026.socialSecurityWageBaseCents,
    })
    expect(tax.socialSecurityTaxCents).toBe(0)
    expect(tax.medicareTaxCents).toBe(26_782)
  })

  it('starts Additional Medicare at the married-filing-separately threshold, before the wage base', () => {
    const tax = scheduleSeTax({
      annualNetProfitCents: 14_000_000,
      additionalMedicareThresholdCents: ADDITIONAL_MEDICARE_THRESHOLD_MARRIED_SEPARATE_CENTS_2026,
    })
    expect(tax.netEarningsCents).toBe(12_929_000)
    expect(tax.socialSecurityCapped).toBe(false)
    expect(tax.additionalMedicareTaxCents).toBe(3_861)
  })

  it('keeps Additional Medicare on the remaining threshold after W-2 Medicare wages', () => {
    const tax = scheduleSeTax({
      annualNetProfitCents: 1_000_000,
      medicareWagesCents: 25_000_000,
    })
    expect(tax.netEarningsCents).toBe(923_500)
    expect(tax.additionalMedicareTaxCents).toBe(8_312)
  })

  it('finds the smallest profit that pays a take-home target', () => {
    const target = 858_704
    const profit = annualProfitForTakeHome(target, { applyMinimumNetEarnings: false })
    expect(profit).toBe(999_999)
    const paid = scheduleSeTax({ annualNetProfitCents: profit, applyMinimumNetEarnings: false })
    expect(paid.takeHomeCents).toBeGreaterThanOrEqual(target)
    const previous = scheduleSeTax({ annualNetProfitCents: profit - 1, applyMinimumNetEarnings: false })
    expect(previous.takeHomeCents).toBeLessThan(target)
  })

  it('does not skip the $400 cliff when searching for a take-home target', () => {
    const profit = annualProfitForTakeHome(38_000, { incomeTaxPpm: 100_000 })
    expect(profit).toBe(42_222)
    const paid = scheduleSeTax({ annualNetProfitCents: profit, incomeTaxPpm: 100_000 })
    expect(paid.takeHomeCents).toBe(38_000)
    const previous = scheduleSeTax({ annualNetProfitCents: profit - 1, incomeTaxPpm: 100_000 })
    expect(previous.takeHomeCents).toBeLessThan(38_000)
  })

  it('rejects an income tax that leaves no take-home', () => {
    expect(() => annualProfitForTakeHome(1000, { incomeTaxPpm: 1_000_000 })).toThrow(EngineError)
    expect(() => annualProfitForTakeHome(1000, { incomeTaxPpm: 950_000, applyMinimumNetEarnings: false })).toThrow(
      /no take-home/,
    )
  })

  it('applies the wage base when the expected year crosses it', () => {
    const year = hourlyPreTaxFromScheduleSe({
      takeHomeCentsPerHour: 10_000,
      expectedAnnualOnlineHours: 2500,
    })
    expect(year.assumedUnderThresholds).toBe(false)
    expect(year.socialSecurityCapped).toBe(true)
    expect(year.additionalMedicareApplied).toBe(true)
    const under = hourlyPreTaxFromScheduleSe({ takeHomeCentsPerHour: 10_000 })
    expect(under.assumedUnderThresholds).toBe(true)
    expect(under.socialSecurityCapped).toBe(false)
  })

  it('allows a payout hold of 0 days and rejects a review count outside 1 to 20', () => {
    expect(resolveConfig({ payoutHoldDays: 0 }).payoutHoldDays).toBe(0)
    expect(() => resolveConfig({ minimumReviewsForRating: 0 })).toThrow(/1 to 20/)
    expect(() => resolveConfig({ minimumReviewsForRating: 21 })).toThrow(/1 to 20/)
    expect(resolveConfig().minimumReviewsForRating).toBe(5)
  })
})

describe('nearby rates', () => {
  it('counts a driver within 25 miles whose rate was published in the last 90 days', () => {
    expect(AREA_RATE_RADIUS_MILES).toBe(25)
    expect(AREA_RATE_MAX_AGE_DAYS).toBe(90)
    expect(countsTowardNearbyRates({ distanceMiles: 25, publishedAgeDays: 90 })).toBe(true)
    expect(countsTowardNearbyRates({ distanceMiles: 25.1, publishedAgeDays: 1 })).toBe(false)
    expect(countsTowardNearbyRates({ distanceMiles: 0, publishedAgeDays: 91 })).toBe(false)
    expect(countsTowardNearbyRates({ distanceMiles: 24.5, publishedAgeDays: 0 })).toBe(true)
  })

  it('rejects a bad distance', () => {
    expect(() => countsTowardNearbyRates({ distanceMiles: -1, publishedAgeDays: 0 })).toThrow(EngineError)
  })
})
