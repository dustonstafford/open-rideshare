import { randomBytes } from 'node:crypto'
import {
  EngineError,
  billBreakdown,
  assertMaxExtraPickupWaitMinutes,
  assertPickupGraceMinutes,
  checkPublishedRates,
  quoteFare,
  type CardFee,
  type RateBounds,
  type RateLine,
  type TripUsage,
} from '@open-rideshare/engine'
import { issueApiKey, issueWebhookSecret, parseApiToken, secretsMatch } from './auth.js'
import {
  agreementProblems,
  expiryWarnings,
  incidentOverdue,
  insuranceProblems,
  shouldAutoPause,
  type ExpiryWarning,
} from './compliance.js'
import { FleetGatewayError } from './errors.js'
import { toMatchingSupply, type MatchingSupply } from './matching.js'
import { pointInPolygon, assertPolygon } from './polygon.js'
import {
  fleetVehiclesToTracked,
  planFleetRepositioning,
  zoneCenterInServiceArea,
  type FleetRepositioningNotice,
  type PublishRepositioningInput,
  type VehiclePositioningState,
} from './reposition.js'
import type { FleetPositioningPlan, PositioningRecommendation, TrackedVehicle } from '../../matching/src/positioning.js'
import { permitExpiry, reviewDateError } from './permitExpiry.js'
import { regionCheckpoint, type AutonomousEligibility } from './region.js'
import { MemoryVault } from './vault.js'
import type {
  AuditActor,
  AuditEvent,
  ClaimKind,
  ClaimRecord,
  Clock,
  ComplaintRecord,
  DispatchAgreement,
  FleetDashboard,
  FleetRateInput,
  FleetRating,
  FleetRecord,
  FleetStatus,
  IncidentRecord,
  InsuranceRecord,
  RiderCommand,
  LngLat,
  OfferStatus,
  PetPolicy,
  RideOffer,
  ServiceAreaPolygon,
  SupportMessage,
  SupportThread,
  TripEvent,
  TripPhase,
  TripRecord,
  TripStatusPush,
  UsCaPermitInput,
  DmvDeploymentPermit,
  VehicleRecord,
} from './types.js'
import { systemClock } from './types.js'
import { RecordingTransport, signWebhook, webhookHeaders, type WebhookTransport } from './webhook.js'

export const DEFAULT_ACCEPT_TIMEOUT_SECONDS = 45

const DEFAULT_BOUNDS: RateBounds = {
  wageModuleEnabled: false,
  floorPerMileMicrocents: 0,
  floorPerMinuteMicrocents: 0,
  ceilingPerMileMicrocents: null,
  ceilingPerMinuteMicrocents: null,
}

export interface FleetGatewayOptions {
  /** Operator region. `us-ca` and `none` are the reference checkpoints. */
  regionId: string
  acceptTimeoutSeconds?: number
  rateBounds?: RateBounds
  operatorLines?: readonly RateLine[]
  operatorMarginPpm?: number
  card?: CardFee | null
  clock?: Clock
  transport?: WebhookTransport
}

export interface CreateFleetResult {
  fleet: FleetRecord
  /** Shown once. Later lookups store only the hash. */
  apiKey: string
  keyId: string
  /**
   * Shown once. The value is stored in Supabase Vault under `webhookSecretName`.
   * A hash cannot sign, so the secret is not a hash and it is not a column on the fleet.
   */
  webhookSecret: string
  /** Vault name for the current signing secret. This is what gets stored. */
  webhookSecretName: string
}

export interface RegisterVehicleInput {
  name: string
  make: string
  model: string
  seats: number
  wheelchairAccessible: boolean
  petPolicy: PetPolicy
  petFeeCents: number
  cleaningCapCents: number | null
  serviceArea: ServiceAreaPolygon
}

export interface CreateOfferInput {
  vehicleId: string
  riderId: string
  pickup: LngLat
  dropoff: LngLat
  pickupLabel: string
  dropoffLabel: string
  seats: number
  wheelchairAccessible: boolean
  pets: boolean
  serviceAnimal: boolean
  trip: TripUsage
  demandPremiumPpm?: number
}

/** Previous keys keep working this long after a rotation, then stop. */
export const API_KEY_OVERLAP_MS = 24 * 60 * 60 * 1000

interface StoredKey {
  keyId: string
  fleetId: string
  secretHash: string
  /** Set by an instant revoke. The key stops at this instant. */
  revokedAt: string | null
  /** Set by rotation. The previous key works until this instant, then stops. */
  retiresAt: string | null
}

/**
 * Operator-facing server. Fleet calls go through HTTP. Operator calls are methods on this object.
 * Persistence is the process memory. A SQL draft lives in docs/AV_FLEETS.md and is not applied here.
 */
export interface FleetGateway {
  createFleet(input: { name: string; webhookUrl?: string | null }): CreateFleetResult
  rotateApiKey(fleetId: string): { apiKey: string; keyId: string }
  revokeApiKey(fleetId: string, keyId: string): void
  /**
   * Puts a new signing secret in the vault and returns it once.
   * The previous secret keeps verifying for 24 hours, the same window as an API key.
   */
  rotateWebhookSecret(fleetId: string): { webhookSecret: string; webhookSecretName: string }
  /** Current secret, then any previous secret still inside the 24-hour window. */
  signingSecrets(fleetId: string): readonly string[]
  recordPermits(fleetId: string, permits: UsCaPermitInput): FleetRecord
  recordInsurance(fleetId: string, insurance: InsuranceRecord): FleetRecord
  recordDispatchAgreement(fleetId: string, agreement: DispatchAgreement): FleetRecord
  approveFleet(fleetId: string): FleetRecord
  suspendFleet(fleetId: string, reason: string): FleetRecord
  reinstateFleet(fleetId: string): FleetRecord
  expiryWarnings(fleetId: string, now?: Date): readonly ExpiryWarning[]
  sendRiderCommand(tripId: string, command: RiderCommand): void
  reportIncident(fleetId: string, input: { summary: string; occurredAt: string; reportedAt?: string | null }): IncidentRecord
  listIncidents(fleetId: string): readonly IncidentRecord[]
  rateTrip(input: { tripId: string; riderId: string; stars: number; note?: string }): FleetRating
  /** A fleet cancel after accept. One automatic star on the fleet. A decline is not this. */
  recordFleetCancel(input: { fleetId: string; tripId: string }): FleetRating
  openComplaint(input: { fleetId: string; riderId: string; tripId?: string | null; body: string }): ComplaintRecord
  takeOverComplaint(complaintId: string): ComplaintRecord
  listComplaints(fleetId: string): readonly ComplaintRecord[]
  fleetDashboard(fleetId: string): FleetDashboard
  verifyWheelchairAccess(fleetId: string, vehicleId: string, verified: boolean): VehicleRecord
  createOffer(input: CreateOfferInput): RideOffer
  openSupport(input: { fleetId: string; riderId: string; tripId?: string | null; body: string }): SupportThread
  tick(now?: Date): void
  listAudit(fleetId: string): readonly AuditEvent[]
  listOnlineSupply(): MatchingSupply[]
  eligibility(fleetId: string, now?: Date): AutonomousEligibility
  /**
   * Runs the shared anti-herding optimizer and delivers advisory repositioning
   * recommendations to approved, active fleets. Recommendations are optional.
   */
  publishRepositionRecommendations(input: PublishRepositioningInput): FleetPositioningPlan
  listRepositionRecommendations(fleetId: string): FleetRepositioningNotice
  /** Optional fleet acknowledgement that a car is heading toward a recommended zone. */
  acceptRepositionRecommendation(fleetId: string, vehicleId: string, zoneId: string, etaSeconds?: number | null): VehicleRecord
  /** Optional dismissal. Ignoring or dismissing a recommendation has no penalty. */
  dismissRepositionRecommendation(fleetId: string, vehicleId: string, zoneId: string): VehicleRecord
  latestPositioningPlan(): FleetPositioningPlan | null
}

