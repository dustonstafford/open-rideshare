import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { settleCancellation } from '../src/cancellation.js'
import { wageComparison } from '../src/wage.js'
import { haversineMeters, measureTrack } from '../src/measure.js'
import { matchDrivers } from '../src/matching.js'
import { checkPublishedRates, suggestDriverRates, trueCostPerMile } from '../src/rates.js'
import { priceFare } from '../src/fare.js'
import { chainDropsReturn, quoteReturn, settleReturn } from '../src/return-hold.js'
import { centsRate, rates, trip } from './fixtures.js'

function filesUnder(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...filesUnder(path))
    else out.push(path)
  }
  return out
}

describe('rates', () => {
  it('suggests mile and minute rates and still lets the driver type inside the bounds', () => {
    const suggestion = suggestDriverRates({
      wageModuleEnabled: false,
      floorPerMileMicrocents: centsRate(1000),
      floorPerMinuteMicrocents: centsRate(1000),
      ceilingPerMileMicrocents: null,
      ceilingPerMinuteMicrocents: null,
      fuelMicrocentsPerMile: centsRate(10),
      maintenanceMicrocentsPerMile: centsRate(5),
      carPaymentCentsPerMonth: 30_000,
      personalInsuranceCentsPerMonth: 0,
      otherFixedCentsPerMonth: 0,
      expectedEngagedMilliMiles: 1_000_000,
      expectedEngagedSeconds: 36_000,
      desiredProfitCentsPerHour: 3000,
      selfEmploymentTaxPpm: 0,
    })
    expect(suggestion.perMileMicrocents).toBe(centsRate(30))
    expect(suggestion.perMinuteMicrocents).toBe(centsRate(75))
    expect(suggestion.overridable).toBe(true)
    expect(suggestion.clampedToFloor).toBe(false)
    const blocked = checkPublishedRates(
      { perMileMicrocents: centsRate(50), perMinuteMicrocents: centsRate(1) },
      {
        wageModuleEnabled: false,
        floorPerMileMicrocents: centsRate(1000),
        floorPerMinuteMicrocents: centsRate(1000),
        ceilingPerMileMicrocents: centsRate(20),
        ceilingPerMinuteMicrocents: null,
      },
    )
    expect(blocked.ok).toBe(false)
    expect(blocked.reasons.join(' ')).toContain('ceiling')
    expect(blocked.reasons.join(' ')).not.toContain('floor')
  })

  it('prices the founder car at $0.10 per mile when resale is omitted', () => {
    const cost = trueCostPerMile({
      purchaseCents: 2_000_000,
      resaleCents: null,
      lifetimeMilliMiles: 200_000_000,
      fuelCentsPerGallon: null,
      milliMilesPerGallon: null,
      energyCentsPerUnit: null,
      milliMilesPerEnergyUnit: null,
      maintenanceMicrocentsPerMile: null,
      maintenanceYearlyCents: null,
      yearlyMilliMiles: null,
      fixedYearlyCents: null,
      earningsMicrocentsPerMile: 0,
    })
    expect(cost.suggestedPerMileMicrocents).toBe(centsRate(10))
    expect(cost.suggestsPerMinute).toBe(false)
    expect(cost.includesEmptyMiles).toBe(false)
    expect(cost.maintenanceMissing).toBe(true)
  })
})

