import { describe, expect, it } from 'vitest'
import { wageComparison } from '@open-rideshare/engine'
import { recordSignedAgreement } from './agreement.js'
import { InMemoryFleetGateway } from '../src/memory.js'
import { NONE_RIDER_LABEL, regionCheckpoint } from '../src/region.js'
import { applyAutonomousFilter, autonomousBadge, fareListFleetName } from '../src/rider.js'
import { proposition22Comparison, ridesForProposition22 } from '../src/wage.js'
import { RecordingTransport } from '../src/webhook.js'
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

const inner: ServiceAreaPolygon = {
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

class ManualClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return this.current
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms)
  }
}

function permits(expiresOn: string) {
  return {
    tcpNumber: 'PSG001234',
    cpucDriverlessDeployment: { id: 'CPUC-DRIVERLESS-1', expiresOn },
    caDmvDriverlessDeployment: { id: 'DMV-OL321A-1', expiresOn, reviewOn: null },
  }
}

function readyFleet(regionId: string, clock?: ManualClock) {
  const transport = new RecordingTransport()
  const server = new InMemoryFleetGateway({
    regionId,
    clock,
    transport,
    acceptTimeoutSeconds: 30,
    rateBounds: {
      wageModuleEnabled: true,
      floorPerMileMicrocents: 50_000_000,
      floorPerMinuteMicrocents: 10_000_000,
      ceilingPerMileMicrocents: null,
      ceilingPerMinuteMicrocents: null,
    },
  })
  const created = server.createFleet({ name: 'Northline', webhookUrl: 'https://fleet.example/hooks' })
  server.recordInsurance(created.fleet.id, { policyNumber: 'POL-100', expiresOn: '2027-12-31' })
  recordSignedAgreement(server, created.fleet.id)
  return { server, created, transport }
}

