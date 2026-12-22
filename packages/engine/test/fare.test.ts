import { describe, expect, it } from 'vitest'
import { EXAMPLE_STRIPE_US_CARD_PROCESSING, validateConfig, DEFAULT_ENGINE_CONFIG } from '../src/config.js'
import { priceFare, quoteFare, settleFare, settlementSplit } from '../src/fare.js'
import { centsRate, rateLine, rates, trip } from './fixtures.js'

const tenMiles = trip({ occupiedMilliMiles: 10_000, occupiedSeconds: 20 * 60 })

describe('regional receipt', () => {
  it('prices driver A at $18.60 and driver B at $16.10', () => {
    const shared = {
      driver: rates(100, 30),
      trip: tenMiles,
      returnChargesPerMinute: false,
      demandPremiumPpm: 0,
      card: null,
    }
    const insurance = rateLine({
      id: 'ride-ins',
      label: 'Ride-period insurance',
      costType: 'insurance',
      kind: 'per_mile',
      scope: 'on_trip',
      microcentsPerMile: centsRate(20),
    })
    const roster = rateLine({
      id: 'roster',
      label: 'Roster',
      costType: 'insurance',
      kind: 'per_mile',
      scope: 'on_trip',
      microcentsPerMile: centsRate(5),
    })
    const um = rateLine({
      id: 'um',
      label: 'Uninsured motorist',
      costType: 'insurance',
      kind: 'per_ride',
      cents: 10,
    })
    const driverA = priceFare({ ...shared, operatorLines: [insurance, roster, um] })
    const driverB = priceFare({ ...shared, operatorLines: [um] })
    expect(driverA.totalCents).toBe(1860)
    expect(driverB.totalCents).toBe(1610)
    expect(driverA.lines.reduce((sum, line) => sum + line.cents, 0)).toBe(1860)
    expect(driverA.lines.find((line) => line.id === 'driver-occupied-mile')?.cents).toBe(1000)
    expect(driverA.lines.find((line) => line.id === 'driver-occupied-minute')?.cents).toBe(600)
    expect(driverB.lines.some((line) => line.id === 'ride-ins' || line.id === 'roster')).toBe(false)
  })

  it('charges an on-trip mile rate only on occupied miles', () => {
    const priced = priceFare({
      driver: rates(0, 0),
      trip: trip({ occupiedMilliMiles: 10_000, pickupMilliMiles: 5_000 }),
      returnChargesPerMinute: false,
      operatorLines: [
        rateLine({
          id: 'on-trip',
          label: 'On trip',
          costType: 'insurance',
          kind: 'per_mile',
          scope: 'on_trip',
          microcentsPerMile: centsRate(10),
        }),
        rateLine({
          id: 'engaged',
          label: 'Engaged',
          costType: 'insurance',
          kind: 'per_mile',
          scope: 'engaged',
          microcentsPerMile: centsRate(10),
        }),
      ],
      demandPremiumPpm: 0,
      card: null,
    })
    expect(priced.lines.find((line) => line.id === 'on-trip')?.cents).toBe(100)
    expect(priced.lines.find((line) => line.id === 'engaged')?.cents).toBe(150)
  })
})

describe('cost illustration', () => {
  it('grosses a 1% fee up to $10.00', () => {
    const priced = priceFare({
      driver: rates(80, 0),
      trip: trip({ occupiedMilliMiles: 10_000 }),
      returnChargesPerMinute: false,
      operatorLines: [
        rateLine({
          id: 'mile',
          label: 'On-trip',
          costType: 'insurance',
          kind: 'per_mile',
          scope: 'on_trip',
          microcentsPerMile: centsRate(10),
        }),
        rateLine({ id: 'app', label: 'App-on', costType: 'insurance', kind: 'per_ride', cents: 40 }),
        rateLine({ id: 'trip-fee', label: 'Per trip', costType: 'other', kind: 'per_ride', cents: 20 }),
        rateLine({
          id: 'roster',
          label: 'Roster',
          costType: 'insurance',
          kind: 'per_ride',
          cents: 20,
          perDriverFixed: true,
        }),
        rateLine({ id: 'policy', label: 'Policy', costType: 'regulator', kind: 'regulator_per_trip', cents: 10 }),
        rateLine({
          id: 'pct',
          label: 'One percent',
          costType: 'other',
          kind: 'percentage_total',
          ppm: 10_000,
          matched: true,
        }),
      ],
      demandPremiumPpm: 0,
      card: null,
    })
    expect(priced.totalCents).toBe(1000)
    expect(priced.lines.find((line) => line.id === 'pct')?.cents).toBe(10)
    expect(priced.lines.reduce((sum, line) => sum + line.cents, 0)).toBe(1000)
  })
})