describe('return hold', () => {
  it('earns 25% halfway back at k=2 and ignores the cushion', () => {
    const held = quoteReturn({
      bookingDistanceMilliMiles: 8_000,
      dropoffDistanceMilliMiles: 10_000,
      perMileMicrocents: centsRate(100),
      perMinuteMicrocents: centsRate(30),
      extraSeconds: 600,
      chargePerMinute: false,
    })
    expect(held.extraMilliMiles).toBe(2_000)
    expect(held.heldCents).toBe(200)
    const halfway = settleReturn({
      mileChargeCents: held.mileChargeCents,
      minuteChargeCents: 0,
      mile: { numer: 1, denom: 2 },
      time: { numer: 0, denom: 1 },
      kMilli: 2000,
      manualOffline: false,
    })
    expect(halfway.earnedCents).toBe(50)
    const offline = settleReturn({
      mileChargeCents: 200,
      minuteChargeCents: 0,
      mile: { numer: 1, denom: 2 },
      time: { numer: 0, denom: 1 },
      kMilli: 2000,
      manualOffline: true,
    })
    expect(offline.forfeited).toBe(true)
    expect(offline.earnedCents).toBe(0)
    expect(chainDropsReturn(200).releasedCents).toBe(200)
  })

  it('rounds the fare return hold the same way as the return quote', () => {
    const held = quoteReturn({
      bookingDistanceMilliMiles: 1_000,
      dropoffDistanceMilliMiles: 1_001,
      perMileMicrocents: centsRate(500),
      perMinuteMicrocents: centsRate(30),
      extraSeconds: 1,
      chargePerMinute: true,
    })
    const priced = priceFare({
      driver: rates(500, 30),
      trip: trip({ returnExtraMilliMiles: 1, returnExtraSeconds: 1 }),
      returnChargesPerMinute: true,
      operatorLines: [],
      demandPremiumPpm: 0,
      card: null,
    })
    expect(held.heldCents).toBe(2)
    expect(priced.returnHoldCents).toBe(held.heldCents)
  })
})

describe('wage module', () => {
  it('does nothing while the module is off', () => {
    expect(
      wageComparison({
        moduleEnabled: false,
        rides: [],
        floorPerMinuteMicrocents: centsRate(50),
        floorPerMileMicrocents: centsRate(50),
      }),
    ).toBeNull()
  })
})

describe('matching', () => {
  const base = {
    mode: 'cheapest' as const,
    rider: { reviewCount: 6, averageMilliStars: 4500 },
    minimumSeats: 4,
    maxPickupSeconds: 600,
    minimumDriverRatingMilliStars: 4000,
    includeNewDrivers: true,
    minimumRiderRatingMilliStars: null,
    includeNewRiders: true,
    minimumReviews: 5,
    bestMatchCentsPerSecondOfWait: 1,
    bestMatchCentsPerStarBelowFive: 50,
    requiresStops: false,
  }

  it('lets a new driver pass, and uses the average once they have 5 reviews', () => {
    const result = matchDrivers({
      ...base,
      candidates: [
        {
          driverId: 'new',
          vehicle: { make: 'Honda', model: 'Civic', seats: 4 },
          pickupSeconds: 300,
          dropoffSeconds: 900,
          totalFareCents: 1200,
          rating: { reviewCount: 4, averageMilliStars: 1000 },
          acceptsStops: false,
        },
        {
          driverId: 'low',
          vehicle: { make: 'Toyota', model: 'Camry', seats: 5 },
          pickupSeconds: 100,
          dropoffSeconds: 800,
          totalFareCents: 900,
          rating: { reviewCount: 5, averageMilliStars: 3000 },
          acceptsStops: true,
        },
      ],
    })
    expect(result.options.map((option) => option.driverId)).toEqual(['new'])
    expect(result.options[0]?.ratingStatus).toBe('new')
    expect(result.options[0]?.averageMilliStars).toBeNull()
    expect(result.preselectedDriverId).toBe('new')
    const excluded = matchDrivers({ ...base, includeNewDrivers: false, candidates: baseCandidates() })
    expect(excluded.options).toHaveLength(0)
  })

  it('sorts cheapest by the true total and leaves out drivers who do not accept stops', () => {
    const listed = matchDrivers({
      ...base,
      minimumDriverRatingMilliStars: null,
      requiresStops: true,
      candidates: [
        {
          driverId: 'far',
          vehicle: { make: 'Honda', model: 'Civic', seats: 4 },
          pickupSeconds: 500,
          dropoffSeconds: 900,
          totalFareCents: 700,
          rating: { reviewCount: 6, averageMilliStars: 5000 },
          acceptsStops: true,
        },
        {
          driverId: 'near',
          vehicle: { make: 'Ford', model: 'Focus', seats: 4 },
          pickupSeconds: 60,
          dropoffSeconds: 400,
          totalFareCents: 900,
          rating: { reviewCount: 6, averageMilliStars: 5000 },
          acceptsStops: false,
        },
      ],
    })
    expect(listed.options.map((option) => option.driverId)).toEqual(['far'])
    expect(listed.options[0]?.preselected).toBe(true)
  })

  function baseCandidates() {
    return [
      {
        driverId: 'new',
        vehicle: { make: 'Honda', model: 'Civic', seats: 4 },
        pickupSeconds: 100,
        dropoffSeconds: 200,
        totalFareCents: 100,
        rating: { reviewCount: 4, averageMilliStars: 5000 },
        acceptsStops: true,
      },
    ]
  }
})

