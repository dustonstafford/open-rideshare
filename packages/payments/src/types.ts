export type PayeeKind = 'driver' | 'fleet'

export interface PayeeRef {
  kind: PayeeKind
  id: string
}

export type LedgerAccountKind =
  | 'processor_clearing'
  | 'rider_funds'
  | 'operator_fee'
  | 'operator_loss'
  | 'operator_payout_overhead'
  | 'payee_pending'
  | 'payee_available'
  | 'payee_paid'
  | 'fleet_replacement'

export interface LedgerLine {
  account: string
  /** Debit positive, credit negative. Integer cents. */
  amountCents: number
}

export interface LedgerTransaction {
  id: string
  idempotencyKey: string
  kind: string
  occurredAt: string
  memo: string
  lines: LedgerLine[]
}

export interface ChargeRecord {
  id: string
  tripId: string
  riderId: string
  amountCents: number
  processorChargeId: string
  idempotencyKey: string
  createdAt: string
}

export interface TripPaymentRecord {
  id: string
  tripId: string
  payee: PayeeRef
  collectedCents: number
  operatorFeeCents: number
  payeeCents: number
  riderChargeCents: number
  holdId: string | null
  paidOutCents: number
  processorChargeId: string
  processorTransferId: string | null
  idempotencyKey: string
  createdAt: string
}

export interface HoldRecord {
  id: string
  tripId: string
  payee: PayeeRef
  amountCents: number
  remainingCents: number
  releasedCents: number
  paidOutCents: number
  releaseAt: string
  releasedAt: string | null
  frozen: boolean
  createdAt: string
}

export interface BalanceSnapshot {
  payee: PayeeRef
  pendingCents: number
  availableCents: number
  paidCents: number
  recoveryDueCents: number
}

export type PayoutStatus = 'pending' | 'paid' | 'failed'

export interface PayoutRecord {
  id: string
  payee: PayeeRef
  amountCents: number
  feeCents: number
  netCents: number
  speed: 'standard' | 'instant'
  status: PayoutStatus
  processorPayoutId: string | null
  idempotencyKey: string
  createdAt: string
}

export interface RefundRecord {
  id: string
  tripId: string
  chargeId: string
  amountCents: number
  fromHoldCents: number
  fromAvailableCents: number
  operatorLossCents: number
  recoveredCents: number
  processorRefundId: string
  idempotencyKey: string
  createdAt: string
}

export type DisputeStatus = 'open' | 'decided' | 'appealed' | 'appeal_decided'
export type DisputeFinding = 'payee_at_fault' | 'operator_bears' | null

export interface DisputeRecord {
  id: string
  tripId: string
  payee: PayeeRef
  amountCents: number
  kind: 'refund' | 'chargeback'
  status: DisputeStatus
  finding: DisputeFinding
  appealNote: string | null
  createdAt: string
  decidedAt: string | null
}

export interface AdjustmentRecord {
  id: string
  payee: PayeeRef | null
  tripId: string | null
  amountCents: number
  reason: string
  idempotencyKey: string
  createdAt: string
}

export interface AuditRecord {
  id: string
  at: string
  action: string
  detail: Record<string, unknown>
}

export interface TripRecord {
  id: string
  riderId: string
  payee: PayeeRef
  status: 'completed' | 'cancelled' | 'breakdown'
  collectedCents: number
  operatorFeeCents: number
  completedAt: string
  pickupLabel: string
  dropoffLabel: string
}

export interface ConnectAccountRecord {
  payee: PayeeRef
  provider: string
  providerAccountId: string
  onboardingUrl: string | null
}
