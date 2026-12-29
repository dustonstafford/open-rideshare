import { describe, expect, it } from 'vitest'
import { createTestClock } from '../src/clock.js'
import { createPaymentsEngine } from '../src/engine.js'
import { createFakePaymentProvider } from '../src/fake-provider.js'
import { quotePayoutFee } from '../src/fees.js'
import type { PayeeRef } from '../src/types.js'

const driver: PayeeRef = { kind: 'driver', id: 'driver-1' }
const fleet: PayeeRef = { kind: 'fleet', id: 'fleet-1' }

function setup(holdDays = 3) {
  const clock = createTestClock('2026-12-20T12:00:00Z')
  const provider = createFakePaymentProvider()
  const engine = createPaymentsEngine({ clock, provider, holdDays })
  return { clock, provider, engine }
}

describe('trip settlement and holds', () => {
  it('holds the driver share for 3 days by default and releases on the test clock', async () => {
    const { clock, engine, provider } = setup()
    await engine.settleTrip({
      tripId: 't1',
      riderId: 'r1',
      payee: driver,
      collectedCents: 2500,
      operatorFeeCents: 250,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 'settle-1',
    })
    expect(engine.balance(driver)).toMatchObject({ pendingCents: 2250, availableCents: 0 })
    expect(provider.transfers).toHaveLength(0)
    clock.advanceDays(2)
    expect(await engine.releaseDueHolds()).toHaveLength(0)
    clock.advanceDays(1)
    expect(await engine.releaseDueHolds()).toHaveLength(1)
    expect(provider.transfers).toHaveLength(1)
    expect(provider.transfers[0]?.transferGroup).toBe('t1')
    expect(provider.transfers[0]?.sourceTransaction).toMatch(/^ch_fake_/)
    expect(engine.balance(driver)).toMatchObject({ pendingCents: 0, availableCents: 2250 })
  })

  it('lets the operator change the hold length', async () => {
    const { clock, engine } = setup()
    engine.setHoldDays(1)
    await engine.settleTrip({
      tripId: 't1',
      riderId: 'r1',
      payee: driver,
      collectedCents: 1000,
      operatorFeeCents: 100,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 'settle-hold',
    })
    clock.advanceDays(1)
    await engine.releaseDueHolds()
    expect(engine.balance(driver).availableCents).toBe(900)
  })

  it('pays a fleet the same way as a driver, on its own connected account', async () => {
    const { engine } = setup()
    await engine.settleTrip({
      tripId: 'human',
      riderId: 'r1',
      payee: driver,
      collectedCents: 2000,
      operatorFeeCents: 200,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 'human',
    })
    await engine.settleTrip({
      tripId: 'av',
      riderId: 'r1',
      payee: fleet,
      collectedCents: 2000,
      operatorFeeCents: 80,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 'av',
    })
    expect(engine.balance(driver).pendingCents).toBe(1800)
    expect(engine.balance(fleet).pendingCents).toBe(1920)
    const accounts = engine.snapshot().accounts
    expect(accounts).toHaveLength(2)
    expect(accounts[0]?.providerAccountId).not.toBe(accounts[1]?.providerAccountId)
  })

  it('is idempotent for the same trip settlement key', async () => {
    const { engine, provider } = setup()
    const input = {
      tripId: 't1',
      riderId: 'r1',
      payee: driver,
      collectedCents: 1500,
      operatorFeeCents: 100,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 'same-settle',
    }
    const first = await engine.settleTrip(input)
    const second = await engine.settleTrip(input)
    expect(second.id).toBe(first.id)
    expect(provider.charges).toHaveLength(1)
    expect(engine.snapshot().tripPayments).toHaveLength(1)
  })

  it('charges the rider nothing on an AV breakdown and bills the fleet for the replacement', async () => {
    const { engine } = setup()
    await engine.settleTrip({
      tripId: 'fleet-prior',
      riderId: 'r0',
      payee: fleet,
      collectedCents: 3000,
      operatorFeeCents: 100,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 'prior',
    })
    const result = await engine.settleBreakdown({
      originalTripId: 'broken',
      replacementTripId: 'replace',
      riderId: 'r1',
      fleet,
      replacementPayee: driver,
      replacementFareCents: 1800,
      replacementOperatorFeeCents: 150,
      pickupLabel: 'Curb',
      dropoffLabel: 'Home',
      idempotencyKey: 'break-1',
    })
    expect(result.original.riderChargeCents).toBe(0)
    expect(result.original.payeeCents).toBe(0)
    expect(result.replacement.riderChargeCents).toBe(0)
    expect(engine.balance(driver).pendingCents).toBe(1650)
    expect(engine.balance(fleet).pendingCents).toBe(1100)
    expect(engine.snapshot().audit.some((row) => row.action === 'breakdown.settled')).toBe(true)
  })
})

