import {
  RATING_FILTERS,
  type MatchMode,
  type OperatorChecks,
  type RideListFilters,
  type RideOption,
} from '../domain/match'
import { askedDriversCopy, formatRemaining, standbyAgainLabel, standbyTitle } from '../domain/standby'
import { riderLabelFor } from '../regions/active'
import { RideOptionCard } from './RideOptionCard'
import { PrimaryButton } from './PrimaryButton'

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
  checkLabelFor = riderLabelFor,
}: {
  standbySeconds: number
  remainingSeconds: number
  standbyActive: boolean
  askedCount: number
  filters: RideListFilters
  onFilters: (filters: RideListFilters) => void
  options: RideOption[]
  selectedId: string | null
  onSelect: (id: string) => void
  timeZone: string
  onConfirm: () => void
  onWaitAgain: () => void
  onCancel: () => void
  /** Defaults to the active region. Tests pass the none-region label here. */
  checkLabelFor?: (checks: OperatorChecks | undefined) => string | null
}) {
  const selected = options.some((option) => option.id === selectedId)
  return (
    <section className="sheet" aria-labelledby="request-title">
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
          {filters.wheelchairAccessibleOnly
            ? 'No wheelchair-accessible vehicle is available right now. A folding wheelchair can ride in a standard car, or try again.'
            : 'No driver matches these filters. Raise the pickup time or include more drivers.'}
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
      <p className="fine">Canceling before you book is free.</p>
    </section>
  )
}
