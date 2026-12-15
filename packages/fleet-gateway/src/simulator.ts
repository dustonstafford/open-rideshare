import { randomBytes } from 'node:crypto'
import type { TripUsage } from '@open-rideshare/engine'
import { listen } from './http.js'
import { InMemoryFleetGateway } from './memory.js'
import type { FleetProvider } from './provider.js'
import { ReplayCache, verifyWebhook, type WebhookTransport } from './webhook.js'
import type { Clock, RideOffer, ServiceAreaPolygon, SupportMessage } from './types.js'

/** A box that stands in for a downtown service area. It is not a real permit boundary. */
export const DOWNTOWN: ServiceAreaPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [-122.42, 37.76],
      [-122.38, 37.76],
      [-122.38, 37.8],
      [-122.42, 37.8],
      [-122.42, 37.76],
    ],
  ],
}

/** A smaller box inside {@link DOWNTOWN}. */
export const INNER: ServiceAreaPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [-122.41, 37.77],
      [-122.39, 37.77],
      [-122.39, 37.79],
      [-122.41, 37.79],
      [-122.41, 37.77],
    ],
  ],
}

export const SAMPLE_TRIP: TripUsage = {
  occupiedMilliMiles: 5_000,
  occupiedSeconds: 600,
  pickupMilliMiles: 800,
  pickupSeconds: 120,
  returnExtraMilliMiles: 0,
  returnExtraSeconds: 0,
  stopWaitSeconds: 0,
  pickupWaitSeconds: 0,
}

const INSIDE = { lng: -122.4, lat: 37.78 }

export interface SimulationReport {
  fleetId: string
  fleetName: string
  vehicleCount: number
  accepted: number
  declined: number
  expired: number
  completed: number
  remoteAssists: number
  cleaningClaims: number
  supportReplies: number
  supplyCount: number
}

interface ScriptedCar {
  name: string
  make: string
  model: string
  seats: number
  wheelchairAccessible: boolean
  petPolicy: 'no_pets' | 'pets_allowed'
  petFeeCents: number
  cleaningCapCents: number | null
  serviceArea: ServiceAreaPolygon
  /** What this car does with the first offer the script sends it. */
  decision: 'accept' | 'decline' | 'expire'
  wheelchairRequest?: boolean
  pets?: boolean
  remoteAssist?: boolean
  cleaningClaim?: boolean
}

const CARS: ScriptedCar[] = [
  {
    name: 'Northline 1',
    make: 'Northline',
    model: 'S4',
    seats: 4,
    wheelchairAccessible: false,
    petPolicy: 'no_pets',
    petFeeCents: 0,
    cleaningCapCents: null,
    serviceArea: DOWNTOWN,
    decision: 'accept',
    remoteAssist: true,
  },
  {
    name: 'Northline Ramp',
    make: 'Northline',
    model: 'Ramp',
    seats: 3,
    wheelchairAccessible: true,
    petPolicy: 'no_pets',
    petFeeCents: 0,
    cleaningCapCents: null,
    serviceArea: DOWNTOWN,
    decision: 'accept',
    wheelchairRequest: true,
  },
  {
    name: 'Northline Pet',
    make: 'Northline',
    model: 'Companion',
    seats: 4,
    wheelchairAccessible: false,
    petPolicy: 'pets_allowed',
    petFeeCents: 300,
    cleaningCapCents: 2_000,
    serviceArea: DOWNTOWN,
    decision: 'decline',
  },
  {
    name: 'Northline Van',
    make: 'Northline',
    model: 'Van',
    seats: 6,
    wheelchairAccessible: false,
    petPolicy: 'no_pets',
    petFeeCents: 0,
    cleaningCapCents: null,
    serviceArea: DOWNTOWN,
    decision: 'expire',
  },
  {
    name: 'Northline Local',
    make: 'Northline',
    model: 'Local',
    seats: 4,
    wheelchairAccessible: false,
    petPolicy: 'no_pets',
    petFeeCents: 0,
    cleaningCapCents: null,
    serviceArea: INNER,
    decision: 'accept',
  },
]

/**
 * Example fleet adapter. The script asks it what to do with each offer.
 * A real fleet would decide from its own dispatcher.
 */
export class ExampleRobotaxiFleet implements FleetProvider {
  readonly seenOffers: RideOffer[] = []
  readonly support: SupportMessage[] = []
  suspendedReason: string | null = null

  constructor(readonly fleetId: string) {}

  onOffer(offer: RideOffer): 'accept' | 'decline' {
    this.seenOffers.push(offer)
    return 'accept'
  }

  onOfferExpired(offer: RideOffer): void {
    this.seenOffers.push(offer)
  }

