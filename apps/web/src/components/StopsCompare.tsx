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
  onWait,
  onTwoRides,
  onClose,
}: {
  onWait: () => void
  onTwoRides: () => void
  onClose: () => void
}) {
  return (
    <section className="sheet" aria-labelledby="stops-title">
      <h1 id="stops-title">Add a stop</h1>
      <p className="lede">Little Italy, stop at Balboa Park, then back. The return of two rides is a reminder until you book it.</p>
      <div className="compare">
        <article>
          <h2>Wait at the stop</h2>
          <p className="fare">{sample.waitCents !== null ? formatCents(sample.waitCents) : 'Unavailable'}</p>
          <p className="note">One ride. Wait billed for {sample.billedWaitMinutes} minutes.</p>
          <PrimaryButton onClick={onWait}>Use one ride</PrimaryButton>
        </article>
        <article>
          <h2>Two rides</h2>
          <p className="fare">{formatCents(sample.outboundCents)} now</p>
          <p className="note">Return later {formatCents(sample.returnLaterCents)}. Nothing is charged for that ride yet.</p>
          <PrimaryButton onClick={onTwoRides}>Book the first ride</PrimaryButton>
        </article>
      </div>
      <button type="button" className="text-button" onClick={onClose}>
        Close
      </button>
    </section>
  )
}
