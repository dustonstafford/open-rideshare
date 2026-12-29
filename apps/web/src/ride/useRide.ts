import { useEffect, useMemo, useRef, useState } from 'react'
import { createRideService } from '../data/createRideService'
import type { ActiveTrip, Place, RideService, ServiceSettings, SharedTrip } from '../data/types'
import { cameras } from '../data/mock/area'
import { samplePickupPlace } from '../data/mock/places'
import { demoMode } from '../demo/preview'
import type { LngLat } from '../domain/geo'
import { defaultFilters, listRides, type RideCandidate, type RideListFilters, type RideOption } from '../domain/match'
import { keepFareOrder } from './refresh'
import { agreeToDriverlessRide, consentBlocksBooking, type DriverlessConsent } from '../domain/driverlessConsent'
import type { LaunchParams } from '../platform/launch'
import { getCurrentPosition, watchPosition } from '../platform'

export type RidePhase = 'home' | 'pickup' | 'dropoff' | 'request' | 'reprice' | 'booked'
export type SearchStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error'

interface RideState {
  phase: RidePhase
  pickup: Place | null
  dropoff: Place | null
  stops: Place[]
  draft: Place | null
  draftReady: boolean
  route: LngLat[]
  filters: RideListFilters
  pool: RideCandidate[]
  selectedId: string | null
  askedCount: number
  standbyEndsAt: number | null
  remainingSeconds: number
  trip: ActiveTrip | null
  riderPoint: LngLat | null
  driverPoint: LngLat | null
  reprice: RideOption | null
  notice: string | null
  query: string
  results: Place[]
  searchStatus: SearchStatus
  shareUrl: string | null
  shared: SharedTrip | null
  driverlessConsent: DriverlessConsent | null
  consentForId: string | null
  locating: boolean
  offerSamplePickup: boolean
}

function blank(settings: ServiceSettings): RideState {
  return {
    phase: 'home',
    pickup: null,
    dropoff: null,
    stops: [],
    draft: null,
    draftReady: false,
    route: [],
    filters: defaultFilters({
      maxPickupMinutes: settings.maxPickupMinutes,
      reviewsBeforeRated: settings.reviewsBeforeRated,
    }),
    pool: [],
    selectedId: null,
    askedCount: 0,
    standbyEndsAt: null,
    remainingSeconds: 0,
    trip: null,
    riderPoint: null,
    driverPoint: null,
    reprice: null,
    notice: null,
    query: '',
    results: [],
    searchStatus: 'idle',
    shareUrl: null,
    shared: null,
    driverlessConsent: null,
    consentForId: null,
    locating: false,
    offerSamplePickup: false,
  }
}

function demoClock(freeze: boolean): Date {
  return freeze ? new Date('2026-12-08T16:17:00.000Z') : new Date()
}

function readablePlace(place: Place, fallbackName: string): Place {
  const name = place.name.trim()
  if (!name || name.toLowerCase() === 'current location') {
    return { ...place, name: place.subtitle.trim() || fallbackName }
  }
  return place
}

