import { useEffect, useMemo, useRef, useState } from 'react'
import { formatBps, formatCents } from '../domain/money'
import { defaultDriverFilters, requestPasses, type DriverFilters, type RiderRequest } from '../domain/driverWork'
import { appleMapsNavigate, googleMapsNavigate } from '../domain/navigation'
import { driverVisibleRider } from '../domain/visibility'
import { groupedHotspots } from '../engine/stub'
import { sampleHotspots, sampleRequests } from '../driver/samples'
import {
  demoDriverPayouts,
  emptyDriverPayouts,
  instantQuote,
  type DriverPayoutView,
} from '../driver/payouts'
import type { DriverRatesRecord, EarningRecord } from '../data/records'
import type { VehicleAccess } from '../domain/vehicle'
import { demoMode } from '../demo/preview'
import { demoDriverRecommendation } from '../domain/positioning'
import { PickupWaitPanel } from './PickupWaitPanel'
import { PositioningCard, PositioningNavigateNote } from './PositioningCard'
import { PrimaryButton } from './PrimaryButton'
import { RateAssistant } from './RateAssistant'
import {
  acceptOnOperator,
  cheapestTakeRate,
  createMultiHome,
  finishRide,
  offersVisible,
  setOperatorOnline,
  type MultiHomeState,
} from '../domain/multiHome'
import { memoryAssignmentLock } from '@open-rideshare/operator-protocol'

export type DriverView = 'home' | 'offer' | 'navigate' | 'arrived' | 'trip' | 'earnings' | 'rates' | 'hotspots'

const ratingChoices: { value: number | null; label: string }[] = [
  { value: null, label: 'Any' },
  { value: 4, label: '4.0+' },
  { value: 4.5, label: '4.5+' },
  { value: 4.8, label: '4.8+' },
]

