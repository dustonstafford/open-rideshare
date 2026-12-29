import { PaymentsError } from './errors.js'
import { assertSignedCents } from './money.js'
import type { LedgerLine, LedgerTransaction } from './types.js'

export function accountId(kind: string, payeeKind?: string, payeeId?: string): string {
  if (!payeeKind || !payeeId) return kind
  return `${kind}:${payeeKind}:${payeeId}`
}

export function sumLines(lines: readonly LedgerLine[]): number {
  return lines.reduce((total, line) => total + line.amountCents, 0)
}

export function assertBalanced(lines: readonly LedgerLine[]): void {
  if (lines.length < 2) {
    throw new PaymentsError('UNBALANCED', 'a ledger transaction needs at least two lines')
  }
  for (const line of lines) {
    if (!line.account.trim()) throw new PaymentsError('BAD_ACCOUNT', 'a ledger line needs an account')
    assertSignedCents(line.amountCents, `line ${line.account}`)
  }
  if (sumLines(lines) !== 0) {
    throw new PaymentsError('UNBALANCED', 'ledger lines must sum to zero')
  }
}

/**
 * Append-only double-entry journal. A retry with the same idempotency key
 * returns the original transaction and does not post a second one.
 */
export class Ledger {
  private readonly transactions: LedgerTransaction[] = []
  private readonly byKey = new Map<string, LedgerTransaction>()
  private seq = 0

  post(input: {
    idempotencyKey: string
    kind: string
    occurredAt: Date
    memo: string
    lines: LedgerLine[]
  }): LedgerTransaction {
    const existing = this.byKey.get(input.idempotencyKey)
    if (existing) return existing
    if (!input.idempotencyKey.trim()) {
      throw new PaymentsError('BAD_KEY', 'idempotency key is required')
    }
    assertBalanced(input.lines)
    this.seq += 1
    const tx: LedgerTransaction = {
      id: `ltx_${this.seq}`,
      idempotencyKey: input.idempotencyKey,
      kind: input.kind,
      occurredAt: input.occurredAt.toISOString(),
      memo: input.memo,
      lines: input.lines.map((line) => ({ ...line })),
    }
    this.transactions.push(tx)
    this.byKey.set(input.idempotencyKey, tx)
    return tx
  }

  /** Signed sum. Debits positive. A credit balance is negative. */
  signedBalance(account: string): number {
    let total = 0
    for (const tx of this.transactions) {
      for (const line of tx.lines) {
        if (line.account === account) total += line.amountCents
      }
    }
    return total
  }

  /** Credit-normal balance, the amount a payee is owed on that account. */
  creditBalance(account: string): number {
    const value = -this.signedBalance(account)
    return value === 0 ? 0 : value
  }

  all(): readonly LedgerTransaction[] {
    return this.transactions
  }

  findByKey(idempotencyKey: string): LedgerTransaction | undefined {
    return this.byKey.get(idempotencyKey)
  }
}
