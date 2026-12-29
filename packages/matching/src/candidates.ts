import { EngineError, haversineMeters, matchDrivers, ratingState } from '@open-rideshare/engine'
import type { PersonRating } from '@open-rideshare/engine'
import { assignmentKey } from './cars.js'
import { compareFair, offerScore } from './fairness.js'
import { quoteDriver } from './quote.js'
import type { Routing } from './ports.js'
import type { MatchingSettings } from './settings.js'
import type {
  DriverRecord,
  Exclusion,
  ExclusionReason,
  FareOffer,
  LatLng,
  NormalizedRequest,
  RiderProfile,
  VehicleKind,
} from './types.js'

export interface Identity {
  kind: VehicleKind
  fleetId: string | null
}

/** Null when the driver record and the vehicle record disagree. */
export function effectiveIdentity(driver: DriverRecord): Identity | null {
  if (driver.vehicleKind !== driver.vehicle.vehicleKind) return null
  if (driver.fleetId && driver.vehicle.fleetId && driver.fleetId !== driver.vehicle.fleetId) return null
  return {
    kind: driver.vehicle.vehicleKind,
    fleetId: driver.vehicle.fleetId ?? driver.fleetId,
  }
}

function acceptsRating(
  person: PersonRating,
  minimumMilliStars: number | null,
  includeNew: boolean,
  minimumReviews: number,
): boolean {
  const state = ratingState(person, minimumReviews)
  if (state.status === 'new') return includeNew
  if (minimumMilliStars === null) return true
  return (state.averageMilliStars ?? 0) >= minimumMilliStars
}

function needsStops(request: NormalizedRequest): boolean {
  if (request.shape === 'round_wait') return true
  if (request.stops.length > 0) return true
  if (request.shape === 'direct' && request.stopWaitSeconds > 0) return true
  return false
}

function finalPoint(request: NormalizedRequest): LatLng {
  if (request.shape === 'round_wait' && request.returnTo) return request.returnTo
  return request.dropoff
}

export interface Selection {
  offers: FareOffer[]
  excluded: Exclusion[]
}

/**
 * Build the fare list for one request.
 * Online drivers are the booking list. Standby drivers are ranked for notices
 * and are not booked. How many standby drivers to notify is not decided here.
 */
