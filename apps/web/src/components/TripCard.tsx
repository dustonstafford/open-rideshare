import { useState } from 'react'
import type { RiderCommand } from '../domain/avRide'
import { locationSharing } from '../domain/locationSharing'
import type { ActiveTrip } from '../data/types'
import { OperatorCheckLabel } from './OperatorCheckLabel'
import { PickupWaitPanel } from './PickupWaitPanel'
import { Timeline } from './Timeline'

export function TripCard({
  trip,
  timeZone,
  onShare,
  onEnteredCar,
  onEnd,
  onCancel,
  onReport,
  onCommand,
  commandNote = '',
  checkLabel = null,
}: {
  trip: ActiveTrip
  timeZone: string
  onShare: () => void
  onEnteredCar: () => void
  onEnd: () => void
  onCancel: () => void
  onReport: () => void
  /** Sends unlock, honk, help, or emergency to the fleet gateway. */
  onCommand?: (command: RiderCommand) => void
  commandNote?: string
  /** Region copy for this driver. Null when the region does not show it. */
  checkLabel?: string | null
}) {
  const [confirming, setConfirming] = useState(false)
  const share = locationSharing(trip.leg)
  const waiting = trip.leg === 'to-pickup'
  const autonomous = trip.vehicleKind === 'autonomous'
  const atPickup = waiting && (trip.status === 'arrived' || Boolean(trip.pickupWait))
  const canEnterCar = waiting && (trip.status ? trip.status === 'arrived' : true)
  function send(command: RiderCommand) {
    onCommand?.(command)
  }
  return (
    <section className="sheet" aria-labelledby="trip-title" data-testid={autonomous ? 'av-ride' : 'trip-card'}>
      <p className="eyebrow">
        {autonomous
          ? waiting
            ? 'Self-driving car is on the way'
            : 'Self-driving ride'
          : atPickup
            ? 'At the pickup'
            : waiting
              ? 'Driver is on the way'
              : 'On the trip'}
      </p>
      <h1 id="trip-title">
        {autonomous && trip.fleetName ? trip.fleetName : trip.option.firstName} · {trip.option.make} {trip.option.model}
      </h1>
      <div className="match-photos">
        <figure className="match-photo driver">
          <img src={trip.driverPhotoUrl} alt={`Photo of ${trip.option.firstName}`} />
          <figcaption>{trip.option.firstName}</figcaption>
        </figure>
        <figure className="match-photo vehicle">
          <img
            src={trip.vehiclePhotoUrl}
            alt={`Photo of ${trip.option.make} ${trip.option.model}, plate ${trip.plate}`}
          />
          <figcaption>
            {trip.option.make} {trip.option.model}
          </figcaption>
        </figure>
      </div>
      {trip.pickupWait && <PickupWaitPanel wait={trip.pickupWait} />}
      <p className="plate-row">
        <span className="plate" aria-label={`Plate ${trip.plate}`}>
          {trip.plate}
        </span>
      </p>
      {autonomous && (
        <div className="av-actions">
          <button type="button" data-testid="av-unlock" onClick={() => send('unlock')}>
            Unlock
          </button>
          <button type="button" data-testid="av-honk" onClick={() => send('honk')}>
            Honk
          </button>
          <button type="button" data-testid="av-help" onClick={() => send('help')}>
            Help
          </button>
          <a href="tel:911" className="btn-emergency" data-testid="av-emergency" onClick={() => send('emergency')}>
            Emergency
          </a>
        </div>
      )}
      {commandNote && (
        <p className="note" role="status">
          {commandNote}
        </p>
      )}
      <OperatorCheckLabel label={checkLabel} />
      <Timeline option={trip.option} timeZone={timeZone} activeIndex={waiting ? 0 : 2} />
      <p className="note">
        {share.riderPhone
          ? 'Your phone location is shared until pickup.'
          : 'Your phone location stopped at pickup.'}
      </p>
      <div className="text-actions">
        <button type="button" className="text-btn" onClick={onShare}>
          Share trip
        </button>
        {canEnterCar && (
          <button type="button" className="text-btn" onClick={onEnteredCar}>
            I'm in the car
          </button>
        )}
        {!waiting && (
          <button type="button" className="text-btn" onClick={onEnd}>
            End trip
          </button>
        )}
        <button type="button" className="text-btn" onClick={onReport}>
          Report a safety issue
        </button>
      </div>
      {!confirming && (
        <button type="button" className="text-btn danger" onClick={() => setConfirming(true)}>
          Cancel ride
        </button>
      )}
      {confirming && (
        <div className="confirm-box" role="alertdialog" aria-labelledby="cancel-title">
          <p id="cancel-title">
            {waiting
              ? "Cancel this ride? You won't be charged while you're waiting."
              : 'Cancel this ride? You are in the car, so the fare is charged.'}
          </p>
          <div className="text-actions">
            <button type="button" className="text-btn" onClick={() => setConfirming(false)}>
              Keep ride
            </button>
            <button type="button" className="text-btn danger" onClick={onCancel}>
              Cancel ride
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
