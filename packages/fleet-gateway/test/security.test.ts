import { describe, expect, it } from 'vitest'
import { recordSignedAgreement } from './agreement.js'
import { hashSecret, secretsMatch } from '../src/auth.js'
import { FleetHttpServer } from '../src/http.js'
import { API_KEY_OVERLAP_MS, InMemoryFleetGateway } from '../src/memory.js'
import { DEFAULT_RATE_LIMITS } from '../src/rate-limit.js'
import { ReplayCache, WEBHOOK_TOLERANCE_SECONDS, signWebhook, verifyWebhook, verifyWebhookSecrets } from '../src/webhook.js'
import type { ServiceAreaPolygon } from '../src/types.js'

const area: ServiceAreaPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ],
  ],
}

function gateway() {
  return new InMemoryFleetGateway({ regionId: 'none' })
}

describe('webhook URL', () => {
  it('allows https and localhost http, and rejects other schemes', () => {
    const server = gateway()
    const created = server.createFleet({ name: 'Northline', webhookUrl: 'https://fleet.example/hooks' })
    expect(created.fleet.webhookUrl).toBe('https://fleet.example/hooks')
    expect(server.setWebhook(created.fleet.id, 'http://127.0.0.1:9/hooks').webhookUrl).toBe('http://127.0.0.1:9/hooks')
    expect(() => server.setWebhook(created.fleet.id, 'http://fleet.example/hooks')).toThrow(/https/)
    expect(() => server.setWebhook(created.fleet.id, 'file://localhost/tmp/hook')).toThrow(/https/)
    const stripped = server.setWebhook(created.fleet.id, 'https://user:secret@fleet.example/hooks')
    expect(stripped.webhookUrl).toBe('https://fleet.example/hooks')
    expect(stripped.webhookUrl).not.toContain('secret')
  })
})

describe('API keys', () => {
  it('stores a hash and not the secret', () => {
    const server = gateway()
    const created = server.createFleet({ name: 'Northline' })
    const secret = created.apiKey.split('.')[2] ?? ''
    const snapshot = JSON.stringify(server.inspect())
    expect(secret.length).toBeGreaterThan(20)
    expect(snapshot).not.toContain(secret)
    expect(snapshot).not.toContain(created.webhookSecret)
    expect(snapshot).not.toContain(created.apiKey)
    expect(server.inspect().apiKeys[0]?.secretHash).toBe(hashSecret(secret))
    expect(server.authenticate(`Bearer ${created.apiKey}`)).toBe(created.fleet.id)
  })

  it('rejects a wrong secret and a revoked key', () => {
    const server = gateway()
    const created = server.createFleet({ name: 'Northline' })
    const http = new FleetHttpServer(server)
    const wrong = http.handle({
      method: 'GET',
      path: '/v1/vehicles',
      headers: { authorization: 'Bearer orsk.0123456789abcdef.not-the-secret-value' },
    })
    expect(wrong.status).toBe(401)
    server.revokeApiKey(created.fleet.id, created.keyId)
    const revoked = http.handle({
      method: 'GET',
      path: '/v1/vehicles',
      headers: { authorization: `Bearer ${created.apiKey}` },
    })
    expect(revoked.status).toBe(401)
    expect(secretsMatch(hashSecret('abc'), 'abd')).toBe(false)
  })

  it('keeps the previous key for 24 hours after rotation, and revoke cuts it off now', () => {
    let now = new Date('2026-06-01T00:00:00.000Z')
    const server = new InMemoryFleetGateway({ regionId: 'none', clock: { now: () => now } })
    const created = server.createFleet({ name: 'Northline' })
    const http = new FleetHttpServer(server)
    const rotated = server.rotateApiKey(created.fleet.id)
    const call = (token: string) =>
      http.handle({
        method: 'GET',
        path: '/v1/vehicles',
        headers: { authorization: `Bearer ${token}` },
      })
    expect(call(created.apiKey).status).toBe(200)
    expect(call(rotated.apiKey).status).toBe(200)
    now = new Date(now.getTime() + API_KEY_OVERLAP_MS - 1)
    expect(call(created.apiKey).status).toBe(200)
    now = new Date(now.getTime() + 1)
    expect(call(created.apiKey).status).toBe(401)
    expect(call(rotated.apiKey).status).toBe(200)

    const leaked = server.rotateApiKey(created.fleet.id)
    expect(call(rotated.apiKey).status).toBe(200)
    server.revokeApiKey(created.fleet.id, rotated.keyId)
    expect(call(rotated.apiKey).status).toBe(401)
    expect(call(leaked.apiKey).status).toBe(200)
  })

  it('keeps the previous webhook secret for 24 hours and stores only the vault name', () => {
    let now = new Date('2026-06-01T00:00:00.000Z')
    const server = new InMemoryFleetGateway({ regionId: 'none', clock: { now: () => now } })
    const created = server.createFleet({ name: 'Northline', webhookUrl: 'https://fleet.example/hooks' })
    expect(created.webhookSecretName).toMatch(/^fleet\/.+\/webhook\/1$/)
    expect(created.fleet.webhookSecretName).toBe(created.webhookSecretName)
    const rotated = server.rotateWebhookSecret(created.fleet.id)
    expect(rotated.webhookSecret).not.toBe(created.webhookSecret)
    expect(server.signingSecrets(created.fleet.id)).toEqual([rotated.webhookSecret, created.webhookSecret])
    const snapshot = JSON.stringify(server.inspect())
    expect(snapshot).toContain(rotated.webhookSecretName)
    expect(snapshot).not.toContain(created.webhookSecret)
    expect(snapshot).not.toContain(rotated.webhookSecret)
    now = new Date(now.getTime() + 60 * 60 * 1000)
    const again = server.rotateWebhookSecret(created.fleet.id)
    const during = server.signingSecrets(created.fleet.id)
    expect(during[0]).toBe(again.webhookSecret)
    expect(during.slice(1).sort()).toEqual([created.webhookSecret, rotated.webhookSecret].sort())
    now = new Date(new Date('2026-06-01T00:00:00.000Z').getTime() + API_KEY_OVERLAP_MS)
    expect(server.signingSecrets(created.fleet.id)).toEqual([again.webhookSecret, rotated.webhookSecret])
    now = new Date(now.getTime() + 60 * 60 * 1000)
    expect(server.signingSecrets(created.fleet.id)).toEqual([again.webhookSecret])
  })
})