describe('high-demand adjustment', () => {
  it('is entirely driver earnings and is capped by the locked quote', () => {
    const quote = quoteFare({
      driver: rates(100, 30),
      trip: tenMiles,
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 250_000,
      card: null,
    })
    const demand = quote.lines.find((line) => line.id === 'driver-demand')
    expect(demand?.label).toBe('High-demand adjustment')
    expect(demand?.side).toBe('driver')
    expect(demand?.cents).toBe(400)
    expect(quote.lines.some((line) => line.side === 'operator')).toBe(false)
    const settled = settleFare({
      quote,
      measured: { occupiedMilliMiles: 20_000, occupiedSeconds: 40 * 60, pickupMilliMiles: 0, pickupSeconds: 0 },
      returnEarnedCents: 0,
    })
    expect(settled.lines.find((line) => line.id === 'driver-occupied-mile')?.cents).toBe(1000)
    expect(settled.lines.find((line) => line.id === 'driver-demand')?.cents).toBe(400)
    expect(settled.fareCents).toBeLessThanOrEqual(quote.maxCents)
  })
})

describe('operator margin', () => {
  it('adds its own line up to 5% and leaves the driver lines alone', () => {
    const base = priceFare({
      driver: rates(100, 30),
      trip: tenMiles,
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 250_000,
      card: null,
      operatorMarginPpm: 0,
    })
    expect(base.lines.some((line) => line.id === 'operator-margin')).toBe(false)
    const withMargin = priceFare({
      driver: rates(100, 30),
      trip: tenMiles,
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 250_000,
      card: null,
      operatorMarginPpm: 50_000,
    })
    expect(withMargin.operatorMarginCents).toBe(100)
    expect(withMargin.lines.find((line) => line.id === 'operator-margin')).toMatchObject({
      side: 'operator',
      cents: 100,
      label: 'Operator margin',
    })
    expect(withMargin.lines.find((line) => line.id === 'driver-occupied-mile')?.cents).toBe(1000)
    expect(withMargin.lines.find((line) => line.id === 'driver-demand')?.cents).toBe(400)
    expect(settlementSplit(withMargin.lines)).toMatchObject({ driverCents: 2000, operatorCents: 100, processorCents: 0 })
    expect(() =>
      priceFare({
        driver: rates(100, 0),
        trip: trip({ occupiedMilliMiles: 1000 }),
        returnChargesPerMinute: false,
        operatorLines: [],
        demandPremiumPpm: 0,
        card: null,
        operatorMarginPpm: 51_000,
      }),
    ).toThrow(/5%/)
    expect(() => validateConfig({ ...DEFAULT_ENGINE_CONFIG, operatorMarginPpm: 60_000 })).toThrow(/5%/)
    expect(() => validateConfig({ ...DEFAULT_ENGINE_CONFIG, returnPayKMilli: Number.NaN })).toThrow(/integer/)
    expect(() => validateConfig({ ...DEFAULT_ENGINE_CONFIG, minimumReviewsForRating: 5.5 })).toThrow(/integer/)
    expect(() => validateConfig({ ...DEFAULT_ENGINE_CONFIG, operatorMarginPpm: Number.NaN })).toThrow(/integer/)
    expect(DEFAULT_ENGINE_CONFIG.operatorMarginPpm).toBe(0)
    expect(DEFAULT_ENGINE_CONFIG.payoutTiming).toBe('after_hold')
    expect(DEFAULT_ENGINE_CONFIG.payoutHoldDays).toBe(3)
    expect(DEFAULT_ENGINE_CONFIG.returnChargesPerMinute).toBe(true)
    expect(DEFAULT_ENGINE_CONFIG.perRideFixedCostCapCents).toBeNull()
    expect(DEFAULT_ENGINE_CONFIG.cardProcessing).toBeNull()
  })
})

