import { quotePayoutFee } from '@open-rideshare/payments/browser'

/** Demo payout snapshot. Fake trips, no real money. Matches the payments engine demo seed. */
export const samplePayouts = {
  pendingCents: 2240,
  availableCents: 1860,
  paidCents: 2250,
  holdDays: 3,
  pendingTrip: {
    route: 'North Park to Balboa Park',
    collectedCents: 2480,
    operatorFeeCents: 240,
    driverShareCents: 2240,
  },
  history: [
    {
      id: 'pay-demo-1',
      when: 'Dec 23',
      amountCents: 2250,
      feeCents: 0,
      netCents: 2250,
      speed: 'standard' as const,
      status: 'paid',
    },
  ],
}

export function instantQuote(amountCents: number) {
  return quotePayoutFee(amountCents, 'instant')
}
