import { operator } from '../../../operator.config'
import { pointInRing, type LngLat } from '../../domain/geo'
import { matchPhotoUrls } from '../../domain/matchPhotos'
import { toRideOption, type RideCandidate } from '../../domain/match'
import { buildReceipt, chargedCents, type Receipt, type ReceiptLine } from '../../domain/receipt'
import { tripShareUrl } from '../../domain/share'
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
} from '../types'
import { pickupAreaRing } from './area'
import { drivers, type DriverRecord } from './drivers'
import { MockGeocoder } from './MockGeocoder'
import { MockRouter } from './MockRouter'
import { samplePickupPlace } from './places'
import { historyReceipts } from './receipts'
import {
  driverFareCents,
  operatorLinesFor,
  quoteDriver,
  routeBetween,
  type FareParts,
} from './quoteMath'

interface StoredQuote {
  driver: DriverRecord
  candidate: RideCandidate
  parts: FareParts
  pickup: Place
  dropoff: Place
  bumped: boolean
}

interface StoredTrip extends ActiveTrip {
  parts: FareParts
}

/**
 * In-memory stand-in for Supabase and the pricing engine.
 * Screens only see the RideService methods.
 */
export class MockRideService implements RideService {
  private readonly geocoder: Geocoder
  private readonly router: Router
  private readonly quotes = new Map<string, StoredQuote>()
  private readonly trips = new Map<string, StoredTrip>()
  private readonly receipts = new Map<string, Receipt>(historyReceipts.map((receipt) => [receipt.id, receipt]))
  private readonly ratings = new Map<string, Rating>()
  private readonly reports: { id: string; source: 'trip' | 'receipt'; details: string }[] = []
  private readonly shares = new Map<string, string>()
  private tripSerial = 1

  constructor(
    private readonly now: () => Date = () => new Date(),
    geocoder: Geocoder = new MockGeocoder(),
    router: Router = new MockRouter(),
  ) {
    this.geocoder = geocoder
    this.router = router
  }

  settings(): ServiceSettings {
    return {
      standbyWindowSeconds: operator.service.standbyWindowSeconds,
      maxPickupMinutes: operator.service.maxPickupMinutes,
      reviewsBeforeRated: operator.service.reviewsBeforeRated,
      tipsEnabled: operator.service.tipsEnabled,
      timezone: operator.service.timezone,
      areaName: 'San Diego',
    }
  }

  pickupArea(): LngLat[] | null {
    return pickupAreaRing
  }

  containsPickup(point: LngLat): boolean {
    const area = this.pickupArea()
    if (!area) return true
    return pointInRing(point, area)
  }

  sampleCurrentLocation(): Place {
    return samplePickupPlace
  }

  search(query: string, options?: import('../types').GeocodeOptions): Promise<Place[]> {
    return this.geocoder.search(query, options)
  }

  reverse(point: LngLat, options?: import('../types').GeocodeOptions): Promise<Place> {
    return this.geocoder.reverse(point, options)
  }

  route(from: LngLat, to: LngLat): Promise<RouteEstimate> {
    return this.router.route(from, to)
  }

  async openRequest(input: {
    pickup: Place
    dropoff: Place
    now: Date
    stops?: Place[]
  }): Promise<{
    askedCount: number
    options: RideCandidate[]
    route: LngLat[]
  }> {
    const hops = [input.pickup, ...(input.stops ?? []), input.dropoff]
    let meters = 0
    const polyline: LngLat[] = []
    for (let index = 1; index < hops.length; index += 1) {
      const from = hops[index - 1]
      const to = hops[index]
      if (!from || !to) continue
      const leg = await this.router.route(from, to)
      meters += leg.meters
      polyline.push(...(index === 1 ? leg.polyline : leg.polyline.slice(1)))
    }
    if (polyline.length < 2) throw new Error('The road route could not be drawn. Try again.')
    const options: RideCandidate[] = []
    let asked = 0
    for (const driver of drivers) {
      const quoted = quoteDriver(driver, input.pickup, input.dropoff, meters, input.now)
      this.quotes.set(driver.id, {
        driver,
        candidate: quoted.candidate,
        parts: quoted.parts,
        pickup: input.pickup,
        dropoff: input.dropoff,
        bumped: false,
      })
      options.push(quoted.candidate)
      if (driver.standby && quoted.candidate.minutesUntilPickup <= 20) asked += 1
    }
    options.sort((a, b) => a.totalCents - b.totalCents)
    return { askedCount: asked, options, route: polyline }
  }