describe('quote ceiling, card, and tip', () => {
  it('lets a shorter trip cost less and puts the example card fee on the rider', () => {
    const quote = quoteFare({
      driver: rates(100, 0),
      trip: trip({ occupiedMilliMiles: 10_000 }),
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 0,
      card: EXAMPLE_STRIPE_US_CARD_PROCESSING,
    })
    expect(quote.totalCents).toBe(1061)
    const shorter = settleFare({
      quote,
      measured: { occupiedMilliMiles: 5_000, occupiedSeconds: 0, pickupMilliMiles: 0, pickupSeconds: 0 },
      returnEarnedCents: 0,
    })
    expect(shorter.fareCents).toBeLessThan(quote.maxCents)
    expect(shorter.lines.find((line) => line.id === 'driver-occupied-mile')?.cents).toBe(500)
  })

  it('keeps the tip with the driver and adds the card fee on the tip', () => {
    const priced = priceFare({
      driver: rates(100, 0),
      trip: trip({ occupiedMilliMiles: 10_000 }),
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 0,
      card: EXAMPLE_STRIPE_US_CARD_PROCESSING,
      tipCents: 200,
      cardFeeAppliesToTip: true,
    })
    expect(priced.fareCents).toBe(1061)
    expect(priced.totalCents).toBe(1267)
    expect(priced.lines.find((line) => line.id === 'tip')).toMatchObject({ side: 'driver', cents: 200, label: 'Tip' })
    expect(settlementSplit(priced.lines).driverCents).toBe(1200)
    expect(priced.lines.reduce((sum, line) => sum + line.cents, 0)).toBe(priced.totalCents)
  })

  it('does not raise a percentage-of-total fee when the rider tips', () => {
    const shared = {
      driver: rates(100, 0),
      trip: trip({ occupiedMilliMiles: 10_000 }),
      returnChargesPerMinute: false,
      operatorLines: [
        rateLine({
          id: 'pct',
          label: 'One percent',
          costType: 'other',
          kind: 'percentage_total',
          ppm: 10_000,
          matched: true,
        }),
      ],
      demandPremiumPpm: 0,
      card: EXAMPLE_STRIPE_US_CARD_PROCESSING,
    }
    const noTip = priceFare(shared)
    const withTip = priceFare({ ...shared, tipCents: 1000, cardFeeAppliesToTip: true })
    expect(noTip.lines.find((line) => line.id === 'pct')?.cents).toBe(11)
    expect(withTip.lines.find((line) => line.id === 'pct')?.cents).toBe(11)
    expect(withTip.fareCents).toBe(noTip.fareCents)
    expect(withTip.totalCents).toBeGreaterThan(noTip.totalCents)
  })

  it('drops a tip when tips are off', () => {
    const quote = quoteFare({
      driver: rates(100, 0),
      trip: trip({ occupiedMilliMiles: 1_000 }),
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 0,
      card: null,
    })
    const settled = settleFare({
      quote,
      measured: { occupiedMilliMiles: 1_000, occupiedSeconds: 0, pickupMilliMiles: 0, pickupSeconds: 0 },
      returnEarnedCents: 0,
      tipCents: 500,
      tipsEnabled: false,
    })
    expect(settled.lines.some((line) => line.id === 'tip')).toBe(false)
    expect(settled.totalCents).toBe(quote.maxCents)
  })
})

describe('return on the receipt', () => {
  it('releases the unearned hold without changing the held line', () => {
    const quote = quoteFare({
      driver: rates(100, 0),
      trip: trip({ returnExtraMilliMiles: 2_000 }),
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 0,
      card: null,
    })
    expect(quote.returnHoldCents).toBe(200)
    const settled = settleFare({
      quote,
      measured: { occupiedMilliMiles: 0, occupiedSeconds: 0, pickupMilliMiles: 0, pickupSeconds: 0 },
      returnEarnedCents: 50,
    })
    expect(settled.lines.find((line) => line.id === 'driver-return')?.cents).toBe(200)
    expect(settled.lines.find((line) => line.id === 'return-hold-released')?.cents).toBe(-150)
    expect(settled.totalCents).toBe(50)
    expect(settled.lines.reduce((sum, line) => sum + line.cents, 0)).toBe(50)
  })

  it('does not let a minimum lift change the return hold', () => {
    const priced = priceFare({
      driver: rates(100, 0, 1000),
      trip: trip({ occupiedMilliMiles: 1_000, returnExtraMilliMiles: 2_000 }),
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 0,
      card: null,
    })
    expect(priced.lines.find((line) => line.id === 'driver-return')?.cents).toBe(200)
    expect(priced.lines.find((line) => line.id === 'driver-minimum')?.cents).toBe(700)
    expect(priced.totalCents).toBe(1000)
  })
})

describe('fixed-cost cap', () => {
  it('carries the part of a per-driver fixed line that does not fit', () => {
    const priced = priceFare({
      driver: rates(0, 0),
      trip: trip(),
      returnChargesPerMinute: false,
      operatorLines: [
        rateLine({
          id: 'fixed',
          label: 'Roster',
          costType: 'insurance',
          kind: 'per_ride',
          cents: 800,
          perDriverFixed: true,
        }),
      ],
      demandPremiumPpm: 0,
      card: null,
      perRideFixedCostCapCents: 500,
    })
    expect(priced.lines.find((line) => line.id === 'fixed')?.cents).toBe(500)
    expect(priced.fixedCostCarryCents).toBe(300)
    expect(priced.totalCents).toBe(500)
  })
})
