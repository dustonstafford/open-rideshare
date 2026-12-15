import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { asRecord, bearer, readJson } from './http.ts'
import { StepError } from './validators.ts'

const API = 'https://api.supabase.com/v1'

export interface SupabaseOrg {
  id: string
  slug: string
  name: string
}

export interface SupabaseKeys {
  url: string
  /** Anon key when present, otherwise the publishable key. Safe for operator.config.ts. */
  publicKey: string
  /** Service-role or secret key. .env only. */
  privilegedKey: string
}

export function projectCreateBody(input: {
  name: string
  organizationSlug: string
  dbPassword: string
  regionGroup: 'americas' | 'emea' | 'apac'
}): Record<string, unknown> {
  return {
    name: input.name,
    organization_slug: input.organizationSlug,
    db_pass: input.dbPassword,
    region_selection: { type: 'smartGroup', code: input.regionGroup },
  }
}

export function supabaseAuthorizeUrl(input: {
  clientId: string
  redirectUri: string
  state: string
  codeChallenge: string
}): string {
  const url = new URL(`${API}/oauth/authorize`)
  url.searchParams.set('client_id', input.clientId)
  url.searchParams.set('redirect_uri', input.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('state', input.state)
  url.searchParams.set('code_challenge', input.codeChallenge)
  url.searchParams.set('code_challenge_method', 'S256')
  return url.toString()
}

function objectList(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => asRecord(item)).filter((item) => Object.keys(item).length > 0)
}

export async function listOrganizations(token: string, fetchImpl: typeof fetch, known: readonly string[] = []): Promise<SupabaseOrg[]> {
  const response = await fetchImpl(`${API}/organizations`, { headers: bearer(token) })
  const body = await readJson(response, [token, ...known])
  const list = Array.isArray(body) ? objectList(body) : objectList(asRecord(body).organizations)
  const orgs = list
    .map((org) => ({
      id: typeof org.id === 'string' ? org.id : '',
      slug: typeof org.slug === 'string' ? org.slug : '',
      name: typeof org.name === 'string' ? org.name : 'Organization',
    }))
    .filter((org) => org.slug || org.id)
  if (orgs.length === 0) throw new StepError('Supabase returned no organizations for that token.', 'supabase_orgs')
  return orgs
}

export async function createProject(
  token: string,
  body: Record<string, unknown>,
  fetchImpl: typeof fetch,
  known: readonly string[],
): Promise<{ ref: string; status: string }> {
  const response = await fetchImpl(`${API}/projects`, {
    method: 'POST',
    headers: { ...bearer(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const created = asRecord(await readJson(response, [token, ...known]))
  const ref = typeof created.ref === 'string' ? created.ref : ''
  if (!ref) throw new StepError('Supabase did not return a project ref.', 'supabase_create')
  return { ref, status: typeof created.status === 'string' ? created.status : '' }
}

export async function projectStatus(token: string, ref: string, fetchImpl: typeof fetch, known: readonly string[]): Promise<string> {
  const response = await fetchImpl(`${API}/projects/${encodeURIComponent(ref)}`, { headers: bearer(token) })
  const body = asRecord(await readJson(response, [token, ...known]))
  return typeof body.status === 'string' ? body.status : ''
}

function keyRows(body: unknown): Record<string, unknown>[] {
  if (Array.isArray(body)) return objectList(body)
  const record = asRecord(body)
  for (const key of ['keys', 'api_keys', 'data']) {
    if (Array.isArray(record[key])) return objectList(record[key])
  }
  return []
}

function keyName(row: Record<string, unknown>): string {
  return String(row.name ?? row.type ?? row.id ?? '').toLowerCase()
}

function keyValue(row: Record<string, unknown>): string {
  const value = row.api_key ?? row.apiKey ?? row.key
  return typeof value === 'string' ? value : ''
}

export function selectSupabaseKeys(body: unknown, ref: string): SupabaseKeys {
  const list = keyRows(body)
  const by = (pred: (name: string) => boolean) => list.find((row) => pred(keyName(row)) && keyValue(row))
  const anon = by((name) => name === 'anon' || name.includes('anon'))
  const publishable = by((name) => name.includes('publishable'))
  const service = by((name) => name === 'service_role' || name.includes('service_role'))
  const secret = by((name) => name === 'secret' || name.includes('secret'))
  const publicKey = anon ? keyValue(anon) : publishable ? keyValue(publishable) : ''
  const privilegedKey = service ? keyValue(service) : secret ? keyValue(secret) : ''
  if (!publicKey) throw new StepError('The project has no anon or publishable key yet. Wait, then try again.', 'supabase_keys')
  if (!privilegedKey) throw new StepError('The project has no service-role or secret key yet. Wait, then try again.', 'supabase_keys')
  return { url: `https://${ref}.supabase.co`, publicKey, privilegedKey }
}

export async function fetchKeys(token: string, ref: string, fetchImpl: typeof fetch, known: readonly string[]): Promise<SupabaseKeys> {
  const response = await fetchImpl(`${API}/projects/${encodeURIComponent(ref)}/api-keys?reveal=true`, { headers: bearer(token) })
  const body = await readJson(response, [token, ...known])
  return selectSupabaseKeys(body, ref)
}

export function migrationFiles(dir: string): Array<{ name: string; sql: string }> {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(dir, name), 'utf8') }))
}

export async function runMigration(
  token: string,
  ref: string,
  sql: string,
  fetchImpl: typeof fetch,
  known: readonly string[],
): Promise<void> {
  const response = await fetchImpl(`${API}/projects/${encodeURIComponent(ref)}/database/query`, {
    method: 'POST',
    headers: { ...bearer(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
  })
  await readJson(response, [token, ...known])
}

export async function exchangeSupabaseCode(
  input: { clientId: string; clientSecret: string; code: string; redirectUri: string; codeVerifier: string },
  fetchImpl: typeof fetch,
): Promise<{ accessToken: string; refreshToken: string }> {
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code: input.code,
    redirect_uri: input.redirectUri,
    client_id: input.clientId,
    client_secret: input.clientSecret,
    code_verifier: input.codeVerifier,
  })
  const response = await fetchImpl(`${API}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form,
  })
  const body = asRecord(await readJson(response, [input.clientSecret, input.code, input.codeVerifier]))
  const accessToken = typeof body.access_token === 'string' ? body.access_token : ''
  if (!accessToken) throw new StepError('Supabase did not return an access token.', 'supabase_oauth')
  return { accessToken, refreshToken: typeof body.refresh_token === 'string' ? body.refresh_token : '' }
}