export class InMemoryFleetGateway implements FleetGateway {
  readonly regionId: string
  readonly acceptTimeoutSeconds: number
  private readonly bounds: RateBounds
  private readonly operatorLines: readonly RateLine[]
  private readonly operatorMarginPpm: number
  private readonly card: CardFee | null
  private readonly clock: Clock
  private readonly transport: WebhookTransport
  private readonly fleets = new Map<string, FleetRecord>()
  private readonly keys = new Map<string, StoredKey>()
  private readonly webhookVault = new MemoryVault()
  private readonly webhookRefs = new Map<string, { name: string; retiresAt: string | null }[]>()
  private readonly webhookSerial = new Map<string, number>()
  private readonly vehicles = new Map<string, VehicleRecord>()
  private readonly offers = new Map<string, RideOffer>()
  private readonly trips = new Map<string, TripRecord>()
  private readonly tripEvents: TripEvent[] = []
  private readonly claims: ClaimRecord[] = []
  private readonly threads = new Map<string, SupportThread>()
  private readonly auditLog: AuditEvent[] = []
  private readonly incidents: IncidentRecord[] = []
  private readonly ratings: FleetRating[] = []
  private readonly complaints = new Map<string, ComplaintRecord>()
  private readonly positioningState = new Map<string, VehiclePositioningState>()
  private readonly recommendationsByFleet = new Map<string, PositioningRecommendation[]>()
  private latestPlan: FleetPositioningPlan | null = null

  constructor(options: FleetGatewayOptions) {
    if (!options.regionId) throw new FleetGatewayError('BAD_CONFIG', 'regionId is required.')
    regionCheckpoint(options.regionId)
    const timeout = options.acceptTimeoutSeconds ?? DEFAULT_ACCEPT_TIMEOUT_SECONDS
    if (!Number.isSafeInteger(timeout) || timeout < 5 || timeout > 120) {
      throw new FleetGatewayError('BAD_CONFIG', 'Accept timeout must be from 5 to 120 seconds.')
    }
    this.regionId = options.regionId
    this.acceptTimeoutSeconds = timeout
    this.bounds = options.rateBounds ?? DEFAULT_BOUNDS
    this.operatorLines = options.operatorLines ?? []
    this.operatorMarginPpm = options.operatorMarginPpm ?? 0
    this.card = options.card ?? null
    this.clock = options.clock ?? systemClock
    this.transport = options.transport ?? new RecordingTransport()
  }

  createFleet(input: { name: string; webhookUrl?: string | null }): CreateFleetResult {
    const name = requireText(input.name, 'Fleet name', 80)
    const issued = issueApiKey()
    const fleet: FleetRecord = {
      id: nid('flt'),
      name,
      status: 'pending',
      webhookUrl: normalizeWebhook(input.webhookUrl ?? null),
      webhookSecretName: '',
      previousWebhookSecretName: null,
      previousWebhookSecretRetiresAt: null,
      permits: null,
      insurance: null,
      dispatchAgreement: null,
      createdAt: this.iso(),
    }
    const secret = this.storeWebhookSecret(fleet, true)
    this.fleets.set(fleet.id, fleet)
    this.keys.set(issued.keyId, {
      keyId: issued.keyId,
      fleetId: fleet.id,
      secretHash: issued.secretHash,
      revokedAt: null,
      retiresAt: null,
    })
    this.audit(fleet.id, 'operator', 'fleet_registered', `Registered ${name}.`)
    this.audit(fleet.id, 'operator', 'api_key_issued', `Issued API key ${issued.keyId}.`)
    return {
      fleet: clone(fleet),
      apiKey: issued.token,
      keyId: issued.keyId,
      webhookSecret: secret,
      webhookSecretName: fleet.webhookSecretName,
    }
  }

  rotateWebhookSecret(fleetId: string): { webhookSecret: string; webhookSecretName: string } {
    const fleet = this.requireFleet(fleetId)
    const secret = this.storeWebhookSecret(fleet, false)
    this.audit(fleetId, 'operator', 'webhook_secret_rotated', `Rotated the webhook secret to ${fleet.webhookSecretName}.`)
    return { webhookSecret: secret, webhookSecretName: fleet.webhookSecretName }
  }

  signingSecrets(fleetId: string): readonly string[] {
    this.requireFleet(fleetId)
    const now = this.now().getTime()
    const current: string[] = []
    const previous: string[] = []
    for (const ref of this.webhookRefs.get(fleetId) ?? []) {
      const retired = ref.retiresAt !== null && now >= new Date(ref.retiresAt).getTime()
      if (retired) continue
      const secret = this.webhookVault.read(ref.name)
      if (!secret) continue
      if (ref.retiresAt === null) current.push(secret)
      else previous.push(secret)
    }
    return [...current, ...previous]
  }

  rotateApiKey(fleetId: string): { apiKey: string; keyId: string } {
    this.requireFleet(fleetId)
    const issued = issueApiKey()
    const retiresAt = new Date(this.now().getTime() + API_KEY_OVERLAP_MS).toISOString()
    for (const key of this.keys.values()) {
      if (key.fleetId === fleetId && key.revokedAt === null && key.retiresAt === null) {
        key.retiresAt = retiresAt
      }
    }
    this.keys.set(issued.keyId, {
      keyId: issued.keyId,
      fleetId,
      secretHash: issued.secretHash,
      revokedAt: null,
      retiresAt: null,
    })
    this.audit(fleetId, 'operator', 'api_key_rotated', `Rotated API key to ${issued.keyId}.`)
    return { apiKey: issued.token, keyId: issued.keyId }
  }

  /** Cuts a key off immediately. Use this for a leaked key, including one still inside the rotation window. */
  revokeApiKey(fleetId: string, keyId: string): void {
    this.requireFleet(fleetId)
    const key = this.keys.get(keyId)
    if (!key || key.fleetId !== fleetId) throw new FleetGatewayError('NOT_FOUND', 'API key not found.', 404)
    if (key.revokedAt === null) {
      key.revokedAt = this.iso()
      this.audit(fleetId, 'operator', 'api_key_revoked', `Revoked API key ${keyId}.`)
    }
  }

  authenticate(authorization: string | undefined): string {
    const parsed = parseApiToken(authorization)
    const stored = this.keys.get(parsed.keyId)
    const retired = stored?.retiresAt !== null && stored?.retiresAt !== undefined && this.now().getTime() >= new Date(stored.retiresAt).getTime()
    if (!stored || stored.revokedAt !== null || retired || !secretsMatch(stored.secretHash, parsed.secret)) {
      throw new FleetGatewayError('UNAUTHORIZED', 'API key is not valid.', 401)
    }
    return stored.fleetId
  }

  recordPermits(fleetId: string, permits: UsCaPermitInput): FleetRecord {
    const fleet = this.requireFleet(fleetId)
    const tcpNumber = requireText(permits.tcpNumber, 'TCP number', 40)
    fleet.permits = {
      tcpNumber,
      cpucDriverlessDeployment: cleanPermit(permits.cpucDriverlessDeployment, 'CPUC driverless deployment permit'),
      caDmvDriverlessDeployment: cleanDmvPermit(permits.caDmvDriverlessDeployment, this.now()),
    }
    this.audit(fleetId, 'operator', 'permits_recorded', `Recorded TCP ${tcpNumber} and the CPUC and DMV permits.`)
    return clone(fleet)
  }

  recordInsurance(fleetId: string, insurance: InsuranceRecord): FleetRecord {
    const fleet = this.requireFleet(fleetId)
    const policyNumber = requireText(insurance.policyNumber, 'Policy number', 80)
    const expiresOn = typeof insurance.expiresOn === 'string' ? insurance.expiresOn.trim() : ''
    if (!permitExpiry(expiresOn)) throw new FleetGatewayError('BAD_INPUT', 'Insurance expiry is not a date.')
    fleet.insurance = { policyNumber, expiresOn }
    this.audit(fleetId, 'operator', 'insurance_recorded', `Recorded insurance ${policyNumber}.`)
    return clone(fleet)
  }

  recordDispatchAgreement(fleetId: string, agreement: DispatchAgreement): FleetRecord {
    const fleet = this.requireFleet(fleetId)
    const cleaned: DispatchAgreement = {
      fileRef: typeof agreement.fileRef === 'string' ? agreement.fileRef.trim() : '',
      signedOn: typeof agreement.signedOn === 'string' ? agreement.signedOn.trim() : '',
      fleetParty: typeof agreement.fleetParty === 'string' ? agreement.fleetParty.trim() : '',
      operatorParty: typeof agreement.operatorParty === 'string' ? agreement.operatorParty.trim() : '',
    }
    const reasons = agreementProblems(cleaned, this.now())
    if (reasons.length > 0) throw new FleetGatewayError('BAD_INPUT', reasons.join(' '))
    fleet.dispatchAgreement = cleaned
    this.audit(
      fleetId,
      'operator',
      'dispatch_agreement_recorded',
      `Recorded a dispatch agreement for ${cleaned.fleetParty} and ${cleaned.operatorParty}.`,
    )
    return clone(fleet)
  }

