/** Browser-safe exports. No Node crypto and no processor secrets. */
export {
  EXAMPLE_INSTANT_PAYOUT_FEE,
  EXAMPLE_STANDARD_PAYOUT_FEE,
  instantPayoutFeeCents,
  quotePayoutFee,
  standardPayoutOverheadCents,
} from './fees.js'
export type { PayoutFeeQuote, PayoutSpeed } from './fees.js'
