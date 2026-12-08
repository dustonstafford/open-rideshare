import { describe, expect, it } from 'vitest'
import { emergencyText, smsHref } from './emergency'

describe('emergency alert', () => {
  it('includes the driver, car, plate, route, and live location', () => {
    const text = emergencyText({
      driverName: 'Jordan',
      car: 'Honda Civic',
      plate: '8NXR241',
      pickupLabel: 'Little Italy',
      dropoffLabel: 'Balboa Park',
      latitude: 32.7234,
      longitude: -117.1687,
      phoneSharing: true,
    })
    expect(text).toContain('Jordan')
    expect(text).toContain('Honda Civic')
    expect(text).toContain('8NXR241')
    expect(text).toContain('Little Italy to Balboa Park')
    expect(text).toContain('32.72340')
    expect(text).toContain('Rider phone location')
  })

  it('builds an SMS link for the emergency contact', () => {
    expect(smsHref('(619) 555-0100', 'Emergency alert')).toContain('sms:6195550100?body=')
  })
})
