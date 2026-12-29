import { describe, expect, it } from 'vitest'
import { handleRidesRequest, receiptLines, type RidesRuntime } from './handler'
import { routingConfig } from './routing'

function encodePolyline(points: { lat: number; lng: number }[], precision = 6): string {
  const factor = 10 ** precision
  let lastLat = 0
  let lastLng = 0
  let output = ''
  for (const point of points) {
    const lat = Math.round(point.lat * factor)
    const lng = Math.round(point.lng * factor)
    output += encodeDelta(lat - lastLat) + encodeDelta(lng - lastLng)
    lastLat = lat
    lastLng = lng
  }
  return output
}

function encodeDelta(value: number): string {
  let next = value < 0 ? ~(value << 1) : value << 1
  let output = ''
  while (next >= 0x20) {
    output += String.fromCharCode((0x20 | (next & 0x1f)) + 63)
    next >>= 5
  }
  output += String.fromCharCode(next + 63)
  return output
}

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
    expect(routingConfig(runtime({ ROUTING_PROVIDER: 'osrm' }, fetch), true).provider).toBe('approximate')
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
        return new Response(JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', app_metadata: { app_role: 'rider' } }), { status: 200 })
      }
      if (url.includes('/rpc/claim_ride_quote_slot')) return new Response('null', { status: 200 })
      if (url.includes('/rpc/ride_settings')) {
        return new Response(JSON.stringify({ approximate_pilot_routing: false, pilot_mode: false, decline_grace_seconds: 45 }), { status: 200 })
      }
      if (url.includes('operator_fee_disclosure')) return new Response('[]', { status: 200 })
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

  it('rejects a quote id that is not a UUID before reading quotes', async () => {
    const env = {
      SUPABASE_URL: 'http://supabase.test',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'service',
    }
    const seen: string[] = []
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input)
      seen.push(url)
      if (url.endsWith('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', app_metadata: { app_role: 'rider' } }), { status: 200 })
      }
      return new Response(JSON.stringify({ error: url }), { status: 500 })
    }
    const response = await handleRidesRequest(
      new Request('http://rides.test', {
        method: 'POST',
        headers: { authorization: 'Bearer user-token', 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'recheck', quoteId: 'not-a-uuid' }),
      }),
      runtime(env, fetchImpl),
    )
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'quote id is invalid' })
    expect(seen.some((url) => url.includes('ride_quotes'))).toBe(false)
  })

  it('rejects a coordinate outside the valid range', async () => {
    const env = {
      SUPABASE_URL: 'http://supabase.test',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'service',
      ROUTING_PROVIDER: 'osrm',
      OSRM_URL: 'http://osrm.test',
    }
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input)
      if (url.endsWith('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', app_metadata: { app_role: 'rider' } }), { status: 200 })
      }
      if (url.includes('/rpc/claim_ride_quote_slot')) return new Response('null', { status: 200 })
      return new Response(JSON.stringify({ error: url }), { status: 500 })
    }
    const response = await handleRidesRequest(
      new Request('http://rides.test', {
        method: 'POST',
        headers: { authorization: 'Bearer user-token', 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'quote',
          pickup: { lat: 132.72, lng: -117.16, name: 'Little Italy' },
          dropoff: { lat: 32.73, lng: -117.15, name: 'Balboa Park' },
        }),
      }),
      runtime(env, fetchImpl),
    )
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'pickup latitude is out of range' })
  })

  it('applies a return release only to the return line', () => {
    const lines = receiptLines([
      { id: 'driver-return', label: 'Return', side: 'driver', cents: 400, costType: null },
      { id: 'driver-pickup', label: 'Pickup drive', side: 'driver', cents: 200, costType: null },
      { id: 'return-hold-released', label: 'Return hold released', side: 'discount', cents: -400, costType: null },
      { id: 'operator-fee', label: 'Operator fee', side: 'operator', cents: 86, costType: 'Operator fee' },
    ])
    expect(lines.driverLines).toEqual([{ label: 'Pickup drive', amountCents: 200 }])
    expect(lines.operatorLines).toEqual([{ label: 'Operator fee', amountCents: 86, costType: 'Operator fee' }])
  })

  it('rejects a trip id that is not a UUID before reading the trip', async () => {
    const seen: string[] = []
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input)
      seen.push(url)
      if (url.endsWith('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', app_metadata: { app_role: 'rider' } }), { status: 200 })
      }
      return new Response(JSON.stringify({ error: url }), { status: 500 })
    }
    const response = await handleRidesRequest(
      new Request('http://rides.test', {
        method: 'POST',
        headers: { authorization: 'Bearer user-token', 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'active', tripId: 'trip-1' }),
      }),
      runtime(
        { SUPABASE_URL: 'http://supabase.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' },
        fetchImpl,
      ),
    )
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'trip id is invalid' })
    expect(seen.some((url) => url.includes('booked_trips') || url.includes('read_active_trip'))).toBe(false)
  })

  it('says the driver is gone when a recheck no longer finds that driver id', async () => {
    const quoteId = '44444444-4444-4444-8444-444444444444'
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input)
      if (url.endsWith('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', app_metadata: { app_role: 'rider' } }), { status: 200 })
      }
      if (url.includes('/ride_quotes?')) {
        return new Response(
          JSON.stringify([
            {
              id: quoteId,
              driver_user_id: '33333333-3333-4333-8333-333333333333',
              pickup_lat: 32.72,
              pickup_lng: -117.16,
              dropoff_lat: 32.73,
              dropoff_lng: -117.15,
              pickup_label: 'Little Italy',
              dropoff_label: 'Balboa Park',
              total_cents: 285,
              request_filters: { mode: 'best', minSeats: 1 },
            },
          ]),
          { status: 200 },
        )
      }
      if (url.includes('/rpc/claim_ride_quote_slot')) return new Response('null', { status: 200 })
      if (url.includes('/rpc/ride_settings')) {
        return new Response(JSON.stringify({ approximate_pilot_routing: true, pilot_mode: true, quote_nearest_drivers: 8 }), { status: 200 })
      }
      if (url.includes('operator_fee_disclosure')) return new Response('[]', { status: 200 })
      if (url.includes('/rpc/matching_online_driver_presence')) return new Response('[]', { status: 200 })
      return new Response(JSON.stringify({ error: url }), { status: 500 })
    }
    const response = await handleRidesRequest(
      new Request('http://rides.test', {
        method: 'POST',
        headers: { authorization: 'Bearer user-token', 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'recheck', quoteId }),
      }),
      runtime(
        { SUPABASE_URL: 'http://supabase.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' },
        fetchImpl,
      ),
    )
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'that driver is no longer available' })
  })

  it('asks only the nearest drivers and keeps a stored seat count', async () => {
    const drivers = [
      '33333333-3333-4333-8333-333333333331',
      '33333333-3333-4333-8333-333333333332',
      '33333333-3333-4333-8333-333333333333',
    ]
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input)
      if (url.endsWith('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', app_metadata: { app_role: 'rider' } }), { status: 200 })
      }
      if (url.includes('/rpc/claim_ride_quote_slot')) return new Response('null', { status: 200 })
      if (url.includes('/rpc/ride_settings')) {
        return new Response(
          JSON.stringify({ approximate_pilot_routing: true, pilot_mode: true, quote_nearest_drivers: 1, decline_grace_seconds: 45 }),
          { status: 200 },
        )
      }
      if (url.includes('operator_fee_disclosure')) {
        return new Response(JSON.stringify([{ human_trip_fee_cents: 86, autonomous_trip_fee_cents: null, margin_ppm: 0 }]), { status: 200 })
      }
      if (url.includes('/rpc/matching_online_driver_presence')) {
        return new Response(
          JSON.stringify(
            drivers.map((id, index) => ({
              driver_user_id: id,
              latitude: 32.72 + index * 0.05,
              longitude: -117.16,
              updated_at: '2026-12-29T18:00:00Z',
            })),
          ),
          { status: 200 },
        )
      }
      if (url.includes('/driver_profiles?')) {
        return new Response(
          JSON.stringify(
            drivers.map((id) => ({
              user_id: id,
              first_name: 'Sam',
              accepts_pets: false,
              pet_fee_cents: 0,
              accepts_stops: false,
              include_new_riders: true,
              rating_milli: null,
              review_count: 0,
            })),
          ),
          { status: 200 },
        )
      }
      if (url.includes('/driver_rates?')) {
        return new Response(
          JSON.stringify(drivers.map((id) => ({ user_id: id, per_mile_microcents: 92000000, per_minute_microcents: 30000000 }))),
          { status: 200 },
        )
      }
      if (url.includes('/vehicles?')) {
        return new Response(
          JSON.stringify(drivers.map((id) => ({ driver_user_id: id, make: 'Honda', model: 'Civic', seats: 5 }))),
          { status: 200 },
        )
      }
      if (url.includes('/driver_assignment_locks?')) return new Response('[]', { status: 200 })
      if (url.includes('/driver_approvals?')) {
        return new Response(JSON.stringify(drivers.map((id) => ({ driver_user_id: id }))), { status: 200 })
      }
      if (url.includes('/rpc/store_ride_quotes')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { p_quotes?: { seats?: number; driver_user_id?: string }[] }
        expect(body.p_quotes).toHaveLength(1)
        expect(body.p_quotes?.[0]?.seats).toBe(5)
        expect(body.p_quotes?.[0]?.driver_user_id).toBe(drivers[0])
        return new Response('null', { status: 200 })
      }
      return new Response(JSON.stringify({ error: url }), { status: 500 })
    }
    const response = await handleRidesRequest(
      new Request('http://rides.test', {
        method: 'POST',
        headers: { authorization: 'Bearer user-token', 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'quote',
          pickup: { lat: 32.72, lng: -117.16, name: 'Current location', subtitle: 'Little Italy' },
          dropoff: { lat: 32.73, lng: -117.15, name: 'Balboa Park' },
          filters: { mode: 'cheapest', minSeats: 4, minRating: null, includeNewDrivers: true, maxPickupMinutes: 15 },
        }),
      }),
      runtime(
        { SUPABASE_URL: 'http://supabase.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' },
        fetchImpl,
      ),
    )
    expect(response.status).toBe(200)
    const payload = (await response.json()) as { askedCount: number; options: { seats: number }[]; approximateRouting: boolean }
    expect(payload.askedCount).toBe(1)
    expect(payload.options[0]?.seats).toBe(5)
    expect(payload.approximateRouting).toBe(true)
  })

  it('returns the Valhalla road route with the quote and fails when that route is missing', async () => {
    const shape = encodePolyline([
      { lat: 32.72, lng: -117.16 },
      { lat: 32.725, lng: -117.155 },
      { lat: 32.73, lng: -117.15 },
    ])
    const env = {
      SUPABASE_URL: 'http://supabase.test',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'service',
      ROUTING_PROVIDER: 'valhalla',
      VALHALLA_URL: 'http://valhalla.test',
    }
    const quoteBody = {
      action: 'quote',
      pickup: { lat: 32.72, lng: -117.16, name: 'Little Italy' },
      dropoff: { lat: 32.73, lng: -117.15, name: 'Balboa Park' },
    }
    const baseFetch = (routeBody: unknown): typeof fetch => {
      return async (input) => {
        const url = String(input)
        if (url.endsWith('/auth/v1/user')) {
          return new Response(JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', app_metadata: { app_role: 'rider' } }), { status: 200 })
        }
        if (url.includes('/rpc/claim_ride_quote_slot')) return new Response('null', { status: 200 })
        if (url.includes('/rpc/ride_settings')) {
          return new Response(JSON.stringify({ approximate_pilot_routing: false, pilot_mode: false, quote_nearest_drivers: 8 }), { status: 200 })
        }
        if (url.includes('operator_fee_disclosure')) return new Response('[]', { status: 200 })
        if (url.includes('/rpc/matching_online_driver_presence')) return new Response('[]', { status: 200 })
        if (url.startsWith('http://valhalla.test/route')) return new Response(JSON.stringify(routeBody), { status: 200 })
        return new Response(JSON.stringify({ error: url }), { status: 500 })
      }
    }
    const ok = await handleRidesRequest(
      new Request('http://rides.test', {
        method: 'POST',
        headers: { authorization: 'Bearer user-token', 'content-type': 'application/json' },
        body: JSON.stringify(quoteBody),
      }),
      runtime(env, baseFetch({ trip: { summary: { length: 2.2, time: 300 }, legs: [{ shape }] } })),
    )
    expect(ok.status).toBe(200)
    const payload = (await ok.json()) as { route: { lat: number; lng: number }[]; approximateRouting: boolean }
    expect(payload.approximateRouting).toBe(false)
    expect(payload.route.length).toBeGreaterThan(2)

    const failed = await handleRidesRequest(
      new Request('http://rides.test', {
        method: 'POST',
        headers: { authorization: 'Bearer user-token', 'content-type': 'application/json' },
        body: JSON.stringify(quoteBody),
      }),
      runtime(env, baseFetch({ trip: { summary: { length: 2.2, time: 300 }, legs: [{}] } })),
    )
    expect(failed.status).toBe(400)
    expect(await failed.json()).toEqual({ error: 'Valhalla returned no route line.' })
  })

  it('ignores approximate routing when pilot mode is off', async () => {
    const env = {
      SUPABASE_URL: 'http://supabase.test',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'service',
      ROUTING_PROVIDER: 'osrm',
    }
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input)
      if (url.endsWith('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', app_metadata: { app_role: 'rider' } }), { status: 200 })
      }
      if (url.includes('/rpc/claim_ride_quote_slot')) return new Response('null', { status: 200 })
      if (url.includes('/rpc/ride_settings')) {
        return new Response(JSON.stringify({ approximate_pilot_routing: true, pilot_mode: false, decline_grace_seconds: 45 }), { status: 200 })
      }
      if (url.includes('operator_fee_disclosure')) return new Response('[]', { status: 200 })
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

  it('accepts the matching server token and refuses a same-length mismatch', async () => {
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input)
      if (url.includes('/rpc/list_unsettled_rides')) return new Response('[]', { status: 200 })
      return new Response(JSON.stringify({ error: url }), { status: 500 })
    }
    const accepted = await handleRidesRequest(
      new Request('http://rides.test', {
        method: 'POST',
        headers: { authorization: 'Bearer server-token', 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'retrySettlements' }),
      }),
      runtime(
        {
          PAYMENTS_SERVER_TOKEN: 'server-token',
          SUPABASE_URL: 'http://supabase.test',
          SUPABASE_ANON_KEY: 'anon',
          SUPABASE_SERVICE_ROLE_KEY: 'service',
        },
        fetchImpl,
      ),
    )
    expect(accepted.status).toBe(200)
    const refused = await handleRidesRequest(
      new Request('http://rides.test', {
        method: 'POST',
        headers: { authorization: 'Bearer server-tokeN', 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'retrySettlements' }),
      }),
      runtime({ PAYMENTS_SERVER_TOKEN: 'server-token' }, fetch),
    )
    expect(refused.status).toBe(403)
  })

  it('refuses settlement retry without the server token', async () => {
    const response = await handleRidesRequest(
      new Request('http://rides.test', {
        method: 'POST',
        headers: { authorization: 'Bearer user-token', 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'retrySettlements' }),
      }),
      runtime({ PAYMENTS_SERVER_TOKEN: 'server-token' }, fetch),
    )
    expect(response.status).toBe(403)
  })

  it('requires a signed-in user', async () => {
    const response = await handleRidesRequest(
      new Request('http://rides.test', { method: 'POST', body: JSON.stringify({ action: 'quote' }) }),
      runtime({}, fetch),
    )
    expect(response.status).toBe(403)
  })
})
