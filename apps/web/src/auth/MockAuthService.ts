import type { AppRole } from './roles'
import type { AuthService, Session, SignInResult } from './types'

const storageKey = 'rideshare-session'

function roleOf(value: unknown): AppRole {
  if (value === 'driver' || value === 'pending_driver' || value === 'rider') return value
  return 'rider'
}

function read(): Session | null {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Session>
    if (!parsed.email || !parsed.name || !parsed.userId) return null
    return {
      userId: parsed.userId,
      name: parsed.name,
      email: parsed.email,
      provider: parsed.provider === 'email' ? 'email' : 'google',
      role: roleOf(parsed.role),
    }
  } catch {
    return null
  }
}

function write(session: Session): Session {
  localStorage.setItem(storageKey, JSON.stringify(session))
  return session
}

/** Local sign-in. The demo and a build with no Supabase URL use this. */
export class MockAuthService implements AuthService {
  current(): Session | null {
    return read()
  }

  restore(): Promise<Session | null> {
    return Promise.resolve(this.current())
  }

  refresh(): Promise<Session | null> {
    return Promise.resolve(this.current())
  }

  signInWithGoogle(): Promise<SignInResult> {
    return Promise.resolve({
      status: 'session',
      session: write({
        userId: 'rider-google',
        name: 'Alex Rivera',
        email: 'alex.rivera@gmail.com',
        provider: 'google',
        role: 'rider',
      }),
    })
  }

  signInWithEmail(email: string): Promise<SignInResult> {
    const local = email.trim().split('@')[0] || 'Rider'
    const name = local.charAt(0).toUpperCase() + local.slice(1)
    return Promise.resolve({
      status: 'session',
      session: write({
        userId: `rider-${email.trim().toLowerCase()}`,
        name,
        email: email.trim(),
        provider: 'email',
        role: 'rider',
      }),
    })
  }

  signOut(): Promise<void> {
    localStorage.removeItem(storageKey)
    return Promise.resolve()
  }

  subscribe(): () => void {
    return () => undefined
  }
}
