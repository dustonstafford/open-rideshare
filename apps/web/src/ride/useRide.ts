import { useEffect, useMemo, useRef, useState } from 'react'
import { createRideService } from '../data/createRideService'
import type { ActiveTrip, Place, RideService, ServiceSettings, SharedTrip } from '../data/types'
import { cameras } from '../data/mock/area'
import type { LngLat } from '../domain/geo'
import { defaultFilters, listRides, type RideCandidate, type RideListFilters, type RideOption } from '../domain/match'
import { agreeToDriverlessRide, consentBlocksBooking, type DriverlessConsent } from '../domain/driverlessConsent'
import type { LaunchParams } from '../platform/launch'
import { watchPosition } from '../platform'

export type RidePhase = 'home' | 'pickup' | 'dropoff' | 'request' | 'reprice' | 'booked'

interface RideState {
  phase: RidePhase
  pickup: Place | null
  dropoff: Place | null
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
  shareUrl: string | null
  shared: SharedTrip | null
  driverlessConsent: DriverlessConsent | null
  consentForId: string | null
}

function blank(settings: ServiceSettings): RideState {
  return {
    phase: 'home',
    pickup: null,
    dropoff: null,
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
    shareUrl: null,
    shared: null,
    driverlessConsent: null,
    consentForId: null,
  }
}

function demoClock(freeze: boolean): Date {
  return freeze ? new Date('2026-12-08T16:17:00.000Z') : new Date()
}

