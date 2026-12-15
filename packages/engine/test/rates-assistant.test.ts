import { describe, expect, it } from 'vitest'
import { EngineError } from '../src/errors.js'
import { minuteChargeMicro } from '../src/money.js'
import {
  AREA_RATE_MINIMUM_SAMPLE,
  DEFAULT_FREE_PICKUP_WAIT_MINUTES,
  DEFAULT_LOADING_MINUTES,
  DEFAULT_SELF_EMPLOYMENT_TAX_PPM,
  DEFAULT_TURNAROUND_MINUTES,
  IRS_BUSINESS_MILEAGE_CENTS_PER_MILE,
  compareWithAreaRates,
  fuelMicrocentsPerMile,
  perRideCentsFromMonthly,
  suggestDriverRates,
  type RateAssistantInput,
} from '../src/rates.js'
import { centsRate } from './fixtures.js'

const bounds = {
  wageModuleEnabled: false,
  floorPerMileMicrocents: 0,
  floorPerMinuteMicrocents: 0,
  ceilingPerMileMicrocents: null,
  ceilingPerMinuteMicrocents: null,
}

function base(partial: Partial<RateAssistantInput> = {}): RateAssistantInput {
  return {
    ...bounds,
    fuelMicrocentsPerMile: 0,
    maintenanceMicrocentsPerMile: 0,
    carPaymentCentsPerMonth: 0,
    personalInsuranceCentsPerMonth: 0,
    otherFixedCentsPerMonth: 0,
    expectedEngagedMilliMiles: null,
    expectedEngagedSeconds: null,
    desiredProfitCentsPerHour: 0,
    selfEmploymentTaxPpm: 0,
    freePickupWaitMinutes: 0,
    loadingMinutes: 0,
    turnaroundMinutes: 0,
    ...partial,
  }
}

describe('fuel helper', () => {
  it('turns a gallon price and MPG into a per-mile cost', () => {
    expect(
      fuelMicrocentsPerMile({ kind: 'gas', centsPerGallon: 400, milliMilesPerGallon: 20_000 }),
    ).toBe(centsRate(20))
  })

  it('turns a kilowatt-hour price and miles per kilowatt-hour into a per-mile cost', () => {
    expect(
      fuelMicrocentsPerMile({ kind: 'electric', microcentsPerKwh: 16_000_000, milliMilesPerKwh: 4_000 }),
    ).toBe(centsRate(4))
  })

  it('passes a typed per-mile cost through', () => {
    expect(fuelMicrocentsPerMile({ kind: 'direct', microcentsPerMile: 12_500_000 })).toBe(12_500_000)
  })

  it('rejects zero efficiency', () => {
    expect(() =>
      fuelMicrocentsPerMile({ kind: 'gas', centsPerGallon: 400, milliMilesPerGallon: 0 }),
    ).toThrow(EngineError)
  })
})

describe('unbilled miles and waiting', () => {
  it('leaves the rate unchanged at the default 0% share', () => {
    const plain = suggestDriverRates(
      base({
        fuelMicrocentsPerMile: centsRate(10),
        maintenanceMicrocentsPerMile: centsRate(5),
        carPaymentCentsPerMonth: 30_000,
        expectedEngagedMilliMiles: 1_000_000,
        expectedEngagedSeconds: 36_000,
        desiredProfitCentsPerHour: 3000,
      }),
    )
    expect(plain.perMileMicrocents).toBe(centsRate(30))
    expect(plain.perMinuteMicrocents).toBe(centsRate(75))
    expect(plain.includesBilledEmptyMiles).toBe(false)
    const reposition = plain.breakdown.find((line) => line.code === 'unbilled-repositioning')
    const waiting = plain.breakdown.find((line) => line.code === 'unpaid-waiting')
    expect(reposition?.perMileMicrocents).toBe(0)
    expect(waiting?.perMinuteMicrocents).toBe(0)
    expect(reposition?.detail).toContain('Default 0%')
    expect(reposition?.detail).toContain('pickup')
    expect(waiting?.detail).toContain('no request')
  })

  it('grosses fuel, maintenance, and depreciation, and does not gross a monthly bill', () => {
    const shared = {
      carPaymentCentsPerMonth: 30_000,
      expectedEngagedMilliMiles: 1_000_000,
      expectedEngagedSeconds: 36_000,
      selfEmploymentTaxPpm: 0,
    }
    const off = suggestDriverRates(base({ ...shared, fuelMicrocentsPerMile: 10_000_000 }))
    const on = suggestDriverRates(
      base({ ...shared, fuelMicrocentsPerMile: 10_000_000, unbilledRepositioningSharePpm: 200_000 }),
    )
    expect(on.breakdown.find((line) => line.code === 'fuel')?.perMileMicrocents).toBe(10_000_000)
    expect(on.breakdown.find((line) => line.code === 'unbilled-repositioning')?.perMileMicrocents).toBe(2_500_000)
    expect(on.breakdown.find((line) => line.code === 'car-payment')?.perMileMicrocents).toBe(
      off.breakdown.find((line) => line.code === 'car-payment')?.perMileMicrocents,
    )
    expect(on.perMileMicrocents - off.perMileMicrocents).toBe(2_500_000)
  })

  it('grosses the hourly profit for unpaid waiting and does not gross the monthly time share', () => {
    const shared = {
      carPaymentCentsPerMonth: 30_000,
      expectedEngagedMilliMiles: 1_000_000,
      expectedEngagedSeconds: 36_000,
      desiredProfitCentsPerHour: 3000,
      selfEmploymentTaxPpm: 0,
    }
    const off = suggestDriverRates(base(shared))
    const on = suggestDriverRates(base({ ...shared, unbilledWaitingSharePpm: 250_000 }))
    expect(on.breakdown.find((line) => line.code === 'profit')?.perMinuteMicrocents).toBe(centsRate(50))
    expect(on.breakdown.find((line) => line.code === 'unpaid-waiting')?.perMinuteMicrocents).toBe(16_666_667)
    expect(on.breakdown.find((line) => line.code === 'car-payment')?.perMinuteMicrocents).toBe(
      off.breakdown.find((line) => line.code === 'car-payment')?.perMinuteMicrocents,
    )
  })
})

