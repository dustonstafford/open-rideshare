import { auditRecord, operatorRoleFromUser, sessionGate, type GateStep, type OperatorRole, type PrivilegedAction } from './access'

type SessionUser = {
  id: string
  email?: string
  app_metadata?: Record<string, unknown>
  user_metadata?: Record<string, unknown>
}

export interface LiveSession {
  userId: string
  email: string
  role: OperatorRole | null
  step: GateStep
  factorId: string | null
}

type Factor = { id: string; status: string; factor_type: string }

type SupabaseLike = {
  auth: {
    getSession: () => Promise<{ data: { session: { user: SessionUser } | null } }>
    signInWithOAuth: (args: { provider: 'google'; options: { queryParams: { client_id: string }; redirectTo: string } }) => Promise<{ error: { message: string } | null }>
    signInWithOtp: (args: { email: string; options: { emailRedirectTo: string } }) => Promise<{ error: { message: string } | null }>
    signOut: () => Promise<unknown>
    mfa: {
      getAuthenticatorAssuranceLevel: () => Promise<{ data: { currentLevel: string | null; nextLevel: string | null } | null }>
      listFactors: () => Promise<{ data: { totp: Factor[] } | null }>
      enroll: (args: { factorType: 'totp'; friendlyName: string }) => Promise<{ data: { id: string; totp: { qr_code: string; secret: string } } | null; error: { message: string } | null }>
      challenge: (args: { factorId: string }) => Promise<{ data: { id: string } | null; error: { message: string } | null }>
      verify: (args: { factorId: string; challengeId: string; code: string }) => Promise<{ error: { message: string } | null }>
    }
  }
}

export async function readLiveSession(client: SupabaseLike): Promise<LiveSession | null> {
  const { data } = await client.auth.getSession()
  const user = data.session?.user
  if (!user) return null
  const role = operatorRoleFromUser(user)
  const level = await client.auth.mfa.getAuthenticatorAssuranceLevel()
  const factors = await client.auth.mfa.listFactors()
  const verified = factors.data?.totp?.find((factor) => factor.status === 'verified') ?? null
  const step = sessionGate({
    role,
    aal: level.data?.currentLevel ?? null,
    hasVerifiedFactor: Boolean(verified),
  })
  return {
    userId: user.id,
    email: user.email ?? '',
    role,
    step,
    factorId: verified?.id ?? null,
  }
}

export async function createSupabaseAuth(url: string, anonKey: string, googleClientId: string) {
  const { createClient } = await import('@supabase/supabase-js')
  const client = createClient(url, anonKey) as SupabaseLike
  const redirectTo = window.location.origin + window.location.pathname
  return {
    client,
    async signInWithGoogle() {
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { queryParams: { client_id: googleClientId }, redirectTo },
      })
      if (error) throw new Error(error.message)
    },
    async signInWithEmail(email: string) {
      const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } })
      if (error) throw new Error(error.message)
    },
    async enroll() {
      const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Operator' })
      if (error || !data) throw new Error(error?.message ?? 'Enrollment failed')
      return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret }
    },
    async verify(factorId: string, code: string) {
      const challenge = await client.auth.mfa.challenge({ factorId })
      if (challenge.error || !challenge.data) throw new Error(challenge.error?.message ?? 'Challenge failed')
      const verified = await client.auth.mfa.verify({ factorId, challengeId: challenge.data.id, code })
      if (verified.error) throw new Error(verified.error.message)
    },
    signOut() {
      return client.auth.signOut()
    },
  }
}

/** Rates and fees insert a row. Approvals and disputes update an existing row. RLS rejects everyone except an admin at aal2. */
export async function commitPrivileged(url: string, anonKey: string, action: PrivilegedAction, cents: number) {
  const { createClient } = await import('@supabase/supabase-js')
  const client = createClient(url, anonKey)
  const recorded = auditRecord('operator_admin', action).action
  if (action === 'rates.update') {
    const { error } = await client.from('operator_rates').insert({ floor_per_mile_cents: cents })
    if (error) throw new Error(error.message)
    return
  }
  if (action === 'fees.update') {
    const { error } = await client.from('operator_fees').insert({ booking_fee_cents: cents })
    if (error) throw new Error(error.message)
    return
  }
  throw new Error(`${recorded} updates an existing row. The policy allows that for an admin at aal2.`)
}
