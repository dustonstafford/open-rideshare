import {
  billablePickupWaitSeconds,
  billBreakdown,
  canBuyPickupWaitExtension,
  collectFare,
  confirmStopChange,
  haversineMeters,
  isPickupWaitExtension,
  pickupWaitClockStartMs,
  pickupWaitExtensionCents,
  ratingState,
  scheduledRideReminder,
  settleCancellation,
} from '@open-rideshare/engine'
import type { CancellationKind, CancellationResult, ScheduledReminder } from '@open-rideshare/engine'
import { selectCandidates } from './candidates.js'
import { offersBySoonestPickup } from './replacement.js'
import { MatchingError } from './errors.js'
import { assignmentKey, type CarAssignmentLock } from './cars.js'
import { optimizeMatchingFleet, type DriverPositioningState } from './fleet-tracking.js'
import type { DemandZoneInput, FleetPositioningPlan, PositioningConfig, TrackedVehicle } from './positioning.js'
import { normalizeRequest } from './request.js'
import { resolveSettings, type MatchingSettings } from './settings.js'
import type {
  Clock,
  FleetAcceptProvider,
  FleetCloseOutcome,
  FleetEndOutcome,
  IdGenerator,
  MatchingStore,
  MultiOperatorBusy,
  Routing,
} from './ports.js'
import type {
  BusySignal,
  DriverRecord,
  EngagedStopReason,
  FareOffer,
  LatLng,
  LockedFare,
  MatchingEvent,
  RideIncident,
  RidePhase,
  RideRecord,
  RideRequest,
  RideView,
  RiderProfile,
  StepResult,
} from './types.js'

const TERMINAL: readonly RidePhase[] = [
  'completed',
  'rider_cancelled',
  'driver_cancelled',
  'driver_no_show',
  'rider_no_show',
  'mutual_cancelled',
  'vehicle_fault',
  'unmatched',
]

export interface FaultResult {
  ride: RideView
  replacement: RideView | null
  events: MatchingEvent[]
}

export interface MatchingDeps {
  clock: Clock
  ids: IdGenerator
  routing: Routing
  store: MatchingStore
  busy: MultiOperatorBusy
  fleet?: FleetAcceptProvider | null
  /**
   * Shared across operators. When set, an autonomous car booked on one
   * operator cannot be assigned on another.
   */
  cars?: CarAssignmentLock | null
  settings?: Partial<MatchingSettings>
  /** When set, a pickup outside it is refused. Drop-offs are not checked. */
  pickupAllowed?: (pickup: LatLng) => boolean
}

export interface OpenRequestInput {
  operatorId: string
  rider: RiderProfile
  request: RideRequest
  /** A saved ride is a reminder. It is not dispatched. */
  saved?: boolean
}

export interface StopChange {
  stops: readonly LatLng[]
  stopWaitSeconds: number
  dropoff?: LatLng
}

/**
 * A saved ride is a reminder and a demand signal. It does not book a driver.
 */
export function savedRideReminder(): { booked: false; reminder: ScheduledReminder } {
  return { booked: false, reminder: scheduledRideReminder() }
}

/**
 * One operator's matching session.
 * Time, ids, routing, storage, and the fleet gateway are injected.
 * An online driver is booked when the rider picks. The grace window is the
 * chance to decline. Silence keeps a human ride. A silent autonomous vehicle
 * is a free decline. A fleet uses that same window.
 */
export class MatchingSession {
  private readonly clock: Clock
  private readonly ids: IdGenerator
  private readonly routing: Routing
  private readonly store: MatchingStore
  private readonly busy: MultiOperatorBusy
  private readonly fleet: FleetAcceptProvider | null
  private readonly cars: CarAssignmentLock | null
  private readonly settings: MatchingSettings
  private readonly pickupAllowed: ((pickup: LatLng) => boolean) | null
  /** Rider id to the time they agreed to a driverless ride. One agreement covers later trips. */
  private readonly driverlessConsentAtMs = new Map<string, number>()
  /** Optional driver positioning state (repositioning target and dismissed zones). Never penalized. */
  private readonly positioningState = new Map<string, DriverPositioningState>()

  constructor(deps: MatchingDeps) {
    this.clock = deps.clock
    this.ids = deps.ids
    this.routing = deps.routing
    this.store = deps.store
    this.busy = deps.busy
    this.fleet = deps.fleet ?? null
    this.cars = deps.cars ?? null
    this.settings = resolveSettings(deps.settings)
    this.pickupAllowed = deps.pickupAllowed ?? null
  }

  openRequest(input: OpenRequestInput): StepResult {
    if (input.saved) {
      throw new MatchingError(
        'NOT_A_BOOKING',
        'a saved ride is a reminder and a demand signal, not a dispatch',
      )
    }
    if (!input.operatorId || !input.rider.riderId) {
      throw new MatchingError('BAD_REQUEST', 'operator and rider are required')
    }
    try {
      ratingState(input.rider.rating, this.settings.minimumReviews)
    } catch {
      throw new MatchingError('BAD_REQUEST', 'the rider rating is not usable')
    }
    const request = normalizeRequest(input.request)
    if (this.pickupAllowed && !this.pickupAllowed(request.pickup)) {
      throw new MatchingError('PICKUP_OUTSIDE', 'this pickup is outside the service area')
    }
    const now = this.now()
    const ride = emptyRide(this.ids.next('ride'), input.operatorId, input.rider, request, now)
    const events: MatchingEvent[] = []
    this.rebuild(ride, events)
    this.enter(ride, 'offers_shown', now)
    return this.present(ride, events)
  }

  getRide(rideId: string): RideView {
    return toView(this.load(rideId), this.settings.riderNoShowWaitSeconds)
  }

  /** Driver ids to notify during the standby window. The rider list does not include them. */
  standbyNotices(rideId: string): readonly string[] {
    return [...this.load(rideId).standbyNoticeDriverIds]
  }

