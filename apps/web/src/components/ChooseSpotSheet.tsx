import type { Place } from '../data/types'
import type { SearchStatus } from '../ride/useRide'
import { IconSearch } from './Icons'
import { PrimaryButton } from './PrimaryButton'

export function ChooseSpotSheet({
  title,
  confirmLabel,
  query,
  onQueryChange,
  results,
  onSelect,
  selected,
  blockedMessage,
  areaNote,
  onConfirm,
  searchStatus = 'idle',
  onUseLocation,
  kind = 'pickup',
}: {
  title: string
  confirmLabel: string
  query: string
  onQueryChange: (value: string) => void
  results: Place[]
  onSelect: (place: Place) => void
  selected: Place | null
  blockedMessage: string | null
  areaNote: string | null
  onConfirm: () => void
  searchStatus?: SearchStatus
  onUseLocation?: () => void
  kind?: 'pickup' | 'dropoff' | 'stop'
}) {
  const disabled = !selected || Boolean(blockedMessage)
  return (
    <section className="sheet" aria-labelledby="spot-title">
      <h1 id="spot-title">{title}</h1>
      <label className="search">
        <span className="sr-only">Search</span>
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Street address or place"
          enterKeyHint="search"
          autoComplete="street-address"
          autoCorrect="off"
          spellCheck={false}
          inputMode="search"
        />
        <IconSearch />
      </label>
      {onUseLocation && kind === 'pickup' && (
        <button type="button" className="text-btn" onClick={onUseLocation}>
          Use my current location
        </button>
      )}
      <p className="note">Or tap the map, or drag, to place the pin.</p>
      {searchStatus === 'loading' && (
        <p className="note" role="status">
          Searching…
        </p>
      )}
      {searchStatus === 'empty' && (
        <p className="note" role="status">
          No places match that search. Try a street address, or tap the map.
        </p>
      )}
      {searchStatus === 'error' && (
        <p className="note warn" role="alert">
          Address search failed. Try again, or tap the map.
        </p>
      )}
      {results.length > 0 && (
        <ul className="results" role="listbox" aria-label="Places">
          {results.map((place) => (
            <li key={place.id}>
              <button type="button" className="result" onClick={() => onSelect(place)}>
                <span>{place.name}</span>
                <small>{place.subtitle}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {results.length > 0 && <p className="fine">Search © OpenStreetMap contributors</p>}
      {selected && !blockedMessage && (
        <p className="selected-place">
          <strong>{selected.name}</strong>
          <span>{selected.subtitle}</span>
        </p>
      )}
      {blockedMessage && (
        <p className="note warn" role="alert">
          {blockedMessage}
        </p>
      )}
      {areaNote && !blockedMessage && <p className="note">{areaNote}</p>}
      <PrimaryButton disabled={disabled} onClick={onConfirm}>
        {confirmLabel}
      </PrimaryButton>
    </section>
  )
}
