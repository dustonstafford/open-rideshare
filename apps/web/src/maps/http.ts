import { MAPS_CLIENT_ID } from './publicOsm'
import { cached, cacheKey, throttlePublicMaps } from './cache'

export type MapsProviderName = 'valhalla' | 'osrm' | 'photon' | 'pelias'

export interface Transport {
  mode: 'direct' | 'proxy'
  baseUrl: string
  proxyUrl: string
  anonKey: string
  fetchImpl: typeof fetch
  publicOsm?: boolean
}

export interface ProviderCall {
  provider: MapsProviderName
  method: 'GET' | 'POST'
  path: string
  query?: Record<string, string>
  body?: unknown
  signal?: AbortSignal
}

function withSlash(base: string): string {
  return base.endsWith('/') ? base : `${base}/`
}

function cacheTtl(provider: MapsProviderName): number {
  if (provider === 'photon' || provider === 'pelias') return 5 * 60_000
  return 10 * 60_000
}

function withTimeout(signal: AbortSignal | undefined, ms: number): AbortSignal {
  const timeout = AbortSignal.timeout(ms)
  if (!signal) return timeout
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([signal, timeout])
  return signal
}

async function fetchWithRetry(transport: Transport, call: ProviderCall): Promise<Response> {
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (call.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    try {
      return transport.mode === 'proxy' ? await proxy(transport, call) : await direct(transport, call)
    } catch (caught) {
      lastError = caught
      if (call.signal?.aborted) throw caught
      if (attempt === 2) break
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)))
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`${call.provider} request failed.`)
}

/** Call a public self-hosted service, or the maps-proxy function. No vendor secret is added here. */
export async function providerRequest(transport: Transport, call: ProviderCall): Promise<unknown> {
  const key = cacheKey([
    transport.mode,
    transport.baseUrl,
    transport.proxyUrl,
    call.provider,
    call.method,
    call.path,
    JSON.stringify(call.query ?? {}),
    JSON.stringify(call.body ?? null),
  ])
  return cached(key, cacheTtl(call.provider), () =>
    throttlePublicMaps(transport.publicOsm === true, 220, async () => {
      const response = await fetchWithRetry(transport, call)
      if (!response.ok) {
        throw new Error(`${call.provider} request failed (${response.status})`)
      }
      try {
        return await response.json()
      } catch {
        throw new Error(`${call.provider} returned a response that is not JSON.`)
      }
    }),
  )
}

function requestHeaders(call: ProviderCall, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra }
  if (call.body !== undefined) headers['content-type'] = 'application/json'
  if (call.provider === 'valhalla') headers['X-Client-Id'] = MAPS_CLIENT_ID
  return headers
}

async function direct(transport: Transport, call: ProviderCall): Promise<Response> {
  const url = new URL(call.path.replace(/^\//, ''), withSlash(transport.baseUrl))
  for (const [key, value] of Object.entries(call.query ?? {})) url.searchParams.set(key, value)
  return transport.fetchImpl(url, {
    method: call.method,
    headers: requestHeaders(call),
    body: call.body === undefined ? undefined : JSON.stringify(call.body),
    signal: withTimeout(call.signal, 10_000),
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
    signal: withTimeout(call.signal, 10_000),
  })
}