  refreshOffers(rideId: string): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['requested', 'offers_shown'], 'refresh')
    const events: MatchingEvent[] = []
    this.rebuild(ride, events)
    this.enter(ride, 'offers_shown', this.now())
    return this.present(ride, events)
  }

  /** Stores the time the rider agreed to a driverless ride. One agreement covers later trips. */
  recordDriverlessConsent(riderId: string, atMs: number): void {
    if (!riderId.trim() || !Number.isSafeInteger(atMs) || atMs <= 0) {
      throw new MatchingError('BAD_CONSENT', 'consent time is not valid')
    }
    this.driverlessConsentAtMs.set(riderId, atMs)
  }

  /**
   * Marks an online driver as optionally heading toward a recommended zone so anti-herding
   * counts them as incoming supply. Zero penalty if they later change course or cancel.
   */
  markDriverRepositioning(driverId: string, zoneId: string, etaSeconds: number | null = null): void {
    if (!driverId.trim() || !zoneId.trim()) {
      throw new MatchingError('BAD_REQUEST', 'driver and zone are required')
    }
    const existing = this.positioningState.get(driverId)
    this.positioningState.set(driverId, {
      repositioningZoneId: zoneId,
      repositioningEtaSeconds: etaSeconds,
      dismissedZoneIds: existing?.dismissedZoneIds ?? [],
    })
  }

  /** Clears a driver's optional repositioning target without penalty. */
  clearDriverRepositioning(driverId: string): void {
    const existing = this.positioningState.get(driverId)
    if (!existing) return
    this.positioningState.set(driverId, {
      repositioningZoneId: null,
      repositioningEtaSeconds: null,
      dismissedZoneIds: existing.dismissedZoneIds,
    })
  }

  /** Records a driver's optional dismissal of a zone recommendation without penalty. */
  dismissPositioningZone(driverId: string, zoneId: string): void {
    if (!driverId.trim() || !zoneId.trim()) {
      throw new MatchingError('BAD_REQUEST', 'driver and zone are required')
    }
    const existing = this.positioningState.get(driverId)
    const dismissed = existing?.dismissedZoneIds ?? []
    this.positioningState.set(driverId, {
      repositioningZoneId: existing?.repositioningZoneId === zoneId ? null : (existing?.repositioningZoneId ?? null),
      repositioningEtaSeconds: existing?.repositioningZoneId === zoneId ? null : (existing?.repositioningEtaSeconds ?? null),
      dismissedZoneIds: dismissed.includes(zoneId) ? [...dismissed] : [...dismissed, zoneId],
    })
  }

  /**
   * Evaluates all online human and self-driving vehicles for one operator against demand zones
   * and returns global anti-herding advisory recommendations.
   */
  fleetPositioning(input: {
    operatorId: string
    zones: readonly DemandZoneInput[]
    config?: Partial<PositioningConfig>
    canServeZone?: (vehicle: TrackedVehicle, zone: DemandZoneInput) => boolean
  }): FleetPositioningPlan {
    return optimizeMatchingFleet({
      drivers: this.store.listDrivers(),
      operatorId: input.operatorId,
      zones: input.zones,
      nowMs: this.now(),
      routing: this.routing,
      cars: this.cars,
      stateByDriverId: this.positioningState,
      config: {
        maxLocationAgeSeconds: this.settings.maxLocationAgeSeconds,
        ...input.config,
      },
      canServeZone: input.canServeZone,
    })
  }

  pick(rideId: string, driverId: string): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['offers_shown'], 'pick')
    const now = this.now()
    const events: MatchingEvent[] = []
    const listed = ride.offers.find((offer) => offer.driverId === driverId)
    if (!listed) throw new MatchingError('NOT_LISTED', 'that driver is not on the list')
    const fresh = this.offerFor(ride, driverId, false)
    if (!fresh) return this.unavailable(ride, driverId, events, now)
    if (fresh.totalFareCents !== listed.totalFareCents) {
      return this.holdForPrice(ride, driverId, listed.totalFareCents, fresh.totalFareCents, events, now)
    }
    const driver = this.store.getDriver(driverId)
    this.requireDriverlessConsent(ride, driver)
    if (!driver || !this.book(ride, driver, fresh, events, now)) {
      return this.unavailable(ride, driverId, events, now)
    }
    return this.present(ride, events)
  }

  confirmPrice(rideId: string): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['offers_shown'], 'confirm')
    const driverId = ride.pendingConfirmDriverId
    if (!driverId) throw new MatchingError('NOTHING_TO_CONFIRM', 'no price is waiting for confirmation')
    const now = this.now()
    const events: MatchingEvent[] = []
    const listed = ride.offers.find((offer) => offer.driverId === driverId)
    const fresh = this.offerFor(ride, driverId, false)
    if (!listed || !fresh) return this.unavailable(ride, driverId, events, now)
    if (fresh.totalFareCents !== listed.totalFareCents) {
      return this.holdForPrice(ride, driverId, listed.totalFareCents, fresh.totalFareCents, events, now)
    }
    const driver = this.store.getDriver(driverId)
    this.requireDriverlessConsent(ride, driver)
    if (!driver || !this.book(ride, driver, fresh, events, now)) {
      return this.unavailable(ride, driverId, events, now)
    }
    return this.present(ride, events)
  }

  /** Ends the grace window early. Silence does this too, when the window runs out. */
  accept(rideId: string): StepResult {
    const ride = this.load(rideId)
    const now = this.now()
    const events: MatchingEvent[] = []
    this.expireOpenGrace(ride, events, now)
    this.store.saveRide(ride)
    if (ride.phase === 'accepted' || ride.phase === 'en_route' || ride.phase === 'arrived' || ride.phase === 'in_trip') {
      return this.present(ride, events)
    }
    this.assertPhase(ride, ['grace'], 'accept')
    this.leaveGrace(ride, 'accepted', events, now)
    return this.present(ride, events)
  }

  decline(rideId: string): StepResult {
    const ride = this.load(rideId)
    const now = this.now()
    const events: MatchingEvent[] = []
    this.expireOpenGrace(ride, events, now)
    if (ride.phase !== 'grace') {
      this.store.saveRide(ride)
      if (ride.vehicleKind !== 'autonomous' && (ride.phase === 'accepted' || ride.phase === 'en_route' || ride.phase === 'arrived' || ride.phase === 'in_trip')) {
        return this.driverCancel(rideId)
      }
      return this.present(ride, events)
    }
    this.applyDecline(ride, events, now)
    return this.present(ride, events)
  }

  tick(rideId: string): StepResult {
    const ride = this.load(rideId)
    const now = this.now()
    const events: MatchingEvent[] = []
    this.expireOpenGrace(ride, events, now)
    if (this.missedStart(ride, now) || this.missedSlip(ride)) {
      this.applyDriverNoShow(ride, events, now)
    }
    return this.present(ride, events)
  }

  noteMovement(rideId: string, startedTowardPickup: boolean): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['grace', 'accepted', 'en_route'], 'movement')
    ride.startedTowardPickup = startedTowardPickup
    return this.present(ride, [])
  }

  noteArrivalSlip(rideId: string, slipSeconds: number): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['accepted', 'en_route'], 'slip')
    if (!Number.isSafeInteger(slipSeconds) || slipSeconds < 0) {
      throw new MatchingError('BAD_REQUEST', 'slip seconds must be a non-negative integer')
    }
    ride.arrivalSlipSeconds = slipSeconds
    const now = this.now()
    const events: MatchingEvent[] = []
    if (this.missedSlip(ride)) this.applyDriverNoShow(ride, events, now)
    return this.present(ride, events)
  }

  noteRemaining(rideId: string, seconds: number): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['grace', 'accepted', 'en_route', 'in_trip'], 'remaining')
    if (!Number.isSafeInteger(seconds) || seconds < 0) {
      throw new MatchingError('BAD_REQUEST', 'remaining seconds must be a non-negative integer')
    }
    const driverId = ride.assignedDriverId
    if (driverId) {
      const driver = this.store.getDriver(driverId)
      if (driver && driver.activeRideId === ride.rideId) {
        driver.activeRemainingSeconds = seconds
        this.store.saveDriver(driver)
      }
    }
    return this.present(ride, [])
  }

  /** The caller judged a driver no-show from a slip rule this package was not given. */
  reportDriverNoShow(rideId: string): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['accepted', 'en_route'], 'driver no-show')
    const events: MatchingEvent[] = []
    this.applyDriverNoShow(ride, events, this.now())
    return this.present(ride, events)
  }

  markEnRoute(rideId: string): StepResult {
    const ride = this.load(rideId)
    if (ride.phase === 'en_route') return this.present(ride, [])
    const now = this.now()
    const events: MatchingEvent[] = []
    this.expireOpenGrace(ride, events, now)
    this.store.saveRide(ride)
    this.assertPhase(ride, ['grace', 'accepted'], 'en route')
    if (ride.phase === 'grace') this.leaveGrace(ride, 'accepted', events, now)
    ride.startedTowardPickup = true
    this.enter(ride, 'en_route', now)
    return this.present(ride, events)
  }

  markArrived(rideId: string, input: { atChosenPoint: boolean }): StepResult {
    const ride = this.load(rideId)
    if (ride.phase === 'arrived') return this.present(ride, [])
    const now = this.now()
    const events: MatchingEvent[] = []
    this.expireOpenGrace(ride, events, now)
    this.store.saveRide(ride)
    this.assertPhase(ride, ['grace', 'accepted', 'en_route'], 'arrived')
    if (!input.atChosenPoint) {
      throw new MatchingError('NOT_AT_PICKUP', 'arrived counts only at the point the driver chose')
    }
    if (ride.phase === 'grace') this.leaveGrace(ride, 'accepted', events, now)
    ride.startedTowardPickup = true
    if (ride.phase !== 'en_route') this.enter(ride, 'en_route', now)
    ride.arrivedAtMs = now
    ride.leftPickup = false
    this.enter(ride, 'arrived', now)
    return this.present(ride, events)
  }

  /**
   * The rider buys more time at the pin. The price shown is the per-minute rate
   * times the minutes. The receipt later bills only the minutes actually waited.
   * The driver's no-show point moves back by those minutes. There is no approval step.
   */
  extendPickupWait(rideId: string, addMinutes: number): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['arrived'], 'extend pickup wait')
    if (!isPickupWaitExtension(addMinutes)) {
      throw new MatchingError('BAD_REQUEST', 'extra wait must be 2, 5, or 10 minutes')
    }
    const now = this.now()
    const start = this.pickupClockStart(ride)
    if (start === null || now < start) {
      throw new MatchingError('WAIT_OPEN', 'the pickup wait has not started')
    }
    const deadline = this.riderNoShowAtMs(ride)
    if (deadline === null || now >= deadline) {
      throw new MatchingError('WAIT_FINISHED', 'the pickup wait has ended')
    }
    if (
      !canBuyPickupWaitExtension({
        purchasedExtraSeconds: ride.purchasedExtraSeconds,
        maxExtraSeconds: ride.maxExtraPickupWaitSeconds,
        addMinutes,
      })
    ) {
      throw new MatchingError('EXTRA_WAIT', 'that extra wait is past the maximum this driver allows')
    }
    const addedSeconds = addMinutes * 60
    ride.purchasedExtraSeconds += addedSeconds
    const driverId = ride.assignedDriverId
    if (!driverId) throw new MatchingError('NO_DRIVER', 'no driver is assigned')
    const driver = this.store.getDriver(driverId)
    const quoteCents = pickupWaitExtensionCents(driver?.perMinuteMicrocents ?? 0, addMinutes)
    const noShowAt = this.riderNoShowAtMs(ride)
    if (noShowAt === null) throw new MatchingError('WAIT_OPEN', 'the pickup wait has not started')
    const events: MatchingEvent[] = [
      {
        type: 'pickup_wait_extended',
        rideId: ride.rideId,
        driverId,
        addedSeconds,
        purchasedExtraSeconds: ride.purchasedExtraSeconds,
        riderNoShowAtMs: noShowAt,
        quoteCents,
        atMs: now,
      },
    ]
    return this.present(ride, events)
  }

  noteLeftPickup(rideId: string): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['arrived'], 'leave pickup')
    const now = this.now()
    const deadline = this.riderNoShowAtMs(ride)
    if (deadline !== null && now >= deadline) {
      throw new MatchingError('WAIT_FINISHED', 'the free wait has ended')
    }
    ride.leftPickup = true
    return this.present(ride, [])
  }

  markRiderNoShow(rideId: string): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['arrived'], 'rider no-show')
    const now = this.now()
    const deadline = this.riderNoShowAtMs(ride)
    if (deadline === null || now < deadline) {
      throw new MatchingError('WAIT_OPEN', 'the free wait has not ended')
    }
    ride.pickupWaitSeconds = 0
    const events: MatchingEvent[] = []
    const voided = ride.leftPickup
    const settlement = this.settle(ride, voided ? 'rider_no_show_driver_left' : 'rider_no_show', false, 0)
    this.stopEngaged(ride, voided ? 'driver_left_pickup' : 'rider_no_show', now, events)
    this.fleetEnd(ride, 'rider_no_show')
    this.addIncident(ride, voided ? 'rider_no_show_void' : 'rider_no_show', ride.assignedDriverId, settlement, now, events)
    this.releaseAssignment(ride, events, now, false)
    this.clearAssignment(ride)
    ride.settlement = settlement
    this.enter(ride, 'rider_no_show', now)
    events.push({
      type: 'closed',
      rideId: ride.rideId,
      phase: 'rider_no_show',
      totalCents: settlement.totalCents,
      atMs: now,
    })
    return this.present(ride, events)
  }

  startTrip(rideId: string): StepResult {
    const ride = this.load(rideId)
    if (ride.phase === 'in_trip') return this.present(ride, [])
    this.assertPhase(ride, ['arrived'], 'start trip')
    const now = this.now()
    this.enter(ride, 'in_trip', now)
    if (ride.arrivedAtMs !== null) {
      ride.pickupWaitSeconds = billablePickupWaitSeconds({
        arrivedAtMs: ride.arrivedAtMs,
        endedAtMs: now,
        scheduledPickupAtMs: ride.request.scheduledPickupAtMs,
        graceSeconds: ride.pickupGraceSeconds,
        noShow: false,
      })
    }
    const driverId = ride.assignedDriverId
    if (driverId) {
      const driver = this.store.getDriver(driverId)
      if (driver && driver.activeRideId === ride.rideId) {
        const offer = ride.offers.find((row) => row.driverId === driverId)
        driver.activeRemainingSeconds = offer?.rideSeconds ?? driver.activeRemainingSeconds
        driver.activePhase = 'in_trip'
        this.store.saveDriver(driver)
      }
    }
    return this.present(ride, [])
  }

  complete(rideId: string): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['in_trip'], 'complete')
    const now = this.now()
    const events: MatchingEvent[] = []
    const driverId = ride.assignedDriverId
    if (driverId) {
      const driver = this.store.getDriver(driverId)
      if (driver && driver.cancelsInARow !== 0) {
        driver.cancelsInARow = 0
        this.store.saveDriver(driver)
      }
    }
    this.stopEngaged(ride, 'completed', now, events)
    this.fleetEnd(ride, 'completed')
    this.releaseAssignment(ride, events, now, false)
    this.clearAssignment(ride)
    const collectedCents = ride.locked?.totalCents ?? 0
    const operatorFeeCents = ride.locked?.quote.lines.find((line) => line.id === 'operator-trip-fee')?.cents ?? 0
    // A fleet uses the same payout timing setting as a driver.
    ride.collection = collectFare({
      collectedCents,
      operatorFeeCents,
      payee: ride.vehicleKind === 'autonomous' ? 'fleet' : 'driver',
    })
    ride.riderChargeCents = ride.paidByFleetId ? 0 : collectedCents
    this.enter(ride, 'completed', now)
    events.push({
      type: 'closed',
      rideId: ride.rideId,
      phase: 'completed',
      totalCents: ride.locked?.totalCents ?? 0,
      atMs: now,
    })
    return this.present(ride, events)
  }

  /**
   * A self-driving car broke down before dropoff.
   * The rider pays nothing for this trip. A replacement is requested from the
   * breakdown to the original destination. The soonest pickup that still matches
   * the rider's vehicle filter is booked, and that fare is recorded against the fleet.
   */
  vehicleFault(rideId: string, breakdown: LatLng): FaultResult {
    const ride = this.load(rideId)
    if (ride.vehicleKind !== 'autonomous' || !ride.fleetId) {
      throw new MatchingError('NOT_AUTONOMOUS', 'a breakdown replacement is only for a self-driving trip')
    }
    this.assertPhase(ride, ['en_route', 'arrived', 'in_trip'], 'vehicle fault')
    if (
      typeof breakdown?.lat !== 'number' ||
      typeof breakdown.lng !== 'number' ||
      !Number.isFinite(breakdown.lat) ||
      !Number.isFinite(breakdown.lng)
    ) {
      throw new MatchingError('BAD_REQUEST', 'breakdown needs a latitude and a longitude')
    }
    haversineMeters(breakdown, breakdown)
    const now = this.now()
    const events: MatchingEvent[] = []
    const fleetId = ride.fleetId
    const brokenDriverId = ride.assignedDriverId
    this.stopEngaged(ride, 'vehicle_fault', now, events)
    this.fleetEnd(ride, 'vehicle_fault')
    this.releaseAssignment(ride, events, now, true)
    if (brokenDriverId) {
      const broken = this.store.getDriver(brokenDriverId)
      if (broken) {
        broken.availability = 'offline'
        this.store.saveDriver(broken)
      }
    }
    this.clearAssignment(ride)
    const request = {
      ...ride.request,
      pickup: { lat: breakdown.lat, lng: breakdown.lng },
      stops: [] as LatLng[],
      stopWaitSeconds: 0,
    }
    const replacement = emptyRide(this.ids.next('ride'), ride.operatorId, ride.rider, request, now)
    replacement.paidByFleetId = fleetId
    replacement.replacesRideId = ride.rideId
    const selected = selectCandidates({
      drivers: this.store.listDrivers(),
      rider: ride.rider,
      request,
      requestId: replacement.rideId,
      operatorId: ride.operatorId,
      nowMs: now,
      settings: this.settings,
      routing: this.routing,
      availability: 'online',
      rejectedDriverIds: brokenDriverId ? [brokenDriverId] : [],
      heldCarKeys: this.heldCarKeys(replacement),
    })
    const ranked = offersBySoonestPickup(selected.offers, request.vehiclePreference)
    let chosen: (typeof ranked)[number] | null = null
    for (const offer of ranked) {
      const driver = this.store.getDriver(offer.driverId)
      if (!driver) continue
      if (this.book(replacement, driver, offer, events, now)) {
        chosen = offer
        break
      }
    }
    const bill = billBreakdown(chosen?.totalFareCents ?? 0)
    ride.breakdown = {
      riderChargeCents: bill.riderChargeCents,
      fleetId,
      fleetReplacementCents: bill.fleetReplacementCents,
      replacementRideId: chosen ? replacement.rideId : null,
      replacementDriverId: chosen?.driverId ?? null,
      pickupSeconds: chosen?.pickupSeconds ?? null,
    }
    ride.riderChargeCents = bill.riderChargeCents
    replacement.offers = ranked
    if (chosen) this.store.saveRide(replacement)
    this.enter(ride, 'vehicle_fault', now)
    events.push({
      type: 'closed',
      rideId: ride.rideId,
      phase: 'vehicle_fault',
      totalCents: bill.riderChargeCents,
      atMs: now,
    })
    const saved = this.present(ride, events)
    return {
      ride: saved.ride,
      replacement: chosen ? toView(replacement, this.settings.riderNoShowWaitSeconds) : null,
      events: saved.events,
    }
  }

  riderCancel(rideId: string, options?: { offAppPatternFlagged?: boolean }): StepResult {
    const ride = this.load(rideId)
    if (TERMINAL.includes(ride.phase)) {
      throw new MatchingError('ILLEGAL_PHASE', `rider cancel is not available while the ride is ${ride.phase}`)
    }
    const now = this.now()
    const events: MatchingEvent[] = []
    const phaseBefore = ride.phase
    this.expireOpenGrace(ride, events, now)
    if (TERMINAL.includes(ride.phase)) {
      return this.present(ride, events)
    }
    if (phaseBefore === 'grace' && ride.assignedDriverId === null) {
      return this.present(ride, events)
    }
    const inCar = ride.phase === 'in_trip'
    const offApp = options?.offAppPatternFlagged ?? false
    const settlement = this.settle(ride, inCar ? 'rider_in_car' : 'rider_before_pickup', offApp, 0)
    this.stopEngaged(ride, 'rider_cancelled', now, events)
    if (ride.phase === 'grace') this.fleetClose(ride, 'rider_cancelled')
    else this.fleetEnd(ride, 'rider_cancelled')
    this.addIncident(ride, 'rider_cancelled', ride.assignedDriverId, settlement, now, events)
    if (ride.assignedDriverId) this.releaseAssignment(ride, events, now, false)
    this.clearAssignment(ride)
    ride.settlement = settlement
    this.enter(ride, 'rider_cancelled', now)
    events.push({
      type: 'closed',
      rideId: ride.rideId,
      phase: 'rider_cancelled',
      totalCents: settlement.totalCents,
      atMs: now,
    })
    return this.present(ride, events)
  }

  driverCancel(rideId: string, options?: { offAppPatternFlagged?: boolean }): StepResult {
    const ride = this.load(rideId)
    const now = this.now()
    const events: MatchingEvent[] = []
    this.expireOpenGrace(ride, events, now)
    this.store.saveRide(ride)
    this.assertPhase(ride, ['accepted', 'en_route', 'arrived', 'in_trip'], 'driver cancel')
    const driverId = this.requireDriver(ride)
    const offline = this.noteCancels(driverId, now, events)
    const settlement = this.settle(ride, 'driver_outside_grace', options?.offAppPatternFlagged ?? false, 0)
    this.stopEngaged(ride, 'driver_cancelled', now, events)
    this.fleetEnd(ride, 'driver_cancelled')
    this.addIncident(ride, 'driver_cancelled', driverId, settlement, now, events)
    this.releaseAssignment(ride, events, now, offline)
    this.clearAssignment(ride)
    ride.settlement = settlement
    if (ride.vehicleKind === 'autonomous' && ride.fleetId) ride.fleetCancelStars = 1
    this.enter(ride, 'driver_cancelled', now)
    events.push({
      type: 'closed',
      rideId: ride.rideId,
      phase: 'driver_cancelled',
      totalCents: settlement.totalCents,
      atMs: now,
    })
    return this.present(ride, events)
  }

  proposeMutual(rideId: string, by: 'rider' | 'driver'): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['grace', 'accepted', 'en_route', 'arrived', 'in_trip'], 'propose cancel')
    if (ride.mutualProposal && ride.mutualProposal !== by) {
      throw new MatchingError('USE_ACCEPT', 'the other person already proposed canceling together')
    }
    ride.mutualProposal = by
    return this.present(ride, [])
  }

  acceptMutual(rideId: string, by: 'rider' | 'driver', drivenSoFarCents = 0): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['grace', 'accepted', 'en_route', 'arrived', 'in_trip'], 'accept cancel')
    if (!ride.mutualProposal) throw new MatchingError('NO_PROPOSAL', 'nobody has proposed canceling together')
    if (ride.mutualProposal === by) {
      throw new MatchingError('SAME_PARTY', 'the person who proposed cannot accept their own proposal')
    }
    if (!Number.isSafeInteger(drivenSoFarCents) || drivenSoFarCents < 0) {
      throw new MatchingError('BAD_REQUEST', 'driven cents must be a non-negative integer')
    }
    const now = this.now()
    const events: MatchingEvent[] = []
    const during = ride.phase === 'in_trip'
    const settlement = this.settle(
      ride,
      during ? 'mutual_during_ride' : 'mutual_before_pickup',
      false,
      during ? drivenSoFarCents : 0,
    )
    this.stopEngaged(ride, 'mutual_cancelled', now, events)
    if (ride.phase === 'grace') this.fleetClose(ride, 'declined')
    else this.fleetEnd(ride, 'mutual_cancelled')
    this.addIncident(ride, 'mutual_cancelled', ride.assignedDriverId, settlement, now, events)
    if (ride.assignedDriverId) this.releaseAssignment(ride, events, now, false)
    this.clearAssignment(ride)
    ride.settlement = settlement
    ride.mutualProposal = null
    this.enter(ride, 'mutual_cancelled', now)
    events.push({
      type: 'closed',
      rideId: ride.rideId,
      phase: 'mutual_cancelled',
      totalCents: settlement.totalCents,
      atMs: now,
    })
    return this.present(ride, events)
  }

  repriceStops(rideId: string, change: StopChange): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['in_trip'], 'reprice stops')
    const driverId = this.requireDriver(ride)
    const driver = this.store.getDriver(driverId)
    if (!driver) throw new MatchingError('NO_DRIVER', 'the driver is not stored')
    if (!Number.isSafeInteger(change.stopWaitSeconds) || change.stopWaitSeconds < 0) {
      throw new MatchingError('BAD_REQUEST', 'stop wait seconds must be a non-negative integer')
    }
    const request = {
      ...ride.request,
      stops: [...change.stops],
      stopWaitSeconds: change.stopWaitSeconds,
      dropoff: change.dropoff ?? ride.request.dropoff,
    }
    const selected = selectCandidates({
      drivers: [driver],
      rider: ride.rider,
      request,
      requestId: ride.rideId,
      operatorId: ride.operatorId,
      nowMs: this.now(),
      settings: this.settings,
      routing: this.routing,
      availability: 'online',
      requoteDriverId: driverId,
    })
    const offer = selected.offers[0]
    if (!offer) throw new MatchingError('UNPRICEABLE', 'the stop change could not be priced')
    ride.pendingStop = {
      totalCents: offer.totalFareCents,
      quote: offer.quote,
      petFeeCents: offer.petFeeCents,
      stops: [...change.stops],
      stopWaitSeconds: change.stopWaitSeconds,
      dropoff: request.dropoff,
    }
    return this.present(ride, [])
  }

  confirmStops(rideId: string, confirmed: boolean): StepResult {
    const ride = this.load(rideId)
    this.assertPhase(ride, ['in_trip'], 'confirm stops')
    const pending = ride.pendingStop
    if (!pending || !ride.locked) throw new MatchingError('NOTHING_TO_CONFIRM', 'no stop price is waiting')
    const result = confirmStopChange({
      lockedTotalCents: ride.locked.totalCents,
      confirmed,
      repricedTotalCents: pending.totalCents,
    })
    if (result.replaced) {
      ride.request = {
        ...ride.request,
        stops: pending.stops,
        stopWaitSeconds: pending.stopWaitSeconds,
        dropoff: pending.dropoff,
      }
      ride.locked = {
        ...ride.locked,
        quote: pending.quote,
        totalCents: result.totalCents,
        petFeeCents: pending.petFeeCents,
        pickupDriveCents: pending.quote.lines.find((line) => line.id === 'driver-pickup')?.cents ?? ride.locked.pickupDriveCents,
      }
    }
    ride.pendingStop = null
    return this.present(ride, [])
  }

  private missingDriverlessConsent(ride: RideRecord, driver: DriverRecord): boolean {
    return driver.vehicleKind === 'autonomous' && !this.driverlessConsentAtMs.has(ride.rider.riderId)
  }

  private requireDriverlessConsent(ride: RideRecord, driver: DriverRecord | null): void {
    if (driver && this.missingDriverlessConsent(ride, driver)) {
      throw new MatchingError('CONSENT_REQUIRED', 'Agree to a driverless ride before booking.')
    }
  }

  private book(
    ride: RideRecord,
    driver: DriverRecord,
    offer: FareOffer,
    events: MatchingEvent[],
    now: number,
  ): boolean {
    if (this.missingDriverlessConsent(ride, driver)) return false
    const identityKind = offer.vehicleKind
    const slot: 'primary' | 'chain' =
      driver.activeRideId && driver.activePhase === 'in_trip' && !driver.chainedRideId ? 'chain' : 'primary'
    const carKey = assignmentKey(driver)
    if (carKey && this.cars && !this.cars.tryHold(carKey, { operatorId: ride.operatorId, rideId: ride.rideId })) {
      return false
    }
    if (!this.store.tryAssign(driver.driverId, ride.rideId, slot)) {
      if (carKey && this.cars) this.cars.release(carKey, ride.rideId, ride.operatorId)
      return false
    }
    ride.assignedDriverId = driver.driverId
    ride.assignSlot = slot
    ride.vehicleKind = identityKind
    ride.fleetId = offer.fleetId
    ride.vehicleId = offer.vehicleId
    ride.usesFleet = identityKind === 'autonomous' || offer.fleetId !== null
    ride.fleetTrack = 'none'
    ride.locked = lockFare(offer)
    ride.bookedAtMs = now
    ride.pickupGraceSeconds = driver.pickupGraceSeconds
    ride.maxExtraPickupWaitSeconds = driver.maxExtraPickupWaitSeconds
    ride.purchasedExtraSeconds = 0
    ride.pickupWaitSeconds = 0
    ride.graceEndsAtMs = now + this.settings.declineGraceSeconds * 1000
    ride.acceptedAtMs = null
    ride.noShowClockStartedAtMs = null
    ride.startedTowardPickup = false
    ride.leftPickup = false
    ride.arrivalSlipSeconds = null
    ride.pendingConfirmDriverId = null
    ride.rebookOffered = false
    ride.engagedOpen = false
    if (slot === 'primary') {
      const fresh = this.store.getDriver(driver.driverId)
      if (fresh) {
        fresh.activePhase = 'grace'
        fresh.activeDropoff = { lat: ride.request.dropoff.lat, lng: ride.request.dropoff.lng }
        fresh.activeRemainingSeconds = offer.dropoffSeconds
        this.store.saveDriver(fresh)
      }
    }
    this.enter(ride, 'grace', now)
    this.clearDriverRepositioning(driver.driverId)
    this.startEngaged(ride, now, events)
    this.emitBusy(driver.driverId, ride, true, false, now, events)
    this.fleetOffer(ride, offer.totalFareCents)
    events.push({
      type: 'booked',
      rideId: ride.rideId,
      driverId: driver.driverId,
      vehicleKind: identityKind,
      fleetId: offer.fleetId,
      totalCents: offer.totalFareCents,
      graceEndsAtMs: ride.graceEndsAtMs ?? now,
      atMs: now,
    })
    return true
  }

  private expireOpenGrace(ride: RideRecord, events: MatchingEvent[], now: number): void {
    if (ride.phase !== 'grace' || ride.graceEndsAtMs === null || now < ride.graceEndsAtMs) return
    if (ride.vehicleKind === 'autonomous') {
      this.applyDecline(ride, events, now)
      return
    }
    this.leaveGrace(ride, 'timeout_kept', events, now)
  }

  private applyDecline(ride: RideRecord, events: MatchingEvent[], now: number): void {
    this.assertPhase(ride, ['grace'], 'decline')
    const driverId = this.requireDriver(ride)
    this.stopEngaged(ride, 'driver_declined', now, events)
    this.fleetClose(ride, 'declined')
    const settlement = this.settle(ride, 'driver_inside_grace', false, 0)
    this.addIncident(ride, 'driver_declined', driverId, settlement, now, events)
    this.releaseAssignment(ride, events, now, false)
    this.clearAssignment(ride)
    this.clearBooking(ride)
    ride.rejectedDriverIds = [...ride.rejectedDriverIds, driverId]
    ride.fallbacksUsed += 1
    const shown = new Map(ride.offers.map((offer) => [offer.driverId, offer.totalFareCents]))
    this.enter(ride, 'offers_shown', now)
    this.rebuild(ride, events)
    const cap = this.settings.maxFallbacks
    const canAuto = ride.request.fallback === 'auto_next' && (cap === null || ride.fallbacksUsed <= cap)
    let toDriverId: string | null = null
    const next = ride.offers[0]
    if (canAuto && next) {
      const previous = shown.get(next.driverId)
      const driver = this.store.getDriver(next.driverId)
      const fresh = this.offerFor(ride, next.driverId, false)
      if (!driver || !fresh) {
        events.push({ type: 'driver_unavailable', rideId: ride.rideId, driverId: next.driverId, atMs: now })
        this.rebuild(ride, events)
      } else if (previous === undefined || fresh.totalFareCents !== previous) {
        ride.pendingConfirmDriverId = next.driverId
        if (previous !== undefined) {
          events.push({
            type: 'price_changed',
            rideId: ride.rideId,
            driverId: next.driverId,
            previousCents: previous,
            nextCents: fresh.totalFareCents,
            atMs: now,
          })
        }
      } else if (this.book(ride, driver, fresh, events, now)) {
        toDriverId = next.driverId
      } else {
        events.push({ type: 'driver_unavailable', rideId: ride.rideId, driverId: next.driverId, atMs: now })
        this.rebuild(ride, events)
      }
    }
    if (ride.phase !== 'grace') {
      if (ride.offers.length === 0) {
        this.enter(ride, 'unmatched', now)
        events.push({ type: 'closed', rideId: ride.rideId, phase: 'unmatched', totalCents: 0, atMs: now })
      } else {
        this.enter(ride, 'offers_shown', now)
      }
    }
    events.push({
      type: 'fallback',
      rideId: ride.rideId,
      fromDriverId: driverId,
      toDriverId,
      atMs: now,
    })
  }

  private applyDriverNoShow(ride: RideRecord, events: MatchingEvent[], now: number): void {
    if (ride.phase !== 'accepted' && ride.phase !== 'en_route') return
    const driverId = ride.assignedDriverId
    if (!driverId) return
    const settlement = this.settle(ride, 'driver_no_show', false, 0)
    this.stopEngaged(ride, 'driver_no_show', now, events)
    this.fleetEnd(ride, 'driver_no_show')
    const driver = this.store.getDriver(driverId)
    const chainWhilePassenger =
      ride.assignSlot === 'chain' &&
      driver !== null &&
      driver.activeRideId !== null &&
      driver.activeRideId !== ride.rideId
    if (driver && !chainWhilePassenger) {
      driver.availability = 'offline'
      this.store.saveDriver(driver)
      events.push({ type: 'forced_offline', driverId, reason: 'driver_no_show', atMs: now })
    }
    this.addIncident(ride, 'driver_no_show', driverId, settlement, now, events)
    ride.rejectedDriverIds = [...ride.rejectedDriverIds, driverId]
    this.releaseAssignment(ride, events, now, !chainWhilePassenger)
    this.clearAssignment(ride)
    ride.locked = null
    ride.bookedAtMs = null
    ride.graceEndsAtMs = null
    ride.startedTowardPickup = false
    ride.engagedOpen = false
    this.rebuild(ride, events)
    if (ride.offers.length > 0) {
      this.enter(ride, 'offers_shown', now)
      ride.rebookOffered = true
      ride.settlement = null
    } else {
      ride.settlement = settlement
      this.enter(ride, 'driver_no_show', now)
      events.push({
        type: 'closed',
        rideId: ride.rideId,
        phase: 'driver_no_show',
        totalCents: settlement.totalCents,
        atMs: now,
      })
    }
  }

  private missedStart(ride: RideRecord, now: number): boolean {
    if (ride.phase !== 'accepted' && ride.phase !== 'en_route') return false
    if (ride.startedTowardPickup) return false
    if (ride.noShowClockStartedAtMs === null) return false
    return now >= ride.noShowClockStartedAtMs + this.settings.driverNoShowStartSeconds * 1000
  }

  private missedSlip(ride: RideRecord): boolean {
    if (ride.phase !== 'accepted' && ride.phase !== 'en_route') return false
    if (this.settings.driverNoShowSlipSeconds === null) return false
    if (ride.arrivalSlipSeconds === null) return false
    return ride.arrivalSlipSeconds >= this.settings.driverNoShowSlipSeconds
  }

  private leaveGrace(
    ride: RideRecord,
    outcome: 'accepted' | 'timeout_kept',
    events: MatchingEvent[],
    now: number,
  ): void {
    if (ride.phase !== 'grace') return
    ride.acceptedAtMs = now
    if (ride.assignSlot === 'primary' && ride.noShowClockStartedAtMs === null) {
      const endedEarlier = ride.graceEndsAtMs !== null && ride.graceEndsAtMs < now
      ride.noShowClockStartedAtMs = endedEarlier ? ride.graceEndsAtMs : now
    }
    this.enter(ride, 'accepted', now)
    this.fleetClose(ride, outcome)
  }

  private noteCancels(driverId: string, now: number, events: MatchingEvent[]): boolean {
    const driver = this.store.getDriver(driverId)
    if (!driver) return false
    driver.cancelsInARow += 1
    const force = driver.cancelsInARow >= this.settings.cancelsBeforeOffline
    if (force) driver.availability = 'offline'
    this.store.saveDriver(driver)
    if (force) events.push({ type: 'forced_offline', driverId, reason: 'cancels', atMs: now })
    else if (this.settings.cancelsBeforeOffline - driver.cancelsInARow === 1) {
      events.push({ type: 'offline_warning', driverId, remainingCancels: 1, atMs: now })
    }
    return force
  }

  private heldCarKeys(ride: { rideId: string; operatorId: string }): ReadonlySet<string> {
    if (!this.cars) return new Set()
    const keys = new Set<string>()
    for (const row of this.cars.held()) {
      if (row.rideId === ride.rideId && row.operatorId === ride.operatorId) continue
      keys.add(row.carKey)
    }
    return keys
  }

  private releaseAssignment(ride: RideRecord, events: MatchingEvent[], atMs: number, offline: boolean): void {
    const driverId = ride.assignedDriverId
    const slot = ride.assignSlot
    if (this.cars) {
      const key =
        ride.vehicleKind === 'autonomous' && ride.fleetId && ride.vehicleId
          ? `${ride.fleetId}:${ride.vehicleId}`
          : ride.assignedDriverId
            ? `driver:${ride.assignedDriverId}`
            : null
      if (key) this.cars.release(key, ride.rideId, ride.operatorId)
    }
    if (!driverId || !slot || !ride.vehicleKind) return
    const before = this.store.getDriver(driverId)
    const chainedId = before?.chainedRideId ?? null
    this.store.release(driverId, ride.rideId)
    if (offline && chainedId && chainedId !== ride.rideId) {
      this.store.release(driverId, chainedId)
      this.closeDangling(chainedId, driverId, atMs, events)
    } else if (!offline && slot === 'primary' && chainedId) {
      const chainedRide = this.store.getRide(chainedId)
      const after = this.store.getDriver(driverId)
      if (after && chainedRide) {
        after.activeRideId = chainedId
        after.chainedRideId = null
        after.activePhase = chainedRide.phase
        after.activeDropoff = { lat: chainedRide.request.dropoff.lat, lng: chainedRide.request.dropoff.lng }
        const offer = chainedRide.offers.find((row) => row.driverId === driverId)
        after.activeRemainingSeconds = offer?.dropoffSeconds ?? 0
        this.store.saveDriver(after)
        chainedRide.assignSlot = 'primary'
        if (chainedRide.phase !== 'grace' && chainedRide.noShowClockStartedAtMs === null) {
          chainedRide.noShowClockStartedAtMs = atMs
        }
        this.store.saveRide(chainedRide)
      }
    }
    const current = this.store.getDriver(driverId)
    const stillBusy = current !== null && (current.activeRideId !== null || current.chainedRideId !== null)
    if (!stillBusy) this.emitBusy(driverId, ride, false, offline, atMs, events)
    else if (offline) this.emitBusy(driverId, ride, true, true, atMs, events)
  }

  private closeDangling(rideId: string, driverId: string, atMs: number, events: MatchingEvent[]): void {
    const other = this.store.getRide(rideId)
    if (!other || TERMINAL.includes(other.phase)) return
    const settlement = this.settle(other, 'driver_no_show', false, 0)
    this.stopEngaged(other, 'driver_no_show', atMs, events)
    if (other.fleetTrack === 'offered') this.fleetClose(other, 'declined')
    else this.fleetEnd(other, 'driver_no_show')
    this.addIncident(other, 'driver_no_show', driverId, settlement, atMs, events)
    if (this.cars) {
      const key =
        other.vehicleKind === 'autonomous' && other.fleetId && other.vehicleId
          ? `${other.fleetId}:${other.vehicleId}`
          : driverId
            ? `driver:${driverId}`
            : null
      if (key) this.cars.release(key, other.rideId, other.operatorId)
    }
    other.assignedDriverId = null
    other.assignSlot = null
    other.settlement = settlement
    this.enter(other, 'driver_no_show', atMs)
    events.push({ type: 'closed', rideId: other.rideId, phase: 'driver_no_show', totalCents: 0, atMs })
    this.store.saveRide(other)
  }

  private rebuild(ride: RideRecord, events: MatchingEvent[]): void {
    const now = this.now()
    const online = selectCandidates({
      drivers: this.store.listDrivers(),
      rider: ride.rider,
      request: ride.request,
      requestId: ride.rideId,
      operatorId: ride.operatorId,
      nowMs: now,
      settings: this.settings,
      routing: this.routing,
      availability: 'online',
      rejectedDriverIds: ride.rejectedDriverIds,
      heldCarKeys: this.heldCarKeys(ride),
    })
    const standby = selectCandidates({
      drivers: this.store.listDrivers(),
      rider: ride.rider,
      request: ride.request,
      requestId: ride.rideId,
      operatorId: ride.operatorId,
      nowMs: now,
      settings: this.settings,
      routing: this.routing,
      availability: 'standby',
      rejectedDriverIds: ride.rejectedDriverIds,
      heldCarKeys: this.heldCarKeys(ride),
    })
    ride.offers = online.offers
    ride.preselectedDriverId = online.offers.find((offer) => offer.preselected)?.driverId ?? null
    ride.standbyNoticeDriverIds = standby.offers
      .slice(0, this.settings.standbyNoticeLimit)
      .map((offer) => offer.driverId)
    ride.standbyNoticeCount = ride.standbyNoticeDriverIds.length
    events.push({
      type: 'offers_shown',
      rideId: ride.rideId,
      count: online.offers.length,
      preselectedDriverId: ride.preselectedDriverId,
      atMs: now,
    })
  }

  private offerFor(ride: RideRecord, driverId: string, requote: boolean): FareOffer | null {
    const driver = this.store.getDriver(driverId)
    if (!driver) return null
    const selected = selectCandidates({
      drivers: [driver],
      rider: ride.rider,
      request: ride.request,
      requestId: ride.rideId,
      operatorId: ride.operatorId,
      nowMs: this.now(),
      settings: this.settings,
      routing: this.routing,
      availability: 'online',
      rejectedDriverIds: ride.rejectedDriverIds,
      requoteDriverId: requote ? driverId : null,
      heldCarKeys: this.heldCarKeys(ride),
    })
    return selected.offers[0] ?? null
  }

  private holdForPrice(
    ride: RideRecord,
    driverId: string,
    previousCents: number,
    nextCents: number,
    events: MatchingEvent[],
    now: number,
  ): StepResult {
    this.rebuild(ride, events)
    const still = ride.offers.some((offer) => offer.driverId === driverId)
    ride.pendingConfirmDriverId = still ? driverId : null
    events.push({
      type: 'price_changed',
      rideId: ride.rideId,
      driverId,
      previousCents,
      nextCents,
      atMs: now,
    })
    return this.present(ride, events)
  }

  private unavailable(ride: RideRecord, driverId: string, events: MatchingEvent[], now: number): StepResult {
    events.push({ type: 'driver_unavailable', rideId: ride.rideId, driverId, atMs: now })
    this.rebuild(ride, events)
    ride.pendingConfirmDriverId = null
    if (ride.offers.length === 0) {
      this.enter(ride, 'unmatched', now)
      events.push({ type: 'closed', rideId: ride.rideId, phase: 'unmatched', totalCents: 0, atMs: now })
    }
    return this.present(ride, events)
  }

  private startEngaged(ride: RideRecord, atMs: number, events: MatchingEvent[]): void {
    if (ride.vehicleKind !== 'human' || ride.engagedOpen || !ride.assignedDriverId) return
    ride.engagedOpen = true
    events.push({
      type: 'engaged_start',
      driverId: ride.assignedDriverId,
      rideId: ride.rideId,
      operatorId: ride.operatorId,
      atMs,
    })
  }

  private stopEngaged(ride: RideRecord, reason: EngagedStopReason, atMs: number, events: MatchingEvent[]): void {
    if (ride.vehicleKind !== 'human' || !ride.engagedOpen || !ride.assignedDriverId) return
    ride.engagedOpen = false
    events.push({
      type: 'engaged_stop',
      driverId: ride.assignedDriverId,
      rideId: ride.rideId,
      operatorId: ride.operatorId,
      reason,
      atMs,
    })
  }

  private emitBusy(
    driverId: string,
    ride: RideRecord,
    busy: boolean,
    offline: boolean,
    atMs: number,
    events: MatchingEvent[],
  ): void {
    if (!ride.vehicleKind) return
    const signal: BusySignal = {
      driverId,
      operatorId: ride.operatorId,
      rideId: ride.rideId,
      fleetId: ride.fleetId,
      vehicleKind: ride.vehicleKind,
      busy,
      offline,
      atMs,
    }
    this.busy.signal(signal)
    events.push({ type: 'busy', signal })
  }

  private fleetOffer(ride: RideRecord, totalFareCents: number): void {
    if (!ride.usesFleet || !this.fleet || !ride.assignedDriverId || !ride.vehicleId || !ride.vehicleKind) return
    if (!ride.graceEndsAtMs) return
    this.fleet.offer({
      rideId: ride.rideId,
      fleetId: ride.fleetId,
      driverId: ride.assignedDriverId,
      vehicleId: ride.vehicleId,
      vehicleKind: ride.vehicleKind,
      acceptByMs: ride.graceEndsAtMs,
      totalFareCents,
    })
    ride.fleetTrack = 'offered'
  }

  private fleetClose(ride: RideRecord, outcome: FleetCloseOutcome): void {
    if (!this.fleet || ride.fleetTrack !== 'offered' || !ride.assignedDriverId || !ride.vehicleId) return
    this.fleet.close({
      rideId: ride.rideId,
      fleetId: ride.fleetId,
      driverId: ride.assignedDriverId,
      vehicleId: ride.vehicleId,
      outcome,
    })
    ride.fleetTrack = outcome === 'accepted' || outcome === 'timeout_kept' ? 'kept' : 'closed'
  }

  private fleetEnd(ride: RideRecord, outcome: FleetEndOutcome): void {
    if (!this.fleet || ride.fleetTrack !== 'kept' || !ride.assignedDriverId || !ride.vehicleId) return
    this.fleet.end({
      rideId: ride.rideId,
      fleetId: ride.fleetId,
      driverId: ride.assignedDriverId,
      vehicleId: ride.vehicleId,
      outcome,
    })
    ride.fleetTrack = 'closed'
  }

  private settle(
    ride: RideRecord,
    kind: CancellationKind,
    offApp: boolean,
    drivenSoFarCents: number,
  ): CancellationResult {
    return settleCancellation({
      kind,
      withinGraceWindow:
        kind === 'driver_inside_grace' ||
        (ride.phase === 'grace' && (ride.graceEndsAtMs === null || this.now() < ride.graceEndsAtMs)),
      offAppPatternFlagged: offApp,
      offAppCancelFeeCents: this.settings.offAppCancelFeeCents,
      lockedFareCents: ride.locked?.totalCents ?? 0,
      pickupDriveCents: ride.locked?.pickupDriveCents ?? 0,
      drivenSoFarCents,
    })
  }

  private addIncident(
    ride: RideRecord,
    kind: RideIncident['kind'],
    driverId: string | null,
    settlement: CancellationResult,
    atMs: number,
    events: MatchingEvent[],
  ): void {
    ride.incidents = [
      ...ride.incidents,
      {
        kind,
        driverId,
        atMs,
        totalCents: settlement.totalCents,
        driverPaid: settlement.driverPaid,
      },
    ]
    events.push({ type: 'incident', rideId: ride.rideId, kind, driverId, totalCents: settlement.totalCents, atMs })
  }

  private clearBooking(ride: RideRecord): void {
    ride.locked = null
    ride.bookedAtMs = null
    ride.graceEndsAtMs = null
    ride.acceptedAtMs = null
    ride.noShowClockStartedAtMs = null
    ride.startedTowardPickup = false
    ride.engagedOpen = false
    ride.purchasedExtraSeconds = 0
    ride.pickupWaitSeconds = 0
    ride.pendingConfirmDriverId = null
    ride.mutualProposal = null
    ride.pendingStop = null
    ride.arrivedAtMs = null
    ride.leftPickup = false
    ride.arrivalSlipSeconds = null
  }

  private clearAssignment(ride: RideRecord): void {
    ride.assignedDriverId = null
    ride.assignSlot = null
  }

  private enter(ride: RideRecord, phase: RidePhase, atMs: number): void {
    if (ride.phase === phase) return
    ride.phase = phase
    ride.phaseLog = [...ride.phaseLog, { phase, atMs }]
    this.syncPhase(ride)
  }

  private syncPhase(ride: RideRecord): void {
    if (!ride.assignedDriverId) return
    const driver = this.store.getDriver(ride.assignedDriverId)
    if (!driver || driver.activeRideId !== ride.rideId) return
    driver.activePhase = ride.phase
    this.store.saveDriver(driver)
  }

  private requireDriver(ride: RideRecord): string {
    if (!ride.assignedDriverId) throw new MatchingError('NO_DRIVER', 'no driver is booked')
    return ride.assignedDriverId
  }

  private assertPhase(ride: RideRecord, allowed: readonly RidePhase[], action: string): void {
    if (!allowed.includes(ride.phase)) {
      throw new MatchingError('ILLEGAL_PHASE', `${action} is not available while the ride is ${ride.phase}`)
    }
  }

  private load(rideId: string): RideRecord {
    const ride = this.store.getRide(rideId)
    if (!ride) throw new MatchingError('UNKNOWN_RIDE', 'unknown ride')
    return ride
  }

  private pickupClockStart(ride: RideRecord): number | null {
    if (ride.arrivedAtMs === null) return null
    return pickupWaitClockStartMs({
      arrivedAtMs: ride.arrivedAtMs,
      scheduledPickupAtMs: ride.request.scheduledPickupAtMs,
    })
  }

  private riderNoShowAtMs(ride: RideRecord): number | null {
    const start = this.pickupClockStart(ride)
    if (start === null) return null
    return start + (this.settings.riderNoShowWaitSeconds + ride.purchasedExtraSeconds) * 1000
  }

  private present(ride: RideRecord, events: MatchingEvent[]): StepResult {
    this.store.saveRide(ride)
    return {
      ride: toView(ride, this.settings.riderNoShowWaitSeconds),
      events: events.map((event) => ({ ...event })),
    }
  }

  private now(): number {
    return this.clock.nowMs()
  }
}

