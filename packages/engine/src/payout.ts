import { DEFAULT_ENGINE_CONFIG, type PayoutTiming } from './config.js'
import { EngineError } from './errors.js'

export type PayeeKind = 'driver' | 'fleet'

/**
 * What the operator collects, what it keeps, and what it pays out.
 * Money is integer cents.
 * `payout` is the operator's driver payout timing. A fleet uses that same setting.
 */
export interface FareCollection {
  collectedCents: number
  operatorFeeCents: number
  payeeCents: number
  payee: PayeeKind
  payout: PayoutTiming
}

export interface BreakdownBill {
  /** The rider pays nothing for the trip that broke down. */
  riderChargeCents: 0
  /** The original trip pays the fleet nothing. */
  originalPayeeCents: 0
  /** The replacement fare, recorded against the fleet whose car broke down. */
  fleetReplacementCents: number
}

function wholeCents(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new EngineError('BAD_AMOUNT', `${name} must be a non-negative integer number of cents`)
  }
}

/**
 * The operator collects the fare, keeps the operator fee, and pays the rest
 * to the driver or the fleet. A self-driving trip uses the self-driving fee.
 * The payout timing is the driver setting. A fleet does not have its own.
 */
export function collectFare(input: {
  collectedCents: number
  operatorFeeCents: number
  payee: PayeeKind
  payoutTiming?: PayoutTiming
}): FareCollection {
  wholeCents(input.collectedCents, 'collectedCents')
  wholeCents(input.operatorFeeCents, 'operatorFeeCents')
  if (input.operatorFeeCents > input.collectedCents) {
    throw new EngineError('FEE_ABOVE_FARE', 'the operator fee cannot be larger than the collected fare')
  }
  return {
    collectedCents: input.collectedCents,
    operatorFeeCents: input.operatorFeeCents,
    payeeCents: input.collectedCents - input.operatorFeeCents,
    payee: input.payee,
    payout: input.payoutTiming ?? DEFAULT_ENGINE_CONFIG.payoutTiming,
  }
}

/** A self-driving breakdown. The rider is not charged. The fleet owes the replacement fare. */
export function billBreakdown(replacementCents: number): BreakdownBill {
  wholeCents(replacementCents, 'replacementCents')
  return {
    riderChargeCents: 0,
    originalPayeeCents: 0,
    fleetReplacementCents: replacementCents,
  }
}