describe('depreciation', () => {
  it('divides the drop in value by the miles in that span', () => {
    const suggestion = suggestDriverRates(
      base({
        depreciation: { valueNowCents: 1_800_000, valueLaterCents: 600_000, milliMiles: 120_000_000 },
      }),
    )
    expect(suggestion.breakdown.find((line) => line.code === 'depreciation')?.perMileMicrocents).toBe(centsRate(10))
    expect(suggestion.loanOverlap).toBe(false)
  })

  it('warns when a car payment and depreciation are both set, and still counts both', () => {
    const suggestion = suggestDriverRates(
      base({
        carPaymentCentsPerMonth: 18_000,
        expectedEngagedMilliMiles: 1_000_000,
        depreciation: { valueNowCents: 2_000_000, valueLaterCents: 0, milliMiles: 200_000_000 },
      }),
    )
    expect(suggestion.loanOverlap).toBe(true)
    expect(suggestion.breakdown.find((line) => line.code === 'depreciation')?.detail).toContain('twice')
    expect(suggestion.perMileMicrocents).toBe(centsRate(10) + centsRate(18))
  })

  it('rejects a later value above the value now', () => {
    expect(() =>
      suggestDriverRates(
        base({ depreciation: { valueNowCents: 100, valueLaterCents: 200, milliMiles: 1000 } }),
      ),
    ).toThrow(/cannot exceed/)
  })
})

describe('taxes', () => {
  it('grosses an hourly goal with Schedule SE and does not subtract the mileage rate', () => {
    const suggestion = suggestDriverRates(
      base({
        desiredProfitCentsPerHour: 847,
        selfEmploymentTaxPpm: undefined,
        incomeTaxPpm: 0,
      }),
    )
    expect(DEFAULT_SELF_EMPLOYMENT_TAX_PPM).toBe(153_000)
    expect(suggestion.preTaxProfitCentsPerHour).toBe(986)
    expect(suggestion.perMinuteMicrocents).toBe(16_433_333)
    expect(suggestion.taxNote).toContain('not tax advice')
    expect(suggestion.taxNote).toContain('92.35%')
    expect(suggestion.taxNote).toContain('assumes the year stays under')
    expect(suggestion.mileageNote).toContain(`${IRS_BUSINESS_MILEAGE_CENTS_PER_MILE} cents`)
    expect(suggestion.mileageNote).toContain('not subtracted')
    expect(suggestion.perMileMicrocents).toBe(0)
  })

  it('adds the income-tax percentage the driver enters on top of Schedule SE', () => {
    const suggestion = suggestDriverRates(
      base({ desiredProfitCentsPerHour: 1800, selfEmploymentTaxPpm: undefined, incomeTaxPpm: 100_000 }),
    )
    expect(suggestion.preTaxProfitCentsPerHour).toBeGreaterThan(1800)
    expect(suggestion.taxNote).toContain('10%')
    expect(suggestion.breakdown.find((line) => line.code === 'profit')?.detail).toContain('Schedule SE')
  })

  it('skips self-employment tax when the rate is 0', () => {
    const suggestion = suggestDriverRates(base({ desiredProfitCentsPerHour: 847, selfEmploymentTaxPpm: 0 }))
    expect(suggestion.preTaxProfitCentsPerHour).toBe(847)
    expect(suggestion.taxNote).toContain('Self-employment tax is not applied')
  })

  it('rejects an income-tax rate that leaves no take-home', () => {
    expect(() =>
      suggestDriverRates(base({ desiredProfitCentsPerHour: 1000, selfEmploymentTaxPpm: undefined, incomeTaxPpm: 1_000_000 })),
    ).toThrow(/under 100%/)
    expect(() =>
      suggestDriverRates(base({ desiredProfitCentsPerHour: 1000, selfEmploymentTaxPpm: undefined, incomeTaxPpm: 950_000 })),
    ).toThrow(/no take-home/)
  })
})

