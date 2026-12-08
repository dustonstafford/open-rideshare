import type { AuthService, Session } from './types'

const storageKey = 'rideshare-session'

function read(): Session | null {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Session
    if (!parsed.email || !parsed.name) return null
    return parsed
  } catch {
    return null
  }
}

function write(session: Session): Session {
  localStorage.setItem(storageKey, JSON.stringify(session))
  return session
}

/** Local sign-in until the operator connects Supabase Auth. */
export class MockAuthService implements AuthService {
  current(): Session | null {
    return read()
  }

  signInWithGoogle(): Promise<Session> {
    return Promise.resolve(
      write({
        userId: 'rider-google',
        name: 'Alex Rivera',
        email: 'alex.rivera@gmail.com',
        provider: 'google',
      }),
    )
  }

  signInWithEmail(email: string): Promise<Session> {
    const local = email.trim().split('@')[0] || 'Rider'
    const name = local.charAt(0).toUpperCase() + local.slice(1)
    return Promise.resolve(
      write({
        userId: `rider-${email.trim().toLowerCase()}`,
        name,
        email: email.trim(),
        provider: 'email',
      }),
    )
  }

  signOut(): Promise<void> {
    localStorage.removeItem(storageKey)
    return Promise.resolve()
  }
}

export function createAuthService(): AuthService {
  return new MockAuthService()
}
