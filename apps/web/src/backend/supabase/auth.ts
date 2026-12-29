import { Browser } from '@capacitor/browser'
import type { Session as SupabaseSession, User } from '@supabase/supabase-js'
import { appRoleFromUser } from '../../auth/claims'
import type { AuthService, Session, SignInResult } from '../../auth/types'
import { nativeAuthRedirect, webAuthRedirect } from '../../platform/allowlist'
import { isNativePlatform } from '../../platform/native'
import type { BackendConfig } from '../config'
import { supabaseClient } from './client'

function sessionFromUser(user: User): Session {
  const meta = user.user_metadata ?? {}
  const fullName = typeof meta.full_name === 'string' ? meta.full_name : ''
  const name = typeof meta.name === 'string' ? meta.name : ''
  const email = user.email ?? ''
  const provider = user.app_metadata?.provider === 'google' ? 'google' : 'email'
  return {
    userId: user.id,
    name: fullName || name || email.split('@')[0] || 'Rider',
    email,
    provider,
    role: appRoleFromUser(user),
  }
}

function fromSupabase(session: SupabaseSession | null): Session | null {
  return session?.user ? sessionFromUser(session.user) : null
}

/** Supabase Auth: Google OAuth for this operator, and an email magic link. */
export function createSupabaseAuth(config: BackendConfig): AuthService {
  const client = supabaseClient(config)
  let cached: Session | null = null
  const redirectTo = () =>
    isNativePlatform() ? nativeAuthRedirect() : webAuthRedirect(window.location.origin, window.location.pathname)

  return {
    current() {
      return cached
    },
    async restore() {
      const { data } = await client.auth.getSession()
      cached = fromSupabase(data.session)
      return cached
    },
    async refresh() {
      const { data, error } = await client.auth.refreshSession()
      if (error) throw new Error(error.message)
      cached = fromSupabase(data.session)
      return cached
    },
    async signInWithGoogle() {
      const queryParams = config.googleClientId ? { client_id: config.googleClientId } : undefined
      const native = isNativePlatform()
      const { data, error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: redirectTo(), queryParams, skipBrowserRedirect: native },
      })
      if (error) throw new Error(error.message)
      if (native && data.url) await Browser.open({ url: data.url })
      return { status: 'redirect' }
    },
    async signInWithEmail(email) {
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: redirectTo() },
      })
      if (error) throw new Error(error.message)
      return { status: 'link_sent' } satisfies SignInResult
    },
    async signOut() {
      const { error } = await client.auth.signOut()
      cached = null
      if (error) throw new Error(error.message)
    },
    subscribe(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        cached = fromSupabase(session)
        listener(cached)
      })
      return () => data.subscription.unsubscribe()
    },
  }
}
