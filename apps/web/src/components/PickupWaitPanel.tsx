import { useState } from 'react'
import {
  PICKUP_WAIT_EXTENSION_MINUTES,
  canBuyPickupWaitExtension,
  minuteChargeMicro,
  MICROCENTS_PER_CENT,
  pickupWaitExtensionCents,
  roundDivHalfAway,
  type PickupWaitExtensionMinutes,
} from '@open-rideshare/engine'
import type { PickupWaitView } from '../data/types'
import { formatCents } from '../domain/money'

export type { PickupWaitView }

function centsForSeconds(perMinuteMicrocents: number, seconds: number): number {
  if (seconds <= 0) return 0
  return Number(roundDivHalfAway(minuteChargeMicro(perMinuteMicrocents, seconds), BigInt(MICROCENTS_PER_CENT)))
}

function clock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds)
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function PickupWaitPanel({
  wait,
  onExtend,
}: {
  wait: PickupWaitView
  onExtend?: (minutes: PickupWaitExtensionMinutes) => void
}) {
  const [open, setOpen] = useState(wait.sheetOpen ?? false)
  const [pending, setPending] = useState<PickupWaitExtensionMinutes | null>(null)
  const [purchased, setPurchased] = useState(wait.purchasedExtraMinutes)
  const [notice, setNotice] = useState(wait.notice ?? null)
  const graceLeft = Math.max(0, wait.graceSeconds - wait.elapsedSeconds)
  const billedSeconds = Math.max(0, wait.elapsedSeconds - wait.graceSeconds)
  const runningCents = centsForSeconds(wait.perMinuteMicrocents, billedSeconds)
  const noShowSeconds = wait.riderNoShowWaitSeconds + purchased * 60
  const inWindow = wait.elapsedSeconds < noShowSeconds
  const choices = PICKUP_WAIT_EXTENSION_MINUTES.filter((minutes) =>
    canBuyPickupWaitExtension({
      purchasedExtraSeconds: purchased * 60,
      maxExtraSeconds: wait.maxExtraMinutes * 60,
      addMinutes: minutes,
    }),
  )
  const showButton = wait.role === 'rider' && wait.maxExtraMinutes > 0 && inWindow && choices.length > 0

  function confirm() {
    if (pending === null) return
    const added = pending
    const next = purchased + added
    setPurchased(next)
    const noShowAt = clock(wait.riderNoShowWaitSeconds + next * 60)
    setNotice(`Added ${added} minutes. You pay only the minutes you use. No-show is now ${noShowAt} from arrival.`)
    onExtend?.(added)
    setPending(null)
    setOpen(false)
  }

  return (
    <div className="pickup-wait" data-testid="pickup-wait">
      <p className="eyebrow">{graceLeft > 0 ? 'Free pickup grace' : 'Pickup wait'}</p>
      {graceLeft > 0 ? (
        <>
          <p className="wait-readout" data-testid="grace-countdown">
            Free for {clock(graceLeft)}
          </p>
          <p className="note">
            Then {formatCents(centsForSeconds(wait.perMinuteMicrocents, 60))} per minute. The free time is{' '}
            {wait.graceSeconds / 60} min.
          </p>
        </>
      ) : (
        <>
          <p className="wait-readout" data-testid="pickup-wait-charge">
            {formatCents(runningCents)}
          </p>
          <p className="note">
            {Math.ceil(billedSeconds / 60)} min past the free {wait.graceSeconds / 60} min, at the driver&apos;s
            per-minute rate.
          </p>
        </>
      )}
      {wait.role === 'driver' && notice && (
        <p className="note" role="status">
          {notice}
        </p>
      )}
      {wait.role === 'rider' && notice && (
        <p className="note" role="status">
          {notice}
        </p>
      )}
      {showButton && !open && (
        <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>
          Need more time
        </button>
      )}
      {open && (
        <div className="extend-sheet" role="dialog" aria-labelledby="extend-title">
          <h2 id="extend-title">Need more time</h2>
          {pending === null ? (
            <>
              <p className="note">
                The price is this driver&apos;s per-minute rate. You pay only the minutes you actually wait. Unused
                minutes are not charged.
              </p>
              <div className="extend-choices">
                {choices.map((minutes) => (
                  <button key={minutes} type="button" className="extend-choice" onClick={() => setPending(minutes)}>
                    <span>+{minutes} min</span>
                    <strong>{formatCents(pickupWaitExtensionCents(wait.perMinuteMicrocents, minutes))}</strong>
                  </button>
                ))}
              </div>
              <button type="button" className="text-btn" onClick={() => setOpen(false)}>
                Not now
              </button>
            </>
          ) : (
            <>
              <p>
                Add {pending} minutes for {formatCents(pickupWaitExtensionCents(wait.perMinuteMicrocents, pending))}?
              </p>
              <p className="note">If you come out early, you pay only up to when you get in.</p>
              <div className="text-actions">
                <button type="button" className="text-btn" onClick={() => setPending(null)}>
                  Back
                </button>
                <button type="button" className="btn-secondary" onClick={confirm}>
                  Confirm
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