export function DriverDesk({
  initialView,
  page,
  initialOnline,
  reviewsBeforeRated,
  focusRequestId,
  acceptStops,
  savedFilters,
  onFiltersChange,
  vehicleSeats,
  onSeatsChange,
  idleDemo,
  onNavigate,
  vehicle,
  vehicleLabel,
  onVehicleChange,
  earnings,
  payouts,
  onPublishRates,
  onInstantPreference,
  onConfirmInstant,
  onAppealDispute,
  onOnlineChange,
  onRideOffer,
  offlineSignal,
  liveRequests,
  liveTrip,
  livePilotMode,
  onLiveAccept,
  onLiveDecline,
  onLiveArrive,
  onLiveStart,
  onLiveEnd,
  onLiveSimulate,
}: {
  initialView: DriverView
  page: 'home' | 'earnings' | 'rates' | 'hotspots'
  initialOnline: boolean
  reviewsBeforeRated: number
  focusRequestId?: string
  acceptStops?: boolean
  savedFilters?: DriverFilters
  onFiltersChange?: (filters: DriverFilters) => void
  vehicleSeats?: number | null
  onSeatsChange?: (seats: number) => void
  /** Demo idle home: no sample request, so the optional positioning card can show. */
  idleDemo?: boolean
  onNavigate: (page: 'home' | 'earnings' | 'rates' | 'hotspots') => void
  vehicle?: VehicleAccess
  vehicleLabel?: string
  onVehicleChange?: (next: VehicleAccess) => void
  earnings?: EarningRecord[]
  payouts?: DriverPayoutView
  onPublishRates?: (rates: DriverRatesRecord) => void
  onInstantPreference?: (enabled: boolean) => Promise<void>
  onConfirmInstant?: (amountCents: number, feeCents: number) => Promise<void>
  onAppealDispute?: (disputeId: string, note: string) => Promise<void>
  onOnlineChange?: (online: boolean) => void | boolean | Promise<void | boolean>
  onRideOffer?: (offer: { id: string; riderName: string; fareLabel: string }) => void
  /** Increment to force the desk offline after a denied location prompt. */
  offlineSignal?: number
  /** Live offers from the rides function. Demo mode leaves this unset and uses samples. */
  liveRequests?: RiderRequest[]
  liveTrip?: RiderRequest | null
  livePilotMode?: boolean
  onLiveAccept?: (request: RiderRequest) => void
  onLiveDecline?: (request: RiderRequest) => void
  onLiveArrive?: (request: RiderRequest) => void | boolean | Promise<void | boolean>
  onLiveStart?: (request: RiderRequest) => void | Promise<void>
  onLiveEnd?: (request: RiderRequest) => void | Promise<void>
  onLiveSimulate?: (request: RiderRequest) => void
}) {
  const [view, setView] = useState<DriverView>(initialView)
  useEffect(() => {
    setView((current) => {
      if (page === 'earnings' || page === 'rates' || page === 'hotspots') return page
      if (current === 'earnings' || current === 'rates' || current === 'hotspots') return 'home'
      return current
    })
  }, [page])
  const [online, setOnline] = useState(initialOnline)
  const [filters, setFilters] = useState<DriverFilters>(() => ({
    ...defaultDriverFilters(reviewsBeforeRated),
    ...(savedFilters ?? {}),
    acceptStops: savedFilters?.acceptStops ?? acceptStops ?? false,
    maxWaitMinutes: savedFilters?.maxWaitMinutes ?? (acceptStops ? 15 : 10),
  }))
  useEffect(() => {
    if (!savedFilters) return
    setFilters((current) => ({ ...current, ...savedFilters }))
  }, [savedFilters])
  const [accepted, setAccepted] = useState<RiderRequest | null>(
    liveRequests !== undefined
      ? null
      : initialView === 'navigate' || initialView === 'arrived' || initialView === 'trip'
        ? sampleRequests[0] ?? null
        : null,
  )
  const payoutView = payouts ?? (demoMode ? demoDriverPayouts : emptyDriverPayouts)
  const [earned, setEarned] = useState(earnings ?? payoutView.trips)
  const [dismissedZoneIds, setDismissedZoneIds] = useState<string[]>([])
  const [headingZoneLabel, setHeadingZoneLabel] = useState<string | null>(null)
  const multiLock = useMemo(() => memoryAssignmentLock(), [])
  const [multiHome, setMultiHome] = useState<MultiHomeState>(() => createMultiHome().state)
  useEffect(() => {
    if (earnings) setEarned(earnings)
  }, [earnings])

  const live = liveRequests !== undefined
  const visible = useMemo(
    () =>
      online && !idleDemo && offersVisible(multiHome, 'open-rideshare')
        ? (live ? liveRequests : sampleRequests).filter((request) => requestPasses(request, filters))
        : [],
    [online, idleDemo, filters, multiHome, live, liveRequests],
  )
  const offer = (focusRequestId ? visible.find((request) => request.id === focusRequestId) : undefined) ?? visible[0] ?? null
  const onlineChangeRef = useRef(onOnlineChange)
  const rideOfferRef = useRef(onRideOffer)
  const announcedOfferId = useRef<string | null>(null)
  onlineChangeRef.current = onOnlineChange
  rideOfferRef.current = onRideOffer
  useEffect(() => {
    void Promise.resolve(onlineChangeRef.current?.(online)).then((allowed) => {
      if (online && allowed === false) setOnline(false)
    })
  }, [online])
  useEffect(() => {
    if (!offlineSignal) return
    setOnline(false)
  }, [offlineSignal])
  useEffect(() => {
    if (!online || !offer) {
      announcedOfferId.current = null
      return
    }
    if (announcedOfferId.current === offer.id) return
    announcedOfferId.current = offer.id
    rideOfferRef.current?.({ id: offer.id, riderName: offer.riderName, fareLabel: formatCents(offer.fareCents) })
  }, [offer, online])
  const recommendation = useMemo(
    () => (online && !offer && !accepted ? demoDriverRecommendation(dismissedZoneIds) : null),
    [online, offer, accepted, dismissedZoneIds],
  )

  function accept(request: RiderRequest) {
    if (live) {
      onLiveAccept?.(request)
      setAccepted(request)
      setHeadingZoneLabel(null)
      setView('navigate')
      return
    }
    try {
      const next = acceptOnOperator(multiHome, multiLock, 'open-rideshare', request.id)
      setMultiHome(next)
    } catch {
      return
    }
    setAccepted(request)
    setHeadingZoneLabel(null)
    setView('navigate')
  }

  useEffect(() => {
    if (!live) return
    if (liveTrip) {
      setAccepted(liveTrip)
      setView((current) => {
        if (current === 'earnings' || current === 'rates' || current === 'hotspots') return current
        if (liveTrip.tripStatus === 'arrived') return 'arrived'
        if (liveTrip.tripStatus === 'in_trip') return 'trip'
        return 'navigate'
      })
      return
    }
    setAccepted(null)
    setView((current) => (current === 'navigate' || current === 'arrived' || current === 'trip' ? 'home' : current))
  }, [live, liveTrip])

  return (
    <>
      {view === 'home' && (
        <section className="sheet tall" aria-labelledby="driver-home-title">
          <h1 id="driver-home-title">{online ? 'You are online' : 'You are offline'}</h1>
          {livePilotMode && (
            <p className="note" role="status">
              Pilot test mode is on. Simulated movement is labeled and is not available in production.
            </p>
          )}
          <div className="presence" role="group" aria-label="Online or offline">
            <button type="button" aria-pressed={online} className={online ? 'is-on' : ''} onClick={() => setOnline(true)}>
              Online
            </button>
            <button type="button" aria-pressed={!online} className={online ? '' : 'is-on'} onClick={() => setOnline(false)}>
              Offline
            </button>
          </div>
          <DriverFiltersForm
            filters={filters}
            onChange={(next) => {
              setFilters(next)
              onFiltersChange?.(next)
            }}
          />
          {online && offer && (
            <button type="button" className="offer-peek" onClick={() => setView('offer')}>
              <strong>{offer.riderName}</strong>
              <span>
                {formatCents(offer.fareCents)} · {offer.pickupMinutes} min pickup
              </span>
            </button>
          )}
          {online && !offer && recommendation && !headingZoneLabel && (
            <PositioningCard
              recommendation={recommendation}
              onNavigate={() => setHeadingZoneLabel(recommendation.targetZoneLabel)}
              onDismiss={() => {
                setDismissedZoneIds((current) =>
                  current.includes(recommendation.targetZoneId) ? current : [...current, recommendation.targetZoneId],
                )
                setHeadingZoneLabel(null)
              }}
            />
          )}
          {online && headingZoneLabel && (
            <PositioningNavigateNote zoneLabel={headingZoneLabel} onClear={() => setHeadingZoneLabel(null)} />
          )}
          {online && !offer && !recommendation && !headingZoneLabel && (
            <p className="note">No request matches these filters.</p>
          )}
          {!online && <p className="note">Go online to see requests that match your filters.</p>}
          <div className="link-row">
            <button type="button" onClick={() => onNavigate('hotspots')}>
              Hotspots
            </button>
          </div>
        </section>
      )}
      {view === 'offer' && (
        <IncomingRequest
          request={offer}
          reviewsBeforeRated={reviewsBeforeRated}
          onAccept={(request) => accept(request)}
          onDecline={live ? (request) => onLiveDecline?.(request) : undefined}
          onBack={() => setView('home')}
        />
      )}
      {view === 'navigate' && accepted && (
        <NavigateCard
          request={accepted}
          live={live}
          pilotMode={livePilotMode}
          onArrive={() => {
            if (!live) {
              setView('arrived')
              return
            }
            void Promise.resolve(onLiveArrive?.(accepted)).then((ok) => {
              if (ok === false) return
              setView('arrived')
            })
          }}
          onStart={() => {
            if (!live) {
              setView('trip')
              return
            }
            void Promise.resolve(onLiveStart?.(accepted)).then(() => setView('trip')).catch(() => undefined)
          }}
          onSimulate={live && livePilotMode ? () => onLiveSimulate?.(accepted) : undefined}
          onBack={() => setView('home')}
        />
      )}
      {view === 'arrived' && accepted && (
        <section className="sheet" aria-labelledby="driver-arrived-title">
          <p className="eyebrow">At the pickup</p>
          <h1 id="driver-arrived-title">{accepted.riderName}</h1>
          <PickupWaitPanel
            wait={{
              graceSeconds: 120,
              elapsedSeconds: 72,
              perMinuteMicrocents: 40_000_000,
              maxExtraMinutes: 10,
              purchasedExtraMinutes: 5,
              riderNoShowWaitSeconds: 300,
              role: 'driver',
              notice: 'Rider added 5 minutes. You can mark a no-show at 4:22 PM.',
            }}
          />
          <p className="lede">{accepted.pickupLabel}</p>
          <PrimaryButton
            onClick={() => {
              if (!live) {
                setView('trip')
                return
              }
              void Promise.resolve(onLiveStart?.(accepted)).then(() => setView('trip')).catch(() => undefined)
            }}
          >
            Start trip
          </PrimaryButton>
        </section>
      )}
      {view === 'trip' && accepted && (
        <section className="sheet" aria-labelledby="driver-trip-title">
          <p className="eyebrow">On the trip</p>
          <h1 id="driver-trip-title">{accepted.riderName}</h1>
          <p className="lede">
            {accepted.pickupLabel} to {accepted.dropoffLabel}
          </p>
          <NavigateLinks latitude={accepted.latitude} longitude={accepted.longitude} />
          {live && livePilotMode && (
            <button type="button" className="text-button" onClick={() => onLiveSimulate?.(accepted)}>
              Pilot: simulate movement along the route
            </button>
          )}
          <PrimaryButton
            onClick={() => {
              if (live) {
                void Promise.resolve(onLiveEnd?.(accepted)).then(() => {
                  setAccepted(null)
                  onNavigate('earnings')
                })
                return
              }
              setEarned((rows) => [
                { id: `live-${accepted.id}`, when: 'Today', route: `${accepted.pickupLabel} to ${accepted.dropoffLabel}`, cents: accepted.fareCents },
                ...rows,
              ])
              setMultiHome((current) => finishRide(current, multiLock))
              onNavigate('earnings')
            }}
          >
            End trip
          </PrimaryButton>
        </section>
      )}
      {view === 'earnings' && (
        <EarningsCard
          rows={payoutView.trips.length > 0 ? payoutView.trips : earned}
          payouts={payoutView}
          onInstantPreference={onInstantPreference}
          onConfirmInstant={onConfirmInstant}
          onAppealDispute={onAppealDispute}
          seats={multiHome.seats}
          cheapest={cheapestTakeRate(multiHome)}
          onToggle={(operatorId, online) => setMultiHome((current) => setOperatorOnline(current, operatorId, online))}
          busyOperatorId={multiHome.busyOperatorId}
          onBack={() => onNavigate('home')}
        />
      )}
      {view === 'rates' && (
        <RateAssistant
          demo={demoMode}
          vehicle={vehicle}
          vehicleLabel={vehicleLabel}
          onVehicleChange={onVehicleChange}
          onPublishRates={onPublishRates}
          seats={vehicleSeats ?? null}
          onSeatsChange={onSeatsChange}
          onBack={() => onNavigate('home')}
        />
      )}
      {view === 'hotspots' && <HotspotCard onBack={() => onNavigate('home')} />}
    </>
  )
}

