import { describe, expect, it } from 'vitest'
import { formatCents, formatDiscount, sumCents } from './money'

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

  it('sums cents without rounding slack', () => {
    expect(sumCents([840, 756, 318, 126, 186, 94, 40])).toBe(2360)
  })
})
