import { describe, expect, it } from 'vitest'
import { demoDriverPayouts } from './payouts'

describe('demo driver payouts', () => {
  it('derives the trip-earnings total from the same pending, available, and paid shares', () => {
    expect(demoDriverPayouts.pendingCents + demoDriverPayouts.availableCents + demoDriverPayouts.paidCents).toBe(
      demoDriverPayouts.tripEarningsCents,
    )
    expect(demoDriverPayouts.trips.reduce((sum, row) => sum + row.cents, 0)).toBe(demoDriverPayouts.tripEarningsCents)
    expect(demoDriverPayouts.tripEarningsCents).toBe(6350)
  })
})
