import { backendConfig } from '../backend/config'
import { supabaseClient } from '../backend/supabase/client'
import { createSupabaseRepositories } from '../backend/supabase/repositories'
import type { DataRepositories } from './repositories'
import { createMockRepositories } from './mock/repositories'

/**
 * Personal data factory.
 * Demo mode, or a missing Supabase URL or anon key, keeps the in-memory mock.
 */
export function createDataRepositories(): DataRepositories {
  const config = backendConfig()
  if (config.kind === 'mock') return createMockRepositories()
  return createSupabaseRepositories(supabaseClient(config))
}
