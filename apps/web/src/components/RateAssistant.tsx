import { useMemo, useState } from 'react'
import type { DriverRatesRecord } from '../data/records'
import { defaultVehicleAccess, setWheelchairAccessible, wavClaim, type VehicleAccess } from '../domain/vehicle'
import {
  formatCents,
  formatRateMicrocents,
  parseCents,
  parsePercentToPpm,
  parseRateMicrocents,
  parseScaled,
  parseWhole,
} from '../domain/money'
import {
  DEFAULT_FREE_PICKUP_WAIT_MINUTES,
  DEFAULT_MAX_EXTRA_PICKUP_WAIT_MINUTES,
  DEFAULT_LOADING_MINUTES,
  DEFAULT_TURNAROUND_MINUTES,
  checkPublishedRates,
  compareWithAreaRates,
  demoAreaRateAggregate,
  fuelMicrocentsPerMile,
  perRideCentsFromMonthly,
  suggestDriverRates,
  type AreaRateAggregate,
  type NamedMonthlyCost,
  type NamedPerRideCost,
  type RateAssistantInput,
  type RateBounds,
  type RateSuggestion,
} from '../engine/stub'
import { PrimaryButton } from './PrimaryButton'

const offBounds: RateBounds = {
  wageModuleEnabled: false,
  floorPerMileMicrocents: 0,
  floorPerMinuteMicrocents: 0,
  ceilingPerMileMicrocents: null,
  ceilingPerMinuteMicrocents: null,
}

interface NamedRow {
  id: string
  name: string
  amount: string
}

interface RateForm {
  fuelMode: 'direct' | 'gas' | 'electric'
  fuel: string
  gallon: string
  mpg: string
  kwh: string
  milesPerKwh: string
  maintenance: string
  depreciationOn: boolean
  valueNow: string
  valueLater: string
  depreciationMiles: string
  carPayment: string
  insurance: string
  phone: string
  registration: string
  washes: string
  wav: string
  otherMonthly: NamedRow[]
  repositioning: string
  waiting: string
  miles: string
  hours: string
  rides: string
  profit: string
  incomeTax: string
  annualOnlineHours: string
  grace: string
  maxExtra: string
  loading: string
  turnaround: string
  cleaningMode: 'ride' | 'month'
  cleaningRide: string
  cleaningMonth: string
  otherPerRide: NamedRow[]
  spread: boolean
}

function emptyForm(): RateForm {
  return {
    fuelMode: 'direct',
    fuel: '',
    gallon: '',
    mpg: '',
    kwh: '',
    milesPerKwh: '',
    maintenance: '',
    depreciationOn: false,
    valueNow: '',
    valueLater: '',
    depreciationMiles: '',
    carPayment: '',
    insurance: '',
    phone: '',
    registration: '',
    washes: '',
    wav: '',
    otherMonthly: [],
    repositioning: '0',
    waiting: '0',
    miles: '',
    hours: '',
    rides: '',
    profit: '',
    incomeTax: '0',
    annualOnlineHours: '',
    grace: String(DEFAULT_FREE_PICKUP_WAIT_MINUTES),
    maxExtra: String(DEFAULT_MAX_EXTRA_PICKUP_WAIT_MINUTES),
    loading: String(DEFAULT_LOADING_MINUTES),
    turnaround: String(DEFAULT_TURNAROUND_MINUTES),
    cleaningMode: 'ride',
    cleaningRide: '',
    cleaningMonth: '',
    otherPerRide: [],
    spread: false,
  }
}

function sampleForm(): RateForm {
  return {
    ...emptyForm(),
    fuelMode: 'gas',
    gallon: '4.00',
    mpg: '20',
    maintenance: '0.05',
    depreciationOn: true,
    valueNow: '18000',
    valueLater: '6000',
    depreciationMiles: '120000',
    insurance: '100',
    phone: '40',
    registration: '20',
    miles: '800',
    hours: '80',
    profit: '18',
    incomeTax: '10',
    cleaningRide: '0.40',
    otherPerRide: [{ id: 'towels', name: 'Paper towels', amount: '0.15' }],
  }
}

function optionalScaled(value: string, scale: number): number | null | 'bad' {
  if (value.trim() === '') return null
  const parsed = parseScaled(value, scale)
  return parsed === null ? 'bad' : parsed
}

