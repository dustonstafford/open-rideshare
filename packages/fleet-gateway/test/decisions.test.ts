import { describe, expect, it } from 'vitest'
import { recordSignedAgreement } from './agreement.js'
import {
  DEFAULT_ACCEPT_TIMEOUT_SECONDS,
  InMemoryFleetGateway,
} from '../src/memory.js'
import { expiryWarnings, incidentOverdue, shouldAutoPause } from '../src/compliance.js'
import { RecordingTransport, verifyWebhook, ReplayCache } from '../src/webhook.js'
import type { Clock, ServiceAreaPolygon } from '../src/types.js'

const area: ServiceAreaPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
      [0, 0],
    ],
  ],
}

class ManualClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return this.current
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms)
  }
}

const trip = {
  occupiedMilliMiles: 5_000,
  occupiedSeconds: 600,
  pickupMilliMiles: 800,
  pickupSeconds: 120,
  returnExtraMilliMiles: 0,
  returnExtraSeconds: 0,
  stopWaitSeconds: 0,
  pickupWaitSeconds: 0,
}

function started(clock = new ManualClock(new Date('2026-12-15T12:00:00.000Z'))) {
  const server = new InMemoryFleetGateway({ regionId: 'none', clock })
  const created = server.createFleet({ name: 'Northline', webhookUrl: 'https://fleet.example/hooks' })
  return { server, created, clock }
}

describe('accept window', () => {
  it('defaults to 45 seconds and still allows 5 to 120', () => {
    expect(DEFAULT_ACCEPT_TIMEOUT_SECONDS).toBe(45)
    expect(new InMemoryFleetGateway({ regionId: 'none' }).acceptTimeoutSeconds).toBe(45)
    expect(new InMemoryFleetGateway({ regionId: 'none', acceptTimeoutSeconds: 5 }).acceptTimeoutSeconds).toBe(5)
    expect(new InMemoryFleetGateway({ regionId: 'none', acceptTimeoutSeconds: 120 }).acceptTimeoutSeconds).toBe(120)
    expect(() => new InMemoryFleetGateway({ regionId: 'none', acceptTimeoutSeconds: 4 })).toThrow(/5 to 120/)
    expect(() => new InMemoryFleetGateway({ regionId: 'none', acceptTimeoutSeconds: 121 })).toThrow(/5 to 120/)
  })
})