describe('monthly cost lines', () => {
  it('gives each monthly cost its own per-mile and per-minute amount', () => {
    const suggestion = suggestDriverRates(
      base({
        personalInsuranceCentsPerMonth: 10_000,
        phoneDataCentsPerMonth: 4_000,
        registrationFeesCentsPerMonth: 2_000,
        cleaningCentsPerMonth: 0,
        wavOrPetSetupCentsPerMonth: 0,
        otherMonthlyCosts: [{ name: 'Parking permit', centsPerMonth: 2_000 }],
        expectedEngagedMilliMiles: 800_000,
        expectedEngagedSeconds: 80 * 3600,
        selfEmploymentTaxPpm: 0,
      }),
    )
    const insurance = suggestion.breakdown.find((line) => line.code === 'insurance')
    const phone = suggestion.breakdown.find((line) => line.code === 'phone')
    const registration = suggestion.breakdown.find((line) => line.code === 'registration')
    const parking = suggestion.breakdown.find((line) => line.label === 'Parking permit')
    expect(insurance?.perMileMicrocents).toBeGreaterThan(0)
    expect(phone?.perMinuteMicrocents).toBeGreaterThan(0)
    expect(registration?.perMileMicrocents).toBeGreaterThan(0)
    expect(parking?.perMileMicrocents).toBeGreaterThan(0)
    expect(suggestion.breakdown.find((line) => line.code === 'washes')).toBeUndefined()
    const mileSum = suggestion.breakdown.reduce((sum, line) => sum + line.perMileMicrocents, 0)
    const minuteSum = suggestion.breakdown.reduce((sum, line) => sum + line.perMinuteMicrocents, 0)
    expect(mileSum).toBe(suggestion.unclampedPerMileMicrocents)
    expect(minuteSum).toBe(suggestion.unclampedPerMinuteMicrocents)
  })

  it('rejects an unnamed other cost', () => {
    expect(() =>
      suggestDriverRates(base({ otherMonthlyCosts: [{ name: '   ', centsPerMonth: 100 }] })),
    ).toThrow(/name/)
  })
})