function namedCents(rows: NamedRow[], label: string): { rows: { name: string; cents: number }[] } | { error: string } {
  const built: { name: string; cents: number }[] = []
  for (const row of rows) {
    if (row.name.trim() === '' && row.amount.trim() === '') continue
    const cents = parseCents(row.amount)
    if (cents === null) return { error: `Enter ${label} as a dollar amount.` }
    if (row.name.trim() === '') return { error: `Name each ${label}.` }
    if (cents > 0) built.push({ name: row.name.trim(), cents })
  }
  return { rows: built }
}

function fuelFromForm(form: RateForm): { microcents: number; note: string | null; error: string | null } {
  if (form.fuelMode === 'direct') {
    const micro = parseRateMicrocents(form.fuel)
    if (micro === null) return { microcents: 0, note: null, error: 'Enter fuel per mile as a number.' }
    return { microcents: micro, note: null, error: null }
  }
  if (form.fuelMode === 'gas') {
    if (form.gallon.trim() === '' && form.mpg.trim() === '') return { microcents: 0, note: null, error: null }
    const cents = parseCents(form.gallon)
    const milli = parseScaled(form.mpg, 1000)
    if (cents === null || milli === null) {
      return { microcents: 0, note: null, error: 'Enter the gallon price and miles per gallon as numbers.' }
    }
    if (milli <= 0) return { microcents: 0, note: null, error: 'Miles per gallon must be above 0.' }
    const microcents = fuelMicrocentsPerMile({ kind: 'gas', centsPerGallon: cents, milliMilesPerGallon: milli })
    return {
      microcents,
      note: `${formatCents(cents)} a gallon ÷ ${form.mpg} miles per gallon = ${formatRateMicrocents(microcents)} per mile.`,
      error: null,
    }
  }
  if (form.kwh.trim() === '' && form.milesPerKwh.trim() === '') return { microcents: 0, note: null, error: null }
  const microPerKwh = parseRateMicrocents(form.kwh)
  const milli = parseScaled(form.milesPerKwh, 1000)
  if (microPerKwh === null || milli === null) {
    return { microcents: 0, note: null, error: 'Enter the electricity price and miles per kilowatt-hour as numbers.' }
  }
  if (milli <= 0) return { microcents: 0, note: null, error: 'Miles per kilowatt-hour must be above 0.' }
  const microcents = fuelMicrocentsPerMile({ kind: 'electric', microcentsPerKwh: microPerKwh, milliMilesPerKwh: milli })
  return {
    microcents,
    note: `${formatRateMicrocents(microPerKwh)} per kWh ÷ ${form.milesPerKwh} miles per kWh = ${formatRateMicrocents(microcents)} per mile.`,
    error: null,
  }
}

