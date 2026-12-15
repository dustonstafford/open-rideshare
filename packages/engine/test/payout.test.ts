import { describe, expect, it } from 'vitest'
import { DEFAULT_ENGINE_CONFIG } from '../src/config.js'
import { billBreakdown, collectFare } from '../src/payout.js'

describe('collectFare', () => {
  it('pays a driver the fare minus the operator fee on the driver payout setting', () => {
    expect(collectFare({ collectedCents: 2500, operatorFeeCents: 250, payee: 'driver' })).toEqual({
      collectedCents: 2500,
      operatorFeeCents: 250,
      payeeCents: 2250,
      payee: 'driver',
      payout: 'daily_batch',
    })
  })

  it('pays a fleet the fare minus the self-driving operator fee on that same setting', () => {
    const timing = 'weekly_batch' as const
    const driver = collectFare({ collectedCents: 2500, operatorFeeCents: 250, payee: 'driver', payoutTiming: timing })
    const fleet = collectFare({ collectedCents: 2500, operatorFeeCents: 80, payee: 'fleet', payoutTiming: timing })
    expect(fleet).toEqual({
      collectedCents: 2500,
      operatorFeeCents: 80,
      payeeCents: 2420,
      payee: 'fleet',
      payout: timing,
    })
    expect(fleet.payout).toBe(driver.payout)
    expect(collectFare({ collectedCents: 2500, operatorFeeCents: 80, payee: 'fleet' }).payout).toBe(
      DEFAULT_ENGINE_CONFIG.payoutTiming,
    )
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
