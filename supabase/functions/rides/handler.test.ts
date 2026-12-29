import { describe, expect, it } from 'vitest'
import { handleRidesRequest, type RidesRuntime } from './handler'
import { routingConfig } from './routing'

function runtime(env: Record<string, string>, fetchImpl: typeof fetch): RidesRuntime {
  return {
    env: (name) => env[name],
    fetch: fetchImpl,
    now: () => new Date('2026-12-29T18:00:00Z'),
  }
}

describe('rides routing config', () => {
  it('fails clearly when the configured provider URL is missing', () => {
    expect(() => routingConfig(runtime({ ROUTING_PROVIDER: 'valhalla' }, fetch))).toThrow(/VALHALLA_URL/)
    expect(() => routingConfig(runtime({ ROUTING_PROVIDER: 'osrm' }, fetch))).toThrow(/OSRM_URL/)
  })
})

describe('rides handler', () => {
  it('refuses a quote when routing is not configured', async () => {
    const env = {
      SUPABASE_URL: 'http://supabase.test',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'service',
      ROUTING_PROVIDER: 'osrm',
    }
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input)
      if (url.endsWith('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: 'rider-1', app_metadata: { app_role: 'rider' } }), { status: 200 })
      }
      return new Response(JSON.stringify({ error: url }), { status: 500 })
    }
    const response = await handleRidesRequest(
      new Request('http://rides.test', {
        method: 'POST',
        headers: { authorization: 'Bearer user-token', 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'quote',
          pickup: { lat: 32.72, lng: -117.16, name: 'Little Italy' },
          dropoff: { lat: 32.73, lng: -117.15, name: 'Balboa Park' },
        }),
      }),
      runtime(env, fetchImpl),
    )
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Routing is not configured. Set OSRM_URL for the OSRM provider.' })
  })

  it('requires a signed-in user', async () => {
    const response = await handleRidesRequest(
      new Request('http://rides.test', { method: 'POST', body: JSON.stringify({ action: 'quote' }) }),
      runtime({}, fetch),
    )
    expect(response.status).toBe(403)
  })
})
