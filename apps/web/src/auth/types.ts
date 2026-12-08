export interface Session {
  userId: string
  name: string
  email: string
  provider: 'google' | 'email'
}

/**
 * Sign-in boundary. When operator.auth.supabaseUrl is set, replace
 * MockAuthService with Supabase Auth:
 *   supabase.auth.signInWithOAuth({ provider: 'google', options: { queryParams: { client_id } } })
 * The Google client id is the operator's, from operator.config.ts.
 */
export interface AuthService {
  current(): Session | null
  signInWithGoogle(): Promise<Session>
  signInWithEmail(email: string): Promise<Session>
  signOut(): Promise<void>
}
