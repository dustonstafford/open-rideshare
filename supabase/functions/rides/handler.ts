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

function num(value: unknown, label: string): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) throw new Error(`${label} is required`)
  return parsed
}

function point(value: unknown, label: string): LatLng & { name: string; subtitle: string } {
  if (!value || typeof value !== 'object') throw new Error(`${label} is required`)
  const row = value as Json
  return {
    lat: num(row.lat, `${label} latitude`),
    lng: num(row.lng, `${label} longitude`),
    name: typeof row.name === 'string' && row.name.trim() ? row.name.trim() : label,
    subtitle: typeof row.subtitle === 'string' ? row.subtitle : '',
  }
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

function receiptLines(lines: { id?: string; label: string; side: string; cents: number; costType: string | null }[]) {
  const released = lines
    .filter((line) => line.side === 'discount')
    .reduce((sum, line) => sum + Math.max(0, -line.cents), 0)
  const driverLines = lines
    .filter((line) => line.side === 'driver' && line.cents > 0)
    .map((line) => ({ id: line.id, label: line.label, amountCents: line.cents }))
  if (released > 0) {
    const returnLine = driverLines.find((line) => line.id === 'driver-return')
    if (returnLine) returnLine.amountCents = Math.max(0, returnLine.amountCents - released)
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

async function loadOnlineDrivers(runtime: RidesRuntime, nowMs: number): Promise<{
  drivers: DriverRecord[]
  names: Map<string, { firstName: string; rating: number; reviewCount: number; wheelchairAccessible: boolean; wavVerified: boolean; carriesFoldingWheelchair: boolean }>
}> {
  const presence = (await rpc(runtime, 'matching_online_driver_presence', {}, '', true)) as {
    driver_user_id: string
    latitude: number
    longitude: number
    updated_at: string
  }[]
  const ids = presence.map((row) => row.driver_user_id)
  if (ids.length === 0) return { drivers: [], names: new Map() }
  const filter = `in.(${ids.join(',')})`
  const [profiles, rates, vehicles, locks] = await Promise.all([
    select(runtime, `/rest/v1/driver_profiles?user_id=${filter}&select=user_id,first_name,accepts_pets,pet_fee_cents,pet_cleaning_cap_cents`),
    select(runtime, `/rest/v1/driver_rates?user_id=${filter}&select=user_id,per_mile_microcents,per_minute_microcents,minimum_fare_cents,pickup_grace_minutes,max_extra_pickup_wait_minutes`),
    select(runtime, `/rest/v1/vehicles?driver_user_id=${filter}&select=driver_user_id,make,model,wheelchair_accessible,wav_verified,carries_folding_wheelchair`),
    select(runtime, `/rest/v1/driver_assignment_locks?driver_user_id=${filter}&select=driver_user_id,trip_id`),
  ])
  const profileBy = new Map(profiles.map((row) => [String((row as Json).user_id), row as Json]))
  const rateBy = new Map(rates.map((row) => [String((row as Json).user_id), row as Json]))
  const vehicleBy = new Map(vehicles.map((row) => [String((row as Json).driver_user_id), row as Json]))
  const busy = new Set(locks.map((row) => String((row as Json).driver_user_id)))
  const names = new Map<string, { firstName: string; rating: number; reviewCount: number; wheelchairAccessible: boolean; wavVerified: boolean; carriesFoldingWheelchair: boolean }>()
  const drivers: DriverRecord[] = []
  for (const fix of presence) {
    const profile = profileBy.get(fix.driver_user_id)
    const rate = rateBy.get(fix.driver_user_id)
    const vehicle = vehicleBy.get(fix.driver_user_id)
    if (!profile || !rate || !vehicle) continue
    const firstName = String(profile.first_name ?? 'Driver')
    names.set(fix.driver_user_id, {
      firstName,
      rating: 0,
      reviewCount: 0,
      wheelchairAccessible: vehicle.wheelchair_accessible === true,
      wavVerified: vehicle.wav_verified === true,
      carriesFoldingWheelchair: vehicle.carries_folding_wheelchair !== false,
    })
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
        seats: 4,
        wheelchairAccessibleVerified: vehicle.wav_verified === true,
        carriesFoldingWheelchair: vehicle.carries_folding_wheelchair !== false,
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
      acceptsStops: true,
      maxStopWaitSeconds: null,
      pickupGraceSeconds: Number(rate.pickup_grace_minutes ?? 2) * 60,
      maxExtraPickupWaitSeconds: Number(rate.max_extra_pickup_wait_minutes ?? 10) * 60,
      rating: { reviewCount: 0, averageMilliStars: null },
      minimumRiderRatingMilliStars: null,
      includeNewRiders: true,
      availability: 'online',
      location: {
        lat: Number(fix.latitude),
        lng: Number(fix.longitude),
        observedAtMs: Date.parse(fix.updated_at) || nowMs,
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
  meta: { firstName: string; rating: number; reviewCount: number; wheelchairAccessible: boolean; wavVerified: boolean; carriesFoldingWheelchair: boolean },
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

async function quoteRequest(runtime: RidesRuntime, user: AuthUser, body: Json) {
  if (user.role !== 'rider') throw new Error('only a rider can request quotes')
  routingConfig(runtime)
  const pickup = point(body.pickup, 'pickup')
  const dropoff = point(body.dropoff, 'dropoff')
  const now = runtime.now?.() ?? new Date()
  const { matching } = await loadSettings(runtime)
  const { drivers, names } = await loadOnlineDrivers(runtime, now.getTime())
  const pairs = [
    { from: pickup, to: dropoff },
    ...drivers.flatMap((driver) =>
      driver.location ? [{ from: { lat: driver.location.lat, lng: driver.location.lng }, to: pickup }] : [],
    ),
  ]
  const { routing, legs } = await prefetchRouting(runtime, pairs)
  const requestId = crypto.randomUUID()
  const request = normalizeRequest({
    pickup: { lat: pickup.lat, lng: pickup.lng },
    dropoff: { lat: dropoff.lat, lng: dropoff.lng },
    mode: 'best',
  })
  const selected = selectCandidates({
    drivers,
    rider: {
      riderId: user.id,
      rating: { reviewCount: 0, averageMilliStars: null },
      minimumDriverRatingMilliStars: null,
      includeNewDrivers: true,
    },
    request,
    requestId,
    operatorId: 'open-rideshare',
    nowMs: now.getTime(),
    settings: matching,
    routing,
    availability: 'online',
  })
  const occupied = legs.get(`${pickup.lat},${pickup.lng}->${dropoff.lat},${dropoff.lng}`)
  const rows = selected.offers.map((offer) => {
    const id = crypto.randomUUID()
    const meta = names.get(offer.driverId) ?? {
      firstName: 'Driver',
      rating: 0,
      reviewCount: 0,
      wheelchairAccessible: false,
      wavVerified: false,
      carriesFoldingWheelchair: true,
    }
    const option = publicOption(offer, id, meta, now)
    return {
      option,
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
      },
    }
  })
  if (rows.length > 0) {
    await rpc(runtime, 'store_ride_quotes', { p_quotes: rows.map((row) => row.store) }, '', true)
  }
  return {
    askedCount: drivers.length,
    options: rows.map((row) => row.option),
    requestId,
  }
}

async function recheckQuote(runtime: RidesRuntime, user: AuthUser, body: Json) {
  const quoteId = text(body.quoteId, 'quote id')
  const quotes = await select(
    runtime,
    `/rest/v1/ride_quotes?id=eq.${quoteId}&rider_user_id=eq.${user.id}&select=*`,
  )
  const quote = quotes[0] as Json | undefined
  if (!quote) throw new Error('that ride is no longer available')
  const again = await quoteRequest(runtime, user, {
    pickup: { lat: quote.pickup_lat, lng: quote.pickup_lng, name: quote.pickup_label },
    dropoff: { lat: quote.dropoff_lat, lng: quote.dropoff_lng, name: quote.dropoff_label },
  })
  const match = again.options.find((option) => option.make === quote.make && option.model === quote.model && option.firstName === quote.first_name)
    ?? again.options[0]
  if (!match) throw new Error('that ride is no longer available')
  return { changed: match.totalCents !== Number(quote.total_cents), option: match }
}

function tripPayload(trip: Json, driver: Json | null, live: Json | null) {
  const status = String(trip.status ?? '')
  const leg = status === 'in_trip' ? 'on-trip' : 'to-pickup'
  return {
    id: trip.id,
    status,
    option: {
      id: trip.quote_id,
      totalCents: trip.quoted_total_cents,
      firstName: driver?.first_name ?? '',
      make: driver?.make ?? '',
      model: driver?.model ?? '',
      seats: 4,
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
    driverPhotoUrl: '',
    vehiclePhotoUrl: '',
    driverPhotoPath: driver?.driver_photo_path ?? '',
    vehiclePhotoPath: driver?.vehicle_photo_path ?? '',
    firstName: driver?.first_name ?? '',
    riderFirstName: trip.rider_first_name ?? '',
    make: driver?.make ?? '',
    model: driver?.model ?? '',
    color: driver?.color ?? '',
    leg,
    driver: live
      ? { lat: Number(live.latitude), lng: Number(live.longitude) }
      : { lat: Number(trip.pickup_lat), lng: Number(trip.pickup_lng) },
    driverStart: live
      ? { lat: Number(live.latitude), lng: Number(live.longitude) }
      : { lat: Number(trip.pickup_lat), lng: Number(trip.pickup_lng) },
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
      `/rest/v1/rider_trip_driver?trip_id=eq.${trip.id}&select=trip_id,first_name,make,model,color,plate,driver_photo_path,vehicle_photo_path`,
      { method: 'GET', token: user.token },
    )) as Json[]
    driver = rows[0] ?? null
  }
  const liveRows = (await rest(runtime, `/rest/v1/trip_live_driver?trip_id=eq.${trip.id}&select=latitude,longitude`, {
    method: 'GET',
    token: user.token,
  })) as Json[]
  return tripPayload(trip, driver, liveRows[0] ?? null)
}

async function settleTrip(runtime: RidesRuntime, trip: Json, charged: number, operatorFee: number) {
  if (charged < 1) return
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

async function completeTrip(runtime: RidesRuntime, user: AuthUser, tripId: string) {
  const rows = await select(runtime, `/rest/v1/booked_trips?id=eq.${tripId}&select=*`)
  const trip = rows[0] as Json | undefined
  if (!trip) throw new Error('ride not found')
  if (trip.rider_user_id !== user.id && trip.driver_user_id !== user.id) throw new Error('ride not found')
  if (trip.status === 'completed' && trip.receipt_id) {
    const receipts = await select(runtime, `/rest/v1/receipts?id=eq.${trip.receipt_id}&select=*`)
    return receipts[0]
  }
  if (trip.status !== 'in_trip' && trip.status !== 'rider_cancelled') {
    throw new Error('ride cannot be completed')
  }
  const quote = trip.locked_quote as Quote
  if (!quote || !quote.trip) throw new Error('locked quote is missing')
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
  const charged = Math.min(quotedTotal, settled.fareCents)
  const holdRelease = Math.max(0, quotedTotal - charged)
  const { driverLines, operatorLines } = receiptLines(settled.lines)
  const lineSum =
    driverLines.reduce((sum, line) => sum + line.amountCents, 0) +
    operatorLines.reduce((sum, line) => sum + line.amountCents, 0)
  if (lineSum !== quotedTotal - holdRelease) {
    throw new Error('settled receipt does not balance')
  }
  const receiptId = crypto.randomUUID()
  const driverShare = Math.max(0, split.driverCents)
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
      p_driver_lines: driverLines,
      p_operator_lines: operatorLines,
      p_car: trip.car_label,
    },
    '',
    true,
  )
  const fresh = (await select(runtime, `/rest/v1/booked_trips?id=eq.${tripId}&select=*`))[0] as Json
  await settleTrip(runtime, fresh, charged, operatorFee)
  const receipts = await select(runtime, `/rest/v1/receipts?id=eq.${receiptId}&select=*`)
  return receipts[0]
}

async function cancelTrip(runtime: RidesRuntime, user: AuthUser, tripId: string) {
  const trip = (await rpc(runtime, 'cancel_ride', { p_trip_id: tripId }, user.token)) as Json
  if (trip.status === 'rider_cancelled' && Number(trip.charged_cents) > 0) {
    await rpc(
      runtime,
      'complete_ride_record',
      {
        p_trip_id: tripId,
        p_receipt_id: crypto.randomUUID(),
        p_charged_cents: trip.quoted_total_cents,
        p_operator_fee_cents: trip.operator_fee_cents,
        p_driver_share_cents: trip.driver_share_cents,
        p_quoted_total_cents: trip.quoted_total_cents,
        p_hold_release_cents: 0,
        p_driver_lines: [{ label: 'Fare', amountCents: trip.driver_share_cents }],
        p_operator_lines: [{ label: 'Operator fee', amountCents: trip.operator_fee_cents, costType: 'Operator fee' }],
        p_car: trip.car_label,
      },
      '',
      true,
    )
    const fresh = (await select(runtime, `/rest/v1/booked_trips?id=eq.${tripId}&select=*`))[0] as Json
    await settleTrip(runtime, fresh, Number(trip.quoted_total_cents), Number(trip.operator_fee_cents))
    return { chargedCents: Number(trip.quoted_total_cents) }
  }
  return { chargedCents: 0 }
}

export async function handleRidesRequest(req: Request, runtime: RidesRuntime): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  try {
    const user = await requireUser(runtime, req)
    const body = req.method === 'GET' ? {} : ((await req.json()) as Json)
    const action = typeof body.action === 'string' ? body.action : new URL(req.url).searchParams.get('action') ?? ''

    if (action === 'settings') {
      const settings = (await rpc(runtime, 'ride_settings', {}, user.token)) as Json
      return json(200, {
        pilotMode: settings.pilot_mode === true,
        ledgerOnlySettlement: settings.ledger_only_settlement === true,
        declineGraceSeconds: settings.decline_grace_seconds,
      })
    }
    if (action === 'quote') return json(200, await quoteRequest(runtime, user, body))
    if (action === 'recheck') return json(200, await recheckQuote(runtime, user, body))
    if (action === 'book') {
      if (user.role !== 'rider') throw new Error('only a rider can book')
      await rpc(runtime, 'book_quoted_ride', { p_quote_id: text(body.quoteId, 'quote id') }, user.token)
      const trip = await readTrip(runtime, user)
      return json(200, { trip })
    }
    if (action === 'active') return json(200, { trip: await readTrip(runtime, user, typeof body.tripId === 'string' ? body.tripId : undefined) })
    if (action === 'offer') {
      const offer = await rpc(runtime, 'read_driver_offer', {}, user.token)
      const active = await readTrip(runtime, user)
      return json(200, { offer, trip: active })
    }
    if (action === 'accept') {
      await rpc(runtime, 'driver_accept_ride', { p_trip_id: text(body.tripId, 'trip id') }, user.token)
      return json(200, { trip: await readTrip(runtime, user) })
    }
    if (action === 'decline') {
      await rpc(runtime, 'driver_decline_ride', { p_trip_id: text(body.tripId, 'trip id') }, user.token)
      return json(200, { declined: true })
    }
    if (action === 'arrive') {
      await rpc(runtime, 'driver_mark_arrived', { p_trip_id: text(body.tripId, 'trip id') }, user.token)
      return json(200, { trip: await readTrip(runtime, user) })
    }
    if (action === 'start') {
      await rpc(runtime, 'start_ride', { p_trip_id: text(body.tripId, 'trip id') }, user.token)
      return json(200, { trip: await readTrip(runtime, user) })
    }
    if (action === 'complete') {
      const receipt = await completeTrip(runtime, user, text(body.tripId, 'trip id'))
      return json(200, { receipt })
    }
    if (action === 'cancel') return json(200, await cancelTrip(runtime, user, text(body.tripId, 'trip id')))
    if (action === 'riderPresence') {
      await rpc(
        runtime,
        'publish_rider_presence',
        { p_trip_id: text(body.tripId, 'trip id'), p_lat: num(body.lat, 'latitude'), p_lng: num(body.lng, 'longitude') },
        user.token,
      )
      return json(200, { ok: true })
    }
    if (action === 'simulate') {
      await rpc(
        runtime,
        'pilot_simulate_driver',
        { p_trip_id: text(body.tripId, 'trip id'), p_lat: num(body.lat, 'latitude'), p_lng: num(body.lng, 'longitude') },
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
