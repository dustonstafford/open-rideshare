import type { RouteLeg } from '../maps/contract'
import type { LngLat } from '../domain/geo'
import type { RideCandidate, RideOption } from '../domain/match'
import type { Receipt } from '../domain/receipt'
import type { TripLeg } from '../domain/locationSharing'

export interface Place extends LngLat {
  id: string
  name: string
  subtitle: string
}

export interface GeocodeOptions {
  near?: LngLat
  signal?: AbortSignal
}

/** @deprecated Use RouteLeg. Kept as the name RideService already publishes. */
export type RouteEstimate = RouteLeg

export interface ServiceSettings {
  standbyWindowSeconds: number
  maxPickupMinutes: number
  reviewsBeforeRated: number
  tipsEnabled: boolean
  timezone: string
  areaName: string
}

export interface ActiveTrip {
  id: string
  option: RideOption
  plate: string
  vehicleKind?: 'human' | 'autonomous'
  fleetId?: string | null
  fleetName?: string | null
  /** Shown after a human match. Not on the fare list. */
  driverPhotoUrl: string
  /** Shown after a human match, with the plate. Not on the fare list. */
  vehiclePhotoUrl: string
  leg: TripLeg
  /** Live trip status. Demo trips may leave this unset. */
  status?: string
  /** Null when no current fix is shared. The map does not invent a pickup point. */
  driver: LngLat | null
  driverStart: LngLat | null
  pickupPoint: LngLat
  dropoffPoint: LngLat
  pickupLabel: string
  dropoffLabel: string
  /** Present once the driver is at the pickup pin and the wait clock is running. */
  pickupWait?: PickupWaitView
}

/** What the rider and the driver see while waiting at the pickup pin. */
export interface PickupWaitView {
  graceSeconds: number
  elapsedSeconds: number
  perMinuteMicrocents: number
  maxExtraMinutes: number
  purchasedExtraMinutes: number
  riderNoShowWaitSeconds: number
  role: 'rider' | 'driver'
  notice?: string | null
  sheetOpen?: boolean
}

export interface HistoryItem {
  id: string
  completedAt: string
  pickupLabel: string
  dropoffLabel: string
  car: string
  chargedCents: number
}

export interface Rating {
  rideId: string
  stars: number
  note: string
}

export interface SharedTrip {
  token: string
  car: string
  plate: string
  leg: TripLeg
  driver: LngLat | null
  pickup: LngLat
  dropoff: LngLat
  pickupLabel: string
  dropoffLabel: string
  option: RideOption
}

/**
 * Data boundary for the rider app. Supabase replaces MockRideService.
 * Quote internals stay behind this interface so a pricing engine can replace them.
 */
export interface RideService {
  settings(): ServiceSettings
  pickupArea(): LngLat[] | null
  containsPickup(point: LngLat): boolean
  sampleCurrentLocation(): Place
  search(query: string, options?: GeocodeOptions): Promise<Place[]>
  reverse(point: LngLat, options?: GeocodeOptions): Promise<Place>
  route(from: LngLat, to: LngLat): Promise<RouteEstimate>
  openRequest(input: {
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
  }>
  recheck(id: string, now: Date): Promise<{ changed: boolean; option: RideCandidate }>
  book(id: string, now: Date): Promise<ActiveTrip>
  cancel(tripId: string): Promise<{ chargedCents: number }>
  enterCar(tripId: string): Promise<ActiveTrip>
  complete(tripId: string, now: Date): Promise<Receipt>
  history(): HistoryItem[]
  receipt(id: string): Receipt | null
  saveRating(rating: Rating): void
  rating(rideId: string): Rating | null
  shareTrip(tripId: string): { url: string; token: string }
  tripByToken(token: string): SharedTrip | null
  applyTip(receiptId: string, tipCents: number): Receipt | null
  reportSafety(report: { id: string; source: 'trip' | 'receipt'; details: string }): void
  /** Live trips poll the matched driver's current point. Demo trips omit this. */
  refreshTrip?(tripId: string): Promise<ActiveTrip | null>
  publishRiderPoint?(tripId: string, point: LngLat): Promise<void>
  /** Live trips can refresh when the server publishes a status change. */
  subscribeTrip?(tripId: string, onChange: () => void): () => void
}

/**
 * Geocoder boundary. Photon is the default. Pelias is the second adapter.
 * Screens call this interface. They do not name a provider.
 */
export interface Geocoder {
  search(query: string, options?: GeocodeOptions): Promise<Place[]>
  reverse(point: LngLat, options?: GeocodeOptions): Promise<Place>
}

/** Routing boundary. Valhalla is the default. OSRM is the second adapter. */
export interface Router {
  route(from: LngLat, to: LngLat): Promise<RouteEstimate>
}
