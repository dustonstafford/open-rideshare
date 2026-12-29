import { describe, expect, it } from 'vitest'
import {
  DEMO_KEYS,
  DEMO_OPERATORS,
  DEMO_RATES,
  OperatorProtocolServer,
  ProtocolError,
  buildHandoffUrl,
  coarsenPoint,
  driverLockKey,
  feeSplit,
  memoryAssignmentLock,
  parseDiscovery,
  parseHandoff,
  parseQuoteQuery,
  parseQuoteRequest,
  rankQuotes,
  signDocument,
  verifyDocument,
} from '../src/index.js'

const pickup = { lat: 32.715736, lng: -117.161087 }
const dropoff = { lat: 32.734148, lng: -117.144553 }

function server(now = new Date('2026-12-28T18:00:00.000Z')) {
  return new OperatorProtocolServer({
    discovery: DEMO_OPERATORS.home,
    privateKeyPkcs8: DEMO_KEYS.home.privateKey,
    rates: DEMO_RATES.home,
    now: () => now,
    peers: [
      {
        operatorId: DEMO_OPERATORS.harbor.operatorId,
        name: DEMO_OPERATORS.harbor.name,
        region: DEMO_OPERATORS.harbor.region,
        discoveryUrl: 'https://harbor.example.com/v1/public/operator',
        appUrl: DEMO_OPERATORS.harbor.appUrl,
      },
    ],
  })
}

describe('public quote input', () => {
  it('coarsens coordinates and refuses rider personal data', () => {
    const request = parseQuoteRequest({
      version: 1,
      pickupLat: pickup.lat,
      pickupLng: pickup.lng,
      dropoffLat: dropoff.lat,
      dropoffLng: dropoff.lng,
      region: 'us-ca',
    })
    expect(request.pickup).toEqual(coarsenPoint(pickup))
    expect(request.pickup.lat).toBe(32.716)
    expect(() =>
      parseQuoteRequest({
        version: 1,
        pickupLat: pickup.lat,
        pickupLng: pickup.lng,
        dropoffLat: dropoff.lat,
        dropoffLng: dropoff.lng,
        email: 'rider@example.com',
      }),
    ).toThrow(ProtocolError)
    expect(() => parseQuoteQuery('version=1&pickupLat=999&pickupLng=0&dropoffLat=0&dropoffLng=0')).toThrow(/coordinate/)
    expect(() => parseQuoteRequest({ version: 2, pickup, dropoff })).toThrow(/version/)
  })
})

describe('fee split', () => {
  it('keeps money in integer cents and the two shares at 100%', () => {
    const split = feeSplit(1720, 120)
    expect(split.priceCents).toBe(1840)
    expect(split.operatorFeeCents + split.driverShareCents).toBe(split.priceCents)
    expect(split.operatorFeeBps + split.driverShareBps).toBe(10_000)
    expect(() => feeSplit(10.5, 1)).toThrow(/cents/)
  })
})

