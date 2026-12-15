import { describe, expect, it } from 'vitest'
import { billBreakdown, collectFare } from '../src/payout.js'

describe('collectFare', () => {
  it('pays a driver the fare minus the operator fee when the rider payment succeeds', () => {
    expect(collectFare({ collectedCents: 2500, operatorFeeCents: 250, payee: 'driver' })).toEqual({
      collectedCents: 2500,
      operatorFeeCents: 250,
      payeeCents: 2250,
      payee: 'driver',
      payout: 'on_payment',
    })
  })

  it('pays a fleet the fare minus the self-driving operator fee', () => {
    expect(collectFare({ collectedCents: 2500, operatorFeeCents: 80, payee: 'fleet' })).toEqual({
      collectedCents: 2500,
      operatorFeeCents: 80,
      payeeCents: 2420,
      payee: 'fleet',
      payout: 'on_payment',
    })
  })

  it('pays the whole fare when the fee is zero', () => {
    expect(collectFare({ collectedCents: 1800, operatorFeeCents: 0, payee: 'fleet' }).payeeCents).toBe(1800)
  })

  it('rejects a fee larger than the fare and a non-integer amount', () => {
    expect(() => collectFare({ collectedCents: 100, operatorFeeCents: 101, payee: 'fleet' })).toThrow(/larger/)
    expect(() => collectFare({ collectedCents: 10.5, operatorFeeCents: 0, payee: 'driver' })).toThrow(/integer/)
  })
})

describe('billBreakdown', () => {
  it('charges the rider nothing and records the replacement against the fleet', () => {
    expect(billBreakdown(3200)).toEqual({
      riderChargeCents: 0,
      originalPayeeCents: 0,
      fleetReplacementCents: 3200,
    })
  })

  it('records zero when no replacement was available', () => {
    expect(billBreakdown(0).fleetReplacementCents).toBe(0)
  })
})
