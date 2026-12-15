import { asRecord, bearer, readJson } from './http.ts'
import { StepError } from './validators.ts'

export interface NamedAccount {
  id: string
  name: string
}

export async function checkCloudflare(token: string, fetchImpl: typeof fetch): Promise<NamedAccount[]> {
  const verified = await fetchImpl('https://api.cloudflare.com/client/v4/user/tokens/verify', { headers: bearer(token) })
  const verification = asRecord(await readJson(verified, [token]))
  const result = asRecord(verification.result)
  if (verification.success === false || (typeof result.status === 'string' && result.status !== 'active')) {
    throw new StepError('Cloudflare did not accept that token.', 'cloudflare_token')
  }
  const accounts = await fetchImpl('https://api.cloudflare.com/client/v4/accounts', { headers: bearer(token) })
  const body = asRecord(await readJson(accounts, [token]))
  const list = Array.isArray(body.result) ? (body.result as Array<{ id?: string; name?: string }>) : []
  const named = list
    .map((account) => ({ id: account.id ?? '', name: account.name ?? 'Account' }))
    .filter((account) => account.id)
  if (named.length === 0) throw new StepError('Cloudflare returned no accounts for that token.', 'cloudflare_accounts')
  return named
}

export async function checkNetlify(token: string, fetchImpl: typeof fetch): Promise<{ label: string }> {
  const response = await fetchImpl('https://api.netlify.com/api/v1/user', { headers: bearer(token) })
  const body = asRecord(await readJson(response, [token]))
  const label = typeof body.full_name === 'string' && body.full_name ? body.full_name : 'Netlify account'
  return { label }
}

export async function createNetlifySite(
  token: string,
  name: string,
  fetchImpl: typeof fetch,
): Promise<{ id: string; name: string; url: string }> {
  const response = await fetchImpl('https://api.netlify.com/api/v1/sites', {
    method: 'POST',
    headers: { ...bearer(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  const body = asRecord(await readJson(response, [token]))
  const id = typeof body.id === 'string' ? body.id : ''
  if (!id) throw new StepError('Netlify did not return a site id.', 'netlify_site')
  return {
    id,
    name: typeof body.name === 'string' ? body.name : name,
    url: typeof body.ssl_url === 'string' ? body.ssl_url : typeof body.url === 'string' ? body.url : '',
  }
}

export async function checkGitHub(token: string, fetchImpl: typeof fetch): Promise<{ login: string }> {
  const response = await fetchImpl('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'open-rideshare-setup',
    },
  })
  const body = asRecord(await readJson(response, [token]))
  const login = typeof body.login === 'string' ? body.login : ''
  if (!login) throw new StepError('GitHub did not return a user for that token.', 'github_user')
  return { login }
}