  approveFleet(fleetId: string): FleetRecord {
    const fleet = this.requireFleet(fleetId)
    if (fleet.status === 'suspended') {
      throw new FleetGatewayError('FLEET_SUSPENDED', 'Reinstate a suspended fleet. Do not approve it again.', 409)
    }
    this.assertEligible(fleetId)
    fleet.status = 'approved'
    this.audit(fleetId, 'operator', 'fleet_approved', `Approved ${fleet.name}.`)
    return clone(fleet)
  }

  suspendFleet(fleetId: string, reason: string): FleetRecord {
    const fleet = this.requireFleet(fleetId)
    const why = requireText(reason, 'Reason', 200)
    fleet.status = 'suspended'
    for (const vehicle of this.vehicles.values()) {
      if (vehicle.fleetId === fleetId) vehicle.online = false
    }
    for (const offer of this.offers.values()) {
      if (offer.fleetId === fleetId && offer.status === 'open') {
        offer.status = 'withdrawn'
        offer.resolvedAt = this.iso()
        this.audit(fleetId, 'system', 'offer_withdrawn', `Withdrew offer ${offer.id} because the fleet was suspended.`)
      }
    }
    this.recommendationsByFleet.delete(fleetId)
    this.audit(fleetId, 'operator', 'fleet_suspended', why)
    this.deliver(fleetId, 'fleet.suspended', { fleetId, reason: why })
    return clone(fleet)
  }

  reinstateFleet(fleetId: string): FleetRecord {
    const fleet = this.requireFleet(fleetId)
    if (fleet.status !== 'suspended') {
      throw new FleetGatewayError('FLEET_STATE', 'Only a suspended fleet can be reinstated.', 409)
    }
    this.assertEligible(fleetId)
    fleet.status = 'approved'
    this.audit(fleetId, 'operator', 'fleet_reinstated', `Reinstated ${fleet.name}. Vehicles stay offline.`)
    return clone(fleet)
  }

  verifyWheelchairAccess(fleetId: string, vehicleId: string, verified: boolean): VehicleRecord {
    const vehicle = this.requireVehicle(fleetId, vehicleId)
    if (verified && !vehicle.wheelchairAccessible) {
      throw new FleetGatewayError('WAV_NOT_CLAIMED', 'The fleet has not marked this vehicle wheelchair accessible.', 409)
    }
    vehicle.wavVerified = verified && vehicle.wheelchairAccessible
    this.audit(
      fleetId,
      'operator',
      'wav_verified',
      verified ? `Verified a ramp or lift on ${vehicle.name}.` : `Cleared ramp verification on ${vehicle.name}.`,
    )
    return clone(vehicle)
  }

  registerVehicle(fleetId: string, input: RegisterVehicleInput): VehicleRecord {
    this.requireFleet(fleetId)
    const vehicle = this.buildVehicle(fleetId, input)
    this.vehicles.set(vehicle.id, vehicle)
    this.audit(fleetId, 'fleet', 'vehicle_registered', `Registered ${vehicle.name}.`)
    return clone(vehicle)
  }

  updateVehicle(fleetId: string, vehicleId: string, input: RegisterVehicleInput): VehicleRecord {
    const vehicle = this.requireVehicle(fleetId, vehicleId)
    const next = this.buildVehicle(fleetId, input, vehicle.id)
    next.rates = vehicle.rates
    next.pickupGraceMinutes = vehicle.pickupGraceMinutes
    next.maxExtraPickupWaitMinutes = vehicle.maxExtraPickupWaitMinutes
    next.online = vehicle.online
    next.busy = vehicle.busy
    next.location = vehicle.location && pointInPolygon(vehicle.location, next.serviceArea) ? vehicle.location : null
    next.wavVerified = next.wheelchairAccessible && vehicle.wheelchairAccessible ? vehicle.wavVerified : false
    this.vehicles.set(vehicle.id, next)
    this.audit(fleetId, 'fleet', 'vehicle_updated', `Updated ${next.name}.`)
    return clone(next)
  }

  setRates(fleetId: string, vehicleId: string, rates: FleetRateInput): VehicleRecord {
    const vehicle = this.requireVehicle(fleetId, vehicleId)
    const check = checkPublishedRates(rates, this.bounds)
    if (!check.ok) {
      throw new FleetGatewayError('RATES_REJECTED', check.reasons.join(' '), 422)
    }
    if (rates.pickupGraceMinutes !== undefined) {
      try {
        assertPickupGraceMinutes(rates.pickupGraceMinutes)
      } catch (error) {
        const message = error instanceof EngineError ? error.message : 'pickup grace is not valid'
        throw new FleetGatewayError('RATES_REJECTED', message, 422)
      }
      vehicle.pickupGraceMinutes = rates.pickupGraceMinutes
    }
    if (rates.maxExtraPickupWaitMinutes !== undefined) {
      try {
        assertMaxExtraPickupWaitMinutes(rates.maxExtraPickupWaitMinutes)
      } catch (error) {
        const message = error instanceof EngineError ? error.message : 'max extra pickup wait is not valid'
        throw new FleetGatewayError('RATES_REJECTED', message, 422)
      }
      vehicle.maxExtraPickupWaitMinutes = rates.maxExtraPickupWaitMinutes
    }
    vehicle.rates = {
      perMileMicrocents: rates.perMileMicrocents,
      perMinuteMicrocents: rates.perMinuteMicrocents,
      minimumFareCents: rates.minimumFareCents,
    }
    this.audit(fleetId, 'fleet', 'rates_published', `Published rates for ${vehicle.name}.`)
    return clone(vehicle)
  }

  setAvailability(fleetId: string, vehicleId: string, online: boolean): VehicleRecord {
    const fleet = this.requireFleet(fleetId)
    const vehicle = this.requireVehicle(fleetId, vehicleId)
    if (online) {
      if (fleet.status === 'paused') {
        throw new FleetGatewayError('FLEET_PAUSED', this.approvalProblems(fleetId).join(' ') || 'This fleet is paused.', 403)
      }
      if (fleet.status !== 'approved') {
        throw new FleetGatewayError('FLEET_NOT_APPROVED', 'The operator has not approved this fleet.', 403)
      }
      this.assertEligible(fleetId)
      if (!vehicle.rates) throw new FleetGatewayError('RATES_REQUIRED', 'Publish rates before going online.', 409)
    }
    vehicle.online = online
    if (!online) this.positioningState.delete(vehicle.id)
    this.audit(fleetId, 'fleet', online ? 'vehicle_online' : 'vehicle_offline', `${vehicle.name} is ${online ? 'online' : 'offline'}.`)
    return clone(vehicle)
  }

  postLocation(fleetId: string, vehicleId: string, point: LngLat): VehicleRecord {
    const vehicle = this.requireVehicle(fleetId, vehicleId)
    if (!pointInPolygon(point, vehicle.serviceArea)) {
      throw new FleetGatewayError('OUTSIDE_SERVICE_AREA', 'Location is outside this vehicle service area.', 422)
    }
    vehicle.location = { lng: point.lng, lat: point.lat, at: this.iso() }
    return clone(vehicle)
  }

  setWebhook(fleetId: string, url: string): FleetRecord {
    const fleet = this.requireFleet(fleetId)
    fleet.webhookUrl = normalizeWebhook(url)
    this.audit(fleetId, 'fleet', 'webhook_set', 'Updated the webhook URL.')
    return clone(fleet)
  }

  listVehicles(fleetId: string): VehicleRecord[] {
    this.requireFleet(fleetId)
    return [...this.vehicles.values()].filter((vehicle) => vehicle.fleetId === fleetId).map(clone)
  }

  listOffers(fleetId: string, status?: OfferStatus): RideOffer[] {
    this.requireFleet(fleetId)
    return [...this.offers.values()]
      .filter((offer) => offer.fleetId === fleetId && (status === undefined || offer.status === status))
      .map(clone)
  }

