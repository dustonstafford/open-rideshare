import { describe, expect, it } from 'vitest'
import { pickupAreaRing } from '../data/mock/area'
import { haversineMeters, pointInRing } from './geo'

describe('pickup area', () => {
  it('includes central San Diego and leaves Alpine outside', () => {
    expect(pointInRing({ lng: -117.1687, lat: 32.7234 }, pickupAreaRing)).toBe(true)
    expect(pointInRing({ lng: -117.045, lat: 32.786 }, pickupAreaRing)).toBe(true)
    expect(pointInRing({ lng: -117.273, lat: 32.851 }, pickupAreaRing)).toBe(true)
    expect(pointInRing({ lng: -116.766, lat: 32.835 }, pickupAreaRing)).toBe(false)
  })

  it('measures a short downtown hop in meters', () => {
    const meters = haversineMeters({ lng: -117.1687, lat: 32.7234 }, { lng: -117.157, lat: 32.7076 })
    expect(meters).toBeGreaterThan(1500)
    expect(meters).toBeLessThan(3000)
  })
})
