import { describe, expect, it } from 'vitest'
import { recordSignedAgreement } from './agreement.js'
import { FleetHttpServer } from '../src/http.js'
import { InMemoryFleetGateway } from '../src/memory.js'
import { ReplayCache, verifyWebhook } from '../src/webhook.js'
import type { DemandZoneInput } from '../../matching/src/positioning.js'
import type { Clock, ServiceAreaPolygon } from '../src/types.js'

const area: ServiceAreaPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [-117.2, 32.7],
      [-117.1, 32.7],
      [-117.1, 32.8],
      [-117.2, 32.8],
      [-117.2, 32.7],
    ],
  ],
}

const northParkOnly: ServiceAreaPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [-117.145, 32.735],
      [-117.115, 32.735],
      [-117.115, 32.76],
      [-117.145, 32.76],
      [-117.145, 32.735],
    ],
  ],
}

const zones: DemandZoneInput[] = [
  {
    zoneId: 'hillcrest',
    label: 'Hillcrest',
    center: { lat: 32.748, lng: -117.161 },
    radiusMeters: 900,
    liveRequests: 3,
    recentRequests: 0,
    distinctRiderCount: 6,
  },
  {
    zoneId: 'north-park',
    label: 'North Park',
    center: { lat: 32.748, lng: -117.13 },
    radiusMeters: 900,
    liveRequests: 3,
    recentRequests: 0,
    distinctRiderCount: 6,
  },
]

class ManualClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return this.current
  }
}

function ready(name: string, webhookUrl = 'https://fleet.example/hooks') {
  const clock = new ManualClock(new Date('2026-12-21T18:00:00.000Z'))
  const transportDeliveries: { body: string; headers: Record<string, string> }[] = []
  const server = new InMemoryFleetGateway({
    regionId: 'none',
    clock,
    transport: {
      deliver(delivery) {
        transportDeliveries.push({ body: delivery.body, headers: delivery.headers })
      },
    },
  })
  const created = server.createFleet({ name, webhookUrl })
  server.recordInsurance(created.fleet.id, { policyNumber: 'POL-100', expiresOn: '2027-12-31' })
  recordSignedAgreement(server, created.fleet.id)
  return { server, created, clock, transportDeliveries }
}

function onlineCar(
  server: InMemoryFleetGateway,
  fleetId: string,
  name: string,
  point: { lng: number; lat: number },
  polygon = area,
) {
  const vehicle = server.registerVehicle(fleetId, {
    name,
    make: 'Northline',
    model: 'S4',
    seats: 4,
    wheelchairAccessible: false,
    petPolicy: 'no_pets',
    petFeeCents: 0,
    cleaningCapCents: null,
    serviceArea: polygon,
  })
  server.setRates(fleetId, vehicle.id, {
    perMileMicrocents: 80_000_000,
    perMinuteMicrocents: 20_000_000,
    minimumFareCents: null,
  })
  server.approveFleet(fleetId)
  server.setAvailability(fleetId, vehicle.id, true)
  return server.postLocation(fleetId, vehicle.id, point)
}

