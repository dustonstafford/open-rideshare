import type { DriverFareRates, TripUsage } from '@open-rideshare/engine'

/** A human driver or an autonomous vehicle. Matching is expected to use the same two values. */
export type VehicleKind = 'human' | 'autonomous'

export type FleetStatus = 'pending' | 'approved' | 'suspended' | 'paused'

/** Proof of insurance. A date-only expiry lasts through the end of that UTC day. */
export interface InsuranceRecord {
  policyNumber: string
  expiresOn: string
}

/**
 * Signed dispatch agreement between the fleet and the operator.
 * `fileRef` is a storage path or object id. The file bytes are not on this record.
 */
export interface DispatchAgreement {
  fileRef: string
  signedOn: string
  fleetParty: string
  operatorParty: string
}

export type PetPolicy = 'no_pets' | 'pets_allowed'

export type OfferStatus = 'open' | 'accepted' | 'declined' | 'expired' | 'withdrawn'

/** Lifecycle of an accepted trip. A remote assist is an event, not a phase. */
export type TripPhase = 'accepted' | 'en_route' | 'arrived' | 'in_trip' | 'completed' | 'faulted'

export type TripStatusPush = 'en_route' | 'arrived' | 'in_trip' | 'completed' | 'vehicle_fault' | 'remote_assist'

/** Published fares plus the fleet's pickup-wait settings. Omitted wait fields keep the vehicle's current values. */
export interface FleetRateInput extends DriverFareRates {
  pickupGraceMinutes?: number
  maxExtraPickupWaitMinutes?: number
}

export type ClaimKind = 'cleaning' | 'damage'

export interface LngLat {
  lng: number
  lat: number
}

/** GeoJSON polygon. Coordinates are [longitude, latitude]. The exterior ring is the service area. */
export interface ServiceAreaPolygon {
  type: 'Polygon'
  coordinates: number[][][]
}

export interface PermitRecord {
  /** Identifier printed on the permit. This software does not look the id up. */
  id: string
  /**
   * When the operator must treat the permit as ended.
   * A date `YYYY-MM-DD` lasts through the end of that UTC day.
   * A full timestamp expires at that instant.
   */
  expiresOn: string
}

/**
 * What the operator types for the DMV deployment permit.
 * `expiresOn` is the date printed on the permit.
 * When that permit prints no expiry, `expiresOn` is empty and `reviewOn` is required.
 */
export interface DmvPermitInput {
  id: string
  expiresOn?: string | null
  reviewOn?: string | null
}

/** Stored DMV permit. `expiresOn` is the printed date, or the review date when none is printed. */
export interface DmvDeploymentPermit {
  id: string
  expiresOn: string
  expirySource: 'printed' | 'review'
}

/** Permit entry for region `us-ca`, before the review date is resolved. */
export interface UsCaPermitInput {
  tcpNumber: string
  cpucDriverlessDeployment: PermitRecord
  caDmvDriverlessDeployment: DmvPermitInput
}

/** Both permits, the TCP number, and an effective DMV expiry are required in region `us-ca`. */
export interface UsCaFleetPermits {
  tcpNumber: string
  cpucDriverlessDeployment: PermitRecord
  caDmvDriverlessDeployment: DmvDeploymentPermit
}

export interface FleetRecord {
  id: string
  name: string
  status: FleetStatus
  webhookUrl: string | null
  /**
   * Name of the current webhook signing secret in Supabase Vault.
   * The secret value is not stored on this record.
   */
  webhookSecretName: string
  /** Previous vault name, while that secret is still inside the rotation window. */
  previousWebhookSecretName: string | null
  previousWebhookSecretRetiresAt: string | null
  permits: UsCaFleetPermits | null
  /** Required before approval. Null until the operator records it. */
  insurance: InsuranceRecord | null
  /** Required before approval, with permits and insurance. Null until the operator records it. */
  dispatchAgreement: DispatchAgreement | null
  createdAt: string
}

