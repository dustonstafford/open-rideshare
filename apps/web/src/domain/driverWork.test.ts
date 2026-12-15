import { describe, expect, it } from 'vitest'
import { compareRoundTrip, groupedHotspots, suggestDriverRates } from '../engine/stub'
import { appleMapsNavigate, googleMapsNavigate } from './navigation'
import {
  defaultDriverFilters,
  dueSavedRides,
  ignoreSavedRide,
  requestPasses,
  type RiderRequest,
} from './driverWork'

const request = (partial: Partial<RiderRequest>): RiderRequest => ({
  id: 'r',
  riderName: 'Alex',
  reviewCount: 20,
  rating: 4.9,
  pickupLabel: 'Little Italy',
  dropoffLabel: 'Balboa Park',
  stops: [],
  requestedWaitMinutes: 0,
  fareCents: 1800,
  pickupMinutes: 6,
  latitude: 32.7312,
  longitude: -117.1538,
  ...partial,
})

describe('driver request filters', () => {
  const filters = defaultDriverFilters(5)

  it('includes a new rider only while Include new riders is on', () => {
    const newbie = request({ id: 'new', riderName: 'Jamie', reviewCount: 2, rating: 3.1 })
    expect(requestPasses(newbie, filters)).toBe(true)
    expect(requestPasses(newbie, { ...filters, includeNewRiders: false })).toBe(false)
    expect(requestPasses(newbie, { ...filters, minRiderRating: 4.8, includeNewRiders: true })).toBe(true)
  })

  it('hides a stop the driver does not accept, and a wait past the max', () => {
    const stop = request({ id: 'stop', stops: ['Balboa Park'], requestedWaitMinutes: 15, rating: 4.8 })
    expect(requestPasses(stop, filters)).toBe(false)
    expect(requestPasses(stop, { ...filters, acceptStops: true, maxWaitMinutes: 10 })).toBe(false)
    expect(requestPasses(stop, { ...filters, acceptStops: true, maxWaitMinutes: 15 })).toBe(true)
  })

  it('applies the minimum rider rating to rated riders', () => {
    const low = request({ rating: 4.2, reviewCount: 11 })
    expect(requestPasses(low, { ...filters, minRiderRating: 4.8 })).toBe(false)
    expect(requestPasses(low, { ...filters, minRiderRating: 4 })).toBe(true)
  })
})

describe('hotspots and reminders', () => {
  it('shows areas of 5 or more riders, counting saved rides, and hides smaller groups', () => {
    const groups = groupedHotspots([
      { areaId: 'hillcrest', label: 'Hillcrest', liveRiders: 4, savedRides: 3 },
      { areaId: 'la-jolla', label: 'La Jolla', liveRiders: 2, savedRides: 1 },
      { areaId: 'ocean-beach', label: 'Ocean Beach', liveRiders: 0, savedRides: 6 },
    ])
    expect(groups.map((group) => group.label)).toEqual(['Hillcrest', 'Ocean Beach'])
    expect(groups[0]).not.toHaveProperty('riderIds')
    expect(JSON.stringify(groups)).not.toMatch(/rider-/i)
  })

  it('opens nothing when a due reminder is ignored', () => {
    const saved = [
      {
        id: 'later',
        when: '2026-12-08T18:00:00.000Z',
        pickupLabel: 'Little Italy',
        dropoffLabel: 'Balboa Park',
        latitude: 32.73,
        longitude: -117.15,
      },
    ]
    expect(dueSavedRides(saved, new Date('2026-12-08T18:05:00.000Z'))).toHaveLength(1)
    expect(ignoreSavedRide(saved, 'later')).toEqual([])
  })
})

describe('engine stand-in', () => {
  it('suggests rates from driver costs and compares a wait with two rides', () => {
    const suggestion = suggestDriverRates({
      wageModuleEnabled: false,
      floorPerMileMicrocents: 0,
      floorPerMinuteMicrocents: 0,
      ceilingPerMileMicrocents: null,
      ceilingPerMinuteMicrocents: null,
      fuelMicrocentsPerMile: 15_000_000,
      maintenanceMicrocentsPerMile: 8_000_000,
      carPaymentCentsPerMonth: 20000,
      personalInsuranceCentsPerMonth: 10000,
      otherFixedCentsPerMonth: 0,
      expectedEngagedMilliMiles: 1_000_000,
      expectedEngagedSeconds: 80 * 3600,
      desiredProfitCentsPerHour: 1800,
      selfEmploymentTaxPpm: 0,
      freePickupWaitMinutes: 0,
      loadingMinutes: 0,
      turnaroundMinutes: 0,
    })
    expect(suggestion.perMileMicrocents).toBeGreaterThan(15_000_000)
    expect(suggestion.perMinuteMicrocents).toBeGreaterThan(0)
    expect(suggestion.includesBilledEmptyMiles).toBe(false)
    const compared = compareRoundTrip({
      perMileCents: 100,
      perMinuteCents: 30,
      outboundMiles: 3,
      outboundMinutes: 12,
      returnMiles: 3,
      returnMinutes: 12,
      waitMinutes: 10,
      maxWaitMinutes: 5,
      acceptsStops: true,
    })
    expect(compared.billedWaitMinutes).toBe(5)
    expect(compared.waitCents).toBe(compared.outboundCents + compared.returnLaterCents + 150)
    expect(compareRoundTrip({ ...{
      perMileCents: 100,
      perMinuteCents: 30,
      outboundMiles: 3,
      outboundMinutes: 12,
      returnMiles: 3,
      returnMinutes: 12,
      waitMinutes: 10,
      maxWaitMinutes: 5,
      acceptsStops: false,
    } }).waitCents).toBeNull()
  })

  it('builds Google and Apple navigation links without a routing key', () => {
    expect(googleMapsNavigate(32.7312, -117.1538)).toContain('google.com/maps/dir/?api=1')
    expect(googleMapsNavigate(32.7312, -117.1538)).toContain('dir_action=navigate')
    expect(appleMapsNavigate(32.7312, -117.1538)).toContain('maps.apple.com/directions?destination=')
    expect(googleMapsNavigate(32.7312, -117.1538)).not.toMatch(/key=/)
  })
})
