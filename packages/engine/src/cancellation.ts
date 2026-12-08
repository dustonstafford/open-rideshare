import { EngineError } from './errors.js'
import { assertNonNegativeInt } from './money.js'
import type { ReceiptLine } from './fare.js'

export type CancellationKind =
  | 'rider_before_pickup'
  | 'rider_in_car'
  | 'driver_outside_grace'
  | 'driver_inside_grace'
  | 'mutual_before_pickup'
  | 'mutual_during_ride'
  | 'driver_no_show'
  | 'rider_no_show'
  | 'rider_no_show_driver_left'

export interface CancellationInput {
  kind: CancellationKind
  withinGraceWindow: boolean
  /** The caller has already flagged an off-app pattern. This function does not inspect a trace. */
  offAppPatternFlagged: boolean
  /** Null keeps the fee off. A number is the operator's amount, in cents. */
  offAppCancelFeeCents: number | null
  /** Locked fare for a rider who cancels after they are in the car. */
  lockedFareCents: number
  /** Driver rates times the empty drive to the pickup. */
  pickupDriveCents: number
  /** Driver rates times distance and time already driven. No return. */
  drivenSoFarCents: number
}

export interface CancellationResult {
  fareCents: number
  feeCents: number
  totalCents: number
  lines: ReceiptLine[]
  /** False when the driver is not paid. */
  driverPaid: boolean
}

const FEE_KINDS = new Set<CancellationKind>([
  'rider_before_pickup',
  'rider_in_car',
  'rider_no_show',
  'mutual_during_ride',
])

/**
 * Fare rules are unchanged by the optional fee.
 * The fee stays off until the operator sets an amount, and then applies only
 * to a flagged pattern, never inside the grace window, and never on a driver
 * cancel or a mutual cancel before pickup.
 */
export function settleCancellation(input: CancellationInput): CancellationResult {
  assertNonNegativeInt(input.lockedFareCents, 'lockedFareCents')
  assertNonNegativeInt(input.pickupDriveCents, 'pickupDriveCents')
  assertNonNegativeInt(input.drivenSoFarCents, 'drivenSoFarCents')
  if (input.offAppCancelFeeCents !== null) {
    assertNonNegativeInt(input.offAppCancelFeeCents, 'offAppCancelFeeCents')
  }

  let fareCents = 0
  let driverPaid = false
  if (input.kind === 'driver_inside_grace' || (input.kind === 'driver_outside_grace' && input.withinGraceWindow)) {
    fareCents = 0
    driverPaid = false
  } else if (input.kind === 'rider_before_pickup') {
    fareCents = 0
  } else if (input.kind === 'rider_in_car') {
    fareCents = input.lockedFareCents
    driverPaid = true
  } else if (input.kind === 'driver_outside_grace' || input.kind === 'driver_no_show') {
    fareCents = 0
    driverPaid = false
  } else if (input.kind === 'mutual_before_pickup') {
    fareCents = 0
  } else if (input.kind === 'mutual_during_ride') {
    fareCents = input.drivenSoFarCents
    driverPaid = input.drivenSoFarCents > 0
  } else if (input.kind === 'rider_no_show') {
    fareCents = input.pickupDriveCents
    driverPaid = input.pickupDriveCents > 0
  } else if (input.kind === 'rider_no_show_driver_left') {
    fareCents = 0
    driverPaid = false
  } else {
    throw new EngineError('BAD_INPUT', 'unknown cancellation')
  }

  const grace = input.withinGraceWindow && (input.kind === 'driver_inside_grace' || input.kind === 'driver_outside_grace')
  const feeCents =
    !grace &&
    input.offAppPatternFlagged &&
    input.offAppCancelFeeCents !== null &&
    input.offAppCancelFeeCents > 0 &&
    FEE_KINDS.has(input.kind)
      ? input.offAppCancelFeeCents
      : 0

  const lines: ReceiptLine[] = []
  if (fareCents > 0) {
    lines.push({
      id: 'cancellation-fare',
      label: input.kind === 'rider_no_show' ? 'Pickup drive' : input.kind === 'mutual_during_ride' ? 'Distance and time' : 'Fare',
      side: 'driver',
      costType: null,
      cents: fareCents,
    })
  }
  if (feeCents > 0) {
    lines.push({
      id: 'cancellation-fee',
      label: 'Cancellation fee',
      side: 'operator',
      costType: 'other',
      cents: feeCents,
    })
  }
  return {
    fareCents,
    feeCents,
    totalCents: fareCents + feeCents,
    lines,
    driverPaid,
  }
}