function buildInput(form: RateForm, bounds: RateBounds): { input: RateAssistantInput } | { error: string } {
  const fuel = fuelFromForm(form)
  if (fuel.error) return { error: fuel.error }
  const maintenance = parseRateMicrocents(form.maintenance)
  const carPayment = parseCents(form.carPayment)
  const insurance = parseCents(form.insurance)
  const phone = parseCents(form.phone)
  const registration = parseCents(form.registration)
  const washes = parseCents(form.washes)
  const wav = parseCents(form.wav)
  const repositioning = parsePercentToPpm(form.repositioning)
  const waiting = parsePercentToPpm(form.waiting)
  const profit = parseCents(form.profit)
  const incomeTax = parsePercentToPpm(form.incomeTax)
  const annualOnlineHours = form.annualOnlineHours.trim() === '' ? null : parseWhole(form.annualOnlineHours)
  const grace = parseWhole(form.grace)
  const maxExtra = parseWhole(form.maxExtra)
  const loading = parseWhole(form.loading)
  const turnaround = parseWhole(form.turnaround)
  const miles = optionalScaled(form.miles, 1000)
  const hours = optionalScaled(form.hours, 3600)
  const rides = form.rides.trim() === '' ? null : parseWhole(form.rides)
  if (
    maintenance === null ||
    carPayment === null ||
    insurance === null ||
    phone === null ||
    registration === null ||
    washes === null ||
    wav === null ||
    repositioning === null ||
    waiting === null ||
    profit === null ||
    incomeTax === null ||
    annualOnlineHours === null && form.annualOnlineHours.trim() !== '' ||
    grace === null ||
    maxExtra === null ||
    loading === null ||
    turnaround === null ||
    miles === 'bad' ||
    hours === 'bad' ||
    rides === null && form.rides.trim() !== ''
  ) {
    return { error: 'Enter amounts as numbers.' }
  }

  const monthly = namedCents(form.otherMonthly, 'monthly cost')
  if ('error' in monthly) return monthly
  const perRide = namedCents(form.otherPerRide, 'per-ride cost')
  if ('error' in perRide) return perRide

  let cleaningCentsPerRide = 0
  if (form.cleaningMode === 'ride') {
    const cents = parseCents(form.cleaningRide)
    if (cents === null) return { error: 'Enter per-ride cleaning as a dollar amount.' }
    cleaningCentsPerRide = cents
  } else if (form.cleaningMonth.trim() !== '') {
    const month = parseCents(form.cleaningMonth)
    if (month === null) return { error: 'Enter monthly supplies as a dollar amount.' }
    if (month > 0 && (rides === null || rides <= 0)) {
      return { error: 'Enter the rides you expect this month to split supplies per ride.' }
    }
    cleaningCentsPerRide = month > 0 && rides ? perRideCentsFromMonthly(month, rides) : 0
  }

  let depreciation: RateAssistantInput['depreciation'] = null
  if (form.depreciationOn) {
    const now = parseCents(form.valueNow)
    const later = parseCents(form.valueLater)
    const span = parseScaled(form.depreciationMiles, 1000)
    if (now === null || later === null || span === null) return { error: 'Enter the car value and the miles as numbers.' }
    if (form.depreciationMiles.trim() === '' || span <= 0) return { error: 'Enter the miles you expect to drive while the car loses that value.' }
    depreciation = { valueNowCents: now, valueLaterCents: later, milliMiles: span }
  }

  if (annualOnlineHours !== null && annualOnlineHours < 1) {
    return { error: 'Annual online hours must be at least 1.' }
  }
  if (grace < 0 || grace > 5) return { error: 'Free pickup grace is 0 to 5 minutes.' }
  if (maxExtra < 0 || maxExtra > 20) return { error: 'Max extra wait is 0 to 20 minutes.' }

  const otherMonthly: NamedMonthlyCost[] = monthly.rows.map((row) => ({ name: row.name, centsPerMonth: row.cents }))
  const otherPerRide: NamedPerRideCost[] = perRide.rows.map((row) => ({ name: row.name, centsPerRide: row.cents }))

  return {
    input: {
      ...bounds,
      fuelMicrocentsPerMile: fuel.microcents,
      maintenanceMicrocentsPerMile: maintenance,
      carPaymentCentsPerMonth: carPayment,
      personalInsuranceCentsPerMonth: insurance,
      otherFixedCentsPerMonth: 0,
      phoneDataCentsPerMonth: phone,
      registrationFeesCentsPerMonth: registration,
      cleaningCentsPerMonth: washes,
      wavOrPetSetupCentsPerMonth: wav,
      otherMonthlyCosts: otherMonthly,
      expectedEngagedMilliMiles: miles,
      expectedEngagedSeconds: hours,
      desiredProfitCentsPerHour: profit,
      unbilledRepositioningSharePpm: repositioning,
      unbilledWaitingSharePpm: waiting,
      depreciation,
      incomeTaxPpm: incomeTax,
      expectedAnnualOnlineHours: annualOnlineHours,
      freePickupWaitMinutes: grace,
      loadingMinutes: loading,
      turnaroundMinutes: turnaround,
      cleaningCentsPerRide,
      otherPerRideCosts: otherPerRide,
      spreadPerRideTimeIntoRates: form.spread,
      expectedRidesPerMonth: rides,
    },
  }
}

function positionSentence(position: 'below' | 'inside' | 'above'): string {
  if (position === 'below') return 'Your suggestion is under the 25th percentile.'
  if (position === 'above') return 'Your suggestion is over the 75th percentile.'
  return 'Your suggestion is inside the 25th to 75th percentile.'
}

function rateText(microcents: number): string {
  return formatRateMicrocents(microcents).replace('$', '')
}

