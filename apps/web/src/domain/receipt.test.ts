import { describe, expect, it } from 'vitest'
import { historyReceipts } from '../data/mock/receipts'
import { buildReceipt, chargedCents, expectedChargedCents, receiptBalances, receiptSplit } from './receipt'

describe('receipt cents', () => {
  it('balances every sample receipt to the cent, including tip', () => {
    for (const receipt of historyReceipts) {
      expect(receiptBalances(receipt)).toBe(true)
      expect(chargedCents(receipt)).toBe(expectedChargedCents(receipt))
    }
  })

  it('shows the hold release, high-demand adjustment, card processing, and tip', () => {
    const airport = historyReceipts[0]
    expect(airport.holdReleaseCents).toBe(380)
    expect(airport.tipCents).toBe(250)
    expect(chargedCents(airport)).toBe(2810)
    expect(airport.driverLines.map((line) => line.label)).toEqual([
      'Per-minute',
      'Per-mile',
      'Pickup drive',
      'Return charge earned',
      'High-demand adjustment',
    ])
    expect(airport.operatorLines.map((line) => line.label)).toContain('Card processing')
    const split = receiptSplit(airport)
    expect(split.driverShareCents + split.operatorFeeCents).toBe(split.fareCents)
    expect(split.operatorFeeBps + split.driverShareBps).toBe(10_000)
  })

  it('rejects a receipt that does not add up', () => {
    const broken = {
      ...historyReceipts[1],
      id: 'broken',
      quotedTotalCents: historyReceipts[1].quotedTotalCents + 3,
    }
    expect(receiptBalances(broken)).toBe(false)
    expect(() => buildReceipt(broken)).toThrow(/off by/)
  })

  it('accepts a wait line when the cents still balance', () => {
    const base = historyReceipts[2]
    const withWait = buildReceipt({
      ...base,
      id: 'with-wait',
      quotedTotalCents: base.quotedTotalCents + 75,
      driverLines: [...base.driverLines, { label: 'Wait', amountCents: 75 }],
    })
    expect(receiptBalances(withWait)).toBe(true)
  })
})