describe('webhooks', () => {
  const secret = 'whsec_test'
  const body = '{"type":"offer.created"}'
  const now = new Date('2026-06-01T00:00:00.000Z')

  it('accepts a fresh signature and rejects tampering, skew, and replay', () => {
    const replay = new ReplayCache()
    const timestamp = Math.floor(now.getTime() / 1000)
    const signature = signWebhook({ secret, timestamp, eventId: 'evt_1', body })
    const ok = verifyWebhook({
      secret,
      timestampHeader: String(timestamp),
      eventId: 'evt_1',
      signatureHeader: `v1=${signature}`,
      body,
      now,
      replay,
    })
    expect(ok.eventId).toBe('evt_1')
    expect(() =>
      verifyWebhook({
        secret,
        timestampHeader: String(timestamp),
        eventId: 'evt_1',
        signatureHeader: `v1=${signature}`,
        body,
        now,
        replay,
      }),
    ).toThrow(/already used/)
    const other = new ReplayCache()
    expect(() =>
      verifyWebhook({
        secret,
        timestampHeader: String(timestamp),
        eventId: 'evt_2',
        signatureHeader: `v1=${signature}`,
        body: `${body} `,
        now,
        replay: other,
      }),
    ).toThrow(/signature/)
    expect(() =>
      verifyWebhook({
        secret,
        timestampHeader: String(timestamp - 301),
        eventId: 'evt_3',
        signatureHeader: `v1=${signWebhook({ secret, timestamp: timestamp - 301, eventId: 'evt_3', body })}`,
        body,
        now,
        replay: other,
      }),
    ).toThrow(/window/)
    expect(() =>
      verifyWebhook({
        secret,
        timestampHeader: String(timestamp - WEBHOOK_TOLERANCE_SECONDS),
        eventId: 'evt_edge',
        signatureHeader: `v1=${signWebhook({
          secret,
          timestamp: timestamp - WEBHOOK_TOLERANCE_SECONDS,
          eventId: 'evt_edge',
          body,
        })}`,
        body,
        now,
        replay: other,
      }),
    ).toThrow(/window/)
  })

  it('rejects a replay at the other edge of the timestamp window', () => {
    const timestamp = 1_700_000_000
    const edge = WEBHOOK_TOLERANCE_SECONDS - 1
    const signature = signWebhook({ secret, timestamp, eventId: 'evt_span', body })
    const replay = new ReplayCache()
    const first = verifyWebhook({
      secret,
      timestampHeader: String(timestamp),
      eventId: 'evt_span',
      signatureHeader: `v1=${signature}`,
      body,
      now: new Date((timestamp - edge) * 1000),
      replay,
    })
    expect(first.eventId).toBe('evt_span')
    expect(() =>
      verifyWebhook({
        secret,
        timestampHeader: String(timestamp),
        eventId: 'evt_span',
        signatureHeader: `v1=${signature}`,
        body,
        now: new Date((timestamp + edge) * 1000),
        replay,
      }),
    ).toThrow(/already used/)
  })

  it('rejects a truncated hex signature and a scientific-notation timestamp', () => {
    const replay = new ReplayCache()
    const timestamp = Math.floor(now.getTime() / 1000)
    const signature = signWebhook({ secret, timestamp, eventId: 'evt_hex', body })
    expect(() =>
      verifyWebhook({
        secret,
        timestampHeader: String(timestamp),
        eventId: 'evt_hex',
        signatureHeader: `v1=${signature}zzzz`,
        body,
        now,
        replay,
      }),
    ).toThrow(/signature/)
    expect(() =>
      verifyWebhook({
        secret,
        timestampHeader: '1e9',
        eventId: 'evt_sci',
        signatureHeader: `v1=${signWebhook({ secret, timestamp: 1_000_000_000, eventId: 'evt_sci', body })}`,
        body,
        now: new Date(1_000_000_000_000),
        replay,
      }),
    ).toThrow(/timestamp/)
  })

  it('accepts the previous webhook secret during the rotation window', () => {
    const previous = 'whsec_previous'
    const current = 'whsec_current'
    const timestamp = Math.floor(now.getTime() / 1000)
    const signature = signWebhook({ secret: previous, timestamp, eventId: 'evt_rotate', body })
    const checked = verifyWebhookSecrets({
      secrets: [current, previous],
      timestampHeader: String(timestamp),
      eventId: 'evt_rotate',
      signatureHeader: `v1=${signature}`,
      body,
      now,
      replay: new ReplayCache(),
    })
    expect(checked.eventId).toBe('evt_rotate')
  })
})

