import type { Place } from '../data/types'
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
          placeholder="Search"
          enterKeyHint="search"
        />
        <IconSearch />
      </label>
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