  onSupportMessage(message: SupportMessage): void {
    this.support.push(message)
  }

  onSuspended(reason: string): void {
    this.suspendedReason = reason
  }
}

class ManualClock implements Clock {
  constructor(private current: Date) {}

  now(): Date {
    return this.current
  }

  advance(milliseconds: number): void {
    this.current = new Date(this.current.getTime() + milliseconds)
  }
}

/**
 * Registers about five robotaxis, takes them online, and runs offers through the reference gateway.
 * The HTTP calls are the fleet. Operator approval and offer creation use the server interface.
 */
export async function runFleetSimulation(): Promise<SimulationReport> {
  const clock = new ManualClock(new Date('2026-06-01T15:00:00.000Z'))
  const inbox: { type: string; data: Record<string, unknown> }[] = []
  const replay = new ReplayCache()
  let secret = ''
  const transport: WebhookTransport = {
    deliver(delivery) {
      verifyWebhook({
        secret,
        timestampHeader: delivery.headers['x-open-rideshare-timestamp'],
        eventId: delivery.headers['x-open-rideshare-event-id'],
        signatureHeader: delivery.headers['x-open-rideshare-signature'],
        body: delivery.body,
        now: clock.now(),
        replay,
      })
      const parsed = JSON.parse(delivery.body) as { type: string; data: Record<string, unknown> }
      inbox.push({ type: parsed.type, data: parsed.data })
    },
  }
  const gateway = new InMemoryFleetGateway({
    regionId: 'none',
    clock,
    transport,
  })
  const created = gateway.createFleet({
    name: 'Northline',
    webhookUrl: 'http://127.0.0.1/hooks',
  })
  secret = created.webhookSecret
  const provider = new ExampleRobotaxiFleet(created.fleet.id)
  gateway.recordInsurance(created.fleet.id, { policyNumber: 'POL-100', expiresOn: '2027-12-31' })
  gateway.recordDispatchAgreement(created.fleet.id, {
    fileRef: 'agreements/northline/dispatch.pdf',
    signedOn: '2026-01-15',
    fleetParty: 'Northline',
    operatorParty: 'City operator',
  })
  gateway.approveFleet(created.fleet.id)
  const server = await listen(gateway, {
    locationCapacity: 100,
    locationPerSecond: 100,
    mutationCapacity: 200,
    mutationPerSecond: 200,
    readCapacity: 100,
    readPerSecond: 100,
    anonymousCapacity: 50,
    anonymousPerSecond: 50,
  })
  try {
    const token = created.apiKey
    const vehicleIds: string[] = []
    for (const car of CARS) {
      const registered = await fleetCall(server.url, token, 'POST', '/v1/vehicles', {
        name: car.name,
        make: car.make,
        model: car.model,
        seats: car.seats,
        wheelchairAccessible: car.wheelchairAccessible,
        petPolicy: car.petPolicy,
        petFeeCents: car.petFeeCents,
        cleaningCapCents: car.cleaningCapCents,
        serviceArea: car.serviceArea,
      })
      const vehicleId = registered.vehicle.id as string
      vehicleIds.push(vehicleId)
      await fleetCall(server.url, token, 'PUT', `/v1/vehicles/${vehicleId}/rates`, {
        perMileMicrocents: 80_000_000,
        perMinuteMicrocents: 20_000_000,
        minimumFareCents: null,
      })
      await fleetCall(server.url, token, 'POST', `/v1/vehicles/${vehicleId}/availability`, { online: true })
      await fleetCall(server.url, token, 'POST', `/v1/vehicles/${vehicleId}/location`, INSIDE)
    }
    const rampId = vehicleIds[1]
    if (!rampId) throw new Error('missing ramp vehicle')
    gateway.verifyWheelchairAccess(created.fleet.id, rampId, true)

    for (let index = 0; index < CARS.length; index += 1) {
      const car = CARS[index]
      const vehicleId = vehicleIds[index]
      if (!car || !vehicleId) continue
      inbox.length = 0
      const offer = gateway.createOffer({
        vehicleId,
        riderId: `rider_${index + 1}`,
        pickup: INSIDE,
        dropoff: { lng: -122.401, lat: 37.781 },
        pickupLabel: 'Market St',
        dropoffLabel: 'Ferry Building',
        seats: 1,
        wheelchairAccessible: car.wheelchairRequest === true,
        pets: car.pets === true,
        serviceAnimal: false,
        trip: SAMPLE_TRIP,
      })
      const createdEvent = inbox.find((event) => event.type === 'offer.created')
      if (!createdEvent) throw new Error(`no offer webhook for ${car.name}`)
      if (car.decision === 'expire') {
        provider.onOfferExpired(offer)
        clock.advance(46_000)
        gateway.tick(clock.now())
        continue
      }
      if (car.decision === 'decline') {
        provider.onOffer(offer)
        await fleetCall(server.url, token, 'POST', `/v1/offers/${offer.id}/decline`, {})
        continue
      }
      if (provider.onOffer(offer) !== 'accept') throw new Error(`fleet refused ${car.name}`)
      const accepted = await fleetCall(server.url, token, 'POST', `/v1/offers/${offer.id}/accept`, {})
      const tripId = accepted.trip.id as string
      await fleetCall(server.url, token, 'POST', `/v1/trips/${tripId}/status`, { status: 'en_route' })
      if (car.remoteAssist) {
        await fleetCall(server.url, token, 'POST', `/v1/trips/${tripId}/status`, {
          status: 'remote_assist',
          note: 'Remote assistant confirmed the curb.',
        })
      }
      await fleetCall(server.url, token, 'POST', `/v1/trips/${tripId}/status`, { status: 'arrived' })
      await fleetCall(server.url, token, 'POST', `/v1/trips/${tripId}/status`, { status: 'in_trip' })
      await fleetCall(server.url, token, 'POST', `/v1/trips/${tripId}/status`, { status: 'completed' })
    }

    const pet = CARS[2]
    const petId = vehicleIds[2]
    if (!pet || !petId) throw new Error('missing pet vehicle')
    inbox.length = 0
    const petOffer = gateway.createOffer({
      vehicleId: petId,
      riderId: 'rider_pet',
      pickup: INSIDE,
      dropoff: { lng: -122.401, lat: 37.781 },
      pickupLabel: 'Market St',
      dropoffLabel: 'Ferry Building',
      seats: 1,
      wheelchairAccessible: false,
      pets: true,
      serviceAnimal: false,
      trip: SAMPLE_TRIP,
    })
    if (provider.onOffer(petOffer) !== 'accept') throw new Error('pet offer was not accepted')
    const petAccepted = await fleetCall(server.url, token, 'POST', `/v1/offers/${petOffer.id}/accept`, {})
    const petTripId = petAccepted.trip.id as string
    for (const status of ['en_route', 'arrived', 'in_trip', 'completed']) {
      await fleetCall(server.url, token, 'POST', `/v1/trips/${petTripId}/status`, { status })
    }
    await fleetCall(server.url, token, 'POST', `/v1/trips/${petTripId}/claims`, {
      kind: 'cleaning',
      amountCents: pet.cleaningCapCents,
      note: 'Pet hair on the rear seat.',
      photoCount: 2,
    })

    inbox.length = 0
    gateway.openSupport({
      fleetId: created.fleet.id,
      riderId: 'rider_pet',
      tripId: petTripId,
      body: 'The cabin light stayed on.',
    })
    const support = inbox.find((event) => event.type === 'support.message')
    const supportMessage = support?.data.message as SupportMessage | undefined
    const threadId = support?.data.threadId
    if (!supportMessage || typeof threadId !== 'string') throw new Error('missing support webhook')
    provider.onSupportMessage(supportMessage)
    await fleetCall(server.url, token, 'POST', `/v1/support/threads/${threadId}/messages`, {
      body: 'We reset the cabin light. Sorry about that.',
    })

    const snapshot = gateway.inspect()
    const fleetAudit = snapshot.audit.filter((event) => event.fleetId === created.fleet.id)
    return {
      fleetId: created.fleet.id,
      fleetName: created.fleet.name,
      vehicleCount: vehicleIds.length,
      accepted: snapshot.offers.filter((offer) => offer.status === 'accepted').length,
      declined: snapshot.offers.filter((offer) => offer.status === 'declined').length,
      expired: snapshot.offers.filter((offer) => offer.status === 'expired').length,
      completed: snapshot.trips.filter((trip) => trip.phase === 'completed').length,
      remoteAssists: fleetAudit.filter((event) => event.kind === 'remote_assist').length,
      cleaningClaims: snapshot.claims.length,
      supportReplies: fleetAudit.filter((event) => event.kind === 'support_replied').length,
      supplyCount: gateway.listOnlineSupply().length,
    }
  } finally {
    await server.close()
  }
}

async function fleetCall(
  baseUrl: string,
  token: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<Record<string, any>> {
  const headers: Record<string, string> = { authorization: `Bearer ${token}` }
  if (method !== 'GET') {
    headers['content-type'] = 'application/json'
    headers['idempotency-key'] = `sim_${randomBytes(8).toString('hex')}`
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  })
  const payload = (await response.json()) as Record<string, unknown>
  if (!response.ok) {
    throw new Error(`${method} ${path} returned ${response.status}: ${JSON.stringify(payload)}`)
  }
  return payload
}