describe('idempotency and rate limits', () => {
  it('replays the same response and rejects a reused key with a different body', () => {
    const server = gateway()
    const created = server.createFleet({ name: 'Northline' })
    server.recordInsurance(created.fleet.id, { policyNumber: 'POL-100', expiresOn: '2027-12-31' })
    recordSignedAgreement(server, created.fleet.id)
    server.approveFleet(created.fleet.id)
    const http = new FleetHttpServer(server)
    const headers = {
      authorization: `Bearer ${created.apiKey}`,
      'idempotency-key': 'vehicle-create-001',
    }
    const body = {
      name: 'Car',
      make: 'Northline',
      model: 'S4',
      seats: 4,
      wheelchairAccessible: false,
      petPolicy: 'no_pets',
      serviceArea: area,
    }
    const first = http.handle({ method: 'POST', path: '/v1/vehicles', headers, body })
    const second = http.handle({ method: 'POST', path: '/v1/vehicles', headers, body })
    expect(first.status).toBe(201)
    expect(second.status).toBe(201)
    expect(second.headers['idempotent-replay']).toBe('true')
    expect(second.body).toEqual(first.body)
    expect(server.listVehicles(created.fleet.id)).toHaveLength(1)
    const conflict = http.handle({
      method: 'POST',
      path: '/v1/vehicles',
      headers,
      body: { ...body, name: 'Other' },
    })
    expect(conflict.status).toBe(409)
    const missing = http.handle({
      method: 'POST',
      path: '/v1/vehicles',
      headers: { authorization: headers.authorization },
      body,
    })
    expect(missing.status).toBe(400)
  })

  it('returns 429 when the mutation bucket is empty', () => {
    const server = gateway()
    const created = server.createFleet({ name: 'Northline' })
    server.recordInsurance(created.fleet.id, { policyNumber: 'POL-100', expiresOn: '2027-12-31' })
    recordSignedAgreement(server, created.fleet.id)
    server.approveFleet(created.fleet.id)
    const http = new FleetHttpServer(server, {
      ...DEFAULT_RATE_LIMITS,
      mutationCapacity: 1,
      mutationPerSecond: 0,
    })
    const body = {
      name: 'Car',
      make: 'Northline',
      model: 'S4',
      seats: 4,
      wheelchairAccessible: false,
      petPolicy: 'no_pets',
      serviceArea: area,
    }
    const send = (key: string) =>
      http.handle({
        method: 'POST',
        path: '/v1/vehicles',
        headers: { authorization: `Bearer ${created.apiKey}`, 'idempotency-key': key },
        body,
      })
    expect(send('one-vehicle-key').status).toBe(201)
    const limited = send('two-vehicle-key')
    expect(limited.status).toBe(429)
    expect(limited.headers['retry-after']).toBeTruthy()
  })
})
