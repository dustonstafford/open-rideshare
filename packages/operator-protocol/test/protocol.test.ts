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
  bestMatchScore,
  rankQuotes,
  signDocument,
  verifyDocument,
  type RankableQuote,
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
    expect(ranked.some((row) => row.cheapest)).toBe(true)
    expect(ranked.some((row) => row.fastest)).toBe(true)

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

  it('does not let a short ETA and a high fee beat a clearly cheaper quote', () => {
    const ranked = rankQuotes([
      sampleQuote({
        operatorId: 'mesa-local',
        operatorName: 'Mesa Local',
        priceCents: 1677,
        etaMinutes: 4,
        operatorFeeCents: 190,
        driverShareCents: 1487,
        rating: 4.6,
      }),
      sampleQuote({
        operatorId: 'open-rideshare',
        operatorName: 'Open Rideshare',
        home: true,
        priceCents: 1616,
        etaMinutes: 6,
        operatorFeeCents: 86,
        driverShareCents: 1530,
        rating: 4.8,
      }),
      sampleQuote({
        operatorId: 'harbor-coop',
        operatorName: 'Harbor Co-op',
        priceCents: 1485,
        etaMinutes: 8,
        operatorFeeCents: 42,
        driverShareCents: 1443,
        rating: 4.9,
      }),
    ])
    expect(bestMatchScore({ priceCents: 1485, etaMinutes: 8 })).toBe(1485 + 8 * 25)
    expect(ranked.map((row) => row.operatorId)).toEqual(['harbor-coop', 'open-rideshare', 'mesa-local'])
    expect(ranked[0]?.bestMatch).toBe(true)
    expect(ranked.find((row) => row.operatorId === 'harbor-coop')?.cheapest).toBe(true)
    expect(ranked.find((row) => row.operatorId === 'mesa-local')?.fastest).toBe(true)
    expect(rankQuotes(ranked, 'cheapest')[0]?.operatorId).toBe('harbor-coop')
    expect(rankQuotes(ranked, 'fastest')[0]?.operatorId).toBe('mesa-local')
  })

  it('breaks a Best Match near-tie toward the lower operator fee', () => {
    const ranked = rankQuotes([
      sampleQuote({
        operatorId: 'high-fee',
        operatorName: 'High Fee',
        priceCents: 2000,
        etaMinutes: 5,
        operatorFeeCents: 200,
        driverShareCents: 1800,
        rating: 4.9,
      }),
      sampleQuote({
        operatorId: 'low-fee',
        operatorName: 'Low Fee',
        priceCents: 2020,
        etaMinutes: 5,
        operatorFeeCents: 40,
        driverShareCents: 1980,
        rating: 4.5,
      }),
    ])
    const high = bestMatchScore({ priceCents: 2000, etaMinutes: 5 })
    const low = bestMatchScore({ priceCents: 2020, etaMinutes: 5 })
    expect(low - high).toBeLessThanOrEqual(high * 0.03)
    expect(ranked[0]?.operatorId).toBe('low-fee')
    expect(ranked[0]?.bestMatch).toBe(true)
  })

  it('caps the ETA value so a long wait cannot dominate the fare', () => {
    expect(bestMatchScore({ priceCents: 1000, etaMinutes: 15 })).toBe(1000 + 15 * 25)
    expect(bestMatchScore({ priceCents: 1000, etaMinutes: 40 })).toBe(1000 + 15 * 25)
  })
})

function sampleQuote(
  partial: Pick<
    RankableQuote,
    'operatorId' | 'operatorName' | 'priceCents' | 'etaMinutes' | 'operatorFeeCents' | 'driverShareCents' | 'rating'
  > & { home?: boolean },
): RankableQuote {
  const priceCents = partial.priceCents
  return {
    protocol: 'open-rideshare-operator',
    version: 1,
    operatorId: partial.operatorId,
    quoteId: `${partial.operatorId}-1`,
    expiresAt: '2026-12-29T00:00:00.000Z',
    etaMinutes: partial.etaMinutes,
    rating: partial.rating,
    reviewCount: 10,
    currency: 'USD',
    pickup: { lat: 32.716, lng: -117.161 },
    dropoff: { lat: 32.734, lng: -117.145 },
    available: true,
    priceCents,
    operatorFeeCents: partial.operatorFeeCents,
    driverShareCents: partial.driverShareCents,
    operatorFeeBps: Math.round((partial.operatorFeeCents * 10_000) / priceCents),
    driverShareBps: 10_000 - Math.round((partial.operatorFeeCents * 10_000) / priceCents),
    signature: 'test',
    home: partial.home === true,
    operatorName: partial.operatorName,
    handoffUrl: 'https://rides.example.com/',
  }
}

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
