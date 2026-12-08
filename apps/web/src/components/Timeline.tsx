import type { RideOption } from '../domain/match'
import { formatClock } from '../domain/time'

export function Timeline({
  option,
  timeZone,
  activeIndex = -1,
}: {
  option: RideOption
  timeZone: string
  /** 0 approaching pickup, 2 on the trip. -1 means the quote has not started. */
  activeIndex?: number
}) {
  const steps = [
    { value: `${option.minutesUntilPickup} min`, caption: 'until pickup' },
    { value: formatClock(option.pickupAt, timeZone), caption: 'pickup' },
    { value: `${option.rideMinutes} min`, caption: 'ride' },
    { value: formatClock(option.dropoffAt, timeZone), caption: 'drop-off' },
  ]
  return (
    <ol className="timeline" aria-label="Trip timeline">
      {steps.map((step, index) => {
        const state = activeIndex < 0 ? 'upcoming' : index < activeIndex ? 'done' : index === activeIndex ? 'now' : 'upcoming'
        return (
          <li key={step.caption} className={`timeline-step is-${state}`}>
            <span className="timeline-value">{step.value}</span>
            <span className="timeline-dot" aria-hidden="true" />
            <span className="timeline-caption">{step.caption}</span>
          </li>
        )
      })}
    </ol>
  )
}
