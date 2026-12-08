import { describe, expect, it } from 'vitest'
import { askedDriversCopy, formatRemaining, standbyTitle } from './standby'

describe('standby copy', () => {
  it('uses the operator window length', () => {
    expect(standbyTitle(30)).toBe('Wait 30 seconds for more drivers')
    expect(standbyTitle(45)).toBe('Wait 45 seconds for more drivers')
    expect(standbyTitle(1)).toBe('Wait 1 second for more drivers')
  })

  it('hides a count that would point at one driver', () => {
    expect(askedDriversCopy(0)).toBe('Looking for nearby drivers')
    expect(askedDriversCopy(1)).toBe('Asked nearby drivers')
    expect(askedDriversCopy(1)).not.toContain('1')
    expect(askedDriversCopy(4)).toBe('Asked 4 nearby drivers')
  })

  it('formats the countdown', () => {
    expect(formatRemaining(30)).toBe('0:30')
    expect(formatRemaining(75)).toBe('1:15')
  })
})
