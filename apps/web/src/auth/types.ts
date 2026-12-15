import type { AppRole } from './roles'

export interface Session {
  userId: string
  name: string
  email: string
  provider: 'google' | 'email'
  /** From app_metadata only. Mock sessions use rider and the demo keeps its own driver switch. */
  role: AppRole
}

/** Google redirects. Email magic link waits for the inbox. The mock returns a session. */
export type SignInResult =
  | { status: 'session'; session: Session }
  | { status: 'link_sent' }
  | { status: 'redirect' }

/**
 * Sign-in boundary. Screens depend on this interface, not on a vendor SDK.
 * Supabase is one implementation. Another auth provider can replace that
 * folder without a screen change.
 */
export interface AuthService {
  current(): Session | null
  /** Load a session that survived a reload or a magic-link return. */
  restore(): Promise<Session | null>
  /** Ask the provider for a new access token after a role change. */
  refresh(): Promise<Session | null>
  signInWithGoogle(): Promise<SignInResult>
  signInWithEmail(email: string): Promise<SignInResult>
  signOut(): Promise<void>
  /** Live providers push session changes. The mock subscription does nothing. */
  subscribe(listener: (session: Session | null) => void): () => void
}
