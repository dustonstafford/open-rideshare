import type { Geocoder, Router } from './types'

/**
 * Payment boundary. Stripe Connect is the planned default.
 * charge, transfer, payout, and refund are the four operations from the
 * payments note. This phase does not call them and does not move money.
 */
export interface SavedPaymentMethod {
  provider: string
  brand: string
  last4: string
}

export interface ChargeRequest {
  amountCents: number
  idempotencyKey: string
}

export interface TransferRequest {
  driverId: string
  amountCents: number
  idempotencyKey: string
}

export interface PayoutRequest {
  driverId: string
  idempotencyKey: string
}

export interface RefundRequest {
  chargeId: string
  amountCents: number
  idempotencyKey: string
}

export interface PaymentResult {
  id: string
}

export interface PaymentProvider {
  readonly id: string
  savedMethod(): Promise<SavedPaymentMethod | null>
  saveMethod(method: SavedPaymentMethod): Promise<void>
  charge(request: ChargeRequest): Promise<PaymentResult>
  transfer(request: TransferRequest): Promise<PaymentResult>
  payout(request: PayoutRequest): Promise<PaymentResult>
  refund(request: RefundRequest): Promise<PaymentResult>
}

export type { Geocoder, Router }

/** Thrown until a provider that moves money is connected. */
export function paymentsNotConnected(): Error {
  return new Error('Payments are not connected yet.')
}
