import { balanceLabel, demoCoveragePlan, kindLabel, plotPoint, statusLabel } from './coveragePlan'

export function CoverageView() {
  const plan = demoCoveragePlan()
  return (
    <section data-testid="operator-coverage-view">
      <h1>Fleet coverage</h1>
      <p className="lede">
        Current positions of online cars, live demand zones, and optional positioning advice. This view keeps the latest
        point only. It does not keep a location trail.
      </p>
      <div className="grid">
        <Stat label="Online" value={String(plan.summary.totalOnline)} />
        <Stat label="Human" value={String(plan.summary.humanOnline)} />
        <Stat label="Self-driving" value={String(plan.summary.autonomousOnline)} />
        <Stat label="Idle" value={String(plan.summary.idle)} />
        <Stat label="On a trip or pickup" value={String(plan.summary.onTrip + plan.summary.enRouteToPickup)} />
        <Stat label="Repositioning" value={String(plan.summary.repositioning)} />
      </div>
      <div className="coverage-map" aria-label="Current vehicle positions and demand zones">
        {plan.zones
          .filter((zone) => !zone.suppressed)
          .map((zone) => {
            const point = plotPoint(zone.center.lat, zone.center.lng)
            return (
              <span
                key={zone.zoneId}
                className={`coverage-zone is-${zone.balance}`}
                style={{ left: `${point.x}%`, top: `${point.y}%` }}
              >
                {zone.label}
              </span>
            )
          })}
        {plan.vehicles.map((vehicle) => {
          const point = plotPoint(vehicle.location.lat, vehicle.location.lng)
          return (
            <span
              key={vehicle.vehicleId}
              className={`coverage-car is-${vehicle.vehicleKind} is-${vehicle.status}`}
              style={{ left: `${point.x}%`, top: `${point.y}%` }}
              title={`${vehicle.label} · ${statusLabel(vehicle.status)}`}
            />
          )
        })}
      </div>
      <h2>Demand zones</h2>
      <ul>
        {plan.zones.map((zone) => (
          <li key={zone.zoneId}>
            <strong>{zone.label}</strong> · {balanceLabel(zone.balance)}
            {zone.suppressed
              ? ' · fewer than 5 riders, so the zone stays hidden from drivers'
              : ` · ${zone.liveRequests} live · ${zone.idleHumanCount + zone.idleAutonomousCount} idle · ${zone.incomingDropoffCount} finishing soon · ${zone.incomingRepositioningCount} heading in`}
          </li>
        ))}
      </ul>
      <h2>Online cars</h2>
      <ul>
        {plan.vehicles.map((vehicle) => (
          <li key={vehicle.vehicleId}>
            <strong>{vehicle.label}</strong> · {kindLabel(vehicle.vehicleKind)} · {statusLabel(vehicle.status)}
            {vehicle.currentZoneLabel ? ` · ${vehicle.currentZoneLabel}` : ''}
            {vehicle.dropoffZoneLabel && vehicle.dropoffEtaSeconds != null
              ? ` · dropoff ${vehicle.dropoffZoneLabel} in ${Math.max(1, Math.round(vehicle.dropoffEtaSeconds / 60))} min`
              : ''}
            {vehicle.recommendedZoneLabel ? ` · optional move to ${vehicle.recommendedZoneLabel}` : ''}
          </li>
        ))}
      </ul>
      <h2>Positioning advice</h2>
      <p className="fine">Advice is optional. A driver or fleet that ignores or dismisses it is not penalized.</p>
      {plan.recommendations.length === 0 ? (
        <p className="lede">No move is worth the empty miles right now.</p>
      ) : (
        <ul>
          {plan.recommendations.map((row) => (
            <li key={`${row.vehicleId}-${row.targetZoneId}`}>
              <strong>{row.advisoryMessage}</strong>
              <span>
                {' '}
                · {kindLabel(row.vehicleKind)} · about {Math.max(1, Math.round(row.travelSeconds / 60))} min
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <article>
      <p>{label}</p>
      <strong>{value}</strong>
    </article>
  )
}