describe('minimum fare', () => {
  it('prices only unpaid per-ride minutes and per-ride cash, then rounds up to the next $0.25', () => {
    const suggestion = suggestDriverRates(
      base({
        fuelMicrocentsPerMile: centsRate(20),
        maintenanceMicrocentsPerMile: centsRate(5),
        depreciation: { valueNowCents: 1_800_000, valueLaterCents: 600_000, milliMiles: 120_000_000 },
        personalInsuranceCentsPerMonth: 10_000,
        phoneDataCentsPerMonth: 4_000,
        registrationFeesCentsPerMonth: 2_000,
        expectedEngagedMilliMiles: 800_000,
        expectedEngagedSeconds: 80 * 3600,
        desiredProfitCentsPerHour: 1800,
        selfEmploymentTaxPpm: 0,
        incomeTaxPpm: 0,
        freePickupWaitMinutes: 5,
        loadingMinutes: 2,
        turnaroundMinutes: 2,
        cleaningCentsPerRide: 40,
        otherPerRideCosts: [{ name: 'Paper towels', centsPerRide: 15 }],
      }),
    )
    expect(suggestion.perMileMicrocents).toBe(45_000_000)
    expect(suggestion.allInPerMinuteMicrocents).toBe(31_666_667)
    expect(suggestion.minimumFare.minutesInMinimum).toBe(9)
    expect(suggestion.minimumFare.timeMicrocents).toBe(285_000_003)
    expect(suggestion.minimumFare.cashCents).toBe(55)
    expect(suggestion.minimumFare.cents).toBe(350)
    expect(suggestion.minimumFare.appliedByDefault).toBe(false)
    expect(suggestion.minimumFare.isBaseFee).toBe(false)
    expect(suggestion.minimumFare.spreadIntoRates).toBe(false)
    expect(suggestion.breakdown.find((line) => line.code === 'per-ride-spread')).toBeUndefined()
    expect(suggestion.minimumFare.lines.map((line) => line.label)).toEqual([
      'Free pickup grace',
      'Loading and unloading',
      'Turnaround after drop-off',
      'Cleaning and supplies',
      'Paper towels',
      'Rounded up to the next $0.25',
    ])
  })

  it('keeps an amount that is already on a $0.25 step', () => {
    const suggestion = suggestDriverRates(
      base({
        desiredProfitCentsPerHour: 3600,
        selfEmploymentTaxPpm: 0,
        freePickupWaitMinutes: 5,
        loadingMinutes: 0,
        turnaroundMinutes: 0,
      }),
    )
    expect(suggestion.allInPerMinuteMicrocents).toBe(60_000_000)
    expect(suggestion.minimumFare.cents).toBe(300)
    expect(suggestion.minimumFare.roundUpMicrocents).toBe(0)
  })

  it('rounds a leftover cent up to the next quarter', () => {
    const suggestion = suggestDriverRates(
      base({
        desiredProfitCentsPerHour: 1800,
        selfEmploymentTaxPpm: 0,
        freePickupWaitMinutes: 1,
        loadingMinutes: 0,
        turnaroundMinutes: 0,
        cleaningCentsPerRide: 1,
      }),
    )
    expect(suggestion.minimumFare.cents).toBe(50)
  })

  it('spreads per-ride minutes into the per-minute rate and leaves them out of the minimum', () => {
    const off = suggestDriverRates(
      base({
        desiredProfitCentsPerHour: 3600,
        selfEmploymentTaxPpm: 0,
        freePickupWaitMinutes: 5,
        loadingMinutes: 0,
        turnaroundMinutes: 0,
        cleaningCentsPerRide: 25,
        expectedEngagedSeconds: 100 * 3600,
        expectedRidesPerMonth: 100,
        spreadPerRideTimeIntoRates: false,
      }),
    )
    const on = suggestDriverRates(
      base({
        desiredProfitCentsPerHour: 3600,
        selfEmploymentTaxPpm: 0,
        freePickupWaitMinutes: 5,
        loadingMinutes: 0,
        turnaroundMinutes: 0,
        cleaningCentsPerRide: 25,
        expectedEngagedSeconds: 100 * 3600,
        expectedRidesPerMonth: 100,
        spreadPerRideTimeIntoRates: true,
      }),
    )
    expect(off.perMinuteMicrocents).toBe(60_000_000)
    expect(off.minimumFare.minutesInMinimum).toBe(5)
    expect(off.minimumFare.timeMicrocents).toBe(300_000_000)
    expect(off.minimumFare.cents).toBe(325)
    expect(on.perMinuteMicrocents).toBe(65_000_000)
    expect(on.minimumFare.minutesInMinimum).toBe(0)
    expect(on.minimumFare.timeMicrocents).toBe(0)
    expect(on.minimumFare.cashCents).toBe(25)
    expect(on.minimumFare.cents).toBe(25)
    expect(on.breakdown.find((line) => line.code === 'per-ride-spread')?.perMinuteMicrocents).toBe(5_000_000)
    const recovered = minuteChargeMicro(5_000_000, 100 * 3600)
    const monthOfMinutes = BigInt(off.allInPerMinuteMicrocents) * 5n * 100n
    expect(recovered).toBe(monthOfMinutes)
    expect(on.minimumFare.timeMicrocents).toBe(0)
  })

  it('does not spread when the driver has not said how many rides they expect', () => {
    expect(() =>
      suggestDriverRates(
        base({
          desiredProfitCentsPerHour: 1000,
          freePickupWaitMinutes: 5,
          spreadPerRideTimeIntoRates: true,
          expectedEngagedSeconds: 3600,
          expectedRidesPerMonth: null,
        }),
      ),
    ).toThrow(/rides you expect/)
  })

  it('uses the driver grace in the minimum and refuses a grace outside 0 to 5', () => {
    const suggestion = suggestDriverRates(
      base({
        desiredProfitCentsPerHour: 3600,
        selfEmploymentTaxPpm: 0,
        freePickupWaitMinutes: 2,
        loadingMinutes: 2,
        turnaroundMinutes: 2,
      }),
    )
    expect(suggestion.minimumFare.perRideMinutes).toBe(6)
    expect(suggestion.minimumFare.minutesInMinimum).toBe(6)
    expect(suggestion.minimumFare.lines.map((line) => line.code)).not.toContain('driver-pickup-wait')
    expect(suggestion.minimumFare.lines.find((line) => line.code === 'pickup-grace')?.detail).toMatch(/Pickup wait/)
    expect(() => suggestDriverRates(base({ freePickupWaitMinutes: 6 }))).toThrow(/0 to 5/)
    expect(() => suggestDriverRates(base({ freePickupWaitMinutes: -1 }))).toThrow(/0 to 5/)
  })

  it('uses the documented minute estimates when the driver leaves them unset', () => {
    const suggestion = suggestDriverRates({
      ...bounds,
      fuelMicrocentsPerMile: 0,
      maintenanceMicrocentsPerMile: 0,
      carPaymentCentsPerMonth: 0,
      personalInsuranceCentsPerMonth: 0,
      otherFixedCentsPerMonth: 0,
      expectedEngagedMilliMiles: null,
      expectedEngagedSeconds: null,
      desiredProfitCentsPerHour: 0,
      selfEmploymentTaxPpm: 0,
    })
    expect(suggestion.minimumFare.perRideMinutes).toBe(
      DEFAULT_FREE_PICKUP_WAIT_MINUTES + DEFAULT_LOADING_MINUTES + DEFAULT_TURNAROUND_MINUTES,
    )
    expect(suggestion.minimumFare.cents).toBe(0)
  })

  it('flags monthly washes and per-ride cleaning together', () => {
    const suggestion = suggestDriverRates(
      base({
        cleaningCentsPerMonth: 2_000,
        cleaningCentsPerRide: 50,
        expectedEngagedMilliMiles: 100_000,
      }),
    )
    expect(suggestion.cleaningOverlap).toBe(true)
  })
})

