import { formatBps, formatCents } from '../domain/money'
import { autonomousBadge, fareListFleetName, showsNewBadge, type RideOption, type VehicleKind } from '../domain/match'
import { OperatorCheckLabel } from './OperatorCheckLabel'
import { Timeline } from './Timeline'

export type FareCardOption = RideOption & { vehicleKind?: VehicleKind; fleetName?: string | null }

export function RideOptionCard({
  option,
  timeZone,
  selected,
  reviewsBeforeRated,
  onSelect,
  checkLabel = null,
}: {
  option: FareCardOption
  timeZone: string
  selected: boolean
  reviewsBeforeRated: number
  onSelect: (id: string) => void
  /** Region copy. Null on us-ca, so the fare list stays the total, the car, and the timeline. */
  checkLabel?: string | null
}) {
  const isNew = showsNewBadge(option.reviewCount, reviewsBeforeRated)
  const badge = autonomousBadge(option)
  const fleet = fareListFleetName(option)
  return (
    <button
      type="button"
      className={selected ? 'option-card is-selected' : 'option-card'}
      data-testid="ride-option"
      aria-pressed={selected}
      onClick={() => onSelect(option.id)}
    >
      <div className="fare-row">
        <p className="fare">{formatCents(option.totalCents)}</p>
        <p className="eta">{option.minutesUntilPickup} min</p>
      </div>
      {option.operatorFeeCents != null && option.driverShareCents != null && option.totalCents > 0 && (
        <p className="note" data-testid="quote-split">
          Operator fee {formatBps(Math.round((option.operatorFeeCents * 10_000) / option.totalCents))} · Driver share{' '}
          {formatBps(10_000 - Math.round((option.operatorFeeCents * 10_000) / option.totalCents))}
        </p>
      )}
      <p className="driver-line">
        <span>{option.firstName}</span>
        {badge && <span className="badge-av">{badge}</span>}
        {fleet && <span className="fleet-name">{fleet}</span>}
        {isNew ? (
          <span className="badge-new">New</span>
        ) : (
          <span className="rating-score" aria-label={`Rated ${option.rating.toFixed(1)}`}>
            ★ {option.rating.toFixed(1)}
          </span>
        )}
      </p>
      <p className="car">
        {option.make} {option.model}
        <span> · {option.seats} seats</span>
      </p>
      <p className="note">{option.pickupGraceMinutes === 0 ? 'No free wait at pickup' : `${option.pickupGraceMinutes} min free at pickup`}</p>
      <OperatorCheckLabel label={checkLabel} />
      <Timeline option={option} timeZone={timeZone} />
    </button>
  )
}
