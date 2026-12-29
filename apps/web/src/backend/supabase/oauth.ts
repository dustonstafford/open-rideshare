import { Browser } from '@capacitor/browser'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isAllowedAppUrl } from '../../platform/allowlist'
import { isNativePlatform } from '../../platform/native'

/** Completes a PKCE or implicit return only when the URL is on the allowlist. */
export async function completeAuthFromUrl(client: SupabaseClient, href: string): Promise<boolean> {
  if (!isAllowedAppUrl(href)) return false
  const url = new URL(href)
  const code = url.searchParams.get('code')
  if (code) {
    const { error } = await client.auth.exchangeCodeForSession(code)
    if (error) throw new Error(error.message)
    if (isNativePlatform()) void Browser.close().catch(() => undefined)
    return true
  }
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  const access = hash.get('access_token')
  const refresh = hash.get('refresh_token')
  if (access && refresh) {
    const { error } = await client.auth.setSession({ access_token: access, refresh_token: refresh })
    if (error) throw new Error(error.message)
    return true
  }
  return false
}
