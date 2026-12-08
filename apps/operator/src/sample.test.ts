import { describe, expect, it } from 'vitest'
import { signals, signalsStayAggregate } from './sample'

describe('operator signals', () => {
  it('stays aggregate: area buckets of 5 or more, no person and no trail', () => {
    expect(signalsStayAggregate(signals)).toBe(true)
    expect(signals.areas.map((area) => area.area)).toEqual(['Hillcrest', 'North Park', 'Ocean Beach'])
    expect(signals.declines).toBeGreaterThan(0)
  })
})
