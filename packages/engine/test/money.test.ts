import { describe, expect, it } from 'vitest'
import { EXAMPLE_STRIPE_US_CARD_PROCESSING } from '../src/config.js'
import { grossUp, metersToMilliMiles, roundDivHalfAway } from '../src/money.js'

describe('rounding', () => {
  it('rounds a tie away from zero', () => {
    expect(roundDivHalfAway(1n, 2n)).toBe(1n)
    expect(roundDivHalfAway(3n, 2n)).toBe(2n)
    expect(roundDivHalfAway(-1n, 2n)).toBe(-1n)
    expect(roundDivHalfAway(1n, -2n)).toBe(-1n)
  })

  it('converts an international mile', () => {
    expect(metersToMilliMiles(1609)).toBe(1000)
  })
})

describe('card gross-up', () => {
  const card = EXAMPLE_STRIPE_US_CARD_PROCESSING

  function fee(total: number): number {
    const variable = Number(roundDivHalfAway(BigInt(total) * BigInt(card.ppm), 1_000_000n))
    return variable + card.fixedCents
  }

  it('covers a $10 fare, a $25 fare, and a $1 fare', () => {
    for (const [pre, total] of [
      [1000, 1061],
      [2500, 2606],
      [100, 134],
    ] as const) {
      const result = grossUp({
        preFeeCents: pre,
        parts: [{ id: 'card-processing', ppm: card.ppm, fixedCents: card.fixedCents }],
      })
      expect(result.totalCents).toBe(total)
      expect(result.totalCents - fee(result.totalCents)).toBeGreaterThanOrEqual(pre)
      expect(result.totalCents - 1 - fee(result.totalCents - 1)).toBeLessThan(pre)
      expect(result.fees[0]?.cents).toBe(result.totalCents - pre)
    }
  })

  it('charges nothing on a zero pre-fee amount', () => {
    const result = grossUp({
      preFeeCents: 0,
      parts: [{ id: 'card-processing', ppm: card.ppm, fixedCents: card.fixedCents }],
    })
    expect(result).toEqual({ totalCents: 0, fees: [{ id: 'card-processing', cents: 0 }] })
  })

  it('covers a small fare split across card processing and a percentage fee', () => {
    const result = grossUp({
      preFeeCents: 50,
      parts: [
        { id: 'card-processing', ppm: card.ppm, fixedCents: card.fixedCents },
        { id: 'pct', ppm: 10_000, fixedCents: 0 },
      ],
    })
    expect(result.totalCents).toBe(83)
    expect(result.fees.find((fee) => fee.id === 'card-processing')?.cents).toBe(32)
    expect(result.fees.find((fee) => fee.id === 'pct')?.cents).toBe(1)
    expect(result.fees.every((fee) => fee.cents >= 0)).toBe(true)
    expect(result.totalCents - result.fees.reduce((sum, fee) => sum + fee.cents, 0)).toBe(50)
  })
})