function DriverFiltersForm({
  filters,
  onChange,
}: {
  filters: DriverFilters
  onChange: (next: DriverFilters) => void
}) {
  return (
    <div className="filters">
      <p className="field-label">Minimum rider rating</p>
      <div className="rating-row" role="radiogroup" aria-label="Minimum rider rating">
        {ratingChoices.map((choice) => (
          <label key={choice.label} className="chip">
            <input
              type="radio"
              name="rider-rating"
              checked={filters.minRiderRating === choice.value}
              onChange={() => onChange({ ...filters, minRiderRating: choice.value })}
            />
            {choice.label}
          </label>
        ))}
        <label className="chip">
          <input
            type="checkbox"
            checked={filters.includeNewRiders}
            onChange={(event) => onChange({ ...filters, includeNewRiders: event.target.checked })}
          />
          Include new riders
        </label>
      </div>
      <label className="switch-row">
        <input
          type="checkbox"
          checked={filters.acceptStops}
          onChange={(event) => onChange({ ...filters, acceptStops: event.target.checked })}
        />
        <span>Accept stops</span>
      </label>
      <div className="wait-stepper">
        <span>Max wait per stop</span>
        <button
          type="button"
          aria-label="Decrease max wait"
          onClick={() => onChange({ ...filters, maxWaitMinutes: Math.max(0, (filters.maxWaitMinutes ?? 0) - 5) })}
        >
          −
        </button>
        <strong>{filters.maxWaitMinutes ?? 0} min</strong>
        <button
          type="button"
          aria-label="Increase max wait"
          onClick={() => onChange({ ...filters, maxWaitMinutes: (filters.maxWaitMinutes ?? 0) + 5 })}
        >
          +
        </button>
      </div>
    </div>
  )
}