export function selectCandidates(input: {
  drivers: readonly DriverRecord[]
  rider: RiderProfile
  request: NormalizedRequest
  requestId: string
  operatorId: string
  nowMs: number
  settings: MatchingSettings
  routing: Routing
  availability: 'online' | 'standby'
  rejectedDriverIds?: readonly string[]
  /** Reprice the driver already booked on this ride. */
  requoteDriverId?: string | null
  /** Autonomous cars already held on any operator. */
  heldCarKeys?: ReadonlySet<string>
}): Selection {
  const rejected = new Set(input.rejectedDriverIds ?? [])
  const excluded: Exclusion[] = []
  const priced: { driver: DriverRecord; offer: FareOffer }[] = []
  const reviews = input.settings.minimumReviews

  const drop = (driverId: string, reason: ExclusionReason) => {
    excluded.push({ driverId, reason })
  }

  for (const driver of input.drivers) {
    const requote = input.requoteDriverId !== undefined && input.requoteDriverId === driver.driverId
    if (driver.operatorId !== input.operatorId) {
      drop(driver.driverId, 'other_operator')
      continue
    }
    if (rejected.has(driver.driverId) && !requote) {
      drop(driver.driverId, 'rejected')
      continue
    }
    if (!requote) {
      if (input.availability === 'online' && driver.availability === 'standby') {
        drop(driver.driverId, 'standby')
        continue
      }
      if (input.availability === 'online' && driver.availability !== 'online') {
        drop(driver.driverId, 'offline')
        continue
      }
      if (input.availability === 'standby' && driver.availability !== 'standby') {
        drop(driver.driverId, 'not_standby')
        continue
      }
    }
    const identity = effectiveIdentity(driver)
    if (!identity) {
      drop(driver.driverId, 'inconsistent_vehicle')
      continue
    }
    if (!driver.vehicle.make || !driver.vehicle.model || !driver.vehicle.vehicleId) {
      drop(driver.driverId, 'incomplete_vehicle')
      continue
    }
    if (input.request.vehiclePreference === 'human' && identity.kind === 'autonomous') {
      drop(driver.driverId, 'autonomous')
      continue
    }
    if (input.request.vehiclePreference === 'autonomous' && identity.kind === 'human') {
      drop(driver.driverId, 'human')
      continue
    }
    if (!requote && input.heldCarKeys) {
      const carKey = assignmentKey(driver)
      if (carKey && input.heldCarKeys.has(carKey)) {
        drop(driver.driverId, 'booked_elsewhere')
        continue
      }
    }
    if (input.request.wheelchairAccessibleOnly && !driver.vehicle.wheelchairAccessibleVerified) {
      drop(driver.driverId, 'wheelchair')
      continue
    }
    if (input.request.foldingWheelchair && !driver.vehicle.carriesFoldingWheelchair) {
      drop(driver.driverId, 'folding_wheelchair')
      continue
    }
    if (input.request.pet && !driver.acceptsPets) {
      drop(driver.driverId, 'pets')
      continue
    }
    if (!requote && needsStops(input.request) && !driver.acceptsStops) {
      drop(driver.driverId, 'stops')
      continue
    }
    if (driver.vehicle.seats < input.request.minimumSeats) {
      drop(driver.driverId, 'seats')
      continue
    }
    let riderOk = true
    let driverOk = true
    try {
      riderOk = acceptsRating(
        input.rider.rating,
        driver.minimumRiderRatingMilliStars,
        driver.includeNewRiders,
        reviews,
      )
      driverOk = acceptsRating(
        driver.rating,
        input.rider.minimumDriverRatingMilliStars,
        input.rider.includeNewDrivers,
        reviews,
      )
    } catch (error) {
      if (error instanceof EngineError) {
        drop(driver.driverId, 'unpriceable')
        continue
      }
      throw error
    }
    if (!riderOk) {
      drop(driver.driverId, 'rider_rating')
      continue
    }
    if (!driverOk) {
      drop(driver.driverId, 'driver_rating')
      continue
    }

    const chainable =
      !requote &&
      driver.chainedRideId === null &&
      driver.activeRideId !== null &&
      driver.activePhase === 'in_trip' &&
      driver.chainingEnabled &&
      driver.chainingRadiusMeters !== null &&
      driver.activeDropoff !== null
    let origin = driver.location
    let holdSeconds = 0
    if (!requote) {
      if (input.availability === 'online') {
        if (!driver.location && !chainable) {
          drop(driver.driverId, 'missing_location')
          continue
        }
        if (driver.location && !chainable) {
          const age = input.nowMs - driver.location.observedAtMs
          if (age > input.settings.maxLocationAgeSeconds * 1000) {
            drop(driver.driverId, 'stale_location')
            continue
          }
        }
      } else if (!driver.location) {
        drop(driver.driverId, 'missing_location')
        continue
      }
      const held = driver.activeRideId !== null || driver.chainedRideId !== null
      if (held) {
        const canChain =
          driver.chainedRideId === null &&
          driver.activeRideId !== null &&
          driver.activePhase === 'in_trip' &&
          driver.chainingEnabled &&
          driver.chainingRadiusMeters !== null &&
          driver.activeDropoff !== null
        if (!canChain || !driver.activeDropoff || driver.chainingRadiusMeters === null) {
          drop(driver.driverId, 'busy')
          continue
        }
        const meters = haversineMeters(driver.activeDropoff, input.request.pickup)
        if (meters > driver.chainingRadiusMeters) {
          drop(driver.driverId, 'outside_chain_radius')
          continue
        }
        origin = { lat: driver.activeDropoff.lat, lng: driver.activeDropoff.lng, observedAtMs: input.nowMs }
        holdSeconds = driver.activeRemainingSeconds
      }
      if (!origin) {
        drop(driver.driverId, 'missing_location')
        continue
      }
      if (input.settings.maxSearchRadiusMeters !== null) {
        const meters = haversineMeters(origin, input.request.pickup)
        if (meters > input.settings.maxSearchRadiusMeters) {
          drop(driver.driverId, 'outside_radius')
          continue
        }
      }
    } else if (!origin) {
      origin = { lat: input.request.pickup.lat, lng: input.request.pickup.lng, observedAtMs: input.nowMs }
    }

    if (!origin) {
      drop(driver.driverId, 'missing_location')
      continue
    }

    let outcome
    try {
      outcome = quoteDriver({
        driver,
        kind: identity.kind,
        fleetId: identity.fleetId,
        request: input.request,
        settings: input.settings,
        routing: input.routing,
        origin,
        holdSeconds,
      })
    } catch (error) {
      if (error instanceof EngineError && error.code === 'STOP_FEE') throw error
      if (error instanceof EngineError) {
        drop(driver.driverId, 'unpriceable')
        continue
      }
      throw error
    }
    if (!outcome.ok) {
      drop(driver.driverId, outcome.reason)
      continue
    }
    const offer = outcome.offer
    if (
      !requote &&
      input.settings.maxSearchEtaSeconds !== null &&
      offer.pickupSeconds > input.settings.maxSearchEtaSeconds
    ) {
      drop(driver.driverId, 'eta')
      continue
    }
    if (!requote && input.request.maxPickupSeconds !== null && offer.pickupSeconds > input.request.maxPickupSeconds) {
      drop(driver.driverId, 'eta')
      continue
    }
    if (!requote && driver.clockOffAtMs !== null) {
      const home = input.routing.secondsFromDropoffToHome?.(driver.driverId, finalPoint(input.request))
      if (home === null || home === undefined) {
        drop(driver.driverId, 'clock_off')
        continue
      }
      if (!Number.isSafeInteger(home) || home < 0) {
        drop(driver.driverId, 'unpriceable')
        continue
      }
      const doneAt = input.nowMs + (offer.dropoffSeconds + home) * 1000
      if (doneAt > driver.clockOffAtMs) {
        drop(driver.driverId, 'clock_off')
        continue
      }
    }
    priced.push({ driver, offer })
  }

  if (priced.length === 0) return { offers: [], excluded }

  let matched
  try {
    matched = matchDrivers({
      mode: input.request.mode,
      candidates: priced.map((row) => ({
        driverId: row.driver.driverId,
        vehicle: {
          make: row.driver.vehicle.make,
          model: row.driver.vehicle.model,
          seats: row.driver.vehicle.seats,
        },
        pickupSeconds: row.offer.pickupSeconds,
        dropoffSeconds: row.offer.dropoffSeconds,
        totalFareCents: row.offer.totalFareCents,
        rating: row.driver.rating,
        acceptsStops: true,
      })),
      rider: input.rider.rating,
      minimumSeats: 0,
      maxPickupSeconds: null,
      minimumDriverRatingMilliStars: null,
      includeNewDrivers: true,
      minimumRiderRatingMilliStars: null,
      includeNewRiders: true,
      minimumReviews: reviews,
      bestMatchCentsPerSecondOfWait: input.settings.bestMatchCentsPerSecondOfWait,
      bestMatchCentsPerStarBelowFive: input.settings.bestMatchCentsPerStarBelowFive,
      requiresStops: false,
    })
  } catch (error) {
    if (error instanceof EngineError) {
      for (const row of priced) drop(row.driver.driverId, 'unpriceable')
      return { offers: [], excluded }
    }
    throw error
  }

  const listed = new Map(matched.options.map((option) => [option.driverId, option]))
  const rows: { offer: FareOffer; score: number }[] = []
  for (const row of priced) {
    const option = listed.get(row.driver.driverId)
    if (!option) {
      drop(row.driver.driverId, 'filtered')
      continue
    }
    const offer: FareOffer = {
      ...row.offer,
      ratingStatus: option.ratingStatus,
      averageMilliStars: option.averageMilliStars,
      preselected: false,
    }
    rows.push({ offer, score: offerScore(offer, input.request.mode, input.settings) })
  }
  rows.sort((left, right) => {
    if (left.score !== right.score) return left.score - right.score
    return compareFair(input.requestId, left.offer.driverId, right.offer.driverId)
  })
  const offers = rows.map((row, index) => ({ ...row.offer, preselected: index === 0 }))
  return { offers, excluded }
}