function registerOnline(server: InMemoryFleetGateway, fleetId: string, polygon = area) {
  const vehicle = server.registerVehicle(fleetId, {
    name: 'S4',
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
  server.setAvailability(fleetId, vehicle.id, true)
  return server.postLocation(fleetId, vehicle.id, { lng: 0.5, lat: 0.5 })
}

describe('region checkpoint', () => {
  it('blocks us-ca until both permits are recorded and unexpired', () => {
    const now = new Date('2026-06-01T12:00:00.000Z')
    const blocked = regionCheckpoint('us-ca').check({ now, permits: null })
    expect(blocked.eligible).toBe(false)
    expect(blocked.riderLabel).toBeNull()
    expect(blocked.reasons.join(' ')).toMatch(/CPUC/)
    expect(blocked.reasons.join(' ')).toMatch(/DMV/)
    const clock = new ManualClock(now)
    const { server, created } = readyFleet('us-ca', clock)
    expect(() => server.approveFleet(created.fleet.id)).toThrow(/CPUC/)
    server.recordPermits(created.fleet.id, permits('2026-06-01'))
    expect(server.approveFleet(created.fleet.id).status).toBe('approved')
    const vehicle = registerOnline(server, created.fleet.id)
    expect(vehicle.online).toBe(true)
    clock.advance(24 * 60 * 60 * 1000)
    server.tick()
    expect(server.listVehicles(created.fleet.id)[0]?.online).toBe(false)
    expect(server.listAudit(created.fleet.id).some((event) => event.kind === 'permit_blocked')).toBe(true)
    expect(() => server.setAvailability(created.fleet.id, vehicle.id, true)).toThrow(/expired/)
  })

  it('lets region none through with an informational label only', () => {
    const result = regionCheckpoint('none').check({ now: new Date(), permits: null })
    expect(result.eligible).toBe(true)
    expect(result.riderLabel).toBe(NONE_RIDER_LABEL)
    expect(result.reasons).toEqual([])
  })
})

describe('offers and trips', () => {
  it('quotes with the engine, accepts inside the timeout, and completes', () => {
    const clock = new ManualClock(new Date('2026-06-01T15:00:00.000Z'))
    const { server, created, transport } = readyFleet('none', clock)
    server.approveFleet(created.fleet.id)
    const vehicle = registerOnline(server, created.fleet.id)
    expect(() =>
      server.setRates(created.fleet.id, vehicle.id, {
        perMileMicrocents: 1_000,
        perMinuteMicrocents: 20_000_000,
        minimumFareCents: null,
      }),
    ).toThrow(/per-mile rate is below/)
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
    expect(offer.totalCents).toBeGreaterThan(0)
    expect(transport.deliveries.at(-1)?.headers['x-open-rideshare-signature']).toMatch(/^v1=/)
    const accepted = server.acceptOffer(created.fleet.id, offer.id)
    expect(accepted.trip.phase).toBe('accepted')
    server.pushStatus(created.fleet.id, accepted.trip.id, 'en_route')
    const assisted = server.pushStatus(created.fleet.id, accepted.trip.id, 'remote_assist', 'Checked the curb.')
    expect(assisted.phase).toBe('en_route')
    server.pushStatus(created.fleet.id, accepted.trip.id, 'arrived')
    server.pushStatus(created.fleet.id, accepted.trip.id, 'in_trip')
    const done = server.pushStatus(created.fleet.id, accepted.trip.id, 'completed')
    expect(done.phase).toBe('completed')
    expect(server.listOnlineSupply().map((row) => row.vehicleId)).toEqual([vehicle.id])
    expect(server.listOnlineSupply()[0]?.vehicleKind).toBe('autonomous')
    expect(server.listOnlineSupply()[0]?.providerId).toBe(created.fleet.id)
  })

  it('declines, expires, and refuses a point outside the polygon', () => {
    const clock = new ManualClock(new Date('2026-06-01T15:00:00.000Z'))
    const { server, created } = readyFleet('none', clock)
    server.approveFleet(created.fleet.id)
    const vehicle = registerOnline(server, created.fleet.id, inner)
    const offer = server.createOffer({
      vehicleId: vehicle.id,
      riderId: 'rider_1',
      pickup: { lng: 0.2, lat: 0.2 },
      dropoff: { lng: 0.8, lat: 0.8 },
      pickupLabel: 'A',
      dropoffLabel: 'B',
      seats: 1,
      wheelchairAccessible: false,
      pets: false,
      serviceAnimal: false,
      trip,
    })
    expect(server.declineOffer(created.fleet.id, offer.id).status).toBe('declined')
    const expiring = server.createOffer({
      vehicleId: vehicle.id,
      riderId: 'rider_2',
      pickup: { lng: 0.2, lat: 0.2 },
      dropoff: { lng: 0.8, lat: 0.8 },
      pickupLabel: 'A',
      dropoffLabel: 'B',
      seats: 1,
      wheelchairAccessible: false,
      pets: false,
      serviceAnimal: false,
      trip,
    })
    clock.advance(30_000)
    expect(() => server.acceptOffer(created.fleet.id, expiring.id)).toThrow(/timeout/)
    expect(server.listOffers(created.fleet.id).find((row) => row.id === expiring.id)?.status).toBe('expired')
    expect(() =>
      server.createOffer({
        vehicleId: vehicle.id,
        riderId: 'rider_3',
        pickup: { lng: 0.2, lat: 0.2 },
        dropoff: { lng: 1.5, lat: 1.5 },
        pickupLabel: 'A',
        dropoffLabel: 'Far',
        seats: 1,
        wheelchairAccessible: false,
        pets: false,
        serviceAnimal: false,
        trip,
      }),
    ).toThrow(/service area/)
  })

  it('matches wheelchair access and pets the way a human driver does, and records claims', () => {
    const { server, created } = readyFleet('none')
    server.approveFleet(created.fleet.id)
    const plain = registerOnline(server, created.fleet.id)
    const ramp = server.registerVehicle(created.fleet.id, {
      name: 'Ramp',
      make: 'Northline',
      model: 'Ramp',
      seats: 3,
      wheelchairAccessible: true,
      petPolicy: 'pets_allowed',
      petFeeCents: 300,
      cleaningCapCents: 2_000,
      serviceArea: area,
    })
    server.setRates(created.fleet.id, ramp.id, {
      perMileMicrocents: 80_000_000,
      perMinuteMicrocents: 20_000_000,
      minimumFareCents: null,
    })
    server.setAvailability(created.fleet.id, ramp.id, true)
    server.postLocation(created.fleet.id, ramp.id, { lng: 0.5, lat: 0.5 })
    expect(() =>
      server.createOffer({
        vehicleId: ramp.id,
        riderId: 'rider_wav',
        pickup: { lng: 0.4, lat: 0.4 },
        dropoff: { lng: 1.2, lat: 1.2 },
        pickupLabel: 'A',
        dropoffLabel: 'B',
        seats: 1,
        wheelchairAccessible: true,
        pets: false,
        serviceAnimal: false,
        trip,
      }),
    ).toThrow(/wheelchair/)
    server.verifyWheelchairAccess(created.fleet.id, ramp.id, true)
    const wav = server.createOffer({
      vehicleId: ramp.id,
      riderId: 'rider_wav',
      pickup: { lng: 0.4, lat: 0.4 },
      dropoff: { lng: 1.2, lat: 1.2 },
      pickupLabel: 'A',
      dropoffLabel: 'B',
      seats: 1,
      wheelchairAccessible: true,
      pets: false,
      serviceAnimal: false,
      trip,
    })
    expect(wav.petFeeCents).toBe(0)
    server.declineOffer(created.fleet.id, wav.id)
    expect(() =>
      server.createOffer({
        vehicleId: plain.id,
        riderId: 'rider_pet',
        pickup: { lng: 0.4, lat: 0.4 },
        dropoff: { lng: 1.2, lat: 1.2 },
        pickupLabel: 'A',
        dropoffLabel: 'B',
        seats: 1,
        wheelchairAccessible: false,
        pets: true,
        serviceAnimal: false,
        trip,
      }),
    ).toThrow(/pets/)
    const animal = server.createOffer({
      vehicleId: plain.id,
      riderId: 'rider_dog',
      pickup: { lng: 0.4, lat: 0.4 },
      dropoff: { lng: 1.2, lat: 1.2 },
      pickupLabel: 'A',
      dropoffLabel: 'B',
      seats: 1,
      wheelchairAccessible: false,
      pets: false,
      serviceAnimal: true,
      trip,
    })
    expect(animal.petFeeCents).toBe(0)
    server.declineOffer(created.fleet.id, animal.id)
    const pet = server.createOffer({
      vehicleId: ramp.id,
      riderId: 'rider_pet',
      pickup: { lng: 0.4, lat: 0.4 },
      dropoff: { lng: 1.2, lat: 1.2 },
      pickupLabel: 'A',
      dropoffLabel: 'B',
      seats: 1,
      wheelchairAccessible: false,
      pets: true,
      serviceAnimal: false,
      trip,
    })
    expect(pet.petFeeCents).toBe(300)
    expect(pet.totalCents).toBe(pet.quoteTotalCents + 300)
    server.declineOffer(created.fleet.id, pet.id)
    const both = server.createOffer({
      vehicleId: ramp.id,
      riderId: 'rider_both',
      pickup: { lng: 0.4, lat: 0.4 },
      dropoff: { lng: 1.2, lat: 1.2 },
      pickupLabel: 'A',
      dropoffLabel: 'B',
      seats: 1,
      wheelchairAccessible: false,
      pets: true,
      serviceAnimal: true,
      trip,
    })
    expect(both.petFeeCents).toBe(300)
    expect(both.cleaningCapCents).toBe(2_000)
    const accepted = server.acceptOffer(created.fleet.id, both.id)
    server.pushStatus(created.fleet.id, accepted.trip.id, 'en_route')
    const faulted = server.pushStatus(created.fleet.id, accepted.trip.id, 'vehicle_fault', 'Sensor fault.')
    expect(faulted.phase).toBe('faulted')
    expect(faulted.riderChargeCents).toBe(0)
    const replacement = server.recordReplacement(created.fleet.id, accepted.trip.id, 1800)
    expect(replacement.fleetReplacementCents).toBe(1800)
    expect(replacement.riderChargeCents).toBe(0)
    expect(() => server.recordReplacement(created.fleet.id, accepted.trip.id, 100)).toThrow(/already recorded/)
    const damage = server.reportClaim(created.fleet.id, accepted.trip.id, {
      kind: 'damage',
      amountCents: 4_000,
      note: 'Curb strike on the wheel.',
      photoCount: 1,
    })
    expect(damage.status).toBe('recorded')
    expect(() =>
      server.reportClaim(created.fleet.id, accepted.trip.id, {
        kind: 'cleaning',
        amountCents: 2_000,
        note: 'Hair.',
        photoCount: 1,
      }),
    ).toThrow(/completed/)
  })

  it('suspends a fleet, writes an audit row, and takes vehicles offline', () => {
    const { server, created } = readyFleet('none')
    server.approveFleet(created.fleet.id)
    const vehicle = registerOnline(server, created.fleet.id)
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
    server.suspendFleet(created.fleet.id, 'Permit question.')
    expect(server.listVehicles(created.fleet.id)[0]?.online).toBe(false)
    expect(server.listOffers(created.fleet.id).find((row) => row.id === offer.id)?.status).toBe('withdrawn')
    expect(server.listAudit(created.fleet.id).some((event) => event.kind === 'fleet_suspended')).toBe(true)
    expect(() => server.setAvailability(created.fleet.id, vehicle.id, true)).toThrow(/not approved/)
    server.reinstateFleet(created.fleet.id)
    expect(server.setAvailability(created.fleet.id, vehicle.id, true).online).toBe(true)
  })

  it('delivers rider support to the fleet and stores the reply', () => {
    const { server, created, transport } = readyFleet('none')
    server.approveFleet(created.fleet.id)
    const thread = server.openSupport({ fleetId: created.fleet.id, riderId: 'rider_1', body: 'Where is the car?' })
    expect(transport.deliveries.at(-1)?.body).toContain('support.message')
    const reply = server.replySupport(created.fleet.id, thread.id, 'It is on the corner.')
    expect(reply.from).toBe('fleet')
    expect(server.inspect().threads[0]?.messages).toHaveLength(2)
  })
})

describe('rider list and Proposition 22', () => {
  it('badges an autonomous fare and hides it only when the rider asks', () => {
    const items = [
      { id: 'human', vehicleKind: 'human' as const, fleetName: null },
      { id: 'av', vehicleKind: 'autonomous' as const, fleetName: 'Northline' },
    ]
    expect(autonomousBadge(items[0]!)).toBeNull()
    expect(autonomousBadge(items[1]!)).toBe('Self-driving')
    expect(applyAutonomousFilter(items, { vehiclePreference: 'autonomous' }).map((item) => item.id)).toEqual(['av'])
    expect(applyAutonomousFilter(items, { vehiclePreference: 'any' }).map((item) => item.id)).toEqual(['human', 'av'])
    expect(fareListFleetName(items[1]!)).toBe('Northline')
    expect(fareListFleetName(items[0]!)).toBeNull()
    expect(applyAutonomousFilter(items).map((item) => item.id)).toEqual(['human', 'av'])
    expect(applyAutonomousFilter(items, { hideAutonomous: true }).map((item) => item.id)).toEqual(['human'])
    expect(applyAutonomousFilter(items, {}).map((item) => item.id)).toEqual(['human', 'av'])
  })

  it('skips autonomous trips and leaves the human wage comparison unchanged', () => {
    const human = {
      vehicleKind: 'human' as const,
      engagedSeconds: 600,
      engagedMilliMiles: 5_000,
      driverEarningsCents: 1_500,
      tipsCents: 200,
      tollsCents: 0,
      airportFeesCents: 0,
      cleaningFeesCents: 0,
      serviceAreaId: 'downtown',
    }
    const autonomous = {
      ...human,
      vehicleKind: 'autonomous' as const,
      engagedSeconds: 9_999,
      engagedMilliMiles: 50_000,
      driverEarningsCents: 8_000,
    }
    const floors = { floorPerMinuteMicrocents: 30_000_000, floorPerMileMicrocents: 37_000_000 }
    const mixed = proposition22Comparison({ moduleEnabled: true, rides: [human, autonomous], ...floors })
    const humanOnly = wageComparison({ moduleEnabled: true, rides: [human], ...floors })
    expect(mixed).toEqual(humanOnly)
    expect(ridesForProposition22([human, autonomous])).toEqual([human])
    expect(proposition22Comparison({ moduleEnabled: false, rides: [human, autonomous], ...floors })).toBeNull()
    expect(wageComparison({ moduleEnabled: false, rides: [human], ...floors })).toBeNull()
  })

  it('lets a fleet set its own pickup grace and a max extra wait of zero', () => {
    const { server, created } = readyFleet('none')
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
    expect(vehicle.pickupGraceMinutes).toBe(2)
    expect(vehicle.maxExtraPickupWaitMinutes).toBe(10)
    const published = server.setRates(created.fleet.id, vehicle.id, {
      perMileMicrocents: 80_000_000,
      perMinuteMicrocents: 20_000_000,
      minimumFareCents: null,
      pickupGraceMinutes: 0,
      maxExtraPickupWaitMinutes: 0,
    })
    expect(published.pickupGraceMinutes).toBe(0)
    expect(published.maxExtraPickupWaitMinutes).toBe(0)
    expect(() =>
      server.setRates(created.fleet.id, vehicle.id, {
        perMileMicrocents: 80_000_000,
        perMinuteMicrocents: 20_000_000,
        minimumFareCents: null,
        pickupGraceMinutes: 6,
      }),
    ).toThrow(/0 to 5/)
  })
})

describe('pause and eligibility', () => {
  it('withdraws an open offer when insurance expires inside the accept window', () => {
    const clock = new ManualClock(new Date('2026-12-16T23:59:50.000Z'))
    const { server, created } = readyFleet('none', clock)
    server.recordInsurance(created.fleet.id, { policyNumber: 'POL-100', expiresOn: '2026-12-16' })
    server.approveFleet(created.fleet.id)
    const vehicle = registerOnline(server, created.fleet.id)
    const offer = server.createOffer({
      vehicleId: vehicle.id,
      riderId: 'rider_pause',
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
    clock.advance(10_000)
    server.tick()
    expect(server.inspect().fleets.find((fleet) => fleet.id === created.fleet.id)?.status).toBe('paused')
    expect(server.listOffers(created.fleet.id, 'withdrawn').some((row) => row.id === offer.id)).toBe(true)
    expect(() => server.acceptOffer(created.fleet.id, offer.id)).toThrow(/no longer open|paused|eligible|expired/)
  })

  it('refuses accept after insurance expires even before tick pauses the fleet', () => {
    const clock = new ManualClock(new Date('2026-12-16T23:59:50.000Z'))
    const { server, created } = readyFleet('none', clock)
    server.recordInsurance(created.fleet.id, { policyNumber: 'POL-100', expiresOn: '2026-12-16' })
    server.approveFleet(created.fleet.id)
    const vehicle = registerOnline(server, created.fleet.id)
    const offer = server.createOffer({
      vehicleId: vehicle.id,
      riderId: 'rider_expire',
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
    clock.advance(10_000)
    expect(() => server.acceptOffer(created.fleet.id, offer.id)).toThrow(/expired|insurance|eligible/)
    expect(server.listOffers(created.fleet.id, 'open').some((row) => row.id === offer.id)).toBe(true)
  })
})
