import type { CancellationResult, LatLng, MatchMode, PayoutTiming, PersonRating, Quote, RateLine } from '@open-rideshare/engine'

export type { CancellationResult, LatLng, MatchMode, PersonRating, Quote, RateLine }

/** A person driving, or a vehicle that drives itself. */
export type VehicleKind = 'human' | 'autonomous'

/**
 * After a decline inside the grace window.
 * `return_to_list` is the default. `auto_next` books the next listed option
 * when its price is unchanged.
 */
export type FallbackMode = 'auto_next' | 'return_to_list'

export type RidePhase =
  | 'requested'
  | 'offers_shown'
  | 'grace'
  | 'accepted'
  | 'en_route'
  | 'arrived'
  | 'in_trip'
  | 'completed'
  | 'rider_cancelled'
  | 'driver_cancelled'
  | 'driver_no_show'
  | 'rider_no_show'
  | 'mutual_cancelled'
  | 'vehicle_fault'
  | 'unmatched'

export interface DriverFix {
  lat: number
  lng: number
  /** When this fix was observed, in milliseconds. Matching does not read a clock. */
  observedAtMs: number
}

export interface VehicleRecord {
  vehicleId: string
  vehicleKind: VehicleKind
  /** Set when a fleet gateway owns the vehicle. Null for a driver on their own. */
  fleetId: string | null
  make: string
  model: string
  seats: number
  /**
   * Operator-verified wheelchair-accessible vehicle (ramp or lift).
   * A self-mark without this flag does not pass the rider filter.
   */
  wheelchairAccessibleVerified: boolean
  /**
   * The driver can carry and help stow the rider's own folding wheelchair.
   * The product default is yes. It is not required of every car.
   * Store yes until the driver turns it off.
   */
  carriesFoldingWheelchair: boolean
}

/**
 * One driver, or one autonomous vehicle, as this operator currently knows them.
 * Rates on this record are the rates already in effect. A price change waits
 * 30 seconds in the app. This package does not apply that delay.
 */
export interface DriverRecord {
  driverId: string
  operatorId: string
  vehicleKind: VehicleKind
  fleetId: string | null
  vehicle: VehicleRecord
  perMileMicrocents: number
  perMinuteMicrocents: number
  minimumFareCents: number | null
  /** Flat per-ride pet fee, in cents. Default 0. A service animal alone never adds it. */
  petFeeCents: number
  acceptsPets: boolean
  /** Null means no cleaning charge can be applied. Not added to the fare. */
  cleaningCapCents: number | null
  acceptsStops: boolean
  /** Null means a stop wait is not billed. */
  maxStopWaitSeconds: number | null
  /** Free pickup grace. Whole minutes from 0 to 5, stored in seconds. Default 120. */
  pickupGraceSeconds: number
  /** Extra pickup wait the rider can buy. Whole minutes from 0 to 20, stored in seconds. Default 600. Zero hides the button. */
  maxExtraPickupWaitSeconds: number
  rating: PersonRating
  minimumRiderRatingMilliStars: number | null
  includeNewRiders: boolean
  availability: 'online' | 'standby' | 'offline'
  location: DriverFix | null
  /** When set, do not offer a ride that would get the driver home after this instant. */
  clockOffAtMs: number | null
  chainingEnabled: boolean
  /** Null means chaining is on but no radius was chosen, so no chained offer is made. */
  chainingRadiusMeters: number | null
  /** Driver cancels outside the grace window. A decline inside the window does not count. */
  cancelsInARow: number
  /** Operator cost lines from the cost engine. Empty until those lines exist. */
  operatorLines: RateLine[]
  /** High-demand adjustment already chosen for this driver. 0 when there is none. */
  demandPremiumPpm: number
  activeRideId: string | null
  activePhase: RidePhase | null
  activeDropoff: LatLng | null
  /** Seconds until the active trip's drop-off. Used only for a chained pickup. */
  activeRemainingSeconds: number
  chainedRideId: string | null
}