function lockFare(offer: FareOffer): LockedFare {
  return {
    quote: offer.quote,
    petFeeCents: offer.petFeeCents,
    totalCents: offer.totalFareCents,
    pickupDriveCents: offer.quote.lines.find((line) => line.id === 'driver-pickup')?.cents ?? 0,
    cleaningCapCents: offer.cleaningCapCents,
  }
}

function emptyRide(
  rideId: string,
  operatorId: string,
  rider: RiderProfile,
  request: RideRecord['request'],
  now: number,
): RideRecord {
  return {
    rideId,
    operatorId,
    rider,
    request,
    phase: 'requested',
    phaseLog: [{ phase: 'requested', atMs: now }],
    offers: [],
    preselectedDriverId: null,
    assignedDriverId: null,
    assignSlot: null,
    vehicleKind: null,
    fleetId: null,
    vehicleId: null,
    usesFleet: false,
    fleetTrack: 'none',
    bookedAtMs: null,
    graceEndsAtMs: null,
    acceptedAtMs: null,
    arrivedAtMs: null,
    noShowClockStartedAtMs: null,
    pickupGraceSeconds: 0,
    maxExtraPickupWaitSeconds: 0,
    purchasedExtraSeconds: 0,
    pickupWaitSeconds: 0,
    locked: null,
    settlement: null,
    collection: null,
    breakdown: null,
    paidByFleetId: null,
    replacesRideId: null,
    riderChargeCents: null,
    fleetCancelStars: null,
    standbyNoticeCount: 0,
    standbyNoticeDriverIds: [],
    fallbacksUsed: 0,
    rejectedDriverIds: [],
    pendingConfirmDriverId: null,
    pendingStop: null,
    startedTowardPickup: false,
    leftPickup: false,
    arrivalSlipSeconds: null,
    mutualProposal: null,
    incidents: [],
    engagedOpen: false,
    rebookOffered: false,
  }
}