function IncomingRequest({
  request,
  reviewsBeforeRated,
  onAccept,
  onDecline,
  onBack,
}: {
  request: RiderRequest | null
  reviewsBeforeRated: number
  onAccept: (request: RiderRequest) => void
  onDecline?: (request: RiderRequest) => void
  onBack: () => void
}) {
  if (!request) {
    return (
      <section className="sheet" aria-labelledby="offer-empty">
        <h1 id="offer-empty">No matching request</h1>
        <p className="lede">Change a filter or go online to see the next rider.</p>
        <button type="button" className="text-button" onClick={onBack}>
          Back
        </button>
      </section>
    )
  }
  const rider = driverVisibleRider({
    firstName: request.riderName,
    rating: request.rating,
    reviewCount: request.reviewCount,
    pickupLabel: request.pickupLabel,
    dropoffLabel: request.dropoffLabel,
    reviewsBeforeRated,
  })
  return (
    <section className="sheet" aria-labelledby="offer-title">
      <p className="eyebrow">Incoming request</p>
      <h1 id="offer-title">{rider.firstName}</h1>
      <p className="car">
        {rider.isNew ? <span className="badge-new">New</span> : <span>★ {rider.rating?.toFixed(1)}</span>}
        {' · '}
        {request.pickupMinutes} min away
      </p>
      <p className="lede">
        {rider.pickupLabel} to {rider.dropoffLabel}
      </p>
      <p className="fare">{formatCents(request.fareCents)}</p>
      <PrimaryButton onClick={() => onAccept(request)}>Accept</PrimaryButton>
      <button
        type="button"
        className="text-button"
        onClick={() => {
          if (onDecline) onDecline(request)
          else onBack()
        }}
      >
        {onDecline ? 'Decline' : 'Not now'}
      </button>
    </section>
  )
}