export interface RiderProfile {
  riderId: string
  rating: PersonRating
  minimumDriverRatingMilliStars: number | null
  /** Default in the product is on. The caller passes the rider's saved value. */
  includeNewDrivers: boolean
}

export interface RideRequest {
  pickup: LatLng
  dropoff: LatLng
  stops?: readonly LatLng[]
  shape?: 'direct' | 'round_wait' | 'round_two'
  /** Required for a round trip. Ignored for a direct trip. */
  returnTo?: LatLng | null
  /** Wait at the turnaround for `round_wait`. Also the stop wait on a direct trip. */
  requestedWaitSeconds?: number
  stopWaitSeconds?: number
  minimumSeats?: number
  /** Null means the rider set no pickup-time limit. */
  maxPickupSeconds?: number | null
  wheelchairAccessibleOnly?: boolean
  foldingWheelchair?: boolean
  pet?: boolean
  serviceAnimal?: boolean
  /** Default false. When true, autonomous vehicles are left off the list. */
  excludeAutonomous?: boolean
  /**
   * Any, human only, or self-driving only. Default any.
   * When this is set, it wins over `excludeAutonomous`.
   */
  vehiclePreference?: 'any' | 'human' | 'autonomous'
  mode: MatchMode
  /** Default `return_to_list`. */
  fallback?: FallbackMode
  /** When the rider booked the pickup. Null means the wait can start as soon as the driver arrives. */
  scheduledPickupAtMs?: number | null
}

export interface NormalizedRequest {
  pickup: LatLng
  dropoff: LatLng
  stops: LatLng[]
  shape: 'direct' | 'round_wait' | 'round_two'
  returnTo: LatLng | null
  requestedWaitSeconds: number
  stopWaitSeconds: number
  minimumSeats: number
  maxPickupSeconds: number | null
  wheelchairAccessibleOnly: boolean
  foldingWheelchair: boolean
  pet: boolean
  serviceAnimal: boolean
  excludeAutonomous: boolean
  vehiclePreference: 'any' | 'human' | 'autonomous'
  mode: MatchMode
  fallback: FallbackMode
  scheduledPickupAtMs: number | null
}

export interface FareOffer {
  driverId: string
  vehicleId: string
  vehicleKind: VehicleKind
  fleetId: string | null
  make: string
  model: string
  seats: number
  /** Quote total plus the pet fee when one applies. This is the price the rider sees. */
  totalFareCents: number
  petFeeCents: number
  cleaningCapCents: number | null
  /** Free minutes at the pin, shown on the fare list before booking. */
  pickupGraceSeconds: number
  pickupSeconds: number
  rideSeconds: number
  dropoffSeconds: number
  ratingStatus: 'new' | 'rated'
  averageMilliStars: number | null
  preselected: boolean
  /** Engine quote. The pet fee is not one of its lines. Add it on the driver side. */
  quote: Quote
  /** What a later return booking would cost. Not charged now. Null on a direct trip. */
  returnIfBookedLaterCents: number | null
}

export interface LockedFare {
  quote: Quote
  petFeeCents: number
  totalCents: number
  /** Driver pickup line. This is what a rider no-show pays. */
  pickupDriveCents: number
  cleaningCapCents: number | null
}

export interface RideIncident {
  kind:
    | 'driver_declined'
    | 'driver_cancelled'
    | 'rider_cancelled'
    | 'driver_no_show'
    | 'rider_no_show'
    | 'rider_no_show_void'
    | 'mutual_cancelled'
  driverId: string | null
  atMs: number
  totalCents: number
  driverPaid: boolean
}

export interface PhaseMark {
  phase: RidePhase
  atMs: number
}

export interface PendingStop {
  totalCents: number
  quote: Quote
  petFeeCents: number
  stops: LatLng[]
  stopWaitSeconds: number
  dropoff: LatLng
}

