import { backendConfig } from '../backend/config'
import type { RideService } from './types'
import { createGeocoder, createRouter } from './createPorts'
import { MockRideService } from './mock/MockRideService'
import { SupabaseRideService } from './SupabaseRideService'

/**
 * Demo mode, or a missing Supabase URL, keeps the in-memory ride stand-in.
 * A configured Supabase project uses live quotes and trips.
 * Geocoding and routing are createGeocoder() and createRouter().
 */
export function createRideService(): RideService {
  const config = backendConfig()
  if (config.kind === 'mock') {
    return new MockRideService(() => new Date(), createGeocoder(), createRouter())
  }
  return new SupabaseRideService(config, createGeocoder(), createRouter())
}