function NavigateLinks({ latitude, longitude }: { latitude: number; longitude: number }) {
  return (
    <div className="nav-handoff">
      <a className="btn-secondary" href={googleMapsNavigate(latitude, longitude)} target="_blank" rel="noreferrer">
        Google Maps
      </a>
      <a className="btn-secondary" href={appleMapsNavigate(latitude, longitude)} target="_blank" rel="noreferrer">
        Apple Maps
      </a>
    </div>
  )
}

function NavigateCard({
  request,
  live,
  pilotMode,
  onArrive,
  onStart,
  onSimulate,
  onBack,
}: {
  request: RiderRequest
  live?: boolean
  pilotMode?: boolean
  onArrive: () => void
  onStart: () => void
  onSimulate?: () => void
  onBack: () => void
}) {
  return (
    <section className="sheet" aria-labelledby="nav-title">
      <p className="eyebrow">Navigate</p>
      <h1 id="nav-title">Pick up {request.riderName}</h1>
      <p className="lede">{request.pickupLabel} to {request.dropoffLabel}</p>
      <NavigateLinks latitude={request.latitude} longitude={request.longitude} />
      {pilotMode && onSimulate && (
        <button type="button" className="text-button" onClick={onSimulate}>
          Pilot: simulate movement along the route
        </button>
      )}
      {live ? <PrimaryButton onClick={onArrive}>Arrived</PrimaryButton> : <PrimaryButton onClick={onStart}>Start trip</PrimaryButton>}
      <button type="button" className="text-button" onClick={onBack}>
        Decline
      </button>
    </section>
  )
}

