import type { PaymentProvider, SavedPaymentMethod } from '../ports'
import { paymentsNotConnected } from '../ports'

/** No card is stored, and no money moves. */
export function createMockPayments(): PaymentProvider {
  let method: SavedPaymentMethod | null = null
  return {
    id: 'stripe',
    savedMethod: () => Promise.resolve(method),
    saveMethod(next) {
      method = next
      return Promise.resolve()
    },
    charge: () => Promise.reject(paymentsNotConnected()),
    transfer: () => Promise.reject(paymentsNotConnected()),
    payout: () => Promise.reject(paymentsNotConnected()),
    refund: () => Promise.reject(paymentsNotConnected()),
  }
}
