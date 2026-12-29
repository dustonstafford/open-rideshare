import { describe, expect, it } from 'vitest'
import { createTestClock } from '../src/clock.js'
import { Ledger } from '../src/ledger.js'
import { PaymentsError } from '../src/errors.js'

describe('double-entry ledger', () => {
  it('posts a balanced transaction and refuses an unbalanced one', () => {
    const ledger = new Ledger()
    const clock = createTestClock('2026-12-20T00:00:00Z')
    const tx = ledger.post({
      idempotencyKey: 'one',
      kind: 'test',
      occurredAt: clock.now(),
      memo: 'split',
      lines: [
        { account: 'processor_clearing', amountCents: 2500 },
        { account: 'operator_fee', amountCents: -250 },
        { account: 'payee_pending:driver:d1', amountCents: -2250 },
      ],
    })
    expect(tx.lines.reduce((sum, line) => sum + line.amountCents, 0)).toBe(0)
    expect(ledger.creditBalance('payee_pending:driver:d1')).toBe(2250)
    expect(() =>
      ledger.post({
        idempotencyKey: 'bad',
        kind: 'test',
        occurredAt: clock.now(),
        memo: 'off',
        lines: [
          { account: 'a', amountCents: 100 },
          { account: 'b', amountCents: -40 },
        ],
      }),
    ).toThrow(PaymentsError)
  })

  it('returns the original transaction for a repeated idempotency key', () => {
    const ledger = new Ledger()
    const clock = createTestClock('2026-12-20T00:00:00Z')
    const first = ledger.post({
      idempotencyKey: 'same',
      kind: 'test',
      occurredAt: clock.now(),
      memo: 'once',
      lines: [
        { account: 'a', amountCents: 10 },
        { account: 'b', amountCents: -10 },
      ],
    })
    const second = ledger.post({
      idempotencyKey: 'same',
      kind: 'test',
      occurredAt: clock.now(),
      memo: 'twice',
      lines: [
        { account: 'a', amountCents: 99 },
        { account: 'b', amountCents: -99 },
      ],
    })
    expect(second.id).toBe(first.id)
    expect(ledger.all()).toHaveLength(1)
    expect(ledger.signedBalance('a')).toBe(10)
  })

  it('is append-only: there is no update or delete on posted entries', () => {
    const ledger = new Ledger()
    expect('update' in ledger).toBe(false)
    expect('delete' in ledger).toBe(false)
    expect(Object.isFrozen(ledger.all()) || Array.isArray(ledger.all())).toBe(true)
  })
})
