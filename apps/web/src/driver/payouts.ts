import { quotePayoutFee } from '@open-rideshare/payments/browser'

export interface PayoutHistoryRow {
  id: string
  when: string
  amountCents: number
  feeCents: number
  netCents: number
  speed: 'standard' | 'instant'
  status: string
}

export interface DriverDisputeRow {
  id: string
  status: string
  finding: string | null
  reason: string | null
}

export interface DriverPayoutView {
  tripEarningsCents: number
  pendingCents: number
  availableCents: number
  paidCents: number
  holdDays: number
  pendingTrip: {
    route: string
    operatorFeeCents: number
    driverShareCents: number
  } | null
  trips: { id: string; when: string; route: string; cents: number }[]
  history: PayoutHistoryRow[]
  disputes: DriverDisputeRow[]
  source: 'demo' | 'live'
}

/**
 * One demo ledger. Trip shares are 2250 paid, 1860 available, and 2240 pending.
 * The trip-earnings total is those three shares. Fake trips, no real money.
 */
export const demoDriverPayouts: DriverPayoutView = {
  tripEarningsCents: 6350,
  pendingCents: 2240,
  availableCents: 1860,
  paidCents: 2250,
  holdDays: 3,
  pendingTrip: {
    route: 'North Park to Balboa Park',
    operatorFeeCents: 240,
    driverShareCents: 2240,
  },
  trips: [
    { id: 'trip-released', when: 'Dec 20', route: 'Little Italy to Airport', cents: 2250 },
    { id: 'trip-available', when: 'Dec 23', route: 'Hillcrest to La Jolla', cents: 1860 },
    { id: 'trip-pending', when: 'Dec 26', route: 'North Park to Balboa Park', cents: 2240 },
  ],
  history: [
    {
      id: 'pay-demo-1',
      when: 'Dec 23',
      amountCents: 2250,
      feeCents: 0,
      netCents: 2250,
      speed: 'standard',
      status: 'paid',
    },
  ],
  disputes: [
    {
      id: 'dsp-demo-1',
      status: 'decided',
      finding: 'payee_at_fault',
      reason: 'Demo finding. The trip log does not match the route.',
    },
  ],
  source: 'demo',
}

export const emptyDriverPayouts: DriverPayoutView = {
  tripEarningsCents: 0,
  pendingCents: 0,
  availableCents: 0,
  paidCents: 0,
  holdDays: 3,
  pendingTrip: null,
  trips: [],
  history: [],
  disputes: [],
  source: 'live',
}

export function instantQuote(amountCents: number) {
  return quotePayoutFee(amountCents, 'instant')
}