describe('cancellation', () => {
  const common = {
    withinGraceWindow: false,
    offAppPatternFlagged: true,
    offAppCancelFeeCents: 250,
    lockedFareCents: 1000,
    pickupDriveCents: 300,
    drivenSoFarCents: 400,
  }

  it('charges the optional fee only on a flagged pattern outside the fare rules', () => {
    expect(settleCancellation({ ...common, offAppCancelFeeCents: null, kind: 'rider_before_pickup' }).feeCents).toBe(0)
    const before = settleCancellation({ ...common, kind: 'rider_before_pickup' })
    expect(before.fareCents).toBe(0)
    expect(before.feeCents).toBe(250)
    expect(before.lines.find((line) => line.id === 'cancellation-fee')?.side).toBe('operator')
    expect(settleCancellation({ ...common, kind: 'rider_in_car' }).fareCents).toBe(1000)
    expect(settleCancellation({ ...common, kind: 'driver_outside_grace' })).toMatchObject({
      fareCents: 0,
      feeCents: 0,
      driverPaid: false,
    })
    expect(settleCancellation({ ...common, kind: 'mutual_during_ride' }).fareCents).toBe(400)
    expect(settleCancellation({ ...common, kind: 'rider_no_show' }).fareCents).toBe(300)
    expect(settleCancellation({ ...common, kind: 'rider_no_show_driver_left' }).totalCents).toBe(0)
    expect(
      settleCancellation({ ...common, kind: 'driver_outside_grace', withinGraceWindow: true }).feeCents,
    ).toBe(0)
    expect(
      settleCancellation({ ...common, kind: 'rider_before_pickup', withinGraceWindow: true }).feeCents,
    ).toBe(0)
  })
})

describe('gps gaps', () => {
  it('fills a gap with the route distance', () => {
    const start = { lat: 0, lng: 0 }
    const end = { lat: 0.01, lng: 0 }
    const straight = haversineMeters(start, end)
    const measured = measureTrack(
      [
        { ...start, tSeconds: 0 },
        { ...end, tSeconds: 120 },
      ],
      [
        start,
        { lat: 0, lng: 0.01 },
        { lat: 0.01, lng: 0.01 },
        end,
      ],
      { gapSeconds: 30, maxSpeedMps: 45 },
    )
    expect(measured.segments[0]?.kind).toBe('route_filled')
    expect(measured.meters).toBeGreaterThan(straight * 2)
  })

  it('uses a supplied router fill for a detour and the planned duration on the route', () => {
    const start = { lat: 0, lng: 0 }
    const end = { lat: 0, lng: 0.01 }
    const detour = measureTrack(
      [
        { ...start, tSeconds: 0 },
        { ...end, tSeconds: 120 },
      ],
      [start, end],
      { routedGaps: [{ at: 1, meters: 10, seconds: 7 }] },
    )
    expect(detour.segments[0]).toEqual({ kind: 'route_filled', meters: 10, seconds: 7 })

    const planned = measureTrack(
      [
        { ...start, tSeconds: 0 },
        { ...end, tSeconds: 120 },
      ],
      [start, end],
      { plannedSeconds: 40 },
    )
    expect(planned.segments[0]?.kind).toBe('route_filled')
    expect(planned.segments[0]?.seconds).toBe(40)
  })
})

describe('no I/O', () => {
  it('does not call the network or a database', () => {
    const src = join(import.meta.dirname, '../src')
    const banned = /fetch\s*\(|XMLHttpRequest|supabase|firebase|from ['"]stripe|https?:\/\//i
    for (const file of filesUnder(src)) {
      expect(readFileSync(file, 'utf8')).not.toMatch(banned)
    }
  })
})
