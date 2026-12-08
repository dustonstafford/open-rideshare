import { useState } from 'react'
import type { SavedRide } from '../domain/driverWork'
import { PrimaryButton } from './PrimaryButton'

export function ScheduleRide({
  saved,
  onSave,
  onClose,
}: {
  saved: SavedRide[]
  onSave: (ride: SavedRide) => void
  onClose: () => void
}) {
  const [when, setWhen] = useState('2026-12-09T09:30')
  return (
    <section className="sheet" aria-labelledby="schedule-title">
      <h1 id="schedule-title">Schedule a ride</h1>
      <p className="lede">This saves a reminder. It does not book the ride.</p>
      <label className="rate-field">
        Time
        <input type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} />
      </label>
      <p className="note">Pickup Little Italy. Destination Balboa Park.</p>
      <PrimaryButton
        onClick={() =>
          onSave({
            id: `saved-${saved.length + 1}`,
            when: new Date(when).toISOString(),
            pickupLabel: 'Little Italy',
            dropoffLabel: 'Balboa Park',
            latitude: 32.7312,
            longitude: -117.1538,
          })
        }
      >
        Save ride
      </PrimaryButton>
      {saved.length > 0 && (
        <ul className="plain-list">
          {saved.map((ride) => (
            <li key={ride.id}>
              {ride.pickupLabel} to {ride.dropoffLabel}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="text-button" onClick={onClose}>
        Close
      </button>
    </section>
  )
}

export function SchedulePrompt({
  pickupLabel,
  dropoffLabel,
  onOpen,
  onIgnore,
}: {
  pickupLabel: string
  dropoffLabel: string
  onOpen: () => void
  onIgnore: () => void
}) {
  return (
    <section className="sheet" role="dialog" aria-labelledby="due-title">
      <p className="eyebrow">Saved ride</p>
      <h1 id="due-title">Your ride is ready to book</h1>
      <p className="lede">
        {pickupLabel} to {dropoffLabel}. Opening this fills in a live booking. Ignoring it books nothing.
      </p>
      <PrimaryButton onClick={onOpen}>Open booking</PrimaryButton>
      <button type="button" className="text-button" onClick={onIgnore}>
        Ignore
      </button>
    </section>
  )
}
