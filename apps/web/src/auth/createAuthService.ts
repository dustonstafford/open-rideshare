import { backendConfig } from '../backend/config'
import { createSupabaseAuth } from '../backend/supabase/auth'
import { MockAuthService } from './MockAuthService'
import type { AuthService } from './types'

/** Mock when demo mode is on or Supabase is not configured. Otherwise Supabase Auth. */
export function createAuthService(): AuthService {
  const config = backendConfig()
  if (config.kind === 'mock') return new MockAuthService()
  return createSupabaseAuth(config)
}