  createOffer(input: CreateOfferInput): RideOffer {
    const vehicle = this.vehicleById(input.vehicleId)
    const fleet = this.requireFleet(vehicle.fleetId)
    if (fleet.status !== 'approved') {
      throw new FleetGatewayError('FLEET_NOT_APPROVED', 'This fleet is not approved.', 403)
    }
    this.assertEligible(fleet.id)
    if (!vehicle.online || vehicle.busy) {
      throw new FleetGatewayError('VEHICLE_UNAVAILABLE', 'This vehicle is not available.', 409)
    }
    if (!vehicle.rates) throw new FleetGatewayError('RATES_REQUIRED', 'This vehicle has no published rates.', 409)
    if (!vehicle.location) {
      throw new FleetGatewayError('LOCATION_REQUIRED', 'Post a location before this vehicle can take an offer.', 409)
    }
    if ([...this.offers.values()].some((offer) => offer.vehicleId === vehicle.id && offer.status === 'open')) {
      throw new FleetGatewayError('OFFER_OPEN', 'This vehicle already has an open offer.', 409)
    }
    const seats = integerIn(input.seats, 'seats', 1, 16)
    if (seats > vehicle.seats) {
      throw new FleetGatewayError('NOT_ENOUGH_SEATS', 'This vehicle does not have enough seats.', 422)
    }
    if (input.wheelchairAccessible && !(vehicle.wheelchairAccessible && vehicle.wavVerified)) {
      throw new FleetGatewayError('WAV_REQUIRED', 'This vehicle is not a verified wheelchair-accessible vehicle.', 422)
    }
    const serviceAnimal = input.serviceAnimal === true
    const petRide = input.pets === true
    if (petRide && vehicle.petPolicy !== 'pets_allowed') {
      throw new FleetGatewayError('PETS_NOT_ACCEPTED', 'This vehicle does not accept pets.', 422)
    }
    if (!pointInPolygon(input.pickup, vehicle.serviceArea) || !pointInPolygon(input.dropoff, vehicle.serviceArea)) {
      throw new FleetGatewayError('OUTSIDE_SERVICE_AREA', 'Pickup and dropoff must both be inside the service area.', 422)
    }
    let quoted
    try {
      quoted = quoteFare({
        driver: vehicle.rates,
        trip: input.trip,
        returnChargesPerMinute: false,
        operatorLines: this.operatorLines,
        demandPremiumPpm: input.demandPremiumPpm ?? 0,
        card: this.card,
        operatorMarginPpm: this.operatorMarginPpm,
      })
    } catch (error) {
      if (error instanceof EngineError) throw new FleetGatewayError(error.code, error.message, 422)
      throw error
    }
    const petFeeCents = petRide ? vehicle.petFeeCents : 0
    const now = this.now()
    const offer: RideOffer = {
      id: nid('off'),
      fleetId: fleet.id,
      vehicleId: vehicle.id,
      status: 'open',
      riderId: requireText(input.riderId, 'Rider', 80),
      pickup: { lng: input.pickup.lng, lat: input.pickup.lat },
      dropoff: { lng: input.dropoff.lng, lat: input.dropoff.lat },
      pickupLabel: requireText(input.pickupLabel, 'Pickup', 120),
      dropoffLabel: requireText(input.dropoffLabel, 'Dropoff', 120),
      seats,
      wheelchairAccessible: input.wheelchairAccessible,
      pets: petRide,
      serviceAnimal,
      quoteTotalCents: quoted.totalCents,
      petFeeCents,
      totalCents: quoted.totalCents + petFeeCents,
      cleaningCapCents: petRide ? vehicle.cleaningCapCents : null,
      trip: { ...input.trip },
      offeredAt: now.toISOString(),
      deadlineAt: new Date(now.getTime() + this.acceptTimeoutSeconds * 1000).toISOString(),
      resolvedAt: null,
    }
    this.offers.set(offer.id, offer)
    this.audit(fleet.id, 'system', 'offer_sent', `Offered ${offer.id} to ${vehicle.name}.`)
    this.deliver(fleet.id, 'offer.created', clone(offer))
    return clone(offer)
  }

  acceptOffer(fleetId: string, offerId: string): { offer: RideOffer; trip: TripRecord } {
    const offer = this.requireOffer(fleetId, offerId)
    this.assertOpen(offer)
    const fleet = this.requireFleet(fleetId)
    if (fleet.status === 'paused') {
      throw new FleetGatewayError('FLEET_PAUSED', this.approvalProblems(fleetId).join(' ') || 'This fleet is paused.', 403)
    }
    if (fleet.status !== 'approved') {
      throw new FleetGatewayError('FLEET_NOT_APPROVED', 'This fleet is not approved.', 403)
    }
    this.assertEligible(fleetId)
    const vehicle = this.requireVehicle(fleetId, offer.vehicleId)
    if (!vehicle.online || vehicle.busy) {
      throw new FleetGatewayError('VEHICLE_UNAVAILABLE', 'This vehicle is not available.', 409)
    }
    offer.status = 'accepted'
    offer.resolvedAt = this.iso()
    vehicle.busy = true
    this.positioningState.delete(vehicle.id)
    const trip: TripRecord = {
      id: nid('trp'),
      offerId: offer.id,
      fleetId,
      vehicleId: vehicle.id,
      phase: 'accepted',
      petFeeCents: offer.petFeeCents,
      cleaningCapCents: offer.cleaningCapCents,
      pets: offer.pets,
      serviceAnimal: offer.serviceAnimal,
      totalCents: offer.totalCents,
      riderChargeCents: null,
      fleetReplacementCents: null,
      updatedAt: this.iso(),
    }
    this.trips.set(trip.id, trip)
    this.audit(fleetId, 'fleet', 'offer_accepted', `Accepted offer ${offer.id}.`)
    return { offer: clone(offer), trip: clone(trip) }
  }

  declineOffer(fleetId: string, offerId: string): RideOffer {
    const offer = this.requireOffer(fleetId, offerId)
    this.assertOpen(offer)
    offer.status = 'declined'
    offer.resolvedAt = this.iso()
    this.audit(fleetId, 'fleet', 'offer_declined', `Declined offer ${offer.id}.`)
    return clone(offer)
  }

  pushStatus(fleetId: string, tripId: string, status: TripStatusPush, note?: string | null): TripRecord {
    const trip = this.requireTrip(fleetId, tripId)
    const text = note?.trim() ? requireText(note, 'Note', 400) : null
    if (status === 'remote_assist') {
      if (trip.phase !== 'en_route' && trip.phase !== 'arrived' && trip.phase !== 'in_trip') {
        throw new FleetGatewayError('BAD_STATUS', 'Remote assist is only recorded during the trip.', 409)
      }
      this.tripEvents.push({
        id: nid('tev'),
        tripId: trip.id,
        kind: 'remote_assist',
        phase: trip.phase,
        note: text,
        at: this.iso(),
      })
      this.audit(fleetId, 'fleet', 'remote_assist', `Remote assist on trip ${trip.id}.`)
      return clone(trip)
    }
    if (status === 'vehicle_fault') {
      if (trip.phase === 'completed' || trip.phase === 'faulted' || trip.phase === 'accepted') {
        throw new FleetGatewayError('BAD_STATUS', 'A vehicle fault cannot be recorded in this phase.', 409)
      }
      trip.phase = 'faulted'
      trip.riderChargeCents = 0
      trip.updatedAt = this.iso()
      this.releaseVehicle(trip.vehicleId)
      this.tripEvents.push({
        id: nid('tev'),
        tripId: trip.id,
        kind: 'vehicle_fault',
        phase: 'faulted',
        note: text,
        at: trip.updatedAt,
      })
      this.audit(fleetId, 'fleet', 'vehicle_fault', `Vehicle fault ended trip ${trip.id}.`)
      return clone(trip)
    }
    const next = status as TripPhase
    if (!allowedPhase(trip.phase, next)) {
      throw new FleetGatewayError('BAD_STATUS', `Cannot move from ${trip.phase} to ${next}.`, 409)
    }
    trip.phase = next
    trip.updatedAt = this.iso()
    if (next === 'completed') {
      trip.riderChargeCents = trip.totalCents
      this.releaseVehicle(trip.vehicleId)
    }
    this.tripEvents.push({
      id: nid('tev'),
      tripId: trip.id,
      kind: 'status',
      phase: next,
      note: text,
      at: trip.updatedAt,
    })
    this.audit(fleetId, 'fleet', 'trip_status', `Trip ${trip.id} is ${next}.`)
    return clone(trip)
  }

