import { useState } from 'react'
import { demoBanner, riderAndDriverLinks } from './demo'
import { signals } from './sample'

const demo = import.meta.env.VITE_DEMO === 'true'

type Page = 'signals' | 'rates' | 'supply' | 'demand' | 'safety'

const pages: { id: Page; label: string }[] = [
  { id: 'signals', label: 'Signals' },
  { id: 'rates', label: 'Rates' },
  { id: 'supply', label: 'Supply' },
  { id: 'demand', label: 'Demand' },
  { id: 'safety', label: 'Safety' },
]

export function App() {
  const [page, setPage] = useState<Page>('signals')
  const links = riderAndDriverLinks(import.meta.env.BASE_URL, window.location.origin)
  return (
    <div className="desk" data-ready="true">
      {demo && (
        <div className="demo-banner">
          <p>{demoBanner}</p>
          <nav aria-label="Demo role">
            <a href={links.rider}>Rider</a>
            <a href={links.driver}>Driver</a>
            <a href={import.meta.env.BASE_URL} aria-current="page">
              Operator
            </a>
          </nav>
        </div>
      )}
      <aside>
        <p className="mark">Operator</p>
        <p className="aside-note">Aggregates only. No live map.</p>
        <nav aria-label="Dashboard">
          {pages.map((item) => (
            <button key={item.id} type="button" className={page === item.id ? 'is-on' : ''} onClick={() => setPage(item.id)}>
              {item.label}
            </button>
          ))}
        </nav>
      </aside>
      <main>
        {page === 'signals' && <Signals />}
        {page === 'rates' && <Rates />}
        {page === 'supply' && <Supply />}
        {page === 'demand' && <Demand />}
        {page === 'safety' && <Safety />}
      </main>
    </div>
  )
}

function Signals() {
  return (
    <section>
      <h1>Market signals</h1>
      <p className="lede">Counts for this week. A decline here is not an acceptance rate on a profile.</p>
      <div className="grid">
        <Stat label="Drivers online" value={String(signals.onlineDrivers)} />
        <Stat label="Requests" value={String(signals.requests)} />
        <Stat label="Unmet" value={String(signals.unmet)} />
        <Stat label="Booked after a quote" value={`${signals.booked} of ${signals.quotesShown}`} />
      </div>
    </section>
  )
}

function Rates() {
  return (
    <section>
      <h1>Published rates</h1>
      <p className="lede">
        Drivers in each band, set against a {'$'}
        {(signals.floorPerMileCents / 100).toFixed(2)} per-mile floor. No driver is named.
      </p>
      <ul>
        {signals.rateBuckets.map((bucket) => (
          <li key={bucket.label}>
            <strong>{bucket.drivers}</strong> {bucket.label}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Supply() {
  return (
    <section>
      <h1>Supply by area</h1>
      <p className="lede">Area buckets with enough trips to show. This is not a street-by-street history.</p>
      <ul>
        {signals.areas.map((area) => (
          <li key={area.area}>
            <strong>{area.area}</strong> · {area.onlineDrivers} online · {area.requests} requests
          </li>
        ))}
      </ul>
    </section>
  )
}

function Demand() {
  return (
    <section>
      <h1>Demand</h1>
      <div className="grid">
        <Stat label="Unmet requests" value={String(signals.unmet)} />
        <Stat label="Abandoned" value={String(signals.abandoned)} />
        <Stat label="Driver declines" value={String(signals.declines)} />
        <Stat label="Joined" value={`${signals.ridersJoined} riders · ${signals.driversJoined} drivers`} />
        <Stat label="Left" value={`${signals.ridersLeft} riders · ${signals.driversLeft} drivers`} />
      </div>
    </section>
  )
}

function Safety() {
  return (
    <section>
      <h1>Safety reports</h1>
      <p className="lede">Each report is handled directly. This screen has no name and no location trail.</p>
      <ul>
        {signals.safety.map((item) => (
          <li key={`${item.category}-${item.when}`}>
            <strong>{item.category}</strong> · {item.when} · {item.state === 'waiting' ? 'Waiting' : 'Handled'}
          </li>
        ))}
      </ul>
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