  recheck(id: string, _now: Date): Promise<{ changed: boolean; option: RideCandidate }> {
    const stored = this.quotes.get(id)
    if (!stored) return Promise.reject(new Error('That ride is no longer available.'))
    if (stored.driver.priceBumpCents > 0 && !stored.bumped) {
      const bumped: RideCandidate = {
        ...stored.candidate,
        totalCents: stored.candidate.totalCents + stored.driver.priceBumpCents,
        driverShareCents: (stored.candidate.driverShareCents ?? stored.candidate.totalCents) + stored.driver.priceBumpCents,
      }
      stored.bumped = true
      stored.candidate = bumped
      return Promise.resolve({ changed: true, option: bumped })
    }
    return Promise.resolve({ changed: false, option: stored.candidate })
  }

  book(id: string, _now: Date): Promise<ActiveTrip> {
    const stored = this.quotes.get(id)
    if (!stored) return Promise.reject(new Error('That ride is no longer available.'))
    const idNumber = this.tripSerial
    this.tripSerial += 1
    const trip: StoredTrip = {
      id: `live-${idNumber}`,
      option: toRideOption(stored.candidate),
      plate: stored.driver.plate,
      vehicleKind: stored.candidate.vehicleKind,
      fleetId: stored.candidate.fleetId ?? null,
      fleetName: stored.candidate.fleetName ?? null,
      ...matchPhotoUrls(stored.driver),
      leg: 'to-pickup',
      driver: { lng: stored.driver.lng, lat: stored.driver.lat },
      driverStart: { lng: stored.driver.lng, lat: stored.driver.lat },
      pickupPoint: { lng: stored.pickup.lng, lat: stored.pickup.lat },
      dropoffPoint: { lng: stored.dropoff.lng, lat: stored.dropoff.lat },
      pickupLabel: stored.pickup.name,
      dropoffLabel: stored.dropoff.name,
      parts: stored.parts,
    }
    this.trips.set(trip.id, trip)
    return Promise.resolve(trip)
  }

  cancel(tripId: string): Promise<{ chargedCents: number }> {
    const trip = this.trips.get(tripId)
    if (!trip) return Promise.resolve({ chargedCents: 0 })
    if (trip.leg === 'to-pickup') {
      this.trips.delete(tripId)
      return Promise.resolve({ chargedCents: 0 })
    }
    const receipt = this.receiptFrom(trip, this.now(), 0)
    this.receipts.set(receipt.id, receipt)
    this.trips.delete(tripId)
    return Promise.resolve({ chargedCents: chargedCents(receipt) })
  }

  enterCar(tripId: string): Promise<ActiveTrip> {
    const trip = this.trips.get(tripId)
    if (!trip) return Promise.reject(new Error('No active ride.'))
    trip.leg = 'on-trip'
    trip.driver = { ...trip.pickupPoint }
    return Promise.resolve(trip)
  }

  complete(tripId: string, now: Date): Promise<Receipt> {
    const trip = this.trips.get(tripId)
    if (!trip) return Promise.reject(new Error('No active ride.'))
    const earned = Math.floor(trip.parts.returnCents * 25 / 100)
    const release = trip.parts.returnCents - earned
    const receipt = this.receiptFrom(trip, now, release, earned)
    this.receipts.set(receipt.id, receipt)
    this.trips.delete(tripId)
    return Promise.resolve(receipt)
  }

  history(): HistoryItem[] {
    return [...this.receipts.values()]
      .map((receipt) => ({
        id: receipt.id,
        completedAt: receipt.completedAt,
        pickupLabel: receipt.pickupLabel,
        dropoffLabel: receipt.dropoffLabel,
        car: receipt.car,
        chargedCents: chargedCents(receipt),
      }))
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
  }

  receipt(id: string): Receipt | null {
    return this.receipts.get(id) ?? null
  }