function EarningsCard({
  rows,
  payouts,
  seats,
  cheapest,
  busyOperatorId,
  onToggle,
  onBack,
  onInstantPreference,
  onConfirmInstant,
  onAppealDispute,
}: {
  rows: { id: string; when: string; route: string; cents: number }[]
  payouts: DriverPayoutView
  seats: MultiHomeState['seats']
  cheapest: MultiHomeState['seats'][number] | null
  busyOperatorId: string | null
  onToggle: (operatorId: string, online: boolean) => void
  onBack: () => void
  onInstantPreference?: (enabled: boolean) => Promise<void>
  onConfirmInstant?: (amountCents: number, feeCents: number) => Promise<void>
  onAppealDispute?: (disputeId: string, note: string) => Promise<void>
}) {
  const [instantOn, setInstantOn] = useState(false)
  const [confirmInstant, setConfirmInstant] = useState(false)
  const [appealNote, setAppealNote] = useState('')
  const [actionNote, setActionNote] = useState<string | null>(null)
  const instant = payouts.availableCents > 0 ? instantQuote(payouts.availableCents) : null
  const fault = payouts.disputes.find((row) => row.finding === 'payee_at_fault' && row.status === 'decided')
  return (
    <section className="sheet tall" aria-labelledby="earn-title" data-testid="driver-earnings">
      <h1 id="earn-title">Earnings</h1>
      <p className="fare" data-testid="trip-earnings-total">
        {formatCents(payouts.tripEarningsCents)}
      </p>
      <p className="note">Trip earnings. Pending, available, and paid below come from the same ledger.</p>
      <div className="stat-grid" data-testid="driver-payouts">
        <p>
          <strong>{formatCents(payouts.pendingCents)}</strong>
          <span>Pending · {payouts.holdDays}-day hold</span>
        </p>
        <p>
          <strong>{formatCents(payouts.availableCents)}</strong>
          <span>Available</span>
        </p>
        <p>
          <strong>{formatCents(payouts.paidCents)}</strong>
          <span>Paid</span>
        </p>
      </div>
      {payouts.pendingTrip && (
        <p className="note">
          Operator fee {formatCents(payouts.pendingTrip.operatorFeeCents)} and your share{' '}
          {formatCents(payouts.pendingTrip.driverShareCents)} on {payouts.pendingTrip.route}. A standard payout costs
          you nothing. The processor cost stays inside the disclosed operator fee.
        </p>
      )}
      <h2>Payout history</h2>
      <ul className="plain-list" data-testid="payout-history">
        {payouts.history.map((row) => (
          <li key={row.id}>
            <strong>{formatCents(row.netCents)}</strong> {row.when} · {row.speed} · fee {formatCents(row.feeCents)} ·{' '}
            {row.status}
          </li>
        ))}
      </ul>
      <h2>Instant payout</h2>
      <p className="note">Off unless you pick it. The hold and any open dispute still apply.</p>
      <label className="check-label">
        <input
          type="checkbox"
          checked={instantOn}
          onChange={(event) => {
            setInstantOn(event.target.checked)
            setConfirmInstant(false)
          }}
        />{' '}
        Use instant payout
      </label>
      {instantOn && instant && (
        <div data-testid="instant-payout-quote">
          <p className="note">
            Processor cost {formatCents(instant.payeeFeeCents)}. You receive {formatCents(instant.netCents)}.
          </p>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setConfirmInstant(true)
              void Promise.resolve(onInstantPreference?.(true))
                .then(() => onConfirmInstant?.(payouts.availableCents, instant.payeeFeeCents))
                .then(() => {
                  if (payouts.source === 'demo') {
                    setActionNote(
                      `Demo only. Instant payout would send ${formatCents(instant.netCents)} after the confirmed fee.`,
                    )
                  }
                })
                .catch((caught: unknown) => {
                  setActionNote(caught instanceof Error ? caught.message : 'Instant payout was refused.')
                })
            }}
          >
            Confirm instant payout
          </button>
          {confirmInstant && actionNote && (
            <p className="note" role="status">
              {actionNote}
            </p>
          )}
        </div>
      )}
      {fault && (
        <div data-testid="driver-dispute-appeal">
          <h2>Appeal a fault decision</h2>
          <p className="note">{fault.reason ?? 'The operator found you at fault.'}</p>
          <label>
            Appeal note
            <input value={appealNote} onChange={(event) => setAppealNote(event.target.value)} />
          </label>
          <button
            type="button"
            className="text-button"
            disabled={appealNote.trim().length === 0}
            onClick={() => {
              void Promise.resolve(onAppealDispute?.(fault.id, appealNote.trim()))
                .then(() => setActionNote(payouts.source === 'demo' ? 'Demo only. The appeal was recorded locally.' : 'Appeal sent.'))
                .catch((caught: unknown) => {
                  setActionNote(caught instanceof Error ? caught.message : 'The appeal was refused.')
                })
            }}
          >
            Appeal decision
          </button>
        </div>
      )}
      <h2>Operators</h2>
      <p className="lede">
        You can be online with several operators. The take rate is the operator fee. A lower take rate leaves more of
        the fare with you.
      </p>
      {cheapest && (
        <p className="note" data-testid="cheapest-operator">
          Lowest take rate: {cheapest.name} at {formatBps(cheapest.takeRateBps)}
        </p>
      )}
      <ul className="plain-list" data-testid="operator-take-rates">
        {seats.map((seat) => (
          <li key={seat.operatorId}>
            <strong>{seat.name}</strong> · take rate {formatBps(seat.takeRateBps)} · {formatCents(seat.earnedCents)} ·{' '}
            {seat.rides} {seat.rides === 1 ? 'ride' : 'rides'}
            <div className="presence" role="group" aria-label={`${seat.name} online or offline`}>
              <button
                type="button"
                aria-pressed={seat.online}
                className={seat.online ? 'is-on' : ''}
                disabled={Boolean(busyOperatorId && busyOperatorId !== seat.operatorId)}
                onClick={() => onToggle(seat.operatorId, true)}
              >
                Online
              </button>
              <button
                type="button"
                aria-pressed={!seat.online}
                className={seat.online ? '' : 'is-on'}
                disabled={Boolean(busyOperatorId)}
                onClick={() => onToggle(seat.operatorId, false)}
              >
                Offline
              </button>
            </div>
          </li>
        ))}
      </ul>
      {busyOperatorId && <p className="note">On a trip. Other operators have this driver marked busy.</p>}
      <ul className="plain-list">
        {rows.map((row) => (
          <li key={row.id}>
            <strong>{formatCents(row.cents)}</strong> {row.when} · {row.route}
          </li>
        ))}
      </ul>
      <button type="button" className="text-button" onClick={onBack}>
        Back
      </button>
    </section>
  )
}

function HotspotCard({ onBack }: { onBack: () => void }) {
  const groups = groupedHotspots(sampleHotspots)
  return (
    <section className="sheet" aria-labelledby="hot-title">
      <h1 id="hot-title">Upcoming hotspots</h1>
      <p className="lede">Areas with 5 or more riders, including saved scheduled rides.</p>
      <ul className="plain-list">
        {groups.map((group) => (
          <li key={group.areaId}>
            <strong>{group.label}</strong> · {group.riders} riders
            {group.savedRides > 0 ? ` (${group.savedRides} saved)` : ''}
          </li>
        ))}
      </ul>
      <button type="button" className="text-button" onClick={onBack}>
        Back
      </button>
    </section>
  )
}
