import type { Place } from '../data/types'
import { IconSearch } from './Icons'
import { PrimaryButton } from './PrimaryButton'

export function HomeCard({
  pickup,
  dropoff,
  outside,
  onChangePickup,
  onChooseDropoff,
  onRequest,
  onAddStops,
  onSchedule,
  onCompareOperators,
  wheelchairAccessibleOnly,
  onWheelchairAccessibleOnly,
  savedPlaces,
  onPickSaved,
}: {
  pickup: Place | null
  dropoff: Place | null
  outside: boolean
  onChangePickup: () => void
  onChooseDropoff: () => void
  onRequest: () => void
  onAddStops: () => void
  onSchedule: () => void
  onCompareOperators?: () => void
  wheelchairAccessibleOnly: boolean
  onWheelchairAccessibleOnly: (value: boolean) => void
  savedPlaces?: { id: string; name: string }[]
  onPickSaved?: (id: string) => void
}) {
  return (
    <section className="sheet" aria-labelledby="where-title">
      <h1 id="where-title">Where to?</h1>
      <button type="button" className="place-row" onClick={onChangePickup}>
        <span className="dot" aria-hidden="true" />
        <span>
          <strong>{pickup?.name ?? 'Set pickup'}</strong>
          <small>{pickup?.subtitle ?? 'Current location or a search'}</small>
        </span>
        <em>Change</em>
      </button>
      <button type="button" className="search search-button" onClick={onChooseDropoff}>
        <span>{dropoff ? dropoff.name : 'Drop-off'}</span>
        <IconSearch />
      </button>
      {outside && (
        <p className="note warn" role="alert">
          This pickup is outside the service area. Move the pin inside the highlighted area. Drop-offs can be
          anywhere.
        </p>
      )}
      {!outside && (
        <p className="note">Pickups must be inside the highlighted area. Drop-offs can be anywhere.</p>
      )}
      {dropoff && (
        <PrimaryButton disabled={!pickup || outside} onClick={onRequest}>
          Request ride
        </PrimaryButton>
      )}
      {dropoff && onCompareOperators && (
        <button type="button" className="text-btn" onClick={onCompareOperators}>
          Compare operators
        </button>
      )}
      <label className="switch-row">
        <input
          type="checkbox"
          checked={wheelchairAccessibleOnly}
          onChange={(event) => onWheelchairAccessibleOnly(event.target.checked)}
        />
        Wheelchair-accessible only
      </label>
      {savedPlaces && savedPlaces.length > 0 && (
        <>
          <h2>Saved places</h2>
          <div className="link-row">
            {savedPlaces.map((place) => (
              <button key={place.id} type="button" onClick={() => onPickSaved?.(place.id)}>
                {place.name}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="link-row">
        <button type="button" onClick={onAddStops}>
          Add stops
        </button>
        <button type="button" onClick={onSchedule}>
          Schedule
        </button>
      </div>
    </section>
  )
}