export function useRide(launch: LaunchParams) {
  const service = useRef<RideService>(createRideService()).current
  const settings = useMemo(() => service.settings(), [service])
  const [state, setState] = useState<RideState>(() => blank(settings))
  const [ready, setReady] = useState(false)
  const stateRef = useRef(state)
  stateRef.current = state
  const moveSerial = useRef(0)

  useEffect(() => {
    let cancel = false
    void hydrate(service, launch).then((next) => {
      if (cancel) return
      setState(next)
      setReady(true)
    })
    return () => {
      cancel = true
    }
  }, [launch, service])

  const filterKey = JSON.stringify(state.filters)
  useEffect(() => {
    setState((current) => {
      if (current.pool.length === 0) return current
      const top = listRides(current.pool, current.filters)[0]?.id ?? null
      if (top === current.selectedId) return current
      return { ...current, selectedId: top }
    })
  }, [filterKey])


  useEffect(() => {
    if (!state.standbyEndsAt || launch.freeze) return
    const tick = () => {
      const ends = stateRef.current.standbyEndsAt
      if (!ends) return
      const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000))
      setState((current) => (current.remainingSeconds === left ? current : { ...current, remainingSeconds: left }))
    }
    tick()
    const id = window.setInterval(tick, 250)
    return () => window.clearInterval(id)
  }, [state.standbyEndsAt, launch.freeze])

  useEffect(() => {
    if (state.phase !== 'pickup' && state.phase !== 'dropoff') return
    if (state.draftReady && state.draft && state.query === state.draft.name) return
    let cancel = false
    void service.search(state.query).then((results) => {
      if (!cancel) setState((current) => ({ ...current, results }))
    })
    return () => {
      cancel = true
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

  const list = listRides(state.pool, state.filters)
  const standbyActive = state.phase === 'request' && state.remainingSeconds > 0
  const blockedMessage =
    state.phase === 'pickup' && state.draftReady && state.draft && !service.containsPickup(state.draft)
      ? 'This pickup is outside the service area. Move the pin inside the highlighted area. Drop-offs can be anywhere.'
      : null

  const camera = useMemo(() => {
    if (state.shared) return { center: state.shared.driver ?? state.shared.pickup, zoom: 13 }
    if (state.phase === 'dropoff') {
      const center = state.dropoff ?? { lng: cameras.lakeMurray.lng, lat: cameras.lakeMurray.lat }
      return { center, zoom: cameras.lakeMurray.zoom }
    }
    if (state.phase === 'pickup') {
      const center = state.pickup ?? { lng: cameras.littleItaly.lng, lat: cameras.littleItaly.lat }
      return { center, zoom: cameras.littleItaly.zoom }
    }
    if (state.pickup) return { center: state.pickup, zoom: 13.2 }
    return { center: { lng: cameras.city.lng, lat: cameras.city.lat }, zoom: cameras.city.zoom }
  }, [state.dropoff, state.phase, state.pickup, state.shared])

  async function beginRequest(pickup: Place, dropoff: Place, keepStandby = false) {
    const now = new Date()
    const [opened, route] = await Promise.all([
      service.openRequest({ pickup, dropoff, now, filters: stateRef.current.filters }),
      service.route(pickup, dropoff),
    ])
    const filters = stateRef.current.filters
    const seconds = settings.standbyWindowSeconds
    setState((current) => ({
      ...current,
      phase: 'request',
      pickup,
      dropoff,
      route: route.polyline,
      pool: opened.options,
      askedCount: opened.askedCount,
      selectedId: listRides(opened.options, filters)[0]?.id ?? null,
      standbyEndsAt: keepStandby ? current.standbyEndsAt : Date.now() + seconds * 1000,
      remainingSeconds: keepStandby ? current.remainingSeconds : seconds,
      draft: null,
      draftReady: false,
      query: '',
      results: [],
      reprice: null,
      notice: opened.approximateRouting
        ? 'Approximate pilot routing is on. Times and fares use straight-line estimates, not a road route.'
        : null,
    }))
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
      setState((current) => ({ ...current, query }))
    },
    selectSearch(place: Place) {
      setState((current) => ({ ...current, draft: place, draftReady: true, query: place.name, results: [] }))
    },
    async onMapMove(point: LngLat) {
      const serial = ++moveSerial.current
      const place = await service.reverse(point)
      if (serial !== moveSerial.current) return
      setState((current) => {
        if (current.phase !== 'pickup' && current.phase !== 'dropoff') return current
        return { ...current, draft: place, draftReady: true }
      })
    },
    setPickup(place: Place) {
      setState((current) => ({ ...current, pickup: place, phase: 'home' }))
    },
    openPickup() {
      setState((current) => ({
        ...current,
        phase: 'pickup',
        draft: null,
        draftReady: false,
        query: '',
        results: [],
        notice: null,
      }))
    },
    openDropoff() {
      setState((current) => ({
        ...current,
        phase: 'dropoff',
        draft: null,
        draftReady: false,
        query: '',
        results: [],
        notice: null,
      }))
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
      let result
      try {
        result = await service.recheck(current.selectedId, new Date())
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : 'Could not confirm this fare.'
        setState((next) => ({ ...next, notice: message }))
        return
      }
      if (result.changed) {
        setState((next) => ({
          ...next,
          phase: 'reprice',
          reprice: result.option,
          pool: next.pool.map((option) => (option.id === result.option.id ? result.option : option)),
        }))
        return
      }
      await lockIfConsented(result.option)
    },
    async acceptPrice() {
      const option = stateRef.current.reprice
      if (!option) return
      const kind = stateRef.current.pool.find((item) => item.id === option.id)?.vehicleKind
      await lockIfConsented({ id: option.id, vehicleKind: kind })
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
      const seconds = settings.standbyWindowSeconds
      setState((current) => ({
        ...current,
        phase: 'request',
        standbyEndsAt: Date.now() + seconds * 1000,
        remainingSeconds: seconds,
        reprice: null,
      }))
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
      }))
    },
  }
}

async function hydrate(service: RideService, launch: LaunchParams): Promise<RideState> {
  const settings = service.settings()
  const state = blank(settings)
  const pickup = service.sampleCurrentLocation()
  state.pickup = pickup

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
  if (stayHome) return state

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
  const route = await service.route(pickup, dropoff)
  state.dropoff = dropoff
  state.pool = opened.options
  state.askedCount = opened.askedCount
  state.route = route.polyline
  state.selectedId = listRides(opened.options, state.filters)[0]?.id ?? null

  if (screen === 'standby') {
    state.phase = 'request'
    state.remainingSeconds = settings.standbyWindowSeconds
    state.standbyEndsAt = Date.now() + settings.standbyWindowSeconds * 1000
    return state
  }
  if (screen === 'match') {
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
