import { ProtocolError } from './errors.js'

export function assertCents(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new ProtocolError('BAD_MONEY', `${name} must be a non-negative integer number of cents`)
  }
}

/** Share of the fare in basis points. 10_000 bps = 100%. */
export function shareBps(partCents: number, totalCents: number): number {
  assertCents(partCents, 'partCents')
  assertCents(totalCents, 'totalCents')
  if (totalCents === 0) return 0
  if (partCents > totalCents) {
    throw new ProtocolError('BAD_MONEY', 'A share cannot exceed the total')
  }
  return Math.round((partCents * 10_000) / totalCents)
}

export interface FeeSplit {
  priceCents: number
  operatorFeeCents: number
  driverShareCents: number
  operatorFeeBps: number
  driverShareBps: number
}

/**
 * The rider price is the driver share plus the operator fee.
 * Tips are not part of this split. There is no leftover cent.
 */
export function feeSplit(driverShareCents: number, operatorFeeCents: number): FeeSplit {
  assertCents(driverShareCents, 'driverShareCents')
  assertCents(operatorFeeCents, 'operatorFeeCents')
  const priceCents = driverShareCents + operatorFeeCents
  const operatorFeeBps = shareBps(operatorFeeCents, priceCents)
  const driverShareBps = priceCents === 0 ? 0 : 10_000 - operatorFeeBps
  return { priceCents, operatorFeeCents, driverShareCents, operatorFeeBps, driverShareBps }
}

export function splitBalances(split: FeeSplit): boolean {
  return (
    split.priceCents === split.driverShareCents + split.operatorFeeCents &&
    (split.priceCents === 0 || split.operatorFeeBps + split.driverShareBps === 10_000)
  )
}
