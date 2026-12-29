import { operator } from '../../operator.config'
import type { BackendConfig } from '../backend/config'
import { supabaseClient } from '../backend/supabase/client'
import { ridesActionWithKey, subscribeTripStatus, type LiveTripPayload } from '../backend/supabase/rides'
import type { LngLat } from '../domain/geo'
import { photoPlaceholderUrl } from '../domain/matchPhotos'
import type { RideCandidate } from '../domain/match'
import { buildReceipt, type Receipt } from '../domain/receipt'
import { tripShareUrl } from '../domain/share'
import { samplePickupPlace } from './mock/places'
import type {
  ActiveTrip,
  Geocoder,
  HistoryItem,
  Place,
  Rating,
  RideService,
  RouteEstimate,
  Router,
  ServiceSettings,
  SharedTrip,
} from './types'

function asCandidate(row: Record<string, unknown>): RideCandidate {
  return {
    id: String(row.id),
    totalCents: Number(row.totalCents),
    firstName: String(row.firstName ?? ''),
    make: String(row.make ?? ''),
    model: String(row.model ?? ''),
    seats: Number(row.seats ?? 0),
    rating: Number(row.rating ?? 0),
    reviewCount: Number(row.reviewCount ?? 0),
    minutesUntilPickup: Number(row.minutesUntilPickup ?? 1),
    pickupAt: String(row.pickupAt ?? ''),
    rideMinutes: Number(row.rideMinutes ?? 1),
    dropoffAt: String(row.dropoffAt ?? ''),
    pickupGraceMinutes: Number(row.pickupGraceMinutes ?? 2),
    operatorChecks: { backgroundCheckOnFile: false, vehicleInspectionOnFile: false },
    operatorFeeCents: Number(row.operatorFeeCents ?? 0),
    driverShareCents: Number(row.driverShareCents ?? 0),
    vehicleKind: row.vehicleKind === 'autonomous' ? 'autonomous' : 'human',
    wheelchairAccessible: row.wheelchairAccessible === true,
    wavVerified: row.wavVerified === true,
    carriesFoldingWheelchair: row.carriesFoldingWheelchair === true,
  }
}

function asTrip(payload: LiveTripPayload): ActiveTrip {
  const option = asCandidate(payload.option)
  const driverPhotoUrl = payload.driverPhotoUrl || photoPlaceholderUrl('Photo unavailable')
  const vehiclePhotoUrl = payload.vehiclePhotoUrl || photoPlaceholderUrl('Vehicle photo unavailable')
  return {
    id: payload.id,
    option,
    plate: payload.plate,
    vehicleKind: option.vehicleKind,
    driverPhotoUrl,
    vehiclePhotoUrl,
    leg: payload.leg,
    status: payload.status,
    driver: payload.driver,
    driverStart: payload.driverStart,
    pickupPoint: payload.pickupPoint,
    dropoffPoint: payload.dropoffPoint,
    pickupLabel: payload.pickupLabel,
    dropoffLabel: payload.dropoffLabel,
  }
}

function asReceipt(row: Record<string, unknown>): Receipt {
  return buildReceipt({
    id: String(row.id),
    completedAt: String(row.completed_at),
    pickupLabel: String(row.pickup_label),
    dropoffLabel: String(row.dropoff_label),
    car: String(row.car),
    quotedTotalCents: Number(row.quoted_total_cents),
    holdReleaseCents: Number(row.hold_release_cents ?? 0),
    tipCents: Number(row.tip_cents ?? 0),
    driverLines: Array.isArray(row.driver_lines) ? (row.driver_lines as Receipt['driverLines']) : [],
    operatorLines: Array.isArray(row.operator_lines) ? (row.operator_lines as Receipt['operatorLines']) : [],
    approximateRouting: row.approximate_routing === true,
  })
}

/** Live RideService. Quotes, states, and money come from the rides function. */
export class SupabaseRideService implements RideService {
  readonly live = true
  private readonly receipts = new Map<string, Receipt>()
  private readonly ratings = new Map<string, Rating>()

  constructor(
    private readonly config: BackendConfig,
    private readonly geocoder: Geocoder,
    private readonly router: Router,
  ) {}

  private call<T>(action: string, body: Record<string, unknown> = {}) {
    return ridesActionWithKey<T>(supabaseClient(this.config), this.config, action, body)
  }

  settings(): ServiceSettings {
    return {
      standbyWindowSeconds: operator.service.standbyWindowSeconds,
      maxPickupMinutes: operator.service.maxPickupMinutes,
      reviewsBeforeRated: operator.service.reviewsBeforeRated,
      tipsEnabled: operator.service.tipsEnabled,
      timezone: operator.service.timezone,
      areaName: operator.serviceArea.name.trim(),
    }
  }

  pickupArea(): LngLat[] | null {
    return null
  }

