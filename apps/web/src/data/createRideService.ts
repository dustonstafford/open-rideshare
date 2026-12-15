import type { RideService } from './types'
import { createGeocoder, createRouter } from './createPorts'
import { MockRideService } from './mock/MockRideService'

/**
 * Live matching stays on the in-memory stand-in.
 * Profile, saved places, saved rides, receipts, vehicles, rates, and earnings
 * are createDataRepositories(). Payments are createPaymentProvider().
 * Geocoding and routing are createGeocoder() and createRouter().
 * Demo mode, or a missing base URL, keeps those two on the in-memory stand-in.
 * A missing Supabase URL still keeps accounts and payments on their mocks.
 */
export function createRideService(): RideService {
  return new MockRideService(() => new Date(), createGeocoder(), createRouter())
}
