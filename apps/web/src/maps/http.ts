export type MapsProviderName = 'valhalla' | 'osrm' | 'photon' | 'pelias'

export interface Transport {
  mode: 'direct' | 'proxy'
  baseUrl: string
  proxyUrl: string
  anonKey: string
  fetchImpl: typeof fetch
}

export interface ProviderCall {
  provider: MapsProviderName
  method: 'GET' | 'POST'
  path: string
  query?: Record<string, string>
  body?: unknown
}

function withSlash(base: string): string {
  return base.endsWith('/') ? base : `${base}/`
}

/** Call a public self-hosted service, or the maps-proxy function. No vendor secret is added here. */
export async function providerRequest(transport: Transport, call: ProviderCall): Promise<unknown> {
  const response = transport.mode === 'proxy' ? await proxy(transport, call) : await direct(transport, call)
  if (!response.ok) {
    throw new Error(`${call.provider} request failed (${response.status})`)
  }
  try {
    return await response.json()
  } catch {
    throw new Error(`${call.provider} returned a response that is not JSON.`)
  }
}

async function direct(transport: Transport, call: ProviderCall): Promise<Response> {
  const url = new URL(call.path.replace(/^\//, ''), withSlash(transport.baseUrl))
  for (const [key, value] of Object.entries(call.query ?? {})) url.searchParams.set(key, value)
  return transport.fetchImpl(url, {
    method: call.method,
    headers: call.body === undefined ? {} : { 'content-type': 'application/json' },
    body: call.body === undefined ? undefined : JSON.stringify(call.body),
  })
}

async function proxy(transport: Transport, call: ProviderCall): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (transport.anonKey) {
    headers.apikey = transport.anonKey
    headers.authorization = `Bearer ${transport.anonKey}`
  }
  return transport.fetchImpl(transport.proxyUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      provider: call.provider,
      method: call.method,
      path: call.path.startsWith('/') ? call.path : `/${call.path}`,
      query: call.query ?? {},
      body: call.body ?? null,
    }),
  })
}