describe('fleet repositioning recommendations', () => {
  it('sends HMAC-signed advisory recommendations only to approved active fleets', () => {
    const northline = ready('Northline')
    const pending = northline.server.createFleet({ name: 'Harbor', webhookUrl: 'https://harbor.example/hooks' })
    northline.server.recordInsurance(pending.fleet.id, { policyNumber: 'POL-220', expiresOn: '2027-12-31' })
    recordSignedAgreement(northline.server, pending.fleet.id)
    const car = onlineCar(northline.server, northline.created.fleet.id, 'S4', { lng: -117.145, lat: 32.736 })

    const plan = northline.server.publishRepositionRecommendations({
      operatorId: 'city',
      zones,
      vehicles: [
        {
          vehicleId: 'human-1',
          driverId: 'human-1',
          operatorId: 'city',
          vehicleKind: 'human',
          fleetId: null,
          status: 'idle',
          location: { lat: 32.736, lng: -117.145 },
          observedAtMs: northline.clock.now().getTime(),
        },
      ],
    })

    expect(plan.summary.humanOnline).toBe(1)
    expect(plan.summary.autonomousOnline).toBe(1)
    expect(plan.recommendations.every((row) => row.advisory === true)).toBe(true)
    const fleetRecs = northline.server.listRepositionRecommendations(northline.created.fleet.id)
    expect(fleetRecs.advisory).toBe(true)
    expect(fleetRecs.recommendations.every((row) => row.vehicleId === car.id)).toBe(true)
    expect(() => northline.server.listRepositionRecommendations(pending.fleet.id)).toThrow(/not approved/)

    const delivery = northline.transportDeliveries.find((row) => row.body.includes('fleet.reposition_recommendations'))
    expect(delivery).toBeTruthy()
    const verified = verifyWebhook({
      secret: northline.created.webhookSecret,
      timestampHeader: delivery?.headers['x-open-rideshare-timestamp'],
      eventId: delivery?.headers['x-open-rideshare-event-id'],
      signatureHeader: delivery?.headers['x-open-rideshare-signature'],
      body: delivery?.body ?? '',
      now: northline.clock.now(),
      replay: new ReplayCache(),
    })
    expect(verified.body).toContain('Higher likelihood of getting a ride near')
    expect(northline.transportDeliveries.some((row) => row.body.includes(pending.fleet.id))).toBe(false)
  })

  it('respects a fleet service-area polygon and optional accept or dismiss with no penalty', () => {
    const { server, created, clock } = ready('Northline')
    const car = onlineCar(server, created.fleet.id, 'Local', { lng: -117.13, lat: 32.736 }, northParkOnly)
    server.publishRepositionRecommendations({ operatorId: 'city', zones })
    const listed = server.listRepositionRecommendations(created.fleet.id)
    expect(listed.recommendations[0]?.targetZoneId).toBe('north-park')

    const http = new FleetHttpServer(server)
    const headers = {
      authorization: `Bearer ${created.apiKey}`,
      'idempotency-key': 'repo-accept-1',
    }
    const accepted = http.handle({
      method: 'POST',
      path: `/v1/vehicles/${car.id}/reposition`,
      headers,
      body: { zoneId: 'north-park', etaSeconds: 240 },
    })
    expect(accepted.status).toBe(200)

    const afterAccept = server.publishRepositionRecommendations({ operatorId: 'city', zones })
    expect(afterAccept.summary.repositioning).toBe(1)
    expect(afterAccept.zones.find((zone) => zone.zoneId === 'north-park')?.incomingRepositioningCount).toBe(1)

    const dismissed = http.handle({
      method: 'POST',
      path: `/v1/vehicles/${car.id}/reposition/dismiss`,
      headers: { ...headers, 'idempotency-key': 'repo-dismiss-1' },
      body: { zoneId: 'north-park' },
    })
    expect(dismissed.status).toBe(200)
    expect(server.listAudit(created.fleet.id).some((event) => event.kind === 'reposition_dismissed')).toBe(true)

    const read = http.handle({
      method: 'GET',
      path: '/v1/reposition-recommendations',
      headers: { authorization: `Bearer ${created.apiKey}` },
    })
    expect(read.status).toBe(200)
    expect(clock.now().toISOString()).toContain('2026-12-21')
  })

  it('does not recommend a suspended fleet and keeps secrets out of inspect', () => {
    const { server, created } = ready('Northline')
    onlineCar(server, created.fleet.id, 'S4', { lng: -117.145, lat: 32.736 })
    server.publishRepositionRecommendations({ operatorId: 'city', zones })
    server.suspendFleet(created.fleet.id, 'Permit question.')
    expect(() => server.listRepositionRecommendations(created.fleet.id)).toThrow(/not approved/)
    const snapshot = JSON.stringify(server.inspect())
    expect(snapshot).not.toContain(created.webhookSecret)
    expect(snapshot).not.toContain(created.apiKey)
  })
})
