import { describe, expect, it } from 'vitest'
import { createDemoPayments, demoDriverPayoutView } from '../src/demo.js'

describe('demo ledger', () => {
  it('shows pending and available balances and a payout history', async () => {
    const engine = await createDemoPayments()
    const view = demoDriverPayoutView(engine)
    expect(view.pendingCents).toBeGreaterThan(0)
    expect(view.availableCents).toBeGreaterThan(0)
    expect(view.history.length).toBeGreaterThan(0)
    expect(view.history[0]?.feeCents).toBe(0)
    expect(view.holdDays).toBe(3)
  })
})
