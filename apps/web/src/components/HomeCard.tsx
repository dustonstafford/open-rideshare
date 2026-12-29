import type { Place } from '../data/types'
import { IconDropoff, IconPickup, IconSearch } from './Icons'
import { PrimaryButton } from './PrimaryButton'

export function HomeCard({
  pickup,
  dropoff,
  outside,
  locating,
  offerSamplePickup,
  areaName,
  hasArea,
  onChangePickup,
  onChooseDropoff,
  onRequest,
  onAddStops,
  onSchedule,
  onCompareOperators,
  onUseLocation,
  onUseSamplePickup,
  wheelchairAccessibleOnly,
  onWheelchairAccessibleOnly,
  savedPlaces,
  onPickSaved,
}: {
  pickup: Place | null
  dropoff: Place | null
  outside: boolean
  locating?: boolean
  offerSamplePickup?: boolean
  areaName?: string
  hasArea?: boolean
  onChangePickup: () => void
  onChooseDropoff: () => void
  onRequest: () => void
  onAddStops: () => void
  onSchedule: () => void
  onCompareOperators?: () => void
  onUseLocation?: () => void
  onUseSamplePickup?: () => void
  wheelchairAccessibleOnly: boolean
  onWheelchairAccessibleOnly: (value: boolean) => void
  savedPlaces?: { id: string; name: string }[]
  onPickSaved?: (id: string) => void
}) {
  return (
    <section className="sheet" aria-labelledby="where-title">
      <h1 id="where-title">Where to?</h1>
      <button type="button" className="place-row" onClick={onChangePickup}>
        <span className="place-icon is-pickup" aria-hidden="true">
          <IconPickup />
        </span>
        <span>
          <strong>{pickup?.name ?? (locating ? 'Finding your location…' : 'Set pickup')}</strong>
          <small>{pickup?.subtitle ?? 'Use your location or enter an address'}</small>
        </span>
        <em>Change</em>
      </button>
      <button type="button" className="search search-button" onClick={onChooseDropoff}>
        <span className="place-icon is-dropoff" aria-hidden="true">
          <IconDropoff />
        </span>
        <span>{dropoff ? dropoff.name : 'Drop-off address'}</span>
        <IconSearch />
      </button>
      {onUseLocation && (
        <button type="button" className="text-btn" onClick={onUseLocation}>
          Use my current location
        </button>
      )}
      {offerSamplePickup && onUseSamplePickup && (
        <button type="button" className="text-btn" onClick={onUseSamplePickup}>
          Use sample San Diego pickup
        </button>
      )}
      {outside && (
        <p className="note warn" role="alert">
          This pickup is outside the service area. Move the pin inside the highlighted area. Drop-offs can be
          anywhere.
        </p>
      )}
      {!outside && hasArea && (
        <p className="note">
          Pickups must be inside the highlighted area{areaName ? ` (${areaName})` : ''}. Drop-offs can be anywhere.
        </p>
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
