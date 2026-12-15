import { backendConfig } from '../backend/config'
import { supabaseClient } from '../backend/supabase/client'
import { createSupabasePayments } from '../backend/supabase/payments'
import { MockGeocoder } from './mock/MockGeocoder'
import { createMockPayments } from './mock/payments'
import { MockRouter } from './mock/MockRouter'
import type { PaymentProvider } from './ports'
import type { Geocoder, Router } from './types'

/** Routing is still the in-memory stand-in. Valhalla can replace this later. */
export function createGeocoder(): Geocoder {
  return new MockGeocoder()
}

/** Routing is still the in-memory stand-in. Valhalla can replace this later. */
export function createRouter(): Router {
  return new MockRouter()
}

/**
 * Payments factory. Stripe is named and not connected.
 * charge, transfer, payout, and refund refuse until that phase.
 */
export function createPaymentProvider(): PaymentProvider {
  const config = backendConfig()
  if (config.kind === 'mock') return createMockPayments()
  return createSupabasePayments(supabaseClient(config))
}