  /**
   * Records the replacement fare against the fleet whose car broke down.
   * The rider's charge for the broken trip stays zero.
   */
  recordReplacement(fleetId: string, tripId: string, replacementCents: number): TripRecord {
    const trip = this.requireTrip(fleetId, tripId)
    if (trip.phase !== 'faulted') {
      throw new FleetGatewayError('BAD_STATUS', 'A replacement is recorded after a vehicle fault.', 409)
    }
    if (trip.fleetReplacementCents !== null) {
      throw new FleetGatewayError('REPLACEMENT_EXISTS', 'A replacement cost is already recorded for this trip.', 409)
    }
    let bill
    try {
      bill = billBreakdown(replacementCents)
    } catch (error) {
      if (error instanceof EngineError) throw new FleetGatewayError('BAD_INPUT', error.message, 422)
      throw error
    }
    trip.riderChargeCents = bill.riderChargeCents
    trip.fleetReplacementCents = bill.fleetReplacementCents
    trip.updatedAt = this.iso()
    this.audit(
      fleetId,
      'system',
      'replacement_recorded',
      `Recorded ${bill.fleetReplacementCents} cents against fleet ${fleetId} for trip ${trip.id}.`,
    )
    return clone(trip)
  }

  reportClaim(
    fleetId: string,
    tripId: string,
    input: { kind: ClaimKind; amountCents: number; note: string; photoCount: number },
  ): ClaimRecord {
    const trip = this.requireTrip(fleetId, tripId)
    if (this.claims.some((claim) => claim.tripId === trip.id && claim.kind === input.kind)) {
      throw new FleetGatewayError('CLAIM_EXISTS', 'That claim is already recorded for this trip.', 409)
    }
    const note = requireText(input.note, 'Note', 500)
    const photoCount = integerIn(input.photoCount, 'photoCount', 0, 20)
    const amountCents = integerIn(input.amountCents, 'amountCents', 0, 100_000_000)
    if (input.kind === 'cleaning') {
      if (trip.phase !== 'completed') {
        throw new FleetGatewayError('CLAIM_PHASE', 'A cleaning claim is filed after the trip is completed.', 409)
      }
      if (!trip.pets || trip.serviceAnimal || trip.cleaningCapCents === null) {
        throw new FleetGatewayError('CLAIM_NOT_ALLOWED', 'This trip has no cleaning cap.', 422)
      }
      if (photoCount < 1) throw new FleetGatewayError('CLAIM_PHOTOS', 'A cleaning claim needs at least one photo.', 422)
      if (amountCents !== trip.cleaningCapCents) {
        throw new FleetGatewayError('CLAIM_AMOUNT', 'A cleaning claim uses the cap the rider was shown.', 422)
      }
    } else if (trip.phase !== 'completed' && trip.phase !== 'faulted') {
      throw new FleetGatewayError('CLAIM_PHASE', 'A damage claim is filed after the trip ends.', 409)
    }
    const claim: ClaimRecord = {
      id: nid('clm'),
      tripId: trip.id,
      fleetId,
      kind: input.kind,
      amountCents,
      note,
      photoCount,
      status: 'recorded',
      at: this.iso(),
    }
    this.claims.push(claim)
    this.audit(fleetId, 'fleet', 'claim_reported', `Recorded a ${input.kind} claim on trip ${trip.id}.`)
    return clone(claim)
  }

  openSupport(input: { fleetId: string; riderId: string; tripId?: string | null; body: string }): SupportThread {
    this.requireFleet(input.fleetId)
    if (input.tripId) this.requireTrip(input.fleetId, input.tripId)
    const thread: SupportThread = {
      id: nid('thr'),
      fleetId: input.fleetId,
      riderId: requireText(input.riderId, 'Rider', 80),
      tripId: input.tripId ?? null,
      messages: [],
    }
    const message = this.message(thread.id, 'rider', input.body)
    thread.messages.push(message)
    this.threads.set(thread.id, thread)
    this.audit(input.fleetId, 'operator', 'support_opened', `Rider opened support thread ${thread.id}.`)
    this.deliver(input.fleetId, 'support.message', { threadId: thread.id, message })
    return clone(thread)
  }

  replySupport(fleetId: string, threadId: string, body: string): SupportMessage {
    const thread = this.threads.get(threadId)
    if (!thread || thread.fleetId !== fleetId) {
      throw new FleetGatewayError('NOT_FOUND', 'Support thread not found.', 404)
    }
    const message = this.message(thread.id, 'fleet', body)
    thread.messages.push(message)
    this.audit(fleetId, 'fleet', 'support_replied', `Fleet replied on thread ${thread.id}.`)
    return clone(message)
  }

  expiryWarnings(fleetId: string, now: Date = this.now()): readonly ExpiryWarning[] {
    const fleet = this.requireFleet(fleetId)
    const items: { label: string; expiresOn: string }[] = []
    if (fleet.insurance) items.push({ label: 'Insurance', expiresOn: fleet.insurance.expiresOn })
    if (fleet.permits) {
      items.push({
        label: 'CPUC driverless deployment permit',
        expiresOn: fleet.permits.cpucDriverlessDeployment.expiresOn,
      })
      const dmv = fleet.permits.caDmvDriverlessDeployment
      items.push({
        label:
          dmv.expirySource === 'review'
            ? 'California DMV deployment review date'
            : 'California DMV driverless deployment permit',
        expiresOn: dmv.expiresOn,
      })
    }
    return expiryWarnings(items, now)
  }

  sendRiderCommand(tripId: string, command: RiderCommand): void {
    const trip = [...this.trips.values()].find((item) => item.id === tripId)
    if (!trip) throw new FleetGatewayError('NOT_FOUND', 'Trip not found.', 404)
    if (trip.phase === 'completed' || trip.phase === 'faulted') {
      throw new FleetGatewayError('TRIP_CLOSED', 'This trip is no longer active.', 409)
    }
    const type = webhookTypeFor(command)
    this.audit(trip.fleetId, 'operator', `rider_${command}`, `Rider sent ${command} on trip ${trip.id}.`)
    this.deliver(trip.fleetId, type, { tripId: trip.id, vehicleId: trip.vehicleId, command })
  }

  reportIncident(
    fleetId: string,
    input: { summary: string; occurredAt: string; reportedAt?: string | null },
  ): IncidentRecord {
    this.requireFleet(fleetId)
    const occurredAtMs = Date.parse(input.occurredAt)
    if (!Number.isFinite(occurredAtMs)) throw new FleetGatewayError('BAD_INPUT', 'occurredAt is not a time.')
    const reportedAt = input.reportedAt === undefined ? this.iso() : input.reportedAt
    const reportedAtMs = reportedAt === null ? null : Date.parse(reportedAt)
    if (reportedAt !== null && !Number.isFinite(reportedAtMs)) {
      throw new FleetGatewayError('BAD_INPUT', 'reportedAt is not a time.')
    }
    const incident: IncidentRecord = {
      id: nid('inc'),
      fleetId,
      summary: requireText(input.summary, 'Summary', 500),
      occurredAt: new Date(occurredAtMs).toISOString(),
      reportedAt: reportedAtMs === null ? null : new Date(reportedAtMs).toISOString(),
      overdue: incidentOverdue(occurredAtMs, reportedAtMs, this.now().getTime()),
    }
    this.incidents.push(incident)
    this.audit(
      fleetId,
      'fleet',
      incident.overdue ? 'incident_overdue' : 'incident_reported',
      incident.overdue ? `Late incident report ${incident.id}.` : `Incident ${incident.id} reported.`,
    )
    return clone(incident)
  }

  listIncidents(fleetId: string): readonly IncidentRecord[] {
    this.requireFleet(fleetId)
    return this.incidents.filter((incident) => incident.fleetId === fleetId).map(clone)
  }

