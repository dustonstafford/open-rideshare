import type { PayoutSpeed } from './fees.js'
import type { PayeeRef } from './types.js'

export const PAYMENT_OPERATIONS = [
  'onboard',
  'charge',
  'transfer',
  'payout',
  'refund',
  'webhook',
] as const

export interface OnboardRequest {
  payee: PayeeRef
  refreshUrl: string
  returnUrl: string
  idempotencyKey: string
}

export interface OnboardResult {
  accountId: string
  url: string
}

export interface ChargeRequest {
  amountCents: number
  riderId: string
  tripId: string
  idempotencyKey: string
  customerId?: string
  paymentMethodId?: string
  offSession?: boolean
}

export interface TransferRequest {
  payee: PayeeRef
  amountCents: number
  tripId: string
  idempotencyKey: string
  sourceTransaction?: string
  transferGroup?: string
}

export interface ReverseTransferRequest {
  transferId: string
  amountCents: number
  idempotencyKey: string
}

export interface PayoutRequest {
  payee: PayeeRef
  amountCents: number
  speed: PayoutSpeed
  idempotencyKey: string
}

export interface RefundRequest {
  chargeId: string
  amountCents: number
  idempotencyKey: string
}

export interface PaymentResult {
  id: string
  /** Stripe charge id, used as source_transaction on a later transfer. */
  chargeId?: string
}

export interface WebhookEvent {
  id: string
  type: string
  created: number
  payload: unknown
}

/**
 * Processor-agnostic payment boundary. Stripe Connect is the default adapter.
 * Another processor implements the same operations. The ride flow does not
 * name the processor.
 */
export interface PaymentProvider {
  readonly id: string
  readonly mode: 'test' | 'fake'
  createOnboardingLink(request: OnboardRequest): Promise<OnboardResult>
  charge(request: ChargeRequest): Promise<PaymentResult>
  transfer(request: TransferRequest): Promise<PaymentResult>
  reverseTransfer(request: ReverseTransferRequest): Promise<PaymentResult>
  payout(request: PayoutRequest): Promise<PaymentResult>
  refund(request: RefundRequest): Promise<PaymentResult>
  parseWebhook(rawBody: string, signatureHeader: string | null): Promise<WebhookEvent>
}

export interface ConnectAccountStore {
  get(payee: PayeeRef): Promise<string | null>
  save(payee: PayeeRef, accountId: string): Promise<void>
}

export interface WebhookEventStore {
  claim(eventId: string, provider: string, type: string): Promise<'claimed' | 'duplicate'>
  finish(eventId: string, ok: boolean, error?: string): Promise<void>
}
