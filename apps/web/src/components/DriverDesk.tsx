import { useEffect, useMemo, useState } from 'react'
import { formatCents } from '../domain/money'
import { defaultDriverFilters, requestPasses, type DriverFilters, type RiderRequest } from '../domain/driverWork'
import { appleMapsNavigate, googleMapsNavigate } from '../domain/navigation'
import { driverVisibleRider } from '../domain/visibility'
import { groupedHotspots, suggestDriverRates, type RateAssistantInput } from '../engine/stub'
import { sampleEarnings, sampleHotspots, sampleRequests } from '../driver/samples'
import { microcentsFromCents } from '../data/rates'
import type { DriverRatesRecord, EarningRecord } from '../data/records'
import { defaultVehicleAccess, setWheelchairAccessible, wavClaim, type VehicleAccess } from '../domain/vehicle'
import { PrimaryButton } from './PrimaryButton'

export type DriverView = 'home' | 'offer' | 'navigate' | 'trip' | 'earnings' | 'rates' | 'hotspots'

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
  onNavigate,
  vehicle,
  vehicleLabel,
  onVehicleChange,
  earnings,
  onPublishRates,
}: {
  initialView: DriverView
  page: 'home' | 'earnings' | 'rates' | 'hotspots'
  initialOnline: boolean
  reviewsBeforeRated: number
  focusRequestId?: string
  acceptStops?: boolean
  onNavigate: (page: 'home' | 'earnings' | 'rates' | 'hotspots') => void
  vehicle?: VehicleAccess
  vehicleLabel?: string
  onVehicleChange?: (next: VehicleAccess) => void
  earnings?: EarningRecord[]
  onPublishRates?: (rates: DriverRatesRecord) => void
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
    acceptStops: acceptStops ?? false,
    maxWaitMinutes: acceptStops ? 15 : 10,
  }))
  const [accepted, setAccepted] = useState<RiderRequest | null>(
    initialView === 'navigate' || initialView === 'trip' ? sampleRequests[0] ?? null : null,
  )
  const [earned, setEarned] = useState(earnings ?? sampleEarnings)
  useEffect(() => {
    if (earnings) setEarned(earnings)
  }, [earnings])

  const visible = useMemo(
    () => (online ? sampleRequests.filter((request) => requestPasses(request, filters)) : []),
    [online, filters],
  )
  const offer = (focusRequestId ? visible.find((request) => request.id === focusRequestId) : undefined) ?? visible[0] ?? null

  function accept(request: RiderRequest) {
    setAccepted(request)
    setView('navigate')
  }

  return (
    <>
      {view === 'home' && (
        <section className="sheet tall" aria-labelledby="driver-home-title">
          <h1 id="driver-home-title">{online ? 'You are online' : 'You are offline'}</h1>
          <div className="presence" role="group" aria-label="Online or offline">
            <button type="button" aria-pressed={online} className={online ? 'is-on' : ''} onClick={() => setOnline(true)}>
              Online
            </button>
            <button type="button" aria-pressed={!online} className={online ? '' : 'is-on'} onClick={() => setOnline(false)}>
              Offline
            </button>
          </div>
          <DriverFiltersForm filters={filters} onChange={setFilters} />
          {online && offer && (
            <button type="button" className="offer-peek" onClick={() => setView('offer')}>
              <strong>{offer.riderName}</strong>
              <span>
                {formatCents(offer.fareCents)} · {offer.pickupMinutes} min pickup
              </span>
            </button>
          )}
          {online && !offer && <p className="note">No request matches these filters.</p>}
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
          onBack={() => setView('home')}
        />
      )}
      {view === 'navigate' && accepted && (
        <NavigateCard
          request={accepted}
          onStart={() => setView('trip')}
          onBack={() => setView('home')}
        />
      )}
      {view === 'trip' && accepted && (
        <section className="sheet" aria-labelledby="driver-trip-title">
          <p className="eyebrow">On the trip</p>
          <h1 id="driver-trip-title">{accepted.riderName}</h1>
          <p className="lede">
            {accepted.pickupLabel} to {accepted.dropoffLabel}
          </p>
          <NavigateLinks latitude={accepted.latitude} longitude={accepted.longitude} />
          <PrimaryButton
            onClick={() => {
              setEarned((rows) => [
                { id: `live-${accepted.id}`, when: 'Today', route: `${accepted.pickupLabel} to ${accepted.dropoffLabel}`, cents: accepted.fareCents },
                ...rows,
              ])
              onNavigate('earnings')
            }}
          >
            End trip
          </PrimaryButton>
        </section>
      )}
      {view === 'earnings' && <EarningsCard rows={earned} onBack={() => onNavigate('home')} />}
      {view === 'rates' && (
        <RateAssistant
          vehicle={vehicle}
          vehicleLabel={vehicleLabel}
          onVehicleChange={onVehicleChange}
          onPublishRates={onPublishRates}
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
  onBack,
}: {
  request: RiderRequest | null
  reviewsBeforeRated: number
  onAccept: (request: RiderRequest) => void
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
      <button type="button" className="text-button" onClick={onBack}>
        Not now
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
  onStart,
  onBack,
}: {
  request: RiderRequest
  onStart: () => void
  onBack: () => void
}) {
  return (
    <section className="sheet" aria-labelledby="nav-title">
      <p className="eyebrow">Navigate</p>
      <h1 id="nav-title">Pick up {request.riderName}</h1>
      <p className="lede">{request.pickupLabel} to {request.dropoffLabel}</p>
      <NavigateLinks latitude={request.latitude} longitude={request.longitude} />
      <PrimaryButton onClick={onStart}>Start trip</PrimaryButton>
      <button type="button" className="text-button" onClick={onBack}>
        Decline
      </button>
    </section>
  )
}

function EarningsCard({
  rows,
  onBack,
}: {
  rows: { id: string; when: string; route: string; cents: number }[]
  onBack: () => void
}) {
  const total = rows.reduce((sum, row) => sum + row.cents, 0)
  return (
    <section className="sheet" aria-labelledby="earn-title">
      <h1 id="earn-title">Earnings</h1>
      <p className="fare">{formatCents(total)}</p>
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

const starterRates: RateAssistantInput = {
  fuelCentsPerMile: 18,
  maintenanceCentsPerMile: 9,
  carPaymentCentsPerMonth: 28000,
  personalInsuranceCentsPerMonth: 14000,
  otherFixedCentsPerMonth: 2000,
  expectedMiles: 800,
  expectedHours: 60,
  desiredProfitCentsPerHour: 2000,
}

function RateAssistant({
  onBack,
  vehicle: vehicleProp,
  vehicleLabel,
  onVehicleChange,
  onPublishRates,
}: {
  onBack: () => void
  vehicle?: VehicleAccess
  vehicleLabel?: string
  onVehicleChange?: (next: VehicleAccess) => void
  onPublishRates?: (rates: DriverRatesRecord) => void
}) {
  const [input, setInput] = useState(starterRates)
  const [perMile, setPerMile] = useState<number | null>(null)
  const [perMinute, setPerMinute] = useState<number | null>(null)
  const [localVehicle, setLocalVehicle] = useState<VehicleAccess>(defaultVehicleAccess)
  const vehicle = vehicleProp ?? localVehicle
  function setVehicle(next: VehicleAccess) {
    if (onVehicleChange) onVehicleChange(next)
    else setLocalVehicle(next)
  }
  const suggestion = suggestDriverRates(input)
  const claim = wavClaim(vehicle)

  function setNumber(key: keyof RateAssistantInput, value: string) {
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return
    setInput((current) => ({ ...current, [key]: Math.round(parsed * 100) }))
  }

  return (
    <section className="sheet" aria-labelledby="rates-title">
      <h1 id="rates-title">Rate assistant</h1>
      <p className="lede">Suggested from your costs. You can type a different rate.</p>
      {vehicleLabel && <p className="car">{vehicleLabel}</p>}
      <VehicleAccessFields vehicle={vehicle} onChange={setVehicle} claim={claim} />
      <p className="note">
        Suggested {formatCents(suggestion.perMileCents)} per mile and {formatCents(suggestion.perMinuteCents)} per minute.
      </p>
      <RateField label="Fuel per mile" dollars={input.fuelCentsPerMile} onChange={(value) => setNumber('fuelCentsPerMile', value)} />
      <RateField label="Maintenance per mile" dollars={input.maintenanceCentsPerMile} onChange={(value) => setNumber('maintenanceCentsPerMile', value)} />
      <RateField label="Car payment per month" dollars={input.carPaymentCentsPerMonth} onChange={(value) => setNumber('carPaymentCentsPerMonth', value)} />
      <RateField label="Insurance per month" dollars={input.personalInsuranceCentsPerMonth} onChange={(value) => setNumber('personalInsuranceCentsPerMonth', value)} />
      <RateField label="Other fixed per month" dollars={input.otherFixedCentsPerMonth} onChange={(value) => setNumber('otherFixedCentsPerMonth', value)} />
      <label className="rate-field">
        Expected miles this month
        <input
          inputMode="decimal"
          value={input.expectedMiles}
          onChange={(event) => setInput((current) => ({ ...current, expectedMiles: Number(event.target.value) || 0 }))}
        />
      </label>
      <label className="rate-field">
        Expected hours this month
        <input
          inputMode="decimal"
          value={input.expectedHours}
          onChange={(event) => setInput((current) => ({ ...current, expectedHours: Number(event.target.value) || 0 }))}
        />
      </label>
      <RateField label="Profit per hour" dollars={input.desiredProfitCentsPerHour} onChange={(value) => setNumber('desiredProfitCentsPerHour', value)} />
      <PrimaryButton
        onClick={() => {
          setPerMile(suggestion.perMileCents)
          setPerMinute(suggestion.perMinuteCents)
          onPublishRates?.({
            perMileMicrocents: microcentsFromCents(suggestion.perMileCents),
            perMinuteMicrocents: microcentsFromCents(suggestion.perMinuteCents),
            minimumFareCents: null,
          })
        }}
      >
        Use suggestion
      </PrimaryButton>
      {perMile !== null && perMinute !== null && (
        <p className="note">Published {formatCents(perMile)} per mile, {formatCents(perMinute)} per minute.</p>
      )}
      <button type="button" className="text-button" onClick={onBack}>
        Back
      </button>
    </section>
  )
}

function VehicleAccessFields({
  vehicle,
  onChange,
  claim,
}: {
  vehicle: VehicleAccess
  onChange: (next: VehicleAccess) => void
  claim: ReturnType<typeof wavClaim>
}) {
  return (
    <div className="filters">
      <label className="switch-row">
        <input
          type="checkbox"
          checked={vehicle.wheelchairAccessible}
          onChange={(event) => onChange(setWheelchairAccessible(vehicle, event.target.checked))}
        />
        My car is wheelchair-accessible (ramp or lift)
      </label>
      {claim === 'pending' && (
        <p className="note" role="status">
          Pending verification. An operator confirms this at the vehicle inspection or during onboarding.
        </p>
      )}
      <label className="switch-row">
        <input
          type="checkbox"
          checked={vehicle.carriesFoldingWheelchair}
          onChange={(event) => onChange({ ...vehicle, carriesFoldingWheelchair: event.target.checked })}
        />
        Carries a folding wheelchair
      </label>
    </div>
  )
}

function RateField({ label, dollars, onChange }: { label: string; dollars: number; onChange: (value: string) => void }) {
  return (
    <label className="rate-field">
      {label}
      <input inputMode="decimal" defaultValue={(dollars / 100).toFixed(2)} onBlur={(event) => onChange(event.target.value)} />
    </label>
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
