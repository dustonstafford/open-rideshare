import { useEffect, useMemo, useRef, useState } from 'react'
import { operator } from '../operator.config'
import { mapsEnv } from './maps/env'
import { mapStyleUrl } from './maps/styles'
import { createAuthService } from './auth/createAuthService'
import type { Session } from './auth/types'
import { backendConfig } from './backend/config'
import { supabaseClient } from './backend/supabase/client'
import {
  appealDriverDispute,
  confirmDriverInstantPayout,
  readDriverPayouts,
  setDriverInstantPayout,
} from './backend/supabase/payouts'
import { demoDriverPayouts, emptyDriverPayouts, type DriverPayoutView } from './driver/payouts'
import { applyBrand } from './brand/applyBrand'
import { AccountScreen } from './components/AccountScreen'
import { ChooseSpotSheet } from './components/ChooseSpotSheet'
import { DriverAccount } from './components/DriverAccount'
import { DriverDesk, type DriverView } from './components/DriverDesk'
import { DriverGate } from './components/DriverGate'
import { DriverTabBar } from './components/DriverTabBar'
import { HelpScreen } from './components/HelpScreen'
import { HistoryScreen } from './components/HistoryScreen'
import { HomeCard } from './components/HomeCard'
import { IconBack, IconDropoff, IconLocate, IconPickup } from './components/Icons'
import { IconButton } from './components/IconButton'
import { MapView, type MapHandle, type MapMarker } from './components/MapView'
import { PaymentScreen } from './components/PaymentScreen'
import { PrimaryButton } from './components/PrimaryButton'
import { RatingScreen } from './components/RatingScreen'
import { ReceiptView } from './components/ReceiptView'
import { RequestCard } from './components/RequestCard'
import { SafetyReport } from './components/SafetyReport'
import { SharedTripView } from './components/SharedTripView'
import { SchedulePrompt, ScheduleRide } from './components/ScheduleRide'
import { SignInCard } from './components/SignInCard'
import { StopsCompare } from './components/StopsCompare'
import { SosButton, SosSheet } from './components/SosSheet'
import { TabBar, type TabId } from './components/TabBar'
import { TipPrompt } from './components/TipPrompt'
import { TripCard } from './components/TripCard'
import { FleetDashboard } from './components/FleetDashboard'
import { CompareOperators } from './components/CompareOperators'
import { DriverlessConsentScreen } from './components/DriverlessConsent'
import { PermissionPrompt } from './components/PermissionPrompt'
import { agreeToDriverlessRide } from './domain/driverlessConsent'
import { OperatorCheckLabel } from './components/OperatorCheckLabel'
import { riderLabelFor } from './regions/active'
import { roleFromDriverStatus } from './auth/roles'
import { createDataRepositories } from './data/createRepositories'
import type { DriverProfileRecord, EarningRecord, HistoryRecord, SavedPlaceRecord, VehicleRecord } from './data/records'
import type { DriverFilters } from './domain/driverWork'
import type { Receipt } from './domain/receipt'
import { ratingTarget, riderCommandNote, type RiderCommand } from './domain/avRide'
import { DemoBar } from './components/DemoBar'
import { demoMode, driverStatusKey } from './demo/preview'
import { ignoreSavedRide, type SavedRide } from './domain/driverWork'
import { appPathname, publicUrl, withBase } from './routing/base'
import { driveGuard, isDrivePath, pathForDrive, type DrivePage } from './routing/drive'
import { emergencyText } from './domain/emergency'
import { locationSharing } from './domain/locationSharing'
import { formatCents } from './domain/money'
import type { DriverStatus, ThemeChoice } from './platform/launch'
import { parseLaunchUrl } from './platform/launch'
import {
  announceRideNotice,
  getInitialUrl,
  locationPermissionState,
  notificationPermission,
  requestLocationPermission,
  requestNotificationPermission,
  startPushPlumbing,
  subscribeRideNotices,
  subscribeToUrls,
  unregisterPush,
  watchDriverOnlinePosition,
  type NotifyPermission,
  type RideNotice,
} from './platform'
import { applyNativeChrome, subscribeNativeBackButton } from './platform/shell'
import { completeAuthFromUrl } from './backend/supabase/oauth'
import { clearDriverPresence, currentAccessToken, upsertDriverPresence } from './backend/supabase/presence'
import {
  ridesActionWithKey,
  subscribeDriverOffers,
  type LiveOfferPayload,
  type LiveTripPayload,
} from './backend/supabase/rides'
import type { RiderRequest } from './domain/driverWork'
import { isNativePlatform } from './platform/native'
import { createPresenceUploader, PRESENCE_HEARTBEAT_MS, startPresenceHeartbeat } from './platform/presenceUpload'
import type { LngLat } from './domain/geo'
import { useRide } from './ride/useRide'

const emergencyKey = 'rideshare-emergency'
let entryPathname = ''

function entryPath() {
  if (!entryPathname) entryPathname = appPathname()
  return entryPathname
}

function readDriverStatus(screen: string | null, fromUrl: DriverStatus | null): DriverStatus {
  if (fromUrl) return fromUrl
  if (screen === 'pending') return 'pending'
  if (screen === 'onboarding') return 'none'
  if (screen?.startsWith('driver')) return 'approved'
  const saved = localStorage.getItem(driverStatusKey)
  if (saved === 'pending' || saved === 'approved' || saved === 'none') return saved
  if (demoMode && isDrivePath(entryPath())) return 'approved'
  return 'none'
}

function readEmergency(): { name: string; phone: string } {
  try {
    const raw = localStorage.getItem(emergencyKey)
    if (!raw) return { name: '', phone: '' }
    const parsed = JSON.parse(raw) as { name?: string; phone?: string }
    return { name: parsed.name ?? '', phone: parsed.phone ?? '' }
  } catch {
    return { name: '', phone: '' }
  }
}

function consentVehicle(
  pool: { id: string; make: string; model: string; fleetName?: string | null }[],
  id: string,
) {
  const option = pool.find((item) => item.id === id)
  return {
    name: option ? `${option.make} ${option.model}` : 'Self-driving car',
    fleetName: option?.fleetName ?? null,
  }
}

function DriverlessConsentDemo() {
  const [agreedAt, setAgreedAt] = useState<string | null>(null)
  return (
    <DriverlessConsentScreen
      vehicleName="Northline S4"
      fleetName="Northline"
      photoUrl="/vehicles/northline.svg"
      agreedAt={agreedAt}
      onAgree={() => setAgreedAt(agreeToDriverlessRide(new Date()).agreedAt)}
    />
  )
}

