import { useEffect, useRef, useState } from 'react'
import type { Place } from '../data/types'
import { formatCents } from '../domain/money'
import { compareRoundTrip } from '../engine/stub'
import { PrimaryButton } from './PrimaryButton'

const sample = compareRoundTrip({
  perMileCents: 92,
  perMinuteCents: 30,
  outboundMiles: 4,
  outboundMinutes: 14,
  returnMiles: 4,
  returnMinutes: 14,
  waitMinutes: 10,
  maxWaitMinutes: 10,
  acceptsStops: true,
})

export function StopsCompare({
  pickupLabel,
  dropoffLabel,
  stop,
  onSearch,
  onPickStop,
  onWait,
  onTwoRides,
  onClose,
}: {
  pickupLabel: string
  dropoffLabel: string
  stop: Place | null
  onSearch: (query: string, signal?: AbortSignal) => Promise<Place[]>
  onPickStop: (place: Place | null) => void
  onWait: () => void
  onTwoRides: () => void
  onClose: () => void
}) {
  const [query, setQuery] = useState(stop?.name ?? '')
  const [results, setResults] = useState<Place[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'empty' | 'error'>('idle')
  const searchRef = useRef(onSearch)
  searchRef.current = onSearch

  useEffect(() => {
    const needle = query.trim()
    if (!needle || needle === stop?.name) {
      setResults([])
      setStatus('idle')
      return
    }
    const controller = new AbortController()
    setStatus('loading')
    const timer = window.setTimeout(() => {
      void searchRef.current(needle, controller.signal)
        .then((hits) => {
          if (controller.signal.aborted) return
          setResults(hits)
          setStatus(hits.length === 0 ? 'empty' : 'idle')
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) return
          if (caught instanceof DOMException && caught.name === 'AbortError') return
          setResults([])
          setStatus('error')
        })
    }, 280)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [query, stop?.name])

  return (
    <section className="sheet" aria-labelledby="stops-title">
      <h1 id="stops-title">Add a stop</h1>
      <p className="lede">
        {pickupLabel}, then a stop, then {dropoffLabel}. The return of two rides is a reminder until you book it.
      </p>
      <label className="search">
        <span className="sr-only">Stop address</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Stop address or place"
          enterKeyHint="search"
          autoComplete="street-address"
        />
      </label>
      {status === 'loading' && <p className="note">Searching…</p>}
      {status === 'empty' && <p className="note">No places match that search.</p>}
      {status === 'error' && (
        <p className="note warn" role="alert">
          Address search failed. Try again.
        </p>
      )}
      {results.length > 0 && (
        <ul className="results" role="listbox" aria-label="Stop places">
          {results.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                className="result"
                onClick={() => {
                  onPickStop(place)
                  setQuery(place.name)
                  setResults([])
                }}
              >
                <span>{place.name}</span>
                <small>{place.subtitle}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {stop && (
        <p className="selected-place">
          <strong>{stop.name}</strong>
          <span>{stop.subtitle}</span>
        </p>
      )}
      <div className="compare">
        <article>
          <h2>Wait at the stop</h2>
          <p className="fare">{sample.waitCents !== null ? formatCents(sample.waitCents) : 'Unavailable'}</p>
          <p className="note">One ride. Wait billed for {sample.billedWaitMinutes} minutes.</p>
          <PrimaryButton disabled={!stop} onClick={onWait}>
            Use one ride
          </PrimaryButton>
        </article>
        <article>
          <h2>Two rides</h2>
          <p className="fare">{formatCents(sample.outboundCents)} now</p>
          <p className="note">Return later {formatCents(sample.returnLaterCents)}. Nothing is charged for that ride yet.</p>
          <PrimaryButton disabled={!stop} onClick={onTwoRides}>
            Book the first ride
          </PrimaryButton>
        </article>
      </div>
      <button type="button" className="text-button" onClick={onClose}>
        Close
      </button>
    </section>
  )
}