export type FleetTrack = 'none' | 'offered' | 'kept' | 'closed'

/** The operator collects this fare and pays the rest on the driver payout timing setting. */
export interface FareCollection {
  collectedCents: number
  operatorFeeCents: number
  payeeCents: number
  payee: 'driver' | 'fleet'
  payout: PayoutTiming
}

/**
 * A self-driving car broke down before dropoff.
 * The rider pays nothing. The replacement fare is recorded against the fleet.
 */
export interface BreakdownRecord {
  riderChargeCents: 0
  fleetId: string
  fleetReplacementCents: number
  replacementRideId: string | null
  replacementDriverId: string | null
  pickupSeconds: number | null
}

export interface RideRecord {
  rideId: string
  operatorId: string
  rider: RiderProfile
  request: NormalizedRequest
  phase: RidePhase
  phaseLog: PhaseMark[]
  offers: FareOffer[]
  preselectedDriverId: string | null
  assignedDriverId: string | null
  assignSlot: 'primary' | 'chain' | null
  vehicleKind: VehicleKind | null
  fleetId: string | null
  vehicleId: string | null
  usesFleet: boolean
  fleetTrack: FleetTrack
  bookedAtMs: number | null
  graceEndsAtMs: number | null
  acceptedAtMs: number | null
  arrivedAtMs: number | null
  /** When the driver-no-show start clock begins. Null while a chained ride is still waiting. */
  noShowClockStartedAtMs: number | null
  locked: LockedFare | null
  settlement: CancellationResult | null
  /** Set when the trip is completed. Null until then. */
  collection: FareCollection | null
  /** Set when a self-driving car faults before dropoff. */
  breakdown: BreakdownRecord | null
  /** The rider pays nothing when this fleet is paying for a replacement. */
  paidByFleetId: string | null
  replacesRideId: string | null
  /** What the rider is charged for this trip. Null until the trip ends. */
  riderChargeCents: number | null
  /** One automatic star on the fleet when the fleet cancels after accept. Null otherwise. */
  fleetCancelStars: 1 | null
  standbyNoticeCount: number
  standbyNoticeDriverIds: string[]
  fallbacksUsed: number
  rejectedDriverIds: string[]
  pendingConfirmDriverId: string | null
  pendingStop: PendingStop | null
  startedTowardPickup: boolean
  leftPickup: boolean
  arrivalSlipSeconds: number | null
  /** Copied from the driver at booking. */
  pickupGraceSeconds: number
  maxExtraPickupWaitSeconds: number
  /** Extra wait the rider has bought. Pushes the no-show point back. Not a charge by itself. */
  purchasedExtraSeconds: number
  /** Seconds past the grace to bill. Zero on a no-show, and zero until the rider is in the car. */
  pickupWaitSeconds: number
  mutualProposal: 'rider' | 'driver' | null
  incidents: RideIncident[]
  engagedOpen: boolean
  rebookOffered: boolean
}

export interface RideView {
  rideId: string
  operatorId: string
  phase: RidePhase
  phaseLog: PhaseMark[]
  offers: FareOffer[]
  preselectedDriverId: string | null
  assignedDriverId: string | null
  vehicleKind: VehicleKind | null
  fleetId: string | null
  vehicleId: string | null
  bookedAtMs: number | null
  graceEndsAtMs: number | null
  acceptedAtMs: number | null
  arrivedAtMs: number | null
  lockedTotalCents: number | null
  petFeeCents: number
  cleaningCapCents: number | null
  settlement: CancellationResult | null
  collection: FareCollection | null
  breakdown: BreakdownRecord | null
  paidByFleetId: string | null
  replacesRideId: string | null
  riderChargeCents: number | null
  fleetCancelStars: 1 | null
  standbyNoticeCount: number
  fallbacksUsed: number
  incidents: RideIncident[]
  pendingConfirmDriverId: string | null
  pendingStopTotalCents: number | null
  rebookOffered: boolean
  mutualProposal: 'rider' | 'driver' | null
  pickupGraceSeconds: number
  maxExtraPickupWaitSeconds: number
  purchasedExtraSeconds: number
  pickupWaitSeconds: number
  /** Null until the driver is at the pin and, for a scheduled ride, the booked time has arrived. */
  pickupWaitClockStartMs: number | null
  /** Null until the clock has started. Includes purchased extra minutes. */
  riderNoShowAtMs: number | null
}

