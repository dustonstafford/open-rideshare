import type { SharedTrip } from '../data/types'

export function SharedTripView({ trip }: { trip: SharedTrip }) {
  return (
    <section className="sheet" aria-labelledby="shared-title">
      <p className="eyebrow">Shared trip</p>
      <h1 id="shared-title">
        {trip.option.firstName} · {trip.car}
      </h1>
      <p className="plate-row">
        <span className="plate">{trip.plate}</span>
      </p>
      <p className="route-labels">
        <span>{trip.pickupLabel}</span>
        <span aria-hidden="true">→</span>
        <span>{trip.dropoffLabel}</span>
      </p>
      <p className="note">Live car location is on the map. The fare is not shown on a shared trip.</p>
    </section>
  )
}