describe('per-ride amount from a monthly bill', () => {
  it('divides the month by the rides', () => {
    expect(perRideCentsFromMonthly(2_000, 40)).toBe(50)
  })
})

describe('area comparison', () => {
  const planted = {
    p25Microcents: 999_000_000,
    medianMicrocents: 999_000_000,
    p75Microcents: 999_000_000,
  }
  const band = { p25Microcents: centsRate(80), medianMicrocents: centsRate(110), p75Microcents: centsRate(150) }
  const minuteBand = { p25Microcents: centsRate(25), medianMicrocents: centsRate(35), p75Microcents: centsRate(50) }

  it('hides the comparison below 10 drivers and does not return the planted rates', () => {
    const hidden = compareWithAreaRates(
      { perMileMicrocents: centsRate(100), perMinuteMicrocents: centsRate(30) },
      { sampleSize: 9, perMile: planted, perMinute: planted },
    )
    expect(hidden.visible).toBe(false)
    expect(JSON.stringify(hidden)).not.toContain('999')
    expect(hidden.minimumSampleSize).toBe(AREA_RATE_MINIMUM_SAMPLE)
    if (!hidden.visible) expect(hidden.reason).toContain('one driver')
  })

  it('shows the median and the 25th to 75th percentile at 10 drivers', () => {
    const shown = compareWithAreaRates(
      { perMileMicrocents: centsRate(100), perMinuteMicrocents: centsRate(60) },
      { sampleSize: 10, perMile: band, perMinute: minuteBand },
    )
    expect(shown.visible).toBe(true)
    if (shown.visible) {
      expect(shown.sampleSize).toBe(10)
      expect(shown.perMile.position).toBe('inside')
      expect(shown.perMile.band.medianMicrocents).toBe(centsRate(110))
      expect(shown.perMinute.position).toBe('above')
    }
  })

  it('hides a large sample that did not include both bands', () => {
    const hidden = compareWithAreaRates(
      { perMileMicrocents: centsRate(100), perMinuteMicrocents: centsRate(30) },
      { sampleSize: 12, perMile: band, perMinute: null },
    )
    expect(hidden.visible).toBe(false)
    expect(JSON.stringify(hidden)).not.toContain(String(centsRate(110)))
  })

  it('rejects a band whose percentiles are out of order', () => {
    expect(() =>
      compareWithAreaRates(
        { perMileMicrocents: centsRate(100), perMinuteMicrocents: centsRate(30) },
        {
          sampleSize: 10,
          perMile: { p25Microcents: centsRate(90), medianMicrocents: centsRate(80), p75Microcents: centsRate(70) },
          perMinute: minuteBand,
        },
      ),
    ).toThrow(/out of order/)
  })
})