describe('insurance, warnings, and auto-pause', () => {
  it('refuses approval without a policy number and expiry', () => {
    const { server, created } = started()
    expect(() => server.approveFleet(created.fleet.id)).toThrow(/insurance/)
    expect(() => server.recordInsurance(created.fleet.id, { policyNumber: 'POL-1', expiresOn: 'soon' })).toThrow(/date/)
    server.recordInsurance(created.fleet.id, { policyNumber: 'POL-1', expiresOn: '2026-12-01' })
    expect(() => server.approveFleet(created.fleet.id)).toThrow(/expired/)
    server.recordInsurance(created.fleet.id, { policyNumber: 'POL-1', expiresOn: '2027-06-01' })
    expect(() => server.approveFleet(created.fleet.id)).toThrow(/agreement/)
    const recorded = recordSignedAgreement(server, created.fleet.id)
    expect(recorded.dispatchAgreement).toEqual({
      fileRef: 'agreements/northline/dispatch.pdf',
      signedOn: '2026-01-15',
      fleetParty: 'Northline',
      operatorParty: 'City operator',
    })
    expect(JSON.stringify(recorded)).not.toContain('data:')
    expect(server.approveFleet(created.fleet.id).status).toBe('approved')
    expect(() =>
      server.recordDispatchAgreement(created.fleet.id, {
        fileRef: 'data:application/pdf;base64,AAAA',
        signedOn: '2026-01-15',
        fleetParty: 'Northline',
        operatorParty: 'City operator',
      }),
    ).toThrow(/reference/)
    expect(() =>
      server.recordDispatchAgreement(created.fleet.id, {
        fileRef: 'agreements/northline/dispatch.pdf',
        signedOn: '2027-01-01',
        fleetParty: 'Northline',
        operatorParty: 'City operator',
      }),
    ).toThrow(/future/)
    expect(() =>
      server.recordDispatchAgreement(created.fleet.id, {
        fileRef: 'agreements/northline/dispatch.pdf',
        signedOn: '2026-01-15',
        fleetParty: 'Northline',
        operatorParty: ' ',
      }),
    ).toThrow(/operator/)
  })

  it('warns 30 days ahead and pauses an approved fleet when insurance or a permit expires', () => {
    const now = new Date('2026-12-15T12:00:00.000Z')
    expect(expiryWarnings([{ label: 'Insurance', expiresOn: '2027-01-14' }], now)).toEqual([
      { label: 'Insurance', expiresOn: '2027-01-14', daysLeft: 30 },
    ])
    expect(expiryWarnings([{ label: 'Insurance', expiresOn: '2027-01-15' }], now)).toEqual([])
    expect(expiryWarnings([{ label: 'Insurance', expiresOn: '2026-12-14' }], now)).toEqual([])
    expect(
      shouldAutoPause({
        status: 'approved',
        insuranceExpiresOn: '2026-12-14',
        permitExpiries: [],
        now,
      }),
    ).toBe(true)
    expect(
      shouldAutoPause({
        status: 'approved',
        insuranceExpiresOn: '2027-06-01',
        permitExpiries: ['2026-12-14'],
        now,
      }),
    ).toBe(true)
    expect(
      shouldAutoPause({
        status: 'pending',
        insuranceExpiresOn: '2026-12-14',
        permitExpiries: [],
        now,
      }),
    ).toBe(false)

    const clock = new ManualClock(now)
    const server = new InMemoryFleetGateway({ regionId: 'us-ca', clock })
    const created = server.createFleet({ name: 'Northline', webhookUrl: 'https://fleet.example/hooks' })
    server.recordPermits(created.fleet.id, {
      tcpNumber: 'PSG001234',
      cpucDriverlessDeployment: { id: 'CPUC-1', expiresOn: '2027-01-10' },
      caDmvDriverlessDeployment: { id: 'DMV-1', expiresOn: '2027-06-01' },
    })
    server.recordInsurance(created.fleet.id, { policyNumber: 'POL-9', expiresOn: '2027-01-04' })
    recordSignedAgreement(server, created.fleet.id)
    server.approveFleet(created.fleet.id)
    const warnings = server.expiryWarnings(created.fleet.id)
    expect(warnings.map((item) => item.label).sort()).toEqual([
      'CPUC driverless deployment permit',
      'Insurance',
    ])
    const vehicle = server.registerVehicle(created.fleet.id, {
      name: 'S4',
      make: 'Northline',
      model: 'S4',
      seats: 4,
      wheelchairAccessible: false,
      petPolicy: 'no_pets',
      petFeeCents: 0,
      cleaningCapCents: null,
      serviceArea: area,
    })
    server.setRates(created.fleet.id, vehicle.id, {
      perMileMicrocents: 80_000_000,
      perMinuteMicrocents: 20_000_000,
      minimumFareCents: null,
    })
    server.setAvailability(created.fleet.id, vehicle.id, true)
    clock.advance(40 * 24 * 60 * 60 * 1000)
    server.tick()
    expect(server.eligibility(created.fleet.id).eligible).toBe(false)
    expect(server.inspect().fleets[0]?.status).toBe('paused')
    expect(server.listVehicles(created.fleet.id)[0]?.online).toBe(false)
    expect(() => server.setAvailability(created.fleet.id, vehicle.id, true)).toThrow(/expired|paused/i)
  })
})

