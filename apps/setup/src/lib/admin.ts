import { asRecord, readJson } from './http.ts'
import { StepError } from './validators.ts'

export interface EnrolledAdmin {
  userId: string
  factorId: string
  qr: string
  secret: string
  alreadyVerified: boolean
}

function authHeaders(key: string, extra?: HeadersInit): HeadersInit {
  return { Authorization: `Bearer ${key}`, apikey: key, 'Content-Type': 'application/json', ...extra }
}

export async function createOperatorAdmin(input: {
  url: string
  serviceRole: string
  anonKey: string
  email: string
  password: string
  fetchImpl: typeof fetch
}): Promise<EnrolledAdmin> {
  const known = [input.serviceRole, input.password, input.anonKey]
  const base = input.url.replace(/\/$/, '')
  const created = await input.fetchImpl(`${base}/auth/v1/admin/users`, {
    method: 'POST',
    headers: authHeaders(input.serviceRole),
    body: JSON.stringify({
      email: input.email,
      password: input.password,
      email_confirm: true,
      app_metadata: { operator_role: 'operator_admin' },
    }),
  })
  let userId = ''
  if (created.ok) {
    const body = asRecord(await readJson(created, known))
    userId = typeof body.id === 'string' ? body.id : ''
  } else if (created.status === 422) {
    userId = await existingUserId(base, input.serviceRole, input.email, known, input.fetchImpl)
    await setOperatorRole(base, input.serviceRole, userId, known, input.fetchImpl)
  } else {
    await readJson(created, known)
  }
  if (!userId) throw new StepError('Supabase did not return the new admin user.', 'admin_user')

  const session = await input.fetchImpl(`${base}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: authHeaders(input.anonKey),
    body: JSON.stringify({ email: input.email, password: input.password }),
  })
  const tokenBody = asRecord(await readJson(session, known))
  const accessToken = typeof tokenBody.access_token === 'string' ? tokenBody.access_token : ''
  if (!accessToken) throw new StepError('The admin account exists, but password sign-in failed. The password was not logged.', 'admin_signin')

  const factors = await input.fetchImpl(`${base}/auth/v1/factors`, { headers: authHeaders(input.anonKey, { Authorization: `Bearer ${accessToken}` }) })
  const factorValue = await readJson(factors, [...known, accessToken])
  const list = (Array.isArray(factorValue) ? factorValue : []).map((item) => asRecord(item))
  const verified = list.find((factor) => factor.factor_type === 'totp' && factor.status === 'verified')
  if (verified && typeof verified.id === 'string') {
    return { userId, factorId: verified.id, qr: '', secret: '', alreadyVerified: true }
  }

  const enrolled = await input.fetchImpl(`${base}/auth/v1/factors`, {
    method: 'POST',
    headers: authHeaders(input.anonKey, { Authorization: `Bearer ${accessToken}` }),
    body: JSON.stringify({ factor_type: 'totp', friendly_name: 'Operator admin' }),
  })
  const factor = asRecord(await readJson(enrolled, [...known, accessToken]))
  const totp = factor.totp as { qr_code?: string; secret?: string } | undefined
  const factorId = typeof factor.id === 'string' ? factor.id : ''
  const secret = totp?.secret ?? ''
  const qr = totp?.qr_code ?? ''
  if (!factorId || !secret) throw new StepError('Supabase did not return an authenticator secret.', 'admin_enroll')
  return { userId, factorId, qr, secret, alreadyVerified: false }
}

async function existingUserId(
  base: string,
  serviceRole: string,
  email: string,
  known: string[],
  fetchImpl: typeof fetch,
): Promise<string> {
  const response = await fetchImpl(`${base}/auth/v1/admin/users`, { headers: authHeaders(serviceRole) })
  const value = await readJson(response, known)
  const record = asRecord(value)
  const users = (Array.isArray(value) ? value : Array.isArray(record.users) ? record.users : []).map((item) => asRecord(item))
  const found = users.find((user) => typeof user.email === 'string' && user.email.toLowerCase() === email.toLowerCase())
  const id = found && typeof found.id === 'string' ? found.id : ''
  if (!id) {
    throw new StepError('That email is already registered, and the wizard could not load the user to set operator_admin. It did not reset the password.', 'admin_exists')
  }
  return id
}

async function setOperatorRole(base: string, serviceRole: string, userId: string, known: string[], fetchImpl: typeof fetch): Promise<void> {
  const current = await fetchImpl(`${base}/auth/v1/admin/users/${userId}`, { headers: authHeaders(serviceRole) })
  const body = asRecord(await readJson(current, known))
  const meta = asRecord(body.app_metadata)
  const updated = await fetchImpl(`${base}/auth/v1/admin/users/${userId}`, {
    method: 'PUT',
    headers: authHeaders(serviceRole),
    body: JSON.stringify({ app_metadata: { ...meta, operator_role: 'operator_admin' } }),
  })
  await readJson(updated, known)
}

export async function verifyOperatorFactor(input: {
  url: string
  anonKey: string
  email: string
  password: string
  factorId: string
  code: string
  fetchImpl: typeof fetch
}): Promise<void> {
  const known = [input.password, input.anonKey, input.code]
  const base = input.url.replace(/\/$/, '')
  const session = await input.fetchImpl(`${base}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: authHeaders(input.anonKey),
    body: JSON.stringify({ email: input.email, password: input.password }),
  })
  const tokenBody = asRecord(await readJson(session, known))
  const accessToken = typeof tokenBody.access_token === 'string' ? tokenBody.access_token : ''
  if (!accessToken) throw new StepError('Password sign-in failed before the authenticator check.', 'admin_signin')
  const headers = authHeaders(input.anonKey, { Authorization: `Bearer ${accessToken}` })
  const challenge = await input.fetchImpl(`${base}/auth/v1/factors/${input.factorId}/challenge`, { method: 'POST', headers, body: '{}' })
  const challengeBody = asRecord(await readJson(challenge, [...known, accessToken]))
  const challengeId = typeof challengeBody.id === 'string' ? challengeBody.id : ''
  if (!challengeId) throw new StepError('Supabase did not start an authenticator challenge.', 'admin_challenge')
  const verified = await input.fetchImpl(`${base}/auth/v1/factors/${input.factorId}/verify`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ challenge_id: challengeId, code: input.code }),
  })
  await readJson(verified, [...known, accessToken])
}
