import { describe, expect, it } from 'vitest'
import { EngineError } from '../src/errors.js'
import { operatorFeeCents, operatorTripFeeLine } from '../src/operatorFee.js'

describe('self-driving operator fee', () => {
  it('uses the human-trip amount until the operator sets a different one', () => {
    const shared = { humanCents: 250, autonomousCents: null as number | null }
    expect(operatorFeeCents(shared, 'human')).toBe(250)
    expect(operatorFeeCents(shared, 'autonomous')).toBe(250)
    expect(operatorFeeCents({ humanCents: 250, autonomousCents: 80 }, 'human')).toBe(250)
    expect(operatorFeeCents({ humanCents: 250, autonomousCents: 80 }, 'autonomous')).toBe(80)
    expect(operatorFeeCents({ humanCents: 250, autonomousCents: 0 }, 'autonomous')).toBe(0)
  })

  it('refuses a fee that is not integer cents', () => {
    expect(() => operatorFeeCents({ humanCents: 1.5, autonomousCents: null }, 'human')).toThrow(EngineError)
    expect(() => operatorFeeCents({ humanCents: 10, autonomousCents: -1 }, 'autonomous')).toThrow(EngineError)
  })

  it('builds a per-ride line only when the fee is above zero', () => {
    expect(operatorTripFeeLine(0, 'autonomous')).toBeNull()
    const line = operatorTripFeeLine(80, 'autonomous')
    expect(line?.cents).toBe(80)
    expect(line?.kind).toBe('per_ride')
    expect(line?.label).toBe('Self-driving operator fee')
  })
})
