import { describe, expect, it } from 'vitest'
import { demoDriverRecommendation, formatDriveEstimate } from './positioning'
import { googleMapsNavigate } from './navigation'

describe('driver positioning advice', () => {
  it('recommends a nearby demand zone and stays optional', () => {
    const recommendation = demoDriverRecommendation()
    expect(recommendation).not.toBeNull()
    expect(recommendation?.advisory).toBe(true)
    expect(recommendation?.advisoryMessage).toMatch(/^Higher likelihood of getting a ride near /)
    expect(googleMapsNavigate(recommendation!.targetLocation.lat, recommendation!.targetLocation.lng)).toContain(
      'google.com/maps/dir/?api=1',
    )
    expect(formatDriveEstimate(recommendation!.travelSeconds, recommendation!.milliMiles)).toMatch(/min · /)
  })

  it('does not re-offer a dismissed zone and applies no penalty state', () => {
    const first = demoDriverRecommendation()
    expect(first).not.toBeNull()
    const afterDismiss = demoDriverRecommendation([first!.targetZoneId])
    expect(afterDismiss?.targetZoneId).not.toBe(first!.targetZoneId)
  })
})