describe('refunds, chargebacks, and disputes', () => {
  it('deducts a refund from the held balance during the hold', async () => {
    const { engine } = setup()
    await engine.settleTrip({
      tripId: 't1',
      riderId: 'r1',
      payee: driver,
      collectedCents: 2500,
      operatorFeeCents: 250,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 's1',
    })
    const refund = await engine.refund({ tripId: 't1', amountCents: 1000, idempotencyKey: 'rf1' })
    expect(refund.fromHoldCents).toBe(1000)
    expect(refund.operatorLossCents).toBe(0)
    expect(engine.balance(driver).pendingCents).toBe(1250)
  })

  it('takes a refund from available funds after the hold and before payout', async () => {
    const { clock, engine, provider } = setup()
    await engine.settleTrip({
      tripId: 't1',
      riderId: 'r1',
      payee: driver,
      collectedCents: 2500,
      operatorFeeCents: 250,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 's1',
    })
    clock.advanceDays(3)
    await engine.releaseDueHolds()
    const refund = await engine.refund({ tripId: 't1', amountCents: 1000, idempotencyKey: 'rf-available' })
    expect(refund.fromHoldCents).toBe(0)
    expect(refund.fromAvailableCents).toBe(1000)
    expect(refund.operatorLossCents).toBe(0)
    expect(engine.balance(driver).availableCents).toBe(1250)
    expect(provider.reversals).toHaveLength(1)
    await expect(engine.refund({ tripId: 't1', amountCents: 2000, idempotencyKey: 'rf-too-much' })).rejects.toThrow(
      /cannot exceed the rider charge/,
    )
  })

  it('leaves the operator carrying a chargeback after payout by default', async () => {
    const { clock, engine } = setup()
    await engine.settleTrip({
      tripId: 't1',
      riderId: 'r1',
      payee: driver,
      collectedCents: 2500,
      operatorFeeCents: 250,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 's1',
    })
    clock.advanceDays(3)
    await engine.releaseDueHolds()
    await engine.payout({ payee: driver, amountCents: 2250, speed: 'standard', idempotencyKey: 'po1' })
    const chargeback = await engine.refund({
      tripId: 't1',
      amountCents: 2500,
      idempotencyKey: 'cb1',
      kind: 'chargeback',
    })
    expect(chargeback.fromHoldCents).toBe(0)
    expect(chargeback.operatorLossCents).toBe(2500)
    expect(engine.balance(driver).availableCents).toBe(0)
    expect(engine.ledger.signedBalance('operator_loss')).toBe(2500)
  })

  it('recovers from future earnings only after an appealable at-fault decision, without a negative balance', async () => {
    const { clock, engine } = setup()
    await engine.settleTrip({
      tripId: 't1',
      riderId: 'r1',
      payee: driver,
      collectedCents: 2500,
      operatorFeeCents: 250,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 's1',
    })
    clock.advanceDays(3)
    await engine.releaseDueHolds()
    await engine.payout({ payee: driver, amountCents: 2250, speed: 'standard', idempotencyKey: 'po1' })
    await engine.refund({ tripId: 't1', amountCents: 2500, idempotencyKey: 'cb1', kind: 'chargeback' })
    const dispute = engine.openDispute({ tripId: 't1', amountCents: 2500, kind: 'chargeback' })
    expect(() => engine.decideDispute({ disputeId: dispute.id, finding: 'payee_at_fault' })).toThrow(/written reason/)
    engine.decideDispute({
      disputeId: dispute.id,
      finding: 'payee_at_fault',
      reason: 'The trip log does not match the route.',
    })
    engine.appealDispute({ disputeId: dispute.id, note: 'GPS shows the trip finished.' })
    engine.decideDispute({
      disputeId: dispute.id,
      finding: 'payee_at_fault',
      reason: 'The appeal did not change the trip log.',
    })
    expect(engine.balance(driver).availableCents).toBe(0)
    expect(engine.balance(driver).recoveryDueCents).toBe(2500)
    await engine.settleTrip({
      tripId: 't2',
      riderId: 'r2',
      payee: driver,
      collectedCents: 1200,
      operatorFeeCents: 200,
      pickupLabel: 'C',
      dropoffLabel: 'D',
      idempotencyKey: 's2',
    })
    expect(engine.balance(driver).pendingCents).toBe(0)
    expect(engine.balance(driver).recoveryDueCents).toBe(1500)
    expect(engine.balance(driver).availableCents).toBeGreaterThanOrEqual(0)
    expect(engine.snapshot().audit.some((row) => row.action === 'dispute.appealed')).toBe(true)
  })

  it('does not recover when the operator bears the loss', async () => {
    const { clock, engine } = setup()
    await engine.settleTrip({
      tripId: 't1',
      riderId: 'r1',
      payee: driver,
      collectedCents: 1000,
      operatorFeeCents: 100,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 's1',
    })
    clock.advanceDays(3)
    await engine.releaseDueHolds()
    await engine.refund({ tripId: 't1', amountCents: 1000, idempotencyKey: 'rf' })
    const dispute = engine.openDispute({ tripId: 't1', amountCents: 1000, kind: 'refund' })
    engine.decideDispute({ disputeId: dispute.id, finding: 'operator_bears' })
    expect(engine.balance(driver).recoveryDueCents).toBe(0)
    expect(engine.balance(driver).availableCents).toBe(0)
  })
})

