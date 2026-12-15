import { FleetGatewayError } from './errors.js'
import { permitExpiry } from './permitExpiry.js'
import type { UsCaFleetPermits } from './types.js'

export { permitExpiry }

export interface AutonomousEligibilityInput {
  now: Date
  permits: UsCaFleetPermits | null
}

export interface AutonomousEligibility {
  eligible: boolean
  reasons: string[]
  /**
   * Region `none` sets an informational label.
   * Region `us-ca` leaves this null. A missing permit is a block, not a label.
   */
  riderLabel: string | null
}

/**
 * Checkpoint a region module exposes for autonomous fleets.
 *
 * TODO(region-plugins): a parallel change adds plug-in modules for `us-ca` and `none`.
 * When that API is on main, call its autonomous-eligibility hook from `regionCheckpoint`
 * and keep the two checks in this file as the reference behavior for those regions.
 */
export interface RegionAutonomousCheckpoint {
  readonly regionId: string
  check(input: AutonomousEligibilityInput): AutonomousEligibility
}

export const NONE_RIDER_LABEL = 'Autonomous vehicle. This network does not check a regional permit.'

const noneCheckpoint: RegionAutonomousCheckpoint = {
  regionId: 'none',
  check(): AutonomousEligibility {
    return { eligible: true, reasons: [], riderLabel: NONE_RIDER_LABEL }
  },
}

const usCaCheckpoint: RegionAutonomousCheckpoint = {
  regionId: 'us-ca',
  check(input: AutonomousEligibilityInput): AutonomousEligibility {
    const reasons: string[] = []
    const permits = input.permits
    if (!permits) {
      return {
        eligible: false,
        reasons: [
          'Record the CPUC driverless deployment permit id and expiry.',
          'Record the California DMV driverless deployment permit id and expiry.',
          'Record the TCP number.',
        ],
        riderLabel: null,
      }
    }
    reasons.push(
      ...permitProblems(
        'CPUC driverless deployment permit',
        permits.cpucDriverlessDeployment,
        input.now,
      ),
    )
    reasons.push(
      ...permitProblems(
        'California DMV driverless deployment permit',
        permits.caDmvDriverlessDeployment,
        input.now,
      ),
    )
    if (permits.tcpNumber.trim().length === 0) reasons.push('Record the TCP number.')
    return { eligible: reasons.length === 0, reasons, riderLabel: null }
  },
}

function permitProblems(
  label: string,
  permit: { id: string; expiresOn: string } | undefined,
  now: Date,
): string[] {
  if (!permit || permit.id.trim().length === 0 || permit.expiresOn.trim().length === 0) {
    return [`Record the ${label} id and expiry.`]
  }
  const expiry = permitExpiry(permit.expiresOn)
  if (!expiry) return [`The ${label} expiry is not a date.`]
  if (now.getTime() >= expiry.getTime()) return [`The ${label} is expired.`]
  return []
}

export function regionCheckpoint(regionId: string): RegionAutonomousCheckpoint {
  if (regionId === 'none') return noneCheckpoint
  if (regionId === 'us-ca') return usCaCheckpoint
  throw new FleetGatewayError('UNKNOWN_REGION', `Region ${regionId} has no autonomous checkpoint.`, 422)
}