export function App() {
  const [launch, setLaunch] = useState(() => parseLaunchUrl(window.location.href))
  const initialPath = entryPath()
  const auth = useRef(createAuthService()).current
  const data = useRef(createDataRepositories()).current
  const backend = useRef(backendConfig()).current
  const ride = useRide(launch)
  const mapRef = useRef<MapHandle>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [theme, setTheme] = useState<ThemeChoice>(launch.theme ?? storedTheme())
  const [tab, setTab] = useState<TabId>(initialTab(launch.screen))
  const [pathname, setPathname] = useState(appPathname)
  const [driverStatus, setDriverStatus] = useState<DriverStatus>(readDriverStatus(launch.screen, launch.driver))
  const [guardNotice, setGuardNotice] = useState('')
  const [accountView, setAccountView] = useState<'main' | 'payment' | 'help' | 'onboarding'>(
    launch.screen === 'payment' ? 'payment' : launch.screen === 'help' ? 'help' : launch.screen === 'onboarding' ? 'onboarding' : 'main',
  )
  const [receiptId, setReceiptId] = useState<string | null>(
    launch.screen === 'receipt' ? (launch.receiptId ?? 'sd-1001') : launch.receiptId,
  )
  const [fleetNote, setFleetNote] = useState('')
  const [after, setAfter] = useState<null | {
    stage: 'rate' | 'tip'
    receiptId: string
    car: string
    vehicleKind?: 'human' | 'autonomous'
    fleetName?: string | null
  }>(
    launch.screen === 'rating'
      ? { stage: 'rate', receiptId: 'sd-1001', car: 'Honda Civic' }
      : launch.screen === 'tip'
        ? { stage: 'tip', receiptId: 'sd-1001', car: 'Honda Civic' }
        : null,
  )
  const [sosOpen, setSosOpen] = useState(launch.screen === 'sos')
  const [safetyOpen, setSafetyOpen] = useState(launch.screen === 'safety')
  const [safetySource, setSafetySource] = useState<'trip' | 'receipt'>(launch.screen === 'receipt' ? 'receipt' : 'trip')
  const [emergency, setEmergency] = useState(readEmergency)
  const [notifyPerm, setNotifyPerm] = useState<NotifyPermission | null>(null)
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [savedPlaces, setSavedPlaces] = useState<SavedPlaceRecord[]>([])
  const [liveHistory, setLiveHistory] = useState<HistoryRecord[] | null>(null)
  const [liveReceipts, setLiveReceipts] = useState<Record<string, Receipt>>({})
  const [liveVehicle, setLiveVehicle] = useState<VehicleRecord | null>(null)
  const [liveDriverProfile, setLiveDriverProfile] = useState<DriverProfileRecord | null>(null)
  const [liveEarnings, setLiveEarnings] = useState<EarningRecord[] | null>(null)
  const [livePayouts, setLivePayouts] = useState<DriverPayoutView | null>(null)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  const [planner, setPlanner] = useState<'stops' | 'schedule' | 'due' | null>(
    launch.screen === 'stops' ? 'stops' : launch.screen === 'schedule' ? 'schedule' : launch.screen === 'schedule-due' ? 'due' : null,
  )
  const [compareOpen, setCompareOpen] = useState(launch.screen === 'compare-operators')
  const [driverOnline, setDriverOnline] = useState(false)
  const [locationAllowed, setLocationAllowed] = useState(false)
  const [locationChecked, setLocationChecked] = useState(false)
  const [locationPrompt, setLocationPrompt] = useState(launch.screen === 'location-permission')
  const [notifyPrompt, setNotifyPrompt] = useState(launch.screen === 'notify-permission')
  const [rideNotice, setRideNotice] = useState<RideNotice | null>(null)
  const [ownDriverPoint, setOwnDriverPoint] = useState<LngLat | null>(null)
  const [driverOfflineSignal, setDriverOfflineSignal] = useState(0)
  const [liveRequests, setLiveRequests] = useState<RiderRequest[]>([])
  const [liveTripRequest, setLiveTripRequest] = useState<RiderRequest | null>(null)
  const [liveTripId, setLiveTripId] = useState<string | null>(null)
  const [liveRoute, setLiveRoute] = useState<LngLat[]>([])
  const [livePilotMode, setLivePilotMode] = useState(false)
  const liveSimIndex = useRef(0)
  const presenceUpload = useRef(
    createPresenceUploader((point) => {
      if (backend.kind !== 'supabase') return
      void upsertDriverPresence(supabaseClient(backend), point).catch(() => undefined)
    }),
  )
  const [savedRides, setSavedRides] = useState<SavedRide[]>([])
  const [panelHidden, setPanelHidden] = useState(false)
  const panelHiddenRef = useRef(false)
  panelHiddenRef.current = panelHidden
  const hrefRef = useRef(window.location.href)
  const rideRef = useRef(ride)
  rideRef.current = ride
  const tabRef = useRef(tab)
  tabRef.current = tab
  const sosOpenRef = useRef(sosOpen)
  sosOpenRef.current = sosOpen
  const safetyOpenRef = useRef(safetyOpen)
  safetyOpenRef.current = safetyOpen
  const role = backend.kind === 'mock' ? roleFromDriverStatus(driverStatus) : (session?.role ?? 'rider')
  const guard = driveGuard(role, pathname)
  const showDrive = guard.allowed && guard.page !== null && Boolean(session)

  useEffect(() => {
    const trap = () => {
      window.history.pushState({ ors: 'panel' }, '', window.location.href)
    }
    if (window.history.state?.ors !== 'panel') trap()
    const onPop = () => {
      const href = window.location.href
      if (href !== hrefRef.current) {
        hrefRef.current = href
        setPathname(appPathname())
        trap()
        return
      }
      if (sosOpenRef.current) {
        setSosOpen(false)
        trap()
        return
      }
      if (safetyOpenRef.current) {
        setSafetyOpen(false)
        trap()
        return
      }
      if (!panelHiddenRef.current) {
        setPanelHidden(true)
        trap()
        return
      }
      const current = rideRef.current
      if (current.phase === 'pickup' || current.phase === 'dropoff') {
        current.backToMap()
        setPanelHidden(false)
        trap()
        return
      }
      if (current.phase === 'request' || current.phase === 'reprice') {
        current.cancelRequest()
        setPanelHidden(false)
        trap()
        return
      }
      if (tabRef.current !== 'ride') {
        setTab('ride')
        setPanelHidden(false)
        trap()
        return
      }
      trap()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (!authReady || guard.allowed) return
    window.history.replaceState({}, '', `${withBase('/')}${window.location.search}`)
    setPathname('/')
    setGuardNotice('That page is for approved drivers.')
  }, [authReady, guard.allowed])

  useEffect(() => {
    const target = drivePathForScreen(launch.screen)
    if (role !== 'driver' || !target || isDrivePath(pathname)) return
    window.history.replaceState({}, '', `${withBase(target)}${window.location.search}`)
    setPathname(target)
  }, [launch.screen, pathname, role])

  function openDrive(page: DrivePage) {
    const path = pathForDrive(page)
    window.history.pushState({}, '', `${withBase(path)}${window.location.search}`)
    setPathname(path)
  }

  function openRiderHome() {
    window.history.pushState({}, '', `${withBase('/')}${window.location.search}`)
    setPathname('/')
    setTab('ride')
  }

  async function signOutNow() {
    presenceUpload.current.stop()
    setDriverOnline(false)
    setOwnDriverPoint(null)
    if (backend.kind === 'supabase') {
      await clearDriverPresence(supabaseClient(backend)).catch(() => undefined)
    }
    await unregisterPush()
    await auth.signOut()
    setSession(null)
  }

  useEffect(() => {
    let cancel = false
    const stop = auth.subscribe((next) => {
      if (!cancel) setSession(next)
    })
    void (async () => {
      if (launch.screen === 'signin') {
        await auth.signOut()
        if (!cancel) {
          setSession(null)
          setAuthReady(true)
        }
        return
      }
      const existing = await auth.restore()
      if (cancel) return
      if (existing || launch.trip) {
        setSession(existing)
        setAuthReady(true)
        return
      }
      if (backend.kind === 'mock' && (launch.screen || isDrivePath(initialPath) || demoMode)) {
        const next = await auth.signInWithGoogle()
        if (!cancel && next.status === 'session') setSession(next.session)
      }
      if (!cancel) setAuthReady(true)
    })()
    return () => {
      cancel = true
      stop()
    }
  }, [auth, backend.kind, initialPath, launch.screen, launch.trip])

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setSystemDark(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const dark = theme === 'dark' || (theme === 'system' && systemDark)

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    applyBrand(operator)
    localStorage.setItem('ui-theme', theme)
    void applyNativeChrome(dark)
  }, [dark, theme])

  useEffect(() => subscribeNativeBackButton(), [])

  useEffect(() => {
    const applyUrl = (href: string) => {
      setLaunch((current) => {
        const next = parseLaunchUrl(href)
        return JSON.stringify(current) === JSON.stringify(next) ? current : next
      })
      if (backend.kind === 'supabase' && isNativePlatform()) {
        void completeAuthFromUrl(supabaseClient(backend), href).catch(() => undefined)
      }
    }
    void getInitialUrl().then(applyUrl)
    return subscribeToUrls(applyUrl)
  }, [backend])

  useEffect(() => subscribeRideNotices(setRideNotice), [])

  useEffect(() => {
    if (!session) {
      void unregisterPush()
      return
    }
    let cancelled = false
    let stop: (() => void) | undefined
    const authToken =
      backend.kind === 'supabase'
        ? { accessToken: () => currentAccessToken(supabaseClient(backend)) }
        : undefined
    void startPushPlumbing(authToken).then((dispose) => {
      if (cancelled) dispose()
      else stop = dispose
    })
    return () => {
      cancelled = true
      stop?.()
    }
  }, [backend, notifyPerm, session])

  useEffect(() => {
    if (role !== 'driver' || !session) return
    void locationPermissionState().then((state) => {
      if (state === 'granted') setLocationAllowed(true)
      setLocationChecked(true)
    })
  }, [role, session])

  useEffect(() => {
    const tracking = Boolean(session) && role === 'driver' && driverOnline && locationAllowed && !launch.freeze
    const uploader = presenceUpload.current
    if (!tracking) {
      uploader.stop()
      setOwnDriverPoint(null)
      if (backend.kind === 'supabase' && session && role === 'driver') {
        void clearDriverPresence(supabaseClient(backend)).catch(() => undefined)
      }
      return
    }
    uploader.start()
    const stopHeartbeat = startPresenceHeartbeat(
      () => ownDriverPoint,
      (point) => uploader(point),
      PRESENCE_HEARTBEAT_MS,
    )
    const stopWatch = watchDriverOnlinePosition(
      (point) => {
        setOwnDriverPoint(point)
        uploader(point)
      },
      () => {
        uploader.stop()
        setLocationAllowed(false)
        setDriverOnline(false)
        setDriverOfflineSignal((value) => value + 1)
        setRideNotice({
          kind: 'trip-update',
          title: 'Location needed',
          body: 'Location is required to stay online. You are offline.',
        })
      },
    )
    return () => {
      uploader.stop()
      stopHeartbeat()
      stopWatch()
    }
  }, [backend, driverOnline, launch.freeze, locationAllowed, ownDriverPoint, role, session])

  useEffect(() => {
    if (backend.kind !== 'supabase' || role !== 'driver' || !session || !driverOnline) {
      setLiveRequests([])
      return
    }
    const client = supabaseClient(backend)
    const load = () => {
      void ridesActionWithKey<{ pilotMode: boolean }>(client, backend, 'settings')
        .then((settings) => setLivePilotMode(settings.pilotMode === true))
        .catch(() => undefined)
      void ridesActionWithKey<{ offer: LiveOfferPayload | null; trip: LiveTripPayload | null }>(client, backend, 'offer')
        .then((result) => {
          if (result.trip) {
            setLiveRequests([])
          } else if (result.offer && result.offer.status === 'open') {
            setLiveTripId(result.offer.trip_id)
            setLiveRequests([
              {
                id: result.offer.id,
                riderName: result.offer.rider_first_name,
                reviewCount: 0,
                rating: 0,
                pickupLabel: result.offer.pickup_label,
                dropoffLabel: result.offer.dropoff_label,
                stops: [],
                requestedWaitMinutes: 0,
                fareCents: result.offer.fare_cents,
                pickupMinutes: result.offer.pickup_minutes,
                latitude: result.offer.pickup_lat,
                longitude: result.offer.pickup_lng,
              },
            ])
          } else {
            setLiveRequests([])
          }
          if (result.trip) {
            setLiveTripId(result.trip.id)
            setLiveRoute(Array.isArray(result.trip.route) ? result.trip.route : [])
            setRideNotice((current) => (current?.title === 'Ride offer' ? null : current))
            setLiveTripRequest({
              id: result.trip.id,
              riderName: result.trip.riderFirstName || 'Rider',
              reviewCount: 0,
              rating: 0,
              pickupLabel: result.trip.pickupLabel,
              dropoffLabel: result.trip.dropoffLabel,
              stops: [],
              requestedWaitMinutes: 0,
              fareCents: result.trip.quotedTotalCents,
              pickupMinutes: 1,
              latitude: result.trip.pickupPoint.lat,
              longitude: result.trip.pickupPoint.lng,
              tripStatus: result.trip.status,
            })
          } else if (!result.offer) {
            setLiveTripRequest(null)
          }
        })
        .catch(() => undefined)
    }
    load()
    const stop = subscribeDriverOffers(client, session.userId, load)
    const id = window.setInterval(load, 3000)
    return () => {
      stop()
      window.clearInterval(id)
    }
  }, [backend, driverOnline, role, session])

  useEffect(() => {
    if (session && role === 'driver') return
    setDriverOnline(false)
    setOwnDriverPoint(null)
    if (backend.kind === 'supabase' && session) {
      void clearDriverPresence(supabaseClient(backend)).catch(() => undefined)
    }
  }, [backend, role, session])

  const tripNoticeKey = ride.trip ? `${ride.trip.id}:${ride.trip.leg}` : ''
  useEffect(() => {
    if (!tripNoticeKey || launch.freeze) return
    const leg = tripNoticeKey.endsWith(':to-pickup') ? 'to-pickup' : 'on-trip'
    void announceRideNotice({
      kind: 'trip-update',
      title: 'Trip update',
      body: leg === 'to-pickup' ? 'Your driver is on the way.' : 'Your trip is underway.',
    })
  }, [launch.freeze, tripNoticeKey])

  useEffect(() => {
    void notificationPermission().then(setNotifyPerm)
  }, [])

  useEffect(() => {
    if (!ride.ready) return
    const pinModeNow = ride.phase === 'pickup' || ride.phase === 'dropoff'
    if (ride.route.length >= 2 && !pinModeNow) {
      const sheet = sheetRef.current
      const sheetTop = sheet && !panelHidden ? sheet.getBoundingClientRect().top : window.innerHeight
      const bottom = panelHidden ? 96 : Math.max(140, Math.round(window.innerHeight - sheetTop + 28))
      const top = demoMode ? 156 : 108
      mapRef.current?.fitRoute(ride.route, { top, bottom, left: 48, right: 56 })
      return
    }
    mapRef.current?.flyTo(ride.camera.center, ride.camera.zoom)
  }, [panelHidden, ride.camera, ride.phase, ride.ready, ride.route])

  useEffect(() => {
    const node = sheetRef.current
    if (!node) return
    const observer = new ResizeObserver(() => {
      const top = node.getBoundingClientRect().top
      document.documentElement.style.setProperty('--sheet-space', `${Math.max(96, top)}px`)
      mapRef.current?.resize()
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [accountView, after, pathname, receiptId, ride.phase, ride.ready, showDrive, tab])

  const styleUrl = mapStyleUrl(operator.maps.tiles, dark)
  const pinMode = ride.phase === 'pickup' || ride.phase === 'dropoff'
  const onTrip = Boolean(ride.trip) && ride.phase === 'booked'
  const showTabs = !pinMode && !ride.shared && !after
  const markers = markersFor(ride, showDrive ? ownDriverPoint : null)

  useEffect(() => {
    if (!rideNotice) return
    const id = window.setTimeout(() => setRideNotice(null), 6000)
    return () => window.clearTimeout(id)
  }, [rideNotice])

  useEffect(() => {
    if (!liveTripRequest) return
    setRideNotice((current) => (current?.title === 'Ride offer' ? null : current))
  }, [liveTripRequest])

  async function enableNotifications() {
    setNotifyPrompt(true)
  }

  async function confirmNotifications() {
    setNotifyPrompt(false)
    const next = await requestNotificationPermission()
    setNotifyPerm(next)
  }

  function saveEmergency(name: string, phone: string) {
    const next = { name, phone }
    setEmergency(next)
    if (backend.kind === 'mock') {
      localStorage.setItem(emergencyKey, JSON.stringify(next))
      return
    }
    if (!session) return
    void data.profile.save({
      displayName: session.name,
      emergencyName: name,
      emergencyPhone: phone,
    })
  }

  useEffect(() => {
    if (!session || backend.kind === 'mock') return
    let cancel = false
    void data.profile.get().then((profile) => {
      if (cancel || !profile) return
      setEmergency({ name: profile.emergencyName, phone: profile.emergencyPhone })
    })
    void data.savedPlaces.list().then((places) => {
      if (!cancel) setSavedPlaces(places)
    })
    void data.savedRides.list().then((rows) => {
      if (cancel) return
      setSavedRides(
        rows.map((row) => ({
          id: row.id,
          when: row.when,
          pickupLabel: row.pickupLabel,
          dropoffLabel: row.dropoffLabel,
          latitude: row.latitude,
          longitude: row.longitude,
        })),
      )
    })
    void data.history.list().then(async (items) => {
      if (cancel) return
      setLiveHistory(items)
      const receipts: Record<string, Receipt> = {}
      for (const item of items) {
        const receipt = await data.history.receipt(item.id)
        if (receipt) receipts[item.id] = receipt
      }
      if (!cancel) setLiveReceipts(receipts)
    })
    if (session.role === 'driver') {
      void data.driver.vehicle().then((vehicle) => {
        if (!cancel) setLiveVehicle(vehicle)
      })
      void data.driver.profile().then((profile) => {
        if (!cancel) setLiveDriverProfile(profile)
      })
      void data.driver.earnings().then((rows) => {
        if (!cancel) setLiveEarnings(rows)
      })
      if (!demoMode) {
        void readDriverPayouts(supabaseClient(backend))
          .then((view) => {
            if (!cancel) setLivePayouts(view)
          })
          .catch(() => {
            if (!cancel) setLivePayouts(emptyDriverPayouts)
          })
      }
    }
    return () => {
      cancel = true
    }
  }, [backend, data, session])

  const hadLiveTrip = useRef(false)
  useEffect(() => {
    if (backend.kind !== 'supabase' || !session) return
    if (ride.trip) {
      hadLiveTrip.current = true
      return
    }
    if (!hadLiveTrip.current) return
    hadLiveTrip.current = false
    void data.history.list().then(async (items) => {
      setLiveHistory(items)
      const receipts: Record<string, Receipt> = {}
      for (const item of items) {
        const receipt = await data.history.receipt(item.id)
        if (receipt) receipts[item.id] = receipt
      }
      setLiveReceipts(receipts)
    })
  }, [backend.kind, data, ride.trip, session])

  const trip = ride.trip
  const sosPoint =
    trip && (trip.leg === 'to-pickup' ? (ride.riderPoint ?? trip.pickupPoint) : (ride.riderPoint ?? trip.dropoffPoint))
  const sosText =
    trip && sosPoint
      ? emergencyText({
          driverName: trip.option.firstName,
          car: `${trip.option.make} ${trip.option.model}`,
          plate: trip.plate,
          pickupLabel: trip.pickupLabel,
          dropoffLabel: trip.dropoffLabel,
          latitude: sosPoint.lat,
          longitude: sosPoint.lng,
          phoneSharing: locationSharing(trip.leg).riderPhone,
        })
      : ''

  const driveEarnings = useMemo(
    () => (backend.kind === 'mock' ? undefined : (liveEarnings ?? [])),
    [backend.kind, liveEarnings],
  )
  const drivePayouts = demoMode ? demoDriverPayouts : backend.kind === 'supabase' ? (livePayouts ?? emptyDriverPayouts) : emptyDriverPayouts
  const historyItems = backend.kind === 'mock' ? ride.service.history() : (liveHistory ?? [])
  const openReceipt = receiptId
    ? backend.kind === 'mock'
      ? ride.service.receipt(receiptId)
      : (liveReceipts[receiptId] ?? null)
    : null
  const showSignIn = authReady && !session && !launch.trip

  return (
    <div
      className={demoMode ? 'shell is-demo' : 'shell'}
      data-ready={authReady && ride.ready ? 'true' : 'false'}
      data-area={showDrive ? 'drive' : 'rider'}
      data-role={role}
      data-screen={launch.screen ?? ride.phase}
    >
      <DemoBar />
      {ride.ready && (
        <MapView
          ref={mapRef}
          styleUrl={styleUrl}
          center={ride.camera.center}
          zoom={ride.camera.zoom}
          area={ride.trip || ride.shared ? null : ride.area}
          route={ride.route}
          markers={markers}
          pinMode={pinMode}
          onUserMove={(point) => {
            mapRef.current?.flyTo(point)
            void ride.onMapMove(point)
          }}
          onMapClick={() => setPanelHidden(true)}
        />
      )}
      {pinMode && <p className="hint">Tap or drag to place the pin</p>}
      {pinMode && (
        <div className={`pin-wrap ${ride.phase === 'dropoff' ? 'is-dropoff' : 'is-pickup'}`} aria-hidden="true">
          {ride.phase === 'dropoff' ? <IconDropoff width={40} height={40} /> : <IconPickup width={40} height={40} />}
          <div className="pin-shadow" />
        </div>
      )}
      {onTrip && <SosButton onClick={() => setSosOpen(true)} />}
      {!pinMode && !onTrip && !(showDrive && guard.page === 'rates') && (
        <div className="topbar">
          <span />
          <IconButton label="Recenter" onClick={() => mapRef.current?.flyTo(ride.camera.center, ride.camera.zoom)}>
            <IconLocate />
          </IconButton>
        </div>
      )}
      {pinMode && (
        <div className="topbar">
          <IconButton label="Back" onClick={ride.backToMap}>
            <IconBack />
          </IconButton>
          <IconButton label="Recenter" onClick={() => mapRef.current?.flyTo(ride.camera.center, ride.camera.zoom)}>
            <IconLocate />
          </IconButton>
        </div>
      )}
      {onTrip && (
        <div className="topbar trip-top">
          <span />
          <IconButton label="Recenter" onClick={() => mapRef.current?.flyTo(ride.camera.center, ride.camera.zoom)}>
            <IconLocate />
          </IconButton>
        </div>
      )}
      {mapsEnv().publicOsm && (
        <p className="osm-credit">
          Routing and search ©{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap
          </a>{' '}
          contributors ·{' '}
          <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">
            Fix the map
          </a>
        </p>
      )}
      {panelHidden && (
        <button type="button" className="panel-reopen" onClick={() => setPanelHidden(false)}>
          Show panel
        </button>
      )}
      <div className={`sheet-slot${panelHidden ? ' is-hidden' : ''}`} ref={sheetRef} hidden={panelHidden}>
        {showSignIn && (
          <SignInCard
            appName={operator.appName}
            logo={publicUrl(operator.logo)}
            description={operator.description}
            termsUrl={operator.legal.termsUrl}
            privacyUrl={operator.legal.privacyUrl}
            busy={busy}
            error={authError}
            notice={authNotice}
            onGoogle={() => {
              setBusy(true)
              setAuthError('')
              setAuthNotice('')
              void auth
                .signInWithGoogle()
                .then((result) => {
                  if (result.status === 'session') setSession(result.session)
                  if (result.status === 'redirect') setAuthNotice('Continue in the Google window.')
                })
                .catch(() => setAuthError('Google sign-in is unavailable.'))
                .finally(() => setBusy(false))
            }}
            onEmail={(email) => {
              setBusy(true)
              setAuthError('')
              setAuthNotice('')
              void auth
                .signInWithEmail(email)
                .then((result) => {
                  if (result.status === 'session') setSession(result.session)
                  if (result.status === 'link_sent') setAuthNotice('Check your email for a sign-in link.')
                })
                .catch(() => setAuthError('Check the email and try again.'))
                .finally(() => setBusy(false))
            }}
          />
        )}
        {!showSignIn && ride.shared && <SharedTripView trip={ride.shared} />}
        {!showSignIn && !ride.shared && after?.stage === 'rate' && (
          <RatingScreen
            car={after.car}
            title={ratingTarget(after).title}
            lede={ratingTarget(after).lede}
            note={ratingTarget(after).note}
            onSubmit={(stars, note) => {
              ride.service.saveRating({ rideId: after.receiptId, stars, note })
              if (ride.settings.tipsEnabled) setAfter({ ...after, stage: 'tip' })
              else {
                setAfter(null)
                setReceiptId(after.receiptId)
                setTab('history')
              }
            }}
            onSkip={() => {
              if (ride.settings.tipsEnabled) setAfter({ ...after, stage: 'tip' })
              else {
                setAfter(null)
                setTab('history')
              }
            }}
          />
        )}
        {!showSignIn && !ride.shared && after?.stage === 'tip' && (
          <TipPrompt
            onTip={(cents) => {
              ride.applyTip(after.receiptId, cents)
              setReceiptId(after.receiptId)
              setAfter(null)
              setTab('history')
            }}
            onSkip={() => {
              setReceiptId(after.receiptId)
              setAfter(null)
              setTab('history')
            }}
          />
        )}
        {showDrive && guard.page === 'account' && session && (
          <DriverAccount
            session={session}
            onSwitchToRiding={openRiderHome}
            onSignOut={() => {
              void signOutNow()
            }}
          />
        )}
        {showDrive && guard.page && guard.page !== 'account' && (
          <DriverDesk
            initialView={driverView(launch.screen)}
            page={guard.page}
            initialOnline={launch.screen !== 'driver-offline'}
            focusRequestId={launch.screen === 'driver-new' ? 'jamie' : launch.screen === 'driver-stop' ? 'sam' : undefined}
            acceptStops={launch.screen === 'driver-stop'}
            savedFilters={
              liveDriverProfile
                ? {
                    minRiderRating: liveDriverProfile.minimumRiderRating,
                    includeNewRiders: liveDriverProfile.includeNewRiders,
                    reviewsBeforeRated: operator.service.reviewsBeforeRated,
                    acceptStops: liveDriverProfile.acceptsStops,
                    maxWaitMinutes: liveDriverProfile.maxStopWaitMinutes ?? 10,
                  }
                : undefined
            }
            onFiltersChange={
              backend.kind === 'mock'
                ? undefined
                : (filters: DriverFilters) => {
                    const current = liveDriverProfile ?? {
                      firstName: session?.name.split(' ')[0] || 'Driver',
                      acceptsPets: false,
                      petFeeCents: 0,
                      petCleaningCapCents: null,
                      minimumRiderRating: null,
                      includeNewRiders: true,
                      acceptsStops: false,
                      maxStopWaitMinutes: 10,
                    }
                    const next: DriverProfileRecord = {
                      ...current,
                      minimumRiderRating: filters.minRiderRating,
                      includeNewRiders: filters.includeNewRiders,
                      acceptsStops: filters.acceptStops,
                      maxStopWaitMinutes: filters.maxWaitMinutes,
                    }
                    setLiveDriverProfile(next)
                    void data.driver.saveProfile(next).catch(() => setAuthError('Could not save driver filters.'))
                  }
            }
            vehicleSeats={liveVehicle?.seats ?? null}
            onSeatsChange={
              backend.kind === 'mock' || !liveVehicle
                ? undefined
                : (seats) => {
                    const next = { ...liveVehicle, seats }
                    setLiveVehicle(next)
                    void data.driver.saveVehicle(next).catch(() => setAuthError('Could not save the seat count.'))
                  }
            }
            idleDemo={launch.screen === 'driver-positioning'}
            reviewsBeforeRated={operator.service.reviewsBeforeRated}
            onNavigate={openDrive}
            vehicle={liveVehicle ?? undefined}
            vehicleLabel={
              liveVehicle && (liveVehicle.make || liveVehicle.model)
                ? `${liveVehicle.make} ${liveVehicle.model}${liveVehicle.color ? ` · ${liveVehicle.color}` : ''}`.trim()
                : undefined
            }
            onVehicleChange={
              backend.kind === 'mock'
                ? undefined
                : (next) => {
                    const current = liveVehicle ?? {
                      ...next,
                      make: '',
                      model: '',
                      color: '',
                      modelYear: null,
                      plate: '',
                      seats: null,
                    }
                    const patch = { ...current, ...next }
                    setLiveVehicle(patch)
                    void data.driver.saveVehicle(patch).then(setLiveVehicle).catch(() => setAuthError('Could not save the vehicle.'))
                  }
            }
            earnings={driveEarnings}
            payouts={drivePayouts}
            onInstantPreference={
              backend.kind === 'supabase'
                ? (enabled) => setDriverInstantPayout(supabaseClient(backend), enabled)
                : undefined
            }
            onConfirmInstant={
              backend.kind === 'supabase'
                ? (amountCents, feeCents) => confirmDriverInstantPayout(supabaseClient(backend), amountCents, feeCents)
                : undefined
            }
            onAppealDispute={
              backend.kind === 'supabase'
                ? (disputeId, note) => appealDriverDispute(supabaseClient(backend), disputeId, note)
                : undefined
            }
            offlineSignal={driverOfflineSignal}
            liveRequests={backend.kind === 'supabase' ? liveRequests : undefined}
            liveTrip={backend.kind === 'supabase' ? liveTripRequest : undefined}
            livePilotMode={backend.kind === 'supabase' ? livePilotMode : false}
            onLiveAccept={(request) => {
              if (!liveTripId) return
              void ridesActionWithKey(supabaseClient(backend), backend, 'accept', { tripId: liveTripId }).then(() => {
                setLiveRequests([])
                setLiveTripRequest(request)
              })
            }}
            onLiveDecline={() => {
              if (!liveTripId) return
              void ridesActionWithKey(supabaseClient(backend), backend, 'decline', { tripId: liveTripId }).then(() => {
                setLiveRequests([])
                setLiveTripRequest(null)
                setLiveTripId(null)
              })
            }}
            onLiveArrive={() => {
              if (!liveTripId) return false
              return ridesActionWithKey(supabaseClient(backend), backend, 'arrive', { tripId: liveTripId })
                .then(() => {
                  setLiveTripRequest((current) => (current ? { ...current, tripStatus: 'arrived' } : current))
                  return true
                })
                .catch((error: Error) => {
                  setRideNotice({ kind: 'trip-update', title: 'Not at pickup', body: error.message })
                  return false
                })
            }}
            onLiveStart={() => {
              if (!liveTripId) return
              return ridesActionWithKey(supabaseClient(backend), backend, 'start', { tripId: liveTripId })
                .then(() => {
                  setLiveTripRequest((current) => (current ? { ...current, tripStatus: 'in_trip' } : current))
                })
                .catch((error: Error) => {
                  setRideNotice({ kind: 'trip-update', title: 'Trip not started', body: error.message })
                  throw error
                })
            }}
            onLiveEnd={() => {
              if (!liveTripId) return
              return ridesActionWithKey(supabaseClient(backend), backend, 'complete', { tripId: liveTripId }).then(() => {
                setLiveTripRequest(null)
                setLiveTripId(null)
                void data.driver.earnings().then(setLiveEarnings)
              })
            }}
            onLiveSimulate={() => {
              if (!liveTripId) return
              const pickup = liveTripRequest ? { lat: liveTripRequest.latitude, lng: liveTripRequest.longitude } : null
              const onTrip = liveTripRequest?.tripStatus === 'in_trip'
              if (onTrip && liveSimIndex.current === 0 && liveRoute.length > 1) liveSimIndex.current = 1
              const route = liveRoute.length > 0 ? liveRoute : pickup ? [pickup] : []
              if (route.length === 0) return
              const leg = onTrip ? route : pickup ? [pickup] : route
              const index = Math.min(liveSimIndex.current, leg.length - 1)
              const point = leg[index] ?? leg[leg.length - 1]
              if (!point) return
              liveSimIndex.current = Math.min(index + 1, leg.length - 1)
              void ridesActionWithKey(supabaseClient(backend), backend, 'simulate', {
                tripId: liveTripId,
                lat: point.lat,
                lng: point.lng,
              })
            }}
            onOnlineChange={(online) => {
              if (!online) {
                setDriverOnline(false)
                return true
              }
              if (launch.freeze) {
                setDriverOnline(true)
                return true
              }
              if (locationAllowed) {
                setDriverOnline(true)
                return true
              }
              void locationPermissionState().then((state) => {
                setLocationChecked(true)
                if (state === 'granted') {
                  setLocationAllowed(true)
                  setDriverOnline(true)
                  return
                }
                if (state === 'denied') {
                  setDriverOnline(false)
                  setDriverOfflineSignal((value) => value + 1)
                  setRideNotice({
                    kind: 'trip-update',
                    title: 'Location needed',
                    body: 'Location is required to go online. You are offline.',
                  })
                  return
                }
                if (!locationChecked || state === 'prompt') setLocationPrompt(true)
              })
              return true
            }}
            onRideOffer={(offer) => {
              if (liveTripRequest) {
                setRideNotice((current) => (current?.title === 'Ride offer' ? null : current))
                return
              }
              void announceRideNotice({
                kind: 'ride-offer',
                title: 'Ride offer',
                body: `${offer.riderName} · ${offer.fareLabel}`,
                lockBody: 'A ride offer is waiting.',
              })
            }}
            onPublishRates={
              backend.kind === 'mock'
                ? undefined
                : (rates) => {
                    void data.driver.saveRates(rates).catch(() => setAuthError('Could not save the rates.'))
                  }
            }
          />
        )}
        {!showSignIn && !ride.shared && !after && !showDrive && tab === 'ride' && ride.phase === 'home' && planner === 'stops' && (
          <StopsCompare
            pickupLabel={ride.pickup?.name ?? 'Pickup'}
            dropoffLabel={ride.dropoff?.name ?? 'Drop-off'}
            stop={ride.stops[0] ?? null}
            onSearch={(query, signal) => ride.searchPlaces(query, signal)}
            onPickStop={(place) => ride.setStops(place ? [place] : [])}
            onWait={() => {
              setPlanner(null)
              void ride.requestFromHome()
            }}
            onTwoRides={() => {
              setPlanner(null)
              void ride.requestFromHome()
            }}
            onClose={() => setPlanner(null)}
          />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && ride.phase === 'home' && planner === 'schedule' && (
          <ScheduleRide
            saved={savedRides}
            onSave={(saved) => {
              if (backend.kind === 'mock') {
                setSavedRides((current) => [...current, saved])
                return
              }
              void data.savedRides
                .save({
                  when: saved.when,
                  pickupLabel: saved.pickupLabel,
                  dropoffLabel: saved.dropoffLabel,
                  latitude: saved.latitude,
                  longitude: saved.longitude,
                  areaId: 'little-italy',
                })
                .then((row) =>
                  setSavedRides((current) => [
                    ...current,
                    {
                      id: row.id,
                      when: row.when,
                      pickupLabel: row.pickupLabel,
                      dropoffLabel: row.dropoffLabel,
                      latitude: row.latitude,
                      longitude: row.longitude,
                    },
                  ]),
                )
            }}
            onClose={() => setPlanner(null)}
          />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && planner === 'due' && (
          <SchedulePrompt
            pickupLabel="Little Italy"
            dropoffLabel="Balboa Park"
            onOpen={() => {
              setPlanner(null)
              void ride.prefillSavedRide('Little Italy', 'Balboa Park')
            }}
            onIgnore={() => {
              setSavedRides((current) => ignoreSavedRide(current, 'due'))
              setPlanner(null)
            }}
          />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && ride.phase === 'home' && !planner && launch.screen === 'fleet' && (
          <FleetDashboard />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && ride.phase === 'home' && !planner && launch.screen === 'av-consent' && (
          <DriverlessConsentDemo />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && ride.phase === 'home' && !planner && compareOpen && ride.pickup && ride.dropoff && (
          <CompareOperators
            trip={{ pickup: ride.pickup, dropoff: ride.dropoff }}
            onPickHome={() => {
              setCompareOpen(false)
              void ride.requestFromHome()
            }}
            onClose={() => setCompareOpen(false)}
          />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && ride.phase === 'home' && !planner && !compareOpen && launch.screen !== 'fleet' && launch.screen !== 'av-consent' && (
          <HomeCard
            pickup={ride.pickup}
            dropoff={ride.dropoff}
            outside={ride.outside}
            locating={ride.locating}
            offerSamplePickup={ride.offerSamplePickup}
            areaName={ride.settings.areaName}
            hasArea={Boolean(ride.area)}
            onChangePickup={ride.openPickup}
            onChooseDropoff={ride.openDropoff}
            onRequest={() => void ride.requestFromHome()}
            onAddStops={() => setPlanner('stops')}
            onSchedule={() => setPlanner('schedule')}
            onCompareOperators={() => setCompareOpen(true)}
            onUseLocation={() => void ride.useDeviceLocation()}
            onUseSamplePickup={ride.useSamplePickup}
            wheelchairAccessibleOnly={ride.filters.wheelchairAccessibleOnly}
            onWheelchairAccessibleOnly={(wheelchairAccessibleOnly) =>
              ride.setFilters({ ...ride.filters, wheelchairAccessibleOnly })
            }
            savedPlaces={savedPlaces.map((place) => ({ id: place.id, name: place.name }))}
            onPickSaved={(id) => {
              const place = savedPlaces.find((item) => item.id === id)
              if (!place) return
              ride.setPickup({
                id: place.id,
                name: place.name,
                subtitle: place.subtitle,
                lat: place.latitude,
                lng: place.longitude,
              })
            }}
          />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && pinMode && (
          <ChooseSpotSheet
            title={ride.phase === 'pickup' ? 'Choose a pickup' : 'Choose a dropoff'}
            confirmLabel={ride.phase === 'pickup' ? 'Confirm pickup' : 'Confirm dropoff'}
            query={ride.query}
            onQueryChange={ride.setQuery}
            results={ride.results}
            onSelect={ride.selectSearch}
            selected={ride.draftReady ? ride.draft : null}
            blockedMessage={ride.blockedMessage}
            areaNote={
              ride.phase === 'pickup'
                ? 'Pickups must be inside the highlighted area. Drop-offs can be anywhere.'
                : null
            }
            onConfirm={() => void ride.confirmSpot()}
            searchStatus={ride.searchStatus}
            onUseLocation={() => void ride.useDeviceLocation()}
            kind={ride.phase === 'pickup' ? 'pickup' : 'dropoff'}
          />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && ride.consentForId && ride.phase !== 'booked' && (
          <DriverlessConsentScreen
            vehicleName={consentVehicle(ride.pool, ride.consentForId).name}
            fleetName={consentVehicle(ride.pool, ride.consentForId).fleetName}
            photoUrl="/vehicles/northline.svg"
            agreedAt={ride.driverlessConsent?.agreedAt ?? null}
            onAgree={() => ride.agreeDriverless()}
          />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && ride.phase === 'request' && !ride.consentForId && compareOpen && ride.pickup && ride.dropoff && (
          <CompareOperators
            trip={{ pickup: ride.pickup, dropoff: ride.dropoff }}
            onPickHome={() => setCompareOpen(false)}
            onClose={() => setCompareOpen(false)}
          />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && ride.phase === 'request' && !ride.consentForId && !compareOpen && (
          <RequestCard
            standbySeconds={ride.settings.standbyWindowSeconds}
            remainingSeconds={ride.remainingSeconds}
            standbyActive={ride.standbyActive}
            askedCount={ride.askedCount}
            filters={ride.filters}
            onFilters={ride.setFilters}
            options={ride.list}
            selectedId={ride.selectedId}
            onSelect={ride.selectFare}
            timeZone={ride.settings.timezone}
            onConfirm={() => void ride.confirmFare()}
            onWaitAgain={ride.waitAgain}
            onCancel={ride.cancelRequest}
            onCompareOperators={() => setCompareOpen(true)}
          />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && ride.phase === 'reprice' && ride.reprice && (
          <section className="sheet" aria-labelledby="reprice-title">
            <h1 id="reprice-title">Price updated</h1>
            <p className="lede">The fare is now {formatCents(ride.reprice.totalCents)}. It locks when you confirm.</p>
            <p className="car">
              {ride.reprice.firstName} · {ride.reprice.make} {ride.reprice.model}
            </p>
            <OperatorCheckLabel label={riderLabelFor(ride.reprice.operatorChecks)} />
            <PrimaryButton onClick={() => void ride.acceptPrice()}>
              Confirm {formatCents(ride.reprice.totalCents)}
            </PrimaryButton>
            <button type="button" className="text-btn" onClick={ride.declinePrice}>
              Back to fares
            </button>
          </section>
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && onTrip && trip && (
          <TripCard
            trip={trip}
            timeZone={ride.settings.timezone}
            checkLabel={riderLabelFor(trip.option.operatorChecks)}
            onShare={() => void ride.share()}
            onEnteredCar={() => void ride.enterCar()}
            onEnd={() => {
              const vehicleKind = trip.vehicleKind
              const fleetName = trip.fleetName
              void ride.endTrip().then((done) => {
                if (!done) return
                setAfter({ stage: 'rate', receiptId: done.id, car: done.car, vehicleKind, fleetName })
                if (backend.kind === 'supabase') {
                  void data.history.list().then(async (items) => {
                    setLiveHistory(items)
                    const receipts: Record<string, Receipt> = {}
                    for (const item of items) {
                      const receipt = await data.history.receipt(item.id)
                      if (receipt) receipts[item.id] = receipt
                    }
                    setLiveReceipts(receipts)
                  })
                }
              })
            }}
            onCancel={() => void ride.cancelTrip()}
            onCommand={(command: RiderCommand) => setFleetNote(riderCommandNote(command))}
            commandNote={fleetNote}
            onReport={() => {
              setSafetySource('trip')
              setSafetyOpen(true)
            }}
          />
        )}
        {!showSignIn && !ride.shared && !after && !showDrive && tab === 'history' && !openReceipt && (
          <HistoryScreen items={historyItems} timeZone={ride.settings.timezone} onOpen={setReceiptId} />
        )}
        {!showSignIn && !ride.shared && !after && !showDrive && tab === 'history' && openReceipt && (
          <ReceiptView
            receipt={openReceipt}
            timeZone={ride.settings.timezone}
            onBack={() => setReceiptId(null)}
            onReport={() => {
              setSafetySource('receipt')
              setSafetyOpen(true)
            }}
          />
        )}
        {!showSignIn && !ride.shared && !after && !showDrive && tab === 'account' && accountView === 'payment' && (
          <PaymentScreen provider={operator.payments.provider} onBack={() => setAccountView('main')} />
        )}
        {!showSignIn && !ride.shared && !after && !showDrive && tab === 'account' && accountView === 'help' && operator.support.enabled && (
          <HelpScreen
            email={operator.support.email}
            phone={operator.support.phone}
            helpUrl={operator.support.helpUrl}
            onBack={() => setAccountView('main')}
          />
        )}
        {!showSignIn && !ride.shared && !after && !showDrive && tab === 'account' && accountView === 'onboarding' && (
          <DriverGate
            appName={operator.appName}
            status={driverStatus === 'approved' ? 'none' : driverStatus}
            onRequestApproval={() => {
              if (backend.kind === 'mock') {
                localStorage.setItem(driverStatusKey, 'pending')
                setDriverStatus('pending')
                setAccountView('main')
                return
              }
              void data.driver
                .applyToDrive()
                .then(() => auth.refresh())
                .then((next) => {
                  setSession(next)
                  setAccountView('main')
                })
                .catch(() => setAuthError('Could not send the driver application.'))
            }}
            onBackToRider={() => setAccountView('main')}
          />
        )}
        {!showSignIn && !ride.shared && !after && !showDrive && tab === 'account' && accountView === 'main' && session && (
          <AccountScreen
            appName={operator.appName}
            description={operator.description}
            session={session}
            role={role}
            onDriveWithUs={() => setAccountView('onboarding')}
            onSwitchToDriving={() => openDrive('home')}
            theme={theme}
            onTheme={setTheme}
            settings={ride.settings}
            emergencyName={emergency.name}
            emergencyPhone={emergency.phone}
            onEmergency={saveEmergency}
            supportEnabled={operator.support.enabled}
            termsUrl={operator.legal.termsUrl}
            privacyUrl={operator.legal.privacyUrl}
            notificationPermission={notifyPerm}
            onEnableNotifications={() => void enableNotifications()}
            onOpenPayment={() => setAccountView('payment')}
            onOpenHelp={() => setAccountView('help')}
            onSignOut={() => {
              void signOutNow()
            }}
          />
        )}
        {ride.shareUrl && (
          <p className="share-box">
            <a href={ride.shareUrl}>{ride.shareUrl}</a>
            <button type="button" className="text-btn" onClick={ride.clearShare}>
              Close
            </button>
          </p>
        )}
        {ride.notice && (
          <p className="toast" role="status">
            {ride.notice}
            <button type="button" className="text-btn" onClick={ride.clearNotice}>
              Dismiss
            </button>
          </p>
        )}
        {locationPrompt && (
          <PermissionPrompt
            kind="location-online"
            onAllow={() => {
              void requestLocationPermission().then((allowed) => {
                setLocationPrompt(false)
                if (allowed) {
                  setLocationAllowed(true)
                  setDriverOnline(true)
                  return
                }
                setLocationAllowed(false)
                setDriverOnline(false)
                setDriverOfflineSignal((value) => value + 1)
                setRideNotice({
                  kind: 'trip-update',
                  title: 'Location needed',
                  body: 'Location is required to go online. You are offline.',
                })
              })
            }}
            onSkip={() => {
              setLocationPrompt(false)
              setDriverOnline(false)
              setDriverOfflineSignal((value) => value + 1)
              setRideNotice({
                kind: 'trip-update',
                title: 'Location needed',
                body: 'Location is required to go online. You are offline.',
              })
            }}
          />
        )}
        {notifyPrompt && (
          <PermissionPrompt
            kind="notifications"
            onAllow={() => void confirmNotifications()}
            onSkip={() => setNotifyPrompt(false)}
          />
        )}
        {rideNotice && (
          <p className="toast" role="status">
            {rideNotice.title}: {rideNotice.body}
            <button type="button" className="text-btn" onClick={() => setRideNotice(null)}>
              Dismiss
            </button>
          </p>
        )}
        {guardNotice && !showDrive && (
          <p className="toast" role="status">
            {guardNotice}
            <button type="button" className="text-btn" onClick={() => setGuardNotice('')}>
              Dismiss
            </button>
          </p>
        )}
        {showTabs && showDrive && guard.page && (
          <DriverTabBar page={guard.page} onChange={openDrive} />
        )}
        {showTabs && !showDrive && <TabBar tab={tab} onChange={setTab} />}
      </div>
      {sosOpen && trip && (
        <SosSheet
          text={sosText}
          contactName={emergency.name}
          contactPhone={emergency.phone}
          onCall911={
            trip.vehicleKind === 'autonomous'
              ? () => setFleetNote(riderCommandNote('emergency'))
              : undefined
          }
          onClose={() => setSosOpen(false)}
        />
      )}
      {safetyOpen && (
        <div className="scrim">
          <SafetyReport
            onSubmit={(details) => {
              ride.reportSafety(safetySource, details)
              setSafetyOpen(false)
            }}
            onClose={() => setSafetyOpen(false)}
          />
        </div>
      )}
    </div>
  )
}

function storedTheme(): ThemeChoice {
  const saved = localStorage.getItem('ui-theme')
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved
  return 'system'
}

function drivePathForScreen(screen: string | null): string | null {
  if (screen === 'driver-earnings') return '/drive/earnings'
  if (screen === 'driver-rates') return '/drive/rates'
  if (screen === 'driver-hotspots') return '/drive/hotspots'
  if (screen?.startsWith('driver')) return '/drive'
  return null
}

function driverView(screen: string | null): DriverView {
  if (screen === 'driver-offer' || screen === 'driver-new' || screen === 'driver-stop') return 'offer'
  if (screen === 'driver-nav') return 'navigate'
  if (screen === 'driver-arrived') return 'arrived'
  if (screen === 'driver-trip') return 'trip'
  if (screen === 'driver-earnings') return 'earnings'
  if (screen === 'driver-rates') return 'rates'
  if (screen === 'driver-hotspots') return 'hotspots'
  return 'home'
}

function initialTab(screen: string | null): TabId {
  if (screen === 'history' || screen === 'receipt') return 'history'
  if (screen === 'account' || screen === 'payment' || screen === 'help') return 'account'
  return 'ride'
}

function markersFor(ride: ReturnType<typeof useRide>, ownDriverPoint: LngLat | null = null): MapMarker[] {
  const markers: MapMarker[] = []
  if (ride.shared) {
    markers.push(
      { id: 'pickup', point: ride.shared.pickup, label: ride.shared.pickupLabel, kind: 'pickup' },
      { id: 'dropoff', point: ride.shared.dropoff, label: ride.shared.dropoffLabel, kind: 'dropoff' },
    )
    if (ride.shared.driver) {
      markers.push({ id: 'driver', point: ride.shared.driver, label: 'Driver', kind: 'driver' })
    }
    return markers
  }
  if (ride.phase !== 'pickup' && ride.pickup) {
    markers.push({ id: 'pickup', point: ride.pickup, label: ride.pickup.name, kind: 'pickup' })
  }
  if (ride.phase !== 'dropoff' && ride.dropoff) {
    markers.push({ id: 'dropoff', point: ride.dropoff, label: ride.dropoff.name, kind: 'dropoff' })
  }
  if (ride.trip && ride.driverPoint && locationSharing(ride.trip.leg).driver) {
    markers.push({ id: 'driver', point: ride.driverPoint, label: 'Driver', kind: 'driver' })
  } else if (ownDriverPoint) {
    markers.push({ id: 'driver', point: ownDriverPoint, label: 'You', kind: 'driver' })
  }
  if (ride.trip?.leg === 'to-pickup' && ride.riderPoint) {
    markers.push({ id: 'rider', point: ride.riderPoint, label: 'You', kind: 'rider' })
  }
  return markers
}
