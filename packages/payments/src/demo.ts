import { createTestClock } from './clock.js'
import { createPaymentsEngine, type PaymentsEngine } from './engine.js'
import { createFakePaymentProvider } from './fake-provider.js'
import type { PayeeRef } from './types.js'

export const DEMO_DRIVER: PayeeRef = { kind: 'driver', id: 'demo-driver' }
export const DEMO_FLEET: PayeeRef = { kind: 'fleet', id: 'demo-fleet' }

export interface DemoPayoutView {
  pendingCents: number
  availableCents: number
  paidCents: number
  holdDays: number
  operatorFeeNote: string
  history: {
    id: string
    when: string
    amountCents: number
    feeCents: number
    netCents: number
    speed: 'standard' | 'instant'
    status: string
  }[]
  instantEnabled: boolean
  instantFeeCents: number | null
  instantNetCents: number | null
}

/** Seeded demo ledger. Fake trips, no real money. Clock starts after one hold has released. */
export async function createDemoPayments(): Promise<PaymentsEngine> {
  const clock = createTestClock('2026-12-20T18:00:00Z')
  const engine = createPaymentsEngine({
    clock,
    provider: createFakePaymentProvider(),
    holdDays: 3,
  })
  await engine.settleTrip({
    tripId: 'trip-released',
    riderId: 'rider-alex',
    payee: DEMO_DRIVER,
    collectedCents: 2500,
    operatorFeeCents: 250,
    pickupLabel: 'Little Italy',
    dropoffLabel: 'Airport',
    idempotencyKey: 'demo-trip-released',
  })
  clock.advanceDays(3)
  await engine.releaseDueHolds()
  await engine.payout({
    payee: DEMO_DRIVER,
    amountCents: 2250,
    speed: 'standard',
    idempotencyKey: 'demo-payout-1',
  })
  await engine.settleTrip({
    tripId: 'trip-available',
    riderId: 'rider-jamie',
    payee: DEMO_DRIVER,
    collectedCents: 2100,
    operatorFeeCents: 240,
    pickupLabel: 'Hillcrest',
    dropoffLabel: 'La Jolla',
    idempotencyKey: 'demo-trip-available',
  })
  clock.advanceDays(3)
  await engine.releaseDueHolds()
  await engine.settleTrip({
    tripId: 'trip-pending',
    riderId: 'rider-sam',
    payee: DEMO_DRIVER,
    collectedCents: 2480,
    operatorFeeCents: 240,
    pickupLabel: 'North Park',
    dropoffLabel: 'Balboa Park',
    idempotencyKey: 'demo-trip-pending',
  })
  await engine.settleTrip({
    tripId: 'trip-fleet',
    riderId: 'rider-alex',
    payee: DEMO_FLEET,
    collectedCents: 1800,
    operatorFeeCents: 80,
    pickupLabel: 'Downtown',
    dropoffLabel: 'Old Town',
    idempotencyKey: 'demo-trip-fleet',
  })
  engine.openDispute({ tripId: 'trip-fleet', amountCents: 1800, kind: 'chargeback' })
  return engine
}

export function demoDriverPayoutView(engine: PaymentsEngine): DemoPayoutView {
  const balance = engine.balance(DEMO_DRIVER)
  const history = engine.payoutHistory(DEMO_DRIVER).map((row) => ({
    id: row.id,
    when: row.createdAt.slice(0, 10),
    amountCents: row.amountCents,
    feeCents: row.feeCents,
    netCents: row.netCents,
    speed: row.speed,
    status: row.status,
  }))
  let instantFeeCents: number | null = null
  let instantNetCents: number | null = null
  if (balance.availableCents > 0) {
    const quote = engine.quotePayout(DEMO_DRIVER, balance.availableCents, 'standard')
    instantFeeCents = quote.payeeFeeCents
    try {
      engine.setInstantPayout(DEMO_DRIVER, true)
      const instant = engine.quotePayout(DEMO_DRIVER, balance.availableCents, 'instant')
      instantFeeCents = instant.payeeFeeCents
      instantNetCents = instant.netCents
    } catch {
      instantFeeCents = null
    } finally {
      engine.setInstantPayout(DEMO_DRIVER, false)
    }
  }
  return {
    pendingCents: balance.pendingCents,
    availableCents: balance.availableCents,
    paidCents: balance.paidCents,
    holdDays: engine.holdDays,
    operatorFeeNote: 'The operator fee and your share are separate. A standard payout costs you nothing.',
    history,
    instantEnabled: engine.instantPayoutEnabled(DEMO_DRIVER),
    instantFeeCents,
    instantNetCents,
  }
}
