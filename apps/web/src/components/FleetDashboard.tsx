import { canRead } from '../auth/access'
import { formatCents } from '../domain/money'
import { sampleHotspots } from '../driver/samples'
import { groupedHotspots } from '../engine/stub'

const carsOnline = 4
const activeTrips = 2
const earningsCents = 18420
const ratingAverage = 4.8
const ratingCount = 12

const incidents = [
  { id: 'on-time', summary: 'Low-speed curb contact. No injury.', overdue: false },
  { id: 'late', summary: 'Another vehicle changed lanes into the car.', overdue: true },
]

export function FleetDashboard() {
  const hotspots = canRead({
    role: 'fleet',
    table: 'hotspots',
    actorId: 'fleet-northline',
    hotspotRiders: 5,
  })
    ? groupedHotspots(sampleHotspots)
    : []
  return (
    <section className="sheet" aria-labelledby="fleet-title" data-testid="fleet-dashboard">
      <p className="eyebrow">Northline</p>
      <h1 id="fleet-title">Fleet</h1>
      <div className="stat-grid">
        <p>
          <strong>{carsOnline}</strong>
          <span>Cars online</span>
        </p>
        <p>
          <strong>{activeTrips}</strong>
          <span>Active trips</span>
        </p>
        <p>
          <strong>{formatCents(earningsCents)}</strong>
          <span>Completed trip totals</span>
        </p>
        <p>
          <strong>
            ★ {ratingAverage.toFixed(1)}
          </strong>
          <span>{ratingCount} ratings</span>
        </p>
      </div>
      <p className="fine">
        The operator collects the fare from the rider, keeps the self-driving operator fee, and pays the rest to the
        fleet on the same payout timing as a driver. A replacement after a breakdown is recorded against the fleet.
      </p>
      <h2>Incidents</h2>
      <ul className="plain-list">
        {incidents.map((incident) => (
          <li key={incident.id}>
            {incident.summary}{' '}
            {incident.overdue ? <span className="overdue">Overdue</span> : <span>Reported on time</span>}
          </li>
        ))}
      </ul>
      <h2>Demand</h2>
      <p className="lede">The same hot areas drivers see, once 5 or more riders are there.</p>
      <ul className="plain-list">
        {hotspots.map((group) => (
          <li key={group.areaId}>
            <strong>{group.label}</strong> · {group.riders} riders
            {group.savedRides > 0 ? ` (${group.savedRides} saved)` : ''}
          </li>
        ))}
      </ul>
    </section>
  )
}
