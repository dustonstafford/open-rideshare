import { googleMapsNavigate } from '../domain/navigation'
import { formatDriveEstimate, type PositioningRecommendation } from '../domain/positioning'

export function PositioningCard({
  recommendation,
  onNavigate,
  onDismiss,
}: {
  recommendation: PositioningRecommendation
  onNavigate: () => void
  onDismiss: () => void
}) {
  const href = googleMapsNavigate(recommendation.targetLocation.lat, recommendation.targetLocation.lng)
  return (
    <section className="positioning-card" aria-labelledby="positioning-title" data-testid="driver-positioning-card">
      <p className="eyebrow">Optional suggestion</p>
      <h2 id="positioning-title">{recommendation.advisoryMessage}</h2>
      <p className="lede">
        About {formatDriveEstimate(recommendation.travelSeconds, recommendation.milliMiles)} away. This is optional.
        Ignoring or dismissing it has no penalty.
      </p>
      <a className="btn-primary" href={href} target="_blank" rel="noreferrer" onClick={onNavigate}>
        Navigate
      </a>
      <button type="button" className="text-button" onClick={onDismiss}>
        Dismiss
      </button>
    </section>
  )
}

export function PositioningNavigateNote({
  zoneLabel,
  onClear,
}: {
  zoneLabel: string
  onClear: () => void
}) {
  return (
    <p className="note" data-testid="driver-positioning-heading">
      Heading toward {zoneLabel} is optional. You can change course at any time with no penalty.{' '}
      <button type="button" className="text-button" onClick={onClear}>
        Not heading there
      </button>
    </p>
  )
}
