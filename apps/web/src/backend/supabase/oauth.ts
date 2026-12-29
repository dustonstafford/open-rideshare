import { Browser } from '@capacitor/browser'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isNativeAuthCallback } from '../../platform/allowlist'
import { isNativePlatform } from '../../platform/native'

/**
 * Finish a native OAuth or magic-link return.
 * Web returns are handled by detectSessionInUrl. Implicit hash tokens are ignored.
 */
export async function completeAuthFromUrl(
  client: SupabaseClient,
  href: string,
  native: boolean = isNativePlatform(),
): Promise<boolean> {
  if (!native) return false
  if (!isNativeAuthCallback(href)) return false
  const url = new URL(href)
  const code = url.searchParams.get('code')
  if (!code) return false
  const { error } = await client.auth.exchangeCodeForSession(code)
  if (error) throw new Error(error.message)
  void Browser.close().catch(() => undefined)
  return true
}