  rateTrip(input: { tripId: string; riderId: string; stars: number; note?: string }): FleetRating {
    const trip = [...this.trips.values()].find((item) => item.id === input.tripId)
    if (!trip) throw new FleetGatewayError('NOT_FOUND', 'Trip not found.', 404)
    if (trip.phase !== 'completed') {
      throw new FleetGatewayError('TRIP_OPEN', 'Rate the fleet after the trip is completed.', 409)
    }
    const riderId = requireText(input.riderId, 'Rider', 80)
    if (this.ratings.some((rating) => rating.tripId === trip.id && rating.riderId === riderId)) {
      throw new FleetGatewayError('ALREADY_RATED', 'This rider already rated this trip.', 409)
    }
    const stars = integerIn(input.stars, 'stars', 1, 5)
    const rating: FleetRating = {
      id: nid('rat'),
      fleetId: trip.fleetId,
      tripId: trip.id,
      riderId,
      stars,
      note: (input.note ?? '').trim().slice(0, 280),
      automatic: false,
      at: this.iso(),
    }
    this.ratings.push(rating)
    this.audit(trip.fleetId, 'operator', 'fleet_rated', `Rated ${trip.fleetId} ${stars} stars on trip ${trip.id}.`)
    return clone(rating)
  }

  recordFleetCancel(input: { fleetId: string; tripId: string }): FleetRating {
    const fleet = this.requireFleet(input.fleetId)
    const trip = this.trips.get(input.tripId)
    if (!trip || trip.fleetId !== fleet.id) throw new FleetGatewayError('NOT_FOUND', 'Trip not found.', 404)
    const afterAccept = trip.phase === 'accepted' || trip.phase === 'en_route' || trip.phase === 'arrived' || trip.phase === 'in_trip'
    if (!afterAccept) {
      throw new FleetGatewayError('TRIP_OPEN', 'A fleet cancel counts only after the fleet has accepted.', 409)
    }
    if (this.ratings.some((rating) => rating.tripId === trip.id && rating.automatic)) {
      throw new FleetGatewayError('ALREADY_RATED', 'This cancel is already on the fleet rating.', 409)
    }
    const rating: FleetRating = {
      id: nid('rat'),
      fleetId: fleet.id,
      tripId: trip.id,
      riderId: '',
      stars: 1,
      note: 'Fleet cancelled after accept',
      automatic: true,
      at: this.iso(),
    }
    this.ratings.push(rating)
    this.audit(fleet.id, 'system', 'fleet_cancel_rated', `Recorded a 1-star cancel on ${fleet.id} for trip ${trip.id}.`)
    return clone(rating)
  }

  openComplaint(input: { fleetId: string; riderId: string; tripId?: string | null; body: string }): ComplaintRecord {
    this.requireFleet(input.fleetId)
    const complaint: ComplaintRecord = {
      id: nid('cmp'),
      fleetId: input.fleetId,
      riderId: requireText(input.riderId, 'Rider', 80),
      tripId: input.tripId ?? null,
      body: requireText(input.body, 'Complaint', 2000),
      owner: 'fleet',
      openedAt: this.iso(),
    }
    this.complaints.set(complaint.id, complaint)
    this.audit(input.fleetId, 'operator', 'complaint_opened', `Complaint ${complaint.id} went to the fleet.`)
    this.deliver(input.fleetId, 'complaint.opened', clone(complaint))
    return clone(complaint)
  }

  takeOverComplaint(complaintId: string): ComplaintRecord {
    const complaint = this.complaints.get(complaintId)
    if (!complaint) throw new FleetGatewayError('NOT_FOUND', 'Complaint not found.', 404)
    complaint.owner = 'operator'
    this.audit(complaint.fleetId, 'operator', 'complaint_takeover', `Operator took over complaint ${complaint.id}.`)
    return clone(complaint)
  }

  listComplaints(fleetId: string): readonly ComplaintRecord[] {
    this.requireFleet(fleetId)
    return [...this.complaints.values()].filter((complaint) => complaint.fleetId === fleetId).map(clone)
  }

  fleetDashboard(fleetId: string): FleetDashboard {
    this.requireFleet(fleetId)
    const carsOnline = [...this.vehicles.values()].filter((vehicle) => vehicle.fleetId === fleetId && vehicle.online).length
    const trips = [...this.trips.values()].filter((trip) => trip.fleetId === fleetId)
    const activeTrips = trips.filter((trip) => trip.phase !== 'completed' && trip.phase !== 'faulted').length
    const earningsCents = trips
      .filter((trip) => trip.phase === 'completed')
      .reduce((sum, trip) => sum + trip.totalCents, 0)
    const ratings = this.ratings.filter((rating) => rating.fleetId === fleetId)
    const ratingAverageMilli =
      ratings.length === 0 ? null : Math.round((ratings.reduce((sum, rating) => sum + rating.stars, 0) / ratings.length) * 1000)
    return {
      carsOnline,
      activeTrips,
      earningsCents,
      incidents: this.listIncidents(fleetId),
      ratingCount: ratings.length,
      ratingAverageMilli,
    }
  }

  tick(now: Date = this.now()): void {
    for (const fleet of this.fleets.values()) {
      const permitExpiries = fleet.permits
        ? [fleet.permits.cpucDriverlessDeployment.expiresOn, fleet.permits.caDmvDriverlessDeployment.expiresOn]
        : []
      if (
        !shouldAutoPause({
          status: fleet.status,
          insuranceExpiresOn: fleet.insurance?.expiresOn ?? null,
          permitExpiries,
          now,
        })
      ) {
        continue
      }
      const check = regionCheckpoint(this.regionId).check({ now, permits: fleet.permits })
      const reasons = [...check.reasons, ...insuranceProblems(fleet.insurance, now)]
      fleet.status = 'paused'
      let tookOffline = false
      for (const vehicle of this.vehicles.values()) {
        if (vehicle.fleetId === fleet.id && vehicle.online) {
          vehicle.online = false
          tookOffline = true
        }
      }
      this.audit(fleet.id, 'system', 'fleet_paused', reasons.join(' ') || 'Paused because a permit or the insurance expired.')
      if (!check.eligible && tookOffline) {
        this.audit(fleet.id, 'system', 'permit_blocked', check.reasons.join(' '))
      }
      for (const offer of this.offers.values()) {
        if (offer.fleetId === fleet.id && offer.status === 'open') {
          offer.status = 'withdrawn'
          offer.resolvedAt = now.toISOString()
          this.audit(fleet.id, 'system', 'offer_withdrawn', `Withdrew offer ${offer.id} because the fleet was paused.`)
        }
      }
    }
    for (const offer of this.offers.values()) {
      if (offer.status !== 'open') continue
      if (now.getTime() < new Date(offer.deadlineAt).getTime()) continue
      offer.status = 'expired'
      offer.resolvedAt = now.toISOString()
      this.audit(offer.fleetId, 'system', 'offer_expired', `Offer ${offer.id} expired.`)
      this.deliver(offer.fleetId, 'offer.expired', clone(offer))
    }
  }

  listAudit(fleetId: string): readonly AuditEvent[] {
    this.requireFleet(fleetId)
    return this.auditLog.filter((event) => event.fleetId === fleetId).map(clone)
  }

  listOnlineSupply(): MatchingSupply[] {
    const supply: MatchingSupply[] = []
    for (const vehicle of this.vehicles.values()) {
      const fleet = this.fleets.get(vehicle.fleetId)
      if (!fleet) continue
      const row = toMatchingSupply(fleet, vehicle)
      if (row) supply.push(row)
    }
    return supply
  }

  eligibility(fleetId: string, now: Date = this.now()): AutonomousEligibility {
    const fleet = this.requireFleet(fleetId)
    return regionCheckpoint(this.regionId).check({ now, permits: fleet.permits })
  }

