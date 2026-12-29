import { describe, expect, it } from 'vitest'
import { formatBps, formatCents, formatDiscount, formatRateMicrocents, parseCents, parsePercentToPpm, parseRateMicrocents, sumCents } from './money'

describe('money', () => {
  it('formats exact cents', () => {
    expect(formatCents(0)).toBe('$0.00')
    expect(formatCents(1)).toBe('$0.01')
    expect(formatCents(105)).toBe('$1.05')
    expect(formatCents(2360)).toBe('$23.60')
  })

  it('formats a discount with a leading minus', () => {
    expect(formatDiscount(380)).toBe('−$3.80')
  })

  it('formats a fee share from basis points', () => {
    expect(formatBps(0)).toBe('0.0%')
    expect(formatBps(652)).toBe('6.5%')
    expect(formatBps(10_000)).toBe('100.0%')
  })

  it('sums cents without rounding slack', () => {
    expect(sumCents([840, 756, 318, 126, 186, 94, 40])).toBe(2360)
  })

  it('parses blank money as zero and keeps a rate exact to one microcent', () => {
    expect(parseCents('')).toBe(0)
    expect(parseCents('4.50')).toBe(450)
    expect(parseCents('4.501')).toBeNull()
    expect(parseRateMicrocents('0.418333')).toBe(41_833_300)
    expect(parsePercentToPpm('15.3')).toBe(153_000)
    expect(formatRateMicrocents(41_833_334)).toBe('$0.418')
    expect(formatRateMicrocents(45_000_000)).toBe('$0.450')
  })
})