describe('payouts', () => {
  it('charges the driver nothing for a standard payout', async () => {
    const { clock, engine } = setup()
    await engine.settleTrip({
      tripId: 't1',
      riderId: 'r1',
      payee: driver,
      collectedCents: 2500,
      operatorFeeCents: 250,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 's1',
    })
    clock.advanceDays(3)
    await engine.releaseDueHolds()
    const quote = engine.quotePayout(driver, 2250, 'standard')
    expect(quote.payeeFeeCents).toBe(0)
    expect(quote.netCents).toBe(2250)
    const payout = await engine.payout({
      payee: driver,
      amountCents: 2250,
      speed: 'standard',
      idempotencyKey: 'po',
    })
    expect(payout.feeCents).toBe(0)
    expect(engine.balance(driver).availableCents).toBe(0)
    expect(engine.balance(driver).paidCents).toBe(2250)
  })

  it('keeps instant payout off until the driver picks it and requires the exact fee confirmation', async () => {
    const { clock, engine } = setup()
    await engine.settleTrip({
      tripId: 't1',
      riderId: 'r1',
      payee: driver,
      collectedCents: 2500,
      operatorFeeCents: 250,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 's1',
    })
    clock.advanceDays(3)
    await engine.releaseDueHolds()
    await expect(
      engine.payout({ payee: driver, amountCents: 2250, speed: 'instant', confirmInstantFeeCents: 50, idempotencyKey: 'i1' }),
    ).rejects.toThrow(/instant payout stays off/)
    engine.setInstantPayout(driver, true)
    const quote = quotePayoutFee(2250, 'instant')
    expect(quote.payeeFeeCents).toBeGreaterThan(0)
    await expect(
      engine.payout({
        payee: driver,
        amountCents: 2250,
        speed: 'instant',
        confirmInstantFeeCents: quote.payeeFeeCents + 1,
        idempotencyKey: 'i2',
      }),
    ).rejects.toThrow(/exact processor cost/)
    const paid = await engine.payout({
      payee: driver,
      amountCents: 2250,
      speed: 'instant',
      confirmInstantFeeCents: quote.payeeFeeCents,
      idempotencyKey: 'i3',
    })
    expect(paid.feeCents).toBe(quote.payeeFeeCents)
    expect(paid.netCents).toBe(2250 - quote.payeeFeeCents)
  })

  it('does not let instant payout skip an open dispute or the hold', async () => {
    const { engine } = setup()
    await engine.settleTrip({
      tripId: 't1',
      riderId: 'r1',
      payee: driver,
      collectedCents: 2500,
      operatorFeeCents: 250,
      pickupLabel: 'A',
      dropoffLabel: 'B',
      idempotencyKey: 's1',
    })
    engine.setInstantPayout(driver, true)
    await expect(
      engine.payout({ payee: driver, amountCents: 100, speed: 'instant', confirmInstantFeeCents: 50, idempotencyKey: 'early' }),
    ).rejects.toThrow(/available balance/)
    engine.openDispute({ tripId: 't1', amountCents: 2500, kind: 'chargeback' })
    await expect(
      engine.payout({ payee: driver, amountCents: 100, speed: 'standard', idempotencyKey: 'frozen' }),
    ).rejects.toThrow(/open dispute/)
  })

  it('refuses an adjustment that would push an unconsented negative balance', async () => {
    const { engine } = setup()
    expect(() =>
      engine.adjust({
        payee: driver,
        tripId: null,
        amountCents: -100,
        reason: 'correction',
        idempotencyKey: 'adj',
      }),
    ).toThrow(/negative balance/)
  })
})
