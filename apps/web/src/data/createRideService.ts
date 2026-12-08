import type { RideService } from './types'
import { MockRideService } from './mock/MockRideService'

/** Swap this factory for a Supabase-backed RideService when the backend lands. */
export function createRideService(): RideService {
  return new MockRideService()
}