describe('signed public API', () => {
  it('publishes a signed discovery document and a signed quote with the fee split', async () => {
    const api = server()
    const discovery = await api.handle({ method: 'GET', path: '/v1/public/operator' })
    expect(discovery.status).toBe(200)
    const doc = parseDiscovery(discovery.body)
    expect(doc.directoryFeeCents).toBe(0)
    expect(doc.fees.humanTripFeeCents).toBe(86)
    expect(await verifyDocument(doc, DEMO_KEYS.home.publicKey)).toBe(true)

    const quote = await api.handle({
      method: 'GET',
      path: '/v1/public/quote',
      query: `version=1&pickupLat=${pickup.lat}&pickupLng=${pickup.lng}&dropoffLat=${dropoff.lat}&dropoffLng=${dropoff.lng}&region=us-ca`,
    })
    expect(quote.status).toBe(200)
    const body = quote.body as Record<string, unknown>
    expect(body.priceCents).toBe((body.driverShareCents as number) + (body.operatorFeeCents as number))
    expect(body).not.toHaveProperty('email')
    expect(body).not.toHaveProperty('riderId')
    expect(await verifyDocument(body as { signature: string }, DEMO_KEYS.home.publicKey)).toBe(true)
    const tampered = { ...(body as { signature: string }), priceCents: 1 }
    expect(await verifyDocument(tampered, DEMO_KEYS.home.publicKey)).toBe(false)
  })

  it('lists operators with no directory fee and hides an out-of-range pickup', async () => {
    const api = server()
    const directory = await api.handle({ method: 'GET', path: '/v1/public/directory' })
    expect(directory.status).toBe(200)
    const body = directory.body as { directoryFeeCents: number; operators: unknown[]; signature: string }
    expect(body.directoryFeeCents).toBe(0)
    expect(body.operators).toHaveLength(2)
    expect(await verifyDocument(body, DEMO_KEYS.home.publicKey)).toBe(true)

    const far = await api.handle({
      method: 'GET',
      path: '/v1/public/quote',
      query: 'version=1&pickupLat=34.05&pickupLng=-118.25&dropoffLat=34.06&dropoffLng=-118.24&region=us-ca',
    })
    expect(far.status).toBe(404)
  })

  it('rate-limits anonymous quote traffic', async () => {
    const api = server()
    let last = 200
    for (let i = 0; i < 40; i += 1) {
      const result = await api.handle({
        method: 'GET',
        path: '/v1/public/operator',
        ip: '203.0.113.8',
        nowMs: 1_000,
      })
      last = result.status
      if (result.status === 429) {
        expect(result.headers['retry-after']).toBeTruthy()
        break
      }
    }
    expect(last).toBe(429)
  })
})

describe('compare ranking and handoff', () => {
  it('sorts by Best Match and hands off without rider personal data', async () => {
    const home = await server().quote(
      parseQuoteRequest({ version: 1, pickup, dropoff, region: 'us-ca' }),
    )
    const harborServer = new OperatorProtocolServer({
      discovery: DEMO_OPERATORS.harbor,
      privateKeyPkcs8: DEMO_KEYS.harbor.privateKey,
      rates: DEMO_RATES.harbor,
      now: () => new Date('2026-12-28T18:00:00.000Z'),
    })
    const harbor = await harborServer.quote(parseQuoteRequest({ version: 1, pickup, dropoff, region: 'us-ca' }))
    const ranked = rankQuotes([
      { ...home, home: true, operatorName: 'Open Rideshare', handoffUrl: DEMO_OPERATORS.home.handoffUrl },
      { ...harbor, home: false, operatorName: 'Harbor Co-op', handoffUrl: DEMO_OPERATORS.harbor.handoffUrl },
    ])
    expect(ranked[0]?.bestMatch).toBe(true)
    expect(ranked.some((row) => row.home)).toBe(true)
    expect(ranked[0]!.priceCents).toBeLessThanOrEqual(ranked[1]!.priceCents + 400)

    const href = buildHandoffUrl({
      handoffUrl: DEMO_OPERATORS.harbor.handoffUrl,
      quoteId: harbor.quoteId,
      pickup: harbor.pickup,
      dropoff: harbor.dropoff,
      region: 'us-ca',
    })
    expect(href).toContain('handoff=1')
    expect(href).not.toMatch(/email|phone|riderId|token/)
    expect(parseHandoff(href)?.quoteId).toBe(harbor.quoteId)
    expect(() => parseHandoff(`${href}&email=rider@example.com`)).toThrow(/personal/)
  })
})

describe('assignment lock', () => {
  it('uses the same hold for a driver that fleets use for a car', () => {
    const lock = memoryAssignmentLock()
    const key = driverLockKey('license-hash')
    expect(lock.tryHold(key, { operatorId: 'home', rideId: 'ride-1' })).toBe(true)
    expect(lock.tryHold(key, { operatorId: 'harbor', rideId: 'ride-2' })).toBe(false)
    lock.release(key, 'ride-1', 'harbor')
    expect(lock.held()).toHaveLength(1)
    lock.release(key, 'ride-1', 'home')
    expect(lock.held()).toEqual([])
  })
})

describe('discovery validation', () => {
  it('rejects a directory fee and an unsigned tamper after signing', async () => {
    const signed = await signDocument({ ...DEMO_OPERATORS.home }, DEMO_KEYS.home.privateKey)
    expect(parseDiscovery(signed).operatorId).toBe('open-rideshare')
    expect(() => parseDiscovery({ ...signed, directoryFeeCents: 25 })).toThrow(/directory fee/)
  })
})
