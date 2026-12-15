import { backendConfig } from '../backend/config'
import { supabaseClient } from '../backend/supabase/client'
import { createSupabasePayments } from '../backend/supabase/payments'
import { createGeocoder, createRouter } from '../maps/create'
import { createMockPayments } from './mock/payments'
import type { PaymentProvider } from './ports'

export { createGeocoder, createRouter }

/**
 * Payments factory. Stripe is named and not connected.
 * charge, transfer, payout, and refund refuse until that phase.
 */
export function createPaymentProvider(): PaymentProvider {
  const config = backendConfig()
  if (config.kind === 'mock') return createMockPayments()
  return createSupabasePayments(supabaseClient(config))
}
