import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isNativePlatform } from '../../platform/native'
import type { BackendConfig } from '../config'

let client: SupabaseClient | null = null
let clientKey = ''

/** One browser client. The anon key is public. The service-role key is never used here. */
export function supabaseClient(config: BackendConfig): SupabaseClient {
  const key = `${config.supabaseUrl}:${config.supabaseAnonKey}`
  if (!client || clientKey !== key) {
    client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: !isNativePlatform(),
        flowType: 'pkce',
      },
    })
    clientKey = key
  }
  return client
}