export type EngagedStopReason =
  | 'completed'
  | 'rider_cancelled'
  | 'driver_declined'
  | 'driver_cancelled'
  | 'driver_no_show'
  | 'rider_no_show'
  | 'driver_left_pickup'
  | 'mutual_cancelled'
  | 'vehicle_fault'

export interface BusySignal {
  driverId: string
  operatorId: string
  rideId: string
  fleetId: string | null
  vehicleKind: VehicleKind
  /** True while a ride on this operator holds the driver. */
  busy: boolean
  /**
   * True when this operator has taken the driver offline.
   * The driver app should not list them on other operators until they tap online.
   */
  offline: boolean
  atMs: number
}

export type MatchingEvent =
  | {
      type: 'engaged_start'
      driverId: string
      rideId: string
      operatorId: string
      atMs: number
    }
  | {
      type: 'engaged_stop'
      driverId: string
      rideId: string
      operatorId: string
      atMs: number
      reason: EngagedStopReason
    }
  | { type: 'busy'; signal: BusySignal }
  | {
      type: 'offers_shown'
      rideId: string
      count: number
      preselectedDriverId: string | null
      atMs: number
    }
  | {
      type: 'booked'
      rideId: string
      driverId: string
      vehicleKind: VehicleKind
      fleetId: string | null
      totalCents: number
      graceEndsAtMs: number
      atMs: number
    }
  | {
      type: 'price_changed'
      rideId: string
      driverId: string
      previousCents: number
      nextCents: number
      atMs: number
    }
  | {
      type: 'fallback'
      rideId: string
      fromDriverId: string
      toDriverId: string | null
      atMs: number
    }
  | { type: 'driver_unavailable'; rideId: string; driverId: string; atMs: number }
  | { type: 'offline_warning'; driverId: string; remainingCancels: number; atMs: number }
  | { type: 'forced_offline'; driverId: string; reason: 'cancels' | 'driver_no_show'; atMs: number }
  | {
      type: 'incident'
      rideId: string
      kind: RideIncident['kind']
      driverId: string | null
      totalCents: number
      atMs: number
    }
  | { type: 'closed'; rideId: string; phase: RidePhase; totalCents: number; atMs: number }
  | {
      type: 'pickup_wait_extended'
      rideId: string
      driverId: string
      addedSeconds: number
      purchasedExtraSeconds: number
      riderNoShowAtMs: number
      /** Price shown before confirm. The receipt bills only the minutes actually waited. */
      quoteCents: number
      atMs: number
    }

export interface StepResult {
  ride: RideView
  events: MatchingEvent[]
}

export type ExclusionReason =
  | 'other_operator'
  | 'offline'
  | 'standby'
  | 'not_standby'
  | 'rejected'
  | 'missing_location'
  | 'stale_location'
  | 'inconsistent_vehicle'
  | 'incomplete_vehicle'
  | 'autonomous'
  | 'human'
  | 'booked_elsewhere'
  | 'wheelchair'
  | 'folding_wheelchair'
  | 'pets'
  | 'stops'
  | 'seats'
  | 'rider_rating'
  | 'driver_rating'
  | 'busy'
  | 'outside_chain_radius'
  | 'outside_radius'
  | 'clock_off'
  | 'eta'
  | 'no_route'
  | 'unpriceable'
  | 'filtered'

export interface Exclusion {
  driverId: string
  reason: ExclusionReason
}
