import {
  RATING_FILTERS,
  vehiclePreferenceOf,
  type MatchMode,
  type OperatorChecks,
  type RideListFilters,
  type VehiclePreference,
} from '../domain/match'
import type { FareCardOption } from './RideOptionCard'
import { askedDriversCopy, formatRemaining, standbyAgainLabel, standbyTitle } from '../domain/standby'
import { riderLabelFor } from '../regions/active'
import { RideOptionCard } from './RideOptionCard'
import { PrimaryButton } from './PrimaryButton'

const whoDrives: { id: VehiclePreference; label: string }[] = [
  { id: 'any', label: 'Any' },
  { id: 'human', label: 'Human only' },
  { id: 'autonomous', label: 'Self-driving only' },
]

const modes: { id: MatchMode; label: string }[] = [
  { id: 'cheapest', label: 'Cheapest' },
  { id: 'quickest', label: 'Quickest pickup' },
  { id: 'best', label: 'Best match' },
]

export function RequestCard({
  standbySeconds,
  remainingSeconds,
  standbyActive,
  askedCount,
  filters,
  onFilters,
  options,
  selectedId,
  onSelect,
  timeZone,
  onConfirm,
  onWaitAgain,
  onCancel,
  onCompareOperators,
  checkLabelFor = riderLabelFor,
}: {
  standbySeconds: number
  remainingSeconds: number
  standbyActive: boolean
  askedCount: number
  filters: RideListFilters
  onFilters: (filters: RideListFilters) => void
  options: FareCardOption[]
  selectedId: string | null
  onSelect: (id: string) => void
  timeZone: string
  onConfirm: () => void
  onWaitAgain: () => void
  onCancel: () => void
  onCompareOperators?: () => void
  /** Defaults to the active region. Tests pass the none-region label here. */
  checkLabelFor?: (checks: OperatorChecks | undefined) => string | null
}) {
  const selected = options.some((option) => option.id === selectedId)
  const preference = vehiclePreferenceOf(filters)
  const empty =
    filters.wheelchairAccessibleOnly
      ? 'No wheelchair-accessible vehicle is available right now. A folding wheelchair can ride in a standard car, or try again.'
      : preference === 'autonomous'
        ? 'No self-driving car matches these filters.'
        : preference === 'human'
          ? 'No human driver matches these filters.'
          : 'No driver matches these filters. Raise the pickup time or include more drivers.'
  return (
    <section className="sheet" aria-labelledby="request-title" data-testid="fare-list">
      <h1 id="request-title">{standbyActive ? standbyTitle(standbySeconds) : 'Choose a ride'}</h1>
      {standbyActive && (
        <p className="countdown" aria-live="polite">
          {formatRemaining(remainingSeconds)}
        </p>
      )}
      <p className="note center">{askedDriversCopy(askedCount)}</p>
      <div className="mode-picker" role="radiogroup" aria-label="Matching mode">
        {modes.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={filters.mode === item.id}
            className={filters.mode === item.id ? 'is-on' : ''}
            onClick={() => onFilters({ ...filters, mode: item.id })}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="stepper-pair">
        <div className="stepper">
          <button
            type="button"
            aria-label="Shorter pickup window"
            onClick={() => onFilters({ ...filters, maxPickupMinutes: Math.max(5, filters.maxPickupMinutes - 5) })}
          >
            −
          </button>
          <span>Pickup under {filters.maxPickupMinutes} min</span>
          <button
            type="button"
            aria-label="Longer pickup window"
            onClick={() => onFilters({ ...filters, maxPickupMinutes: Math.min(60, filters.maxPickupMinutes + 5) })}
          >
            +
          </button>
        </div>
        <div className="stepper">
          <button
            type="button"
            aria-label="Fewer seats"
            onClick={() => onFilters({ ...filters, minSeats: Math.max(1, filters.minSeats - 1) })}
          >
            −
          </button>
          <span>Minimum seats {filters.minSeats}</span>
          <button
            type="button"
            aria-label="More seats"
            onClick={() => onFilters({ ...filters, minSeats: Math.min(8, filters.minSeats + 1) })}
          >
            +
          </button>
        </div>
      </div>
      <div className="rating-row">
        <div className="mode-picker" role="radiogroup" aria-label="Minimum driver rating">
          {RATING_FILTERS.map((item) => (
            <button
              key={item.label}
              type="button"
              role="radio"
              aria-checked={filters.minRating === item.value}
              className={filters.minRating === item.value ? 'is-on' : ''}
              onClick={() => onFilters({ ...filters, minRating: item.value })}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="include-new">
          <input
            type="checkbox"
            checked={filters.includeNewDrivers}
            onChange={(event) => onFilters({ ...filters, includeNewDrivers: event.target.checked })}
          />
          Include new drivers
        </label>
      </div>
      <div className="mode-picker" role="radiogroup" aria-label="Who drives">
        {whoDrives.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={preference === item.id}
            className={preference === item.id ? 'is-on' : ''}
            onClick={() => onFilters({ ...filters, vehiclePreference: item.id, hideAutonomous: item.id === 'human' })}
          >
            {item.label}
          </button>
        ))}
      </div>
      {standbyActive && <p className="note center">No charge during this wait.</p>}
      {!standbyActive &&
        options.map((option) => (
          <RideOptionCard
            key={option.id}
            option={option}
            timeZone={timeZone}
            selected={option.id === selectedId}
            reviewsBeforeRated={filters.reviewsBeforeRated}
            onSelect={onSelect}
            checkLabel={checkLabelFor(option.operatorChecks)}
          />
        ))}
      {!standbyActive && options.length === 0 && (
        <p className="note warn" role="status">
          {empty}
        </p>
      )}
      {!standbyActive && options.length === 0 && filters.wheelchairAccessibleOnly && (
        <button
          type="button"
          className="text-btn"
          onClick={() => onFilters({ ...filters, wheelchairAccessibleOnly: false })}
        >
          Use a folding wheelchair instead
        </button>
      )}
      {!standbyActive && (
        <div className="sheet-actions">
          <PrimaryButton disabled={!selected} onClick={onConfirm}>
            Confirm ride
          </PrimaryButton>
        </div>
      )}
      <div className="text-actions">
        {!standbyActive && (
          <button type="button" className="text-btn" onClick={onWaitAgain}>
            {standbyAgainLabel(standbySeconds)}
          </button>
        )}
        <button type="button" className="text-btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {onCompareOperators && (
        <button type="button" className="text-btn" onClick={onCompareOperators}>
          Compare operators
        </button>
      )}
      <p className="fine">Canceling before you book is free.</p>
    </section>
  )
}