export function useRide(launch: LaunchParams) {
  const service = useRef<RideService>(createRideService()).current
  const settings = useMemo(() => service.settings(), [service])
  const [state, setState] = useState<RideState>(() => blank(settings))
  const [ready, setReady] = useState(false)
  const stateRef = useRef(state)
  stateRef.current = state
  const moveSerial = useRef(0)
  const searchSerial = useRef(0)
  const bookingRef = useRef(false)
  const refreshingRef = useRef(false)

  const hydratedLaunch = useRef<string | null>(null)
  useEffect(() => {
    const key = JSON.stringify(launch)
    if (hydratedLaunch.current === key) return
    let cancel = false
    void hydrate(service, launch).then((next) => {
      if (cancel) return
      hydratedLaunch.current = key
      setState((current) => {
        if (!ready || launch.screen || launch.freeze || launch.trip || launch.handoff) return next
        if (current.pickup || current.dropoff || current.phase !== 'home') return current
        return next
      })
      setReady(true)
    })
    return () => {
      cancel = true
    }
  }, [launch, ready, service])

  const filterKey = JSON.stringify(state.filters)
  useEffect(() => {
    setState((current) => {
      if (current.pool.length === 0) return current
      if (current.selectedId && listRides(current.pool, current.filters).some((option) => option.id === current.selectedId)) {
        return current
      }
      const top = listRides(current.pool, current.filters)[0]?.id ?? null
      if (top === current.selectedId) return current
      return { ...current, selectedId: top }
    })
  }, [filterKey])

  const locatedOnce = useRef(false)
  useEffect(() => {
    if (!ready || launch.freeze || launch.screen || locatedOnce.current) return
    if (stateRef.current.pickup) return
    locatedOnce.current = true
    void locateDevicePickup()
    // Locate once after the first hydrate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launch.freeze, launch.screen, ready])

  useEffect(() => {
    if (state.phase !== 'pickup' && state.phase !== 'dropoff') return
    if (state.draftReady && state.draft && state.query === state.draft.name) return
    const query = state.query.trim()
    if (query.length === 0) {
      setState((current) => ({ ...current, results: [], searchStatus: 'idle' }))
      return
    }
    const serial = ++searchSerial.current
    const controller = new AbortController()
    setState((current) => ({ ...current, searchStatus: 'loading' }))
    const timer = window.setTimeout(() => {
      const near = stateRef.current.pickup ?? stateRef.current.draft ?? undefined
      void service
        .search(query, { near: near ?? undefined, signal: controller.signal })
        .then((results) => {
          if (serial !== searchSerial.current) return
          setState((current) => ({
            ...current,
            results,
            searchStatus: results.length === 0 ? 'empty' : 'ready',
          }))
        })
        .catch((caught: unknown) => {
          if (serial !== searchSerial.current) return
          if (caught instanceof DOMException && caught.name === 'AbortError') return
          setState((current) => ({ ...current, results: [], searchStatus: 'error' }))
        })
    }, 280)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [service, state.draft, state.draftReady, state.phase, state.query])

  useEffect(() => {
    if (!ready || state.trip?.leg !== 'to-pickup' || launch.freeze) return
    return watchPosition((point) => {
      setState((current) => (current.trip?.leg === 'to-pickup' ? { ...current, riderPoint: point } : current))
      const tripId = stateRef.current.trip?.id
      if (tripId && service.publishRiderPoint) void service.publishRiderPoint(tripId, point).catch(() => undefined)
    })
  }, [launch.freeze, ready, service, state.trip?.leg])

  useEffect(() => {
    if (!state.trip || launch.freeze) return
    if (service.refreshTrip) {
      const tripId = state.trip.id
      const tick = () => {
        void service.refreshTrip?.(tripId).then((trip) => {
          if (!trip) {
            setState((current) =>
              current.trip?.id === tripId
                ? { ...current, notice: 'This ride is no longer active.', phase: 'home', trip: null, driverPoint: null }
                : current,
            )
            return
          }
          setState((current) =>
            current.trip?.id === tripId
              ? { ...current, trip, driverPoint: trip.leg === 'to-pickup' ? trip.driver : null }
              : current,
          )
        })
      }
      tick()
      const stop = service.subscribeTrip?.(tripId, tick)
      const id = window.setInterval(tick, 10000)
      return () => {
        stop?.()
        window.clearInterval(id)
      }
    }
    const target = state.trip.leg === 'to-pickup' ? state.trip.pickupPoint : state.trip.dropoffPoint
    const id = window.setInterval(() => {
      setState((current) => {
        if (!current.driverPoint) return current
        return {
          ...current,
          driverPoint: {
            lng: current.driverPoint.lng + (target.lng - current.driverPoint.lng) * 0.08,
            lat: current.driverPoint.lat + (target.lat - current.driverPoint.lat) * 0.08,
          },
        }
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [launch.freeze, service, state.trip])

  useEffect(() => {
    if (state.phase !== 'request' || launch.freeze) return
    const refresh = () => {
      if (document.hidden || bookingRef.current || refreshingRef.current) return
      const current = stateRef.current
      if (current.phase !== 'request' || !current.pickup || !current.dropoff) return
      refreshingRef.current = true
      void service
        .openRequest({
          pickup: current.pickup,
          dropoff: current.dropoff,
          now: new Date(),
          filters: current.filters,
          stops: current.stops,
        })
        .then((opened) => {
          if (bookingRef.current) return
          setState((next) => {
            if (next.phase !== 'request') return next
            const pool = keepFareOrder(next.pool, opened.options)
            const selectedStill = pool.some((option) => option.id === next.selectedId)
            return {
              ...next,
              pool,
              askedCount: opened.askedCount,
              selectedId: selectedStill
                ? next.selectedId
                : (listRides(pool, next.filters)[0]?.id ?? null),
            }
          })
        })
        .catch(() => undefined)
        .finally(() => {
          refreshingRef.current = false
        })
    }
    const id = window.setInterval(refresh, 30_000)
    const onVisible = () => {
      if (!document.hidden) refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [launch.freeze, service, state.phase])

  const list = listRides(state.pool, state.filters)
  const standbyActive = false
  const blockedMessage =
    state.phase === 'pickup' && state.draftReady && state.draft && !service.containsPickup(state.draft)
      ? 'This pickup is outside the service area. Move the pin inside the highlighted area. Drop-offs can be anywhere.'
      : null

  const camera = useMemo(() => {
    if (state.shared) return { center: state.shared.driver ?? state.shared.pickup, zoom: 13 }
    if (state.phase === 'dropoff') {
      const center = state.dropoff ?? state.pickup ?? { lng: cameras.lakeMurray.lng, lat: cameras.lakeMurray.lat }
      return { center, zoom: cameras.lakeMurray.zoom }
    }
    if (state.phase === 'pickup') {
      const center = state.pickup ?? { lng: cameras.littleItaly.lng, lat: cameras.littleItaly.lat }
      return { center, zoom: cameras.littleItaly.zoom }
    }
    if (state.pickup) return { center: state.pickup, zoom: 13.2 }
    return { center: { lng: cameras.city.lng, lat: cameras.city.lat }, zoom: cameras.city.zoom }
  }, [state.dropoff, state.phase, state.pickup, state.shared])

  async function locateDevicePickup() {
    setState((current) => ({ ...current, locating: true, offerSamplePickup: false }))
    const point = await getCurrentPosition()
    if (!point) {
      setState((current) => ({
        ...current,
        locating: false,
        pickup: current.pickup,
        offerSamplePickup: demoMode,
        notice: demoMode
          ? 'Location is off or unavailable. Enter a pickup, or use the sample San Diego area.'
          : 'Location is off or unavailable. Enter a pickup address.',
      }))
      return
    }
    try {
      const place = await service.reverse(point)
      const address = [place.name, place.subtitle].filter((part) => part && part.toLowerCase() !== 'current location').join(', ')
      const located = {
        ...place,
        lng: point.lng,
        lat: point.lat,
        name: 'Current location',
        subtitle: address || `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`,
      }
      if (demoMode && !service.containsPickup(located)) {
        setState((current) => ({
          ...current,
          locating: false,
          pickup: located,
          offerSamplePickup: true,
          notice: 'This pickup is outside the demo San Diego area. Use the sample San Diego pickup, or enter a pickup inside the highlighted area.',
        }))
        return
      }
      setState((current) => ({
        ...current,
        locating: false,
        pickup: located,
        offerSamplePickup: false,
        notice: current.notice,
      }))
    } catch {
      setState((current) => ({
        ...current,
        locating: false,
        pickup: {
          id: `device-${point.lat.toFixed(4)}-${point.lng.toFixed(4)}`,
          name: 'Current location',
          subtitle: `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`,
          lng: point.lng,
          lat: point.lat,
        },
        notice: 'Could not look up the address for this location. You can still use this pin or enter a pickup.',
      }))
    }
  }

  async function beginRequest(pickup: Place, dropoff: Place, keepSelection = false) {
    const now = new Date()
    const opened = await service.openRequest({
      pickup,
      dropoff,
      now,
      filters: stateRef.current.filters,
      stops: stateRef.current.stops,
    })
    let route = opened.route ?? []
    if (route.length < 2) {
      const drawn = await service.route(pickup, dropoff)
      route = drawn.polyline
    }
    if (route.length < 2) throw new Error('The road route could not be drawn. Try again.')
    const filters = stateRef.current.filters
    const ranked = listRides(opened.options, filters)
    setState((current) => {
      const selectedStill = keepSelection && current.selectedId && ranked.some((option) => option.id === current.selectedId)
      return {
        ...current,
        phase: 'request',
        pickup,
        dropoff,
        route,
        pool: opened.options,
        askedCount: opened.askedCount,
        selectedId: selectedStill ? current.selectedId : (ranked[0]?.id ?? null),
        standbyEndsAt: null,
        remainingSeconds: 0,
        draft: null,
        draftReady: false,
        query: '',
        results: [],
        searchStatus: 'idle',
        reprice: null,
        notice: opened.approximateRouting
          ? 'Approximate pilot routing is on. Times and fares use straight-line estimates, not a road route.'
          : opened.askedCount > 0
            ? null
            : current.notice,
      }
    })
  }

  async function lockIfConsented(option: { id: string; vehicleKind?: 'human' | 'autonomous' }) {
    if (consentBlocksBooking(option.vehicleKind, stateRef.current.driverlessConsent)) {
      setState((current) => ({ ...current, consentForId: option.id }))
      return
    }
    await lockIn(option.id)
  }

  async function lockIn(id: string) {
    const trip = await service.book(id, new Date())
    setState((current) => ({
      ...current,
      phase: 'booked',
      trip,
      driverPoint: trip.leg === 'to-pickup' ? trip.driver : null,
      riderPoint: trip.pickupPoint,
      reprice: null,
      shareUrl: null,
      notice: null,
    }))
  }

  return {
    ready,
    settings,
    service,
    ...state,
    list,
    standbyActive,
    blockedMessage,
    camera,
    area: service.pickupArea(),
    outside: Boolean(state.pickup && !service.containsPickup(state.pickup)),
    setFilters(filters: RideListFilters) {
      const current = stateRef.current
      if (JSON.stringify(filters) === JSON.stringify(current.filters)) return
      setState((next) => ({ ...next, filters }))
      if (
        ('live' in service) &&
        (service as { live?: boolean }).live &&
        current.phase === 'request' &&
        current.pickup &&
        current.dropoff
      ) {
        stateRef.current = { ...current, filters }
        void beginRequest(current.pickup, current.dropoff, true).catch((error: Error) => {
          setState((next) => ({ ...next, notice: error.message }))
        })
      }
    },
    selectFare(id: string) {
      setState((current) => ({ ...current, selectedId: id }))
    },
    setQuery(query: string) {
      setState((current) => ({ ...current, query, draftReady: current.draft?.name === query ? current.draftReady : false }))
    },
    selectSearch(place: Place) {
      setState((current) => ({ ...current, draft: place, draftReady: true, query: place.name, results: [], searchStatus: 'idle' }))
    },
    async onMapMove(point: LngLat) {
      const serial = ++moveSerial.current
      try {
        const place = readablePlace(await service.reverse(point), 'Dropped pin')
        if (serial !== moveSerial.current) return
        setState((current) => {
          if (current.phase !== 'pickup' && current.phase !== 'dropoff') return current
          return { ...current, draft: { ...place, lng: point.lng, lat: point.lat }, draftReady: true }
        })
      } catch {
        if (serial !== moveSerial.current) return
        setState((current) => {
          if (current.phase !== 'pickup' && current.phase !== 'dropoff') return current
          return {
            ...current,
            draft: {
              id: `pin-${point.lat.toFixed(4)}-${point.lng.toFixed(4)}`,
              name: 'Dropped pin',
              subtitle: `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`,
              lng: point.lng,
              lat: point.lat,
            },
            draftReady: true,
            notice: 'Could not look up that spot. You can still confirm the pin.',
          }
        })
      }
    },
    setPickup(place: Place) {
      setState((current) => ({ ...current, pickup: place, phase: 'home', offerSamplePickup: false }))
    },
    useSamplePickup() {
      setState((current) => ({
        ...current,
        pickup: samplePickupPlace,
        phase: 'home',
        offerSamplePickup: false,
        notice: 'Using the sample San Diego pickup for this demo.',
      }))
    },
    async useDeviceLocation() {
      await locateDevicePickup()
      const pickup = stateRef.current.pickup
      if (stateRef.current.phase === 'pickup' && pickup) {
        setState((current) => ({
          ...current,
          draft: pickup,
          draftReady: true,
          query: pickup.name,
          results: [],
          searchStatus: 'idle',
        }))
      }
    },
    openPickup() {
      setState((current) => ({
        ...current,
        phase: 'pickup',
        draft: current.pickup,
        draftReady: Boolean(current.pickup),
        query: current.pickup?.name ?? '',
        results: [],
        searchStatus: 'idle',
        notice: null,
      }))
    },
    openDropoff() {
      setState((current) => ({
        ...current,
        phase: 'dropoff',
        draft: current.dropoff,
        draftReady: Boolean(current.dropoff),
        query: current.dropoff?.name ?? '',
        results: [],
        searchStatus: 'idle',
        notice: null,
      }))
    },
    setStops(stops: Place[]) {
      setState((current) => ({ ...current, stops }))
    },
    async searchPlaces(query: string, signal?: AbortSignal) {
      const near = stateRef.current.pickup ?? undefined
      return service.search(query, { near, signal })
    },
    async confirmSpot() {
      const current = stateRef.current
      if (!current.draft || !current.draftReady) return
      if (current.phase === 'pickup') {
        if (!service.containsPickup(current.draft)) return
        setState((next) => ({
          ...next,
          pickup: current.draft,
          phase: 'home',
          draft: null,
          draftReady: false,
          query: '',
          results: [],
          searchStatus: 'idle',
          offerSamplePickup: false,
        }))
        return
      }
      if (current.phase === 'dropoff' && current.pickup) {
        try {
          await beginRequest(current.pickup, current.draft)
        } catch (caught) {
          const message = caught instanceof Error ? caught.message : 'Could not price this ride.'
          setState((next) => ({ ...next, notice: message }))
        }
      }
    },
    async requestFromHome() {
      const current = stateRef.current
      if (!current.pickup || !current.dropoff) return
      if (!service.containsPickup(current.pickup)) return
      try {
        await beginRequest(current.pickup, current.dropoff)
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : 'Could not price this ride.'
        setState((next) => ({ ...next, notice: message }))
      }
    },
    async confirmFare() {
      const current = stateRef.current
      if (!current.selectedId) return
      bookingRef.current = true
      let result
      try {
        result = await service.recheck(current.selectedId, new Date())
      } catch (caught) {
        bookingRef.current = false
        const message = caught instanceof Error ? caught.message : 'Could not confirm this fare.'
        setState((next) => ({ ...next, notice: message }))
        return
      }
      if (result.changed) {
        bookingRef.current = false
        setState((next) => ({
          ...next,
          phase: 'reprice',
          reprice: result.option,
          pool: next.pool.map((option) => (option.id === result.option.id ? result.option : option)),
        }))
        return
      }
      try {
        await lockIfConsented(result.option)
      } finally {
        bookingRef.current = false
      }
    },
    async acceptPrice() {
      const option = stateRef.current.reprice
      if (!option) return
      bookingRef.current = true
      try {
        const kind = stateRef.current.pool.find((item) => item.id === option.id)?.vehicleKind
        await lockIfConsented({ id: option.id, vehicleKind: kind })
      } finally {
        bookingRef.current = false
      }
    },
    agreeDriverless() {
      const agreed = agreeToDriverlessRide(new Date())
      const id = stateRef.current.consentForId
      setState((current) => ({ ...current, driverlessConsent: agreed }))
      if (!id) return
      void lockIn(id).then(() => {
        setState((current) => ({ ...current, consentForId: null }))
      })
    },
    declinePrice() {
      setState((current) => ({ ...current, phase: 'request', reprice: null }))
    },
    waitAgain() {
      const current = stateRef.current
      if (!current.pickup || !current.dropoff) return
      void beginRequest(current.pickup, current.dropoff, true).catch((error: Error) => {
        setState((next) => ({ ...next, notice: error.message }))
      })
    },
    cancelRequest() {
      setState((current) => ({
        ...current,
        phase: 'home',
        pool: [],
        selectedId: null,
        standbyEndsAt: null,
        remainingSeconds: 0,
        reprice: null,
        notice: null,
      }))
    },
    async cancelTrip() {
      const trip = stateRef.current.trip
      if (!trip) return
      const result = await service.cancel(trip.id)
      setState((current) => ({
        ...current,
        phase: 'home',
        trip: null,
        driverPoint: null,
        riderPoint: null,
        route: [],
        pool: [],
        notice: result.chargedCents > 0 ? 'The fare was charged.' : 'Canceled. You were not charged.',
      }))
    },
    async enterCar() {
      const trip = stateRef.current.trip
      if (!trip) return
      try {
        const next = await service.enterCar(trip.id)
        setState((current) => ({ ...current, trip: next, driverPoint: next.leg === 'to-pickup' ? next.driver : null, riderPoint: null }))
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : 'The ride starts only after arrival.'
        setState((current) => ({ ...current, notice: message }))
      }
    },
    async endTrip() {
      const trip = stateRef.current.trip
      if (!trip) return null
      const receipt = await service.complete(trip.id, new Date())
      setState((current) => ({
        ...current,
        phase: 'home',
        trip: null,
        driverPoint: null,
        riderPoint: null,
        dropoff: null,
        route: [],
        pool: [],
      }))
      return { id: receipt.id, car: receipt.car }
    },
    async share() {
      const trip = stateRef.current.trip
      if (!trip) return null
      const shared = service.shareTrip(trip.id)
      setState((current) => ({ ...current, shareUrl: shared.url }))
      try {
        await navigator.clipboard.writeText(shared.url)
      } catch {
        /* The link stays on screen when the clipboard is blocked. */
      }
      return shared.url
    },
    clearShare() {
      setState((current) => ({ ...current, shareUrl: null }))
    },
    clearNotice() {
      setState((current) => ({ ...current, notice: null }))
    },
    reportSafety(source: 'trip' | 'receipt', details: string) {
      const id = stateRef.current.trip?.id ?? 'receipt'
      service.reportSafety({ id: `${source}-${id}`, source, details })
      setState((current) => ({ ...current, notice: 'Safety report saved.' }))
    },
    applyTip(receiptId: string, tipCents: number) {
      return service.applyTip(receiptId, tipCents)
    },
    async prefillSavedRide(pickupName: string, dropoffName: string) {
      const pickupHits = await service.search(pickupName)
      const dropoffHits = await service.search(dropoffName)
      const pickup = pickupHits[0]
      const dropoff = dropoffHits[0]
      if (!pickup || !dropoff) return
      const route = await service.route(pickup, dropoff)
      setState((current) => ({
        ...current,
        pickup,
        dropoff,
        route: route.polyline,
        phase: 'home',
        trip: null,
        notice: 'Filled in. Request the ride when you are ready.',
      }))
    },
    backToMap() {
      setState((current) => ({
        ...current,
        phase: current.trip ? 'booked' : 'home',
        draft: null,
        draftReady: false,
        query: '',
        results: [],
        searchStatus: 'idle',
      }))
    },
  }
}

async function hydrate(service: RideService, launch: LaunchParams): Promise<RideState> {
  const settings = service.settings()
  const state = blank(settings)
  const sample = service.sampleCurrentLocation()

  if (launch.trip) {
    const shared = service.tripByToken(launch.trip)
    state.shared = shared
    if (shared) {
      const route = await service.route(shared.pickup, shared.dropoff)
      state.route = route.polyline
      state.driverPoint = shared.driver
    }
    return state
  }

  if (launch.handoff) {
    state.pickup = {
      id: 'handoff-pickup',
      name: 'Pickup',
      subtitle: 'Approximate pickup from another operator',
      lat: launch.handoff.pickup.lat,
      lng: launch.handoff.pickup.lng,
    }
    state.dropoff = {
      id: 'handoff-dropoff',
      name: 'Dropoff',
      subtitle: 'Approximate dropoff from another operator',
      lat: launch.handoff.dropoff.lat,
      lng: launch.handoff.dropoff.lng,
    }
    state.phase = 'home'
    state.notice = 'Confirm the exact pickup before you request. The other operator did not send your account.'
    const route = await service.route(state.pickup, state.dropoff)
    state.route = route.polyline
    return state
  }

  const screen = launch.screen
  const stayHome =
    !screen ||
    screen === 'signin' ||
    screen === 'home' ||
    screen === 'account' ||
    screen === 'payment' ||
    screen === 'help' ||
    screen === 'history' ||
    screen === 'receipt' ||
    screen === 'rating' ||
    screen === 'tip' ||
    screen === 'onboarding' ||
    screen === 'pending' ||
    screen.startsWith('driver') ||
    screen === 'stops' ||
    screen === 'schedule' ||
    screen === 'schedule-due' ||
    screen === 'fleet' ||
    screen === 'av-consent'
  if (stayHome) {
    if (launch.freeze || screen) state.pickup = sample
    return state
  }

  const pickup = sample
  state.pickup = pickup
  const now = demoClock(launch.freeze)
  const hits = await service.search('Lake Murray')
  const dropoff = hits[0] ?? pickup

  if (screen === 'pickup') {
    state.phase = 'pickup'
    return state
  }
  if (screen === 'dropoff') {
    state.phase = 'dropoff'
    return state
  }
  if (screen === 'compare-operators') {
    state.dropoff = dropoff
    state.phase = 'home'
    const route = await service.route(pickup, dropoff)
    state.route = route.polyline
    return state
  }

  if (launch.wheelchairAccessibleOnly) {
    state.filters = { ...state.filters, wheelchairAccessibleOnly: true }
  }
  const opened = await service.openRequest({ pickup, dropoff, now, filters: state.filters })
  const route = opened.route && opened.route.length >= 2 ? opened.route : (await service.route(pickup, dropoff)).polyline
  state.dropoff = dropoff
  state.pool = opened.options
  state.askedCount = opened.askedCount
  state.route = route
  state.selectedId = listRides(opened.options, state.filters)[0]?.id ?? null

  if (screen === 'standby' || screen === 'match') {
    state.phase = 'request'
    state.remainingSeconds = 0
    state.standbyEndsAt = null
    return state
  }
  if (screen === 'av-ride') {
    const autonomous = opened.options.find((option) => option.vehicleKind === 'autonomous')
    if (!autonomous) return state
    const trip = await service.book(autonomous.id, now)
    const active = await service.enterCar(trip.id)
    state.phase = 'booked'
    state.selectedId = autonomous.id
    state.trip = active
    state.driverPoint = active.driver
    state.riderPoint = null
    return state
  }
  if (screen === 'reprice') {
    const result = await service.recheck('camry', now)
    state.phase = 'reprice'
    state.reprice = result.option
    state.pool = opened.options.map((option) => (option.id === result.option.id ? result.option : option))
    state.selectedId = result.option.id
    return state
  }

  const top = state.selectedId
  if (!top) return state
  const trip = await service.book(top, now)
  const active = screen === 'ontrip' ? await service.enterCar(trip.id) : trip
  if (screen === 'pickup-wait' || screen === 'pickup-extend') {
    active.pickupWait = {
      graceSeconds: 120,
      elapsedSeconds: 72,
      perMinuteMicrocents: 40_000_000,
      maxExtraMinutes: 10,
      purchasedExtraMinutes: 0,
      riderNoShowWaitSeconds: 300,
      role: 'rider',
      sheetOpen: screen === 'pickup-extend',
    }
  }
  state.phase = 'booked'
  state.trip = active
  state.driverPoint = active.driver
  state.riderPoint = active.leg === 'to-pickup' ? active.pickupPoint : null
  return state
}
