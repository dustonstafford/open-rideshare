// Server-side proxy for map, route, and geocode calls whose secrets must not
// ship in the browser bundle. Deploy with:
//   supabase functions deploy maps-proxy
// Secrets, set in the shell, never in operator.config.ts and never with a
// VITE_ prefix:
//   supabase secrets set VALHALLA_URL=... OSRM_URL=... PHOTON_URL=... PELIAS_URL=... PELIAS_API_KEY=...
// This function refuses Google and Mapbox. It does not cache their results.
// Cache-Control is no-store on every response. edge_runtime in
// supabase/config.toml stays off until you deploy this function.
// See docs/MAPS.md.

const allowed = {
  valhalla: 'VALHALLA_URL',
  osrm: 'OSRM_URL',
  photon: 'PHOTON_URL',
  pelias: 'PELIAS_URL',
} as const

const blocked =
  'This proxy does not call Google or Mapbox. Google results cannot be shown on a non-Google map, and Mapbox navigation results must not be stored.'

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, apikey',
  'cache-control': 'no-store',
}

interface ProxyBody {
  provider?: unknown
  method?: unknown
  path?: unknown
  query?: unknown
  body?: unknown
}

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, 'content-type': 'application/json' },
  })
}

function safePath(path: string): string | null {
  if (!path.startsWith('/') || path.startsWith('//')) return null
  if (path.includes('..') || path.includes('://') || path.includes('\\') || path.includes('\0')) return null
  return path
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  let payload: ProxyBody
  try {
    payload = (await req.json()) as ProxyBody
  } catch {
    return json(400, { error: 'Send a JSON body.' })
  }
  const provider = typeof payload.provider === 'string' ? payload.provider : ''
  if (provider === 'google' || provider.startsWith('google-') || provider === 'mapbox' || provider.startsWith('mapbox-')) {
    return json(400, { error: blocked })
  }
  if (!(provider in allowed)) return json(400, { error: 'Unknown provider.' })
  const method = payload.method === 'POST' ? 'POST' : payload.method === 'GET' ? 'GET' : ''
  if (!method) return json(400, { error: 'Method must be GET or POST.' })
  const path = typeof payload.path === 'string' ? safePath(payload.path) : null
  if (!path) return json(400, { error: 'Path must start with / and stay on this host.' })
  const base = Deno.env.get(allowed[provider as keyof typeof allowed])
  if (!base) return json(500, { error: `${allowed[provider as keyof typeof allowed]} is not set.` })

  const baseUrl = new URL(base.endsWith('/') ? base : `${base}/`)
  const url = new URL(path.replace(/^\//, ''), baseUrl)
  if (url.origin !== baseUrl.origin) return json(400, { error: 'Path must start with / and stay on this host.' })
  if (payload.query && typeof payload.query === 'object') {
    for (const [key, value] of Object.entries(payload.query)) {
      if (typeof value === 'string') url.searchParams.set(key, value)
    }
  }
  if (provider === 'pelias') {
    const key = Deno.env.get('PELIAS_API_KEY')
    if (key) url.searchParams.set('api_key', key)
  }

  let upstream: Response
  try {
    upstream = await fetch(url, {
      method,
      headers: method === 'POST' ? { 'content-type': 'application/json' } : {},
      body: method === 'POST' ? JSON.stringify(payload.body ?? {}) : undefined,
    })
  } catch {
    return json(502, { error: 'Upstream request failed.' })
  }
  const text = await upstream.text()
  return new Response(text, {
    status: upstream.status,
    headers: {
      ...cors,
      'content-type': upstream.headers.get('content-type') ?? 'application/json',
    },
  })
})
