import { describe, expect, it } from 'vitest'
import { agreeToDriverlessRide, consentBlocksBooking, hasDriverlessConsent } from './driverlessConsent'

describe('driverless consent', () => {
  const agreed = agreeToDriverlessRide(new Date('2026-12-15T12:00:00.000Z'))

  it('stores the time of the agree tap and blocks a self-driving booking until then', () => {
    expect(agreed.agreedAt).toBe('2026-12-15T12:00:00.000Z')
    expect(hasDriverlessConsent(null)).toBe(false)
    expect(hasDriverlessConsent({ agreedAt: 'not-a-time' })).toBe(false)
    expect(consentBlocksBooking('autonomous', null)).toBe(true)
    expect(consentBlocksBooking('autonomous', agreed)).toBe(false)
    expect(consentBlocksBooking('human', null)).toBe(false)
    expect(consentBlocksBooking(undefined, null)).toBe(false)
  })
})
