import { describe, expect, it } from 'vitest'
import { MICROCENTS_PER_CENT } from '@open-rideshare/engine'
import { assertPublishableRates, microcentsFromCents } from './rates'

describe('published rates', () => {
  it('accepts a non-negative microcent pair from the engine', () => {
    expect(() =>
      assertPublishableRates({
        perMileMicrocents: 92 * MICROCENTS_PER_CENT,
        perMinuteMicrocents: 30 * MICROCENTS_PER_CENT,
        minimumFareCents: 500,
      }),
    ).not.toThrow()
  })

  it('rejects a negative rate', () => {
    expect(() =>
      assertPublishableRates({
        perMileMicrocents: -1,
        perMinuteMicrocents: 0,
        minimumFareCents: null,
      }),
    ).toThrow(/must be >= 0/)
  })

  it('turns whole cents into microcents', () => {
    expect(microcentsFromCents(92)).toBe(92 * MICROCENTS_PER_CENT)
    expect(() => microcentsFromCents(-1)).toThrow(/non-negative/)
  })
})
