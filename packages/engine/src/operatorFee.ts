import type { RateLine } from './cost.js'
import { EngineError } from './errors.js'

export type TripVehicleKind = 'human' | 'autonomous'

/**
 * The operator's per-ride fee.
 * Money is integer cents.
 * A null self-driving amount uses the human-trip amount.
 */
export interface OperatorTripFee {
  humanCents: number
  autonomousCents: number | null
}

function wholeCents(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new EngineError('BAD_CONFIG', `${name} must be a non-negative integer number of cents`)
  }
}

/** The cents charged on this trip. Self-driving uses its own amount when one is set. */
export function operatorFeeCents(fee: OperatorTripFee, kind: TripVehicleKind): number {
  wholeCents(fee.humanCents, 'humanCents')
  if (fee.autonomousCents !== null) wholeCents(fee.autonomousCents, 'autonomousCents')
  if (kind === 'autonomous') return fee.autonomousCents ?? fee.humanCents
  return fee.humanCents
}

/** A per-ride operator line. Zero cents is not a line. */
export function operatorTripFeeLine(cents: number, kind: TripVehicleKind): RateLine | null {
  wholeCents(cents, 'cents')
  if (cents === 0) return null
  return {
    id: 'operator-trip-fee',
    label: kind === 'autonomous' ? 'Self-driving operator fee' : 'Operator fee',
    costType: 'other',
    coverageType: null,
    perDriverFixed: false,
    kind: 'per_ride',
    scope: null,
    microcentsPerMile: 0,
    microcentsPerMinute: 0,
    cents,
    ppm: 0,
    matched: true,
    reason: 'Operator per-ride fee for this vehicle kind',
  }
}
