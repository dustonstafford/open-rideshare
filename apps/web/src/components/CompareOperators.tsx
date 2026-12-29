import { useEffect, useMemo, useState } from 'react'
import { buildHandoffUrl, rankQuotes, type CompareSort, type RankedQuote } from '@open-rideshare/operator-protocol'
import { formatCents } from '../domain/money'
import { compareOperatorQuotes, formatShare, type CompareTrip } from '../competition/quotes'
import { PrimaryButton } from './PrimaryButton'

const sorts: { id: CompareSort; label: string }[] = [
  { id: 'best', label: 'Best Match' },
  { id: 'cheapest', label: 'Cheapest' },
  { id: 'fastest', label: 'Fastest' },
]

export function CompareOperators({
  trip,
  onPickHome,
  onClose,
}: {
  trip: CompareTrip
  onPickHome: () => void
  onClose: () => void
}) {
  const [quotes, setQuotes] = useState<RankedQuote[] | null>(null)
  const [sort, setSort] = useState<CompareSort>('best')
  const [error, setError] = useState<string | null>(null)
  const [handoff, setHandoff] = useState<RankedQuote | null>(null)
  const ranked = useMemo(() => (quotes ? rankQuotes(quotes, sort) : null), [quotes, sort])

  useEffect(() => {
    let cancel = false
    void compareOperatorQuotes(trip)
      .then((rows) => {
        if (!cancel) setQuotes(rows)
      })
      .catch((caught: unknown) => {
        if (!cancel) setError(caught instanceof Error ? caught.message : 'Could not load operator quotes.')
      })
    return () => {
      cancel = true
    }
  }, [trip])

  if (handoff) {
    const href = buildHandoffUrl({
      handoffUrl: handoff.handoffUrl,
      quoteId: handoff.quoteId,
      pickup: handoff.pickup,
      dropoff: handoff.dropoff,
      region: 'us-ca',
    })
    return (
      <section className="sheet tall" aria-labelledby="handoff-title" data-testid="operator-handoff">
        <h1 id="handoff-title">Continue with {handoff.operatorName}</h1>
        <p className="lede">
          This ride will be booked with {handoff.operatorName}. Your name, phone, and account stay with this app until
          you sign in there.
        </p>
        <p className="fare">{formatCents(handoff.priceCents)}</p>
        <p className="note">
          Operator fee {formatShare(handoff.operatorFeeBps)} · Driver share {formatShare(handoff.driverShareBps)}
        </p>
        <PrimaryButton
          onClick={() => {
            window.location.assign(href)
          }}
        >
          Open {handoff.operatorName}
        </PrimaryButton>
        <button type="button" className="text-btn" onClick={() => setHandoff(null)}>
          Back to quotes
        </button>
      </section>
    )
  }

  const sortLabel = sorts.find((item) => item.id === sort)?.label ?? 'Best Match'

  return (
    <section className="sheet tall" aria-labelledby="compare-title" data-testid="compare-operators">
      <h1 id="compare-title">Compare operators</h1>
      <p className="lede">
        Quotes from your operator and other operators in range. Sorted by {sortLabel}. No account is sent until you pick
        one.
      </p>
      <div className="mode-picker" role="radiogroup" aria-label="Compare sort">
        {sorts.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={sort === item.id}
            className={sort === item.id ? 'is-on' : ''}
            onClick={() => setSort(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="note">
        {trip.pickup.name} → {trip.dropoff.name}
      </p>
      {error && (
        <p className="note warn" role="alert">
          {error}
        </p>
      )}
      {!ranked && !error && <p className="note">Loading signed quotes…</p>}
      {ranked?.map((quote, index) => (
        <button
          key={quote.operatorId}
          type="button"
          className={index === 0 ? 'option-card is-selected' : 'option-card'}
          data-testid="operator-quote"
          onClick={() => {
            if (quote.home) onPickHome()
            else setHandoff(quote)
          }}
        >
          <div className="fare-row">
            <p className="fare">{formatCents(quote.priceCents)}</p>
            <p className="eta">{quote.etaMinutes} min</p>
          </div>
          <p className="driver-line compare-line">
            <span className="compare-name">{quote.operatorName}</span>
            <span className="compare-badges">
              {quote.home ? <span className="badge-new">Home</span> : <span className="badge-av">Other operator</span>}
              {quote.bestMatch && <span className="badge-new">Best Match</span>}
              {quote.cheapest && <span className="badge-new">Cheapest</span>}
              {quote.fastest && <span className="badge-av">Fastest</span>}
            </span>
          </p>
          <p className="note">
            Operator fee {formatShare(quote.operatorFeeBps)} · Driver share {formatShare(quote.driverShareBps)}
          </p>
          <p className="note">
            {quote.rating == null ? 'New operator' : `★ ${quote.rating.toFixed(1)}`} · {formatCents(quote.operatorFeeCents)}{' '}
            operator · {formatCents(quote.driverShareCents)} driver
          </p>
        </button>
      ))}
      {ranked && ranked.length === 0 && <p className="note">No operator in range returned a quote.</p>}
      <button type="button" className="text-btn" onClick={onClose}>
        Back
      </button>
    </section>
  )
}
