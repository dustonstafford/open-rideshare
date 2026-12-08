import { describe, expect, it } from 'vitest'
import { demandHotspots, demandSignals, liveDemandCell, rawPremiumPpm, smoothPremiumPpm } from '../src/demand.js'
import { confirmStopChange, compareRoundTrip } from '../src/stops.js'
import { savedRideHotspots, scheduledRideReminder } from '../src/scheduled.js'
import { DEMAND, rates } from './fixtures.js'

const formula = { thresholdMilli: 1000, capPpm: 500_000, slopePpm: 1_000_000 }

describe('demand formula', () => {
  it('is linear above 1.0 and stops at 50%', () => {
    expect(rawPremiumPpm(5, 4, formula)).toBe(250_000)
    expect(rawPremiumPpm(3, 2, formula)).toBe(500_000)
    expect(rawPremiumPpm(2, 1, formula)).toBe(500_000)
    expect(rawPremiumPpm(1, 1, formula)).toBe(0)
    expect(rawPremiumPpm(4, 0, formula)).toBe(500_000)
    expect(rawPremiumPpm(0, 0, formula)).toBe(0)
  })

  it('keeps the previous premium when no time has passed and decays to the new target', () => {
    const smooth = {
      smoothingAlphaPpm: 1_000_000,
      smoothingIntervalSeconds: 60,
      capPpm: 500_000,
    }
    expect(smoothPremiumPpm(250_000, null, 60, smooth)).toBe(250_000)
    expect(smoothPremiumPpm(0, 250_000, 0, smooth)).toBe(250_000)
    expect(smoothPremiumPpm(0, 250_000, 60, smooth)).toBe(0)
  })

  it('ignores saved rides', () => {
    const none = liveDemandCell({
      areaId: 'downtown',
      liveOpenRequests: 5,
      savedRides: 0,
      distinctRiderCount: 5,
      availableDrivers: 4,
    })
    const many = liveDemandCell({
      areaId: 'downtown',
      liveOpenRequests: 5,
      savedRides: 500,
      distinctRiderCount: 5,
      availableDrivers: 4,
    })
    expect(none.openRequests).toBe(many.openRequests)
    expect(rawPremiumPpm(none.openRequests, none.availableDrivers, formula)).toBe(250_000)
    const signals = demandSignals([many], DEMAND, null, 60)
    expect(signals[0]?.premiumPpm).toBe(250_000)
    expect(signals[0]?.notifyStandby).toBe(true)
    expect(signals[0]?.driversNeeded).toBeGreaterThan(0)
  })

  it('suppresses a cell that could identify one rider', () => {
    const small = liveDemandCell({
      areaId: 'alley',
      liveOpenRequests: 2,
      savedRides: 0,
      distinctRiderCount: 2,
      availableDrivers: 0,
    })
    const signal = demandSignals([small], DEMAND, null, 60)[0]
    expect(signal?.suppressed).toBe(true)
    expect(signal?.premiumPpm).toBe(0)
    expect(signal?.notifyStandby).toBe(false)
    expect(signal?.driversNeeded).toBe(0)
    expect(demandHotspots([small], DEMAND)).toEqual([])
    const hotspot = demandHotspots(
      [
        liveDemandCell({
          areaId: 'hub',
          liveOpenRequests: 8,
          savedRides: 0,
          distinctRiderCount: 6,
          availableDrivers: 1,
        }),
      ],
      DEMAND,
    )
    expect(hotspot[0]).toMatchObject({ areaId: 'hub', unmetRequests: 7 })
    expect(hotspot[0]).not.toHaveProperty('riderId')
  })
})

describe('stops and reminders', () => {
  const driver = rates(100, 30)
  const leg = { milliMiles: 5_000, seconds: 10 * 60 }

  it('compares a capped wait with two rides and charges nothing for an ignored reminder', () => {
    const compared = compareRoundTrip({
      driver,
      pickup: { milliMiles: 0, seconds: 0 },
      outbound: leg,
      inbound: leg,
      returnPickup: { milliMiles: 0, seconds: 0 },
      requestedWaitSeconds: 10 * 60,
      maxWaitSeconds: 5 * 60,
      acceptsStops: true,
    })
    expect(compared.waitQuote?.totalCents).toBe(1750)
    expect(compared.waitQuote?.lines.find((line) => line.id === 'driver-stop-wait')).toMatchObject({
      side: 'driver',
      cents: 150,
      label: 'Stop wait',
    })
    expect(compared.waitQuote?.lines.some((line) => line.id.startsWith('operator'))).toBe(false)
    expect(compared.goingQuote.totalCents).toBe(800)
    expect(compared.returnReminder.fareCents).toBe(0)
    expect(compared.returnReminder.holdCents).toBe(0)
    expect(compared.returnReminder.cardCheck).toBe(false)
    expect(compared.returnReminder.countsTowardDemandPremium).toBe(false)
    expect(compared.returnReminder.quoteIfBookedLater.totalCents).toBe(800)
  })

  it('does not offer a wait ride to a driver who does not accept stops', () => {
    const compared = compareRoundTrip({
      driver,
      pickup: { milliMiles: 0, seconds: 0 },
      outbound: leg,
      inbound: leg,
      returnPickup: { milliMiles: 0, seconds: 0 },
      requestedWaitSeconds: 600,
      maxWaitSeconds: null,
      acceptsStops: false,
    })
    expect(compared.waitQuote).toBeNull()
    expect(compared.goingQuote.totalCents).toBe(800)
  })

  it('keeps the locked total until the rider confirms a stop change', () => {
    expect(confirmStopChange({ lockedTotalCents: 800, confirmed: false, repricedTotalCents: 1750 })).toEqual({
      totalCents: 800,
      replaced: false,
    })
    expect(confirmStopChange({ lockedTotalCents: 800, confirmed: true, repricedTotalCents: 1750 })).toEqual({
      totalCents: 1750,
      replaced: true,
    })
  })

  it('shows saved-ride hotspots only in groups of at least 5', () => {
    const reminder = scheduledRideReminder()
    expect(reminder.countsTowardDemandPremium).toBe(false)
    expect(reminder.fareCents).toBe(0)
    const shown = savedRideHotspots([
      { areaId: 'small', savedRideCount: 4 },
      { areaId: 'large', savedRideCount: 5 },
    ])
    expect(shown).toEqual([{ areaId: 'large', savedRideCount: 5 }])
    expect(shown[0]).not.toHaveProperty('riderId')
  })
})
