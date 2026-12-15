import { useEffect, useMemo, useRef, useState } from 'react'
import { operator } from '../operator.config'
import { createAuthService } from './auth/MockAuthService'
import type { Session } from './auth/types'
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
import { IconBack, IconLocate } from './components/Icons'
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
import { OperatorCheckLabel } from './components/OperatorCheckLabel'
import { riderLabelFor } from './regions/active'
import { roleFromDriverStatus } from './auth/roles'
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
import { notificationPermission, requestNotificationPermission, type NotifyPermission } from './platform'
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

export function App() {
  const launch = useMemo(() => parseLaunchUrl(window.location.href), [])
  const initialPath = entryPath()
  const auth = useRef(createAuthService()).current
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
  const [after, setAfter] = useState<null | { stage: 'rate' | 'tip'; receiptId: string; car: string }>(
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
  const [busy, setBusy] = useState(false)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  const [planner, setPlanner] = useState<'stops' | 'schedule' | 'due' | null>(
    launch.screen === 'stops' ? 'stops' : launch.screen === 'schedule' ? 'schedule' : launch.screen === 'schedule-due' ? 'due' : null,
  )
  const [savedRides, setSavedRides] = useState<SavedRide[]>([])
  const role = roleFromDriverStatus(driverStatus)
  const guard = driveGuard(role, pathname)
  const showDrive = guard.allowed && guard.page !== null && Boolean(session)

  useEffect(() => {
    const onPop = () => setPathname(appPathname())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (guard.allowed) return
    window.history.replaceState({}, '', `${withBase('/')}${window.location.search}`)
    setPathname('/')
    setGuardNotice('That page is for approved drivers.')
  }, [guard.allowed])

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

  useEffect(() => {
    let cancel = false
    void (async () => {
      if (launch.screen === 'signin') {
        await auth.signOut()
        if (!cancel) {
          setSession(null)
          setAuthReady(true)
        }
        return
      }
      const existing = auth.current()
      if (existing || launch.trip) {
        if (!cancel) {
          setSession(existing)
          setAuthReady(true)
        }
        return
      }
      if (launch.screen || isDrivePath(initialPath) || demoMode) {
        const next = await auth.signInWithGoogle()
        if (!cancel) {
          setSession(next)
          setAuthReady(true)
        }
        return
      }
      if (!cancel) {
        setSession(null)
        setAuthReady(true)
      }
    })()
    return () => {
      cancel = true
    }
  }, [auth, initialPath, launch.screen, launch.trip])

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
  }, [dark, theme])

  useEffect(() => {
    void notificationPermission().then(setNotifyPerm)
  }, [])

  useEffect(() => {
    if (!ride.ready) return
    mapRef.current?.flyTo(ride.camera.center, ride.camera.zoom)
  }, [ride.camera, ride.ready])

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

  const styleUrl = dark ? operator.map.darkStyleUrl : operator.map.lightStyleUrl
  const pinMode = ride.phase === 'pickup' || ride.phase === 'dropoff'
  const onTrip = Boolean(ride.trip) && ride.phase === 'booked'
  const showTabs = !pinMode && !ride.shared && !after
  const markers = markersFor(ride)

  async function enableNotifications() {
    const next = await requestNotificationPermission()
    setNotifyPerm(next)
  }

  function saveEmergency(name: string, phone: string) {
    const next = { name, phone }
    setEmergency(next)
    localStorage.setItem(emergencyKey, JSON.stringify(next))
  }

  const trip = ride.trip
  const sosPoint =
    trip && (trip.leg === 'to-pickup' ? (ride.riderPoint ?? trip.pickupPoint) : (ride.driverPoint ?? trip.driver))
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

  const openReceipt = receiptId ? ride.service.receipt(receiptId) : null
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
          onUserMove={(point) => void ride.onMapMove(point)}
        />
      )}
      {pinMode && <p className="hint">Drag to select a spot</p>}
      {pinMode && (
        <div className="pin-wrap" aria-hidden="true">
          <div className="pin" />
          <div className="pin-shadow" />
        </div>
      )}
      {onTrip && <SosButton onClick={() => setSosOpen(true)} />}
      {!pinMode && !onTrip && (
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
      <div className="sheet-slot" ref={sheetRef}>
        {showSignIn && (
          <SignInCard
            appName={operator.appName}
            logo={publicUrl(operator.logo)}
            description={operator.description}
            termsUrl={operator.legal.termsUrl}
            privacyUrl={operator.legal.privacyUrl}
            busy={busy}
            error={authError}
            onGoogle={() => {
              setBusy(true)
              setAuthError('')
              void auth
                .signInWithGoogle()
                .then(setSession)
                .catch(() => setAuthError('Google sign-in is unavailable.'))
                .finally(() => setBusy(false))
            }}
            onEmail={(email) => {
              setBusy(true)
              setAuthError('')
              void auth
                .signInWithEmail(email)
                .then(setSession)
                .catch(() => setAuthError('Check the email and try again.'))
                .finally(() => setBusy(false))
            }}
          />
        )}
        {!showSignIn && ride.shared && <SharedTripView trip={ride.shared} />}
        {!showSignIn && !ride.shared && after?.stage === 'rate' && (
          <RatingScreen
            car={after.car}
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
              void auth.signOut().then(() => setSession(null))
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
            reviewsBeforeRated={operator.service.reviewsBeforeRated}
            onNavigate={openDrive}
          />
        )}
        {!showSignIn && !ride.shared && !after && !showDrive && tab === 'ride' && ride.phase === 'home' && planner === 'stops' && (
          <StopsCompare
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
            onSave={(saved) => setSavedRides((current) => [...current, saved])}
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
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && ride.phase === 'home' && !planner && (
          <HomeCard
            pickup={ride.pickup}
            dropoff={ride.dropoff}
            outside={ride.outside}
            onChangePickup={ride.openPickup}
            onChooseDropoff={ride.openDropoff}
            onRequest={() => void ride.requestFromHome()}
            onAddStops={() => setPlanner('stops')}
            onSchedule={() => setPlanner('schedule')}
            wheelchairAccessibleOnly={ride.filters.wheelchairAccessibleOnly}
            onWheelchairAccessibleOnly={(wheelchairAccessibleOnly) =>
              ride.setFilters({ ...ride.filters, wheelchairAccessibleOnly })
            }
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
          />
        )}
        {!showSignIn && !ride.shared && !after && tab === 'ride' && !showDrive && ride.phase === 'request' && (
          <RequestCard
            standbySeconds={ride.settings.standbyWindowSeconds}
            remainingSeconds={ride.remainingSeconds}
            standbyActive={ride.standbyActive}
            askedCount={ride.askedCount}
            filters={ride.filters}
            onFilters={ride.setFilters}
            options={ride.standbyActive ? [] : ride.list}
            selectedId={ride.selectedId}
            onSelect={ride.selectFare}
            timeZone={ride.settings.timezone}
            onConfirm={() => void ride.confirmFare()}
            onWaitAgain={ride.waitAgain}
            onCancel={ride.cancelRequest}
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
              void ride.endTrip().then((done) => {
                if (!done) return
                setAfter({ stage: 'rate', receiptId: done.id, car: done.car })
              })
            }}
            onCancel={() => void ride.cancelTrip()}
            onReport={() => {
              setSafetySource('trip')
              setSafetyOpen(true)
            }}
          />
        )}
        {!showSignIn && !ride.shared && !after && !showDrive && tab === 'history' && !openReceipt && (
          <HistoryScreen items={ride.service.history()} timeZone={ride.settings.timezone} onOpen={setReceiptId} />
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
              localStorage.setItem(driverStatusKey, 'pending')
              setDriverStatus('pending')
              setAccountView('main')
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
              void auth.signOut().then(() => setSession(null))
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

function markersFor(ride: ReturnType<typeof useRide>): MapMarker[] {
  const markers: MapMarker[] = []
  if (ride.shared) {
    markers.push(
      { id: 'pickup', point: ride.shared.pickup, label: ride.shared.pickupLabel, kind: 'pickup' },
      { id: 'dropoff', point: ride.shared.dropoff, label: ride.shared.dropoffLabel, kind: 'dropoff' },
      { id: 'driver', point: ride.shared.driver, label: 'Driver', kind: 'driver' },
    )
    return markers
  }
  if (ride.phase !== 'pickup' && ride.pickup) {
    markers.push({ id: 'pickup', point: ride.pickup, label: ride.pickup.name, kind: 'pickup' })
  }
  if (ride.phase !== 'dropoff' && ride.dropoff) {
    markers.push({ id: 'dropoff', point: ride.dropoff, label: ride.dropoff.name, kind: 'dropoff' })
  }
  if (ride.trip && ride.driverPoint) {
    markers.push({ id: 'driver', point: ride.driverPoint, label: 'Driver', kind: 'driver' })
  }
  if (ride.trip?.leg === 'to-pickup' && ride.riderPoint) {
    markers.push({ id: 'rider', point: ride.riderPoint, label: 'You', kind: 'rider' })
  }
  return markers
}
