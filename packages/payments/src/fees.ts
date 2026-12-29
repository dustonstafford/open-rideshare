import { assertCents, roundDivHalfAway } from './money.js'

/**
 * Stripe's published US Connect prices, checked 2026-12-08. Not a quote.
 * Platform-handles-pricing: 0.25% plus 25 cents per standard payout.
 * Instant Payouts to a debit card: 1%, minimum 50 cents. Also not a quote.
 */
export const EXAMPLE_STANDARD_PAYOUT_FEE = { bps: 25, fixedCents: 25 } as const
export const EXAMPLE_INSTANT_PAYOUT_FEE = { bps: 100, minimumCents: 50 } as const

export type PayoutSpeed = 'standard' | 'instant'

export interface PayoutFeeQuote {
  speed: PayoutSpeed
  amountCents: number
  /** Processor cost. Standard scheduled payouts charge the payee 0. */
  payeeFeeCents: number
  /** What the operator records as overhead inside the disclosed operator fee. */
  operatorOverheadCents: number
  netCents: number
  note: string
}

export function standardPayoutOverheadCents(amountCents: number): number {
  assertCents(amountCents, 'amountCents')
  return roundDivHalfAway(amountCents * EXAMPLE_STANDARD_PAYOUT_FEE.bps, 10_000) + EXAMPLE_STANDARD_PAYOUT_FEE.fixedCents
}

export function instantPayoutFeeCents(amountCents: number): number {
  assertCents(amountCents, 'amountCents', false)
  const percent = roundDivHalfAway(amountCents * EXAMPLE_INSTANT_PAYOUT_FEE.bps, 10_000)
  return Math.max(EXAMPLE_INSTANT_PAYOUT_FEE.minimumCents, percent)
}

export function quotePayoutFee(amountCents: number, speed: PayoutSpeed): PayoutFeeQuote {
  assertCents(amountCents, 'amountCents', false)
  if (speed === 'standard') {
    const overhead = standardPayoutOverheadCents(amountCents)
    return {
      speed,
      amountCents,
      payeeFeeCents: 0,
      operatorOverheadCents: overhead,
      netCents: amountCents,
      note: 'A standard scheduled payout costs the driver or fleet nothing. The processor cost stays inside the disclosed operator fee.',
    }
  }
  const fee = instantPayoutFeeCents(amountCents)
  if (fee >= amountCents) {
    throw new Error('instant payout fee cannot consume the whole amount')
  }
  return {
    speed,
    amountCents,
    payeeFeeCents: fee,
    operatorOverheadCents: 0,
    netCents: amountCents - fee,
    note: 'Instant payout is optional. The processor cost is shown before you confirm. The hold and any open dispute still apply.',
  }
}