export interface VehicleRecord {
  id: string
  fleetId: string
  name: string
  make: string
  model: string
  /** Passenger seats. An autonomous vehicle has no driver seat in this count. */
  seats: number
  wheelchairAccessible: boolean
  /** An operator sets this. A fleet claim alone does not match a wheelchair-accessible request. */
  wavVerified: boolean
  petPolicy: PetPolicy
  petFeeCents: number
  /** Null means a cleaning claim cannot be filed. */
  cleaningCapCents: number | null
  serviceArea: ServiceAreaPolygon
  rates: DriverFareRates | null
  /** Free pickup grace in whole minutes, 0 to 5. Default 2. */
  pickupGraceMinutes: number
  /** Extra pickup wait a rider can buy, in whole minutes, 0 to 20. Default 10. Zero is allowed. */
  maxExtraPickupWaitMinutes: number
  online: boolean
  busy: boolean
  location: (LngLat & { at: string }) | null
}

export interface RideOffer {
  id: string
  fleetId: string
  vehicleId: string
  status: OfferStatus
  riderId: string
  pickup: LngLat
  dropoff: LngLat
  pickupLabel: string
  dropoffLabel: string
  seats: number
  wheelchairAccessible: boolean
  pets: boolean
  serviceAnimal: boolean
  /** Engine quote from the vehicle's published rates. The pet fee is not inside this figure. */
  quoteTotalCents: number
  petFeeCents: number
  /** What the rider is shown: the engine quote plus a pet fee, when one applies. */
  totalCents: number
  cleaningCapCents: number | null
  trip: TripUsage
  offeredAt: string
  deadlineAt: string
  resolvedAt: string | null
}

export interface TripRecord {
  id: string
  offerId: string
  fleetId: string
  vehicleId: string
  phase: TripPhase
  petFeeCents: number
  cleaningCapCents: number | null
  pets: boolean
  serviceAnimal: boolean
  totalCents: number
  /** What the rider is charged. Null until the trip ends. Zero after a vehicle fault. */
  riderChargeCents: number | null
  /** Replacement fare recorded against this fleet after a breakdown. Null until one is recorded. */
  fleetReplacementCents: number | null
  updatedAt: string
}

export interface TripEvent {
  id: string
  tripId: string
  kind: 'status' | 'vehicle_fault' | 'remote_assist'
  phase: TripPhase
  note: string | null
  at: string
}

export interface ClaimRecord {
  id: string
  tripId: string
  fleetId: string
  kind: ClaimKind
  amountCents: number
  note: string
  photoCount: number
  /** Recorded for the operator. This gateway does not charge the rider. */
  status: 'recorded'
  at: string
}

export interface SupportMessage {
  id: string
  threadId: string
  from: 'rider' | 'fleet'
  body: string
  at: string
}

export interface SupportThread {
  id: string
  fleetId: string
  riderId: string
  tripId: string | null
  messages: SupportMessage[]
}

export type AuditActor = 'operator' | 'fleet' | 'system'

export type RiderCommand = 'unlock' | 'honk' | 'help' | 'emergency'

export interface IncidentRecord {
  id: string
  fleetId: string
  summary: string
  occurredAt: string
  /** Null when the fleet has not reported it yet. */
  reportedAt: string | null
  overdue: boolean
}

export interface FleetRating {
  id: string
  fleetId: string
  tripId: string
  /** Empty when the rating is automatic. */
  riderId: string
  stars: number
  note: string
  /** A fleet cancel after accept. A rider did not type this rating. */
  automatic: boolean
  at: string
}

export type ComplaintOwner = 'fleet' | 'operator'

export interface ComplaintRecord {
  id: string
  fleetId: string
  riderId: string
  tripId: string | null
  body: string
  /** A new complaint starts with the fleet. The operator can take it over. */
  owner: ComplaintOwner
  openedAt: string
}

export interface FleetDashboard {
  carsOnline: number
  activeTrips: number
  /** Sum of completed trip totals, in integer cents. The payout is that fare minus the operator fee. */
  earningsCents: number
  incidents: readonly IncidentRecord[]
  ratingCount: number
  /** Null when the fleet has no ratings. Milli-stars, 5000 is 5.0. */
  ratingAverageMilli: number | null
}

export interface AuditEvent {
  id: string
  fleetId: string
  at: string
  actor: AuditActor
  kind: string
  summary: string
}

export interface Clock {
  now(): Date
}

export const systemClock: Clock = { now: () => new Date() }