export function RateAssistant({
  onBack,
  demo = false,
  bounds = offBounds,
  areaSummary,
  vehicle: vehicleProp,
  vehicleLabel,
  onVehicleChange,
  onPublishRates,
  seats = null,
  onSeatsChange,
}: {
  onBack: () => void
  demo?: boolean
  bounds?: RateBounds
  areaSummary?: AreaRateAggregate
  vehicle?: VehicleAccess
  vehicleLabel?: string
  onVehicleChange?: (next: VehicleAccess) => void
  onPublishRates?: (rates: DriverRatesRecord) => void
  seats?: number | null
  onSeatsChange?: (seats: number) => void
}) {
  const [form, setForm] = useState<RateForm>(emptyForm)
  const [areaMode, setAreaMode] = useState<'shown' | 'hidden'>('shown')
  const [localVehicle, setLocalVehicle] = useState<VehicleAccess>(defaultVehicleAccess)
  const vehicle = vehicleProp ?? localVehicle
  function setVehicle(next: VehicleAccess) {
    if (onVehicleChange) onVehicleChange(next)
    else setLocalVehicle(next)
  }
  const [mileText, setMileText] = useState('')
  const [minuteText, setMinuteText] = useState('')
  const [mileExact, setMileExact] = useState<number | null>(null)
  const [minuteExact, setMinuteExact] = useState<number | null>(null)
  const [minimumText, setMinimumText] = useState('')
  const [minimumOn, setMinimumOn] = useState(false)
  const claim = wavClaim(vehicle)

  const fuel = fuelFromForm(form)
  const built = useMemo(() => buildInput(form, bounds), [form, bounds])
  let suggestion: RateSuggestion | null = null
  let suggestionError: string | null = fuel.error
  if (!suggestionError && 'error' in built) suggestionError = built.error
  if (!suggestionError && 'input' in built) {
    try {
      suggestion = suggestDriverRates(built.input)
    } catch (error) {
      suggestionError = error instanceof Error ? error.message : 'Could not suggest a rate.'
    }
  }

  const aggregate = areaSummary ?? (demo ? demoAreaRateAggregate(areaMode) : { sampleSize: 0, perMile: null, perMinute: null })
  const comparison = suggestion
    ? compareWithAreaRates(
        { perMileMicrocents: suggestion.perMileMicrocents, perMinuteMicrocents: suggestion.perMinuteMicrocents },
        aggregate,
      )
    : compareWithAreaRates({ perMileMicrocents: 0, perMinuteMicrocents: 0 }, aggregate)

  const ownMile = mileExact ?? (mileText.trim() === '' ? null : parseRateMicrocents(mileText))
  const ownMinute = minuteExact ?? (minuteText.trim() === '' ? null : parseRateMicrocents(minuteText))
  const ownCheck =
    ownMile !== null && ownMinute !== null
      ? checkPublishedRates({ perMileMicrocents: ownMile, perMinuteMicrocents: ownMinute }, bounds)
      : null
  const ownMinimum = minimumOn ? parseCents(minimumText) : null

  function patch(partial: Partial<RateForm>) {
    setForm((current) => ({ ...current, ...partial }))
  }

  function publish(mile: number, minute: number, minimumCents: number | null) {
    const graceMinutes = parseWhole(form.grace)
    const maxExtraMinutes = parseWhole(form.maxExtra)
    onPublishRates?.({
      perMileMicrocents: mile,
      perMinuteMicrocents: minute,
      minimumFareCents: minimumCents,
      pickupGraceMinutes: graceMinutes ?? DEFAULT_FREE_PICKUP_WAIT_MINUTES,
      maxExtraPickupWaitMinutes: maxExtraMinutes ?? DEFAULT_MAX_EXTRA_PICKUP_WAIT_MINUTES,
    })
  }

  function addRow(key: 'otherMonthly' | 'otherPerRide') {
    setForm((current) => ({
      ...current,
      [key]: [...current[key], { id: `${key}-${current[key].length + 1}`, name: '', amount: '' }],
    }))
  }

  return (
    <section className="sheet rates-sheet" aria-labelledby="rates-title">
      <h1 id="rates-title">Rate assistant</h1>
      {vehicleLabel ? <p className="car">{vehicleLabel}</p> : null}
      {onSeatsChange && (
        <div className="wait-stepper">
          <span>Seats, including you</span>
          <button type="button" aria-label="Fewer seats" onClick={() => onSeatsChange(Math.max(1, (seats ?? 1) - 1))}>
            −
          </button>
          <strong>{seats ?? 'Not set'}</strong>
          <button type="button" aria-label="More seats" onClick={() => onSeatsChange(Math.min(15, (seats ?? 0) + 1))}>
            +
          </button>
        </div>
      )}
      <p className="lede">Suggested from your costs. You can use it, or type a different rate.</p>
      <MinuteStepper
        label="Free pickup grace, minutes"
        value={form.grace}
        min={0}
        max={5}
        help="Riders see this before they book. After it, waiting at the pickup is billed as Pickup wait at your per-minute rate. Default 2. The 5-minute no-show wait is separate and has no fee."
        onChange={(grace) => patch({ grace })}
      />
      <MinuteStepper
        label="Max extra wait a rider can buy, minutes"
        value={form.maxExtra}
        min={0}
        max={20}
        help="A rider can add 2, 5, or 10 minutes at your per-minute rate. 0 hides that button. Default 10. You do not approve each request."
        onChange={(maxExtra) => patch({ maxExtra })}
      />
      {suggestion ? (
        <p className="note">
          Suggested {formatRateMicrocents(suggestion.perMileMicrocents)} per mile and{' '}
          {formatRateMicrocents(suggestion.perMinuteMicrocents)} per minute.
          {suggestion.clampedToFloor ? ' Raised to the operator floor.' : ''}
          {suggestion.clampedToCeiling ? ' Lowered to the operator ceiling.' : ''}
        </p>
      ) : (
        <p className="note warn" role="alert">
          {suggestionError}
        </p>
      )}
      <PrimaryButton
        disabled={!suggestion}
        onClick={() => {
          if (!suggestion) return
          setMileExact(suggestion.perMileMicrocents)
          setMinuteExact(suggestion.perMinuteMicrocents)
          setMileText(rateText(suggestion.perMileMicrocents))
          setMinuteText(rateText(suggestion.perMinuteMicrocents))
          publish(
            suggestion.perMileMicrocents,
            suggestion.perMinuteMicrocents,
            minimumOn ? ownMinimum : null,
          )
        }}
      >
        Use suggestion
      </PrimaryButton>
      {ownMile !== null && ownMinute !== null && ownCheck?.ok && (
        <p className="note">
          Published {formatRateMicrocents(ownMile)} per mile, {formatRateMicrocents(ownMinute)} per minute.
          {minimumOn && ownMinimum !== null ? ` Minimum fare ${formatCents(ownMinimum)}.` : ' Minimum fare is off.'}
        </p>
      )}
      {ownCheck && !ownCheck.ok && (
        <p className="note warn" role="alert">
          {ownCheck.reasons.join(' ')}
        </p>
      )}

      <h2>Your rates</h2>
      <p className="note">
        Type a rate to override the suggestion. A typed per-mile or per-minute rate still has to sit inside the operator
        floors and ceilings. Floors apply only while the wage module is on.
        {bounds.wageModuleEnabled ? ' The wage module is on.' : ' The wage module is off, so there is no floor.'}
      </p>
      <MoneyField label="Your per-mile rate" value={mileText} onChange={(value) => { setMileText(value); setMileExact(null) }} />
      <MoneyField label="Your per-minute rate" value={minuteText} onChange={(value) => { setMinuteText(value); setMinuteExact(null) }} />

      <h2>Nearby drivers</h2>
      <div className="band">
        {comparison.visible ? (
          <>
            <p className="note">
              {comparison.sampleSize} other drivers have published rates. The band is the 25th to the 75th percentile.
              Your own rate is not in this sample. Individual rates are not shown.
            </p>
            <p>
              Per mile: yours {formatRateMicrocents(comparison.perMile.suggestionMicrocents)}, median{' '}
              {formatRateMicrocents(comparison.perMile.band.medianMicrocents)}, band{' '}
              {formatRateMicrocents(comparison.perMile.band.p25Microcents)} to{' '}
              {formatRateMicrocents(comparison.perMile.band.p75Microcents)}. {positionSentence(comparison.perMile.position)}
            </p>
            <p>
              Per minute: yours {formatRateMicrocents(comparison.perMinute.suggestionMicrocents)}, median{' '}
              {formatRateMicrocents(comparison.perMinute.band.medianMicrocents)}, band{' '}
              {formatRateMicrocents(comparison.perMinute.band.p25Microcents)} to{' '}
              {formatRateMicrocents(comparison.perMinute.band.p75Microcents)}. {positionSentence(comparison.perMinute.position)}
            </p>
          </>
        ) : (
          <p className="note">{comparison.reason}</p>
        )}
        {demo && (
          <div className="choice-row" role="group" aria-label="Demo area sample">
            <button type="button" className={areaMode === 'shown' ? 'is-on' : ''} aria-pressed={areaMode === 'shown'} onClick={() => setAreaMode('shown')}>
              Sample of 24 drivers
            </button>
            <button type="button" className={areaMode === 'hidden' ? 'is-on' : ''} aria-pressed={areaMode === 'hidden'} onClick={() => setAreaMode('hidden')}>
              Sample under 10
            </button>
          </div>
        )}
      </div>

      {demo && (
        <button type="button" className="text-button" onClick={() => setForm(sampleForm())}>
          Fill a sample cost sheet
        </button>
      )}

      <h2>Fuel or energy</h2>
      <div className="choice-row" role="group" aria-label="Fuel helper">
        <button type="button" className={form.fuelMode === 'direct' ? 'is-on' : ''} aria-pressed={form.fuelMode === 'direct'} onClick={() => patch({ fuelMode: 'direct' })}>
          Type per mile
        </button>
        <button type="button" className={form.fuelMode === 'gas' ? 'is-on' : ''} aria-pressed={form.fuelMode === 'gas'} onClick={() => patch({ fuelMode: 'gas' })}>
          Gas
        </button>
        <button type="button" className={form.fuelMode === 'electric' ? 'is-on' : ''} aria-pressed={form.fuelMode === 'electric'} onClick={() => patch({ fuelMode: 'electric' })}>
          Electric
        </button>
      </div>
      {form.fuelMode === 'direct' && (
        <MoneyField label="Fuel per mile" value={form.fuel} onChange={(fuelText) => patch({ fuel: fuelText })} />
      )}
      {form.fuelMode === 'gas' && (
        <>
          <MoneyField label="Price per gallon" value={form.gallon} onChange={(gallon) => patch({ gallon })} />
          <MoneyField label="Miles per gallon" value={form.mpg} onChange={(mpg) => patch({ mpg })} />
        </>
      )}
      {form.fuelMode === 'electric' && (
        <>
          <MoneyField label="Price per kWh" value={form.kwh} onChange={(kwh) => patch({ kwh })} />
          <MoneyField label="Miles per kWh" value={form.milesPerKwh} onChange={(milesPerKwh) => patch({ milesPerKwh })} />
        </>
      )}
      {fuel.note && <p className="note">{fuel.note}</p>}
      <p className="note">You can type a cost per mile instead. The helper only fills that number.</p>

      <MoneyField label="Maintenance per mile" value={form.maintenance} onChange={(maintenance) => patch({ maintenance })} />

      <h2>Depreciation</h2>
      <p className="note">
        Optional, and separate from the car payment. Value now, expected value later, and the miles between them.
        A loan payment pays down the car. Entering the full payment and the full drop in value counts that drop twice.
        Enter depreciation for the drop the payment does not cover, or enter the payment as interest only.
      </p>
      <label className="switch-row">
        <input type="checkbox" checked={form.depreciationOn} onChange={(event) => patch({ depreciationOn: event.target.checked })} />
        Include depreciation
      </label>
      {form.depreciationOn && (
        <>
          <MoneyField label="Car value now" value={form.valueNow} onChange={(valueNow) => patch({ valueNow })} />
          <MoneyField label="Expected value later" value={form.valueLater} onChange={(valueLater) => patch({ valueLater })} />
          <MoneyField label="Miles over that span" value={form.depreciationMiles} onChange={(depreciationMiles) => patch({ depreciationMiles })} />
        </>
      )}
      {suggestion?.loanOverlap && (
        <p className="note warn">The car payment and depreciation are both set. That can count the drop in value twice.</p>
      )}

      <h2>Monthly costs</h2>
      <MoneyField label="Car payment per month" value={form.carPayment} onChange={(carPayment) => patch({ carPayment })} />
      <MoneyField label="Insurance per month" value={form.insurance} onChange={(insurance) => patch({ insurance })} help="Your own policy. The operator's premium is not entered here." />
      <MoneyField label="Phone and data per month" value={form.phone} onChange={(phone) => patch({ phone })} />
      <MoneyField label="Registration and fees per month" value={form.registration} onChange={(registration) => patch({ registration })} />
      <MoneyField label="Washes and cleaning per month" value={form.washes} onChange={(washes) => patch({ washes })} help="Spread into your rates. Per-ride supplies are further down, and they are not this amount." />
      <MoneyField label="Wheelchair-accessible or pet setup per month" value={form.wav} onChange={(wavAmount) => patch({ wav: wavAmount })} />
      {form.otherMonthly.map((row) => (
        <div className="other-row" key={row.id}>
          <MoneyField label="Other monthly cost name" value={row.name} onChange={(name) => patch({ otherMonthly: form.otherMonthly.map((item) => item.id === row.id ? { ...item, name } : item) })} />
          <MoneyField label="Other monthly amount" value={row.amount} onChange={(amount) => patch({ otherMonthly: form.otherMonthly.map((item) => item.id === row.id ? { ...item, amount } : item) })} />
        </div>
      ))}
      <button type="button" className="text-button" onClick={() => addRow('otherMonthly')}>
        Add another monthly cost
      </button>

      <h2>Unbilled miles and time</h2>
      <MoneyField
        label="Unbilled repositioning, percent of miles"
        value={form.repositioning}
        onChange={(repositioning) => patch({ repositioning })}
        help="Pickup drives and billed returns are already charged on each trip, as Pickup drive and Return. They are not included here. Counting them again would count them twice. This share is only for repositioning miles no rider pays for. The default is 0%. It is not an estimate of your city."
      />
      <MoneyField
        label="Unpaid waiting, percent of online time"
        value={form.waiting}
        onChange={(waiting) => patch({ waiting })}
        help="This is online time you wait between rides when no one has requested one. The drive to a pickup is billed, so it is not part of this. The default is 0%. It is not an estimate of your city."
      />

      <h2>What you expect this month</h2>
      <MoneyField label="Engaged miles" value={form.miles} onChange={(miles) => patch({ miles })} />
      <MoneyField label="Engaged hours" value={form.hours} onChange={(hours) => patch({ hours })} />
      <MoneyField label="Rides" value={form.rides} onChange={(rides) => patch({ rides })} help="Used to split a monthly supply amount per ride, and to spread per-ride minutes when that control is on." />

      <h2>Take-home profit</h2>
      <MoneyField label="Take-home profit per online hour" value={form.profit} onChange={(profit) => patch({ profit })} />
      <MoneyField
        label="Online hours you expect this year"
        value={form.annualOnlineHours}
        onChange={(annualOnlineHours) => patch({ annualOnlineHours })}
        help="Optional. Used for the Social Security wage base and Additional Medicare. Leave blank to assume the year stays under both."
      />
      <MoneyField label="Income tax percent" value={form.incomeTax} onChange={(incomeTax) => patch({ incomeTax })} help="Yours to enter. The assistant does not estimate it. Self-employment tax uses Schedule SE. Default income tax is 0%." />
      <p className="fine">{suggestion?.taxNote ?? 'This is not tax advice.'}</p>
      <p className="fine">
        The IRS business standard mileage rate is 76 cents a mile from July 1, 2026 through December 31, 2026. It is a
        deduction on a tax return. It is not subtracted here. This is not tax advice.
      </p>

      <h2>Minimum fare</h2>
      <p className="note">
        The minimum only lifts a short ride, when the trip plus the pickup and the return come out lower. On a long ride
        these minutes are not charged unless you also spread them into your rates. The pickup drive, the trip miles and
        minutes, a stop wait, and the return are already their own driver lines. They are not in this minimum. The card
        fee and the operator's insurance are on the operator line. This is not a base fee. The minimum stays off until
        you accept it. There is no minimum trip distance.
      </p>
      <p className="note">
        The free pickup grace above is the unpaid time in this minimum. Minutes after it are the Pickup wait fare line,
        so they are not in the minimum.
      </p>
      <MoneyField
        label="Loading and unloading, minutes"
        value={form.loading}
        onChange={(loadingMinutes) => patch({ loading: loadingMinutes })}
        help="Estimate: 2 minutes. Not measured. Minutes at the curb that the route time does not include."
      />
      <MoneyField
        label="Turnaround after drop-off, minutes"
        value={form.turnaround}
        onChange={(turnaround) => patch({ turnaround })}
        help="Estimate: 2 minutes. Not measured. Pulling over, finishing up, and getting ready for the next request."
      />
      <div className="choice-row" role="group" aria-label="Cleaning and supplies">
        <button type="button" className={form.cleaningMode === 'ride' ? 'is-on' : ''} aria-pressed={form.cleaningMode === 'ride'} onClick={() => patch({ cleaningMode: 'ride' })}>
          Per ride
        </button>
        <button type="button" className={form.cleaningMode === 'month' ? 'is-on' : ''} aria-pressed={form.cleaningMode === 'month'} onClick={() => patch({ cleaningMode: 'month' })}>
          From a monthly amount
        </button>
      </div>
      {form.cleaningMode === 'ride' ? (
        <MoneyField label="Cleaning and supplies per ride" value={form.cleaningRide} onChange={(cleaningRide) => patch({ cleaningRide })} />
      ) : (
        <MoneyField label="Supplies per month, split by rides" value={form.cleaningMonth} onChange={(cleaningMonth) => patch({ cleaningMonth })} help="Divided by the rides you expect. This amount is not also added to the monthly washes above." />
      )}
      {form.otherPerRide.map((row) => (
        <div className="other-row" key={row.id}>
          <MoneyField label="Other per-ride cost name" value={row.name} onChange={(name) => patch({ otherPerRide: form.otherPerRide.map((item) => item.id === row.id ? { ...item, name } : item) })} />
          <MoneyField label="Other per-ride amount" value={row.amount} onChange={(amount) => patch({ otherPerRide: form.otherPerRide.map((item) => item.id === row.id ? { ...item, amount } : item) })} />
        </div>
      ))}
      <button type="button" className="text-button" onClick={() => addRow('otherPerRide')}>
        Add another per-ride cost
      </button>
      <label className="switch-row">
        <input type="checkbox" checked={form.spread} onChange={(event) => patch({ spread: event.target.checked })} />
        Also spread per-ride time into my rates
      </label>
      <p className="note">
        {form.spread
          ? 'These minutes are spread across the engaged hours you expect this month. They are left out of the minimum, so a short ride does not pay them twice.'
          : 'Off by default. The minutes stay in the minimum only. A long ride does not pay them.'}
      </p>
      {suggestion && (
        <div className="band">
          <p>
            Suggested minimum {suggestion.minimumFare.cents > 0 ? formatCents(suggestion.minimumFare.cents) : 'is $0.00, so it stays off'}.
          </p>
          <ul className="plain-list">
            {suggestion.minimumFare.lines.map((line) => (
              <li key={`${line.code}-${line.label}`}>
                <strong>{line.label}</strong>
                <span className="detail">{line.detail}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn-secondary"
            disabled={suggestion.minimumFare.cents <= 0}
            onClick={() => {
              setMinimumOn(true)
              setMinimumText((suggestion.minimumFare.cents / 100).toFixed(2))
              if (ownMile !== null && ownMinute !== null) publish(ownMile, ownMinute, suggestion.minimumFare.cents)
            }}
          >
            Use this minimum
          </button>
          {minimumOn && (
            <button type="button" className="text-button" onClick={() => { setMinimumOn(false); setMinimumText(''); if (ownMile !== null && ownMinute !== null) publish(ownMile, ownMinute, null) }}>
              Leave minimum off
            </button>
          )}
        </div>
      )}
      {minimumOn && (
        <MoneyField label="Your minimum fare" value={minimumText} onChange={(value) => { setMinimumText(value); setMinimumOn(true) }} />
      )}
      {suggestion?.cleaningOverlap && (
        <p className="note warn">Washes are in the monthly costs and cleaning is also set per ride. That can count the same supplies twice.</p>
      )}

      {suggestion && (
        <>
          <h2>Cost breakdown</h2>
          <table className="breakdown">
            <thead>
              <tr>
                <th scope="col">Cost</th>
                <th scope="col">Per mile</th>
                <th scope="col">Per minute</th>
              </tr>
            </thead>
            <tbody>
              {suggestion.breakdown.map((line) => (
                <tr key={`${line.code}-${line.label}`}>
                  <td>
                    {line.label}
                    <span className="detail">{line.detail}</span>
                  </td>
                  <td>{formatRateMicrocents(line.perMileMicrocents)}</td>
                  <td>{formatRateMicrocents(line.perMinuteMicrocents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <VehicleAccessFields vehicle={vehicle} onChange={setVehicle} claim={claim} />
      <button type="button" className="text-button" onClick={onBack}>
        Back
      </button>
    </section>
  )
}

function MoneyField({
  label,
  value,
  onChange,
  help,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  help?: string
}) {
  return (
    <div className="rate-field">
      <label>
        {label}
        <input inputMode="decimal" value={value} onChange={(event) => onChange(event.target.value)} />
      </label>
      {help ? <p className="note">{help}</p> : null}
    </div>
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

function MinuteStepper({
  label,
  value,
  min,
  max,
  help,
  onChange,
}: {
  label: string
  value: string
  min: number
  max: number
  help: string
  onChange: (next: string) => void
}) {
  const parsed = Number(value)
  const current = Number.isInteger(parsed) ? parsed : min
  return (
    <div>
      <div className="wait-stepper" role="group" aria-label={label}>
        <span>{label}</span>
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          disabled={current <= min}
          onClick={() => onChange(String(Math.max(min, current - 1)))}
        >
          −
        </button>
        <strong>
          {current} min
        </strong>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          disabled={current >= max}
          onClick={() => onChange(String(Math.min(max, current + 1)))}
        >
          +
        </button>
      </div>
      <p className="note">{help}</p>
    </div>
  )
}