  publishRepositionRecommendations(input: PublishRepositioningInput): FleetPositioningPlan {
    const nowMs = input.nowMs ?? this.now().getTime()
    const fleetTracked = fleetVehiclesToTracked({
      operatorId: input.operatorId,
      fleets: this.fleets,
      vehicles: this.vehicles.values(),
      trips: this.trips.values(),
      offers: this.offers,
      stateByVehicleId: this.positioningState,
      nowMs,
    })
    const extra = (input.vehicles ?? []).filter((vehicle) => vehicle.operatorId === input.operatorId)
    const vehicles: TrackedVehicle[] = [...extra, ...fleetTracked]
    const plan = planFleetRepositioning({
      vehicles,
      zones: input.zones,
      nowMs,
      config: input.config,
      canServeZone: (vehicle, zone) => {
        if (vehicle.vehicleKind !== 'autonomous' || !vehicle.fleetId) return true
        const record = this.vehicles.get(vehicle.vehicleId)
        if (!record || record.fleetId !== vehicle.fleetId) return false
        return zoneCenterInServiceArea({ lng: zone.center.lng, lat: zone.center.lat }, record)
      },
    })
    this.latestPlan = plan
    this.recommendationsByFleet.clear()
    const byFleet = new Map<string, PositioningRecommendation[]>()
    for (const recommendation of plan.recommendations) {
      if (recommendation.vehicleKind !== 'autonomous' || !recommendation.fleetId) continue
      const fleet = this.fleets.get(recommendation.fleetId)
      if (!fleet || fleet.status !== 'approved') continue
      const rows = byFleet.get(fleet.id) ?? []
      rows.push(recommendation)
      byFleet.set(fleet.id, rows)
    }
    for (const fleet of this.fleets.values()) {
      if (fleet.status !== 'approved') continue
      const recommendations = byFleet.get(fleet.id) ?? []
      this.recommendationsByFleet.set(fleet.id, recommendations)
      if (recommendations.length === 0) continue
      this.audit(
        fleet.id,
        'system',
        'reposition_recommendations',
        `Sent ${recommendations.length} advisory repositioning recommendation${recommendations.length === 1 ? '' : 's'}.`,
      )
      this.deliver(fleet.id, 'fleet.reposition_recommendations', {
        advisory: true,
        generatedAtMs: plan.generatedAtMs,
        recommendations,
      } satisfies FleetRepositioningNotice)
    }
    return clone(plan)
  }

  listRepositionRecommendations(fleetId: string): FleetRepositioningNotice {
    const fleet = this.requireFleet(fleetId)
    if (fleet.status !== 'approved') {
      throw new FleetGatewayError('FLEET_NOT_APPROVED', 'The operator has not approved this fleet.', 403)
    }
    return {
      advisory: true,
      generatedAtMs: this.latestPlan?.generatedAtMs ?? this.now().getTime(),
      recommendations: (this.recommendationsByFleet.get(fleetId) ?? []).map(clone),
    }
  }

  acceptRepositionRecommendation(
    fleetId: string,
    vehicleId: string,
    zoneId: string,
    etaSeconds: number | null = null,
  ): VehicleRecord {
    const fleet = this.requireFleet(fleetId)
    if (fleet.status !== 'approved') {
      throw new FleetGatewayError('FLEET_NOT_APPROVED', 'The operator has not approved this fleet.', 403)
    }
    const vehicle = this.requireVehicle(fleetId, vehicleId)
    if (!vehicle.online || vehicle.busy) {
      throw new FleetGatewayError('VEHICLE_UNAVAILABLE', 'This vehicle is not available to reposition.', 409)
    }
    const zone = requireText(zoneId, 'Zone', 80)
    const current = this.positioningState.get(vehicle.id)
    this.positioningState.set(vehicle.id, {
      repositioningZoneId: zone,
      repositioningEtaSeconds: etaSeconds,
      dismissedZoneIds: current?.dismissedZoneIds ?? [],
    })
    this.audit(fleetId, 'fleet', 'reposition_accepted', `${vehicle.name} is optionally heading toward ${zone}.`)
    return clone(vehicle)
  }

  dismissRepositionRecommendation(fleetId: string, vehicleId: string, zoneId: string): VehicleRecord {
    const fleet = this.requireFleet(fleetId)
    if (fleet.status !== 'approved') {
      throw new FleetGatewayError('FLEET_NOT_APPROVED', 'The operator has not approved this fleet.', 403)
    }
    const vehicle = this.requireVehicle(fleetId, vehicleId)
    const zone = requireText(zoneId, 'Zone', 80)
    const current = this.positioningState.get(vehicle.id)
    const dismissed = current?.dismissedZoneIds ?? []
    this.positioningState.set(vehicle.id, {
      repositioningZoneId: current?.repositioningZoneId === zone ? null : (current?.repositioningZoneId ?? null),
      repositioningEtaSeconds: current?.repositioningZoneId === zone ? null : (current?.repositioningEtaSeconds ?? null),
      dismissedZoneIds: dismissed.includes(zone) ? [...dismissed] : [...dismissed, zone],
    })
    this.recommendationsByFleet.set(
      fleetId,
      (this.recommendationsByFleet.get(fleetId) ?? []).filter(
        (row) => !(row.vehicleId === vehicleId && row.targetZoneId === zone),
      ),
    )
    this.audit(fleetId, 'fleet', 'reposition_dismissed', `${vehicle.name} dismissed an advisory recommendation for ${zone}.`)
    return clone(vehicle)
  }

  latestPositioningPlan(): FleetPositioningPlan | null {
    return this.latestPlan ? clone(this.latestPlan) : null
  }

  tripEventsFor(fleetId: string, tripId: string): TripEvent[] {
    this.requireTrip(fleetId, tripId)
    return this.tripEvents.filter((event) => event.tripId === tripId).map(clone)
  }

  /**
   * Safe to log. API-key secrets and webhook signing secrets are not included.
   * Key rows contain the hash only.
   */
  inspect(): GatewayInspect {
    return {
      regionId: this.regionId,
      fleets: [...this.fleets.values()].map(clone),
      apiKeys: [...this.keys.values()].map((key) => ({
        keyId: key.keyId,
        fleetId: key.fleetId,
        secretHash: key.secretHash,
        revokedAt: key.revokedAt,
        retiresAt: key.retiresAt,
      })),
      vehicles: [...this.vehicles.values()].map(clone),
      offers: [...this.offers.values()].map(clone),
      trips: [...this.trips.values()].map(clone),
      claims: this.claims.map(clone),
      threads: [...this.threads.values()].map(clone),
      incidents: this.incidents.map(clone),
      ratings: this.ratings.map(clone),
      complaints: [...this.complaints.values()].map(clone),
      audit: this.auditLog.map(clone),
      repositionRecommendations: [...this.recommendationsByFleet.entries()].flatMap(([fleetId, rows]) =>
        rows.map((row) => ({ ...clone(row), fleetId })),
      ),
    }
  }

  private approvalProblems(fleetId: string, now: Date = this.now()): string[] {
    const fleet = this.requireFleet(fleetId)
    const region = regionCheckpoint(this.regionId).check({ now, permits: fleet.permits })
    return [...region.reasons, ...insuranceProblems(fleet.insurance, now), ...agreementProblems(fleet.dispatchAgreement, now)]
  }

  private assertEligible(fleetId: string): void {
    const reasons = this.approvalProblems(fleetId)
    if (reasons.length > 0) {
      throw new FleetGatewayError('REGION_INELIGIBLE', reasons.join(' '), 403)
    }
  }

  private assertOpen(offer: RideOffer): void {
    if (offer.status !== 'open') {
      throw new FleetGatewayError('OFFER_CLOSED', 'This offer is no longer open.', 409)
    }
    if (this.now().getTime() >= new Date(offer.deadlineAt).getTime()) {
      offer.status = 'expired'
      offer.resolvedAt = this.iso()
      this.audit(offer.fleetId, 'system', 'offer_expired', `Offer ${offer.id} expired.`)
      this.deliver(offer.fleetId, 'offer.expired', clone(offer))
      throw new FleetGatewayError('OFFER_EXPIRED', 'The accept timeout has passed.', 409)
    }
  }

  private releaseVehicle(vehicleId: string): void {
    const vehicle = this.vehicles.get(vehicleId)
    if (vehicle) vehicle.busy = false
  }

  private deliver(fleetId: string, type: string, data: unknown): void {
    const fleet = this.fleets.get(fleetId)
    const secret = fleet ? this.signingSecrets(fleetId)[0] : undefined
    if (!fleet?.webhookUrl || !secret) {
      this.audit(fleetId, 'system', 'webhook_skipped', `No webhook URL for ${type}.`)
      return
    }
    const eventId = nid('evt')
    const timestamp = Math.floor(this.now().getTime() / 1000)
    const body = JSON.stringify({ id: eventId, type, createdAt: this.iso(), data })
    const signature = signWebhook({ secret, timestamp, eventId, body })
    try {
      this.transport.deliver({
        url: fleet.webhookUrl,
        body,
        headers: webhookHeaders({ timestamp, eventId, signature }),
      })
    } catch {
      this.audit(fleetId, 'system', 'webhook_failed', `Delivery failed for ${type}.`)
    }
  }

  private message(threadId: string, from: 'rider' | 'fleet', body: string): SupportMessage {
    return {
      id: nid('msg'),
      threadId,
      from,
      body: requireText(body, 'Message', 2000),
      at: this.iso(),
    }
  }

