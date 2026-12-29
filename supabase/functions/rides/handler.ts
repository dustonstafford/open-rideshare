// Live ride quotes, booking, lifecycle, and settlement.
// The browser sends a user JWT. Fares, states, and money are computed here.

import { settleFare, settlementSplit, type Quote } from '../../../packages/engine/src/index.ts'
import {
  normalizeRequest,
  resolveSettings,
  selectCandidates,
  type DriverRecord,
  type FareOffer,
} from '../../../packages/matching/src/index.ts'
import type { LatLng } from '../../../packages/matching/src/types.ts'
import { prefetchRouting, routingConfig, type RidesRuntime } from './routing.ts'

export type { RidesRuntime }

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info',
  'cache-control': 'no-store',
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const LABEL_MAX = 120

type Json = Record<string, unknown>

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, 'content-type': 'application/json' },
  })
}

function requiredEnv(runtime: RidesRuntime, name: string): string {
  const value = runtime.env(name) ?? ''
  if (!value) throw new Error(`${name} is not set`)
  return value
}

function text(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${label} is required`)
  return value.trim()
}

function uuid(value: unknown, label: string): string {
  const parsed = text(value, label)
  if (!UUID.test(parsed)) throw new Error(`${label} is invalid`)
  return parsed
}

function num(value: unknown, label: string): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) throw new Error(`${label} is required`)
  return parsed
}

function coord(value: unknown, label: string, min: number, max: number): number {
  const parsed = num(value, label)
  if (parsed < min || parsed > max) throw new Error(`${label} is out of range`)
  return parsed
}

function labelText(value: unknown, fallback: string): string {
  const raw = typeof value === 'string' && value.trim() ? value.trim() : fallback
  return raw.slice(0, LABEL_MAX)
}

function point(value: unknown, label: string): LatLng & { name: string; subtitle: string } {
  if (!value || typeof value !== 'object') throw new Error(`${label} is required`)
  const row = value as Json
  return {
    lat: coord(row.lat, `${label} latitude`, -90, 90),
    lng: coord(row.lng, `${label} longitude`, -180, 180),
    name: labelText(
      typeof row.name === 'string' && row.name.trim() === 'Current location' && typeof row.subtitle === 'string' && row.subtitle.trim()
        ? row.subtitle
        : row.name,
      label,
    ),
    subtitle: typeof row.subtitle === 'string' ? row.subtitle.slice(0, LABEL_MAX) : '',
  }
}

function haversineMeters(from: LatLng, to: LatLng): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180
  const dLat = toRad(to.lat - from.lat)
  const dLng = toRad(to.lng - from.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

async function rest(
  runtime: RidesRuntime,
  path: string,
  init: RequestInit & { token: string; service?: boolean },
): Promise<unknown> {
  const url = requiredEnv(runtime, 'SUPABASE_URL')
  const anon = requiredEnv(runtime, 'SUPABASE_ANON_KEY')
  const service = requiredEnv(runtime, 'SUPABASE_SERVICE_ROLE_KEY')
  const headers = new Headers(init.headers)
  headers.set('apikey', init.service ? service : anon)
  headers.set('authorization', `Bearer ${init.service ? service : init.token}`)
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
  const response = await runtime.fetch(`${url}${path}`, { ...init, headers })
  const raw = await response.text()
  const body = raw ? JSON.parse(raw) : null
  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'message' in body
        ? String((body as { message: unknown }).message)
        : body && typeof body === 'object' && 'error' in body
          ? String((body as { error: unknown }).error)
          : `request failed (${response.status})`
    throw new Error(message)
  }
  return body
}

async function rpc(
  runtime: RidesRuntime,
  name: string,
  args: Json,
  token: string,
  service = false,
): Promise<unknown> {
  return rest(runtime, `/rest/v1/rpc/${name}`, {
    method: 'POST',
    token,
    service,
    body: JSON.stringify(args),
    headers: { prefer: 'return=representation' },
  })
}

async function select(runtime: RidesRuntime, path: string): Promise<unknown[]> {
  const body = await rest(runtime, path, { method: 'GET', token: '', service: true })
  return Array.isArray(body) ? body : []
}

type AuthUser = { id: string; role: string; token: string }

async function requireUser(runtime: RidesRuntime, req: Request): Promise<AuthUser> {
  const header = req.headers.get('authorization') ?? ''
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  if (!token) throw new Error('sign in required')
  const user = (await rest(runtime, '/auth/v1/user', { method: 'GET', token })) as {
    id?: string
    app_metadata?: { app_role?: string }
  }
  if (!user?.id) throw new Error('sign in required')
  const role = user.app_metadata?.app_role === 'driver' ? 'driver' : user.app_metadata?.app_role === 'pending_driver' ? 'pending_driver' : 'rider'
  return { id: user.id, role, token }
}

function isoAfter(now: Date, seconds: number): string {
  return new Date(now.getTime() + seconds * 1000).toISOString()
}

export function receiptLines(lines: { id?: string; label: string; side: string; cents: number; costType: string | null }[]) {
  const driverLines = lines
    .filter((line) => line.side === 'driver' && line.cents > 0)
    .map((line) => ({ id: line.id, label: line.label, amountCents: line.cents }))
  for (const discount of lines.filter((line) => line.side === 'discount')) {
    const released = Math.max(0, -discount.cents)
    if (discount.id !== 'return-hold-released') {
      throw new Error('settled receipt has a discount that is not a return release')
    }
    const returnLine = driverLines.find((line) => line.id === 'driver-return')
    if (!returnLine) throw new Error('return release has no return line')
    returnLine.amountCents = Math.max(0, returnLine.amountCents - released)
  }
  const operatorLines = lines
    .filter((line) => (line.side === 'operator' || line.side === 'processor') && line.cents > 0)
    .map((line) => ({
      label: line.label,
      amountCents: line.cents,
      ...(line.costType ? { costType: line.costType } : {}),
    }))
  return {
    driverLines: driverLines
      .filter((line) => line.amountCents > 0)
      .map(({ label, amountCents }) => ({ label, amountCents })),
    operatorLines,
  }
}

async function loadSettings(runtime: RidesRuntime) {
  const fees = await select(runtime, '/rest/v1/operator_fee_disclosure?select=human_trip_fee_cents,autonomous_trip_fee_cents,margin_ppm&limit=1')
  const fee = (fees[0] ?? {}) as Json
  const ride = (await rpc(runtime, 'ride_settings', {}, '', true)) as Json
  return {
    matching: resolveSettings({
      humanOperatorFeeCents: Number(fee.human_trip_fee_cents ?? 0),
      autonomousOperatorFeeCents:
        fee.autonomous_trip_fee_cents === null || fee.autonomous_trip_fee_cents === undefined
          ? null
          : Number(fee.autonomous_trip_fee_cents),
      operatorMarginPpm: Number(fee.margin_ppm ?? 0),
      declineGraceSeconds: Number(ride.decline_grace_seconds ?? 45),
    }),
    ride,
  }
}

type DriverMeta = {
  firstName: string
  rating: number
  reviewCount: number
  wheelchairAccessible: boolean
  wavVerified: boolean
  carriesFoldingWheelchair: boolean
}

async function loadOnlineDrivers(runtime: RidesRuntime, nowMs: number, pilot: boolean): Promise<{
  drivers: DriverRecord[]
  names: Map<string, DriverMeta>
}> {
  const presence = (await rpc(runtime, 'matching_online_driver_presence', {}, '', true)) as {
    driver_user_id: string
    latitude: number
    longitude: number
    updated_at: string
  }[]
  const ids = presence.map((row) => row.driver_user_id).filter((id) => UUID.test(id))
  if (ids.length === 0) return { drivers: [], names: new Map() }
  const filter = `in.(${ids.join(',')})`
  const [profiles, rates, vehicles, locks, approvals] = await Promise.all([
    select(runtime, `/rest/v1/driver_profiles?user_id=${filter}&select=user_id,first_name,accepts_pets,pet_fee_cents,pet_cleaning_cap_cents,accepts_stops,max_stop_wait_minutes,minimum_rider_rating_milli,include_new_riders,rating_milli,review_count`),
    select(runtime, `/rest/v1/driver_rates?user_id=${filter}&select=user_id,per_mile_microcents,per_minute_microcents,minimum_fare_cents,pickup_grace_minutes,max_extra_pickup_wait_minutes`),
    select(runtime, `/rest/v1/vehicles?driver_user_id=${filter}&select=driver_user_id,make,model,seats,wheelchair_accessible,wav_verified,carries_folding_wheelchair`),
    select(runtime, `/rest/v1/driver_assignment_locks?driver_user_id=${filter}&select=driver_user_id,trip_id`),
    select(runtime, `/rest/v1/driver_approvals?driver_user_id=${filter}&status=eq.approved&select=driver_user_id`),
  ])
  const profileBy = new Map(profiles.map((row) => [String((row as Json).user_id), row as Json]))
  const rateBy = new Map(rates.map((row) => [String((row as Json).user_id), row as Json]))
  const vehicleBy = new Map(vehicles.map((row) => [String((row as Json).driver_user_id), row as Json]))
  const busy = new Set(locks.map((row) => String((row as Json).driver_user_id)))
  const approved = new Set(approvals.map((row) => String((row as Json).driver_user_id)))
  const names = new Map<string, DriverMeta>()
  const drivers: DriverRecord[] = []
  for (const fix of presence) {
    if (!approved.has(fix.driver_user_id)) continue
    const profile = profileBy.get(fix.driver_user_id)
    const rate = rateBy.get(fix.driver_user_id)
    const vehicle = vehicleBy.get(fix.driver_user_id)
    if (!profile || !rate || !vehicle) continue
    const seats = Number(vehicle.seats)
    if (!Number.isInteger(seats) || seats < 1) continue
    const reviewCount = Number(profile.review_count ?? 0)
    const ratingMilli = profile.rating_milli === null || profile.rating_milli === undefined ? null : Number(profile.rating_milli)
    const firstName = String(profile.first_name ?? 'Driver')
    names.set(fix.driver_user_id, {
      firstName,
      rating: ratingMilli === null ? 0 : ratingMilli / 1000,
      reviewCount,
      wheelchairAccessible: vehicle.wheelchair_accessible === true,
      wavVerified: vehicle.wav_verified === true,
      carriesFoldingWheelchair: vehicle.carries_folding_wheelchair === true,
    })
    const observed = Date.parse(fix.updated_at) || nowMs
    drivers.push({
      driverId: fix.driver_user_id,
      operatorId: 'open-rideshare',
      vehicleKind: 'human',
      fleetId: null,
      vehicle: {
        vehicleId: fix.driver_user_id,
        vehicleKind: 'human',
        fleetId: null,
        make: String(vehicle.make ?? ''),
        model: String(vehicle.model ?? ''),
        seats,
        wheelchairAccessibleVerified: vehicle.wav_verified === true,
        carriesFoldingWheelchair: vehicle.carries_folding_wheelchair === true,
      },
      perMileMicrocents: Number(rate.per_mile_microcents),
      perMinuteMicrocents: Number(rate.per_minute_microcents),
      minimumFareCents: rate.minimum_fare_cents === null || rate.minimum_fare_cents === undefined ? null : Number(rate.minimum_fare_cents),
      petFeeCents: Number(profile.pet_fee_cents ?? 0),
      acceptsPets: profile.accepts_pets === true,
      cleaningCapCents:
        profile.pet_cleaning_cap_cents === null || profile.pet_cleaning_cap_cents === undefined
          ? null
          : Number(profile.pet_cleaning_cap_cents),
      acceptsStops: profile.accepts_stops === true,
      maxStopWaitSeconds:
        profile.max_stop_wait_minutes === null || profile.max_stop_wait_minutes === undefined
          ? null
          : Number(profile.max_stop_wait_minutes) * 60,
      pickupGraceSeconds: Number(rate.pickup_grace_minutes ?? 2) * 60,
      maxExtraPickupWaitSeconds: Number(rate.max_extra_pickup_wait_minutes ?? 10) * 60,
      rating: { reviewCount, averageMilliStars: ratingMilli },
      minimumRiderRatingMilliStars:
        profile.minimum_rider_rating_milli === null || profile.minimum_rider_rating_milli === undefined
          ? null
          : Number(profile.minimum_rider_rating_milli),
      includeNewRiders: profile.include_new_riders !== false,
      availability: 'online',
      location: {
        lat: Number(fix.latitude),
        lng: Number(fix.longitude),
        observedAtMs: pilot ? nowMs : observed,
      },
      clockOffAtMs: null,
      chainingEnabled: false,
      chainingRadiusMeters: null,
      cancelsInARow: 0,
      operatorLines: [],
      demandPremiumPpm: 0,
      activeRideId: busy.has(fix.driver_user_id) ? 'held' : null,
      activePhase: busy.has(fix.driver_user_id) ? 'accepted' : null,
      activeDropoff: null,
      activeRemainingSeconds: 0,
      chainedRideId: null,
    })
  }
  return { drivers, names }
}

function publicOption(
  offer: FareOffer,
  quoteId: string,
  meta: DriverMeta,
  now: Date,
) {
  const operatorFeeCents = offer.quote.lines
    .filter((line) => line.side === 'operator' || line.side === 'processor')
    .reduce((sum, line) => sum + line.cents, 0)
  return {
    id: quoteId,
    totalCents: offer.totalFareCents,
    firstName: meta.firstName,
    make: offer.make,
    model: offer.model,
    seats: offer.seats,
    rating: meta.rating,
    reviewCount: meta.reviewCount,
    minutesUntilPickup: Math.max(1, Math.round(offer.pickupSeconds / 60)),
    pickupAt: isoAfter(now, offer.pickupSeconds),
    rideMinutes: Math.max(1, Math.round(offer.rideSeconds / 60)),
    dropoffAt: isoAfter(now, offer.dropoffSeconds),
    pickupGraceMinutes: Math.round(offer.pickupGraceSeconds / 60),
    // Operator check results are not stored yet. The list does not invent a pass.
    operatorChecks: { backgroundCheckOnFile: false, vehicleInspectionOnFile: false },
    operatorFeeCents,
    driverShareCents: offer.totalFareCents - operatorFeeCents,
    vehicleKind: offer.vehicleKind,
    wheelchairAccessible: meta.wheelchairAccessible,
    wavVerified: meta.wavVerified,
    carriesFoldingWheelchair: meta.carriesFoldingWheelchair,
    preselected: offer.preselected,
  }
}

function quoteFilters(body: Json) {
  const filters = body.filters && typeof body.filters === 'object' ? (body.filters as Json) : {}
  const mode = filters.mode === 'quickest' || filters.mode === 'best' || filters.mode === 'cheapest' ? filters.mode : 'best'
  const preference = filters.vehiclePreference === 'human' || filters.vehiclePreference === 'autonomous' ? filters.vehiclePreference : 'any'
  const minRating = filters.minRating === null || filters.minRating === undefined ? null : num(filters.minRating, 'minimum rating')
  const stops = Array.isArray(body.stops) ? body.stops.map((stop, index) => point(stop, `stop ${index + 1}`)) : []
  return {
    mode: mode as 'best' | 'cheapest' | 'quickest',
    minRating,
    minSeats: filters.minSeats === undefined ? 1 : Math.max(1, Math.round(num(filters.minSeats, 'seats'))),
    includeNewDrivers: filters.includeNewDrivers !== false,
    maxPickupMinutes: filters.maxPickupMinutes === undefined ? 15 : Math.max(1, Math.round(num(filters.maxPickupMinutes, 'maximum wait'))),
    wheelchairAccessibleOnly: filters.wheelchairAccessibleOnly === true,
    vehiclePreference: preference as 'any' | 'human' | 'autonomous',
    reviewsBeforeRated: filters.reviewsBeforeRated === undefined ? 5 : Math.max(1, Math.round(num(filters.reviewsBeforeRated, 'reviews'))),
    pet: body.pet === true,
    stops,
  }
}

function sortOptions<T extends { totalCents: number; minutesUntilPickup: number; dropoffAt: string }>(
  options: T[],
  mode: 'best' | 'cheapest' | 'quickest',
): T[] {
  const fareScale = Math.max(...options.map((option) => option.totalCents), 1)
  const waitScale = Math.max(...options.map((option) => option.minutesUntilPickup), 1)
  return [...options].sort((left, right) => {
    if (mode === 'cheapest') return left.totalCents - right.totalCents || left.minutesUntilPickup - right.minutesUntilPickup
    if (mode === 'quickest') return left.minutesUntilPickup - right.minutesUntilPickup || left.totalCents - right.totalCents
    const leftScore = left.totalCents / fareScale + left.minutesUntilPickup / waitScale
    const rightScore = right.totalCents / fareScale + right.minutesUntilPickup / waitScale
    return leftScore - rightScore || left.totalCents - right.totalCents
  })
}

async function quoteRequest(runtime: RidesRuntime, user: AuthUser, body: Json) {
  if (user.role !== 'rider') throw new Error('only a rider can request quotes')
  await rpc(runtime, 'claim_ride_quote_slot', {}, user.token)
  const pickup = point(body.pickup, 'pickup')
  const dropoff = point(body.dropoff, 'dropoff')
  const filters = quoteFilters(body)
  const now = runtime.now?.() ?? new Date()
  const { matching, ride } = await loadSettings(runtime)
  const approximate = ride.pilot_mode === true && ride.approximate_pilot_routing === true
  if (!approximate) routingConfig(runtime)
  const loaded = await loadOnlineDrivers(runtime, now.getTime(), ride.pilot_mode === true)
  const nearestLimit = Math.max(1, Number(ride.quote_nearest_drivers ?? 8))
  const drivers = [...loaded.drivers]
    .sort((left, right) => {
      const leftFix = left.location
      const rightFix = right.location
      if (!leftFix || !rightFix) return 0
      return haversineMeters(leftFix, pickup) - haversineMeters(rightFix, pickup)
    })
    .slice(0, nearestLimit)
  const stopPairs = filters.stops.flatMap((stop, index) => {
    const from = index === 0 ? pickup : filters.stops[index - 1]
    return from ? [{ from, to: stop }] : []
  })
  const lastStop = filters.stops[filters.stops.length - 1]
  const pairs = [
    { from: pickup, to: dropoff },
    ...stopPairs,
    ...(lastStop ? [{ from: lastStop, to: dropoff }] : []),
    ...drivers.flatMap((driver) =>
      driver.location ? [{ from: { lat: driver.location.lat, lng: driver.location.lng }, to: pickup }] : [],
    ),
  ]
  const { routing, legs, approximate: usedApproximate } = await prefetchRouting(runtime, pairs, approximate)
  const requestId = crypto.randomUUID()
  const request = normalizeRequest({
    pickup: { lat: pickup.lat, lng: pickup.lng },
    dropoff: { lat: dropoff.lat, lng: dropoff.lng },
    stops: filters.stops,
    minimumSeats: filters.minSeats,
    maxPickupSeconds: filters.maxPickupMinutes * 60,
    wheelchairAccessibleOnly: filters.wheelchairAccessibleOnly,
    pet: filters.pet,
    vehiclePreference: filters.vehiclePreference,
    mode: filters.mode,
  })
  const selected = selectCandidates({
    drivers,
    rider: {
      riderId: user.id,
      rating: { reviewCount: 0, averageMilliStars: null },
      minimumDriverRatingMilliStars: filters.minRating === null ? null : Math.round(filters.minRating * 1000),
      includeNewDrivers: filters.includeNewDrivers,
    },
    request,
    requestId,
    operatorId: 'open-rideshare',
    nowMs: now.getTime(),
    settings: { ...matching, minimumReviews: filters.reviewsBeforeRated },
    routing,
    availability: 'online',
  })
  const occupied = legs.get(`${pickup.lat},${pickup.lng}->${dropoff.lat},${dropoff.lng}`)
  const hops = [pickup, ...filters.stops, dropoff]
  const drawn: { lat: number; lng: number }[] = []
  for (let index = 1; index < hops.length; index += 1) {
    const from = hops[index - 1]
    const to = hops[index]
    if (!from || !to) continue
    const piece = legs.get(`${from.lat},${from.lng}->${to.lat},${to.lng}`)?.polyline ?? []
    drawn.push(...(index === 1 ? piece : piece.slice(1)))
  }
  const routeLine = drawn.length >= 2 ? drawn : (occupied?.polyline ?? [])
  if (!usedApproximate && routeLine.length < 2) {
    throw new Error('The road route could not be drawn. Try again.')
  }
  const rows = selected.offers.map((offer) => {
    const id = crypto.randomUUID()
    const meta = loaded.names.get(offer.driverId) ?? {
      firstName: 'Driver',
      rating: 0,
      reviewCount: 0,
      wheelchairAccessible: false,
      wavVerified: false,
      carriesFoldingWheelchair: false,
    }
    const option = publicOption(offer, id, meta, now)
    return {
      option,
      driverId: offer.driverId,
      store: {
        id,
        request_id: requestId,
        rider_user_id: user.id,
        driver_user_id: offer.driverId,
        pickup_label: pickup.name,
        dropoff_label: dropoff.name,
        pickup_lat: pickup.lat,
        pickup_lng: pickup.lng,
        dropoff_lat: dropoff.lat,
        dropoff_lng: dropoff.lng,
        total_cents: offer.totalFareCents,
        operator_fee_cents: option.operatorFeeCents,
        driver_share_cents: option.driverShareCents,
        make: offer.make,
        model: offer.model,
        seats: offer.seats,
        first_name: meta.firstName,
        rating: meta.rating,
        review_count: meta.reviewCount,
        pickup_seconds: offer.pickupSeconds,
        ride_seconds: offer.rideSeconds,
        pickup_grace_minutes: option.pickupGraceMinutes,
        locked_quote: offer.quote,
        route_polyline: occupied?.polyline ?? [],
        request_filters: filters,
      },
    }
  })
  const options = sortOptions(rows.map((row) => row.option), filters.mode)
  if (rows.length > 0) {
    await rpc(runtime, 'store_ride_quotes', { p_quotes: rows.map((row) => row.store) }, '', true)
  }
  return {
    askedCount: drivers.length,
    options,
    requestId,
    approximateRouting: usedApproximate,
    route: routeLine,
    driversByQuote: Object.fromEntries(rows.map((row) => [row.option.id, row.driverId])),
  }
}

async function recheckQuote(runtime: RidesRuntime, user: AuthUser, body: Json) {
  const quoteId = uuid(body.quoteId, 'quote id')
  const quotes = await select(
    runtime,
    `/rest/v1/ride_quotes?id=eq.${quoteId}&rider_user_id=eq.${user.id}&select=*`,
  )
  const quote = quotes[0] as Json | undefined
  if (!quote || quote.consumed_at) throw new Error('that ride is no longer available')
  const storedFilters = quote.request_filters && typeof quote.request_filters === 'object' ? (quote.request_filters as Json) : {}
  const again = await quoteRequest(runtime, user, {
    pickup: { lat: quote.pickup_lat, lng: quote.pickup_lng, name: quote.pickup_label },
    dropoff: { lat: quote.dropoff_lat, lng: quote.dropoff_lng, name: quote.dropoff_label },
    filters: storedFilters,
    pet: storedFilters.pet === true,
    stops: storedFilters.stops,
  })
  const driverId = String(quote.driver_user_id ?? '')
  const matchId = Object.entries(again.driversByQuote).find(([, id]) => id === driverId)?.[0]
  const match = again.options.find((option) => option.id === matchId)
  if (!match) throw new Error('that driver is no longer available')
  return { changed: match.totalCents !== Number(quote.total_cents), option: match, approximateRouting: again.approximateRouting }
}

function ownedPhotoPath(path: unknown, driverId: string): string {
  if (typeof path !== 'string') return ''
  const clean = path.trim().replace(/^\/+/, '')
  if (!clean.startsWith(`${driverId}/`) || clean.includes('..')) return ''
  return clean
}

async function signedPhoto(runtime: RidesRuntime, path: unknown): Promise<string> {
  if (typeof path !== 'string' || path.trim() === '') return ''
  const clean = path.trim().replace(/^\/+/, '')
  if (clean.includes('..') || clean.length > 240) return ''
  try {
    const signed = (await rest(runtime, `/storage/v1/object/sign/match-photos/${clean}`, {
      method: 'POST',
      token: '',
      service: true,
      body: JSON.stringify({ expiresIn: 120 }),
    })) as { signedURL?: string; signedUrl?: string }
    const relative = signed.signedURL ?? signed.signedUrl ?? ''
    if (!relative) return ''
    if (relative.startsWith('http')) return relative
    return `${requiredEnv(runtime, 'SUPABASE_URL')}/storage/v1${relative.startsWith('/') ? '' : '/'}${relative}`
  } catch {
    return ''
  }
}

function tripPayload(trip: Json, driver: Json | null, live: Json | null, photos: { driver: string; vehicle: string }) {
  const status = String(trip.status ?? '')
  const leg = status === 'in_trip' ? 'on-trip' : 'to-pickup'
  const shareDriver = leg === 'to-pickup' && live
  const pointOrNull = shareDriver
    ? { lat: Number(live.latitude), lng: Number(live.longitude) }
    : null
  return {
    id: trip.id,
    status,
    option: {
      id: trip.quote_id,
      totalCents: trip.quoted_total_cents,
      firstName: driver?.first_name ?? '',
      make: driver?.make ?? '',
      model: driver?.model ?? '',
      seats: driver?.seats ?? null,
      rating: 0,
      reviewCount: 0,
      minutesUntilPickup: Math.max(1, Math.round(Number(trip.pickup_seconds ?? 0) / 60)),
      pickupAt: isoAfter(new Date(), Number(trip.pickup_seconds ?? 0)),
      rideMinutes: Math.max(1, Math.round(Number(trip.ride_seconds ?? 0) / 60)),
      dropoffAt: isoAfter(new Date(), Number(trip.pickup_seconds ?? 0) + Number(trip.ride_seconds ?? 0)),
      pickupGraceMinutes: 2,
      operatorChecks: { backgroundCheckOnFile: false, vehicleInspectionOnFile: false },
      operatorFeeCents: trip.operator_fee_cents,
      driverShareCents: trip.driver_share_cents,
    },
    plate: driver?.plate ?? '',
    driverPhotoUrl: photos.driver,
    vehiclePhotoUrl: photos.vehicle,
    driverPhotoPath: driver?.driver_photo_path ?? '',
    vehiclePhotoPath: driver?.vehicle_photo_path ?? '',
    firstName: driver?.first_name ?? '',
    riderFirstName: trip.rider_first_name ?? '',
    make: driver?.make ?? '',
    model: driver?.model ?? '',
    color: driver?.color ?? '',
    leg,
    driver: pointOrNull,
    driverStart: pointOrNull,
    pickupPoint: { lat: Number(trip.pickup_lat), lng: Number(trip.pickup_lng) },
    dropoffPoint: { lat: Number(trip.dropoff_lat), lng: Number(trip.dropoff_lng) },
    pickupLabel: trip.pickup_label,
    dropoffLabel: trip.dropoff_label,
    quotedTotalCents: trip.quoted_total_cents,
    route: trip.route_polyline ?? [],
  }
}

async function readTrip(runtime: RidesRuntime, user: AuthUser, tripId?: string) {
  const trip = (await rpc(runtime, 'read_active_trip', {}, user.token)) as Json | null
  if (!trip || !trip.id) return null
  if (tripId && trip.id !== tripId) return null
  let driver: Json | null = null
  if (user.role === 'rider') {
    const rows = (await rest(
      runtime,
      `/rest/v1/rider_trip_driver?trip_id=eq.${trip.id}&select=trip_id,first_name,make,model,color,plate,seats,driver_photo_path,vehicle_photo_path`,
      { method: 'GET', token: user.token },
    )) as Json[]
    driver = rows[0] ?? null
    const owners = await select(runtime, `/rest/v1/booked_trips?id=eq.${trip.id}&select=driver_user_id`)
    const owner = String((owners[0] as Json | undefined)?.driver_user_id ?? '')
    if (driver && UUID.test(owner)) {
      driver = {
        ...driver,
        driver_photo_path: ownedPhotoPath(driver.driver_photo_path, owner),
        vehicle_photo_path: ownedPhotoPath(driver.vehicle_photo_path, owner),
      }
    } else if (driver) {
      driver = { ...driver, driver_photo_path: '', vehicle_photo_path: '' }
    }
  }
  const liveRows = (await rest(runtime, `/rest/v1/trip_live_driver?trip_id=eq.${trip.id}&select=latitude,longitude`, {
    method: 'GET',
    token: user.token,
  })) as Json[]
  const photos = {
    driver: user.role === 'rider' ? await signedPhoto(runtime, driver?.driver_photo_path) : '',
    vehicle: user.role === 'rider' ? await signedPhoto(runtime, driver?.vehicle_photo_path) : '',
  }
  return tripPayload(trip, driver, liveRows[0] ?? null, photos)
}

async function settleTrip(runtime: RidesRuntime, trip: Json, charged: number, operatorFee: number) {
  if (charged < 1) {
    await rpc(runtime, 'mark_ride_settled', { p_trip_id: trip.id }, '', true)
    return
  }
  const token = requiredEnv(runtime, 'PAYMENTS_SERVER_TOKEN')
  const response = await runtime.fetch(`${requiredEnv(runtime, 'SUPABASE_URL')}/functions/v1/payments`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      action: 'settle',
      args: {
        p_trip: trip.id,
        p_rider: trip.rider_user_id,
        p_payee_kind: 'driver',
        p_driver: trip.driver_user_id,
        p_fleet: null,
        p_collected: charged,
        p_operator_fee: operatorFee,
        p_pickup: trip.pickup_label,
        p_dropoff: trip.dropoff_label,
        p_completed_at: new Date().toISOString(),
        p_key: `settle:${trip.id}`,
        p_rider_charge: charged,
      },
    }),
  })
  const body = (await response.json()) as { error?: string }
  if (!response.ok) throw new Error(body.error ?? 'settlement failed')
  await rpc(runtime, 'mark_ride_settled', { p_trip_id: trip.id }, '', true)
}

async function receiptFor(runtime: RidesRuntime, receiptId: string) {
  const receipts = await select(runtime, `/rest/v1/receipts?id=eq.${receiptId}&select=*`)
  return receipts[0]
}

async function completeTrip(runtime: RidesRuntime, user: AuthUser | null, tripId: string) {
  const rows = await select(runtime, `/rest/v1/booked_trips?id=eq.${tripId}&select=*`)
  const trip = rows[0] as Json | undefined
  if (!trip) throw new Error('ride not found')
  if (user && trip.rider_user_id !== user.id && trip.driver_user_id !== user.id) throw new Error('ride not found')
  if (trip.receipt_id) {
    if (trip.settled !== true) {
      await settleTrip(runtime, trip, Number(trip.charged_cents ?? 0), Number(trip.operator_fee_cents ?? 0))
    }
    return receiptFor(runtime, String(trip.receipt_id))
  }
  if (trip.status !== 'in_trip' && !(trip.status === 'rider_cancelled' && trip.settlement_pending === true)) {
    throw new Error('ride cannot be completed')
  }
  if (user?.role === 'driver' && trip.status === 'in_trip') {
    await rpc(runtime, 'assert_driver_can_complete', { p_trip_id: tripId }, '', true)
  }
  const quote = trip.locked_quote as Quote
  if (!quote || !quote.trip) throw new Error('locked quote is missing')
  const cancelInCar = trip.status === 'rider_cancelled'
  const settled = settleFare({
    quote,
    measured: {
      occupiedMilliMiles: quote.trip.occupiedMilliMiles,
      occupiedSeconds: quote.trip.occupiedSeconds,
      pickupMilliMiles: quote.trip.pickupMilliMiles,
      pickupSeconds: quote.trip.pickupSeconds,
    },
    returnEarnedCents: 0,
    tipCents: 0,
  })
  const split = settlementSplit(settled.lines)
  const quotedTotal = Number(trip.quoted_total_cents)
  const charged = cancelInCar ? quotedTotal : Math.min(quotedTotal, settled.fareCents)
  const holdRelease = Math.max(0, quotedTotal - charged)
  const { driverLines, operatorLines } = receiptLines(settled.lines)
  const lineSum =
    driverLines.reduce((sum, line) => sum + line.amountCents, 0) +
    operatorLines.reduce((sum, line) => sum + line.amountCents, 0)
  if (!cancelInCar && lineSum !== quotedTotal - holdRelease) {
    throw new Error('settled receipt does not balance')
  }
  const receiptId = crypto.randomUUID()
  const driverShare = cancelInCar ? Number(trip.driver_share_cents) : Math.max(0, split.driverCents)
  const operatorFee = Math.max(0, charged - driverShare)
  await rpc(
    runtime,
    'complete_ride_record',
    {
      p_trip_id: tripId,
      p_receipt_id: receiptId,
      p_charged_cents: charged,
      p_operator_fee_cents: operatorFee,
      p_driver_share_cents: driverShare,
      p_quoted_total_cents: quotedTotal,
      p_hold_release_cents: holdRelease,
      p_driver_lines: cancelInCar ? [{ label: 'Fare', amountCents: driverShare }] : driverLines,
      p_operator_lines: cancelInCar
        ? [{ label: 'Operator fee', amountCents: operatorFee, costType: 'Operator fee' }]
        : operatorLines,
      p_car: trip.car_label,
    },
    '',
    true,
  )
  const fresh = (await select(runtime, `/rest/v1/booked_trips?id=eq.${tripId}&select=*`))[0] as Json
  await settleTrip(runtime, fresh, charged, operatorFee)
  return receiptFor(runtime, String(fresh.receipt_id ?? receiptId))
}

async function cancelTrip(runtime: RidesRuntime, user: AuthUser, tripId: string) {
  const trip = (await rpc(runtime, 'cancel_ride', { p_trip_id: tripId }, user.token)) as Json
  if (trip.status === 'rider_cancelled' && Number(trip.charged_cents) > 0) {
    await completeTrip(runtime, user, tripId)
    return { chargedCents: Number(trip.quoted_total_cents) }
  }
  return { chargedCents: 0 }
}

async function retrySettlements(runtime: RidesRuntime) {
  const rows = (await rpc(runtime, 'list_unsettled_rides', {}, '', true)) as Json[]
  const results = []
  for (const row of Array.isArray(rows) ? rows : []) {
    const tripId = String(row.id ?? '')
    if (!UUID.test(tripId)) continue
    try {
      await completeTrip(runtime, null, tripId)
      results.push({ id: tripId, ok: true })
    } catch (caught) {
      results.push({ id: tripId, ok: false, error: caught instanceof Error ? caught.message : 'retry failed' })
    }
  }
  return { retried: results.length, results }
}

function timingSafeEqual(left: string, right: string): boolean {
  const encoder = new TextEncoder()
  const a = encoder.encode(left)
  const b = encoder.encode(right)
  const length = Math.max(a.length, b.length)
  let diff = a.length === b.length ? 0 : 1
  for (let i = 0; i < length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  }
  return diff === 0
}

function serverToken(runtime: RidesRuntime, req: Request): boolean {
  const expected = runtime.env('PAYMENTS_SERVER_TOKEN') ?? ''
  const header = req.headers.get('authorization') ?? ''
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  return expected.length > 0 && timingSafeEqual(token, expected)
}

export async function handleRidesRequest(req: Request, runtime: RidesRuntime): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  try {
    const body = req.method === 'GET' ? {} : ((await req.json()) as Json)
    const action = typeof body.action === 'string' ? body.action : new URL(req.url).searchParams.get('action') ?? ''
    if (action === 'retrySettlements') {
      if (!serverToken(runtime, req)) throw new Error('sign in required')
      return json(200, await retrySettlements(runtime))
    }
    const user = await requireUser(runtime, req)

    if (action === 'settings') {
      const settings = (await rpc(runtime, 'ride_settings', {}, user.token)) as Json
      return json(200, {
        pilotMode: settings.pilot_mode === true,
        ledgerOnlySettlement: settings.ledger_only_settlement === true,
        declineGraceSeconds: settings.decline_grace_seconds,
        approximatePilotRouting: settings.pilot_mode === true && settings.approximate_pilot_routing === true,
      })
    }
    if (action === 'quote') {
      const quoted = await quoteRequest(runtime, user, body)
      return json(200, {
        askedCount: quoted.askedCount,
        options: quoted.options,
        requestId: quoted.requestId,
        approximateRouting: quoted.approximateRouting,
        route: quoted.route,
      })
    }
    if (action === 'recheck') return json(200, await recheckQuote(runtime, user, body))
    if (action === 'book') {
      if (user.role !== 'rider') throw new Error('only a rider can book')
      await rpc(runtime, 'book_quoted_ride', { p_quote_id: uuid(body.quoteId, 'quote id') }, user.token)
      const trip = await readTrip(runtime, user)
      return json(200, { trip })
    }
    if (action === 'active') {
      const tripId = typeof body.tripId === 'string' ? uuid(body.tripId, 'trip id') : undefined
      return json(200, { trip: await readTrip(runtime, user, tripId) })
    }
    if (action === 'offer') {
      const offer = await rpc(runtime, 'read_driver_offer', {}, user.token)
      const active = await readTrip(runtime, user)
      return json(200, { offer, trip: active })
    }
    if (action === 'accept') {
      await rpc(runtime, 'driver_accept_ride', { p_trip_id: uuid(body.tripId, 'trip id') }, user.token)
      return json(200, { trip: await readTrip(runtime, user) })
    }
    if (action === 'decline') {
      await rpc(runtime, 'driver_decline_ride', { p_trip_id: uuid(body.tripId, 'trip id') }, user.token)
      return json(200, { declined: true })
    }
    if (action === 'arrive') {
      await rpc(runtime, 'driver_mark_arrived', { p_trip_id: uuid(body.tripId, 'trip id') }, user.token)
      return json(200, { trip: await readTrip(runtime, user) })
    }
    if (action === 'start') {
      await rpc(runtime, 'start_ride', { p_trip_id: uuid(body.tripId, 'trip id') }, user.token)
      return json(200, { trip: await readTrip(runtime, user) })
    }
    if (action === 'complete') {
      const receipt = await completeTrip(runtime, user, uuid(body.tripId, 'trip id'))
      return json(200, { receipt })
    }
    if (action === 'cancel') return json(200, await cancelTrip(runtime, user, uuid(body.tripId, 'trip id')))
    if (action === 'riderPresence') {
      await rpc(
        runtime,
        'publish_rider_presence',
        {
          p_trip_id: uuid(body.tripId, 'trip id'),
          p_lat: coord(body.lat, 'latitude', -90, 90),
          p_lng: coord(body.lng, 'longitude', -180, 180),
        },
        user.token,
      )
      return json(200, { ok: true })
    }
    if (action === 'simulate') {
      await rpc(
        runtime,
        'pilot_simulate_driver',
        {
          p_trip_id: uuid(body.tripId, 'trip id'),
          p_lat: coord(body.lat, 'latitude', -90, 90),
          p_lng: coord(body.lng, 'longitude', -180, 180),
        },
        user.token,
      )
      return json(200, { ok: true })
    }
    return json(400, { error: 'unknown action' })
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : 'ride request failed'
    const status = /sign in|only a|pilot mode is off|not found/i.test(message) ? 403 : 400
    return json(status, { error: message })
  }
}