  containsPickup(_point: LngLat): boolean {
    return true
  }

  sampleCurrentLocation(): Place {
    return samplePickupPlace
  }

  search(query: string, options?: import('./types').GeocodeOptions): Promise<Place[]> {
    return this.geocoder.search(query, options)
  }

  reverse(point: LngLat, options?: import('./types').GeocodeOptions): Promise<Place> {
    return this.geocoder.reverse(point, options)
  }

  route(from: LngLat, to: LngLat): Promise<RouteEstimate> {
    return this.router.route(from, to)
  }

  async openRequest(input: {
    pickup: Place
    dropoff: Place
    now: Date
    filters?: import('../domain/match').RideListFilters
    pet?: boolean
    stops?: Place[]
  }): Promise<{
    askedCount: number
    options: RideCandidate[]
    approximateRouting?: boolean
    route?: LngLat[]
  }> {
    const result = await this.call<{
      askedCount: number
      options: Record<string, unknown>[]
      approximateRouting?: boolean
      route?: { lat: number; lng: number }[]
    }>('quote', {
      pickup: input.pickup,
      dropoff: input.dropoff,
      filters: input.filters,
      pet: input.pet === true,
      stops: input.stops ?? [],
    })
    const route = Array.isArray(result.route)
      ? result.route
          .filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lng))
          .map((point) => ({ lat: point.lat, lng: point.lng }))
      : undefined
    return {
      askedCount: result.askedCount,
      options: result.options.map(asCandidate),
      approximateRouting: result.approximateRouting === true,
      route,
    }
  }

  async recheck(id: string, _now: Date): Promise<{ changed: boolean; option: RideCandidate }> {
    const result = await this.call<{ changed: boolean; option: Record<string, unknown> }>('recheck', { quoteId: id })
    return { changed: result.changed, option: asCandidate(result.option) }
  }

  async book(id: string, _now: Date): Promise<ActiveTrip> {
    const result = await this.call<{ trip: LiveTripPayload | null }>('book', { quoteId: id })
    if (!result.trip) throw new Error('That ride is no longer available.')
    return asTrip(result.trip)
  }

  async refreshTrip(tripId: string): Promise<ActiveTrip | null> {
    const result = await this.call<{ trip: LiveTripPayload | null }>('active', { tripId })
    return result.trip ? asTrip(result.trip) : null
  }

  async cancel(tripId: string): Promise<{ chargedCents: number }> {
    return this.call('cancel', { tripId })
  }

  async enterCar(tripId: string): Promise<ActiveTrip> {
    const result = await this.call<{ trip: LiveTripPayload | null }>('start', { tripId })
    if (!result.trip) throw new Error('No active ride.')
    return asTrip(result.trip)
  }

  async complete(tripId: string, _now: Date): Promise<Receipt> {
    const result = await this.call<{ receipt: Record<string, unknown> }>('complete', { tripId })
    const receipt = asReceipt(result.receipt)
    this.receipts.set(receipt.id, receipt)
    return receipt
  }

  history(): HistoryItem[] {
    return [...this.receipts.values()].map((receipt) => ({
      id: receipt.id,
      completedAt: receipt.completedAt,
      pickupLabel: receipt.pickupLabel,
      dropoffLabel: receipt.dropoffLabel,
      car: receipt.car,
      chargedCents: receipt.quotedTotalCents - receipt.holdReleaseCents + receipt.tipCents,
    }))
  }

  receipt(id: string): Receipt | null {
    return this.receipts.get(id) ?? null
  }

  saveRating(rating: Rating): void {
    if (rating.stars < 1 || rating.stars > 5) throw new Error('A rating is 1 to 5 stars.')
    this.ratings.set(rating.rideId, rating)
  }

  rating(rideId: string): Rating | null {
    return this.ratings.get(rideId) ?? null
  }

  shareTrip(tripId: string): { url: string; token: string } {
    const token = `share-${tripId}`
    return { token, url: tripShareUrl(operator.domain, token) }
  }

  tripByToken(_token: string): SharedTrip | null {
    return null
  }

  applyTip(receiptId: string, tipCents: number): Receipt | null {
    const receipt = this.receipts.get(receiptId)
    if (!receipt || tipCents <= 0) return receipt ?? null
    const next = buildReceipt({ ...receipt, tipCents })
    this.receipts.set(receiptId, next)
    return next
  }

  reportSafety(_report: { id: string; source: 'trip' | 'receipt'; details: string }): void {}

  async publishRiderPoint(tripId: string, point: LngLat): Promise<void> {
    await this.call('riderPresence', { tripId, lat: point.lat, lng: point.lng })
  }

  subscribeTrip(tripId: string, onChange: () => void): () => void {
    return subscribeTripStatus(supabaseClient(this.config), tripId, onChange)
  }
}