  saveRating(rating: Rating): void {
    if (rating.stars < 1 || rating.stars > 5) {
      throw new Error('A rating is 1 to 5 stars.')
    }
    this.ratings.set(rating.rideId, rating)
  }

  rating(rideId: string): Rating | null {
    return this.ratings.get(rideId) ?? null
  }

  shareTrip(tripId: string): { url: string; token: string } {
    const token = `share-${tripId}`
    this.shares.set(token, tripId)
    return { token, url: tripShareUrl(operator.domain, token) }
  }

  applyTip(receiptId: string, tipCents: number): Receipt | null {
    const receipt = this.receipts.get(receiptId)
    if (!receipt || tipCents <= 0) return receipt ?? null
    const next = buildReceipt({ ...receipt, tipCents })
    this.receipts.set(receiptId, next)
    return next
  }

  reportSafety(report: { id: string; source: 'trip' | 'receipt'; details: string }): void {
    this.reports.push(report)
  }

  tripByToken(token: string): SharedTrip | null {
    if (!token) return null
    const tripId = this.shares.get(token)
    const trip = tripId ? this.trips.get(tripId) : undefined
    if (trip) return this.toShared(token, trip)
    const sample = [...this.trips.values()][0]
    if (sample) return this.toShared(token, sample)
    return this.sampleShared(token)
  }

  /** Mock links survive a reload by showing a sample trip. A real backend looks the token up. */
  private sampleShared(token: string): SharedTrip {
    const pickup = samplePickupPlace
    const dropoff = { id: 'balboa', name: 'Balboa Park', subtitle: 'San Diego', lng: -117.1538, lat: 32.7312 }
    const driver = drivers[0]
    const routed = routeBetween(pickup, dropoff)
    const quoted = quoteDriver(driver, pickup, dropoff, routed.meters, this.now())
    return {
      token,
      car: `${driver.make} ${driver.model}`,
      plate: driver.plate,
      leg: 'to-pickup',
      driver: { lng: driver.lng, lat: driver.lat },
      pickup: { lng: pickup.lng, lat: pickup.lat },
      dropoff: { lng: dropoff.lng, lat: dropoff.lat },
      pickupLabel: pickup.name,
      dropoffLabel: dropoff.name,
      option: quoted.candidate,
    }
  }

  private toShared(token: string, trip: StoredTrip): SharedTrip {
    return {
      token,
      car: `${trip.option.make} ${trip.option.model}`,
      plate: trip.plate,
      leg: trip.leg,
      driver: trip.driver,
      pickup: trip.pickupPoint,
      dropoff: trip.dropoffPoint,
      pickupLabel: trip.pickupLabel,
      dropoffLabel: trip.dropoffLabel,
      option: trip.option,
    }
  }

  private receiptFrom(trip: StoredTrip, now: Date, release: number, earned = trip.parts.returnCents): Receipt {
    const bump = Math.max(0, trip.option.totalCents - driverFareCents(trip.parts))
    const driverLines: ReceiptLine[] = [
      { label: 'Per-minute', amountCents: trip.parts.perMinuteCents + bump },
      { label: 'Per-mile', amountCents: trip.parts.perMileCents },
      { label: 'Pickup drive', amountCents: trip.parts.pickupCents },
    ]
    if (earned > 0) driverLines.push({ label: 'Return charge earned', amountCents: earned })
    if (trip.parts.highDemandCents > 0) {
      driverLines.push({ label: 'High-demand adjustment', amountCents: trip.parts.highDemandCents })
    }
    const operatorLines = operatorLinesFor(trip.parts.pickupMilli, trip.parts.tripMilli, driverFareCents(trip.parts))
    const quoted =
      driverFareCents(trip.parts) + bump + operatorLines.reduce((sum, line) => sum + line.amountCents, 0)
    return buildReceipt({
      id: `receipt-${trip.id}`,
      completedAt: now.toISOString(),
      pickupLabel: trip.pickupLabel,
      dropoffLabel: trip.dropoffLabel,
      car: `${trip.option.make} ${trip.option.model}`,
      quotedTotalCents: quoted,
      holdReleaseCents: release,
      tipCents: 0,
      driverLines,
      operatorLines,
    })
  }
}