  private buildVehicle(fleetId: string, input: RegisterVehicleInput, id = nid('veh')): VehicleRecord {
    assertPolygon(input.serviceArea)
    if (input.petPolicy !== 'no_pets' && input.petPolicy !== 'pets_allowed') {
      throw new FleetGatewayError('BAD_PET_POLICY', 'Pet policy must be no_pets or pets_allowed.')
    }
    const petFeeCents = integerIn(input.petFeeCents, 'petFeeCents', 0, 100_000)
    const cleaningCapCents =
      input.cleaningCapCents === null ? null : integerIn(input.cleaningCapCents, 'cleaningCapCents', 0, 100_000)
    if (input.petPolicy === 'no_pets' && (petFeeCents > 0 || cleaningCapCents !== null)) {
      throw new FleetGatewayError('BAD_PET_POLICY', 'A no-pets vehicle has no pet fee and no cleaning cap.')
    }
    return {
      id,
      fleetId,
      name: requireText(input.name, 'Vehicle name', 80),
      make: requireText(input.make, 'Make', 40),
      model: requireText(input.model, 'Model', 40),
      seats: integerIn(input.seats, 'seats', 1, 16),
      wheelchairAccessible: input.wheelchairAccessible === true,
      wavVerified: false,
      petPolicy: input.petPolicy,
      petFeeCents,
      cleaningCapCents,
      serviceArea: clone(input.serviceArea),
      rates: null,
      pickupGraceMinutes: 2,
      maxExtraPickupWaitMinutes: 10,
      online: false,
      busy: false,
      location: null,
    }
  }

  private requireFleet(fleetId: string): FleetRecord {
    const fleet = this.fleets.get(fleetId)
    if (!fleet) throw new FleetGatewayError('NOT_FOUND', 'Fleet not found.', 404)
    return fleet
  }

  private requireVehicle(fleetId: string, vehicleId: string): VehicleRecord {
    const vehicle = this.vehicles.get(vehicleId)
    if (!vehicle || vehicle.fleetId !== fleetId) {
      throw new FleetGatewayError('NOT_FOUND', 'Vehicle not found.', 404)
    }
    return vehicle
  }

  private vehicleById(vehicleId: string): VehicleRecord {
    const vehicle = this.vehicles.get(vehicleId)
    if (!vehicle) throw new FleetGatewayError('NOT_FOUND', 'Vehicle not found.', 404)
    return vehicle
  }

  private requireOffer(fleetId: string, offerId: string): RideOffer {
    const offer = this.offers.get(offerId)
    if (!offer || offer.fleetId !== fleetId) throw new FleetGatewayError('NOT_FOUND', 'Offer not found.', 404)
    return offer
  }

  private requireTrip(fleetId: string, tripId: string): TripRecord {
    const trip = this.trips.get(tripId)
    if (!trip || trip.fleetId !== fleetId) throw new FleetGatewayError('NOT_FOUND', 'Trip not found.', 404)
    return trip
  }

  private audit(fleetId: string, actor: AuditActor, kind: string, summary: string): void {
    this.auditLog.push({ id: nid('aud'), fleetId, at: this.iso(), actor, kind, summary })
  }

  /**
   * Stores a new signing secret in the vault under a new name.
   * On rotation, every secret that is still current gets a 24-hour window.
   * Returns the raw secret once. The fleet record keeps the name.
   */
  private storeWebhookSecret(fleet: FleetRecord, first: boolean): string {
    const refs = this.webhookRefs.get(fleet.id) ?? []
    if (!first) {
      const retiresAt = new Date(this.now().getTime() + API_KEY_OVERLAP_MS).toISOString()
      for (const ref of refs) {
        if (ref.retiresAt === null) {
          ref.retiresAt = retiresAt
          fleet.previousWebhookSecretName = ref.name
          fleet.previousWebhookSecretRetiresAt = retiresAt
        }
      }
    }
    const serial = (this.webhookSerial.get(fleet.id) ?? 0) + 1
    this.webhookSerial.set(fleet.id, serial)
    const name = `fleet/${fleet.id}/webhook/${serial}`
    const secret = issueWebhookSecret()
    this.webhookVault.put(name, secret)
    refs.push({ name, retiresAt: null })
    this.webhookRefs.set(fleet.id, refs)
    fleet.webhookSecretName = name
    return secret
  }

  private now(): Date {
    return this.clock.now()
  }

  private iso(): string {
    return this.now().toISOString()
  }
}

export interface GatewayInspect {
  regionId: string
  fleets: FleetRecord[]
  apiKeys: { keyId: string; fleetId: string; secretHash: string; revokedAt: string | null; retiresAt: string | null }[]
  vehicles: VehicleRecord[]
  offers: RideOffer[]
  trips: TripRecord[]
  claims: ClaimRecord[]
  threads: SupportThread[]
  incidents: IncidentRecord[]
  ratings: FleetRating[]
  complaints: ComplaintRecord[]
  audit: AuditEvent[]
  repositionRecommendations: (PositioningRecommendation & { fleetId: string })[]
}

const RIDER_WEBHOOKS: Record<RiderCommand, string> = {
  unlock: 'vehicle.unlock',
  honk: 'vehicle.honk',
  help: 'assistance.requested',
  emergency: 'emergency.alert',
}

function webhookTypeFor(command: RiderCommand): string {
  return RIDER_WEBHOOKS[command]
}

function allowedPhase(from: TripPhase, to: TripPhase): boolean {
  return (
    (from === 'accepted' && to === 'en_route') ||
    (from === 'en_route' && to === 'arrived') ||
    (from === 'arrived' && to === 'in_trip') ||
    (from === 'in_trip' && to === 'completed')
  )
}

function nid(prefix: string): string {
  return `${prefix}_${randomBytes(8).toString('hex')}`
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function requireText(value: string, label: string, max: number): string {
  if (typeof value !== 'string') throw new FleetGatewayError('BAD_INPUT', `${label} is required.`)
  const text = value.trim()
  if (text.length === 0 || text.length > max) {
    throw new FleetGatewayError('BAD_INPUT', `${label} must be from 1 to ${max} characters.`)
  }
  return text
}

function integerIn(value: number, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new FleetGatewayError('BAD_INPUT', `${label} must be an integer from ${min} to ${max}.`)
  }
  return value
}

function cleanDmvPermit(
  permit: { id: string; expiresOn?: string | null; reviewOn?: string | null } | undefined,
  now: Date,
): DmvDeploymentPermit {
  if (!permit) throw new FleetGatewayError('BAD_PERMIT', 'California DMV driverless deployment permit is required.', 422)
  const id = requireText(permit.id, 'California DMV driverless deployment permit id', 80)
  const printed = typeof permit.expiresOn === 'string' ? permit.expiresOn.trim() : ''
  if (printed) {
    if (!permitExpiry(printed)) {
      throw new FleetGatewayError('BAD_PERMIT', 'California DMV driverless deployment permit expiry is not a date.', 422)
    }
    return { id, expiresOn: printed, expirySource: 'printed' }
  }
  const review = typeof permit.reviewOn === 'string' ? permit.reviewOn.trim() : ''
  const error = reviewDateError(review, now)
  if (error) throw new FleetGatewayError('BAD_PERMIT', error, 422)
  return { id, expiresOn: review, expirySource: 'review' }
}

function cleanPermit(permit: { id: string; expiresOn: string } | undefined, label: string): { id: string; expiresOn: string } {
  if (!permit) throw new FleetGatewayError('BAD_PERMIT', `${label} is required.`, 422)
  return {
    id: requireText(permit.id, `${label} id`, 80),
    expiresOn: requireText(permit.expiresOn, `${label} expiry`, 40),
  }
}

function normalizeWebhook(url: string | null): string | null {
  if (url === null || url === undefined || url === '') return null
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new FleetGatewayError('BAD_WEBHOOK', 'Webhook URL is not a URL.')
  }
  const local = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost'
  const https = parsed.protocol === 'https:'
  const localHttp = parsed.protocol === 'http:' && local
  if (!https && !localHttp) {
    throw new FleetGatewayError('BAD_WEBHOOK', 'Webhook URL must be https, or http on localhost for a simulator.')
  }
  parsed.username = ''
  parsed.password = ''
  return parsed.toString()
}

export type { FleetStatus }