describe('rider commands, complaints, incidents, and ratings', () => {
  it('signs unlock, honk, help, and emergency, and keeps the secret out of inspect', () => {
    const clock = new ManualClock(new Date('2026-12-15T12:00:00.000Z'))
    const transport = new RecordingTransport()
    const server = new InMemoryFleetGateway({ regionId: 'none', clock, transport })
    const created = server.createFleet({ name: 'Northline', webhookUrl: 'https://fleet.example/hooks' })
    server.recordInsurance(created.fleet.id, { policyNumber: 'POL-1', expiresOn: '2027-06-01' })
    recordSignedAgreement(server, created.fleet.id)
    server.approveFleet(created.fleet.id)
    const vehicle = server.registerVehicle(created.fleet.id, {
      name: 'S4',
      make: 'Northline',
      model: 'S4',
      seats: 4,
      wheelchairAccessible: false,
      petPolicy: 'no_pets',
      petFeeCents: 0,
      cleaningCapCents: null,
      serviceArea: area,
    })
    server.setRates(created.fleet.id, vehicle.id, {
      perMileMicrocents: 80_000_000,
      perMinuteMicrocents: 20_000_000,
      minimumFareCents: null,
    })
    server.setAvailability(created.fleet.id, vehicle.id, true)
    server.postLocation(created.fleet.id, vehicle.id, { lng: 0.5, lat: 0.5 })
    const offer = server.createOffer({
      vehicleId: vehicle.id,
      riderId: 'rider_1',
      pickup: { lng: 0.4, lat: 0.4 },
      dropoff: { lng: 1.2, lat: 1.2 },
      pickupLabel: 'A',
      dropoffLabel: 'B',
      seats: 1,
      wheelchairAccessible: false,
      pets: false,
      serviceAnimal: false,
      trip,
    })
    const accepted = server.acceptOffer(created.fleet.id, offer.id)
    const cancelRating = server.recordFleetCancel({ fleetId: created.fleet.id, tripId: accepted.trip.id })
    expect(cancelRating).toMatchObject({ stars: 1, automatic: true, note: 'Fleet cancelled after accept' })
    expect(() => server.recordFleetCancel({ fleetId: created.fleet.id, tripId: accepted.trip.id })).toThrow(/already/)
    const before = transport.deliveries.length
    const replay = new ReplayCache()
    for (const command of ['unlock', 'honk', 'help', 'emergency'] as const) {
      server.sendRiderCommand(accepted.trip.id, command)
      const delivery = transport.deliveries.at(-1)
      expect(delivery).toBeTruthy()
      const checked = verifyWebhook({
        secret: created.webhookSecret,
        timestampHeader: delivery?.headers['x-open-rideshare-timestamp'],
        eventId: delivery?.headers['x-open-rideshare-event-id'],
        signatureHeader: delivery?.headers['x-open-rideshare-signature'],
        body: delivery?.body ?? '',
        now: clock.now(),
        replay,
      })
      const parsed = JSON.parse(checked.body) as { type: string; data: { command: string } }
      expect(parsed.data.command).toBe(command)
    }
    expect(transport.deliveries.length - before).toBe(4)
    expect(transport.deliveries.map((delivery) => JSON.parse(delivery.body).type)).toEqual(
      expect.arrayContaining(['vehicle.unlock', 'vehicle.honk', 'assistance.requested', 'emergency.alert']),
    )
    const snapshot = JSON.stringify(server.inspect())
    expect(snapshot).not.toContain(created.webhookSecret)
    expect(snapshot).not.toContain(created.apiKey)

    const complaint = server.openComplaint({
      fleetId: created.fleet.id,
      riderId: 'rider_1',
      tripId: accepted.trip.id,
      body: 'The car stopped.',
    })
    expect(complaint.owner).toBe('fleet')
    expect(server.takeOverComplaint(complaint.id).owner).toBe('operator')

    server.pushStatus(created.fleet.id, accepted.trip.id, 'en_route')
    server.pushStatus(created.fleet.id, accepted.trip.id, 'arrived')
    server.pushStatus(created.fleet.id, accepted.trip.id, 'in_trip')
    const occurred = '2026-12-15T10:00:00.000Z'
    const late = server.reportIncident(created.fleet.id, {
      summary: 'Contact with a curb.',
      occurredAt: occurred,
      reportedAt: '2026-12-16T11:00:00.000Z',
    })
    expect(late.overdue).toBe(true)
    expect(incidentOverdue(Date.parse(occurred), Date.parse('2026-12-15T20:00:00.000Z'), clock.now().getTime())).toBe(false)
    const done = server.pushStatus(created.fleet.id, accepted.trip.id, 'completed')
    const rating = server.rateTrip({ tripId: done.id, riderId: 'rider_1', stars: 5, note: 'Smooth' })
    expect(rating.fleetId).toBe(created.fleet.id)
    expect(rating).not.toHaveProperty('driverId')
    const board = server.fleetDashboard(created.fleet.id)
    expect(board.carsOnline).toBe(1)
    expect(board.earningsCents).toBe(done.totalCents)
    expect(board.ratingCount).toBe(2)
    expect(board.ratingAverageMilli).toBe(3000)
    expect(() => server.recordFleetCancel({ fleetId: created.fleet.id, tripId: done.id })).toThrow(/accepted/)
    expect(board.incidents[0]?.overdue).toBe(true)
  })
})