function toView(ride: RideRecord, riderNoShowWaitSeconds: number): RideView {
  const clockStart =
    ride.arrivedAtMs === null
      ? null
      : pickupWaitClockStartMs({
          arrivedAtMs: ride.arrivedAtMs,
          scheduledPickupAtMs: ride.request.scheduledPickupAtMs,
        })
  const noShowAt =
    clockStart === null ? null : clockStart + (riderNoShowWaitSeconds + ride.purchasedExtraSeconds) * 1000
  return {
    rideId: ride.rideId,
    operatorId: ride.operatorId,
    phase: ride.phase,
    phaseLog: ride.phaseLog.map((mark) => ({ ...mark })),
    offers: ride.offers.map((offer) => ({ ...offer })),
    preselectedDriverId: ride.preselectedDriverId,
    assignedDriverId: ride.assignedDriverId,
    vehicleKind: ride.vehicleKind,
    fleetId: ride.fleetId,
    vehicleId: ride.vehicleId,
    bookedAtMs: ride.bookedAtMs,
    graceEndsAtMs: ride.graceEndsAtMs,
    acceptedAtMs: ride.acceptedAtMs,
    arrivedAtMs: ride.arrivedAtMs,
    lockedTotalCents: ride.locked?.totalCents ?? null,
    petFeeCents: ride.locked?.petFeeCents ?? 0,
    cleaningCapCents: ride.locked?.cleaningCapCents ?? null,
    settlement: ride.settlement,
    collection: ride.collection,
    breakdown: ride.breakdown,
    paidByFleetId: ride.paidByFleetId,
    replacesRideId: ride.replacesRideId,
    riderChargeCents: ride.riderChargeCents,
    fleetCancelStars: ride.fleetCancelStars,
    standbyNoticeCount: ride.standbyNoticeCount,
    fallbacksUsed: ride.fallbacksUsed,
    incidents: ride.incidents.map((incident) => ({ ...incident })),
    pendingConfirmDriverId: ride.pendingConfirmDriverId,
    pendingStopTotalCents: ride.pendingStop?.totalCents ?? null,
    rebookOffered: ride.rebookOffered,
    mutualProposal: ride.mutualProposal,
    pickupGraceSeconds: ride.pickupGraceSeconds,
    maxExtraPickupWaitSeconds: ride.maxExtraPickupWaitSeconds,
    purchasedExtraSeconds: ride.purchasedExtraSeconds,
    pickupWaitSeconds: ride.pickupWaitSeconds,
    pickupWaitClockStartMs: clockStart,
    riderNoShowAtMs: noShowAt,
  }
}
